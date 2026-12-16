import React,{useEffect,useRef,useState} from 'react';
import {PHOTO_LIMIT,GRID_OPTIONS,gridRows,blogError,BLOG_SECTION_LIMIT,BLOG_LIMIT} from '../../social-formats.mjs';
import {ReelTrimmer} from './reel-trimmer';
import {Icon} from './ui';
import {preparePhoto,PROFILE_IMAGE_ACCEPT} from './photo-crop';

function PhotoSlider({media}){
 const list=useRef(null),[index,setIndex]=useState(0);
 const count=media.images.length;
 function show(next){
  const el=list.current;
  el.scrollTo({left:next*el.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 return <div className="photo-slider" role="region" aria-label="Photo carousel">
  <div className={'slide-strip frame-'+media.aspect} ref={list}
   onScroll={e=>{const el=e.currentTarget;setIndex(Math.max(0,Math.min(count-1,Math.round(el.scrollLeft/el.clientWidth))));}}
   onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1));}}}
   tabIndex={count>1?0:undefined}>
   {media.images.map((image,i)=><img key={image.url} loading="lazy" src={image.url} alt={image.alt||'Photo '+(i+1)+' of '+count}/>)}
  </div>
  {count>1&&<>
   <span className="slide-count" aria-live="polite">{index+1} / {count}</span>
   {index>0&&<button type="button" className="slide-prev" onClick={()=>show(index-1)} aria-label="Previous photo"><Icon name="chevron"/></button>}
   {index<count-1&&<button type="button" className="slide-next" onClick={()=>show(index+1)} aria-label="Next photo"><Icon name="chevron"/></button>}
   <div className="slide-dots">{media.images.map((image,i)=><button type="button" key={image.url} onClick={()=>show(i)} aria-label={'Go to photo '+(i+1)} aria-current={index===i?'true':undefined}/>)}</div>
  </>}
 </div>;
}
export function Spread({images,layout,select,selected}){
 const rows=gridRows(images.length,layout);
 const ratio=layout==='rows'?Math.min(1.8,Math.ceil(images.length/rows.length)/rows.length):
  Math.min(1.8,rows[0].length/rows.length);
 const Tile=select?'button':'span';
 return <span className="photo-spread" style={{
  gridTemplateAreas:rows.map(row=>'"'+[...row].join(' ')+'"').join(' '),
  gridTemplateColumns:'repeat('+rows[0].length+',minmax(0,1fr))',
  gridTemplateRows:'repeat('+rows.length+',minmax(0,1fr))',aspectRatio:ratio
 }}>
  {images.map((photo,i)=><Tile key={photo.key||photo.url} style={{gridArea:String.fromCharCode(97+i)}}
   {...(select?{type:'button',onClick:()=>select(i),'aria-label':(selected==null?'Open':'Select')+' tile '+(i+1),
    'aria-pressed':selected==null?undefined:selected===i}:{})}>
   <img src={photo.url} loading="lazy" style={{objectPosition:(photo.focus??50)+'% '+(photo.focus??50)+'%'}} alt={photo.alt||'Photo '+(i+1)}/>
  </Tile>)}
 </span>;
}
function PublishedGrid({media}){
 const [index,setIndex]=useState(0),dialog=useRef(null);
 function step(direction){setIndex(i=>(i+direction+media.images.length)%media.images.length);}
 return <div className="published-grid">
  <Spread images={media.images} layout={media.layout} select={i=>{setIndex(i);dialog.current.showModal();}}/>
  <dialog ref={dialog} className="spread-viewer" aria-label="Grid photo" onKeyDown={e=>{
   e.stopPropagation();
   if(e.key==='ArrowLeft')step(-1);
   if(e.key==='ArrowRight')step(1);
  }} onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
   <img src={media.images[index].url} loading="lazy" alt={media.images[index].alt||'Photo '+(index+1)}/>
   <div>
    <button type="button" aria-label="Previous tile" onClick={()=>step(-1)}><Icon name="back"/></button>
    <span aria-live="polite">{index+1} / {media.images.length}</span>
    <button type="button" aria-label="Next tile" onClick={()=>step(1)}><Icon name="back" className="flip-icon"/></button>
    <button type="button" aria-label="Close photo" onClick={()=>dialog.current.close()}><Icon name="x"/></button>
   </div>
  </dialog>
 </div>;
}
export function PostMedia({media}){
 const video=useRef(null);
 useEffect(()=>{
  const el=video.current;if(!el||!window.IntersectionObserver)return;
  const observer=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)el.pause();});
  observer.observe(el);return ()=>observer.disconnect();
 },[media.url]);
 if(media.kind==='grid')return <PublishedGrid media={media}/>;
 if(media.kind==='blog')return <div className="blog-post">{media.images.map((photo,i)=>
  <figure key={photo.url}>
   <img loading="lazy" src={photo.url} alt={photo.alt||'Photo '+(i+1)}/>
   {photo.text&&<figcaption dir="auto">{photo.text}</figcaption>}
  </figure>)}</div>;
 if(media.kind==='carousel')return <PhotoSlider media={media}/>;
 return <div className="fan-reel"><video ref={video} aria-label="Fan Reel" playsInline controls loop preload="none" poster={media.poster} src={media.url}
  onPlay={e=>{document.querySelectorAll('.fan-reel video').forEach(v=>{if(v!==e.currentTarget)v.pause();});}}/></div>;
}

