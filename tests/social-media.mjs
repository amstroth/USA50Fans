import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {randomInt,randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const root=mkdtempSync(join(tmpdir(),'usa50-social-'));
const port=String(randomInt(20000,44000)),url='http://127.0.0.1:'+port;
const secret=randomUUID(),adminSeed=randomUUID(),idolSeed=randomUUID();
let server;
async function start(cap='200'){
 server=spawn(process.execPath,['server.js'],{env:{PATH:process.env.PATH,PORT:port,SESSION_SECRET:secret,DATA_DIR:root,SOCIAL_MEDIA_MB:cap,USA50_ADMIN_BOOTSTRAP_PASSWORD:adminSeed,USA50_IDOL_BOOTSTRAP_PASSWORD:idolSeed},stdio:['ignore','pipe','inherit']});
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server unavailable');})]);
}
async function stop(){
 if(server&&server.exitCode==null&&server.signalCode==null){const done=once(server,'exit');server.kill();await done;}
}
async function call(who,path,body,status=200){
 const upload=body instanceof FormData;
 const res=await fetch(url+'/api/'+path,{method:body?'POST':'GET',headers:{...(who?{Authorization:'Bearer '+who.token}:{}),...(upload?{}:{'content-type':'application/json'})},body:upload?body:JSON.stringify(body)});
 const json=await res.json();
 assert.equal(res.status,status,path+' '+(json.error||res.status));return json;
}
const register=name=>call(null,'auth/register',{displayName:name,email:randomUUID()+'@example.test',password:randomUUID()},201);
const posts=async()=> (await call(null,'bootstrap')).social.posts;
const dirs=()=>readdirSync(join(root,'social-media'));
function form(kind,files,params={}){
 const data=new FormData();data.append('post',JSON.stringify({kind,caption:'Show night #USA50',...params}));
 for(const file of files)data.append('media',new Blob([file]),'upload');
 return data;
}
function fixture(name,args){
 const file=join(root,name);
 execFileSync('ffmpeg',['-nostdin','-loglevel','error','-f','lavfi','-i','testsrc2=s=240x320:r=24:d=2',...args,'-threads','1',file]);
 return readFileSync(file);
}
try{
 const photo=fixture('a.jpg',['-frames:v','1']);
 const video=fixture('b.mp4',['-f','lavfi','-i','sine=duration=2','-c:v','libx264','-c:a','aac']);
 await start();
 const a=await register('June'),b=await register('Lana');
 const send=(data,status=201,who=a)=>call(who,'social/upload',data,status);
 await send(form('carousel',[photo]),401,null);
 await send(form('carousel',[]),400);
 await send(form('carousel',Array(13).fill(photo)),400);
 await send(form('carousel',[photo],{category:'fansite'}),403);
 await send(form('carousel',[photo,'bad']),400);
 await send(form('reel',[photo]),400);
 await send(form('reel',[video],{end:61}),400);
 await send(form('reel',[video],{end:1,cover:2}),400);
 assert.equal(dirs().length,0);
 const album=await send(form('carousel',[photo,photo],{alts:['Front row','Finale'],aspect:'portrait'}));
 assert.equal(album.pullPointsAwarded,50);
 const reel=await send(form('reel',[video],{muted:true,start:.2,end:1.5,cover:.8}));
 assert.equal(reel.pullPointsAwarded,50);
 const list=await posts(),post=list.find(p=>p.id===album.postId),clip=list.find(p=>p.id===reel.postId);
 assert.equal(post.media.images[1].alt,'Finale');assert.equal(post.media.aspect,'portrait');
 assert.equal(post.thumbnailUrl,post.media.images[0].url);
 assert.equal(clip.media.poster,clip.thumbnailUrl);assert.equal(clip.media.kind,'reel');
 assert.equal(clip.media.muted,true);assert.equal(clip.media.duration,1.3);
 for(const path of [post.thumbnailUrl,post.media.images[1].url,clip.thumbnailUrl]){
  const image=await fetch(url+path);assert.equal(image.headers.get('content-type'),'image/jpeg');
  assert.equal(Buffer.from(await image.arrayBuffer()).readUIntBE(0,3),0xffd8ff);
 }
 const getVideo=(headers={},method='GET')=>fetch(url+clip.media.url,{method,headers});
 const range=await getVideo({Range:'bytes=0-11'});
 assert.equal(range.status,206);
 assert.match(range.headers.get('content-range'),/^bytes 0-11\/\d+$/);
 assert.equal(Buffer.from(await range.arrayBuffer()).toString('ascii',4,8),'ftyp');
 assert.equal((await getVideo({Range:'bytes=90000000-'})).status,416);
 assert.equal((await getVideo({},'HEAD')).headers.get('content-type'),'video/mp4');
 const encoded=join(root,'social-media',clip.id,'reel.mp4');
 const stream=JSON.parse(execFileSync('ffprobe',['-loglevel','error','-show_entries','stream=codec_name,duration','-of','json',encoded]));
 assert.equal(stream.streams.length,1);assert.equal(stream.streams[0].codec_name,'h264');assert.ok(Math.abs(+stream.streams[0].duration-1.3)<.1);
 await call(b,'social/post-edit',{postId:post.id,caption:'No'},403);
 await call(a,'social/post-edit',{postId:post.id,caption:'Updated',alts:['Rehearsal','Show']});
 assert.equal((await posts()).find(p=>p.id===post.id).media.images[0].alt,'Rehearsal');
 const copy=await call(b,'social/repost',{postId:post.id},201);
 assert.equal((await posts()).find(p=>p.id===copy.postId).media.poster,post.media.poster);
 await call(b,'social/delete',{postId:post.id,confirm:true},403);
 await stop();await start('.001');
 assert.equal((await getVideo()).status,200);
 await send(form('carousel',[photo]),507);
 await call(a,'social/post',{caption:'Still works'},201);
 await stop();await start();
 await call(a,'social/delete',{postId:post.id,confirm:true});
 assert.equal((await fetch(url+post.thumbnailUrl)).status,404);
 assert.ok(!(await posts()).some(p=>p.id===copy.postId));assert.deepEqual(dirs(),[clip.id]);
 await send(form('carousel',[photo],{caption:''}));
 await call(a,'social/post',{caption:'Post five'},201);
 await send(form('carousel',[photo]),429);
 await call(b,'social/repost',{postId:clip.id},201);
 const email='arielstrotherb@gmail.com',newPassword='Admin9-'+randomUUID();
 const setup=await call(null,'auth/login',{email,password:adminSeed});
 await call(setup,'account/change-password',{currentPassword:adminSeed,newPassword});
 const mod=await call(null,'auth/login',{email,password:newPassword});
 await call(mod,'social/moderate',{postId:clip.id,action:'hide'});
 assert.equal((await getVideo()).status,404);
 assert.ok(!(await posts()).some(p=>p.media?.url===clip.media.url));
 const site=await register('Front row');
 const grid=()=>form('grid',[photo,photo,photo],{layout:'mirror',focus:[17,48,95],alts:['Opening','Encore','Finale']});
 const story=()=>form('blog',[photo,photo],{texts:[' #Maggie opens the show. ','The encore.'],caption:'Show report'});
 for(const format of [grid,story])await send(format(),403,site);
 const dozen=await send(form('carousel',Array(12).fill(photo)),201,site);
 assert.equal((await posts()).find(p=>p.id===dozen.postId).media.images.length,12);
 await call(site,'fansites/apply',{name:'Front row',camera:'Test camera and lens',portfolioUrl:'https://www.instagram.com/sample/',description:'Live music photography and performance reviews.'},201);
 for(const format of [grid,story])await send(format(),403,site);
 const {fansiteApplications:[application]}=await call(mod,'admin/overview',{});
 const review=status=>call(mod,'admin/fansite-review',{id:application.id,status});
 await review('approved');
 await send(form('grid',[photo]),400,site);
 await send(form('blog',[photo],{texts:[' ']}),400,site);
 await send(form('blog',[photo,photo],{texts:['mismatched']}),400,site);
 await send(form('blog',[photo],{texts:['x'.repeat(1501)]}),400,site);
 const spread=await send(grid(),201,site),blog=await send(story(),201,site);
 const get=async result=>(await posts()).find(p=>p.id===result.postId).media;
 assert.deepEqual((await get(spread)).rows,['baa','caa']);
 assert.equal((await get(spread)).images[1].focus,48);
 assert.equal((await get(blog)).images[0].text,'#Maggie opens the show.');
 assert.ok((await call(null,'bootstrap')).social.topHashtags.some(item=>item.tag==='#maggie'));
 await call(site,'social/post-edit',{postId:spread.postId,caption:'Photos',layout:'rows',focus:[0,35,80]});
 assert.equal((await get(spread)).layout,'rows');
 assert.equal((await get(spread)).images[1].focus,35);
 await call(site,'social/post-edit',{postId:blog.postId,texts:['wrong count']},400);
 await call(site,'social/post-edit',{postId:blog.postId,texts:['Intro','Encore'],alts:['One','Two'],caption:'Today'});
 assert.equal((await get(blog)).images[1].text,'Encore');
 assert.equal((await get(blog)).images[1].alt,'Two');
 const idolEmail='amstrotherusa50@gmail.com',idolPassword='Idol9-'+randomUUID();
 const seeded=await call(null,'auth/login',{email:idolEmail,password:idolSeed});
 await call(seeded,'account/change-password',{currentPassword:idolSeed,newPassword:idolPassword});
 const idol=await call(null,'auth/login',{email:idolEmail,password:idolPassword});
 await send(grid(),403,idol);
 await send(story(),201,idol);
 await review('rejected');
 await send(grid(),403,site);
 await call(site,'social/post-edit',{postId:blog.postId,caption:'Changed'},403);
 await stop();await start();
 assert.equal((await get(blog)).images[1].text,'Encore');
 assert.equal((await get(spread)).layout,'rows');
 console.log('Social uploads passed: Grid and Blog permissions, 12 photos, Reel, media access, validation, ranges, trim, mute, quota, edits, restart, reposts, removal and moderation.');
}finally{await stop();rmSync(root,{recursive:true,force:true});}
