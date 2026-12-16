import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useApp} from './state';
import {DiaryAuthorPhoto} from './diary';
import {groupDiaries} from './navigation.mjs';
import {Avatar,Badge,Empty,Icon,SectionTitle,VerifiedStar,rankTone} from './ui';
import {api,dateLabel,safeUrl} from './api';
import {browseFeed,initialFeed,PAGE_SIZE} from './social-browsing.mjs';
import {isFan} from './fan-state';
async function bannerImage(file){
 if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>15_000_000)throw Error('Choose a JPG, PNG or WebP image under 15 MB.');
 const input=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=input;
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('Could not open that image.'));});
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=640;
  const ctx=canvas.getContext('2d'),scale=Math.max(canvas.width/image.width,canvas.height/image.height);
  const w=image.width*scale,h=image.height*scale;
  ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
  const result=canvas.toDataURL('image/jpeg',.8);
  if(result.length>1_750_000)throw Error('Thumbnail too detailed; try a smaller image.');
  return result;
 }finally{URL.revokeObjectURL(input);}
}
function ChannelBanner({post,editable}){
 const {run,message}=useApp();
 const [edit,setEdit]=useState(false),[title,setTitle]=useState(post.title||''),[subheading,setSubheading]=useState(post.caption||''),[cover,setCover]=useState(null),[busy,setBusy]=useState(false),[broken,setBroken]=useState(false);
 const brand=(post.platform||'official').toLowerCase();
 const thumbnail=(edit&&cover)||(post.thumbnailUrl?post.thumbnailUrl+(post.thumbnailUrl.includes('?')?'&':'?')+'v='+encodeURIComponent(post.thumbnailUpdatedAt||post.updatedAt||post.publishedAt||'1'):null);
 async function changeFile(e){
  const file=e.target.files?.[0];if(!file)return;
  try{setCover(await bannerImage(file));setBroken(false);}catch(err){message(err.message);}
 }
 async function save(e){
  e.preventDefault();if(!title.trim())return;setBusy(true);
  try{
   await run('/api/official/update',{id:post.id,title:title.trim(),caption:subheading.trim(),...(cover?{thumbnailDataUrl:cover}:{})});
   message('Official banner updated ♡');setEdit(false);setCover(null);setBroken(false);
  }catch(err){message(err.message);}finally{setBusy(false);}
 }
 return <article className="official-channel-banner">
  <a className="official-channel-link" href={safeUrl(post.url)||undefined} target="_blank" rel="noopener noreferrer" aria-label={'Open '+(post.title||'official post')+' on '+(post.platform||'USA50')} title={post.caption||post.title}>
   <div className={'official-channel-cover platform-'+brand}>{thumbnail&&!broken?<img src={thumbnail} loading="lazy" alt={post.title||'Official channel thumbnail'} onError={()=>setBroken(true)}/>:<div className="official-channel-placeholder">{brand==='youtube'?'▶':brand==='discord'?'◈':brand==='tiktok'?'♪':'◎'}</div>}</div>
   <div className="official-channel-details"><h3>{post.title||'USA50 Official'}</h3><span className={'official-platform-tag platform-'+brand}>{post.platform||'Official'}</span>
    <p>{post.caption||'Watch the latest official USA50 update.'}</p>
   </div>
  </a>
  {editable&&<button className="official-edit-action" aria-label={'Edit '+(post.title||'official channel')+' banner'} onClick={()=>{setTitle(post.title||'');setSubheading(post.caption||'');setCover(null);setBroken(false);setEdit(true);}}><Icon name="settings" size={15}/></button>}
  {edit&&createPortal(<div className="react-modal-cover" role="presentation" onMouseDown={e=>e.target===e.currentTarget&&setEdit(false)}><div role="dialog" aria-modal="true" className="react-modal official-edit-modal" aria-label="Edit official channel banner">
    <header><h2>Edit official banner</h2><button type="button" aria-label="Close" onClick={()=>setEdit(false)}><Icon name="x"/></button></header>
    <form className="react-form" onSubmit={save}>
     <label>Heading<input required maxLength={170} value={title} onChange={e=>setTitle(e.target.value)}/></label>
     <label>Subheading<textarea maxLength={500} value={subheading} onChange={e=>setSubheading(e.target.value)} placeholder="Official content description"/></label>
     <label>Banner thumbnail — camera roll<input type="file" accept="image/png,image/jpeg,image/webp" onChange={changeFile}/></label>
     <p className="fineprint">Image is cropped to a wide 2:1 banner. JPEG, PNG and WebP photos are supported. Select from your phone's camera roll or computer.</p>
     {thumbnail&&!broken&&<img className="official-edit-preview" src={thumbnail} alt="Preview of selected banner"/>}
     <button type="submit" className="action primary full" disabled={busy}>{busy?'Saving…':'Save banner'}</button>
    </form>
   </div></div>,document.body)}
 </article>;
}