export function useMediaDraft(media){
 const [photos,setPhotos]=useState(media?.images||[]),[aspect,setAspect]=useState(media?.aspect||'fit'),[index,setIndex]=useState(0);
 const [layout,setLayout]=useState(media?.layout||'mosaic');
 const texts=photos.map(p=>p.text||''),focus=photos.map(p=>p.focus??50);
 const [clip,setClip]=useState(null);
 const source=clip?.src;
 useEffect(()=>()=>{if(source)URL.revokeObjectURL(source);},[source]);
 async function upload(kind,post){
  const body=new FormData();
  if(kind!=='reel'){
   body.append('post',JSON.stringify({...post,kind,aspect,alts:photos.map(p=>p.alt),
    ...(kind==='grid'?{layout,focus}:kind==='blog'?{texts}:{})}));
   for(const photo of photos){
    const bytes=Uint8Array.from(atob(photo.url.split(',')[1]),ch=>ch.charCodeAt(0));
    const image=new Blob([bytes],{type:'image/jpeg'});
    body.append('media',image,'photo.jpg');
   }
  }else{
   const {start,end,cover,muted,file}=clip;
   body.append('post',JSON.stringify({...post,kind,start,end,cover,muted}));
   body.append('media',file,'clip');
  }
  return body;
 }
 return {photos,setPhotos,index,setIndex,aspect,setAspect,clip,setClip,upload,layout,setLayout,texts,focus};
}

