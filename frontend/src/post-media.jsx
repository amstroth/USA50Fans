import React,{useEffect,useRef,useState} from 'react';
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
export function PostMedia({media}){
 const video=useRef(null);
 useEffect(()=>{
  const el=video.current;if(!el||!window.IntersectionObserver)return;
  const observer=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)el.pause();});
  observer.observe(el);return ()=>observer.disconnect();
 },[media.url]);
 if(media.kind==='carousel')return <PhotoSlider media={media}/>;
 return <div className="fan-reel"><video ref={video} aria-label="Fan Reel" playsInline controls loop preload="none" poster={media.poster} src={media.url}
  onPlay={e=>{document.querySelectorAll('.fan-reel video').forEach(v=>{if(v!==e.currentTarget)v.pause();});}}/></div>;
}

export function useMediaDraft(media){
 const [photos,setPhotos]=useState(media?.images||[]),[aspect,setAspect]=useState(media?.aspect||'fit'),[index,setIndex]=useState(0);
 const [clip,setClip]=useState(null);
 const source=clip?.src;
 useEffect(()=>()=>{if(source)URL.revokeObjectURL(source);},[source]);
 async function upload(kind,post){
  const body=new FormData();
  if(kind==='carousel'){
   body.append('post',JSON.stringify({...post,kind,aspect,alts:photos.map(p=>p.alt)}));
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
 return {photos,setPhotos,index,setIndex,aspect,setAspect,clip,setClip,upload};
}

function MediaPicker({video=false,receive,compact=false,disabled,label}){
 const ref=useRef(null);
 const [over,setOver]=useState(false);
 return <>
  <input hidden type="file" ref={ref} disabled={disabled} multiple={!video} aria-label={video?'Choose Reel video':'Choose carousel photos'}
   accept={video?'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm':PROFILE_IMAGE_ACCEPT}
   onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)receive(files);}}/>
  <button type="button" className={(compact?'media-small':'media-picker')+(over?' over':'')} disabled={disabled} onClick={()=>ref.current.click()}
   onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={()=>setOver(false)}
   onDrop={e=>{e.preventDefault();setOver(false);if(!disabled&&e.dataTransfer.files.length)receive(Array.from(e.dataTransfer.files));}}>
   <span><Icon name={compact?'plus':video?'film':'photos'} size={compact?16:33}/></span>
   <strong>{label}</strong>
   {!compact&&<small>{video?'MP4, MOV or WebM · Up to 40 MB':'Select up to 10 photos'}</small>}
  </button>
 </>;
}
export function PhotoEditor({draft,busy,setBusy,setError,editing}){
 const {photos,setPhotos,index,setIndex,aspect,setAspect}=draft;
 const current=photos[index];
 async function receive(files){
  if(photos.length+files.length>10){setError('Choose up to 10 photos in total.');return;}
  setError('');setBusy('Preparing photos…');
  try{
   const next=[];
   for(const file of files){
    next.push({key:crypto.randomUUID(),url:await preparePhoto(file,{maxSide:1440,maxChars:1500000}),alt:''});
   }
   setPhotos([...photos,...next]);setIndex(photos.length);
  }catch(err){setError(err.message);}finally{setBusy('');}
 }
 function move(to){
  const next=photos.slice();next.splice(index,1);next.splice(to,0,current);
  setPhotos(next);setIndex(to);
 }
 function remove(){
  setPhotos(photos.filter((_,i)=>i!==index));setIndex(Math.max(0,Math.min(index,photos.length-2)));setError('');
 }
 if(!current)return <MediaPicker label="Add photos" receive={receive} disabled={busy}/>;
 return <section className="photo-editor" aria-label="Carousel photos">
  <div className={'selected-photo frame-'+aspect}>
   <img src={current.url} alt={current.alt||'Selected photo '+(index+1)}/>
   <span className="slide-count">{index+1} / {photos.length}</span>
  </div>
  <div className="photo-order">
   {photos.map((item,i)=><button key={item.key||item.url} type="button" onClick={()=>setIndex(i)} aria-pressed={i===index} aria-label={'Select photo '+(i+1)}><img alt="" src={item.url}/><b>{i+1}</b></button>)}
  </div>
  {!editing&&<>
   <div className="photo-tools">
    {photos.length<10&&<MediaPicker label="Add more" compact receive={receive} disabled={busy}/>}
    <button type="button" aria-label="Move photo left" disabled={!index} onClick={()=>move(index-1)}><Icon name="back" size={18}/></button>
    <button type="button" aria-label="Move photo right" disabled={index===photos.length-1} onClick={()=>move(index+1)}><Icon name="back" className="flip-icon" size={18}/></button>
    <button type="button" aria-label="Remove photo" onClick={remove}><Icon name="trash" size={18}/></button>
   </div>
   <div className="photo-aspect" role="group" aria-label="Crop for all photos">
    {[['fit','Fit'],['square','Square'],['portrait','Portrait']].map(([id,name])=><button key={id} type="button" aria-pressed={aspect===id} onClick={()=>setAspect(id)}>{name}</button>)}
   </div>
  </>}
  <label className="studio-field">Alt text for photo {index+1}<input value={current.alt} maxLength={180} placeholder="Describe this photo (optional)" onChange={e=>setPhotos(photos.map((item,i)=>i===index?{...item,alt:e.target.value}:item))}/></label>
 </section>;
}

