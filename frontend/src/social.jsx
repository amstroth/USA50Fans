import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useApp} from './state';
import {DiaryAuthorPhoto} from './diary';
import {groupDiaries} from './navigation.mjs';
import {Avatar,Badge,Empty,Icon,SectionTitle,VerifiedStar,rankTone} from './ui';
import {api,dateLabel,safeUrl} from './api';
import {browseFeed,initialFeed,PAGE_SIZE,suggestedTags} from './social-browsing.mjs';
import {isFan} from './fan-state';
import {canPublish,blogError} from '../../social-formats.mjs';
import {sourceUrl} from '../../social-links.mjs';
import {PhotoEditor,ReelEditor,PostMedia,useMediaDraft} from './post-media';
import {preparePhoto,PROFILE_IMAGE_ACCEPT} from './photo-crop';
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
 return <article id={onOpenProfile?undefined:'post-'+post.id} className={'social-entry'+(post.embedKind==='text'?' text-entry':'')}>
  <header className="post-author">
   <Avatar profile={author} size="sm"/>
   <div><button className="user-handle" onClick={()=>{onOpenProfile?.();navigate('profile');setSelectedProfile(post.authorId);}}>@{author?.handle||'fan'} <VerifiedStar profile={author}/></button>
    <small>{dateLabel(post.createdAt)}{author?.fansite?' · Approved fansite':''}</small></div>
   {author?.rank&&<button className={'social-rank-link rank-tone-'+rankTone(author.rank)} onClick={()=>navigate('rankings')} title="View Fan Rankings"><Badge tone="pink">#{author.rank} Fan <Icon name="chevron" size={12}/></Badge></button>}
  </header>
  {post.repostOf&&<div className="repost-line">↻ Reposted from @{post.repostAuthor}</div>}
  {post.media?.kind==='blog'&&post.caption&&<h3 className="blog-title" dir="auto">{post.caption}</h3>}
  {post.media?<PostMedia media={post.media}/>:post.url&&<Media post={post} key={post.url}/>}
  {post.media?.kind!=='blog'&&post.caption&&<p className="post-caption" dir="auto">{post.caption}</p>}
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
    {(own||me?.role==='admin')&&<button className="quiet-button" onClick={()=>setEditPost(true)} aria-label={post.media?'Edit '+post.media.kind:post.embedKind==='text'?'Edit text post':'Edit Social post and profile-grid thumbnail'}><Icon name="settings" size={13}/> Edit post</button>}
    {!own&&<button className="quiet-button" onClick={()=>{const reason=window.prompt('Reason for reporting this post (optional):');if(reason===null)return;interact('report','/api/social/report',{postId:post.id,reason});}}>Report</button>}
   </div>
  </footer>
  {showComments&&<CommentSection postId={post.id}/>}
  {editPost&&<Compose post={post} close={()=>setEditPost(false)}/>}
  {limitOpen&&<DailyPostLimitPopup onClose={()=>setLimitOpen(false)}/>}
 </article>;
}
const formats=[['carousel','Carousel','photos'],['link','External link','chain'],['reel','Reel','film'],['text','Text','type'],['grid','Grid','grid'],['blog','Blog','blog']];
function FormatNotice({kind,close}){
 const ref=useRef(null);
 useEffect(()=>{
  const dialog=ref.current;dialog.showModal();
  return ()=>dialog.close();
 },[]);
 return <dialog ref={ref} className="format-notice" aria-labelledby="access-title" aria-describedby="access-detail"
  onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current)close();}}>
  <div><span><Icon name="lock" size={26}/></span>
   <h2 id="access-title">{kind==='grid'?'Grid is for fansites only':'Blog posts are for idols and fansites'}</h2>
   <p id="access-detail">{kind==='grid'?'Only approved fansites can publish a photo spread. You can still share these photos as a carousel.':'Only idols and approved fansites can publish blog posts. Everyone can read them in Social.'}</p>
   <button type="button" onClick={close}>Got it</button>
  </div>
 </dialog>;
}
function LinkOptions({url,setUrl,source,preview,pickCover,clearCover}){
 const [expanded,setExpanded]=useState(false);
 return <section className="external-options">
  <p className="social-post-ownership-warning" id="social-post-ownership-warning">Please only add posts you've created here. If you're found to be in violation of this you may be banned from posting :(</p>
  <label className="studio-field">Instagram or TikTok post link
   <input type="url" aria-describedby="social-post-ownership-warning" value={url} required inputMode="url"
    onChange={e=>{setUrl(e.target.value);setExpanded(false);}} placeholder="Paste a public post link"
    onPaste={e=>{const link=e.clipboardData.getData('text').match(/https:\/\/[^\s<>"']+/i)?.[0]?.replace(/[),.;]+$/,'');
     if(link&&sourceUrl(link)){e.preventDefault();setUrl(link);setExpanded(false);}}}/>
  </label>
  {url.trim()&&!source&&<p className="studio-problem">Use a public Instagram post or Reel, or a TikTok post or share link.</p>}
  {source&&<div className="external-preview">
   <div><Icon name="chain" size={18}/><strong>{source.platform}</strong>
    {source.embedId?<button type="button" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}>{expanded?'Hide preview':'Preview post'}</button>:
     <a href={source.url} target="_blank" rel="noopener noreferrer">View original <Icon name="external" size={14}/></a>}
   </div>
   {expanded&&source.embedId&&<Media post={source} key={source.url}/>}
  </div>}
  <div className="link-cover">
   {preview?<img src={preview} alt="Profile grid cover"/>:<span><Icon name="photos" size={23}/></span>}
   <div><strong>Profile cover</strong><small>Optional · Only on your grid</small>
    <label>{preview?'Change cover':'Choose cover'}<input type="file" className="visually-hidden" accept={PROFILE_IMAGE_ACCEPT} onChange={pickCover}/></label>
    {preview&&<button type="button" onClick={clearCover}>Use original embed preview</button>}
   </div>
  </div>
 </section>;
}

export function Compose({close,post=null,onPublished}){
 const {data,run,message,refresh}=useApp(),editing=!!post;
 const [kind,setKind]=useState(post?.media?.kind||(post?.url?'link':'text'));
 const [caption,setCaption]=useState(post?.caption||''),[url,setUrl]=useState(post?.url||''),[category,setCategory]=useState(post?.category||'fan');
 const [cover,setCover]=useState(post?.hasCustomThumbnail?post.thumbnailUrl:null);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[limitOpen,setLimitOpen]=useState(false);
 const [confirmDelete,setConfirmDelete]=useState(false),[deleting,setDeleting]=useState(false);
 const input=useRef(null),problem=useRef(null);
 const [locked,setLocked]=useState('');
 const allowed=key=>canPublish(key,{fansite:data.social.myProfile?.fansite,idol:data.me?.role==='idol'});
 const draft=useMediaDraft(post?.media);
 const {photos,clip,layout,texts,focus}=draft,linked=kind==='link',source=linked&&sourceUrl(url);
 const photoFormat=['carousel','grid','blog'].includes(kind),native=photoFormat||kind==='reel';
 const author=editing?data.social.profiles?.[post.authorId]:data.social.myProfile;
 const minimum=linked?6:kind==='text'?1:0;
 const mediaReady=kind==='reel'?editing||clip?.end>0:!photoFormat||
  (photos.length>=(kind==='grid'?2:1)&&(kind!=='blog'||!blogError(texts,photos.length)));
 const ready=!busy&&(post?.repostOf||allowed(kind))&&caption.trim().length>=minimum&&(!linked||source)&&mediaReady;
 const dirty=caption!==(post?.caption||'')||url!==(post?.url||'')||category!==(post?.category||'fan')||
  cover!==(post?.hasCustomThumbnail?post.thumbnailUrl:null)||(!editing&&(photos.length||clip))||
  (editing&&((kind==='grid'&&layout!==post.media.layout)||
   photos.some((item,i)=>item.alt!==post.media.images[i].alt||item.text!==post.media.images[i].text||item.focus!==post.media.images[i].focus)));
 function cancel(){
  if(!busy&&!deleting&&(!dirty||window.confirm('Discard your changes?')))close();
 }
 useEffect(()=>{
  function escape(e){
   if(e.key!=='Escape'||e.defaultPrevented)return;
   e.preventDefault();
   if(locked){setLocked('');return;}
   if(confirmDelete){if(!deleting)setConfirmDelete(false);return;}
   cancel();
  }
  function warn(e){if(dirty||busy){e.preventDefault();e.returnValue='';}}
  document.addEventListener('keydown',escape);
  window.addEventListener('beforeunload',warn);
  return ()=>{document.removeEventListener('keydown',escape);window.removeEventListener('beforeunload',warn);};
 });
 useEffect(()=>{if(error)problem.current?.scrollIntoView({block:'nearest'});},[error]);
 async function pickCover(e){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  setError('');setBusy('Preparing cover…');
  try{setCover(await preparePhoto(file,{maxSide:1200,maxChars:1500000}));}
  catch(err){setError(err.message);}finally{setBusy('');}
 }
 async function submit(e){
  e.preventDefault();if(!ready)return;
  setBusy(!editing&&native?(kind==='reel'?'Processing Reel…':'Uploading photos…'):'Saving…');setError('');
  try{
   const payload={caption,category,url:linked?url.trim():null,...(editing?{postId:post.id}:{}),
    ...(linked&&cover?.startsWith('data:')?{thumbnailDataUrl:cover}:post?.hasCustomThumbnail&&!cover?{clearThumbnail:true}:{}),
    ...(editing&&photoFormat&&!post.repostOf?{alts:photos.map(p=>p.alt),...(kind==='grid'?{layout,focus}:kind==='blog'?{texts}:{})}:{})};
   const files=!editing&&native;
   const body=files?await draft.upload(kind,{caption,category}):payload;
   const result=await api(editing?'/api/social/post-edit':files?'/api/social/upload':'/api/social/post',{method:'POST',body});
   // A successful publication must not be retried if only reloading the feed fails.
   let refreshed=true;
   try{await refresh();}catch{refreshed=false;}
   if(!editing)onPublished?.(result.postId,category);
   message(!refreshed?'Saved. Refresh Social to see your post.':editing?'Post updated ♡':'Post published. +'+result.fanXPAwarded+' Fan XP');
   close();
  }catch(err){if(err.message===FAN_POST_LIMIT_MESSAGE)setLimitOpen(true);else setError(err.message);}
  finally{setBusy('');}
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
 function addTag(tag){
  const sep=caption&&!/\s$/.test(caption)?' ':'';
  const next=caption+sep+tag;
  if(next.length>650)return;
  setCaption(next);input.current?.focus();
  requestAnimationFrame(()=>input.current?.setSelectionRange(next.length,next.length));
 }
 const tags=suggestedTags(data.members||[],data.social.topHashtags);
 const sheet=<div className="post-studio" role={editing?'dialog':undefined} aria-modal={editing?'true':undefined} aria-label={editing?'Edit Social post':undefined}>
  <form onSubmit={submit}>
   <header className="studio-top"><div>
    <button type="button" aria-label="Close post editor" onClick={cancel} disabled={!!busy||deleting}><Icon name="back"/><span>Cancel</span></button>
    <h1>{editing?'Edit post':'New post'}</h1>
    <button className="studio-publish" type="submit" aria-label={editing?'Save changes':'Publish post'} disabled={!ready}>{busy?'…':editing?'Save':'Post'}</button>
   </div></header>
   <fieldset disabled={!!busy||deleting} className="studio-body">
    {!post?.media&&<div role="group" aria-label="Post type" className="format-picker">
     {formats.filter(([key])=>!editing||['text','link'].includes(key)).map(([key,label,icon])=>
      <button type="button" key={key} aria-label={label} aria-pressed={kind===key} title={!allowed(key)?label+' (locked)':undefined}
       onClick={()=>{if(!allowed(key)){setLocked(key);return;}setKind(key);setError('');}}>
       <span className="format-symbol"><Icon name={icon} size={23}/>{!allowed(key)&&<i><Icon name="lock" size={12}/></i>}</span>{label}
      </button>)}
    </div>}
    <div className="studio-byline">
     <Avatar profile={author} size="sm"/><div><strong>@{author?.handle||'fan'} <VerifiedStar profile={author}/></strong>
     <small><Icon name="globe" size={13}/>Public · {category==='fansite'?'Fansites':'Fan community'}</small></div>
     {author?.fansite&&<select aria-label="Publish to" value={category} onChange={e=>setCategory(e.target.value)}><option value="fan">Community</option><option value="fansite">Fansites</option></select>}
    </div>
    {error&&<p ref={problem} role="alert" className="studio-problem">{error}</p>}
    {busy&&<p className="studio-busy" role="status">{busy}</p>}
    <div className={'studio-layout format-'+kind+(native||linked?' with-media':'')}>
     {native&&<div className="studio-asset">
      {editing&&(kind==='reel'||post.repostOf)?<PostMedia media={post.media}/>:
       photoFormat?<PhotoEditor kind={kind} draft={draft} busy={!!busy} setBusy={setBusy} setError={setError} editing={editing}/>:
        <ReelEditor draft={draft} busy={!!busy} setError={setError}/>}
     </div>}
     {linked&&<LinkOptions url={url} setUrl={setUrl} source={source} preview={cover} pickCover={pickCover} clearCover={()=>setCover(null)}/>}
     <div className="studio-copy">
      {kind!=='text'&&<label htmlFor="studio-caption">{kind==='blog'?'Blog title':'Caption'} <small>{linked?'At least 6 characters':'Optional'}</small></label>}
      <textarea id="studio-caption" aria-label={kind==='text'?'Post text':kind==='blog'?'Blog title':'Caption'} dir="auto" ref={input} value={caption} rows={kind==='text'?5:3}
       minLength={minimum} maxLength={650} required={minimum>0} placeholder={kind==='text'?'What’s on your mind?':kind==='blog'?'Give your story a title…':'Write a caption…'}
       onChange={e=>setCaption(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&ready){e.preventDefault();e.currentTarget.form.requestSubmit();}}}/>
      <div className="caption-tools">
       <button type="button" onClick={()=>addTag('#')} disabled={caption.length>648}><Icon name="hash" size={18}/>Hashtag</button>
       <span className={caption.length>600?'near-limit':''}>{caption.length} / 650</span>
      </div>
      <div className="quick-tags" role="group" aria-label="Suggested hashtags">{tags.map(tag=><button type="button" key={tag}
       disabled={caption.length+tag.length+(caption&&!/\s$/.test(caption)?1:0)>650} onClick={()=>addTag(tag)}>{tag}</button>)}</div>
      {native&&!editing&&<p className="upload-guidance">Only share {kind==='reel'?'video and audio':'photos'} you have permission to post.</p>}
     </div>
    </div>
    {editing&&<button className="social-delete-post-button" type="button" onClick={()=>setConfirmDelete(true)}>Delete post permanently</button>}
   </fieldset>
  </form>
  {locked&&<FormatNotice kind={locked} close={()=>setLocked('')}/>}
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
 </div>;
 return editing?createPortal(<div className="react-modal-cover social-compose-cover-overlay">{sheet}</div>,document.body):sheet;
}
function EmptyFeed({tab,query,onReset}){
 const {data,navigate}=useApp();
 if(tab==='following'&&!data.me)return <Empty title="Follow your favorite creators" detail="Sign in to see their posts here." action={<button className="action secondary" onClick={()=>navigate('profile')}>Sign in</button>}/>;
 const reset=<button className="action secondary" onClick={onReset}>{query.trim()?'Clear filters':'Browse recent posts'}</button>;
 if(query.trim())return <Empty title="No matching posts" detail="Try a different hashtag or username." action={reset}/>;
 if(tab==='following')return <Empty title="No recent posts from people you follow" detail="Tap a username in the feed to follow a creator." action={reset}/>;
 if(tab==='blogs')return <Empty title="No blog posts yet" detail="Photo stories from idols and approved fansites will appear here." action={reset}/>;
 if(tab==='fansites')return <Empty title="No recent fansite posts" action={reset}/>;
 return <Empty title="No posts yet" detail="Share a thought, photo carousel, Reel or link."/>;
}

export function SocialPage(){
 const {data,navigate,routeDetail,message}=useApp(),[feed,setFeed]=useState(initialFeed);
 const back=useRef(null),published=useRef(null);
 const social=data?.social||{};
 const {tab,query}=feed;
 const {posts,total}=useMemo(()=>browseFeed(social,feed),[social,feed]);
 useEffect(()=>{
  if(routeDetail==='new')return;
  if(published.current){
   const postId=published.current;published.current=null;
   requestAnimationFrame(()=>document.getElementById('post-'+postId)?.scrollIntoView({block:'start'}));
  }else if(back.current!=null){
   const y=back.current;requestAnimationFrame(()=>window.scrollTo({top:y,behavior:'instant'}));
  }
  back.current=null;
 },[routeDetail]);
 function closeComposer(){
  if(back.current!=null||(window.history.state?.fromPlus&&!published.current))window.history.back();
  else window.location.replace('#/community');
 }
 if(routeDetail==='new'&&data.me)return <Compose close={closeComposer} onPublished={(id,category)=>{
  published.current=id;setFeed({...initialFeed,tab:category==='fansite'?'fansites':'recent'});
 }}/>;
 function setQuery(query){setFeed({...initialFeed,tab,query});}
 function setTab(tab){setFeed({...initialFeed,tab,query});}
 return <main className="view social-page">
  <h1 className="visually-hidden">Social</h1>
  <OfficialAndDiary/>
  <div className="social-feed-heading"><h2>Fan posts</h2>
   {isFan(data.me)&&<button className="text-link find-fans-link" onClick={()=>navigate('messages','friends')}><Icon name="community" size={16}/>Find fans</button>}
   <button className="action primary" onClick={()=>{back.current=window.scrollY;message('');navigate('community','new');}}><Icon name="plus" size={17}/> New Post</button>
  </div>
  <div className="social-search"><Icon name="community"/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search hashtags or usernames" aria-label="Search Social posts"/>{query&&<button onClick={()=>setQuery('')} aria-label="Clear search"><Icon name="x" size={16}/></button>}</div>
  <div className="tag-strip"><small>Hashtags</small>
   {suggestedTags(data.members||[],social.topHashtags).map(tag=>{
    const active=query.trim().toLowerCase()===tag.toLowerCase();
    return <button key={tag} aria-pressed={active} onClick={()=>setQuery(active?'':tag)}>{tag}</button>;
   })}
  </div>
  <div className="segmented-tabs social-tabs" role="group" aria-label="Filter posts">{[['recent','Recent'],['top','Top'],['following','Following'],['blogs','Blogs'],['fansites','Fansites']].map(([key,label])=><button key={key} aria-pressed={tab===key} className={tab===key?'selected':''} onClick={()=>setTab(key)}>{label}</button>)}</div>
  {tab==='fansites'&&<div className="react-note"><strong>Fansites Program</strong><p>Approved fansites can share photography and performance media. Management approval is required.</p><button className="text-link" onClick={()=>navigate('fansites')}>Apply or view fansites →</button></div>}
  <div className="social-column">
   {posts.map(p=><PostCard key={p.id} post={p} author={social.profiles?.[p.authorId]}/>)}
   {!total&&<EmptyFeed tab={tab} query={query} onReset={()=>setFeed(initialFeed)}/>}
   {posts.length<total&&<button className="action secondary social-more" onClick={()=>setFeed({...feed,limit:feed.limit+PAGE_SIZE})}>Show more posts ({posts.length} of {total})</button>}
  </div>
 </main>;
}
