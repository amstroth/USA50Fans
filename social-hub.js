'use strict';
const vipProgram=require('./vip-program.js');
const {idolIds}=require('./idol-roster.js');
const {canPublish,blogError,GRID_OPTIONS,cropFocus}=require('./social-formats.mjs');
const {sourceUrl}=require('./social-links.mjs');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const FAN_DAILY_POST_LIMIT=5;
const FAN_DAILY_POST_LIMIT_MESSAGE="Woah slow down there. Only 5 posts are allowed per day. Make sure you're only posting your own content. <#3";
/**
 * USA50 Social Hub development module.
 * Web preview only: reward credits, event perks and entry tickets are not redeemable.
 * Uses the existing single-process JSON store; migrate counters/votes to transactional
 * PostgreSQL tables before accepting real-money or contest entries.
 */
module.exports=function makeSocial({db,save,id,bodyText,now,json,fail,userFrom,dataDir=null,notify=()=>{},rankNotice=()=>{}}){
  if(!db.social)db.social={posts:[],profiles:{},votes:{},follows:{},reports:[],bans:{},ticketMilestones:{},dailyCredits:{}};
  const state=db.social;
  const uploads=require('./social-media.js')({dataDir,state,fail});
  const mediaDir=dataDir?path.join(dataDir,'social-thumbnails'):null;
  if(mediaDir)fs.mkdirSync(mediaDir,{recursive:true});
  for(const k of ['posts','profiles','votes','follows','reports','bans','ticketMilestones','dailyCredits','idolHearts','notifications','comments','postDailyCounts']){
    if(!state[k])state[k]=['posts','reports'].includes(k)?[]:{};
  }
  // Repair legacy hidden previews: removing an uploaded cover must never blank
  // the post's original embedded player or its profile-grid square.
  if(state.posts.some(p=>Object.hasOwn(p,'thumbnailHidden'))){
    for(const post of state.posts)delete post.thumbnailHidden;
    save();
  }
  function account(uid){return db.users[uid]||null;}
  // Count successful fan publications against a UTC calendar day. Persist the
  // counter independently of the posts so deleting a post cannot reset quota.
  // A missing counter is initialized using today's existing posts for seamless
  // migration from the previous active-post-based limiter.
  function fanPostCounter(u,day){
    if(role(u)!=='fan')return null;
    const existing=state.posts.reduce((total,p)=>total+(p.authorId===u.id&&String(p.createdAt||'').slice(0,10)===day?1:0),0);
    const stored=state.postDailyCounts[u.id];
    return {day,count:stored?.day===day?Math.max(Number(stored.count)||0,existing):existing};
  }
  function fanPostLimitReached(u,day){
    const counter=fanPostCounter(u,day);
    return Boolean(counter&&counter.count>=FAN_DAILY_POST_LIMIT);
  }
  function recordFanPost(u,day){
    const counter=fanPostCounter(u,day);
    if(counter)state.postDailyCounts[u.id]={day,count:counter.count+1};
  }
  function approvedFansite(uid){return db.fansites.some(f=>f.userId===uid&&f.status==='approved');}
  function role(u){return u?.role||'fan';}
  function formatAllowed(user,kind){
    return canPublish(kind,{fansite:approvedFansite(user.id),idol:role(user)==='idol'});
  }
  function postText(post){
    const media=post.repostOf?uploads.origin(post)?.media:post.media;
    return media?.kind==='blog'?[post.caption,...media.items.map(item=>item.text)].join('\n'):(post.caption||'');
  }
  function defaultHandle(user){
    const slug=String(user.displayName||'fan').toLowerCase().normalize('NFKD').replace(/[^a-z0-9_]+/g,'').slice(0,17)||'fan';
    return slug+'_'+user.id.slice(0,4);
  }
  // Looking up a fan must not create a profile or return private account fields.
  function identity(uid){
    const user=account(uid),p=state.profiles[uid];
    return {id:uid,displayName:user.displayName,handle:p?.handle||defaultHandle(user),avatarUrl:p?.avatarUrl||null};
  }
  function profileFor(uid){
    const user=account(uid);if(!user)return null;
    if(!state.profiles[uid]){
      state.profiles[uid]={handle:defaultHandle(user),bio:'Sharing my USA50 fan moments ♡',xp:0,createdAt:now()};
      save();
    }
    const profile=state.profiles[uid];
    if(role(user)==='idol'){profile.handle=String(user.displayName||'Idol').replace(/[^A-Za-z0-9_]/g,'').slice(0,22)||'Idol';}
    return profile;
  }
  function tier(rank){
    if(rank>0&&rank<=3)return 'UltraFan';
    if(rank<=10&&rank>0)return 'SuperFan';
    if(rank<=50&&rank>0)return 'BigFan';
    return 'Fan';
  }
  function counts(post){
    const v=state.votes[post.id]||{};
    const vals=Object.values(v);
    return {upvotes:vals.filter(x=>x===1).length,downvotes:vals.filter(x=>x===-1).length,score:vals.reduce((a,x)=>a+x,0)};
  }
  function ranks(){
    const ids=new Set();
    for(const p of state.posts){if(!p.hidden&&p.authorId&&account(p.authorId)&&role(account(p.authorId))==='fan')ids.add(p.authorId);}
    const arr=[...ids].map(uid=>{
      const p=profileFor(uid);
      const published=state.posts.filter(x=>x.authorId===uid&&!x.hidden);
      const votes=published.reduce((n,post)=>n+counts(post).score,0);
      return {id:uid,xp:Math.max(0,Number(p.xp||0)),posts:published.length,netVotes:votes};
    });
    arr.sort((a,b)=>b.xp-a.xp||b.netVotes-a.netVotes||a.id.localeCompare(b.id));
    const ranked=arr.slice(0,100).map((x,i)=>({...x,rank:i+1,tier:tier(i+1)}));
    for(const person of ranked)rankNotice(person.id,person.rank);
    return ranked;
  }
  function publicProfile(uid,viewerId,ranking){
    const u=account(uid),p=profileFor(uid);if(!u||!p)return null;
    const followers=Object.values(state.follows).filter(ids=>Array.isArray(ids)&&ids.includes(uid)).length;
    const following=(state.follows[uid]||[]).length;
    const stat=ranking.find(x=>x.id===uid);
    const isIdol=role(u)==='idol';const isStaff=['admin','management','staff'].includes(role(u));
    const newRankAward=!isIdol?(stat?.rank===1?'diamond':stat?.rank===2?'gold':stat?.rank===3?'rose-gold':stat?.rank&&stat.rank<=10?'silver':stat?.rank&&stat.rank<=50?'top50':stat?.rank&&stat.rank<=100?'top100':null):null;
    if(!isIdol&&p.lastRankAward!==newRankAward){
      if(newRankAward)p.ring='rank-auto';
      p.lastRankAward=newRankAward;save();
    }
    const oshiCount=isIdol?Object.entries(state.profiles).filter(([id,x])=>role(account(id))==='fan'&&Array.isArray(x.oshiIds)&&x.oshiIds.includes(String(u.idolId||'').toLowerCase())).length:0;
    const equippedRing=p.ring||'classic';
    return {id:uid,displayName:u.displayName,handle:p.handle,verifiedIdol:isIdol,verifiedStaff:isStaff,idolId:u.idolId||null,oshiCount,oshiIds:(p.oshiIds||[]).filter(id=>idolIds.includes(id)),idolBorderColor:p.idolBorderColor||'#E63A84',rankBorder:newRankAward,bio:p.bio,avatarUrl:p.avatarUrl||null,ring:equippedRing,unlockedRings:u.state?.unlockedRings||['classic'],vipLevel:vipProgram.publicInfo(u).label,vipRank:vipProgram.publicInfo(u).level,followers,following,postsCount:state.posts.filter(post=>post.authorId===uid&&!post.hidden).length,fanXP:Math.max(0,p.xp||0),rank:stat?.rank||null,tier:stat?.tier||'Fan',fansite:approvedFansite(uid),isFollowing:Boolean(viewerId&&(state.follows[viewerId]||[]).includes(uid))};
  }

  const IMAGE_TYPES={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'},IMAGE_MAX=1200000;
  function imageLocation(p){return crypto.createHash('sha256').update(String(p.id)).digest('hex');}
  function pictureUrl(post){
    const p=uploads.origin(post);
    if(!p)return null;
    if(p.media)return uploads.describe(p).poster;
    return p.thumbnailFile?'/api/social/thumbnail/'+encodeURIComponent(p.id)+'?v='+encodeURIComponent(p.thumbnailUpdatedAt||p.createdAt||'1'):p.thumbnailUrl||null;
  }
  function verifiedImage(bytes,mime){
    if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>IMAGE_MAX||!IMAGE_TYPES[mime])return false;
    if(mime==='image/jpeg')return bytes.subarray(0,3).toString('hex')==='ffd8ff';
    if(mime==='image/png')return bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a';
    return bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
  }
  function saveImage(p,bytes,mime){
    if(!mediaDir)throw Error('Thumbnail storage is unavailable.');
    if(!verifiedImage(bytes,mime))throw Error('Upload a valid JPG, PNG or WebP image under 1.2 MB.');
    const filename=imageLocation(p)+IMAGE_TYPES[mime];
    fs.writeFileSync(path.join(mediaDir,filename),bytes,{mode:0o600});
    if(p.thumbnailFile&&p.thumbnailFile!==filename)try{fs.unlinkSync(path.join(mediaDir,p.thumbnailFile));}catch{}
    p.thumbnailFile=filename;p.thumbnailMime=mime;p.thumbnailUpdatedAt=now();p.thumbnailUrl=null;save();
  }
  function saveImageFromData(p,value){
    const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(value||''));
    if(!m||m[2].length>Math.ceil(IMAGE_MAX*4/3)+20)throw Error('Choose a JPG, PNG or WebP image under 1.2 MB.');
    saveImage(p,Buffer.from(m[2],'base64'),m[1]);
  }
  function serveThumbnail(req,res,postId){
    let postKey;try{postKey=decodeURIComponent(postId);}catch{return fail(res,400,'Invalid thumbnail ID.');}
    const p=state.posts.find(x=>x.id===postKey&&!x.hidden&&x.thumbnailFile);
    if(!p||!mediaDir||!IMAGE_TYPES[p.thumbnailMime]||p.thumbnailFile!==imageLocation(p)+IMAGE_TYPES[p.thumbnailMime])return fail(res,404,'Thumbnail unavailable.');
    fs.readFile(path.join(mediaDir,p.thumbnailFile),(err,bytes)=>{
      if(err)return fail(res,404,'Thumbnail unavailable.');
      res.writeHead(200,{'Content-Type':p.thumbnailMime,'Content-Length':bytes.length,'Cache-Control':'public,max-age=3600','X-Content-Type-Options':'nosniff'});
      if(req.method==='HEAD')return res.end();
      res.end(bytes);
    });
  }
  function trustedImage(raw){
    try{
      const u=new URL(String(raw||''));if(u.protocol!=='https:'||u.port||u.username||u.password)return null;
      const host=u.hostname.toLowerCase(),hosts=['tiktokcdn.com','tiktokcdn-us.com','tiktok.com','muscdn.com','ibytedtos.com',
        'byteoversea.com','cdninstagram.com','fbcdn.net','instagram.com','ytimg.com'];
      return hosts.some(x=>host===x||host.endsWith('.'+x))?u.toString():null;
    }catch{return null;}
  }
  async function cacheImage(p,raw){
    const url=trustedImage(raw);if(!url||!mediaDir)return false;
    try{
      const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(4500),headers:{Accept:'image/jpeg,image/png,image/webp'}});
      if(!res.ok||Number(res.headers?.get?.('content-length')||0)>IMAGE_MAX)return false;
      const mime=String(res.headers?.get?.('content-type')||'').split(';')[0].toLowerCase();
      if(!IMAGE_TYPES[mime])return false;
      const chunks=[];let total=0,bytes;
      if(res.body?.getReader){
        const reader=res.body.getReader();
        try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
          if(total>IMAGE_MAX){await reader.cancel();return false;}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
        bytes=Buffer.concat(chunks);
      }else bytes=Buffer.from(await res.arrayBuffer());
      if(!verifiedImage(bytes,mime))return false;
      saveImage(p,bytes,mime);return true;
    }catch(_e){return false;}
  }
  function ogImage(html){
    for(const match of String(html).matchAll(/<meta\b[^>]*>/gi)){
      const tag=match[0],prop=tag.match(/\b(?:name|property)\s*=\s*["']([^"']+)["']/i)?.[1];
      if(!['og:image','og:image:secure_url','twitter:image','twitter:image:src'].includes(String(prop||'').toLowerCase()))continue;
      const src=tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g,'&').replace(/&#38;/g,'&');
      if(trustedImage(src))return src;
    }
    return null;
  }
  async function fetchProviderImage(p){
    if(p.thumbnailFile)return;
    if(p.thumbnailUrl&&await cacheImage(p,p.thumbnailUrl))return;
    if(p.platform==='TikTok'){
      try{const r=await fetch('https://www.tiktok.com/oembed?url='+encodeURIComponent(p.url),{signal:AbortSignal.timeout(4000)});
        if(r.ok){const data=await r.json(),src=trustedImage(data?.thumbnail_url);
          if(src){p.thumbnailUrl=src;save();if(await cacheImage(p,src))return;}}
      }catch(_e){}
    }
    if(!['TikTok','Instagram'].includes(p.platform))return;
    const canonical=sourceUrl(p.url);if(!canonical||canonical.platform!==p.platform)return;
    try{
      const r=await fetch(canonical.url,{redirect:'error',signal:AbortSignal.timeout(4000),headers:{Accept:'text/html','User-Agent':'Mozilla/5.0 (compatible; USA50Preview/1.0)'}});
      if(!r.ok||Number(r.headers?.get?.('content-length')||0)>900000)return;
      const candidate=ogImage((await r.text()).slice(0,900000));
      if(candidate){p.thumbnailUrl=candidate;save();await cacheImage(p,candidate);}
    }catch(_e){}
  }
  const previewJobs=new Map();
  async function refreshPreview(p){
    if(p.thumbnailFile||Date.now()-Date.parse(p.thumbnailAttemptedAt||0)<3600000)return;
    if(!previewJobs.has(p.id)){
      const job=(async()=>{try{await fetchProviderImage(p);}finally{p.thumbnailAttemptedAt=now();save();}})();
      previewJobs.set(p.id,job);job.finally(()=>previewJobs.delete(p.id)).catch(()=>{});
    }
    await previewJobs.get(p.id);
  }
  function info(user){
    const uid=user?.id||null,ranking=ranks();
    const ids=new Set([...state.posts.map(x=>x.authorId),...ranking.map(x=>x.id),...Object.values(db.users).filter(x=>['idol','admin','management','staff'].includes(role(x))).map(x=>x.id)]);
    if(uid)ids.add(uid);
    const profiles={};for(const target of ids){if(target)profiles[target]=publicProfile(target,uid,ranking);}
    const posts=state.posts.filter(p=>!p.hidden&&(!p.repostOf||uploads.origin(p))).slice(-250).map(post=>{
      const count=counts(post);
      return {id:post.id,authorId:post.authorId,category:post.category,caption:post.caption,media:uploads.describe(post),url:post.url,platform:post.platform,embedId:post.embedId,embedKind:post.embedKind,createdAt:post.createdAt,updatedAt:post.updatedAt||null,commentCount:(state.comments[post.id]||[]).length,thumbnailUrl:pictureUrl(post),hasCustomThumbnail:!!post.thumbnailManual,repostOf:post.repostOf||null,repostAuthor:post.repostAuthor||null,...count,heartedBy:(state.idolHearts[post.id]||[]).filter(x=>role(account(x))==='idol').map(x=>({id:x,name:account(x).displayName})),myHeart:uid?(state.idolHearts[post.id]||[]).includes(uid):false,myVote:uid?(state.votes[post.id]?.[uid]||0):0,isFollowing:Boolean(uid&&(state.follows[uid]||[]).includes(post.authorId))};
    });
    return {posts,profiles,rankings:ranking,following:uid?(state.follows[uid]||[]):[],myProfile:uid?profiles[uid]:null,savedPostIds:uid?(profileFor(uid).savedPostIds||[]):[],notifications:uid?(state.notifications[uid]||[]).slice(-40).reverse():[],topHashtags:Object.entries(state.posts.filter(p=>!p.hidden).flatMap(p=>(postText(p).match(/#[A-Za-z0-9_]+/g)||[]).map(t=>t.toLowerCase())).reduce((a,h)=>(a[h]=(a[h]||0)+1,a),{})).filter(([tag])=>tag!=='#kellie').sort((a,b)=>b[1]-a[1]).slice(0,12).map(([tag,count])=>({tag,count})),top100Limit:100,earnings:{postPullPoints:50,dailyCreditedPosts:2,upvotesPerTicket:100},policy:'Demo awards, not real fancall entry or confirmed ticketing.',reports:role(user)==='admin'?state.reports.filter(x=>x.status==='pending').slice(-80):[],bans:role(user)==='admin'?state.bans:{}};
  }
  // Reuse an in-flight lookup when the feed and profile open the same clip.
  const embedRequests=new WeakMap();
  async function resolveTikTokShort(post){
    const cached=embedRequests.get(post);
    if(cached?.url===post.url && Date.now()-cached.time<300000)return cached.job;
    const job=resolveClip(post,post.url);
    embedRequests.set(post,{time:Date.now(),url:post.url,job});
    return job;
  }
  // TikTok's official player requires a numeric media ID. Short share links
  // have no ID; resolve through TikTok oEmbed or a strictly whitelisted redirect.
  async function resolveClip(post,originalUrl){
    let id=null,canonicalUrl=null,thumbnail=null;
    try{
      const endpoint=new URL('https://www.tiktok.com/oembed');
      endpoint.searchParams.set('url',originalUrl);
      const res=await fetch(endpoint,{headers:{accept:'application/json'},signal:AbortSignal.timeout(3500)});
      if(res.ok){
        const data=await res.json();
        const candidate=String(data.embed_product_id||'');
        if(/^\d{12,25}$/.test(candidate)){
          id=candidate;thumbnail=trustedImage(data.thumbnail_url);
          const match=String(data.author_url||'').match(/^https:\/\/www\.tiktok\.com\/@[A-Za-z0-9._]+/);
          canonicalUrl=match?match[0]+'/video/'+id:originalUrl;
        }
      }
    }catch(_e){}
    if(!id){
      // Manual redirect checks never follow or request non-TikTok destinations.
      let target=originalUrl;
      for(let step=0;step<4;step++){
        try{
          const url=new URL(target);
          if(url.protocol!=='https:'||!['vt.tiktok.com','vm.tiktok.com','www.tiktok.com','tiktok.com','m.tiktok.com'].includes(url.hostname.toLowerCase()))break;
          const res=await fetch(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(2500),headers:{'user-agent':'Mozilla/5.0'}});
          const location=res.headers.get('location');
          if(!location)break;
          target=new URL(location,url).toString();
          const canonical=sourceUrl(target);
          if(canonical && canonical.platform==='TikTok'&&canonical.embedId){
            id=canonical.embedId;canonicalUrl=canonical.url;break;
          }
        }catch(_e){break;}
      }
    }
    if(!id||post.url!==originalUrl||post.hidden||!state.posts.includes(post))return false;
    if(thumbnail&&!post.thumbnailFile)post.thumbnailUrl=thumbnail;
    post.embedKind='tiktok';post.embedId=id;
    if(canonicalUrl)post.url=canonicalUrl;
    save();return true;
  }
  async function resolveEmbed(postId,{playerOnly=false}={}){
    const p=state.posts.find(x=>x.id===postId&&!x.hidden);
    if(!p)return null;
    const media=p.repostOf?state.posts.find(x=>x.id===p.repostOf&&!x.hidden)||p:p;
    if(media.embedKind==='link'&&media.platform==='TikTok')await resolveTikTokShort(media);
    // A player only needs the numeric ID. Avoid blocking playback on image caching.
    if(!playerOnly&&mediaDir&&media.url)await refreshPreview(media);
    return {postId:p.id,embedId:media.embedId||null,embedKind:media.embedKind,platform:media.platform,url:media.url,thumbnailUrl:pictureUrl(p)};
  }
  function requireFan(req,res){
    const u=userFrom(req);
    if(!u){fail(res,401,'Sign in to participate in the social hub.');return null;}
    if(u.mustChangePassword){fail(res,403,'Change your temporary password first.');return null;}
    return u;
  }
  function awardMilestone(uid){
    const posts=state.posts.filter(p=>p.authorId===uid&&!p.hidden);
    const sum=posts.reduce((total,p)=>total+counts(p).upvotes,0);
    const achieved=Math.floor(sum/100),prior=state.ticketMilestones[uid]||0;
    if(achieved<=prior)return 0;
    const delta=achieved-prior;
    state.ticketMilestones[uid]=achieved;
    const u=account(uid);
    if(u){u.state.fancallTickets=(u.state.fancallTickets||0)+delta;}
    return delta;
  }
  // One-time import of the earlier Community feed. No automatic paid-value rewards.
  if(!state.importedLegacy){
    for(const previous of (db.posts||[])){
      if(!previous.authorId||!previous.url||!account(previous.authorId))continue;
      const source=sourceUrl(previous.url);
      if(!source||state.posts.some(p=>p.authorId===previous.authorId&&p.url===source.url))continue;
      const legacyId='legacy-'+previous.id;
      state.posts.push({id:legacyId,authorId:previous.authorId,category:'fan',
        caption:bodyText(previous.text,650)||'USA50 fan edit',url:source.url,
        platform:source.platform,embedKind:source.embedKind,embedId:source.embedId,
        createdAt:previous.createdAt||now(),hidden:false});
      const validLikers=(previous.likedBy||[]).filter(uid=>account(uid)&&uid!==previous.authorId);
      if(validLikers.length)state.votes[legacyId]=Object.fromEntries(validLikers.map(uid=>[uid,1]));
      profileFor(previous.authorId).xp+=15+validLikers.length*2;
    }
    state.importedLegacy=true;save();
  }

  function commentsFor(postId,viewer){
    const post=state.posts.find(p=>p.id===postId&&!p.hidden);
    if(!post)return null;
    const all=state.comments[postId]||[];
    return {postId,total:all.length,comments:all.slice(-150).map(comment=>{
      const user=account(comment.authorId),p=user?profileFor(user.id):null;
      return {id:comment.id,text:comment.text,createdAt:comment.createdAt,authorId:comment.authorId,
        author:{id:comment.authorId,displayName:user?.displayName||'Former member',
          handle:p?.handle||'fan',avatarUrl:p?.avatarUrl||null,
          verifiedIdol:role(user)==='idol',verifiedStaff:role(user)==='admin'},
        canDelete:Boolean(viewer&&(viewer.id===comment.authorId||viewer.id===post.authorId||role(viewer)==='admin'))};
    })};
  }
  function earnedPostXP(post){
    const base=Number.isFinite(Number(post.baseXP))?Number(post.baseXP):post.repostOf?5:15;
    const votes=Object.values(state.votes[post.id]||{}).reduce((sum,x)=>sum+(x===1?2:x===-1?-1:0),0);
    const hearts=(state.idolHearts[post.id]||[]).length;
    return {base,votes,hearts,heartXP:150*hearts,total:base+votes+150*hearts};
  }
  function deletePostAndRewards(post){
    // Original posts may have reposts; remove those too rather than leave
    // broken copied media and rewards attached to a deleted source.
    const toDelete=new Set([post.id]);
    let changed=true;
    while(changed){
      changed=false;
      for(const item of state.posts)if(item.repostOf&&toDelete.has(item.repostOf)&&!toDelete.has(item.id)){
        toDelete.add(item.id);changed=true;
      }
    }
    const deleted=state.posts.filter(x=>toDelete.has(x.id));
    const xpReversal=new Map();
    const main=earnedPostXP(post);
    for(const item of deleted){
      const award=earnedPostXP(item);
      xpReversal.set(item.authorId,(xpReversal.get(item.authorId)||0)+award.total);
      delete state.votes[item.id];
      delete state.idolHearts[item.id];
      delete state.comments[item.id];
      if(item.thumbnailFile&&mediaDir)try{fs.unlinkSync(path.join(mediaDir,item.thumbnailFile));}catch{}
    }
    for(const [uid,amount] of xpReversal){
      const profile=state.profiles[uid];
      if(profile)profile.xp=Math.max(0,Number(profile.xp||0)-amount);
    }
    state.posts=state.posts.filter(x=>!toDelete.has(x.id));
    state.reports=state.reports.filter(x=>!toDelete.has(x.postId));
    for(const profile of Object.values(state.profiles)){
      if(Array.isArray(profile.savedPostIds))profile.savedPostIds=profile.savedPostIds.filter(x=>!toDelete.has(x));
    }
    for(const user of Object.values(db.users)){
      if(Array.isArray(user.state?.likedPosts))user.state.likedPosts=user.state.likedPosts.filter(x=>!toDelete.has(x));
    }
    // Remove heart notifications for the deleted post. They are no longer earned.
    for(const inbox of [state.notifications,db.userNotifications||{}]){
      for(const [uid,items] of Object.entries(inbox)){
        if(Array.isArray(items))inbox[uid]=items.filter(n=>!toDelete.has(n.postId)&&
          ![...toDelete].some(postId=>typeof n.key==='string'&&n.key.startsWith('idol-heart:'+postId+':')));
      }
    }
    if(deleted.some(x=>x.id.startsWith('legacy-')))db.posts=(db.posts||[]).filter(x=>!toDelete.has('legacy-'+x.id));
    save();
    for(const item of deleted)uploads.remove(item);
    return {deletedCount:deleted.length,removedHearts:main.hearts,
      removedPostXP:main.base,removedVoteXP:main.votes,removedHeartXP:main.heartXP,
      removedFanXP:Math.max(0,main.total),postId:post.id};
  }
  function content(data,post=null){
    const caption=typeof data.caption==='string'?data.caption.trim():'';
    const url=Object.hasOwn(data,'url')?data.url:post?.url;
    if(url!=null&&typeof url!=='string')return {error:'Invalid post link.'};
    const linked=Boolean(url?.trim());
    if(caption.length<(linked?6:1)||caption.length>650)return {error:linked?'Add a description between 6 and 650 characters.':'Write a post of 1 to 650 characters.'};
    if(!linked&&Object.hasOwn(data,'thumbnailDataUrl'))return {error:'Text posts do not have a cover image.'};
    const source=linked?sourceUrl(url):{url:null,platform:'Text',embedKind:'text',embedId:null};
    if(!source)return {error:'Use a public TikTok or Instagram post link.'};
    return {caption,source,category:data.category==='fansite'?'fansite':'fan'};
  }
  function creditPost(u,post,res){
    const day=now().slice(0,10);
    post.createdAt=now();
    const profile=profileFor(u.id);
    const prior={xp:profile.xp,points:u.state.pullPoints,count:state.postDailyCounts[u.id],credits:state.dailyCredits[u.id]};
    recordFanPost(u,day);
    state.posts.push(post);
    const credit=prior.credits?.day===day?{...prior.credits}:{day,count:0};
    const pointsAwarded=credit.count<2?50:0;
    if(pointsAwarded){u.state.pullPoints=(u.state.pullPoints||0)+pointsAwarded;credit.count++;}
    state.dailyCredits[u.id]=credit;
    profile.xp+=15;
    try{save();}catch(error){
      state.posts.pop();profile.xp=prior.xp;u.state.pullPoints=prior.points;
      state.postDailyCounts[u.id]=prior.count;state.dailyCredits[u.id]=prior.credits;throw error;
    }
    json(res,201,{ok:true,postId:post.id,pullPointsAwarded:pointsAwarded,fanXPAwarded:15});
    return true;
  }
  function upload(req,res){
    const u=requireFan(req,res);if(!u)return;
    function allowed(){
      if(!['fan','idol','admin'].includes(role(u))||state.bans[u.id]){fail(res,403,'Posting is unavailable.');return false;}
      if(fanPostLimitReached(u,now().slice(0,10))){fail(res,429,FAN_DAILY_POST_LIMIT_MESSAGE);return false;}
      return true;
    }
    if(!allowed())return;
    function check(data,existing){
      if(userFrom(req)?.id!==u.id||u.mustChangePassword)return fail(res,401,'Sign in again to publish.'),null;
      if(!allowed())return null;
      const category=data.category==='fansite'?'fansite':'fan';
      if(category==='fansite'&&!approvedFansite(u.id))return fail(res,403,'Fansite publishing requires management approval.'),null;
      if(!formatAllowed(u,data.kind))return fail(res,403,data.kind==='grid'?'Grid posts are only for approved fansites.':'Blog posts are only for idols and approved fansites.'),null;
      if(existing)return existing;
      const caption=typeof data.caption==='string'?data.caption.trim():'';
      if(caption.length>650)return fail(res,400,'Use up to 650 characters.'),null;
      return {id:id(),authorId:u.id,category,caption,url:null,platform:'USA50',embedKind:data.kind==='reel'?'native-reel':data.kind,
        embedId:null,baseXP:15,createdAt:now(),hidden:false};
    }
    return uploads.publish(req,res,u,check,post=>creditPost(u,post,res));
  }
  async function handlePost(req,res,ep,data){
    if(!ep.startsWith('/api/social/'))return false;
    const u=requireFan(req,res);if(!u)return true;
    if(ep==='/api/social/post'){
      if(state.bans[u.id])return fail(res,403,'Social posting is currently suspended.'),true;
      if(!['fan','idol','admin'].includes(role(u)))return fail(res,403,'Posting is unavailable.'),true;
      const {caption,source,category,error}=content(data);
      if(error)return fail(res,400,error),true;
      if(category==='fansite'&&!approvedFansite(u.id))return fail(res,403,'Fansite publishing requires management approval.'),true;
      if(source.url&&state.posts.some(p=>p.authorId===u.id&&p.url===source.url&&!p.hidden))return fail(res,409,'You already shared this post.'),true;
      const day=now().slice(0,10);
      if(fanPostLimitReached(u,day))return fail(res,429,FAN_DAILY_POST_LIMIT_MESSAGE),true;
      if(data.hideThumbnail===true&&Object.hasOwn(data,'thumbnailDataUrl'))return fail(res,400,'Choose either a thumbnail or its removal.'),true;
      // Omitting a custom cover always leaves the original embedded preview visible.
      const post={id:id(),authorId:u.id,category,caption,url:source.url,platform:source.platform,embedKind:source.embedKind,embedId:source.embedId,thumbnailUrl:null,baseXP:15,createdAt:now(),hidden:false};
      // Resolve only provider-approved thumbnail metadata for a verified post URL.
      // Failure never blocks publishing; Instagram may require provider credentials.
      if(source.platform==='TikTok' && source.embedId){
        try{
          const metaUrl='https://www.tiktok.com/oembed?url='+encodeURIComponent(source.url);
          const metaRes=await fetch(metaUrl,{signal:AbortSignal.timeout(3500)});
          if(metaRes.ok){const meta=await metaRes.json();if(typeof meta.thumbnail_url==='string'&&meta.thumbnail_url.startsWith('https://'))post.thumbnailUrl=meta.thumbnail_url.slice(0,1200);}
        }catch(_err){}
      }
      if(Object.hasOwn(data,'thumbnailDataUrl')){
        try{saveImageFromData(post,data.thumbnailDataUrl);post.thumbnailManual=true;}
        catch(err){return fail(res,400,err.message),true;}
      }
      // Recheck after async provider metadata fetch so concurrent requests
      // cannot both spend the same last daily slot.
      if(fanPostLimitReached(u,day))return fail(res,429,FAN_DAILY_POST_LIMIT_MESSAGE),true;
      return creditPost(u,post,res);
    }
    if(ep==='/api/social/post-edit'){
      const post=state.posts.find(p=>p.id===String(data.postId||'')&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      if(post.authorId!==u.id&&role(u)!=='admin')return fail(res,403,'Only the author or management can edit this post.'),true;
      // Retain engagement and social identity; cover affects the profile grid only.
      if(state.bans[u.id])return fail(res,403,'Social posting is currently suspended.'),true;
      if(uploads.origin(post)?.media){
        if(data.url||Object.hasOwn(data,'thumbnailDataUrl'))return fail(res,400,'This post already has uploaded media.'),true;
        const caption=typeof data.caption==='string'?data.caption.trim():'';
        if(caption.length>650)return fail(res,400,'Use up to 650 characters.'),true;
        if(data.category==='fansite'&&!approvedFansite(post.authorId))return fail(res,403,'Fansite publishing requires approval.'),true;
        if(post.media&&!formatAllowed(u,post.media.kind))return fail(res,403,'You do not have access to edit this format.'),true;
        if(post.media?.kind==='blog'&&data.texts!==undefined){
          const error=blogError(data.texts,post.media.items.length);
          if(error)return fail(res,400,error),true;
          post.media.items.forEach((item,i)=>item.text=data.texts[i].trim());
        }
        if(post.media?.kind==='grid'){
          if(GRID_OPTIONS.includes(data.layout))post.media.layout=data.layout;
          if(Array.isArray(data.focus))post.media.items.forEach((item,i)=>item.focus=cropFocus(data.focus[i]));
        }
        post.caption=caption;post.category=data.category==='fansite'?'fansite':'fan';post.updatedAt=now();
        if(post.media&&post.media.kind!=='reel'&&Array.isArray(data.alts)){
          post.media.items.forEach((item,i)=>{if(typeof data.alts[i]==='string')item.alt=data.alts[i].trim().slice(0,180);});
        }
        save();return json(res,200,{ok:true,postId:post.id,thumbnailUrl:pictureUrl(post)}),true;
      }
      const {caption,source,category,error}=content(data,post);
      if(error)return fail(res,400,error),true;
      if(category==='fansite'&&!approvedFansite(post.authorId))return fail(res,403,'Fansite publishing requires approval.'),true;
      if(source.url&&state.posts.some(p=>p.id!==post.id&&p.authorId===post.authorId&&p.url===source.url&&!p.hidden))
        return fail(res,409,'This account already shared that post.'),true;
      const changingUrl=post.url!==source.url;
      const removeCover=data.clearThumbnail===true||data.hideThumbnail===true;
      if(removeCover&&Object.hasOwn(data,'thumbnailDataUrl'))return fail(res,400,'Choose either a thumbnail or its removal.'),true;
      if(Object.hasOwn(data,'thumbnailDataUrl')){
        try{saveImageFromData(post,data.thumbnailDataUrl);post.thumbnailManual=true;}
        catch(err){return fail(res,400,err.message),true;}
      }else if(removeCover||changingUrl){
        // Only the uploaded/cached image is removed; embed ID, player and grid
        // square remain untouched and fall back to the original post's preview.
        if(post.thumbnailFile&&mediaDir)try{fs.unlinkSync(path.join(mediaDir,post.thumbnailFile));}catch{}
        post.thumbnailFile=null;post.thumbnailMime=null;post.thumbnailUpdatedAt=null;
        post.thumbnailManual=false;post.thumbnailUrl=null;post.thumbnailAttemptedAt=null;
      }
      delete post.thumbnailHidden;
      post.caption=caption;post.url=source.url;post.category=category;post.platform=source.platform;
      post.embedKind=source.embedKind;post.embedId=source.embedId;post.updatedAt=now();
      save();return json(res,200,{ok:true,postId:post.id,thumbnailUrl:pictureUrl(post)}),true;
    }
    if(ep==='/api/social/thumbnail'){
      const post=state.posts.find(p=>p.id===String(data.postId||'')&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      if(post.authorId!==u.id&&role(u)!=='admin')return fail(res,403,'Only the post author or management can update its image.'),true;
      if(!post.url)return fail(res,400,'Text posts do not have a cover image.'),true;
      try{saveImageFromData(post,data.thumbnailDataUrl);post.thumbnailManual=true;delete post.thumbnailHidden;}catch(err){return fail(res,400,err.message),true;}
      save();return json(res,200,{ok:true,postId:post.id,thumbnailUrl:pictureUrl(post)}),true;
    }
    if(ep==='/api/social/delete'){
      const post=state.posts.find(p=>p.id===String(data.postId||'')&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      if(post.authorId!==u.id&&role(u)!=='admin')return fail(res,403,'Only the post author or management can delete this post.'),true;
      if(data.confirm!==true)return fail(res,400,'Confirm permanent deletion of this post, its idol hearts, and earned Fan XP.'),true;
      return json(res,200,{ok:true,...deletePostAndRewards(post)}),true;
    }
    if(ep==='/api/social/comment'){
      const post=state.posts.find(p=>p.id===String(data.postId||'')&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      if(state.bans[u.id])return fail(res,403,'Commenting is suspended on this account.'),true;
      const raw=data.text;
      if(typeof raw!=='string'||!raw.trim()||raw.trim().length>500)return fail(res,400,'Write a comment between 1 and 500 characters.'),true;
      const list=state.comments[post.id]||(state.comments[post.id]=[]);
      if(list.length>=1000)return fail(res,429,'This post has reached the comment limit.'),true;
      // Do not award XP for comments; deleting a post cannot leave phantom rewards.
      const comment={id:id(),authorId:u.id,text:raw.trim(),createdAt:now()};
      list.push(comment);save();
      return json(res,201,{ok:true,commentId:comment.id,commentCount:list.length}),true;
    }
    if(ep==='/api/social/comment-delete'){
      const post=state.posts.find(p=>p.id===String(data.postId||'')&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      const list=state.comments[post.id]||[],comment=list.find(x=>x.id===String(data.commentId||''));
      if(!comment)return fail(res,404,'Comment not found.'),true;
      if(comment.authorId!==u.id&&post.authorId!==u.id&&role(u)!=='admin')return fail(res,403,'You cannot remove this comment.'),true;
      state.comments[post.id]=list.filter(x=>x.id!==comment.id);save();
      return json(res,200,{ok:true,commentCount:state.comments[post.id].length}),true;
    }
    if(ep==='/api/social/heart'){
      if(role(u)!=='idol')return fail(res,403,'Only verified idol accounts can heart posts.'),true;
      const post=state.posts.find(p=>p.id===String(data.postId||'')&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      if(post.authorId===u.id)return fail(res,400,'You cannot heart your own post.'),true;
      const likes=state.idolHearts[post.id]||(state.idolHearts[post.id]=[]);
      if(likes.includes(u.id))return json(res,200,{ok:true,alreadyHearted:true,heartedBy:likes.map(uid=>account(uid)?.displayName).filter(Boolean)}),true;
      likes.push(u.id);
      const author=profileFor(post.authorId);
      if(author)author.xp=Math.max(0,Number(author.xp||0))+150;
      notify(post.authorId,'idol-heart',String(u.displayName)+' hearted your post! +150 Fan XP',{postId:post.id,key:'idol-heart:'+post.id+':'+u.id});
      save();return json(res,200,{ok:true,fanXPAwarded:150}),true;
    }
    if(ep==='/api/social/notifications-read'){
      for(const n of state.notifications[u.id]||[])n.read=true;
      save();return json(res,200,{ok:true}),true;
    }
    if(ep==='/api/social/vote'){
      const post=state.posts.find(p=>p.id===data.postId&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      if(post.authorId===u.id)return fail(res,400,'You cannot vote on your own post.'),true;
      const vote=Number(data.vote);
      if(![-1,0,1].includes(vote))return fail(res,400,'Invalid vote.'),true;
      const entry=state.votes[post.id]||(state.votes[post.id]={});
      const old=entry[u.id]||0;
      if(vote===0||vote===old)delete entry[u.id];else entry[u.id]=vote;
      const next=entry[u.id]||0,change=next-old;
      const authorProfile=profileFor(post.authorId);
      if(authorProfile)authorProfile.xp=Math.max(0,(authorProfile.xp||0)+(next===1?2:next===-1?-1:0)-(old===1?2:old===-1?-1:0));
      const earned=awardMilestone(post.authorId);
      save();return json(res,200,{ok:true,postId:post.id,...counts(post),myVote:next,ticketMilestonesAwarded:earned}),true;
    }
    if(ep==='/api/social/follow'){
      const target=account(String(data.userId||''));
      if(!target||target.id===u.id)return fail(res,400,'Select another member to follow.'),true;
      const list=state.follows[u.id]||(state.follows[u.id]=[]);
      const i=list.indexOf(target.id);
      if(i>=0)list.splice(i,1);else list.push(target.id);
      save();return json(res,200,{ok:true,following:i<0}),true;
    }
    if(ep==='/api/social/profile'){
      const p=profileFor(u.id);
      if(Object.hasOwn(data,'bio'))p.bio=bodyText(data.bio,180);
       if(Object.hasOwn(data,'handle')){
         if(role(u)==='idol')return fail(res,403,'Idol usernames are assigned from verified stage names.'),true;
         const handle=String(data.handle||'').replace(/^@/,'').trim();
         if(!/^[A-Za-z][A-Za-z0-9_]{2,21}$/.test(handle))return fail(res,400,'Username must be 3–22 letters, numbers or underscores, starting with a letter.'),true;
         if([...idolIds,'kellie','usa50','nyc50','la50','admin','management'].includes(handle.toLowerCase())||Object.keys(db.users).some(uid=>uid!==u.id&&profileFor(uid)?.handle.toLowerCase()===handle.toLowerCase()))return fail(res,409,'Username already taken.'),true;
         p.handle=handle;
       }
       if(Object.hasOwn(data,'oshiIds')){
         if(!Array.isArray(data.oshiIds)||data.oshiIds.length>idolIds.length||data.oshiIds.some(x=>!idolIds.includes(x)))return fail(res,400,'Invalid oshi selections.'),true;
         p.oshiIds=[...new Set(data.oshiIds)];
       }
       if(Object.hasOwn(data,'idolBorderColor')){
         if(role(u)!=='idol')return fail(res,403,'Idol border colors are reserved for idol accounts.'),true;
         if(!/^#[0-9a-fA-F]{6}$/.test(String(data.idolBorderColor)))return fail(res,400,'Invalid color.'),true;
         p.idolBorderColor=data.idolBorderColor;
       }
      if(Object.hasOwn(data,'avatarUrl')){
        const photo=String(data.avatarUrl||'');
        if(photo && (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo)||photo.length>205000))return fail(res,400,'Use a compressed photo smaller than 150 KB.'),true;
        p.avatarUrl=photo||null;
      }
      if(Object.hasOwn(data,'ring')){
        const ring=String(data.ring||'classic');
        if(!['classic','rank-auto'].includes(ring)&&!(u.state.unlockedRings||['classic']).includes(ring))return fail(res,403,'This ring has not been unlocked.'),true;
        p.ring=ring;
      }
      save();return json(res,200,{ok:true}),true;
    }
    if(ep==='/api/social/save'){
      const post=state.posts.find(p=>p.id===data.postId&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      const p=profileFor(u.id);p.savedPostIds ||= [];
      if(p.savedPostIds.includes(post.id))p.savedPostIds=p.savedPostIds.filter(x=>x!==post.id);
      else p.savedPostIds.push(post.id);
      save();return json(res,200,{ok:true,saved:p.savedPostIds.includes(post.id)}),true;
    }
    if(ep==='/api/social/repost'){
      if(state.bans[u.id])return fail(res,403,'Social posting is currently suspended.'),true;
      const original=state.posts.find(p=>p.id===data.postId&&!p.hidden);
      if(!original||!uploads.origin(original))return fail(res,404,'Post not found.'),true;
      if(original.authorId===u.id)return fail(res,400,'You cannot repost your own post.'),true;
      if(state.posts.some(p=>p.authorId===u.id&&p.repostOf===original.id&&!p.hidden))return fail(res,409,'Already reposted.'),true;
      const day=now().slice(0,10);
      if(fanPostLimitReached(u,day))return fail(res,429,FAN_DAILY_POST_LIMIT_MESSAGE),true;
      const post={id:id(),authorId:u.id,category:'fan',caption:original.caption,url:original.url,platform:original.platform,embedKind:original.embedKind,embedId:original.embedId,repostOf:original.id,repostAuthor:profileFor(original.authorId)?.handle||'USA50 fan',thumbnailUrl:original.thumbnailUrl||null,baseXP:5,createdAt:now(),hidden:false};
      recordFanPost(u,day);state.posts.push(post);profileFor(u.id).xp+=5;save();
      return json(res,201,{ok:true,postId:post.id}),true;
    }
    if(ep==='/api/social/bio'){
      const bio=bodyText(data.bio,180);
      profileFor(u.id).bio=bio;save();
      return json(res,200,{ok:true,bio}),true;
    }
    if(ep==='/api/social/report'){
      const post=state.posts.find(p=>p.id===data.postId&&!p.hidden);
      if(!post)return fail(res,404,'Post not found.'),true;
      if(state.reports.some(r=>r.postId===post.id&&r.reporterId===u.id&&r.status==='pending'))return fail(res,409,'Already reported for review.'),true;
      state.reports.push({id:id(),postId:post.id,reporterId:u.id,reason:bodyText(data.reason,200)||'Community content report',status:'pending',createdAt:now()});
      save();return json(res,200,{ok:true}),true;
    }
    if(ep==='/api/social/moderate'){
      if(role(u)!=='admin')return fail(res,403,'Management privileges required.'),true;
      const action=String(data.action||'');
      if(action==='hide'){
        const post=state.posts.find(p=>p.id===data.postId);
        if(!post)return fail(res,404,'Post not found.'),true;
        post.hidden=true;
        // A hidden original must not remain accessible through nested reposts.
        for(const copy of state.posts)if(copy.repostOf&&!uploads.origin(copy))copy.hidden=true;
        for(const r of state.reports)if(r.postId===post.id)r.status='resolved';
        save();return json(res,200,{ok:true}),true;
      }
      if(action==='resolve'){
        const report=state.reports.find(r=>r.id===data.reportId);
        if(!report)return fail(res,404,'Report not found.'),true;
        report.status='resolved';save();return json(res,200,{ok:true}),true;
      }
      if(action==='ban'){
        const uid=String(data.userId||'');
        if(!account(uid)||role(account(uid))!=='fan')return fail(res,400,'Select a fan account.'),true;
        if(data.banned)state.bans[uid]={at:now(),reason:bodyText(data.reason,100)||'Moderation action'};
        else delete state.bans[uid];
        save();return json(res,200,{ok:true,banned:!!data.banned}),true;
      }
      return fail(res,400,'Unknown moderation action.'),true;
    }
    return fail(res,404,'Unknown social endpoint.'),true;
  }
  return {info,identity,upload,serveMedia:uploads.serve,fanProfile:(uid,viewer)=>publicProfile(uid,viewer,ranks()),handlePost,resolveEmbed,serveThumbnail,commentsFor};
};
