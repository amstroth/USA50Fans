/* USA50 Social Hub v0.5 — public fans, fansites, original-platform embeds. */
(function(){
 'use strict';
 let socialTab='recent',openSocialProfile=null,socialQuery='';
 const getSocial=()=>store?.social||{posts:[],profiles:{},rankings:[],following:[]};
 const getPerson=id=>getSocial().profiles[id]||null;
 const getPosts=()=>getSocial().posts||[];
 const labelTier=rank=>rank&&rank<=3?'UltraFan':rank&&rank<=10?'SuperFan':rank&&rank<=50?'BigFan':'Fan';
 const tierIcon=rank=>rank===1?'🥇':rank===2?'🥈':rank===3?'🥉':rank&&rank<=10?'✦':rank&&rank<=50?'♡':'';
 function socialTabs(){
   const tabs=[['recent','Recent'],['top','Top Posts'],['following','Following'],['blogs','Blogs'],['fansites','Fansites'],['rankings','Top 100']];
   return '<div class="social-tabs" role="tablist" aria-label="Community sections">'+tabs.map(t=>
     '<button type="button" role="tab" aria-selected="'+(socialTab===t[0])+'" class="social-tab '+(socialTab===t[0]?'selected':'')+'" data-action="social-tab" data-value="'+t[0]+'">'+t[1]+'</button>'
   ).join('')+'</div>';
 }
 function fanTutorial(){
   return '<section class="glass panel social-tutorial">'+
     '<div class="social-tutorial-top"><div><span class="eyebrow">WELCOME TO THE FAN UNIVERSE</span><h2>Share. Shine. Earn. ✧</h2></div><button class="text-btn" data-action="social-tour-dismiss" aria-label="Hide tutorial">✕</button></div>'+
     '<div class="social-tutorial-grid">'+
       '<div><b>01 · Share a post</b><p>Write a text post or share your own TikTok or Instagram post. Eligible posts earn <strong>50 Pull Points</strong> (first two per day) plus Fan XP.</p></div>'+
       '<div><b>02 · Collect votes</b><p>Get upvotes from USA50 fans. Every <strong>100 qualifying upvotes</strong> across your posts grants one <strong>Fancall Entry Ticket</strong> in this preview.</p></div>'+
       '<div><b>03 · Climb the ranks</b><p>Earn Fan XP to reach BigFan, SuperFan and UltraFan. Higher ranks unlock proposed sneak peeks, shop discounts and ticket priority.</p></div>'+
     '</div><p class="social-fineprint">Tickets and perks are demo previews, not live contest entries. External-platform likes do not count; only in-app votes do. Community content is subject to moderation.</p></section>';
 }
 function socialEmbed(post){
   if(post.media?.kind==='grid'){
     const {images,rows,layout}=post.media;
     const areas=rows.map(row=>'&quot;'+[...row].join(' ')+'&quot;').join(' ');
     const ratio=layout==='rows'?Math.min(1.8,Math.ceil(images.length/rows.length)/rows.length):Math.min(1.8,rows[0].length/rows.length);
     return '<div class="fan-upload-grid" style="grid-template-areas:'+areas+';grid-template-rows:repeat('+rows.length+',1fr);grid-template-columns:repeat('+rows[0].length+',1fr);aspect-ratio:'+ratio+'">'+images.map((image,i)=>
       '<img style="grid-area:'+String.fromCharCode(97+i)+';object-position:'+Number(image.focus??50)+'% '+Number(image.focus??50)+'%" loading="lazy" src="'+e(image.url)+'" alt="'+e(image.alt||'Photo '+(i+1))+'">').join('')+'</div>';
   }
   if(post.media?.kind==='blog')return '<div class="fan-upload-blog">'+(post.caption?'<h3>'+e(post.caption)+'</h3>':'')+post.media.images.map((image,i)=>
     '<figure><img loading="lazy" src="'+e(image.url)+'" alt="'+e(image.alt||'Photo '+(i+1))+'"><figcaption dir="auto">'+e(image.text||'')+'</figcaption></figure>').join('')+'</div>';
   if(post.media?.kind==='reel')return '<video class="fan-upload-video" controls playsinline preload="none" poster="'+e(post.media.poster)+'" src="'+e(post.media.url)+'"></video>';
   if(post.media?.kind==='carousel')return '<div class="fan-upload-gallery '+e(post.media.aspect)+'" aria-label="Photo carousel" tabindex="0">'+post.media.images.map((image,i)=>
     '<figure><img loading="lazy" src="'+e(image.url)+'" alt="'+e(image.alt||'Photo '+(i+1))+'">'+(post.media.images.length>1?'<figcaption>'+(i+1)+' / '+post.media.images.length+'</figcaption>':'')+'</figure>').join('')+'</div>';
   const url=e(post.url);
   if(post.embedKind==='tiktok' && /^[0-9]{12,25}$/.test(post.embedId||'')){
     return '<div class="social-embed social-tiktok"><iframe loading="lazy" title="TikTok fan content" src="https://www.tiktok.com/player/v1/'+post.embedId+'?description=1&music_info=1" allow="fullscreen; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
   }
   if(['p','reel','tv'].includes(post.embedKind) && /^[a-zA-Z0-9_-]{5,32}$/.test(post.embedId||'')){
     return '<div class="social-embed social-instagram"><blockquote class="instagram-media" data-instgrm-permalink="'+url+'" data-instgrm-captioned="true" data-instgrm-version="14"><a href="'+url+'" target="_blank" rel="noopener noreferrer">Open this Instagram post</a></blockquote><a class="social-embed-fallback" href="'+url+'" target="_blank" rel="noopener noreferrer">View original on Instagram ↗</a></div>';
   }
   if(post.embedKind==='link'){
     return '<a class="social-embed social-short-preview" href="'+url+'" target="_blank" rel="noopener noreferrer"><span class="social-short-icon">'+(post.platform==='TikTok'?'♪':'◎')+'</span><span><strong>Open original '+e(post.platform)+' post</strong><small>Shared link · opens in '+e(post.platform)+'</small></span><span aria-hidden="true">↗</span></a>';
   }
   return '';
 }
 function socialPost(p,compact=false){
   const author=getPerson(p.authorId),isMine=store.me?.id===p.authorId,isAdmin=store.me?.role==='admin';
   if(!author)return '';
   const code='<span class="usa50-handle-verified"><button class="social-handle" data-action="social-profile" data-value="'+e(author.id)+'">@'+e(author.handle)+'</button>'+((author.verifiedIdol||author.verifiedStaff)?(window.USA50VerifiedBadge?window.USA50VerifiedBadge(author):'<span class="usa50-idol-verified">★</span>'):'')+'</span>';
   const mark=author.fansite?'<span class="social-mini-badge">Fansite ✓</span>':'';
   return '<article class="glass social-post" id="socialpost-'+e(p.id)+'">'+
     '<div class="social-post-head"><div class="social-avatar '+(author.verifiedIdol?'usa50-feed-idol-avatar':author.rank===1?'usa50-feed-gold-avatar':author.rank===2?'usa50-feed-silver-avatar':author.rank===3?'usa50-feed-bronze-avatar':author.rank&&author.rank<=10?'usa50-feed-top-avatar':'')+'">'+(author.avatarUrl?'<img src="'+e(author.avatarUrl)+'" alt="">':e(author.displayName.slice(0,1).toUpperCase()))+'</div><div class="social-post-author">'+code+'<small>'+e(labelDate(p.createdAt))+'</small></div>'+mark+'</div>'+
     (p.repostOf?'<p class="social-repost-attribution">↻ Reposted from @'+e(p.repostAuthor||'fan')+'</p>':'')+socialEmbed(p)+(p.media?.kind==='blog'?'':'<p class="social-caption">'+e(p.caption)+'</p>')+
     '<div class="social-post-footer"><div class="social-votes">'+
       '<button aria-label="Upvote" class="social-vote '+(p.myVote===1?'on':'')+'" data-action="social-vote" data-value="'+e(p.id)+'" data-vote="1">▲ '+Number(p.upvotes||0)+'</button>'+
       '<button aria-label="Downvote" class="social-vote down '+(p.myVote===-1?'on':'')+'" data-action="social-vote" data-value="'+e(p.id)+'" data-vote="-1">▼ '+Number(p.downvotes||0)+'</button>'+
       '<span class="usa50-heart-group">'+
        (store?.me?.role==='idol'&&store?.me?.id!==p.authorId?'<button class="usa50-idol-heart-action '+(p.myHeart?'hearted':'')+'" data-action="usa50-idol-heart" data-value="'+e(p.id)+'" aria-label="Heart this post">♥</button>':'')+
        (p.heartedBy?.length?'<span class="usa50-hearted-by">Hearted by '+e(p.heartedBy.map(x=>x.name).join(p.heartedBy.length===2?' and ':', '))+'</span>':'')+
        '</span>'+'<button class="social-repost-action" data-action="usa50-repost" data-value="'+e(p.id)+'" aria-label="Repost">↻ Repost</button><button class="social-save-action" data-action="usa50-save" data-value="'+e(p.id)+'" aria-label="Save">'+((getSocial().savedPostIds||[]).includes(p.id)?'🔖 Saved':'▯ Save')+'</button></div>'+
       '<div class="social-post-links">'+(p.url?'<a href="'+e(p.url)+'" target="_blank" rel="noopener noreferrer">Open on '+e(p.platform)+' ↗</a>':'')+
       (isMine?'':isAdmin?'<button class="text-btn" data-action="social-admin-hide" data-value="'+e(p.id)+'">Remove</button>':'<button class="text-btn" data-action="social-report" data-value="'+e(p.id)+'">Report</button>')+
       '</div></div></article>';
 }
 function searchMarkup(){
   const tags=['#USA50','#NYC50','#LA50',...(store.members||[]).map(m=>'#'+m.name)];
   for(const {tag} of (getSocial().topHashtags||[]).slice(0,7)){
    if(!tags.some(t=>t.toLowerCase()===tag.toLowerCase()))tags.push(tag);
   }
   return '<form id="usa50-social-search-form" class="usa50-social-search-form"><input type="search" name="query" maxlength="55" placeholder="Search hashtags or posts" value="'+e(socialQuery)+'" aria-label="Search posts and hashtags"><button type="submit" class="btn tiny">Search</button>'+(socialQuery?'<button type="button" class="btn tiny secondary" data-action="usa50-search-clear">Clear</button>':'')+'</form>'+
 '<div class="usa50-popular-tags"><small>Hashtags</small>'+tags.map(tag=>'<button type="button" data-action="usa50-search-tag" data-value="'+e(tag)+'">'+e(tag)+'</button>').join('')+'</div>';
 }
 function socialFeed(){
   let posts=getPosts().slice();
   if(socialTab==='top')posts.sort((a,b)=>b.score-a.score||b.upvotes-a.upvotes||Date.parse(b.createdAt)-Date.parse(a.createdAt));
   else posts.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
   if(socialTab==='following')posts=posts.filter(p=>getSocial().following.includes(p.authorId));
   if(socialTab==='fansites')posts=posts.filter(p=>p.category==='fansite');
   if(socialTab==='blogs')posts=posts.filter(p=>p.media?.kind==='blog');
   if(socialQuery.trim())posts=posts.filter(p=>{
     const q=socialQuery.trim().toLowerCase();
     const words=[p.caption,...(p.media?.images||[]).map(item=>item.text)].join('\n').toLowerCase();
     if(/^#[a-z0-9_]+$/.test(q))return words.match(/#[a-z0-9_]+/g)?.includes(q);
     return words.includes(q)||(getPerson(p.authorId)?.handle||'').toLowerCase().includes(q.replace(/^@/,''));
   });
   const special=socialTab==='fansites'?
      '<section class="glass panel social-fansite-banner"><span class="eyebrow">FANSITES · PROFESSIONAL CREATOR PROGRAM</span><h2>Through the fans’ lens ✦</h2><p>Approved high-quality USA50 photographers and videographers receive priority press-area opportunities, press gifts, and—proposed for each comeback—one complimentary event and two discounted event passes, subject to venue capacity and management approval.</p><button class="btn" data-action="open-fansite-application">Apply to Be a Fansite '+icon('arrow',15)+'</button><p class="social-fineprint">Application requires camera equipment details and a strong original USA50 portfolio. Publishing requires management approval.</p></section>'+
       '<div class="social-section-heading"><h2>Approved Fansites</h2></div>'+fansiteFeed()+
       '<div class="social-section-heading"><h2>Fansite Content</h2></div>':'';
   const text=socialTab==='top'?'Top Posts':socialTab==='following'?'Following':socialTab==='fansites'?'Fansite Posts':'';
   return special+'<div class="social-section-heading social-feed-count"><div>'+(text?'<h2>'+text+'</h2>':'')+'<small>'+(posts.length>0?posts.length+' posts':'New content will appear here')+'</small></div></div><button class="btn social-compose-fab" data-action="social-new-post" aria-label="Share an Edit" title="Share an Edit">'+icon('plus',24)+'</button>'+
      (posts.length?'<div class="social-feed">'+posts.slice(0,20).map(p=>socialPost(p)).join('')+'</div>':
       '<div class="glass panel social-empty"><strong>No posts in this section yet ♡</strong><p>Share a thought, post a link or follow other fans.</p><button class="btn secondary" data-action="social-new-post">Share content</button></div>');
 }
 function rewardTierCards(){
   const rows=[
     ['BigFan','Ranks 11–50','5% fan-shop discount, member sneak peeks and a fan profile badge'],
     ['SuperFan','Ranks 4–10','10% fan-shop discount, 24-hour early ticket window, one bonus fancall ticket per comeback'],
     ['UltraFan','Ranks 1–3','15% fan-shop discount, 48-hour early ticket window, signed collector rewards and exclusive preview invitations'],
   ];
   return '<div class="social-benefits">'+rows.map(x=>'<div class="glass social-benefit"><div class="eyebrow">'+x[1]+'</div><h3>'+x[0]+'</h3><p>'+x[2]+'</p></div>').join('')+'</div>'+
      '<div class="glass panel social-top-three"><h3>The Top Three · Proposed special prizes</h3><p>🥇 #1 — Personalized signed collector gift and private digital greeting.</p><p>🥈 #2 — Signed collector bundle and exclusive early listening preview.</p><p>🥉 #3 — Signed photocard edition and VIP event priority.</p><small>Not live entitlements. Management must finalize eligibility, capacity, duration, and rules before offering any rewards.</small></div>';
 }
 function socialRanking(){
   const ranks=getSocial().rankings||[];
   return '<div class="social-section-heading"><div><span class="eyebrow">USA50 FAN LEADERBOARD</span><h2>Top 100 Fans</h2><p class="lead">Contributions and verified community engagement, not spending, determine Fan XP.</p></div></div>'+
      '<div class="glass panel social-rank-panel">'+
      (ranks.length?ranks.map(item=>{
        const user=getPerson(item.id);if(!user)return '';
        return '<button class="social-rank-row" data-action="social-profile" data-value="'+e(item.id)+'"><span class="social-rank-num">'+(tierIcon(item.rank)||item.rank)+'</span><span class="social-rank-person"><strong>@'+e(user.handle)+'</strong><small>'+e(user.displayName)+' · '+item.posts+' posts</small></span><span class="social-rank-points">'+item.xp+' XP</span><span class="social-rank-tier">'+e(item.tier)+'</span></button>';
      }).join(''):'<p class="social-empty">The ranking opens as fans share content.</p>')+
      '</div>'+rewardTierCards();
 }
 function socialProfileView(){
   const person=getPerson(openSocialProfile),own=store.me?.id===openSocialProfile;
   if(!person)return '<div class="glass panel">This fan profile is not available.</div>';
   const posts=getPosts().filter(p=>p.authorId===openSocialProfile&&p.embedKind!=='text'&&p.platform!=='Text').sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
   if(window.USA50RenderFanProfile)return '<button class="text-btn social-back" data-action="social-back">← Back to Social Hub</button>'+window.USA50RenderFanProfile(person,false);
   return '<button class="text-btn social-back" data-action="social-back">← Back to Social Hub</button>'+
      '<section class="glass panel social-public-profile"><div class="social-profile-heading"><div class="social-avatar large">'+e(person.displayName.charAt(0).toUpperCase())+'</div><div><span class="eyebrow">'+e(person.fansite?'APPROVED FANSITE · ':'')+e(person.tier)+'</span><h2>@'+e(person.handle)+'</h2><p>'+e(person.bio||'Fan of USA50 ♡')+'</p></div></div>'+
      '<div class="social-profile-stats"><div><strong>'+person.postsCount+'</strong><small>Posts</small></div><div><strong>'+person.followers+'</strong><small>Followers</small></div><div><strong>'+person.following+'</strong><small>Following</small></div><div><strong>'+(person.rank?'#'+person.rank:'—')+'</strong><small>Rank</small></div></div>'+
      '<div class="social-profile-foot"><span class="social-mini-badge">VIP '+e(person.vipLevel)+'</span><span class="social-mini-badge">'+person.fanXP+' Fan XP</span>'+
      (own?'<button class="btn secondary tiny" data-action="social-edit-bio">Edit bio</button>':store.me?'<button class="btn tiny" data-action="social-follow" data-value="'+e(person.id)+'">'+(person.isFollowing?'Following ✓':'Follow +')+'</button>':'')+'</div></section>'+
      '<div class="social-section-heading"><h2>Fan content grid</h2><small>'+posts.length+' posts</small></div>'+
      (posts.length?'<div class="social-profile-grid">'+posts.map(p=>'<button class="social-profile-tile" data-action="social-open-post" data-value="'+e(p.id)+'"><span class="social-platform-icon">'+(p.media?p.media.kind==='reel'?'▶':'▤':p.platform==='TikTok'?'♪':'◎')+'</span><strong>'+e(p.caption)+'</strong><small>▲ '+p.upvotes+' · '+e(p.platform)+'</small></button>').join('')+'</div>':'<div class="glass panel">No public posts yet.</div>');
 }
 const oldCommunity=communityScreen;
 communityScreen=function(){
   const social=getSocial();
   let page='<div class="social-compact-heading"><h1>Fan posts</h1>'+
     btn('ⓘ','social-tour-show','aria-label="Social information" title="Social information"','btn secondary social-help-button')+'</div>';
   if(openSocialProfile)return page+socialProfileView();
   
   if(socialTab!=='rankings')page+=searchMarkup();
   page+=socialTabs();
   page+=socialTab==='rankings'?socialRanking():socialFeed();
   return page;
 };
 function openPostModal(post){
   if(!post)return;
   showModal('Fan post',socialPost(post));
   runInstagramEmbeds();
 }
 function newSocialPostModal(){
   if(!store.me)return showModal('Join the community','<p class="lead">Create a free USA50 fan account before sharing your fan content.</p><button class="btn" data-go="profile">Join free</button>');
   const isFansite=getSocial().myProfile?.fansite;
   showModal('New post','<p class="lead">Write a text post or include a link to your own TikTok or Instagram post.</p>'+
      '<form id="social-post-form" class="form-grid"><div class="form-field"><label>Post text</label><textarea name="caption" required maxlength="650" placeholder="What’s on your mind?"></textarea></div>'+
      '<div class="form-field"><label>TikTok or Instagram link (optional)</label><input name="url" type="url" inputmode="url" placeholder="https://vt.tiktok.com/... or instagram.com/reel/..."><small>Short links (vt.tiktok.com, vm.tiktok.com) and Instagram share links are supported.</small></div>'+
      '<div class="form-field"><label>Publish in</label><select name="category"><option value="fan">Fan Content</option>'+
      (isFansite?'<option value="fansite">Approved Fansites</option>':'')+'</select></div>'+
      '<p class="social-fineprint">Earn 50 demo Pull Points on each of your first two qualifying posts daily, plus Fan XP. Public links and original content only; 5 posts per day maximum.</p><button class="btn" type="submit">Share post</button></form>');
 }
 const tikTokResolutionTried=new Set();
 function loadTikTokPlayers(){
   const links=(store?.social?.posts||[]).filter(p=>p.platform==='TikTok'&&p.embedKind==='link');
   for(const post of links.slice(0,20)){
     if(tikTokResolutionTried.has(post.id))continue;
     tikTokResolutionTried.add(post.id);
     request('/api/social/resolve?postId='+encodeURIComponent(post.id)).then(result=>{
       if(result.embedKind!=='tiktok'||!result.embedId)return;
       const existing=(store?.social?.posts||[]).find(p=>p.id===post.id);
       if(existing){existing.embedKind=result.embedKind;existing.embedId=result.embedId;existing.url=result.url;render();}
     }).catch(()=>{});
   }
 }
 function runInstagramEmbeds(){
   [120,650,1700].forEach(function(ms){setTimeout(function(){try{if(window.instgrm && window.instgrm.Embeds)window.instgrm.Embeds.process();}catch(_e){}},ms);});
 }
 function showSocialTutorial(){
   showModal('Welcome to the Social Hub ✦','<div class="social-tour-popup">'+fanTutorial()+'<button type="button" class="btn social-tour-done" data-action="social-tour-dismiss">Got it ♡</button></div>');
 }
 const previousRender=render;
 render=function(){
   previousRender();
   if(view==='community'){
     runInstagramEmbeds();loadTikTokPlayers();
   }
 };
 const previousAct=act;
 act=async function(name,node){
   if(name==='usa50-search-tag'||name==='usa50-search-clear'){
     socialQuery=node.dataset.value===socialQuery?'':node.dataset.value||'';render();return;
   }
   if(name==='social-tab'){socialTab=node.dataset.value;openSocialProfile=null;render();return;}
   if(name==='social-tour-dismiss'){hideModal();return;}
   if(name==='social-tour-show'){showSocialTutorial();return;}
   if(name==='social-new-post')return newSocialPostModal();
   if(name==='social-profile'){openSocialProfile=node.dataset.value;render();return;}
   if(name==='social-back'){openSocialProfile=null;render();return;}
   if(name==='social-open-post')return openPostModal(getPosts().find(p=>p.id===node.dataset.value));
   if(name==='social-edit-bio'){
     const person=getSocial().myProfile;return showModal('Edit profile bio','<form id="social-bio-form" class="form-grid"><div class="form-field"><label>About you (180 characters)</label><textarea name="bio" maxlength="180">'+e(person?.bio||'')+'</textarea></div><button class="btn" type="submit">Save bio</button></form>');
   }
   if(name==='usa50-idol-heart'){
      if(store?.me?.role!=='idol')return toast('Only verified idols can heart fan posts.');
      const postId=String(node.dataset.value||'');
      if(!postId)return toast('Post unavailable.');
      const result=await request('/api/social/heart',{method:'POST',body:JSON.stringify({postId})});
      await refresh();
      toast(result.alreadyHearted?'You have already hearted this post.':'Heart sent! The poster earned +150 Fan XP.');
      return;
    }
    if(name==='social-vote'){
     if(!store.me)return toast('Sign in to vote on fan posts.');
     const desired=Number(node.dataset.vote),postId=node.dataset.value;
     await request('/api/social/vote',{method:'POST',body:JSON.stringify({postId,vote:desired})});
     await refresh();return;
   }
   if(name==='social-follow'){
     await request('/api/social/follow',{method:'POST',body:JSON.stringify({userId:node.dataset.value})});
     await refresh();return;
   }
   if(name==='social-report'){
     if(!store.me)return toast('Sign in before reporting.');
     await request('/api/social/report',{method:'POST',body:JSON.stringify({postId:node.dataset.value,reason:'Flagged by community member'})});
     toast('Report sent to USA50 management.');return;
   }
   if(name==='social-admin-hide'){
     if(!confirm('Remove this post from the Social Hub?'))return;
     await request('/api/social/moderate',{method:'POST',body:JSON.stringify({action:'hide',postId:node.dataset.value})});
     await refresh();return;
   }
   if(name==='social-mod-resolve'){
     await request('/api/social/moderate',{method:'POST',body:JSON.stringify({action:'resolve',reportId:node.dataset.value})});
     await refresh();return showAdmin();
   }
   if(name==='social-mod-ban'){
     if(!confirm('Change this fan’s Social Hub posting access?'))return;
     await request('/api/social/moderate',{method:'POST',body:JSON.stringify({action:'ban',userId:node.dataset.value,banned:node.dataset.banned==='true'})});
     await refresh();return showAdmin();
   }
   return previousAct(name,node);
 };
 // TikTok's Share action may paste a sentence plus a link on iOS.
 // Extract the link without relaxing server-side social-domain validation.
 document.addEventListener('paste',event=>{
   const field=event.target;
   if(!(field instanceof HTMLInputElement)||!field.matches('#social-post-form input[name="url"]'))return;
   const pasted=event.clipboardData?.getData('text')||'';
   const match=pasted.match(/https:\/\/[^\s<>"']+/i);
   if(!match)return;
   const cleaned=match[0].replace(/[),.;]+$/,'');
   if(cleaned!==pasted.trim()){event.preventDefault();field.value=cleaned;}
 });
 const previousSubmit=submitForm;
 submitForm=async function(form){
   const v=Object.fromEntries(new FormData(form));
   if(form.id==='usa50-social-search-form'){socialQuery=String(v.query||'').trim().slice(0,55);render();return;}
   if(form.id==='social-post-form'){
     const result=await request('/api/social/post',{method:'POST',body:JSON.stringify(v)});
     hideModal();socialTab=v.category==='fansite'?'fansites':'recent';openSocialProfile=null;await refresh();
     toast('Posted! +15 Fan XP'+(result.pullPointsAwarded?' and +'+result.pullPointsAwarded+' Pull Points.':'.'));return;
   }
   if(form.id==='social-bio-form'){
     await request('/api/social/bio',{method:'POST',body:JSON.stringify(v)});
     hideModal();await refresh();toast('Profile updated.');return;
   }
   return previousSubmit(form);
 };
 const priorShowAdmin=showAdmin;
 showAdmin=async function(){
   await priorShowAdmin();
   const el=document.querySelector('#admin-content');
   if(!el||store.me?.role!=='admin')return;
   const social=getSocial();
   const pending=social.reports||[];
   const posters=[...new Set((social.posts||[]).map(p=>p.authorId))].filter(uid=>uid!==store.me.id && social.profiles[uid]);
   el.insertAdjacentHTML('beforeend','<section class="glass panel" style="margin-top:18px"><div class="eyebrow">SOCIAL CONTENT MODERATION</div><h3>Fan Content reports</h3>'+
    (pending.length?pending.map(r=>'<div class="social-mod-report"><strong>'+e(r.reason)+'</strong><span>Post '+e(r.postId.slice(0,8))+'</span><button class="btn secondary tiny" data-action="social-mod-resolve" data-value="'+e(r.id)+'">Resolve</button><button class="btn tiny" data-action="social-admin-hide" data-value="'+e(r.postId)+'">Remove Post</button></div>').join(''):'<p class="lead">No outstanding social reports.</p>')+
    '<div class="divider"></div><h3>Fan posting permissions</h3>'+
    (posters.length?posters.map(uid=>{
      const profile=social.profiles[uid],banned=Boolean(social.bans?.[uid]);
      return '<div class="social-mod-report"><strong>@'+e(profile.handle)+'</strong>'+
      '<button class="btn tiny '+(banned?'secondary':'')+'" data-action="social-mod-ban" data-value="'+e(uid)+'" data-banned="'+(banned?'false':'true')+'">'+(banned?'Restore posting':'Suspend posting')+'</button></div>';
    }).join(''):'<p class="lead">No fan posts to review yet.</p>')+
    '<p class="social-fineprint">Management can remove posts and suspend offending fan accounts. Staff cannot view unrelated private idol conversations.</p></section>');
 };
})();