const time=seconds=>Math.floor(seconds/60)+':'+(seconds%60).toFixed(1).padStart(4,'0');
export function ReelEditor({draft,setError,busy}){
 const {clip,setClip}=draft,player=useRef(null);
 function receive(files){
  const file=files[0];setError('');
  if(files.length!==1||!file.size||file.size>40000000){setError('Choose one video under 40 MB.');return;}
  if(!/\.(mp4|mov|webm)$/i.test(file.name)&&!/^video\/(mp4|webm|quicktime)$/.test(file.type)){setError('Choose an MP4, MOV or WebM file.');return;}
  setClip({file,src:URL.createObjectURL(file),start:0,end:0,cover:0,muted:false,duration:0});
 }
 function metadata(){
  const el=player.current,t=el.duration;
  if(!Number.isFinite(t)||t<.3||t>300.1||!el.videoWidth||el.videoWidth*el.videoHeight>4096*2304){
   setError('Choose a playable video between 0.3 seconds and 5 minutes, up to 4K.');setClip(null);return;
  }
  if(clip.duration){el.currentTime=clip.cover;return;}
  const duration=Math.floor(t*10)/10,end=Math.min(60,duration);
  setClip({...clip,duration,end});el.currentTime=0;
 }
 function adjust(field,n){
  let {start,end}=clip;
  if(field==='start'){
   start=n;
   end=start+.3>end?Math.min(clip.duration,start+60):Math.min(end,start+60);
  }
  if(field==='end')end=n;
  const cover=Math.min(end-.1,Math.max(start,field==='cover'?n:clip.cover));
  const video=player.current;video.pause();video.currentTime=field==='end'?end-.1:field==='start'?start:cover;
  setClip({...clip,start,end,cover});
 }
 if(!clip)return <div><MediaPicker label="Select video" video receive={receive} disabled={busy}/><p className="reel-note">Choose up to 5 minutes of video and trim your Reel to 60 seconds or less.</p></div>;
 return <section className="reel-editor" aria-label="Reel preview">
  <video key={clip.src} ref={player} src={clip.src} playsInline controls preload="auto" muted={clip.muted}
   onLoadedMetadata={metadata} onError={()=>{setClip(null);setError('This video cannot play on your device. Try an MP4.');}}
   onPlay={e=>{const el=e.currentTarget;if(el.currentTime<clip.start||el.currentTime>=clip.end-.06)el.currentTime=clip.start;}}
   onTimeUpdate={e=>{const el=e.currentTarget;if(!el.paused&&clip.end&&el.currentTime>=clip.end){el.pause();el.currentTime=clip.start;}}}/>
  <div className="photo-tools">
   <MediaPicker video compact label="Replace video" receive={receive} disabled={busy}/>
   <button type="button" aria-label="Remove video" onClick={()=>{setClip(null);setError('');}}><Icon name="trash" size={18}/></button>
  </div>
  {clip.duration>0?<div className="reel-controls">
   <div><strong>Trim clip</strong><b>{(clip.end-clip.start).toFixed(1)}s / 60s</b></div>
   {[['start','Start',0,clip.duration-.3],['end','End',clip.start+.3,Math.min(clip.duration,clip.start+60)],['cover','Cover frame',clip.start,clip.end-.1]].map(([key,name,min,max])=>
    <label key={key}><span>{name}</span><input type="range" aria-label={name} min={min.toFixed(1)} max={max.toFixed(1)} step=".1" value={clip[key]} onChange={e=>adjust(key,+e.target.value)}/><span>{time(clip[key])}</span></label>)}
   <label className="sound-option"><input type="checkbox" checked={clip.muted} onChange={e=>setClip({...clip,muted:e.target.checked})}/>Mute original audio</label>
  </div>:<p role="status">Loading preview…</p>}
 </section>;
}
