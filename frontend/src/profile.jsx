import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useApp} from './state';
import {Avatar,Badge,Empty,Heading,Icon,VerifiedStar,rankTone,VipBadge} from './ui';
import {api,dateLabel,number} from './api';
import {CropPhoto,preparePhoto,PROFILE_IMAGE_ACCEPT} from './photo-crop';
import {Spread} from './post-media';
import {PostCard} from './social';
import {profileTabs,profilePosts,isTextPost} from './social-browsing.mjs';
import {FriendActions} from './fan-messages';
import {isFan} from './fan-state';
export function AccountAccess({posting=false}){
 const {signIn,message,navigate}=useApp();
 const [mode,setMode]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[displayName,setDisplayName]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();setBusy(true);try{await signIn(mode,{email,password,...(mode==='register'?{displayName}:{})});}catch(err){message(err.message);}finally{setBusy(false);}}
 return <main className="view auth-view"><div className="auth-panel">
  {posting&&<button type="button" className="text-link" onClick={()=>navigate('community')}><Icon name="back" size={17}/>Back to Social</button>}
  <span className="auth-star">✦</span><span className="eyebrow">{posting?'NEW POST':'THE USA50 UNIVERSE'}</span><h1>{mode==='login'?posting?'Sign in to post':'Welcome back ♡':'Join the fandom ✦'}</h1>
  <p>{posting?'Share a photo carousel, a Reel, a text post or a link from TikTok or Instagram.':'Sign in to collect photocards, save your oshi, follow other fans, and enter free fancall lotteries.'}</p>
  <div className="segmented-tabs"><button className={mode==='login'?'selected':''} onClick={()=>setMode('login')}>Log in</button><button className={mode==='register'?'selected':''} onClick={()=>setMode('register')}>Create account</button></div>
  <form className="react-form" onSubmit={submit}>
   {mode==='register'&&<label>Display name<input required minLength={2} maxLength={36} value={displayName} onChange={e=>setDisplayName(e.target.value)} autoComplete="name"/></label>}
   <label>Email<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
   <label>Password<input type="password" required minLength={mode==='register'?8:1} autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label>
   <button className="action primary full" disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':'Create fan account'}</button>
  </form><small>Existing USA50 accounts work in the React app. No data migration is needed.</small>
 </div></main>;
}
function TemporaryPasswordForm(){
 const {data,message,refresh}=useApp();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function change(e){
  e.preventDefault();
  if(busy)return;
  const form=e.currentTarget,fields=new FormData(form);
  const currentPassword=fields.get('currentPassword'),newPassword=fields.get('newPassword');
  if(newPassword!==fields.get('confirmPassword')){setError('The new passwords do not match.');return;}
  setBusy(true);setError('');
  try{
   await api('/api/account/change-password',{method:'POST',body:{currentPassword,newPassword}});
  }catch(err){setError(err.message);setBusy(false);return;}
  // The server invalidates all prior sessions when the password changes.
  form.reset();
  localStorage.removeItem('usa50_dev_token');
  message('Password updated. Sign in again with your new password.');
  try{await refresh();}catch{window.location.reload();}
 }
 return <section className="auth-panel temporary-password" aria-labelledby="temporary-password-heading">
  <h2 id="temporary-password-heading">Change your temporary password</h2>
  <p>Choose a new password to unlock your account features. You’ll need to sign in again afterward.</p>
  <form className="react-form" onSubmit={change}>
   <input type="hidden" autoComplete="username" value={data.me.email||''}/>
   <label>Current password<input type="password" name="currentPassword" autoComplete="current-password" required/></label>
   <label>New password<input type="password" name="newPassword" autoComplete="new-password" minLength={12} maxLength={128} required aria-describedby="new-password-rules"/>
    <small id="new-password-rules">Use 12–128 characters with uppercase and lowercase letters and a number.</small>
   </label>
   <label>Confirm new password<input type="password" name="confirmPassword" autoComplete="new-password" minLength={12} maxLength={128} required/></label>
   {error&&<strong role="alert">{error}</strong>}
   <button type="submit" className="action primary full" disabled={busy}>{busy?'Updating…':'Change password'}</button>
  </form>
 </section>;
}
function EditProfile({profile,close}){
 const {data,run,message}=useApp();
 const isIdol=profile.verifiedIdol,staff=profile.verifiedStaff;
 const [handle,setHandle]=useState(profile.handle||''),[bio,setBio]=useState(profile.bio||''),[oshi,setOshi]=useState(profile.oshiIds||[]);
 const [ring,setRing]=useState(profile.ring||'classic'),[color,setColor]=useState(profile.idolBorderColor||'#E63A84');
 const [avatarUrl,setAvatarUrl]=useState(null),[cropSource,setCropSource]=useState(null),[busy,setBusy]=useState(false),[preparing,setPreparing]=useState(false);
 const members=data?.members||[];
 function toggleOshi(id){setOshi(arr=>arr.includes(id)?arr.filter(x=>x!==id):[...arr,id]);}
 async function save(e){
  e.preventDefault();setBusy(true);
  try{
   const body={bio};
   if(!isIdol){body.handle=handle;body.oshiIds=oshi;}
   if(isIdol)body.idolBorderColor=color;
   if(!isIdol&&!staff)body.ring=ring;
   if(avatarUrl)body.avatarUrl=avatarUrl;
   await run('/api/social/profile',body);
   message('Profile updated ♡');close();
  }catch(err){message(err.message);}finally{setBusy(false);}
 }
 return <div className="react-modal-cover" role="presentation" onMouseDown={e=>e.target===e.currentTarget&&close()}>
  <div className="react-modal" role="dialog" aria-modal="true" aria-label="Edit your profile">
   <header><h2>Edit profile</h2><button aria-label="Close" onClick={close}><Icon name="x"/></button></header>
   <form className="react-form" onSubmit={save}>
    <label>Profile picture (automatically converts and compresses large photos; drag and zoom to crop)
     <input type="file" accept={PROFILE_IMAGE_ACCEPT} disabled={preparing||busy} onChange={async e=>{
      const file=e.target.files?.[0];e.target.value='';if(!file)return;
      setPreparing(true);
      try{setCropSource(await preparePhoto(file,{maxChars:950000}));}
      catch(err){message(err.message||'This photo could not be converted. Please choose another image.');}
      finally{setPreparing(false);}
     }}/>
     <small>iPhone HEIC/HEIF, JPEG, PNG, WebP, AVIF and other compatible photos are resized and converted automatically.</small>
     {preparing&&<span className="profile-photo-preparing" role="status">Preparing and compressing photo…</span>}
    </label>
    {(avatarUrl||profile.avatarUrl)&&<div className="profile-avatar-preview"><img src={avatarUrl||profile.avatarUrl} alt="Profile photo preview"/></div>}
    {isIdol?<><p className="fineprint">Official verified username: @{profile.handle}</p><label>Idol border color<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label></>:
     <label>Username<input value={handle} minLength={3} maxLength={22} pattern="[A-Za-z][A-Za-z0-9_]{2,21}" onChange={e=>setHandle(e.target.value)} required/><small>Unique, 3–22 letters, numbers or underscores.</small></label>}
    <label>Bio<textarea value={bio} maxLength={180} rows={3} onChange={e=>setBio(e.target.value)} placeholder="Tell USA50 fans about yourself…"/></label>
    {!isIdol&&<fieldset className="oshi-fieldset"><legend>Your Oshi / Bias (choose multiple)</legend><div className="oshi-options">{members.map(m=><label key={m.id} className={oshi.includes(m.id)?'on':''}><input type="checkbox" checked={oshi.includes(m.id)} onChange={()=>toggleOshi(m.id)}/><Avatar member={m} size="xs"/><span>{m.name}</span></label>)}</div><small>Your selected oshis appear as badges next to your VIP and rank.</small></fieldset>}
    {!isIdol&&!staff&&<label>Profile picture border<select value={ring} onChange={e=>setRing(e.target.value)}>
     <option value="classic">Classic</option><option value="rank-auto">Automatic fan-rank award</option>{(profile.unlockedRings||[]).filter(x=>x!=='classic').map(r=><option key={r} value={r}>{r.replaceAll('-',' ')}</option>)}
    </select></label>}
    <button disabled={busy||preparing} className="action primary full">{preparing?'Preparing photo…':busy?'Saving…':'Save profile'}</button>
   </form>
  </div>
  {cropSource&&<CropPhoto source={cropSource} title="Crop your profile picture" outputSize={300} maxChars={182000}
    onCancel={()=>setCropSource(null)} onSave={image=>{setAvatarUrl(image);setCropSource(null);}}/>}
 </div>;
}
function PostThumbnail({post}){
 const [thumbnail,setThumbnail]=useState(post.thumbnailUrl||null);
 const [retry,setRetry]=useState(0),[resolved,setResolved]=useState(null);
 useEffect(()=>{
  let active=true;
  setThumbnail(post.thumbnailUrl||null);
  setRetry(0);setResolved(null);
  // The profile grid uses the exact saved thumbnail for the same Social post.
  // Older posts without a saved cover are resolved through their source URL.
  if(!String(post.thumbnailUrl||'').startsWith('/api/social/thumbnail/')){
   api('/api/social/resolve?postId='+encodeURIComponent(post.id))
    .then(result=>{if(active){setResolved(result);if(result?.thumbnailUrl)setThumbnail(result.thumbnailUrl);}})
    .catch(()=>{});
  }
  return ()=>{active=false;};
 },[post.id,post.url,post.thumbnailUrl]);
 async function retryThumbnail(){
  if(retry>0){setThumbnail(null);return;}
  setRetry(1);
  try{
   const fresh=await api('/api/social/resolve?postId='+encodeURIComponent(post.id));
   setThumbnail(fresh?.thumbnailUrl&&fresh.thumbnailUrl!==thumbnail?fresh.thumbnailUrl:null);
  }catch{setThumbnail(null);}
 }
 return <span className="profile-post-image">
  {thumbnail?<img src={thumbnail} alt={post.caption?'Thumbnail for '+post.caption.slice(0,80):'Post thumbnail'} loading="lazy" onError={retryThumbnail}/>:
   <ProfileEmbedPreview post={resolved||post}/>}
 </span>;
}
function ProfileEmbedPreview({post}){
 // No custom image? Show the source's own embed as the grid fallback.
 // The React Social feed continues using the same unmodified iframe source.
 const kind=String(post.embedKind||''),id=String(post.embedId||'');
 const src=kind==='tiktok'&&/^\d{12,25}$/.test(id)?
  'https://www.tiktok.com/player/v1/'+id+'?controls=0':
  ['p','reel','tv'].includes(kind)&&/^[a-zA-Z0-9_-]{5,32}$/.test(id)?
   'https://www.instagram.com/'+kind+'/'+id+'/embed/':null;
 return <span className="profile-post-embed-fallback" aria-label={'Embedded '+(post.platform||'Social')+' preview'}>
  {src?<iframe src={src} title="Original embedded post preview" tabIndex={-1} loading="lazy" aria-hidden="true" />:
   <span className="profile-post-fallback" aria-hidden="true">{post.platform==='TikTok'?'♪':'◎'}</span>}
 </span>;
}
function ProfilePostTile({post,onOpen}){
 return <div className="profile-post-tile">
  <button type="button" className="profile-post-open" onClick={()=>onOpen(post.id)} aria-label={'View '+(post.caption||'post')+' in scrolling profile feed'}>
   {post.media?.kind==='grid'?<Spread images={post.media.images} layout={post.media.layout}/>:
    post.media?<img src={post.media.poster} loading="lazy" alt={post.media.images?.[0]?.alt||post.caption||'Post cover'}/>:
    <PostThumbnail post={post}/>}
   <span className="post-format-badge" aria-hidden="true">
    <Icon name={({reel:'film',grid:'grid',blog:'blog',carousel:'photos'})[post.media?.kind]||'chain'} size={18}/>
    {post.media?.images?.length}
   </span>
  </button>
 </div>;
}
function ProfilePostFeed({profile,posts,selectedPostId,onClose,profiles,section}){
 const scroller=useRef(null),nodes=useRef(new Map());
 useEffect(()=>{
  const onKey=e=>{if(e.key==='Escape'&&!e.defaultPrevented)onClose();};
  window.addEventListener('keydown',onKey);
  return ()=>window.removeEventListener('keydown',onKey);
 },[onClose]);
 useEffect(()=>{
  const frame=window.requestAnimationFrame(()=>{
   const item=nodes.current.get(selectedPostId);
   if(item&&scroller.current)scroller.current.scrollTop=item.offsetTop;
  });
  return ()=>window.cancelAnimationFrame(frame);
 },[selectedPostId]);
 return createPortal(<div className="profile-feed-overlay social-page" role="dialog" aria-modal="true" aria-label={section+' · @'+profile.handle}>
  <header className="profile-feed-header">
   <button className="profile-feed-back" onClick={onClose} type="button" aria-label="Back to profile grid"><Icon name="back" size={21}/></button>
   <div><strong>@{profile.handle}</strong><small>{section} · {posts.length} total</small></div>
   <button className="profile-feed-close" onClick={onClose} type="button" aria-label="Close profile feed"><Icon name="x" size={21}/></button>
  </header>
  <div className="profile-feed-scroller" ref={scroller}>
   <div className="profile-feed-list social-column">
    {posts.map(post=><div key={post.id} className="profile-feed-entry" ref={node=>{if(node)nodes.current.set(post.id,node);else nodes.current.delete(post.id);}}>
     <PostCard post={post} author={profiles[post.authorId]} onOpenProfile={onClose}/>
    </div>)}
   </div>
   <div className="profile-feed-end">You’re all caught up ♡</div>
  </div>
 </div>,document.body);
}
export function ProfilePage(){
 const {data,selectedProfile,setSelectedProfile}=useApp(),[lookup,setLookup]=useState(null);
 const me=data?.me;
 const known=data?.social?.profiles?.[selectedProfile];
 const needsLookup=Boolean(isFan(me)&&selectedProfile&&!known&&!selectedProfile.startsWith('idol:'));
 useEffect(()=>{
  if(!needsLookup)return;
  const ctl=new AbortController();setLookup(null);
  api('/api/fans/profile?userId='+encodeURIComponent(selectedProfile),{signal:ctl.signal})
   .then(result=>{if(!ctl.signal.aborted&&result.uid===me.id)setLookup({id:selectedProfile,profile:result.profile});})
   .catch(()=>{if(!ctl.signal.aborted)setLookup({id:selectedProfile,profile:null});});
  return ()=>ctl.abort();
 },[needsLookup,selectedProfile,me?.id,data?.social]);
 if(!me&&!known?.verifiedIdol)return <AccountAccess/>;
 if(needsLookup&&lookup?.id!==selectedProfile)return <div className="view" role="status">Opening profile…</div>;
 const virtualId=selectedProfile?.startsWith('idol:')?selectedProfile.slice(5):null;
 const memberId=virtualId||(selectedProfile?known:data.social.myProfile)?.idolId;
 const idolMember=data.members.find(x=>x.id===memberId);
 const virtualIdol=virtualId&&idolMember?{id:selectedProfile,verifiedIdol:true,displayName:idolMember.name,handle:idolMember.name.replace(/[^a-z0-9]/gi,''),idolId:idolMember.id,oshiCount:0,bio:''}:null;
 const profile=selectedProfile?(known||virtualIdol||(needsLookup&&lookup?.profile)):data?.social?.myProfile;
 if(!profile)return <Empty title="Profile unavailable" action={<button className="action secondary" onClick={()=>setSelectedProfile(null)}>My profile</button>}/>;
 // Switching profiles on this route must clear the previous grid, feed and editor.
 return <ProfileDetails key={profile.id} profile={profile} idolMember={idolMember} virtualIdol={virtualIdol}/>;
}
function ProfileDetails({profile,idolMember,virtualIdol}){
 const {data,setSelectedProfile,setSelectedIdolId,navigate,signOut,run,message}=useApp();
 const [editing,setEditing]=useState(false),[tab,setTab]=useState('posts'),[feedStart,setFeedStart]=useState(null);
 const own=data.me?.id===profile.id,isIdol=profile.verifiedIdol;
 const tabs=profileTabs(profile,data.me?.id);
 const items=profilePosts(data.social||{},profile,data.me?.id,tab);
 // Mixed collections (Saved, Hashtag and Hearted) keep their written posts
 // in a readable list without creating empty slots in the media gallery.
 const tiles=items.filter(post=>!isTextPost(post)),written=items.filter(isTextPost);
 async function follow(){if(!data.me){setSelectedProfile(null);return;}if(virtualIdol){message('This idol has not activated their profile yet.');return;}try{await run('/api/social/follow',{userId:profile.id});}catch(err){message(err.message);}}
 function openOshi(id){const idol=Object.values(data?.social?.profiles||{}).find(p=>p?.verifiedIdol&&p.idolId===id);
  navigate('profile');setSelectedProfile(idol?.id||'idol:'+id);
 }
 return <main className="view profile-view">
  {own&&data.me.mustChangePassword&&<TemporaryPasswordForm/>}
  {!own&&<button className="text-link profile-back" onClick={()=>setSelectedProfile(null)}><Icon name="back" size={16}/> {data.me?'My profile':'Sign in'}</button>}
  {isIdol?<section className="official-identity">
   <div className="official-portrait"><Avatar member={idolMember} profile={profile} size="xl" withAward/></div>
   <div className="official-person">
    <span className="eyebrow">Official idol profile</span>
    <h1>{idolMember?.name||profile.displayName} <VerifiedStar profile={profile}/></h1>
    <p>@{profile.handle} · {idolMember?.team||'USA50'}</p>
   </div>
   <div className="oshi-total"><strong>{number(profile.oshiCount||0)}</strong><span>Oshi fans</span></div>
   {profile.bio&&profile.bio!=='Sharing my USA50 fan moments ♡'&&<p className="official-bio">{profile.bio}</p>}
   {idolMember&&<div className="official-profile-links">
    <button className="action secondary" onClick={()=>{setSelectedIdolId(idolMember.id);navigate('idols',idolMember.id);}}>View biography <Icon name="chevron" size={15}/></button>
    {isFan(data.me)&&<button className="action secondary" onClick={()=>navigate('messages','idol:'+idolMember.id)}><Icon name="messages" size={16}/>Idol messages</button>}
   </div>}
  </section>:<>
  <div className="profile-head">
   <div className="profile-name"><h1>@{profile.handle}</h1><VerifiedStar profile={profile}/></div>
   {own&&<button className="icon-round" aria-label="Edit settings" onClick={()=>setEditing(true)}><Icon name="settings"/></button>}
  </div>
  <div className="profile-top"><Avatar member={idolMember} profile={profile} size="xl" withAward/>
   <div className="profile-stats">
    <div><strong>{profile.postsCount||0}</strong><small>Posts</small></div><div><strong>{number(profile.followers||0)}</strong><small>Followers</small></div><div><strong>{number(profile.following||0)}</strong><small>Following</small></div>
   </div>
  </div>
  <div className="profile-bio"><strong>{profile.displayName}</strong><p>{profile.bio||'Part of the USA50 universe ♡'}</p>
   <div className="profile-badges">{Number(profile.vipRank)>0&&<button type="button" className="vip-badge-button" onClick={()=>navigate('vip')} title="View VIP benefits and progress"><VipBadge level={profile.vipRank}/></button>}<button type="button" className={'rank-badge-link rank-tone-'+rankTone(profile.rank)} onClick={()=>navigate('rankings')} title="View the top 100 fan rankings"><Badge>♛ {profile.rank?'Rank #'+profile.rank:'Unranked'} <Icon name="chevron" size={12}/></Badge></button><Badge>{number(profile.fanXP)} Fan XP</Badge>{(profile.oshiIds||[]).map(id=><button key={id} className="oshi-profile-link" type="button" onClick={()=>openOshi(id)} title="Open oshi profile"><Badge tone="pink">♡ {data?.members?.find(m=>m.id===id)?.name||id} Oshi <Icon name="chevron" size={12}/></Badge></button>)}</div>
  </div>
  </>}
  <div className="row-actions profile-buttons">{own?<><button className="action secondary" onClick={()=>setEditing(true)}>{isIdol?'Edit idol profile':'Edit profile / Oshi settings'}</button>{isFan(data.me)&&<button className="action secondary" onClick={()=>navigate('messages','friends')}><Icon name="community" size={16}/>Friends</button>}<button className="action soft" onClick={signOut}>Sign out</button></>:<>
   {!virtualIdol&&<button className="action primary" onClick={follow}>{!data.me?'Sign in to follow':profile.isFollowing?'Following':'Follow +'}</button>}
   <FriendActions person={profile} details/>
  </>}</div>
  {tabs.length>1&&<div className="segmented-tabs profile-tabs" role="group" aria-label="Profile posts">{tabs.map(([key,name])=><button key={key} className={tab===key?'selected':''} aria-pressed={tab===key} onClick={()=>{setFeedStart(null);setTab(key);}}>{name}</button>)}</div>}
  {tiles.length>0&&<div className="profile-post-grid">{tiles.map(post=>
   <ProfilePostTile key={post.id} post={post} onOpen={setFeedStart}/>)}</div>}
  {written.length>0&&<section className="profile-text-feed social-page" aria-label="Text posts">
   <div className="social-column">{written.map(post=>
    <PostCard key={post.id} post={post} author={data.social.profiles?.[post.authorId]}/>)}</div>
  </section>}
  {!items.length&&<Empty title={tab==='posts'?'No media posts yet':tab==='text'?'No text posts yet':'No posts in this section'}
   detail={tab==='saved'?'Tap Save on a post to find it here.':isIdol&&tab==='hashtag'?'Posts with #'+profile.handle+' will appear here.':
    tab==='posts'?'Photos, Reels and shared links appear here.':tab==='text'?'Written updates appear here.':'This section is empty.'}/>}
  {feedStart&&tiles.some(post=>post.id===feedStart)&&<ProfilePostFeed profile={profile} section={tabs.find(([key])=>key===tab)?.[1]}
   posts={tiles} selectedPostId={feedStart} profiles={data?.social?.profiles||{}} onClose={()=>setFeedStart(null)}/>}
  {editing&&own&&<EditProfile profile={profile} close={()=>setEditing(false)}/>}
 </main>;
}
