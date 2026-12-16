import React,{useEffect,useRef,useState} from 'react';
import {Icon} from './ui';
import {ticks,stamp,trimRange,trimBounds} from './reel-range.mjs';

// Sample the local source independently so generating the filmstrip never seeks the preview.
function Filmstrip({src,duration}){
 const strip=useRef(null);
 useEffect(()=>{
  if(!duration)return;
  const canvas=strip.current,ctx=canvas.getContext('2d');
  const source=document.createElement('video');
  let i=0;
  const seek=()=>{source.currentTime=(i+.5)*duration/10;};
  function release(){
   source.onloadedmetadata=source.onseeked=source.onerror=null;
   source.removeAttribute('src');source.load();
  }
  source.muted=true;source.playsInline=true;source.preload='auto';
  source.onloadedmetadata=seek;
  source.onerror=release;
  source.onseeked=()=>{
   const w=source.videoWidth,h=source.videoHeight;
   if(!w||!h)return release();
   const scale=Math.max(80/w,120/h);
   ctx.drawImage(source,(w-80/scale)/2,(h-120/scale)/2,80/scale,120/scale,80*i,0,80,120);
   if(++i<10)seek();else release();
  };
  source.src=src;
  return release;
 },[src,duration]);
 return <canvas width="800" height="120" ref={strip} aria-hidden="true"/>;
}