const CHANNEL_PAGE_SIZE=4;
function OfficialChannels({posts,editable}){
 const strip=useRef(null),[page,setPage]=useState(0);
 const count=Math.ceil(posts.length/CHANNEL_PAGE_SIZE);
 const current=Math.min(page,count-1);
 const start=Math.max(0,Math.min(current-2,count-5));
 function go(index){
  const el=strip.current;
  el.scrollTo({left:el.clientWidth*index,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 function syncPage(e){
  const el=e.currentTarget;
  if(el.clientWidth)setPage(Math.max(0,Math.min(count-1,Math.round(el.scrollLeft/el.clientWidth))));
 }
 return <section className="react-section official-links" aria-label="Official channels" aria-roledescription="carousel">
  <SectionTitle title="Official Channels" action={count>1&&<div className="official-arrows">
   <button aria-label="Previous official posts" disabled={current===0} onClick={()=>go(current-1)}><Icon name="chevron" size={17}/></button>
   <button aria-label="Next official posts" disabled={current===count-1} onClick={()=>go(current+1)}><Icon name="chevron" size={17}/></button>
  </div>}/>
  <div className="official-post-strip" ref={strip} onScroll={syncPage}>
   {Array.from({length:count},(_,index)=><div key={index} className="official-group" role="group" aria-label={'Page '+(index+1)+' of '+count}>
    {posts.slice(index*CHANNEL_PAGE_SIZE,(index+1)*CHANNEL_PAGE_SIZE).map(post=>
     <ChannelBanner key={post.id} post={post} editable={editable}/>)}
   </div>)}
  </div>
  {count>1&&<div className="official-dots">
   {Array.from({length:Math.min(5,count)},(_,i)=>i+start).map(index=>
    <button key={index} aria-label={'Official posts page '+(index+1)} aria-current={index===current?'page':undefined} onClick={()=>go(index)}/>)}
   <span aria-live="polite" aria-atomic="true">{current+1} / {count}</span>
  </div>}
 </section>;
}

function OfficialAndDiary(){
 const {data,navigate}=useApp();
 const {diaries=[],officialPosts=[],canPost}=data.officialDiary||{};
 // The API returns newest first. Use that entry's ID even if it has no photos.
 const groups=groupDiaries(diaries);
 if(!groups.length&&!officialPosts.length&&!canPost)return null;
 return <div className="react-social-features">
  {(groups.length>0||canPost)&&<section className="react-section diary-entry-teasers">
   <SectionTitle title="Diary Entries ♡" action={<button className="text-link" onClick={()=>navigate('diary')}>All entries <Icon name="chevron" size={15}/></button>}/>
   <div className="diary-story-row">
    {canPost&&<button onClick={()=>navigate('diary','new')} className="diary-story">
     <span className="diary-story-ring create"><Icon name="plus" size={25}/></span><small>Create entry</small>
    </button>}
    {groups.map(({entry,count})=><button className="diary-story" key={entry.authorId}
     aria-label={'Read '+entry.author+'’s latest entry, '+count+(count===1?' entry':' entries')}
     onClick={()=>navigate('diary',entry.id)}>
     <span className="diary-story-ring"><DiaryAuthorPhoto entry={entry} size="lg"/><b>{count}</b></span>
     <small>{entry.author}</small>
    </button>)}
   </div>
  </section>}
  {officialPosts.length>0&&<OfficialChannels posts={officialPosts} editable={['idol','admin'].includes(data.me?.role)&&!data.me?.mustChangePassword}/>}
 </div>;
}
function Media({post}){
 const link=safeUrl(post.url);
 const preview=useRef(null),[clip,setClip]=useState(null);
 useEffect(()=>{
  if(!preview.current||post.platform!=='TikTok'||post.embedKind!=='link')return;
  const controller=new AbortController();
  const resolve=()=>api('/api/social/resolve?player=1&postId='+encodeURIComponent(post.id),{signal:controller.signal})
   .then(media=>{if(!controller.signal.aborted&&media?.embedKind==='tiktok'&&/^\d{12,25}$/.test(media.embedId))setClip(media.embedId);})
   .catch(()=>{}); // Keep the original link available when the provider is offline.
  if(!window.IntersectionObserver){resolve();return ()=>controller.abort();}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();resolve();}
  },{rootMargin:'400px'});
  observer.observe(preview.current);
  return ()=>{observer.disconnect();controller.abort();};
 },[post.id,post.embedKind,post.platform,post.url]);
 const videoId=post.embedKind==='tiktok'?post.embedId:clip;
 if(/^\d{12,25}$/.test(videoId||''))return <div className="post-media tiktok"><iframe src={'https://www.tiktok.com/player/v1/'+videoId+'?controls=1'} title="TikTok shared video" loading="lazy" allow="fullscreen; encrypted-media; picture-in-picture"/></div>;
 if(['p','reel','tv'].includes(post.embedKind)&&/^[a-zA-Z0-9_-]{5,32}$/.test(post.embedId||''))return <div className="post-media instagram"><iframe src={'https://www.instagram.com/'+post.embedKind+'/'+post.embedId+'/embed/'} title="Instagram shared content" loading="lazy"/></div>;
 return link?<a ref={preview} href={link} target="_blank" rel="noopener noreferrer" className="post-link-preview"><span>{post.platform==='TikTok'?'♪':'◎'}</span><div><strong>Open shared {post.platform} post</strong><small>View original content</small></div><Icon name="external" size={18}/></a>:null;
}

