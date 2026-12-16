/* USA50 Social: official uploads + idol Diary Entries. */
(function(){
'use strict';
const getData=()=>store?.officialDiary||{diaries:[],officialPosts:[],canPost:false,sourceStatus:{}};
const papers=['ruled','grid','dots','none'];
const pageNames={ruled:'Ruled paper',grid:'Boxed paper',dots:'Dotted paper',none:'Blank paper'};
const colors={Cream:'#fff9f0',Blush:'#ffe8f0',Lavender:'#eee7ff',Mint:'#e6f7ee',Blue:'#e5f3ff',White:'#ffffff'};
let diaryPhotos=[];
let officialPage=0;
const officialPageSize=4;
const officialPageCount=()=>Math.ceil((getData().officialPosts||[]).length/officialPageSize);
function textEscape(s){return e(s)}
function diaryDate(d){const t=new Date(d);return Number.isFinite(t.getTime())?t.toLocaleDateString('en-US',{month:'2-digit',day:'2-digit',year:'numeric'}):''}
function paperStyle(entry){
 const sheet=entry.paper||colors.Cream,lines=entry.lineColor||'#c6b7b0';
 const css=entry.layout==='grid'?'background-image:linear-gradient('+lines+'55 1px, transparent 1px),linear-gradient(90deg,'+lines+'55 1px,transparent 1px);background-size:26px 26px;':
 entry.layout==='dots'?'background-image:radial-gradient('+lines+' 1px, transparent 1.4px);background-size:20px 20px;':
 entry.layout==='ruled'?'background-image:repeating-linear-gradient(to bottom,transparent 0px,transparent 27px,'+lines+'55 28px,'+lines+'55 29px);':'';
 return 'background-color:'+sheet+';color:'+(entry.textColor||'#4c3c53')+';'+css;
}
function diaryMarkup(d){
 const serial=String(d.number||1).padStart(4,'0');
 const photos=(d.photos||[]).map(p=>'<figure class="diary-polaroid"><img src="'+textEscape(p.url)+'" alt="Polaroid photo"><figcaption>'+textEscape(p.caption||'A little moment')+'</figcaption></figure>').join('');
 const words=textEscape(d.text||'').replace(/\n/g,'<br>');
 const positioned=d.placedItems?.length?window.USA50DiaryLayout?.renderSaved(d)||'':'';
 return '<article class="diary-sheet" style="'+paperStyle(d)+'"><div class="diary-sheet-heading"><div><small>USA50 PRIVATE DIARY · '+textEscape(d.author)+'</small><h3>Entry No. '+serial+'</h3></div><time>'+diaryDate(d.publishedAt)+'</time></div><div class="diary-handwriting">'+words+'</div>'+(!positioned&&photos?'<div class="diary-polaroids">'+photos+'</div>':'')+(!positioned&&d.stickers?.length?'<div class="diary-stickers">'+d.stickers.map(textEscape).join(' ')+'</div>':'')+positioned+'<div class="diary-signature">with love, '+textEscape(d.author)+' ♡</div></article>';
}
function officialCard(p){
 const symbol=p.platform==='YouTube'?'▶':p.platform==='TikTok'?'♪':'◎';
 const hasThumb=Boolean(p.thumbnailUrl);
 const cover=hasThumb?'<img src="'+textEscape(p.thumbnailUrl)+'" alt="" loading="lazy" referrerpolicy="no-referrer" class="official-post-image">':'';
 const remove=store?.me?.role==='admin'?'<button type="button" class="official-post-delete" data-action="official-remove" data-value="'+textEscape(p.id)+'" aria-label="Remove official post">×</button>':'';
 return '<article class="glass official-social-card">'+
  '<a class="official-post-link" href="'+textEscape(p.url)+'" target="_blank" rel="noopener noreferrer" aria-label="Open '+textEscape(p.platform)+' post: '+textEscape(p.title)+'">'+
  '<div class="official-post-thumbnail '+(hasThumb?'has-image':'no-image')+'">'+
    '<span class="official-thumbnail-placeholder" aria-hidden="true">'+symbol+'</span>'+cover+
    '<span class="official-thumbnail-play" aria-hidden="true">▶</span>'+
    '<span class="official-thumbnail-platform">'+textEscape(p.platform)+'</span></div>'+
  '<div class="official-post-body"><div class="official-post-platform">USA50 OFFICIAL · '+textEscape(p.platform)+'</div>'+
  '<h3>'+textEscape(p.title)+'</h3><small>'+diaryDate(p.publishedAt)+'</small>'+
  '<span class="official-open" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13 13 3M4 3h9v9"/></svg></span></div></a>'+remove+'</article>';
}
// Provider CDN thumbnails can expire or be unavailable. Keep the official post
// link working and show the branded visual fallback instead of a broken image.
document.addEventListener('error',event=>{
 const img=event.target;
 if(!img?.matches?.('.official-post-image'))return;
 img.hidden=true;img.remove();
 img.closest('.official-post-thumbnail')?.classList.replace('has-image','no-image');
},true);
const storyPalette=['#b88ad7','#ef9cc6','#b29bdf','#91c7bb','#e1b5d2','#a5b6eb'];
let storyIdol=null,storyIndex=0,storyTimer=null,storyTouchStart=null,storyFocusReturn=null,storyMode='gallery';
function diaryGroups(){
 const result=new Map(),ordered=(getData().diaries||[]).slice().sort((a,b)=>Date.parse(a.publishedAt)-Date.parse(b.publishedAt));
 for(const d of ordered){
   const key=d.authorId||d.author;
   if(!result.has(key))result.set(key,{id:key,name:d.author,entries:[]});
   result.get(key).entries.push(d);
 }
 return [...result.values()].sort((a,b)=>Date.parse(b.entries.at(-1).publishedAt)-Date.parse(a.entries.at(-1).publishedAt));
}
function ringAvatar(group,index){
 const member=(store?.members||[]).find(m=>m.name?.toLowerCase()===group.name?.toLowerCase());
 const emoji=member?.emoji||'✦';
 const isArielle=(member?.id==='arielle'||group.name?.toLowerCase()==='arielle');
 const src=member?.avatarUrl||store?.social?.profiles?.[group.id]?.avatarUrl||(isArielle&&typeof cardPhoto==='string'?cardPhoto:null);
 const inner=src?'<img src="'+textEscape(src)+'" alt="" loading="lazy">':'<span>'+textEscape(emoji)+'</span>';
 return '<span class="diary-story-ring" style="--diary-ring-color:'+storyPalette[index%storyPalette.length]+'"><span class="diary-story-avatar">'+inner+'</span></span>';
}
function diaryStoryStrip(groups,canPost){
 return '<div class="diary-story-strip" role="group" aria-label="USA50 diary story circles">'+
 (canPost?'<button class="diary-story-button diary-story-create" data-action="diary-new" aria-label="Write a diary entry"><span class="diary-story-ring create"><span class="diary-story-avatar"><span>＋</span></span></span><small>Your diary</small></button>':'')+
 groups.map((g,i)=>'<button type="button" class="diary-story-button" data-action="diary-story-open" data-value="'+textEscape(g.id)+'" aria-label="Open '+textEscape(g.name)+' diary, '+g.entries.length+' entries">'+ringAvatar(g,i)+'<small>'+textEscape(g.name)+'</small><span class="diary-story-count">'+g.entries.length+'</span></button>').join('')+
 '</div>';
}
function stopStoryTimer(){if(storyTimer){clearTimeout(storyTimer);storyTimer=null;}}
function closeDiaryStory(){
 stopStoryTimer();storyIdol=null;storyIndex=0;storyTouchStart=null;storyMode='gallery';
 const overlay=document.getElementById('diary-story-overlay');
 if(overlay)overlay.remove();
 document.body.classList.remove('diary-story-open');
 if(storyFocusReturn?.isConnected)storyFocusReturn.focus();
 storyFocusReturn=null;
}
function storyOverlay(group){
 const overlay=document.getElementById('diary-story-overlay')||document.createElement('div');
 overlay.id='diary-story-overlay';overlay.className='diary-story-overlay';
 overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
 overlay.setAttribute('aria-label',group.name+' diary entry archive');
 if(!overlay.isConnected)document.body.appendChild(overlay);
 document.body.classList.add('diary-story-open');
 return overlay;
}
function diaryStoryArchive(){
 const group=diaryGroups().find(g=>g.id===storyIdol);
 if(!group){closeDiaryStory();return}
 stopStoryTimer();storyMode='gallery';
 const overlay=storyOverlay(group);
 const archive=[...group.entries].reverse();
 const tiles=archive.map(entry=>{
   const title=(entry.text||'Diary entry').trim().slice(0,110);
   const firstPhoto=entry.photos?.[0];
   const photo=firstPhoto?'<img src="'+textEscape(firstPhoto.url)+'" alt="" loading="lazy">':'';
   return '<button type="button" class="diary-archive-tile" data-action="diary-story-select" data-value="'+textEscape(entry.id)+'" aria-label="Read Entry No. '+String(entry.number).padStart(4,'0')+' dated '+diaryDate(entry.publishedAt)+'">'+
     '<span class="diary-archive-thumbnail" style="'+paperStyle(entry)+'">'+
       (photo?'<span class="diary-archive-photo">'+photo+'</span>':'<span class="diary-archive-preview">'+textEscape(title)+'</span>')+
       '<span class="diary-archive-sticker">'+textEscape(entry.stickers?.[0]||'♡')+'</span>'+
     '</span><strong>Entry No. '+String(entry.number).padStart(4,'0')+'</strong>'+
     '<small>'+diaryDate(entry.publishedAt)+'</small></button>';
 }).join('');
 overlay.innerHTML='<div class="diary-story-backdrop" data-action="diary-story-close"></div>'+
  '<section class="diary-story-viewer diary-archive-viewer">'+
  '<header class="diary-story-header">'+ringAvatar(group,0)+
   '<div class="diary-story-author"><b>'+textEscape(group.name)+'’s Diary</b><small>'+group.entries.length+' previous '+(group.entries.length===1?'entry':'entries')+'</small></div>'+
   '<button class="diary-story-close" data-action="diary-story-close" aria-label="Close diary gallery">×</button></header>'+
  '<div class="diary-archive-heading"><span class="eyebrow">DIARY ARCHIVE</span><h2>All the little moments ♡</h2><p>Select a page to read. Newest entries appear first.</p></div>'+
  '<div class="diary-archive-grid" role="list" aria-label="'+textEscape(group.name)+' diary entries">'+tiles+'</div>'+
  '<footer class="diary-story-footer">USA50 · DIARY ENTRIES <span>'+group.entries.length+' pages</span></footer></section>';
 overlay.querySelector('.diary-archive-tile')?.focus({preventScroll:true});
}
function showStory(){
 const group=diaryGroups().find(g=>g.id===storyIdol);
 if(!group||!group.entries.length){closeDiaryStory();return;}
 const entry=group.entries[storyIndex];if(!entry){diaryStoryArchive();return;}
 stopStoryTimer();storyMode='reader';
 const owner=store?.me?.role==='admin'||store?.me?.id===entry.authorId;
 const progress=group.entries.map((p,i)=>'<span class="diary-story-progress '+(i<storyIndex?'complete':i===storyIndex?'current':'')+'" aria-label="Page '+(i+1)+' of '+group.entries.length+'"></span>').join('');
 const overlay=storyOverlay(group);
 const avatar=ringAvatar(group,0);
 overlay.innerHTML='<div class="diary-story-backdrop" data-action="diary-story-close"></div>'+
 '<div class="diary-story-viewer"><div class="diary-story-progress-row">'+progress+'</div>'+
 '<header class="diary-story-header">'+avatar+'<div class="diary-story-author"><b>'+textEscape(group.name)+'</b><small>Entry '+String(entry.number).padStart(4,'0')+' · '+diaryDate(entry.publishedAt)+'</small></div>'+
 '<button type="button" class="diary-story-gallery-back" data-action="diary-story-gallery" aria-label="View all diary entries">▦ All entries</button>'+
 (owner?'<button class="diary-story-menu" data-action="diary-delete" data-value="'+textEscape(entry.id)+'" aria-label="Delete diary entry">Delete</button>':'')+
 '<button class="diary-story-close" data-action="diary-story-close" aria-label="Close diary">×</button></header>'+
 '<div class="diary-story-paper" tabindex="0">'+diaryMarkup(entry)+'</div>'+
 '<button class="diary-story-nav previous" data-action="diary-story-prev" aria-label="Previous diary entry">‹</button>'+
 '<button class="diary-story-nav next" data-action="diary-story-next" aria-label="Next diary entry">›</button>'+
 '<footer class="diary-story-footer">USA50 · DIARY ENTRIES <span>'+String(storyIndex+1)+' / '+group.entries.length+'</span></footer></div>';
 overlay.querySelector('.diary-story-gallery-back')?.focus({preventScroll:true});
 // Diary pages are permanent posts, not disappearing stories. Do not force
 // the reader forward while a fan is reading a long notebook entry.
}
function moveStory(delta){
 const groups=diaryGroups(),ix=groups.findIndex(g=>g.id===storyIdol);
 if(ix<0){closeDiaryStory();return;}
 const next=storyIndex+delta;
 if(next>=0&&next<groups[ix].entries.length){storyIndex=next;showStory();return;}
 const following=groups[ix+(delta>0?1:-1)];
 if(!following){closeDiaryStory();return;}
 storyIdol=following.id;storyIndex=delta>0?0:following.entries.length-1;showStory();
}
function openDiaryStory(id){
 const group=diaryGroups().find(g=>g.id===id);
 if(!group)return;
 storyFocusReturn=document.activeElement;
 storyIdol=id;storyIndex=group.entries.length-1;diaryStoryArchive();
}
function officialCarousel(posts){
 const count=Math.ceil(posts.length/officialPageSize);
 officialPage=Math.max(0,Math.min(officialPage,count-1));
 const pages=Array.from({length:count},(_,i)=>{
  const group=posts.slice(i*officialPageSize,(i+1)*officialPageSize);
  return '<div class="official-page" role="group" aria-label="Page '+(i+1)+' of '+count+'"><div class="official-social-grid">'+group.map(officialCard).join('')+'</div></div>';
 }).join('');
 const dots=Array.from({length:count},(_,i)=>'<button type="button" class="official-page-dot '+(i===officialPage?'active':'')+'" data-action="official-page" data-value="'+i+'" aria-current="'+(i===officialPage?'page':'false')+'" aria-label="Official posts page '+(i+1)+'"><span></span></button>').join('');
 return '<div class="official-carousel" aria-label="Swipe through USA50 official posts"><div class="official-carousel-track">'+pages+'</div></div>'+
 (count>1?'<nav class="official-carousel-controls" aria-label="Official channel posts">'+
 '<button type="button" data-action="official-prev" aria-label="Previous official posts">‹</button>'+
 '<div class="official-page-dots">'+dots+'</div>'+
 '<button type="button" data-action="official-next" aria-label="Next official posts">›</button>'+
 '<small aria-live="polite">Page '+(officialPage+1)+' / '+count+'</small></nav>':'');
}
function updateOfficialCarouselPosition(){
 const carousel=document.querySelector('.official-carousel');
 if(carousel)carousel.scrollLeft=officialPage*carousel.clientWidth;
}
function updateOfficialCarouselControls(){
 const block=document.querySelector('.official-social-block'), controls=block?.querySelector('.official-carousel-controls');
 if(!controls)return;
 controls.querySelectorAll('.official-page-dot').forEach((dot,i)=>{
  dot.classList.toggle('active',i===officialPage);
  dot.setAttribute('aria-current',i===officialPage?'page':'false');
 });
 const label=controls.querySelector('small');
 if(label)label.textContent='Page '+(officialPage+1)+' / '+officialPageCount();
 const row=controls.querySelector('.official-page-dots'),active=row?.querySelector('.active');
 if(row&&active)row.scrollLeft=active.offsetLeft-(row.clientWidth-active.offsetWidth)/2;
}
function officialDiarySection(){
 queueMicrotask(updateOfficialCarouselPosition);
 const data=getData(),groups=diaryGroups(),official=data.officialPosts||[];
 return '<section class="official-diary-section"><div class="diary-stories-heading"><div><h2>Diary Entries ♡</h2></div><span class="diary-story-hint">Tap a story to read</span></div>'+
 (groups.length||data.canPost?diaryStoryStrip(groups,data.canPost):
 '<div class="glass panel diary-empty">The diary is waiting for its first page. ♡<p>New pages from the idols will appear here.</p></div>')+
 '<div class="official-social-block"><div class="social-section-heading"><div><h2>Official Channels</h2></div></div>'+
 (official.length?officialCarousel(official):
 '<div class="glass panel official-social-empty">No official posts added yet. YouTube imports from its configured channel ID; Instagram and TikTok need a verified provider integration or a post added by management.</div>')+'</div>'+
 '</section>';
}
const previousCommunity=communityScreen;
communityScreen=function(){const page=previousCommunity();return page.includes('class="social-tabs"')?officialDiarySection()+page:page;};
function diaryNewModal(){
 diaryPhotos=[];
 const options=Object.entries(pageNames).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('');
 const colorChoices=Object.entries(colors).map(([label,value])=>'<option value="'+value+'">'+label+'</option>').join('');
 showModal('Create Diary Entry ♡','<form id="diary-entry-form" class="diary-form"><p class="lead">Your entries are numbered separately from other idols. The date and number are assigned when you publish.</p>'+
 '<div class="diary-form-row"><label>Paper style<select name="layout">'+options+'</select></label><label>Page color<select name="paper">'+colorChoices+'</select></label></div>'+
 '<div class="diary-form-row"><label>Line color<input type="color" name="lineColor" value="#c6b7b0"></label><label>Ink color<input type="color" name="textColor" value="#4c3c53"></label></div>'+
 '<label>What happened today?<textarea name="text" required maxlength="6000" rows="8" placeholder="Dear diary… ✦"></textarea></label>'+
 '<label>Stickers / emoji (choose several)</label><div class="diary-sticker-options">'+['♡','✦','☆','☁️','🌷','🐰','🎀','💌','🫧','🦋','🍒','⭐','🪼','🍀','🦄','✨','💗','🌸'].map(s=>'<button type="button" class="diary-sticker-pick" data-action="diary-sticker" data-value="'+s+'">'+s+'</button>').join('')+'</div>'+
 '<label>Polaroid photos <small>Up to 4 pictures, 700 KB each after resizing</small><input type="file" name="photos" id="diary-photo-picker" accept="image/*" multiple></label>'+
 '<div id="diary-photo-preview" class="diary-upload-preview"></div>'+
 '<div id="diary-live-preview" class="diary-preview diary-layout-editor" aria-label="Editable diary page layout"></div>'+
 '<button type="submit" class="btn">Publish Diary Entry ✦</button></form>');
 updateDiaryPreview();
}
function updateDiaryPreview(){
 const form=document.querySelector('#diary-entry-form');if(!form)return;
 const f=new FormData(form);
 const stickers=window.USA50DiaryLayout?.getStickerList()||[...form.querySelectorAll('.diary-sticker-pick.selected')].map(x=>x.dataset.value);
 const item={number:0,author:store.me?.displayName||'USA50 Idol',publishedAt:new Date().toISOString(),text:f.get('text')||'Your diary preview…',layout:f.get('layout'),paper:f.get('paper'),lineColor:f.get('lineColor'),textColor:f.get('textColor'),stickers:window.USA50DiaryLayout?[]:stickers,photos:[]};
 const area=document.querySelector('#diary-live-preview');if(area)area.innerHTML=diaryMarkup(item);
 window.USA50DiaryLayout?.sync();
}
function resizeDiaryPhoto(file){
 return new Promise((resolve,reject)=>{
  if(!file.type.startsWith('image/'))return reject(new Error('Choose an image file'));
  if(file.size>12000000)return reject(new Error('Photo must be under 12 MB'));
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{
    try{
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,960/Math.max(img.width,img.height));
      canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      let quality=.75,base64='';
      while(quality>=.3){
        base64=canvas.toDataURL('image/jpeg',quality).split(',')[1];
        if(base64.length<930000)break;
        quality-=.1;
      }
      URL.revokeObjectURL(url);
      if(base64.length>=930000)return reject(new Error('Image is too detailed; choose a smaller photo'));
      resolve({mime:'image/jpeg',data:base64,caption:file.name.replace(/\.[^.]+$/,'').slice(0,80)});
    }catch(ex){URL.revokeObjectURL(url);reject(ex);}
  };
  img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Could not read photo'));};img.src=url;
 });
}
const previousDiaryAct=act;
act=async function(name,node){
 if(name==='official-page'||name==='official-next'||name==='official-prev'){
  const count=officialPageCount();
  if(!count)return;
  officialPage=name==='official-page'?Number(node.dataset.value):officialPage+(name==='official-next'?1:-1);
  // Wrap at the ends so all posts remain reachable without dead-end arrows.
  officialPage=(officialPage+count)%count;
  const carousel=document.querySelector('.official-carousel');
  if(carousel)carousel.scrollTo({left:officialPage*carousel.clientWidth,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  updateOfficialCarouselControls();
  return;
 }
 if(name==='official-sync-now'){
  if(store?.me?.role!=='admin')return toast('Management only.');
  node.disabled=true;node.textContent='Checking connected accounts…';
  try{
    const result=await request('/api/official/sync',{method:'POST',body:'{}'});
    await refresh();
    const imported=(result.instagram?.imported||0)+(result.tiktok?.imported||0);
    toast(imported?imported+' new official posts imported ✦':'Feed check complete. No new posts found.');
  }finally{node.disabled=false;node.textContent='↻ Check connected feeds now';}
  return;
 }
 if(name==='official-remove'){
  if(store?.me?.role!=='admin')return toast('Management only.');
  if(!confirm('Remove this post from Official Channels?'))return;
  await request('/api/official/delete',{method:'POST',body:JSON.stringify({id:node.dataset.value})});
  officialPage=0;await refresh();toast('Official channel post removed.');return;
 }
 if(name==='diary-story-open'){openDiaryStory(node.dataset.value);return;}
 if(name==='diary-story-gallery'){diaryStoryArchive();return;}
 if(name==='diary-story-select'){const group=diaryGroups().find(g=>g.id===storyIdol);const index=group?.entries.findIndex(p=>p.id===node.dataset.value)??-1;if(index>=0){storyIndex=index;showStory();}return;}
 if(name==='diary-story-close'){closeDiaryStory();return;}
 if(name==='diary-story-next'){moveStory(1);return;}
 if(name==='diary-story-prev'){moveStory(-1);return;}
 if(name==='diary-new'){if(!getData().canPost)return toast('Only idol accounts can publish diary entries');return diaryNewModal();}
 if(name==='diary-sticker'){node.classList.toggle('selected');updateDiaryPreview();return;}
 if(name==='diary-delete'){
  if(!confirm('Delete this diary entry for everyone?'))return;
  await request('/api/diary/delete',{method:'POST',body:JSON.stringify({id:node.dataset.value})});closeDiaryStory();await refresh();return;
 }
 return previousDiaryAct(name,node);
};
// The app's shared document click delegation handles story actions, including the overlay.
document.addEventListener('keydown',event=>{
 if(!storyIdol)return;
 if(event.key==='Escape'){if(storyMode==='reader')diaryStoryArchive();else closeDiaryStory();return;}
 if(event.key==='ArrowRight'&&storyMode==='reader'){event.preventDefault();moveStory(1);}
 if(event.key==='ArrowLeft'&&storyMode==='reader'){event.preventDefault();moveStory(-1);}
});
document.addEventListener('touchstart',event=>{
 if(!storyIdol||!event.target.closest('#diary-story-overlay'))return;
 storyTouchStart={x:event.changedTouches[0].clientX,y:event.changedTouches[0].clientY};
},{passive:true});
document.addEventListener('touchend',event=>{
 if(!storyIdol||!storyTouchStart||!event.target.closest('#diary-story-overlay'))return;
 const dx=event.changedTouches[0].clientX-storyTouchStart.x,dy=event.changedTouches[0].clientY-storyTouchStart.y;
 if(storyMode==='reader'&&Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)moveStory(dx<0?1:-1);
 storyTouchStart=null;
},{passive:true});
// Native horizontal momentum scrolling allows dragging through consecutive cards.
let carouselScrollTimer;
document.addEventListener('scroll',event=>{
 if(!event.target?.classList?.contains('official-carousel'))return;
 clearTimeout(carouselScrollTimer);
 carouselScrollTimer=setTimeout(()=>{
  const carousel=event.target,count=officialPageCount();
  if(!count||!carousel.clientWidth)return;
  officialPage=Math.min(count-1,Math.max(0,Math.round(carousel.scrollLeft/carousel.clientWidth)));
  updateOfficialCarouselControls();
 },100);
},true);
document.addEventListener('input',event=>{if(event.target.closest('#diary-entry-form'))updateDiaryPreview()});
document.addEventListener('change',async event=>{
 if(event.target?.id!=='diary-photo-picker')return;
 const files=Array.from(event.target.files||[]);
 if(files.length>4){toast('Choose up to 4 photos');event.target.value='';return;}
 try{diaryPhotos=await Promise.all(files.map(resizeDiaryPhoto));window.USA50DiaryLayout?.photosChanged(diaryPhotos);const area=document.querySelector('#diary-photo-preview');if(area)area.innerHTML=diaryPhotos.map(x=>'<span>📸 '+textEscape(x.caption)+'</span>').join(' ');}catch(err){diaryPhotos=[];toast(err.message);}
});
const previousDiaryAdmin=showAdmin;
showAdmin=async function(){
 await previousDiaryAdmin();
 const host=document.querySelector('#admin-content');
 if(!host||store.me?.role!=='admin')return;
 const settings=getData().settings||{};
 const auto=settings.autoSync||{};
 const syncRow=(name,value)=>{
   const configured=Boolean(value?.configured);
   const when=value?.lastSuccess?new Date(value.lastSuccess).toLocaleString('en-US'):'Not yet';
   return '<div class="official-sync-row"><strong>'+name+'</strong><span class="'+(configured?'ready':'disconnected')+'">'+
     (configured?'Credentials configured':'Not connected')+'</span><small>Last successful import: '+textEscape(when)+'</small>'+
     (value?.lastError?'<small class="official-sync-error">Last error: '+textEscape(value.lastError)+'</small>':'')+'</div>';
 };
 const input=(name,value,placeholder)=>'<label>'+name+'<input name="'+name+'" value="'+textEscape(value||'')+'" placeholder="'+placeholder+'"></label>';
 host.insertAdjacentHTML('beforeend','<section class="glass panel diary-admin-sources"><span class="eyebrow">USA50 OFFICIAL FEED</span><h3>Connect official channels</h3><p class="lead">YouTube checks public uploads every ten minutes. Instagram Graph API and TikTok Display API can now import posts automatically every twenty minutes <strong>after authorized tokens are configured in Railway</strong>. A username alone does not grant account access; no private content is scraped.</p>'+
 '<div class="official-sync-dashboard">'+syncRow('Instagram',auto.instagram)+syncRow('TikTok',auto.tiktok)+'</div>'+
 '<button class="btn secondary" type="button" data-action="official-sync-now">↻ Check connected feeds now</button>'+
 '<p class="lead">Connect authorized account credentials in Railway using the setup guide in GitHub. API tokens stay on the server and are never entered in this form.</p>'+
 '<form id="official-source-form" class="diary-form">'+
 input('youtubeChannelId',settings.youtubeChannelId,'UC… (24 characters)')+
 input('instagramUsername',settings.instagramUsername,'Official Instagram username')+
 input('tiktokUsername',settings.tiktokUsername,'Official TikTok username')+
 '<button class="btn" type="submit">Save official channels</button></form>'+
 '<div class="divider"></div><h3>Add an official post ✧</h3>'+
 '<p class="lead">Publish a public official post without waiting for a provider integration. YouTube thumbnails load automatically; TikTok previews are requested from its source when available. Instagram no longer supplies cover images through oEmbed, so you can attach a thumbnail from the official content.</p>'+
 '<form id="official-post-form" class="diary-form">'+
 '<label>Link to official post<input name="url" type="url" required placeholder="https://www.instagram.com/reel/… or https://www.tiktok.com/@…/video/…"></label>'+
 '<label>Display title<input name="title" maxlength="170" required placeholder="New USA50 performance clip"></label>'+
 '<label>Optional source cover image (Instagram / TikTok)<input id="official-post-thumbnail" name="thumbnail" type="file" accept="image/jpeg,image/png,image/webp"><small>Optional. Crop from your own official post, or use its approved source cover. Reduced to JPEG before uploading; no source thumbnail will be invented.</small></label>'+
 '<button class="btn" type="submit">Add to Official Channels</button></form></section>');
};
const previousDiarySubmit=submitForm;
submitForm=async function(form){
 if(form.id==='official-source-form'){
  const fd=Object.fromEntries(new FormData(form));
  await request('/api/official/sources',{method:'POST',body:JSON.stringify(fd)});
  await refresh();toast('Official channel settings saved');return;
 }
 if(form.id==='official-post-form'){
  const fd=new FormData(form);
  const payload={url:String(fd.get('url')||''),title:String(fd.get('title')||'').trim()};
  const cover=fd.get('thumbnail');
  if(cover&&cover.size){
    const photo=await resizeDiaryPhoto(cover);
    payload.thumbnailDataUrl='data:'+photo.mime+';base64,'+photo.data;
  }
  await request('/api/official/publish',{method:'POST',body:JSON.stringify(payload)});
  await refresh();toast('Official post added ✧');return;
 }
 if(form.id!=='diary-entry-form')return previousDiarySubmit(form);
 const fd=new FormData(form);
 const stickers=window.USA50DiaryLayout?.getStickerList()||[...form.querySelectorAll('.diary-sticker-pick.selected')].map(x=>x.dataset.value);
 const data={text:String(fd.get('text')||''),layout:fd.get('layout'),paper:fd.get('paper'),lineColor:fd.get('lineColor'),textColor:fd.get('textColor'),stickers,photos:diaryPhotos,placedItems:window.USA50DiaryLayout?.export()||[]};
 await request('/api/diary/publish',{method:'POST',body:JSON.stringify(data)});
 hideModal();diaryPhotos=[];window.USA50DiaryLayout?.reset();await refresh();toast('Diary Entry published! ♡');
};
})();