export function ReelTrimmer({clip,setClip,setError}){
 const video=useRef(null),drag=useRef(null);
 const [playing,setPlaying]=useState(false),[head,setHead]=useState(clip.start);
 const {src,start,end,cover,duration,muted}=clip;
 const bounds=trimBounds(clip);
 const percent=n=>100*n/duration+'%';
 function metadata(){
  const el=video.current,t=el.duration;
  if(!Number.isFinite(t)||t<.3||t>300.1||!el.videoWidth||!el.videoHeight||el.videoWidth*el.videoHeight>4096*2304){
   setError('Choose a playable video between 0.3 seconds and 5 minutes, up to 4K.');setClip(null);return;
  }
  if(duration){el.currentTime=start;return;}
  const length=Math.floor(t*10)/10;
  setClip({...clip,duration:length,end:Math.min(60,length),ratio:el.videoWidth/el.videoHeight});
 }
 function play(){
  const el=video.current;
  if(!el.paused){el.pause();return;}
  if(el.currentTime<start||el.currentTime>=end-.105)el.currentTime=start;
  el.play().catch(e=>{if(e.name!=='AbortError')setError('Could not play this video. Try another file.');});
 }
 useEffect(()=>{
  if(!playing)return;
  const el=video.current;
  let frame;
  function update(){
   if(!el.paused){
    if(el.currentTime<start-.01||el.currentTime>=end-.012)el.currentTime=start;
    setHead(Math.min(end-.1,ticks(el.currentTime)/10));
   }
   frame=requestAnimationFrame(update);
  }
  update();
  return ()=>cancelAnimationFrame(frame);
 },[playing,start,end]);
 function seek(to){
  const el=video.current;el.pause();
  el.currentTime=to;setHead(to);
 }
 function adjust(field,n,base=clip){
  if(field==='playhead'){
   const point=Math.max(0,Math.min(ticks(duration)-1,ticks(n)));
   // Keep the selection's length when scrubbing past either edge on a long video.
   const from=ticks(base.start),last=ticks(base.end)-1;
   const delta=point<from?point-from:point>last?point-last:0;
   const next=trimRange(base,'shift',delta/10);
   if(next.start!==start||next.end!==end)setClip(next);
   seek(point/10);return;
  }
  const next=trimRange(base,field,n);
  setClip(next);
  seek(field==='end'?ticks(next.end-.1)/10:field==='cover'?next.cover:next.start);
 }
 // Always compute a drag from the initial pointer and initial selection. This
 // prevents drift when a handle hits a limit or a phone sends coalesced events.
 function pointerDown(e){
  if(!e.isPrimary||e.button!==0)return;
  const track=e.currentTarget;
  const key=e.target.closest('[data-handle]')?.dataset.handle||'playhead';
  const {left,width}=track.getBoundingClientRect();
  video.current.pause();
  drag.current={id:e.pointerId,base:clip,key,origin:e.clientX,left,width};
  track.setPointerCapture(e.pointerId);pointerMove(e);
 }
 function pointerMove(e){
  const d=drag.current;
  if(!d||d.id!==e.pointerId)return;
  const {base,origin,left,width,key}=d;
  const delta=(e.clientX-origin)/width*duration;
  adjust(key,key==='playhead'?(e.clientX-left)/width*duration:key==='shift'?delta:base[key]+delta,base);
 }
 function keys(e,key,min,max,value){
  const step=e.shiftKey?1:.1;
  const n=({ArrowLeft:value-step,ArrowDown:value-step,ArrowRight:value+step,ArrowUp:value+step,Home:min,End:max})[e.key];
  if(typeof n!=='number')return;
  e.preventDefault();
  adjust(key,key==='shift'?n-start:Math.max(min,Math.min(max,n)));
 }
 function handle(key,label,value){
  const [min,max]=key==='shift'?[0,duration-(end-start)]:bounds[key];
  return <span className={'trim-'+key} data-handle={key} role="slider" tabIndex={0}
   aria-label={label} aria-valuemin={ticks(min)/10} aria-valuemax={ticks(max)/10} aria-valuenow={ticks(value)/10}
   aria-valuetext={stamp(value)} onKeyDown={e=>keys(e,key,min,max,value)}
   style={{left:percent(key==='shift'?(start+end)/2:value)}}/>;
 }
 return <>
  <div className="reel-stage">
   <video ref={video} src={src} playsInline preload="auto" muted={muted} aria-label="Selected Reel"
    style={clip.ratio?{width:'min(100%, '+(clip.ratio*42)+'dvh, '+(clip.ratio*390)+'px)',aspectRatio:clip.ratio}:undefined}
    onClick={play} onLoadedMetadata={metadata} onError={()=>{setClip(null);setError('This video cannot play on your device. Try an MP4.');}}
    onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}
    onEnded={e=>{const el=e.currentTarget;el.currentTime=start;el.play().catch(()=>setPlaying(false));}}/>
   {duration>0&&!playing&&<button type="button" onClick={play} aria-label="Play selected clip"><Icon name="play" size={24}/></button>}
  </div>
  {duration>0?<div className="trim-panel">
   <div className="trim-heading">
    <button type="button" onClick={play} aria-label={playing?'Pause preview':'Play preview'}><Icon name={playing?'pause':'play'} size={16}/></button>
    <time>{stamp(head)}</time><span> · </span>
    <strong>{(end-start).toFixed(1)}s / 60s</strong>
    <button type="button" onClick={()=>adjust('reset',0)}>Reset</button>
   </div>
   <div className="trim-track" role="group" aria-label="Trim clip" onPointerDown={pointerDown} onPointerMove={pointerMove}
    onPointerUp={e=>{pointerMove(e);drag.current=null;}} onLostPointerCapture={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
    <Filmstrip src={src} duration={duration}/>
    <span className="trim-mask" style={{'--from':percent(start),'--to':percent(end)}}/>
    {handle('playhead','Playhead',head)}
    {handle('start','Start',start)}
    {handle('end','End',end)}
    {end-start<duration&&handle('shift','Move selected clip',start)}
   </div>
   <p className="trim-hint">Drag the ends to trim{end-start<duration?' or the bottom grip to move the clip':''}. Tap a frame to preview.</p>
   <div className="trim-steps">
    {['start','end'].map(key=>{
     const [min,max]=bounds[key],value=clip[key];
     return <div key={key}>
      <button type="button" aria-label={'Move '+key+' earlier'} disabled={ticks(value)<=ticks(min)} onClick={()=>adjust(key,value-.1)}>−</button>
      <span>{key==='start'?'Start':'End'}<b>{stamp(value)}</b></span>
      <button type="button" aria-label={'Move '+key+' later'} disabled={ticks(value)>=ticks(max)} onClick={()=>adjust(key,value+.1)}>+</button>
     </div>;
    })}
   </div>
   <div className="cover-pick">
    <label htmlFor="reel-cover">Cover frame <time>{stamp(cover)}</time></label>
    <button type="button" onClick={()=>adjust('cover',head)}>Use current frame</button>
    <input id="reel-cover" type="range" min={start} max={bounds.cover[1].toFixed(1)} value={cover} step=".1" aria-label="Cover frame"
     aria-valuetext={stamp(cover)} onChange={e=>adjust('cover',+e.target.value)}/>
   </div>
   <label className="sound-option"><input type="checkbox" checked={muted} onChange={e=>setClip({...clip,muted:e.target.checked})}/>Mute original audio</label>
  </div>:<p role="status">Loading preview…</p>}
 </>;
}