function CommentSection({postId}){
 const {data,run,navigate,message}=useApp(),me=data?.me;
 const [items,setItems]=useState([]),[total,setTotal]=useState(0),[loading,setLoading]=useState(true);
 const [comment,setComment]=useState(''),[busy,setBusy]=useState(false);
 async function refreshComments(){
  const result=await api('/api/social/comments?postId='+encodeURIComponent(postId));
  setItems(result.comments||[]);setTotal(result.total||0);
 }
 useEffect(()=>{
  let open=true;
  api('/api/social/comments?postId='+encodeURIComponent(postId))
   .then(r=>{if(open){setItems(r.comments||[]);setTotal(r.total||0);}})
   .catch(e=>{if(open)message(e.message);})
   .finally(()=>{if(open)setLoading(false);});
  return()=>{open=false;};
 },[postId]);
 async function publish(e){
  e.preventDefault();if(!comment.trim())return;
  if(!me){navigate('profile');return;}
  setBusy(true);
  try{
   await run('/api/social/comment',{postId,text:comment.trim()});
   setComment('');await refreshComments();
  }catch(err){message(err.message);}finally{setBusy(false);}
 }
 async function remove(item){
  if(!window.confirm('Delete this comment permanently?'))return;
  setBusy(true);
  try{await run('/api/social/comment-delete',{postId,commentId:item.id});await refreshComments();}
  catch(err){message(err.message);}finally{setBusy(false);}
 }
 return <section className="social-comments" aria-label="Post comments">
  <header><strong>Comments</strong><span>{total} total</span></header>
  {loading?<p className="social-comments-empty">Loading comments…</p>:
   items.length?<div className="social-comment-list">
    {items.map(item=><div key={item.id} className="social-comment">
     <Avatar profile={item.author} size="sm"/>
     <div className="social-comment-body">
      <div className="social-comment-author"><strong>@{item.author.handle}</strong><VerifiedStar profile={item.author}/>
       <time>{dateLabel(item.createdAt)}</time></div>
      <p>{item.text}</p>
     </div>
     {item.canDelete&&<button type="button" className="social-comment-delete" disabled={busy} onClick={()=>remove(item)} aria-label={'Delete comment by '+item.author.handle}>×</button>}
    </div>)}
    {total>items.length&&<p className="fineprint">Displaying the most recent {items.length} comments.</p>}
   </div>:<p className="social-comments-empty">No comments yet. Start the conversation ♡</p>}
  {me?<form onSubmit={publish} className="social-comment-composer">
   <Avatar profile={data?.social?.myProfile} size="sm"/>
   <input value={comment} onChange={e=>setComment(e.target.value)} maxLength={500} placeholder="Add a comment…" aria-label="Add a comment" disabled={busy}/>
   <button type="submit" disabled={busy||!comment.trim()}>Post</button>
  </form>:<button className="social-comment-signin" type="button" onClick={()=>navigate('profile')}>Sign in to comment ♡</button>}
 </section>;
}