function MediaPicker({kind='carousel',video=false,receive,compact=false,disabled,label}){
 const ref=useRef(null);
 const [over,setOver]=useState(false);
 return <>
  <input hidden type="file" ref={ref} disabled={disabled} multiple={!video} aria-label={video?'Choose Reel video':'Choose '+kind+' photos'}
   accept={video?'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm':PROFILE_IMAGE_ACCEPT}
   onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)receive(files);}}/>
  <button type="button" className={(compact?'media-small':'media-picker')+(over?' over':'')} disabled={disabled} onClick={()=>ref.current.click()}
   onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={()=>setOver(false)}
   onDrop={e=>{e.preventDefault();setOver(false);if(!disabled&&e.dataTransfer.files.length)receive(Array.from(e.dataTransfer.files));}}>
   <span><Icon name={compact?'plus':video?'film':'photos'} size={compact?16:33}/></span>
   <strong>{label}</strong>
   {!compact&&<small>{video?'MP4, MOV or WebM · Up to 40 MB':(kind==='grid'?'Select 2–':'Select up to ')+PHOTO_LIMIT+' photos'}</small>}
  </button>
 </>;
}
export function PhotoEditor({kind,draft,busy,setBusy,setError,editing}){
 const {photos,setPhotos,index,setIndex,aspect,setAspect,layout,setLayout,texts}=draft;
 const grid=kind==='grid';
 const order=useRef(null);
 useEffect(()=>{
  const list=order.current,tile=list?.children[index];
  if(tile)list.scrollLeft=tile.offsetLeft-(list.clientWidth-tile.offsetWidth)/2;
 },[index,kind]);
 const current=photos[index];
 async function receive(files){
  if(photos.length+files.length>PHOTO_LIMIT){setError('Choose up to '+PHOTO_LIMIT+' photos in total.');return;}
  setError('');setBusy('Preparing photos…');
  try{
   const next=[];
   for(const file of files){
    next.push({key:crypto.randomUUID(),url:await preparePhoto(file,{maxSide:1440,maxChars:1500000}),alt:''});
   }
   setPhotos([...photos,...next]);setIndex(photos.length);
  }catch(err){setError(err.message);}finally{setBusy('');}
 }
 function change(i,patch){
  setPhotos(photos.map((photo,j)=>i===j?{...photo,...patch}:photo));
 }
 function move(to,from=index){
  const next=photos.slice();next.splice(from,1);next.splice(to,0,photos[from]);
  setPhotos(next);setIndex(to);
 }
 function remove(at){
  setPhotos(photos.filter((_,i)=>i!==at));setIndex(Math.max(0,Math.min(at,photos.length-2)));setError('');
 }
 if(!current)return <div>
  <MediaPicker kind={kind} label={kind==='blog'?'Add story photos':grid?'Add grid photos':'Add photos'} receive={receive} disabled={busy}/>
  {kind!=='carousel'&&<p className="reel-note">{grid?'Arrange your photos into a single spread. Tap a tile to move it.':'Add a photo and write beneath it. Add more photos to continue your story.'}</p>}
 </div>;
 const more=!editing&&photos.length<PHOTO_LIMIT&&<MediaPicker kind={kind} label="Add more" compact receive={receive} disabled={busy}/>;
 const alt=i=><label className="studio-field">Alt text for photo {i+1}<input value={photos[i].alt} maxLength={180}
  placeholder="Describe this photo (optional)" onChange={e=>change(i,{alt:e.target.value})}/></label>;
 if(kind==='blog'){
  const issue=blogError(texts,photos.length);
  return <section className="blog-editor" aria-label="Blog sections">
   <p role="status">{issue||photos.length+' / '+PHOTO_LIMIT+' photos · '+texts.join('').length.toLocaleString()+' / '+BLOG_LIMIT.toLocaleString()+' characters'}</p>
   {photos.map((photo,i)=><section key={photo.key||photo.url}>
    <div className="photo-tools"><strong>Photo {i+1}</strong>
     {!editing&&<>
      <button type="button" aria-label={'Move section '+(i+1)+' up'} disabled={!i} onClick={()=>move(i-1,i)}><Icon name="back" className="point-up" size={17}/></button>
      <button type="button" aria-label={'Move section '+(i+1)+' down'} disabled={i===photos.length-1} onClick={()=>move(i+1,i)}><Icon name="back" className="point-down" size={17}/></button>
      <button type="button" aria-label={'Remove section '+(i+1)} onClick={()=>remove(i)}><Icon name="trash" size={17}/></button>
     </>}
    </div>
    <img alt={photo.alt||'Story photo '+(i+1)} src={photo.url}/>
    <textarea aria-label={'Text below photo '+(i+1)} rows={3} maxLength={BLOG_SECTION_LIMIT} dir="auto" value={texts[i]}
     placeholder="Write beneath this photo…" onChange={e=>change(i,{text:e.target.value})}/>
    <div className="blog-details"><details><summary>Alt text</summary>{alt(i)}</details><small>{texts[i].length} / {BLOG_SECTION_LIMIT}</small></div>
   </section>)}
   {more&&<div className="photo-tools">{more}</div>}
  </section>;
 }
 return <section className="photo-editor" aria-label={grid?'Grid photos':'Carousel photos'}>
  {grid?<>
   <Spread images={photos} layout={layout} select={setIndex} selected={index}/>
   {photos.length<2?<p role="status" className="reel-note">Add at least two photos for a grid.</p>:
    <div className="photo-aspect" role="group" aria-label="Grid layout">
     {GRID_OPTIONS.map(id=><button key={id} type="button" aria-pressed={layout===id} onClick={()=>setLayout(id)}>{id[0].toUpperCase()+id.slice(1)}</button>)}
    </div>}
  </>:  <div className={'selected-photo frame-'+aspect}>
   <img src={current.url} alt={current.alt||'Selected photo '+(index+1)}/>
   <span className="slide-count">{index+1} / {photos.length}</span>
  </div>}
  <div className="photo-order" ref={order}>
   {photos.map((item,i)=><button key={item.key||item.url} type="button" onClick={()=>setIndex(i)} aria-pressed={i===index} aria-label={'Select photo '+(i+1)}><img alt="" src={item.url}/><b>{i+1}</b></button>)}
  </div>
  {!editing&&<>
   <div className="photo-tools">
    {more}
    <button type="button" aria-label="Move photo left" disabled={!index} onClick={()=>move(index-1)}><Icon name="back" size={18}/></button>
    <button type="button" aria-label="Move photo right" disabled={index===photos.length-1} onClick={()=>move(index+1)}><Icon name="back" className="flip-icon" size={18}/></button>
    <button type="button" aria-label="Remove photo" onClick={()=>remove(index)}><Icon name="trash" size={18}/></button>
   </div>
   {!grid&&<div className="photo-aspect" role="group" aria-label="Crop for all photos">
    {[['fit','Fit'],['square','Square'],['portrait','Portrait']].map(([id,name])=><button key={id} type="button" aria-pressed={aspect===id} onClick={()=>setAspect(id)}>{name}</button>)}
   </div>}
  </>}
  {grid&&photos.length>1&&<div className="grid-focus">
   <label htmlFor="focus-tile">Reframe photo {index+1}</label>
   <input id="focus-tile" type="range" min="0" max="100" value={current.focus??50} onChange={e=>change(index,{focus:+e.target.value})}/>
   <button type="button" onClick={()=>change(index,{focus:50})}>Center</button>
  </div>}
  {alt(index)}
 </section>;
}

export function ReelEditor({draft,setError,busy}){
 const {clip,setClip}=draft;
 function receive(files){
  const file=files[0];setError('');
  if(files.length!==1||!file.size||file.size>40000000){setError('Choose one video under 40 MB.');return;}
  if(!/\.(mp4|mov|webm)$/i.test(file.name)&&!/^video\/(mp4|webm|quicktime)$/.test(file.type)){setError('Choose an MP4, MOV or WebM file.');return;}
  setClip({file,src:URL.createObjectURL(file),start:0,end:0,cover:0,muted:false,duration:0});
 }
 if(!clip)return <div><MediaPicker label="Select video" video receive={receive} disabled={busy}/><p className="reel-note">Choose up to 5 minutes of video and trim your Reel to 60 seconds or less.</p></div>;
 return <section className="reel-editor" aria-label="Reel preview">
  <ReelTrimmer key={clip.src} clip={clip} setClip={setClip} setError={setError}/>
  <div className="photo-tools">
   <MediaPicker video compact label="Replace video" receive={receive} disabled={busy}/>
   <button type="button" aria-label="Remove video" onClick={()=>{setClip(null);setError('');}}><Icon name="trash" size={18}/></button>
  </div>
 </section>;
}
