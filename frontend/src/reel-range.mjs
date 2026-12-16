// Use integer tenths while trimming, including close to the end of long clips.
export const ticks=t=>Math.round(t*10);
const clamp=(n,low,high)=>Math.min(high,Math.max(low,n));
export function trimRange(clip,field,seconds){
 let start=ticks(clip.start),end=ticks(clip.end),cover=ticks(clip.cover);
 const duration=ticks(clip.duration),value=ticks(seconds);
 if(field==='start')start=clamp(value,Math.max(0,end-600),end-3);
 if(field==='end')end=clamp(value,start+3,Math.min(duration,start+600));
 if(field==='shift'){
  const delta=clamp(value,-start,duration-end);
  start+=delta;end+=delta;cover+=delta;
 }
 if(field==='reset'){start=0;end=Math.min(600,duration);cover=0;}
 cover=clamp(field==='cover'?value:cover,start,end-1);
 return {...clip,start:start/10,end:end/10,cover:cover/10};
}
export function trimBounds(clip){
 const {start,end,duration}=clip;
 return {start:[Math.max(0,end-60),end-.3],end:[start+.3,Math.min(duration,start+60)],cover:[start,end-.1],playhead:[start,end-.1]};
}
export function stamp(seconds){
 const value=ticks(seconds);
 return Math.floor(value/600)+':'+String(Math.floor(value/10)%60).padStart(2,'0')+'.'+value%10;
}