const FAN_POST_LIMIT_MESSAGE="Woah slow down there. Only 5 posts are allowed per day. Make sure you're only posting your own content. <#3";
function DailyPostLimitPopup({onClose}){
 useEffect(()=>{
  const key=e=>{if(e.key==='Escape'){e.preventDefault();onClose();}};
  document.addEventListener('keydown',key,true);
  return ()=>document.removeEventListener('keydown',key,true);
 },[onClose]);
 return createPortal(<div className="social-daily-limit-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <section className="social-daily-limit-dialog" role="alertdialog" aria-modal="true" aria-labelledby="social-daily-limit-title" aria-describedby="social-daily-limit-text">
   <div className="social-daily-limit-icon" aria-hidden="true">♡</div>
   <h2 id="social-daily-limit-title">Daily posting limit reached</h2>
   <p id="social-daily-limit-text">{FAN_POST_LIMIT_MESSAGE}</p>
   <button className="action primary full" type="button" onClick={onClose} autoFocus>Got it ♡</button>
  </section>
 </div>,document.body);
}

export function PostCard({post,author,onOpenProfile}){
 const {data,run,message,navigate,setSelectedProfile}=useApp();
 const [busy,setBusy]=useState(''),[editPost,setEditPost]=useState(false),[showComments,setShowComments]=useState(false),[limitOpen,setLimitOpen]=useState(false);
 const me=data?.me,own=me?.id===post.authorId,saved=(data?.social?.savedPostIds||[]).includes(post.id);
 const canHeart=me?.role==='idol'&&!own;
 async function interact(action,endpoint,payload){
  if(!me){navigate('profile');message('Sign in to interact with posts.');return;}
  setBusy(action);
  try{
   const result=await run(endpoint,payload);
   if(action==='report')message('Report sent for review.');
   if(action==='repost')message('Reposted to your profile.');
   if(action==='heart')message(result.alreadyHearted?'You already hearted this post.':'Idol heart sent! +150 Fan XP awarded.');
  }catch(err){if(err.message===FAN_POST_LIMIT_MESSAGE)setLimitOpen(true);else message(err.message);}finally{setBusy('');}
 }
 return <article className={'social-entry'+(post.embedKind==='text'?' text-entry':'')}>
  <header className="post-author">
   <Avatar profile={author} size="sm"/>
   <div><button className="user-handle" onClick={()=>{onOpenProfile?.();navigate('profile');setSelectedProfile(post.authorId);}}>@{author?.handle||'fan'} <VerifiedStar profile={author}/></button>
    <small>{dateLabel(post.createdAt)}{author?.fansite?' · Approved fansite':''}</small></div>
   {author?.rank&&<button className={'social-rank-link rank-tone-'+rankTone(author.rank)} onClick={()=>navigate('rankings')} title="View Fan Rankings"><Badge tone="pink">#{author.rank} Fan <Icon name="chevron" size={12}/></Badge></button>}
  </header>
  {post.repostOf&&<div className="repost-line">↻ Reposted from @{post.repostAuthor}</div>}
  {post.url&&<Media post={post} key={post.url}/>}<p className="post-caption" dir="auto">{post.caption}</p>
  <footer className="post-footer">
   <div className="post-actions">
    <button disabled={own||Boolean(busy)} aria-label={'Upvote · '+(post.upvotes||0)} aria-pressed={post.myVote===1} className={post.myVote===1?'selected':''} onClick={()=>interact('up','/api/social/vote',{postId:post.id,vote:1})}>▲ {post.upvotes||0}</button>
    <button disabled={own||Boolean(busy)} aria-label={'Downvote · '+(post.downvotes||0)} aria-pressed={post.myVote===-1} className={post.myVote===-1?'selected':''} onClick={()=>interact('down','/api/social/vote',{postId:post.id,vote:-1})}>▼ {post.downvotes||0}</button>
    {canHeart&&<button className={'heart-button '+(post.myHeart?'hearted':'')} disabled={Boolean(busy)||post.myHeart} onClick={()=>interact('heart','/api/social/heart',{postId:post.id})} aria-label="Give official idol heart">♥</button>}
    <button className="social-show-comments" type="button" onClick={()=>setShowComments(v=>!v)} aria-expanded={showComments} aria-label="View post comments">💬 {post.commentCount||0}</button>
    <button aria-pressed={saved} onClick={()=>interact('save','/api/social/save',{postId:post.id})} disabled={Boolean(busy)}>{saved?'🔖 Saved':'▯ Save'}</button>
    {!own&&<button onClick={()=>interact('repost','/api/social/repost',{postId:post.id})} disabled={Boolean(busy)}>↻ Repost</button>}
   </div>
   {post.heartedBy?.length>0&&<p className="hearted-label">♥ Hearted by {post.heartedBy.map(x=>x.name).join(post.heartedBy.length===2?' and ':', ')}</p>}
   <div className="post-links">
    {safeUrl(post.url)&&<a href={safeUrl(post.url)} target="_blank" rel="noopener noreferrer">Open original <Icon name="external" size={13}/></a>}
    {(own||me?.role==='admin')&&<button className="quiet-button" onClick={()=>setEditPost(true)} aria-label={post.embedKind==='text'?'Edit text post':'Edit Social post and profile-grid thumbnail'}><Icon name="settings" size={13}/> Edit post</button>}
    {!own&&<button className="quiet-button" onClick={()=>{const reason=window.prompt('Reason for reporting this post (optional):');if(reason===null)return;interact('report','/api/social/report',{postId:post.id,reason});}}>Report</button>}
   </div>
  </footer>
  {showComments&&<CommentSection postId={post.id}/>}
  {editPost&&<Compose post={post} close={()=>setEditPost(false)}/>}
  {limitOpen&&<DailyPostLimitPopup onClose={()=>setLimitOpen(false)}/>}
 </article>;
}
async function gridCoverData(file){
 if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>15_000_000)throw Error('Choose a JPG, PNG or WebP photo under 15 MB.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;
  await new Promise((yes,no)=>{img.onload=yes;img.onerror=()=>no(Error('Unable to read this photo.'));});
  let max=1200,quality=.82;
  for(let i=0;i<10;i++){
   const ratio=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),cv=document.createElement('canvas');
   cv.width=Math.max(1,Math.round(img.naturalWidth*ratio));cv.height=Math.max(1,Math.round(img.naturalHeight*ratio));
   cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
   const encoded=cv.toDataURL('image/jpeg',quality);
   if(encoded.length<1_500_000)return encoded;
   if(i%2===0)quality=Math.max(.43,quality-.12);else max=Math.max(440,Math.round(max*.82));
  }
  throw Error('Image is too large to use. Choose a smaller image.');
 }finally{URL.revokeObjectURL(url);}
}
export function Compose({close,post=null,onPublished}){
 const {data,run,message}=useApp(),editing=!!post;
 const [linked,setLinked]=useState(Boolean(post?.url)),[error,setError]=useState('');
 const [caption,setCaption]=useState(post?.caption||''),[url,setUrl]=useState(post?.url||''),[category,setCategory]=useState(post?.category||'fan');
 const [cover,setCover]=useState(null),[thumbnailMode,setThumbnailMode]=useState(post?.hasCustomThumbnail?'custom':'auto'),[uploading,setUploading]=useState(false),[busy,setBusy]=useState(false),[confirmDelete,setConfirmDelete]=useState(false),[deleting,setDeleting]=useState(false),[limitOpen,setLimitOpen]=useState(false);
 // Consume Escape before the profile feed so only the top dialog closes.
 useEffect(()=>{
  const escape=e=>{
   if(e.key!=='Escape'||e.defaultPrevented)return;
   e.preventDefault();
   if(confirmDelete){if(!deleting)setConfirmDelete(false);return;}
   close();
  };
  document.addEventListener('keydown',escape);
  return ()=>document.removeEventListener('keydown',escape);
 },[close,confirmDelete,deleting]);
 async function pickCover(e){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  setUploading(true);
  try{setCover(await gridCoverData(file));setThumbnailMode('custom');}catch(err){message(err.message);}
  finally{setUploading(false);}
 }
 async function submit(e){
  e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{
   const payload={caption,url:linked?url.trim():null,category,...(editing?{postId:post.id}:{}),
    ...(linked&&thumbnailMode==='custom'&&cover?{thumbnailDataUrl:cover}:thumbnailMode==='auto'&&editing&&post?.hasCustomThumbnail?{clearThumbnail:true}:{})};
   const result=await run(editing?'/api/social/post-edit':'/api/social/post',payload);
   if(!editing)onPublished?.();
   message(editing?'Post updated ♡':'Post published. +'+result.fanXPAwarded+' Fan XP');
   close();
  }catch(err){if(err.message===FAN_POST_LIMIT_MESSAGE)setLimitOpen(true);else setError(err.message);}finally{setBusy(false);}
 }
 async function deletePost(){
  if(!editing||!confirmDelete||deleting)return;
  setDeleting(true);
  try{
   const result=await run('/api/social/delete',{postId:post.id,confirm:true});
   message('Post permanently deleted. '+result.removedHearts+' idol hearts and '+result.removedFanXP+' Fan XP reversed.');
   setConfirmDelete(false);close();
  }catch(err){message(err.message);setDeleting(false);}
 }
 const preview=thumbnailMode==='custom'?(cover||post?.thumbnailUrl):!post?.hasCustomThumbnail?post?.thumbnailUrl:null;
 return createPortal(<div className={'react-modal-cover social-compose-cover-overlay'+(!editing?' social-compose-fullscreen-overlay':'')} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
  <div role="dialog" aria-modal="true" aria-label={editing?'Edit Social post':'Share Social post'} className={'react-modal social-compose-modal'+(!editing?' social-compose-fullscreen':'')}>
   <header><h2>{editing?'Edit post':'New post'}</h2><button type="button" aria-label="Close post editor" onClick={close}><Icon name="x"/></button></header>
   <form className="react-form" onSubmit={submit}>
    <div className="post-type" role="group" aria-label="Post type">
     <button type="button" aria-pressed={!linked} onClick={()=>{setLinked(false);setError('');}}><Icon name="messages" size={17}/>Text</button>
     <button type="button" aria-pressed={linked} onClick={()=>{setLinked(true);setError('');}}><Icon name="external" size={17}/>Instagram or TikTok</button>
    </div>
    <div className="write-post">
     <div className="write-as"><Avatar profile={post?data.social.profiles?.[post.authorId]:data.social.myProfile} size="sm"/><strong>@{(post?data.social.profiles?.[post.authorId]:data.social.myProfile)?.handle||'fan'}</strong><small>{caption.length} / 650</small></div>
     <textarea aria-label={linked?'Caption':'Post text'} dir="auto" value={caption} minLength={linked?6:1} maxLength={650} required placeholder={linked?'Write a caption for your post…':'What’s on your mind?'} onChange={e=>setCaption(e.target.value)}/>
    </div>
    {linked&&<>
    <p className="social-post-ownership-warning" id="social-post-ownership-warning">Please only add posts you've created here. If you're found to be in violation of this you may be banned from posting :(</p>
    <label>Instagram or TikTok post link<input type="url" aria-describedby="social-post-ownership-warning" required value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://www.instagram.com/reel/..."/></label>
    <div className="social-compose-cover">
     <strong>Profile-grid thumbnail <span>optional</span></strong>
     <p>Choose a photo from your camera roll for the square on your profile grid. Your post in Social will continue to display the original Instagram or TikTok embed.</p>
     <div className="social-compose-cover-row">
      <div className="social-compose-cover-preview">{preview?<img src={preview} alt="Thumbnail preview"/>:<span>◎<small>Embedded preview</small></span>}</div>
      <div className="social-compose-cover-controls">
       <label className="action secondary">Choose thumbnail<input type="file" accept="image/png,image/jpeg,image/webp" onChange={pickCover} disabled={uploading||busy}/></label>
       {thumbnailMode==='custom'&&<button type="button" className="text-link social-remove-cover" onClick={()=>{setCover(null);setThumbnailMode('auto');}}>Remove uploaded thumbnail · Use original embed preview</button>}
       <small>{uploading?'Preparing photo…':thumbnailMode==='auto'?'The original embedded player and its profile-grid square stay visible.':'The custom image appears in the profile grid only.'}</small>
      </div>
     </div>
    </div>
    </>}
    {(data.social.myProfile?.fansite||post?.category==='fansite')&&<label>Publish to<select value={category} onChange={e=>setCategory(e.target.value)}><option value="fan">Fan community</option><option value="fansite">Fansites</option></select></label>}
    <p className="post-audience"><Icon name="community" size={16}/>Public · {category==='fansite'?'Fansites':'Fan community'}</p>
    {error&&<p role="alert">{error}</p>}
    <button className="action primary full" disabled={busy||uploading||caption.trim().length<(linked?6:1)||(linked&&!url.trim())}>{busy?'Saving…':editing?'Save changes':'Publish post'}</button>
   </form>
   {editing&&<button className="social-delete-post-button" type="button" onClick={()=>setConfirmDelete(true)} disabled={busy||deleting}>Delete post permanently</button>}
  </div>
  {confirmDelete&&<div className="social-delete-confirm-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!deleting)setConfirmDelete(false);}}>
   <section className="social-delete-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-post-title" aria-describedby="delete-post-explanation">
    <div className="social-delete-warning-icon" aria-hidden="true"><Icon name="alert-triangle" size={25}/></div>
    <h2 id="delete-post-title">Are you sure you want to delete this post?</h2>
    <p id="delete-post-explanation"><strong>This action is permanent and cannot be undone.</strong> The post and all its comments will be deleted. All idol hearts on the post, the Fan XP earned from publishing and votes, and <strong>all XP awarded from those hearts</strong> will be permanently removed from your account. Any reposts of this post will also be removed.</p>
    <div className="social-delete-confirm-actions">
     <button type="button" className="action secondary" disabled={deleting} onClick={()=>setConfirmDelete(false)}>Cancel — Keep Post</button>
     <button type="button" className="social-delete-final-button" disabled={deleting} onClick={deletePost}>{deleting?'Deleting…':'Yes, permanently delete'}</button>
    </div>
   </section>
  </div>}
  {limitOpen&&<DailyPostLimitPopup onClose={()=>setLimitOpen(false)}/>}
 </div>,document.body);
}
function EmptyFeed({tab,query,onReset}){
 const {data,navigate}=useApp();
 if(tab==='following'&&!data.me)return <Empty title="Follow your favorite creators" detail="Sign in to see their posts here." action={<button className="action secondary" onClick={()=>navigate('profile')}>Sign in</button>}/>;
 const reset=<button className="action secondary" onClick={onReset}>{query.trim()?'Clear filters':'Browse recent posts'}</button>;
 if(query.trim())return <Empty title="No matching posts" detail="Try a different hashtag or username." action={reset}/>;
 if(tab==='following')return <Empty title="No recent posts from people you follow" detail="Tap a username in the feed to follow a creator." action={reset}/>;
 if(tab==='fansites')return <Empty title="No recent fansite posts" action={reset}/>;
 return <Empty title="No posts yet" detail="Start a conversation with a text post or share your latest edit."/>;
}

export function SocialPage(){
 const {data,navigate}=useApp(),[feed,setFeed]=useState(initialFeed),[compose,setCompose]=useState(false);
 const social=data?.social||{};
 const {tab,query}=feed;
 const {posts,total}=useMemo(()=>browseFeed(social,feed),[social,feed]);
 function setQuery(query){setFeed({...initialFeed,tab,query});}
 function setTab(tab){setFeed({...initialFeed,tab,query});}
 return <main className="view social-page">
  <h1 className="visually-hidden">Social</h1>
  <OfficialAndDiary/>
  <div className="social-feed-heading"><h2>Fan posts</h2>
   {isFan(data.me)&&<button className="text-link find-fans-link" onClick={()=>navigate('messages','friends')}><Icon name="community" size={16}/>Find fans</button>}
   <button className="action primary" onClick={()=>data?.me?setCompose(true):navigate('profile')}><Icon name="plus" size={17}/> New Post</button>
  </div>
  <div className="social-search"><Icon name="community"/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search hashtags or usernames" aria-label="Search Social posts"/>{query&&<button onClick={()=>setQuery('')} aria-label="Clear search"><Icon name="x" size={16}/></button>}</div>
  {social.topHashtags?.length>0&&<div className="tag-strip"><small>Top hashtags</small>
   {social.topHashtags.slice(0,8).map(({tag})=>{
    const active=query.trim().toLowerCase()===tag;
    const label=({'#truelove':'#TrueLove','#arielle':'#Arielle','#nyc50':'#NYC50'})[tag]||tag;
    return <button key={tag} aria-pressed={active} onClick={()=>setQuery(active?'':tag)}>{label}</button>;
   })}
  </div>}
  <div className="segmented-tabs social-tabs" role="group" aria-label="Filter posts">{[['recent','Recent'],['top','Top'],['following','Following'],['fansites','Fansites']].map(([key,label])=><button key={key} aria-pressed={tab===key} className={tab===key?'selected':''} onClick={()=>setTab(key)}>{label}</button>)}</div>
  {tab==='fansites'&&<div className="react-note"><strong>Fansites Program</strong><p>Approved fansites can share photography and performance media. Management approval is required.</p><button className="text-link" onClick={()=>navigate('fansites')}>Apply or view fansites →</button></div>}
  <div className="social-column">
   {posts.map(p=><PostCard key={p.id} post={p} author={social.profiles?.[p.authorId]}/>)}
   {!total&&<EmptyFeed tab={tab} query={query} onReset={()=>setFeed(initialFeed)}/>}
   {posts.length<total&&<button className="action secondary social-more" onClick={()=>setFeed({...feed,limit:feed.limit+PAGE_SIZE})}>Show more posts ({posts.length} of {total})</button>}
  </div>
  {compose&&<Compose close={()=>setCompose(false)} onPublished={()=>setFeed(initialFeed)}/>}
 </main>;
}
