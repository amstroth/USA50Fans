'use strict';
// Fan media is normalized outside the public directory. Only files belonging to
// visible posts can be served. The account database holds metadata, never blobs.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {Readable}=require('node:stream');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
const {PHOTO_LIMIT,gridRows,GRID_OPTIONS,blogError,cropFocus}=require('./social-formats.mjs');
const MB=1_000_000,MAX_UPLOAD=40*MB,MAX_REQUEST=MAX_UPLOAD+65536;
const reserve=100*MB;
const capacity=(Number(process.env.SOCIAL_MEDIA_MB)||200)*MB;
function reject(message,status=400){throw Object.assign(new Error(message),{status});}
const noSpace=()=>reject('Media storage is full. Try a text post or an Instagram or TikTok link.',507);

async function formData(req){
 if(!/^multipart\/form-data;\s*boundary=/i.test(req.headers['content-type']||''))reject('Choose media to upload.',415);
 const length=Number(req.headers['content-length']);
 if(!Number.isSafeInteger(length)||length<1||length>MAX_REQUEST)reject('The upload must be under 40 MB.',413);
 let size=0;
 // Node's form parser handles binary parts and filenames. Do not trust the
 // client-supplied filename, MIME type or per-part Content-Length.
 const limited=Readable.toWeb(req).pipeThrough(new TransformStream({transform(chunk,controller){
  size+=chunk.length;if(size>MAX_REQUEST)reject('Keep uploads under 40 MB.',413);
  controller.enqueue(chunk);
 }}));
 try{
  const form=await new Response(limited,{headers:{'content-type':req.headers['content-type']}}).formData();
  const meta=form.get('post');
  if(typeof meta!=='string'||meta.length>40000)reject('Invalid post details.');
  const data=JSON.parse(meta);
  if(!data||!['carousel','reel','grid','blog'].includes(data.kind))reject('Choose a valid media format.');
  const files=form.getAll('media');
  if(!files.length||files.length>(data.kind==='reel'?1:PHOTO_LIMIT)||files.some(f=>!(f instanceof File)||!f.size))reject('Choose 1–12 photos or one video.');
  if(files.reduce((n,f)=>n+f.size,0)>MAX_UPLOAD)reject('Choose a file under 40 MB.',413);
  return {data,files};
 }catch(e){if(e.status)throw e;reject('Could not read your upload. Select your files again.');}
}
async function convert(args,video=false){
 try{
  await run('ffmpeg',['-nostdin','-v','error','-xerror','-y','-max_alloc','134217728','-filter_threads','2',
   '-threads','2','-protocol_whitelist','file','-max_pixels','33554432',...args],
   {timeout:video?100000:12000,killSignal:'SIGKILL',maxBuffer:65536});
 }catch(e){
  if(e.code==='ENOENT')reject('Media processing is unavailable right now.',503);
  reject(video?'Could not process this video. Try a shorter MP4.':'Could not process this photo. Try another image.');
 }
}
const strip=['-map_metadata','-1','-map_chapters','-1','-sn','-dn','-threads','2'];
async function photoPost(files,data,work){
 if(data.kind==='grid'&&files.length<2)reject('Select at least two photos for a grid.');
 if(data.kind==='blog'){
  const error=blogError(data.texts,files.length);
  if(error)reject(error);
 }
 const items=[];
 for(const [i,file] of files.entries()){
  if(file.size>1_500_000)reject('This photo is too large. Please try another photo.');
  const image=Buffer.from(await file.arrayBuffer());
  if(image.length<3||image.readUIntBE(0,3)!==0xffd8ff)reject('Select a valid photo.');
  const src=path.join(work,'source.jpg');
  await fs.promises.writeFile(src,image);
  const name=i+'.jpg';
  await convert(['-f','mjpeg','-i',src,...strip,'-vf','scale=w=min(1440\\,iw):h=min(1440\\,ih):force_original_aspect_ratio=decrease',
   '-frames:v','1','-q:v','3',path.join(work,name)]);
  const alt=typeof data.alts?.[i]==='string'?data.alts[i].trim().slice(0,180):'';
  const item={name,alt};
  if(data.kind==='blog')item.text=data.texts[i].trim();
  if(data.kind==='grid')item.focus=cropFocus(data.focus?.[i]);
  items.push(item);
 }
 if(data.kind==='grid')return {kind:'grid',layout:GRID_OPTIONS.includes(data.layout)?data.layout:'mosaic',items};
 if(data.kind==='blog')return {kind:'blog',items};
 return {kind:'carousel',aspect:['square','portrait','fit'].includes(data.aspect)?data.aspect:'fit',items};
}
async function reel(file,data,work){
 const magic=Buffer.from(await file.slice(0,16).arrayBuffer());
 const format=magic.toString('ascii',4,8)==='ftyp'?'mov':magic.toString('hex',0,4)==='1a45dfa3'?'matroska':null;
 if(!format)reject('Choose an MP4, MOV or WebM video.');
 const input=path.join(work,'video'),out=path.join(work,'reel.mp4');
 await fs.promises.writeFile(input,file.stream());
 const read=['-protocol_whitelist','file','-f',format,'-i',input];
 let info;
 try{
  const result=await run('ffprobe',['-v','error','-max_alloc','134217728',...read,
   '-show_entries','stream=codec_type,codec_name,width,height,duration:format=duration','-of','json'],
   {timeout:7000,killSignal:'SIGKILL',maxBuffer:65536});
  info=JSON.parse(result.stdout);
 }catch{reject('This video could not be opened. Try an MP4, MOV or WebM file.');}
 const stream=info.streams?.find(s=>s.codec_type==='video');
 const duration=Number(stream?.duration||info.format?.duration);
 if(!stream||!['h264','hevc','vp8','vp9','av1'].includes(stream.codec_name)||!(stream.width*stream.height<=4096*2304)||
    !Number.isFinite(duration)||duration<=0||duration>300.1)reject('Choose a playable video up to 5 minutes and 4K resolution.');
 const start=data.start??0,end=data.end??Math.min(60,duration),cover=data.cover??start;
 if(![start,end,cover].every(Number.isFinite)||start<0||end>duration+.2||end-start<.25||end-start>60.001||start>=duration||cover<start||cover>end)
  reject('Choose a clip up to 60 seconds and a cover within the clip.');
 const muted=data.muted===true||!info.streams.some(s=>s.codec_type==='audio');
 const length=Math.min(duration,end)-start;
 const args=['-ss',String(start),...read.slice(2),'-t',String(length),'-map','0:v:0',
  ...(muted?['-an']:['-map','0:a:0?','-c:a','aac','-ac','2','-b:a','96k']),...strip,
  '-vf','fps=30,scale=w=min(720\\,iw):h=min(1280\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1',
  '-c:v','libx264','-preset','veryfast','-crf','25','-maxrate','1500k','-bufsize','2500k',
  '-pix_fmt','yuv420p','-movflags','+faststart',out];
 await convert(args,true);
 const poster=path.join(work,'cover.jpg');
 await convert(['-ss',String(Math.max(0,Math.min(cover-start,length-.12))),'-f','mov','-i',out,
  ...strip,'-frames:v','1','-an','-q:v','3',poster],true);
 if(!fs.existsSync(poster))reject('This video has no usable cover frame.');
 return {kind:'reel',duration:length,muted,items:[{name:'cover.jpg'},{name:'reel.mp4'}]};
}
module.exports=function socialMedia({dataDir,state,fail}){
 const root=dataDir&&path.join(dataDir,'social-media');
 if(root)fs.mkdirSync(root,{recursive:true});
 // Complete only interrupted staging cleanup. Final post directories are
 // removed on confirmed deletion and are never considered temporary.
 if(root)for(const entry of fs.readdirSync(root)){
  if(/^\.pending-[A-Za-z0-9]{6}$/.test(entry))fs.rmSync(path.join(root,entry),{force:true,recursive:true});
 }
 const jobs=new Set();
 const active=id=>state.posts.find(p=>p.id===id&&!p.hidden);
 function origin(post){
  let current=post;
  const seen=new Set();
  while(current?.repostOf){
   if(seen.has(current.id))return null;
   seen.add(current.id);
   current=active(current.repostOf);
  }
  return current;
 }
 function describe(post){
  const source=origin(post),media=source?.media;
  if(!media)return null;
  const urls=media.items.map(item=>'/api/social/media/'+source.id+'/'+item.name);
  if(media.kind==='reel')return {kind:'reel',poster:urls[0],url:urls[1],duration:media.duration,muted:media.muted};
  const images=media.items.map((item,i)=>({url:urls[i],alt:item.alt,text:item.text,focus:item.focus}));
  if(media.kind==='grid')return {kind:'grid',poster:urls[0],layout:media.layout,rows:gridRows(images.length,media.layout),images};
  return {kind:media.kind,poster:urls[0],aspect:media.aspect,images};
 }
 function space(bytes){
  if(!root)noSpace();
  const stats=fs.statfsSync(root);
  const used=state.posts.reduce((sum,p)=>sum+(p.media?.bytes||0),0);
  if(used+bytes>capacity||stats.bavail*stats.bsize<reserve+bytes)noSpace();
 }
 function remove(post){
  if(root&&post.media&&/^[0-9a-f-]{36}$/.test(post.id))fs.rmSync(path.join(root,post.id),{force:true,recursive:true});
 }
 async function publish(req,res,user,check,commit){
  if(jobs.has(user.id)||jobs.size>=2)return fail(res,429,'Another upload is processing. Please try again shortly.');
  jobs.add(user.id);
  let work,staged;
  try{
   space(1);
   const {data,files}=await formData(req);
   const post=check(data);
   if(!post)return;
   work=await fs.promises.mkdtemp(path.join(os.tmpdir(),'usa50-media-'));
   const media=data.kind==='reel'?await reel(files[0],data,work):await photoPost(files,data,work);
   const bytes=media.items.reduce((n,item)=>n+fs.statSync(path.join(work,item.name)).size,0);
   if(!bytes||bytes>16*MB)reject('This post is too large. Try fewer photos or a shorter clip.');
   space(bytes);
   staged=await fs.promises.mkdtemp(path.join(root,'.pending-'));
   for(const item of media.items)await fs.promises.copyFile(path.join(work,item.name),path.join(staged,item.name));
   // No awaits between the final quota check and publication.
   if(res.destroyed||!check(data,post))return;
   const used=state.posts.reduce((sum,p)=>sum+(p.media?.bytes||0),0);
   const stats=fs.statfsSync(root);
   if(used+bytes>capacity||stats.bavail*stats.bsize<reserve)noSpace();
   fs.renameSync(staged,path.join(root,post.id));staged=null;
   post.media={...media,bytes};
   try{return commit(post);}catch(e){remove(post);throw e;}
  }catch(e){
   if(!e.status)console.error('Media processing failed',e.code||e.name);
   if(!res.headersSent&&!res.destroyed)return fail(res,e.status||500,e.status?e.message:'Unable to save your media. Please try again.');
  }finally{
   jobs.delete(user.id);
   for(const dir of [work,staged])if(dir)await fs.promises.rm(dir,{recursive:true,force:true}).catch(()=>{});
  }
 }
 function serve(req,res,key){
  const [postId,name,...extra]=key.split('/');
  const post=active(postId);
  if(!root||!post?.media||extra.length||!post.media.items.some(item=>item.name===name))return fail(res,404,'Media unavailable.');
  const file=path.join(root,postId,name);
  fs.stat(file,(err,stat)=>{
   if(err||!stat.size)return fail(res,404,'Media unavailable.');
   const size=stat.size,range=req.headers.range;
   let start=0,end=size-1;
   if(range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(m?.[1]){start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}
    else if(m?.[2])start=Math.max(0,size-Number(m[2]));
    if(!m||(!m[1]&&!m[2])||start>end||start>=size){
     res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();
    }
   }
   const headers={'Content-Type':name.endsWith('.mp4')?'video/mp4':'image/jpeg','X-Content-Type-Options':'nosniff',
    'Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'private, no-cache'};
   if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
   res.writeHead(range?206:200,headers);
   if(req.method==='HEAD')return res.end();
   const stream=fs.createReadStream(file,{start,end});
   stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
  });
 }
 return {origin,describe,remove,serve,publish};
};
