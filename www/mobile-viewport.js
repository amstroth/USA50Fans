// WebKit can ignore viewport scale limits. Leave single-touch scrolling, media
// controls, desktop browser shortcuts and the app's own crop/3D tools alone.
if(navigator.maxTouchPoints>0){
 const blockZoom=event=>{
  if(event.cancelable&&(event.type!=='touchstart'||event.touches.length>1))event.preventDefault();
 };
 for(const type of ['touchstart','gesturestart','gesturechange']){
  document.addEventListener(type,blockZoom,{passive:false,capture:true});
 }
}
