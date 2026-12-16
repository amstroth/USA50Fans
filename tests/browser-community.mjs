// Browser acceptance test. Uses separate sessions and an empty temporary volume.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomInt,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';

const dir=mkdtempSync(join(tmpdir(),'usa50-community-'));
const port=String(randomInt(23000,44500)),base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.js'],{env:{PATH:process.env.PATH,PORT:port,DATA_DIR:dir},stdio:['ignore','pipe','inherit']});
const stopped=once(server,'exit'),errors=[];
let browser;
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const nav=(p,name)=>p.locator('.react-bottom-nav').getByText(name,{exact:true}).click();
const row=(p,n)=>p.locator('.fan-row').filter({hasText:n});
async function verify(p,label){
 await p.evaluate(()=>document.fonts.ready);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow on '+label);
}
async function setup(name,width){
 const page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(11000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.fulfill({body:''}));
 const signup=await page.request.post(base+'/api/auth/register',{data:{email:randomUUID()+'@example.test',password:randomUUID(),displayName:name}});
 assert.equal(signup.status(),201);
 const result=await page.request.post(base+'/api/social/profile',{data:{handle:name}});
 assert.equal(result.status(),200);
 await page.goto(base+'/react/#/community');
 await button(page,'Find fans').waitFor();
 return page;
}
try{
 await Promise.race([once(server.stdout,'data'),stopped.then(()=>{throw Error('Test server failed');})]);
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
 const a=await setup('Melody',390),b=await setup('Skye',320),c=await setup('Daisy',390);
 await button(a,'New Post').click();
 const post='Who else is going to the show?\n#NYC50 ♡';
 await a.getByLabel('Post text').fill(post);
 await verify(a,'composer');
 await button(a,'Publish post').click();
 await a.locator('.social-entry.text-entry').waitFor();
 assert.equal(await a.locator('.text-entry .post-caption').innerText(),post);
 assert.equal(await a.locator('.text-entry iframe,.text-entry .post-links a').count(),0);
 await verify(a,'text-post');
 await button(a,'Edit text post').click();
 await a.getByLabel('Post text').fill(post+' 🎶');
 await button(a,'Save changes').click();
 await a.locator('.text-entry .post-caption').filter({hasText:'🎶'}).waitFor();
 await nav(a,'My Page');
 await a.getByText('No media posts yet').waitFor();
 assert.equal(await a.locator('.profile-post-tile').count(),0);
 await button(a,'Text').click();
 await a.locator('.profile-text-feed .text-entry').waitFor();
 assert.equal(await a.locator('.profile-text-feed .post-caption').innerText(),post+' 🎶');
 assert.equal(await a.locator('.profile-post-grid').count(),0);
 await verify(a,'profile-text');
 await button(a,'Posts').click();
 await a.getByText('No media posts yet').waitFor();
 await nav(a,'Social');
 await button(a,'Find fans').click();
 await a.getByLabel('Find fans').fill('Skye');
 await row(a,'Skye').getByRole('button',{name:'View profile of @Skye'}).click();
 await button(a,'Add friend').click();
 await button(a,'Cancel request').waitFor();
 await verify(a,'user-profile');
 await nav(a,'Messages');
 await button(a,'Friends').click();
 await a.getByLabel('Find fans').fill('@Daisy');
 await button(a,'Add friend').click();
 await button(a,'Cancel request').waitFor();
 await a.getByLabel('Find fans').fill('');
 for(const p of [b,c]){
  await nav(p,'Messages');
  await button(p,'Friends').click();
  await button(p,'Accept').waitFor();
  await verify(p,'request-'+p.viewportSize().width);
  await button(p,'Accept').click();
  await button(p,'Message').waitFor();
 }
 await row(a,'Skye').getByRole('button',{name:'Message'}).waitFor();
 await row(a,'Daisy').getByRole('button',{name:'Message'}).waitFor();
 await verify(a,'friends');
 await row(a,'Skye').getByRole('button',{name:'Message'}).click();
 const send=async(p,text)=>{
  await p.getByLabel('Message fans').fill(text);
  await button(p,'Send fan message').click();
  await p.getByRole('log').getByText(text,{exact:true}).waitFor();
 };
 await send(a,'Want to meet up before the concert?');
 await button(b,'Chats').click();
 await b.locator('.chat-pick').filter({hasText:'Melody'}).click();
 await b.getByRole('log').getByText('Want to meet up before the concert?').waitFor();
 await send(b,'Yes! Let’s ask Daisy too.');
 await a.getByRole('log').getByText('Yes! Let’s ask Daisy too.').waitFor();
 await verify(b,'direct');
 await button(a,'Back to chats').click();
 await a.locator('.react-msg-inbox').getByText('New group').click();
 await a.getByLabel('Group name').fill('NYC50 concert crew');
 await a.getByLabel('Include @Skye').check();
 assert.equal(await button(a,'Create group').isDisabled(),true);
 await a.getByLabel('Include @Daisy').check();
 await verify(a,'new-group');
 await button(a,'Create group').click();
 await a.getByText('Group chat · 3 members').waitFor();
 await send(a,'Hey everyone! 💜');
 await button(c,'Chats').click();
 assert.equal(await c.locator('.chat-pick').filter({hasText:'Melody'}).count(),0);
 await c.locator('.chat-pick').filter({hasText:'NYC50 concert crew'}).click();
 await c.getByRole('log').getByText('Hey everyone! 💜').waitFor();
 await send(c,'We should take a group photo!');
 await a.getByRole('log').getByText('We should take a group photo!').waitFor();
 await verify(a,'group');
 await button(c,'Chat details').click();
 await button(c,'Leave group').waitFor();
 await verify(c,'details');
 c.once('dialog',dialog=>dialog.accept());
 await button(c,'Leave group').click();
 await c.waitForURL('**/#/messages/chats');
 await a.getByText('Group chat · 2 members').waitFor();
 await a.reload();
 await a.getByRole('log').getByText('We should take a group photo!').waitFor();
 await a.setViewportSize({width:1220,height:820});
 await verify(a,'desktop-group');
 console.log('Three browser sessions passed text feed and profile, requests, live direct replies, groups, leave and reload.');

 // Isolate profile presentation from the production directory and media providers.
 const fixture=await (await a.request.get(base+'/api/bootstrap')).json();
 fixture.social.profiles.idol={id:'idol',handle:'Arielle',idolId:'arielle',displayName:'Arielle',verifiedIdol:true,oshiCount:34,bio:'Thank you for cheering us on!'};
 fixture.idolProfiles.arielle={...fixture.idolProfiles.arielle,birthday:'01-09',mbti:'INFP',height:'160 cm',zodiac:{sun:'Capricorn',moon:'Cancer'},favoriteColors:[{name:'Lilac',color:'#cfa5ed'}],gallery:[{url:'/assets/portraits/arielle_real.webp'},{url:'/assets/portraits/arielle_concept.webp'}]};
 await a.route('**/api/bootstrap',r=>r.fulfill({json:fixture}));
 await a.goto(base+'/react/#/idols/arielle');
 await a.reload();
 await button(a,'Next gallery photo').click();
 await a.getByText('2 / 2',{exact:true}).waitFor();
 await button(a,'Previous gallery photo').click();
 for(const width of [1220,390,320]){
  await a.setViewportSize({width,height:844});
  await a.getByText('Sun sign').waitFor();
  await verify(a,'idol-'+width);
 }
 await button(a,'LA50').click();
 await a.locator('.official-person p').filter({hasText:'LA50'}).waitFor();
 await verify(a,'other-idol');
 await button(a,'NYC50').click();
 await button(a,'Social profile').click();
 await a.locator('.profile-view .official-person').waitFor();
 assert.equal(await a.locator('.profile-view .friend-control').count(),0);
 await verify(a,'idol-social');
 await button(a,'View biography').click();
 await button(a,'Idol messages').click();
 await a.locator('.react-msg-thread-head').filter({hasText:'Arielle'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('Idol biography, gallery, team picker, social page and idol inbox passed.');
}finally{
 await browser?.close();server.kill();await stopped;
 rmSync(dir,{recursive:true,force:true});
}
