// Run with npm run test:ui. All user data is disposable, all social media is mocked.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';

const dir=mkdtempSync(join(tmpdir(),'usa50-ui-'));
const port=String(20000+Math.floor(Math.random()*20000));
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.js'],{
 env:{PATH:process.env.PATH,PORT:port,DATA_DIR:dir},stdio:['ignore','pipe','inherit']
});
const stopped=once(server,'exit');
let browser;
try{
 await Promise.race([
  once(server.stdout,'data'),
  stopped.then(()=>{throw Error('Test server failed to start');})
 ]);
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(8000);
 await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.fulfill({body:''}));
 const button=name=>page.getByRole('button',{name,exact:true});
 const nav=name=>page.locator('.react-bottom-nav').getByText(name,{exact:true}).click();
 const bootstrap=()=>page.evaluate(async()=>{
  const token=localStorage.getItem('usa50_dev_token');
  const response=await fetch('/api/bootstrap',{headers:{Authorization:'Bearer '+token}});
  return response.json();
 });
 // Start as a real new fan. Exercise registration, read state and a private reply.
 await page.goto(base+'/react/#/community');
 await page.locator('.mail-button').click();
 await button('Create account').click();
 await page.getByLabel('Display name').fill('Test fan');
 await page.getByLabel('Email').fill('fan@example.test');
 assert.ok(await page.getByLabel('Email').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16));
 await page.getByLabel('Password').fill(randomUUID());
 await button('Create fan account').click();
 await page.locator('.profile-view').waitFor();
 assert.ok((await bootstrap()).messaging.unreadCounts.arielle>0);
 await nav('Messages');
 await button('Open messages with Arielle').click();
 await page.locator('.react-msg-subscribe').click();
 const reply='Private local test reply';
 await page.getByLabel('Reply to Arielle').fill(reply);
 await button('Send message').click();
 await page.locator('.react-msg-log').getByText(reply,{exact:true}).waitFor();
 const fixture=await bootstrap();
 assert.equal(fixture.messaging.unreadCounts.arielle||0,0);
 assert.equal(fixture.me.state.subscriberPreview,true);
 assert.ok(fixture.messaging.replies.some(r=>r.text===reply));
 console.log('New fan registration, conversation read status, demo subscription and private reply passed.');

 fixture.officialDiary.diaries=['Arielle','Jaylene','Arielle'].map((author,i)=>({
  id:'entry'+i,author,authorId:author.toLowerCase(),number:3-i,photos:[],
  publishedAt:new Date(Date.now()-86400000*i).toISOString(),text:'A long letter. '.repeat(200)
 }));
 fixture.officialDiary.officialPosts=Array.from({length:9},(_,i)=>({
  id:'official'+i,title:'Official video '+i,platform:'YouTube',url:'https://example.test/'+i
 }));
 fixture.albums.push({id:'pack-2',available:true,title:'Second collection',team:'NYC50',member:'Jaylene',count:1});
 fixture.packCards['pack-2']=[];
 fixture.homeFeaturedCards=Array.from({length:4},(_,i)=>({
  id:'featured-'+i,rarity:'R',artUrl:'/assets/portraits/arielle_real.webp'
 }));
 fixture.social.posts=Array.from({length:31},(_,i)=>({
  id:'post'+i,authorId:fixture.me.id,caption:'Local clip '+i,createdAt:new Date(Date.now()-1000*i).toISOString(),
  platform:'TikTok',embedKind:'link',url:'https://vt.tiktok.com/fixture'+i+'/'
 }));
 await page.route('**/api/bootstrap',r=>r.fulfill({json:fixture}));
 await page.route('**/api/social/resolve?**',r=>r.fulfill({json:{embedKind:'tiktok',embedId:'7512345678901234567'}}));
 await nav('Social');
 await page.reload();
 await page.locator('.diary-story-row').waitFor();
 async function checkLayout(width,classic=false){
  await page.setViewportSize({width,height:844});
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,'Horizontal overflow at '+width);
  const header=page.locator(classic?'.top-bar':'.react-topbar');
  if(width<=750){
   const logo=await header.locator(classic?'.top-mobile-brand .brand':'.react-brand').boundingBox();
   assert.ok(logo&&Math.abs(logo.x+logo.width/2-width/2)<2,'Off-center brand at '+width);
  }
  for(const control of await header.locator('button:visible').all()){
   const box=await control.boundingBox();
   assert.ok(box.x>=0&&box.x+box.width<=width+1,'Header control outside viewport at '+width);
  }
 }
 for(const width of [320,768,1340,390])await checkLayout(width);
 const photo=await page.locator('.diary-story-ring .member-pic').first().boundingBox();
 assert.ok(Math.abs(photo.width-photo.height)<1);
 await button('Toggle menu').click();
 await page.locator('.react-sidebar.menu-open').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('.react-sidebar.menu-open').waitFor({state:'detached'});
 await page.locator('.mail-button').click();
 await page.locator('.mail-dialog').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('.mail-dialog').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 assert.deepEqual(await page.locator('.official-group').evaluateAll(groups=>groups.map(el=>el.children.length)),[4,4,1]);
 assert.equal(await page.locator('.official-arrows').isVisible(),false);
 await button('Official posts page 2').click();
 await page.locator('[aria-label="Official posts page 2"][aria-current="page"]').waitFor();
 await button('Official posts page 3').click();
 await page.locator('[aria-label="Official posts page 3"][aria-current="page"]').waitFor();
 assert.equal(await page.locator('.official-arrows button').first().isVisible(),false);
 await button('Read Jaylene’s latest entry, 1 entry').click();
 await page.waitForURL('**/#/diary/entry1');
 assert.equal(await page.locator('.react-diary-reader-author strong').textContent(),"Jaylene's diary");
 assert.ok(await page.locator('.react-diary-sheet.published').evaluate(el=>el.scrollHeight<=el.clientHeight+1));
 await page.goBack();
 await button('Read Arielle’s latest entry, 2 entries').click();
 await button('Older →').click();
 await page.waitForURL('**/#/diary/entry2');
 await nav('Social');
 await page.locator('.social-entry').first().scrollIntoViewIfNeeded();
 await page.locator('iframe[title="TikTok shared video"]').first().waitFor();
 assert.equal(await page.locator('.social-entry .post-links a').first().getAttribute('href'),fixture.social.posts[0].url);
 await page.locator('.social-more').click();
 await page.locator('.social-entry').nth(30).waitFor();
 assert.equal(await page.locator('.social-entry').count(),31);
 await nav('Collection');
 await page.locator('.album-card').filter({hasText:'Second collection'}).click();
 await page.waitForURL('**/#/drops/pack-2');
 await page.reload();
 assert.equal(await page.locator('.drops-chosen h2').first().textContent(),'Second collection');
 await page.goto(base+'/react/#/drops/retired');
 await page.getByText('This collection is unavailable').waitFor();
 assert.equal(await page.locator('.drops-pull-actions').count(),0);
 await nav('Home');
 await page.locator('.hero-card-fan').waitFor();
 assert.equal(await page.locator('.hero-photocard').count(),4);
 await checkLayout(320);
 console.log('React layout, dialogs, diary navigation, official pages, social clips, pagination and pack selection passed.');

 await page.goto(base+'/index.html?screen=community');
 await page.locator('.diary-stories-heading').waitFor();
 for(const width of [320,390])await checkLayout(width,true);
 assert.equal(await page.locator('.dev-banner,.social-tour-popup').count(),0);
 assert.deepEqual(await page.locator('.official-page .official-social-grid').evaluateAll(groups=>groups.map(el=>el.children.length)),[4,4,1]);
 assert.equal(await page.locator('.official-carousel-controls>button').first().isVisible(),false);
 await button('Official posts page 2').click();
 await page.locator('.official-carousel-controls small').getByText('Page 2 / 3').waitFor();
 await page.waitForFunction(()=>{const el=document.querySelector('.official-carousel');return Math.abs(el.scrollLeft-el.clientWidth)<1;});
 await button('Official posts page 3').click();
 await page.waitForFunction(()=>{const el=document.querySelector('.official-carousel');return Math.abs(el.scrollLeft-2*el.clientWidth)<1;});
 const text={id:'written',authorId:fixture.me.id,caption:'A text-only update',embedKind:'text',platform:'Text',createdAt:new Date().toISOString()};
 const src='/assets/portraits/arielle_real.webp';
 const picture={kind:'carousel',images:[{url:src,alt:'Portrait'}],poster:src,aspect:'fit'};
 fixture.social.posts=[0,1,2].map(i=>({...text,id:'photo'+i,caption:'Picture '+i,embedKind:'carousel',platform:'USA50',media:picture}));
 fixture.social.posts.splice(1,0,text);
 fixture.social.savedPostIds=['written','photo2'];
 for(const classic of [true,false]){
  await page.goto(base+(classic?'/index.html?screen=profile':'/react/#/profile'));
  const profile=page.locator(classic?'.usa50-instagram-profile':'.profile-view');
  const tab=name=>profile.locator(classic?'.usa50-profile-tabs':'.profile-tabs').getByRole(classic?'tab':'button',{name:new RegExp(name+'$')});
  const tile=profile.locator(classic?'.usa50-profile-tile':'.profile-post-tile');
  const list=profile.locator(classic?'.usa50-profile-text':'.profile-text-feed');
  const grid=profile.locator(classic?'.usa50-profile-grid':'.profile-post-grid');
  await grid.waitFor();
  assert.equal(await tile.count(),3);
  for(const width of [320,390,430,390]){
   await page.setViewportSize({width,height:844});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   const rect=await grid.boundingBox();
   assert.deepEqual(await page.evaluate(()=>[document.documentElement.scrollWidth,document.body.scrollWidth]),[width,width]);
   assert.ok(Math.abs(rect.x)<1&&Math.abs(rect.width-width)<1,'Edge-to-edge grid '+JSON.stringify({classic,width,rect}));
  }
  await tab('Text').click();
  await list.getByText(text.caption,{exact:true}).waitFor();
  assert.equal(await tile.count(),0);
  await tab('Saved').click();
  await list.getByText(text.caption,{exact:true}).waitFor();
  assert.equal(await tile.count(),1);
  assert.equal(await grid.getByText(text.caption,{exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>window.visualViewport.scale),1);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).touchAction),'pan-x pan-y');
 }
 assert.deepEqual(errors,[]);
 console.log('Classic and React profile media grids, text lists, saved posts and mobile viewports passed.');
}finally{
 await browser?.close();
 server.kill();
 await stopped;
 rmSync(dir,{recursive:true,force:true});
}
