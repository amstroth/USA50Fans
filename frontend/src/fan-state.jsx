import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {useApp} from './state';
import {api} from './api';

const Context=createContext(null);
export const useFans=()=>useContext(Context);
export const isFan=me=>Boolean(me&&(me.role||'fan')==='fan'&&!me.mustChangePassword);
export const fanAction=(path,body)=>api('/api/fans/'+path,{method:'POST',body});

export function FanProvider({children}){
 const {data,route,routeDetail}=useApp();
 const uid=isFan(data?.me)?data.me.id:null;
 // Remount on account changes. Never render the previous fan's inbox.
 return <FanSession key={uid||'guest'} uid={uid} route={route} detail={routeDetail}>{children}</FanSession>;
}
function FanSession({uid,route,detail,children}){
 const [inbox,setInbox]=useState(null),[counts,setCounts]=useState({requests:0,unread:0}),[error,setError]=useState('');
 const full=route==='messages'||route==='profile';
 const version=useRef(''),sequence=useRef(0);
 const refresh=useCallback(async()=>{
  if(!uid)return;
  const current=++sequence.current;
  function clear(){
   setInbox(null);version.current='';
   setCounts({requests:0,unread:0});
  }
  try{
   const next=await api('/api/fans/'+(full?'inbox?version='+version.current:'summary'));
   if(current!==sequence.current)return;
   if(next.uid!==uid){clear();setError('Your account changed. Reload to continue.');return;}
   setError('');
   if(next.unchanged)return;
   if(full){version.current=next.version;setInbox(next);}
   setCounts({unread:next.unread,requests:next.incoming?.length??next.requests});
  }catch(err){
   // Keep an unsent draft on a temporary connection failure, never after sign-out.
   if(current===sequence.current){
    setError(err.message);
    if(err.status===401||err.status===403)clear();
   }
  }
 },[uid,full]);
 useEffect(()=>{
  if(!uid)return;
  let active=true,timer;
  async function tick(){
   clearTimeout(timer);
   if(!document.hidden)await refresh();
   if(active)timer=setTimeout(tick,route==='messages'?3500:route==='profile'?7500:20000);
  }
  tick();document.addEventListener('visibilitychange',tick);
  return ()=>{active=false;sequence.current++;clearTimeout(timer);document.removeEventListener('visibilitychange',tick);};
 },[uid,refresh,route,detail]);
 return <Context.Provider value={{uid,inbox,counts,error,refresh}}>{children}</Context.Provider>;
}
