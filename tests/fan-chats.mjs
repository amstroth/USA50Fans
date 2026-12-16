import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomInt,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const dir=mkdtempSync(join(tmpdir(),'usa50-fan-'));
const port=String(randomInt(20000,45000)),base='http://127.0.0.1:'+port;
const secret=randomUUID(),adminSeed=randomUUID(),idolSeed=randomUUID();
let server;
async function start(){
 server=spawn(process.execPath,['server.js'],{env:{PATH:process.env.PATH,PORT:port,DATA_DIR:dir,SESSION_SECRET:secret,
  USA50_ADMIN_BOOTSTRAP_PASSWORD:adminSeed,USA50_IDOL_BOOTSTRAP_PASSWORD:idolSeed},stdio:['ignore','pipe','inherit']});
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server unavailable');})]);
}
async function stop(){
 if(server?.exitCode==null&&server?.signalCode==null){
  const stopped=once(server,'exit');server.kill();await stopped;
 }
}
async function call(who,route,data,status=200){
 const path=route.startsWith('/')?route:'/api/fans/'+route;
 const result=await fetch(base+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.token}:{})},body:JSON.stringify(data)});
 const body=await result.json();
 assert.equal(result.status,status,route+' '+(body.error||result.status));
 return body;
}
async function register(displayName){
 const {me,token}=await call(null,'/api/auth/register',{displayName,email:randomUUID()+'@example.test',password:randomUUID()},201);
 return {id:me.id,token,email:me.email};
}
const connect=(a,b,action='request',status=200)=>call(a,'friend',{userId:b.id,action},status);
async function friends(a,b){await connect(a,b);await connect(b,a,'accept');}
const read=(who,chatId,status=200)=>call(who,'history?chatId='+chatId,undefined,status);
async function official(email,currentPassword){
 const account=await call(null,'/api/auth/login',{email,password:currentPassword});
 const newPassword='Test8-'+randomUUID();
 await call(account,'/api/account/change-password',{currentPassword,newPassword});
 return call(null,'/api/auth/login',{email,password:newPassword});
}
try{
 await start();
 const a=await register('Aster'),b=await register('Blossom'),c=await register('Clover'),d=await register('Dawn');
 const post='/api/social/post';
 await call(a,post,{caption:'   '},400);
 await call(a,post,{caption:'x'.repeat(651)},400);
 await call(a,post,{caption:'A bad link',url:'https://example.test/'},400);
 await call(a,post,{caption:'no',category:'fansite'},403);
 const text=await call(a,post,{caption:'♡'},201);
 await call(a,post,{caption:'Another one! #NYC50',url:null},201);
 await call(b,'/api/social/post-edit',{postId:text.postId,caption:'X'},403);
 await call(a,'/api/social/post-edit',{postId:text.postId,caption:'Two lines\n#USA50'});
 const item=(await call(b,'/api/bootstrap')).social.posts.find(p=>p.id===text.postId);
 assert.equal(item.embedKind,'text');assert.equal(item.url,null);assert.equal(item.caption,'Two lines\n#USA50');
 const shared=await call(b,'/api/social/repost',{postId:item.id},201);
 assert.equal((await call(b,'/api/bootstrap')).social.posts.find(p=>p.id===shared.postId).embedKind,'text');
 await call(b,'/api/social/save',{postId:item.id});
 await call(b,'/api/social/comment',{postId:item.id,text:'Same!'},201);
 await call(a,'/api/social/delete',{postId:item.id,confirm:true});
 assert.ok(!(await call(b,'/api/bootstrap')).social.posts.some(p=>p.id===shared.postId));
 for(let n=0;n<3;n++)await call(a,post,{caption:'Short '+n},201);
 await call(a,post,{caption:'Too many'},429);
 console.log('Text-only publishing, editing, comments, reposts, deletion and shared quota passed.');
 await call(null,'inbox',undefined,401);
 const admin=await official('arielstrotherb@gmail.com',adminSeed);
 const idol=await official('amstrotherusa50@gmail.com',idolSeed);
 await call(admin,'inbox',undefined,403);
 await call(idol,'search?q=aster',undefined,403);
 await connect(a,idol.me,'request',400);
 const search=await call(a,'search?q=bLoS');
 assert.equal(search.people.length,1);assert.equal(search.people[0].id,b.id);
 assert.ok(!JSON.stringify(search).includes(b.email));
 assert.equal((await call(a,'profile?userId='+d.id)).profile.displayName,'Dawn');
 await connect(a,a,'request',400);
 await call(a,'direct',{userId:b.id},403);
 await connect(a,b);
 await connect(a,b,'accept',409);
 await connect(b,a,'request',409);
 assert.deepEqual((await call(b,'inbox')).incoming,[a.id]);
 await connect(b,a,'decline');
 await connect(a,b);await connect(a,b,'cancel');
 await friends(a,b);
 assert.deepEqual((await call(b,'inbox')).friends,[a.id]);
 const {chatId}=await call(a,'direct',{userId:b.id},201);
 assert.equal((await call(b,'direct',{userId:a.id})).chatId,chatId);
 await read(c,chatId,404);
 await call(c,'send',{chatId,text:'no access'},404);
 await call(a,'send',{chatId,text:' '},400);
 const note={chatId,text:'Only for Blossom',clientId:randomUUID()};
 const first=await call(a,'send',note,201);
 assert.equal((await call(a,'send',note)).messageId,first.messageId);
 assert.ok(!JSON.stringify(await call(b,'/api/bootstrap')).includes(note.text));
 assert.equal((await read(b,chatId)).messages[0].text,note.text);
 assert.equal((await call(b,'summary')).unread,1);
 await call(b,'read',{chatId,messageId:first.messageId});
 assert.equal((await call(b,'summary')).unread,0);
 await call(b,'report',{chatId,messageId:first.messageId,reason:'Test report'});
 await call(c,'report',{chatId,messageId:first.messageId},404);
 await call(a,'group',{title:'Fans',memberIds:[b.id,c.id]},403);
 await friends(a,c);
 await call(a,'group',{title:'Fans',memberIds:[b.id,b.id]},400);
 const group=await call(a,'group',{title:'NYC50 fans',memberIds:[b.id,c.id]},201);
 await call(b,'send',{...group,text:'Group only!'},201);
 await call(b,'/api/admin/messaging-overview',{},403);
 const queue=await call(admin,'/api/admin/messaging-overview',{});
 assert.equal(queue.reports.length,1);
 assert.equal(queue.reports[0].excerpt,note.text);
 assert.ok(!JSON.stringify(queue).includes('Group only!'));
 assert.ok(!JSON.stringify(await call(d,'/api/bootstrap')).includes(note.text));
 await call(admin,'/api/admin/messaging-resolve',{reportId:queue.reports[0].id});
 await call(admin,'/api/admin/messaging-ban',{userId:b.id,banned:true});
 await call(b,'send',{...group,text:'blocked'},403);
 await call(b,'send',{chatId,text:'blocked'},403);
 await call(admin,'/api/admin/messaging-ban',{userId:b.id,banned:false});
 await call(c,'read',{...group,messageId:first.messageId},404);
 assert.equal((await read(c,group.chatId)).messages[0].text,'Group only!');
 await read(d,group.chatId,404);
 assert.equal((await call(d,'inbox')).chats.length,0);
 await stop();await start();
 assert.equal((await call(a,'inbox')).chats.length,2);
 assert.equal((await read(b,chatId)).messages[0].text,note.text);
 for(let i=0;i<52;i++)await call(a,'send',{chatId,text:'Post '+i},201);
 const latest=await read(b,chatId);
 assert.ok(latest.earlier);assert.equal(latest.messages.length,50);
 const older=await call(b,'history?chatId='+chatId+'&before='+latest.messages[0].id);
 assert.equal(older.messages.length,3);assert.equal(older.messages[0].text,note.text);
 await call(c,'leave',group);
 await read(c,group.chatId,404);
 await call(c,'send',{...group,text:'after leaving'},404);
 await connect(a,b,'remove');
 await call(b,'send',{chatId,text:'after removal'},404);
 await friends(a,b);
 const other=await call(a,'group',{title:'Again',memberIds:[b.id,c.id]},201);
 await connect(c,b,'block');
 await read(c,other.chatId,404);
 await call(a,'group',{title:'Blocked pair',memberIds:[b.id,c.id]},403);
 await connect(b,c,'request',403);
 await connect(a,b,'block');
 await read(b,chatId,404);
 await connect(b,a,'request',403);
 assert.equal((await call(b,'search?q=aster')).people.length,0);
 await connect(a,b,'unblock');
 await call(b,'direct',{userId:a.id},403);
 console.log('Friendship consent, private chat membership, history, read status, reports, persistence, leaving and blocking passed.');
}finally{await stop();rmSync(dir,{recursive:true,force:true});}
