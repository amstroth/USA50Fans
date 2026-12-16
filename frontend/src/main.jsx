import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AppProvider,NAV,useApp} from './state';
import {Icon} from './ui';
import {HomePage,CollectionPage,ShopPage,LegacyPage} from './core-pages';
import {SocialPage} from './social';
import {AccountAccess,ProfilePage} from './profile';
import {EventsPage} from './events';
import {RankingsPage} from './rankings';
import {LivePage} from './live';
import {VIPPage} from './vip';
import {MessagesPage} from './messages';
import {MeetIdolsPage} from './idols';
import {DropsPage} from './drops';
import {DiaryPage} from './diary';
import {dateTime,number} from './api';
import {mailDestination} from './navigation.mjs';
import {FanProvider,useFans} from './fan-state';
import './app.css';
import './experience.css';
import './community.css';
import './post-studio.css';
import '../../www/mobile-viewport.css';
import '../../www/mobile-viewport.js';
function Mailbox(){
 const {data,markMail,setMailOpen,navigate,message,setSelectedStreamId,setSelectedProfile}=useApp();
 const items=data?.mailbox?.items||[];
 async function openItem(item){
  try{
   if(!item.read)await markMail(item.id);
   const destination=mailDestination(item.type);
   if(destination==='live')setSelectedStreamId(item.streamId||null);
   if(destination==='profile')setSelectedProfile(null);
   navigate(destination);
  }catch(err){message(err.message);}
 }
 async function readAll(){try{await markMail();}catch(err){message(err.message);}}
 return <div className="react-modal-cover mail-cover" onMouseDown={e=>e.target===e.currentTarget&&setMailOpen(false)} role="presentation"><div role="dialog" aria-modal="true" aria-label="USA50 Mail" className="react-modal mail-dialog">
  <header><div><span className="eyebrow">YOUR USA50 UNIVERSE</span><h2>Mail & notifications ✉</h2></div><button onClick={()=>setMailOpen(false)} aria-label="Close"><Icon name="x"/></button></header>
  <div className="mail-controls"><small>{data?.mailbox?.unread||0} unread</small>{data?.mailbox?.unread>0&&<button className="text-link" onClick={readAll}>Mark all read</button>}</div>
  <div className="mail-list">{items.length?items.map(item=><button className={'mail-item '+(item.read?'read':'unread')} key={item.id} onClick={()=>openItem(item)}><span className="mail-symbol">{({'idol-heart':'♥','idol-reply':'💌','livestream-live':'●','fancall-won':'🎫','fancall-lost':'✉','fan-rank':'🏆','vip-tier':'✦'})[item.type]||'✧'}</span><span><strong>{item.text}</strong><small>{dateTime(item.createdAt)}</small></span>{!item.read&&<i className="unread-circle"/>}</button>):<div className="empty-mail">Your inbox is empty. Idol hearts, fancall results, replies and VIP milestones will appear here.</div>}</div>
 </div></div>;
}
const BOTTOM=['home','collection','messages','compose','community','shop','profile'];
function AppShell(){
 const {counts}=useFans();
 const fanUpdates=counts.unread+counts.requests;
 const chatBadge=fanUpdates>0&&<b className="fan-notice" aria-label={fanUpdates+' new fan updates'}>{fanUpdates>99?'99+':fanUpdates}</b>;
 const {data,route,routeDetail,navigate,message,mailOpen,setMailOpen,loading,error,refresh,setError,setSelectedProfile}=useApp(),[menuOpen,setMenuOpen]=useState(false);
 const me=data?.me,mailCount=data?.mailbox?.unread||0,eventCount=data?.liveEvents?.newCount||0;
 const drawer=useRef(null),menuButton=useRef(null),mailButton=useRef(null);
 useEffect(()=>{
  if(!menuOpen&&!mailOpen)return;
  const trigger=menuOpen?menuButton.current:mailButton.current;
  const panel=menuOpen?drawer.current:document.querySelector('.mail-dialog');
  const wide=window.matchMedia('(min-width: 751px)');
  const closeMenu=()=>{if(wide.matches)setMenuOpen(false);};
  function handleKey(event){
   if(event.key==='Escape'){setMenuOpen(false);setMailOpen(false);}
  }
  const previous=document.body.style.overflow;
  document.body.style.overflow='hidden';
  panel?.querySelector('button')?.focus({preventScroll:true});
  window.addEventListener('keydown',handleKey);
  wide.addEventListener('change',closeMenu);
  return ()=>{
   window.removeEventListener('keydown',handleKey);
   wide.removeEventListener('change',closeMenu);
   document.body.style.overflow=previous;
   trigger?.focus({preventScroll:true});
  };
 },[menuOpen,mailOpen]);
 useEffect(()=>{setMenuOpen(false);},[route]);
 const titles=Object.fromEntries(NAV.map(x=>[x.id,x.name]));
 const writing=route==='community'&&routeDetail==='new';
 useEffect(()=>{document.title='USA50 · '+(writing?'New post':titles[route]||'Fan Club');},[route,writing]);
 useEffect(()=>{
  function handle(event){if(event.origin!==window.location.origin||event.data?.type!=='usa50:legacy-navigate')return;
   const target=event.data.route;
   if(NAV.some(x=>x.id===target)&&target!==route)navigate(target);
  }
  window.addEventListener('message',handle);return()=>window.removeEventListener('message',handle);
 },[route,navigate]);
 if(loading)return <div className="react-loading"><div>✦</div><strong>USA50</strong><p>Opening your fan universe…</p></div>;
 if(writing&&data&&!me)return <div className="post-access"><AccountAccess posting/></div>;
 if(error&&!data)return <div className="react-loading"><div>✧</div><h2>Could not load USA50</h2><p>{error}</p><button className="action primary" onClick={()=>refresh().catch(err=>setError(err.message))}>Try again</button><a href="/index.html">Open classic app</a></div>;
 function switchTo(page){
  setMenuOpen(false);
  if(page==='profile')setSelectedProfile(null);
  navigate(page);
 }
 const navLink=(entry,className='')=><button key={entry.id} className={'nav-link '+className+(route===entry.id?' active':'')} onClick={()=>switchTo(entry.id)} aria-current={route===entry.id?'page':undefined}><Icon name={entry.icon} size={20}/><span>{entry.name}</span>{entry.id==='messages'&&chatBadge}{entry.id==='events'&&eventCount>0&&<i className="nav-dot" aria-label={eventCount+' new Events'}/>}</button>;
 return <div className={writing?'react-app is-composing':'react-app'}>
  <aside ref={drawer} id="fan-navigation" inert={mailOpen} aria-label="Fan club navigation" className={'react-sidebar '+(menuOpen?'menu-open':'')}>
   <button className="drawer-close" onClick={()=>setMenuOpen(false)} aria-label="Close menu"><Icon name="x"/></button>
   <button className="sidebar-logo" onClick={()=>switchTo('home')}><span>USA50</span><small>FAN CLUB</small></button>
   <div className="sidebar-links">{NAV.slice(0,9).map(x=>navLink(x))}<div className="sidebar-divider"/>{NAV.slice(9).filter(x=>x.id!=='admin'||me?.role==='admin').map(x=>navLink(x))}</div>
   <div className="sidebar-foot"><span className="eyebrow">DEVELOPMENT PREVIEW</span><p>Closer to your stars ♡</p>{route!=='messages'&&<a href="/index.html" className="classic-link">Use original interface <Icon name="external" size={13}/></a>}</div>
  </aside>
  <div className="react-main" inert={menuOpen||mailOpen}>
   {!writing&&route!=='messages'&&<header className="react-topbar">
    <button ref={menuButton} className="react-menu-toggle" aria-controls="fan-navigation" aria-expanded={menuOpen} onClick={()=>setMenuOpen(x=>!x)} aria-label="Toggle menu"><Icon name={menuOpen?'x':'menu'}/></button>
    <button className="react-brand" onClick={()=>switchTo('home')} aria-label="USA50 Fan Club home"><strong>USA50</strong><small>FAN CLUB</small></button>
    <span className="breadcrumb">✧ Fan Universe / {titles[route]}</span>
    <div className="react-top-actions">
     <button className={'react-top-quick vip'+(route==='vip'?' active':'')} type="button" onClick={()=>switchTo('vip')} aria-label={'VIP level '+Number(data?.vipProgram?.level||0)+'. View VIP rewards'} title="VIP Rewards">✦ <strong>VIP {Number(data?.vipProgram?.level||0)}</strong></button>
     <button className={'react-top-quick rank'+(route==='rankings'?' active':'')} type="button" onClick={()=>switchTo('rankings')} aria-label={'Fan rank '+(data?.social?.myProfile?.rank?'number '+data.social.myProfile.rank:'unranked')+'. View Fan Rankings'} title="Fan Rankings"><Icon name="trophy" size={16}/><strong>Rank {data?.social?.myProfile?.rank?'#'+data.social.myProfile.rank:'—'}</strong></button>
     <button className="star-balance" aria-label={number(me?.state?.stars||0)+' STARS. Open STAR Shop'} onClick={()=>switchTo('shop')} title="Open STAR Shop"><span>✦</span><strong>{number(me?.state?.stars||0)}</strong><small>STARS</small><Icon name="plus" size={14}/></button>
     <button className="round-icon events-button" onClick={()=>switchTo('events')} aria-label={'Events and fancall lotteries'+(eventCount?', '+eventCount+' new':'')}><Icon name="events" size={20}/>{eventCount>0&&<span className="top-dot" title={eventCount+' new events'}/>}</button>
     <button ref={mailButton} className="round-icon mail-button" onClick={()=>me?setMailOpen(true):switchTo('profile')} aria-label={me?'Open mail, '+mailCount+' unread':'Sign in to view mail'}><Icon name="mail" size={20}/>{mailCount>0&&<span className="mail-number">{mailCount>99?'99+':mailCount}</span>}</button>
    </div>
   </header>}
   <div className={'react-content '+(route==='community'?'social-content ':'')+(route==='messages'?'message-content ':'')+(['fansites','admin'].includes(route)?'compat-content':'')}>
    {route==='home'?<HomePage/>:route==='collection'?<CollectionPage/>:route==='drops'?<DropsPage/>:route==='diary'?<DiaryPage/>:route==='shop'?<ShopPage/>:route==='community'?<SocialPage/>:route==='rankings'?<RankingsPage/>:route==='events'?<EventsPage/>:route==='live'?<LivePage/>:route==='profile'?<ProfilePage/>:route==='idols'?<MeetIdolsPage/>:route==='vip'?<VIPPage/>:route==='messages'?<MessagesPage/>:<LegacyPage route={route}/>}
   </div>
  </div>
  <nav inert={menuOpen||mailOpen} className="react-bottom-nav" aria-label="Bottom navigation">{BOTTOM.map(id=>{
   if(id==='compose')return <button key={id} className="nav-create" aria-label="Create post" title="New post" onClick={()=>{
    message('');navigate('community','new');
    window.history.replaceState({...window.history.state,fromPlus:true},'');
   }}><span><Icon name="plus" size={27}/></span></button>;
   const entry=NAV.find(x=>x.id===id);return <button key={id} className={route===id?'active':''} onClick={()=>switchTo(id)} aria-current={route===id?'page':undefined}><Icon name={entry.icon} size={21}/><small>{entry.name}</small>{id==='messages'&&chatBadge}</button>;})}</nav>
  {menuOpen&&<div className="menu-scrim" onClick={()=>setMenuOpen(false)} role="presentation"/>}
  {mailOpen&&<Mailbox/>}
 </div>;
}
class ErrorBoundary extends React.Component{
 constructor(props){super(props);this.state={error:null};}
 static getDerivedStateFromError(err){return {error:err};}
 componentDidCatch(error,info){console.error('USA50 React render error',error,info);}
 render(){return this.state.error?<div className="react-loading"><div>✧</div><h2>Something went wrong</h2><p>{this.state.error.message}</p><button className="action primary" onClick={()=>{this.setState({error:null});window.location.reload();}}>Reload USA50</button><a href="/index.html">Open original app</a></div>:this.props.children;}
}
createRoot(document.getElementById('root')).render(<ErrorBoundary><AppProvider><FanProvider><AppShell/></FanProvider></AppProvider></ErrorBoundary>);
