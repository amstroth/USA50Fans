import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {api,dateTime} from './api';
import {useApp} from './state';
import {Avatar,Icon} from './ui';
import {fanAction,useFans} from './fan-state';

const stamp=at=>new Date(at).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const shortTime=at=>new Date(at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
const chatName=(room,inbox)=>room.group?room.title:inbox.people[other(room,inbox)]?.displayName||'Fan';
const other=(room,inbox)=>room.memberIds.find(id=>id!==inbox.uid);
const count=n=>n>99?'99+':n;
export function InboxHeader({tab='idols'}){
 const {navigate,data}=useApp(),{uid,counts}=useFans();
 const idolUnread=Object.values(data.messaging?.unreadCounts||{}).reduce((sum,n)=>sum+n,0);
 return <header className="react-msg-inbox-head">
  <h1>Messages</h1>
  {uid?<nav aria-label="Message folders" className="inbox-switch">
   {[['idols','Idols',idolUnread],['chats','Chats',counts.unread],['friends','Friends',counts.requests]].map(([key,title,amount])=>
    <button type="button" key={key} aria-label={title} aria-current={tab===key?'page':undefined} onClick={()=>navigate('messages',key==='idols'?null:key)}>
     {title}{amount>0&&<b>{count(amount)}</b>}
    </button>)}
  </nav>:<p>Official updates from your favorite idols</p>}
 </header>;
}
function useAction(){
 const [busy,setBusy]=useState(false);
 const {refresh}=useFans(),{message}=useApp();
 return [busy,async(path,data,done)=>{
  if(busy)return;setBusy(true);
  try{const result=await fanAction(path,data);await refresh();done?.(result);}
  catch(err){message(err.message);await refresh();}
  finally{setBusy(false);}
 }];
}
export function FriendActions({person,details=false}){
 const {uid,inbox,error,refresh}=useFans(),{navigate,message}=useApp();
 const [busy,act]=useAction();
 if(!uid||!person||person.id===uid||person.verifiedIdol||person.verifiedStaff)return null;
 if(!inbox)return error?<button className="text-link" onClick={refresh}>Retry connections</button>:null;
 const key=person.id,isBlocked=inbox.blocked.includes(key),friends=inbox.friends.includes(key);
 const outgoing=inbox.outgoing.includes(key),incoming=inbox.incoming.includes(key);
 function change(action){
  if(action==='remove'&&!window.confirm('Remove @'+person.handle+' from friends? Your direct chat will close. Shared groups will stay open.'))return;
  if(action==='block'&&!window.confirm('Block @'+person.handle+' in fan chats? This closes your direct chat, cancels the friendship and removes you from groups you share with this fan.'))return;
  act('friend',{userId:key,action},()=>message(({accept:'You’re now friends!',request:'Friend request sent',decline:'Request declined',cancel:'Request canceled',remove:'Friend removed',block:'Fan blocked',unblock:'Fan unblocked'})[action]));
 }
 function control(action,title,primary=false){
  return <button disabled={busy||(inbox.suspended&&['request','accept'].includes(action))} type="button" className={'friend-control'+(primary?' fill':'')} onClick={()=>change(action)}>{title}</button>;
 }
 return <div className="friend-actions">
  {isBlocked?control('unblock','Unblock'):friends?<button className="friend-control fill" disabled={busy||inbox.suspended} onClick={()=>act('direct',{userId:key},result=>navigate('messages',result.chatId))}><Icon name="messages" size={15}/>Message</button>:
   incoming?<>{control('accept','Accept',true)}{control('decline','Decline')}</>:outgoing?control('cancel','Cancel request'):control('request','Add friend',true)}
  {details&&friends&&control('remove','Remove friend')}
  {details&&!isBlocked&&control('block','Block')}
 </div>;
}
function FanRow({person,details=false}){
 const {navigate,setSelectedProfile}=useApp(),{uid}=useFans();
 if(!person)return null;
 return <div className="fan-row">
  <button className="fan-identity" onClick={()=>{navigate('profile');setSelectedProfile(person.id===uid?null:person.id);}} aria-label={'View profile of @'+person.handle}>
   <Avatar profile={person} size="sm"/>
   <span><strong>{person.displayName}{uid===person.id?' (you)':''}</strong><small>@{person.handle}</small></span>
  </button>
  <FriendActions person={person} details={details}/>
 </div>;
}
function Friends(){
 const {inbox}=useFans(),{navigate}=useApp();
 const [query,setQuery]=useState(''),[matches,setMatches]=useState([]),[status,setStatus]=useState('');
 const search=query.trim(),people=inbox.people;
 useEffect(()=>{
  if(!search)return;
  const ctl=new AbortController();
  setMatches([]);setStatus('Searching…');
  const timer=setTimeout(async()=>{
   try{
    const result=await api('/api/fans/search?q='+encodeURIComponent(search),{signal:ctl.signal});
    if(!ctl.signal.aborted&&result.uid===inbox.uid){setMatches(result.people);setStatus(result.people.length?'':'No fans found');}
   }catch(err){if(!ctl.signal.aborted)setStatus(err.message);}
  },225);
  return ()=>{clearTimeout(timer);ctl.abort();};
 },[search,inbox.uid]);
 const list=(title,ids)=>ids.length>0&&<section><h2>{title} <span>{ids.length}</span></h2>{ids.map(key=><FanRow key={key} person={people[key]}/>)}</section>;
 return <div className="friends-panel">
  <div className="fan-heading"><h2>Find fans</h2><button className="text-link" onClick={()=>navigate('messages','new-group')}><Icon name="plus" size={15}/>New group</button></div>
  <label className="fan-search"><Icon name="search" size={18}/><input type="search" aria-label="Find fans" placeholder="Name or @username" value={query} onChange={e=>setQuery(e.target.value)}/></label>
  {search?<section><h2>Search results</h2>{status&&<p role="status">{status}</p>}{matches.map(p=><FanRow key={p.id} person={p}/>)}</section>:<>
   {list('Friend requests',inbox.incoming)}
   {list('My friends',inbox.friends)}
   {list('Sent requests',inbox.outgoing)}
   {!inbox.incoming.length&&!inbox.friends.length&&!inbox.outgoing.length&&<div className="fan-welcome"><Icon name="community" size={31}/><h3>Meet other fans</h3><p>Search for someone above or tap Add friend on their profile. Once they accept, you can chat for free.</p></div>}
   {inbox.blocked.length>0&&<details><summary>Blocked fans ({inbox.blocked.length})</summary>{inbox.blocked.map(key=><FanRow key={key} person={people[key]}/>)}</details>}
  </>}
 </div>;
}
function NewGroup(){
 const {inbox}=useFans(),{navigate}=useApp();
 const [title,setTitle]=useState(''),[chosen,setChosen]=useState([]),[busy,act]=useAction();
 const selected=chosen.filter(key=>inbox.friends.includes(key));
 function toggle(key){setChosen(keys=>keys.includes(key)?keys.filter(k=>k!==key):[...keys,key]);}
 function create(e){e.preventDefault();act('group',{title,memberIds:selected},res=>navigate('messages',res.chatId));}
 return <form className="new-fan-group" onSubmit={create}>
  <header><button className="circle-fan" aria-label="Cancel new group" type="button" onClick={()=>navigate('messages','chats')}><Icon name="back"/></button><h2>New group</h2></header>
  {inbox.friends.length<2?<div className="fan-welcome"><Icon name="community" size={30}/><h3>Add at least two friends</h3><p>Only accepted friends can join a new group with you.</p><button type="button" className="action secondary" onClick={()=>navigate('messages','friends')}>Find fans</button></div>:<>
   <label className="group-name">Group name<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={50} placeholder="NYC50 concert crew" required/></label>
   <fieldset><legend>Choose friends · {selected.length} selected</legend><p>Pick 2–24 friends. Everyone in the group can see its members and messages.</p>
    {inbox.friends.map(key=>{const person=inbox.people[key];return <label key={key} className="group-choice">
     <Avatar profile={person} size="sm"/><span><strong>{person.displayName}</strong><small>@{person.handle}</small></span>
     <input type="checkbox" aria-label={'Include @'+person.handle} checked={selected.includes(key)} disabled={selected.length>=24&&!selected.includes(key)} onChange={()=>toggle(key)}/>
    </label>;})}
   </fieldset>
   <button disabled={busy||inbox.suspended||!title.trim()||selected.length<2} className="action primary" type="submit">Create group</button>
  </>}
 </form>;
}
function RoomAvatar({room,inbox}){
 return room.group?<span className="fan-group-icon"><Icon name="community" size={22}/></span>:<Avatar size="sm" profile={inbox.people[other(room,inbox)]}/>;
}
function ChatList({selected}){
 const {inbox}=useFans(),{navigate}=useApp();
 const [query,setQuery]=useState('');
 const rows=inbox.chats.filter(chat=>chatName(chat,inbox).toLowerCase().includes(query.trim().toLowerCase()));
 return <div className="friends-panel">
  <div className="fan-heading"><h2>Fan chats</h2><button className="text-link" onClick={()=>navigate('messages','new-group')}><Icon name="plus" size={15}/>New group</button></div>
  {inbox.chats.length>0&&<label className="fan-search"><Icon name="search" size={17}/><input type="search" aria-label="Search chats" placeholder="Search chats" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
  {rows.map(room=>{
   const last=room.last;
   const prefix=last?.authorId===inbox.uid?'You: ':room.group&&last?(inbox.people[last.authorId]?.displayName||'Fan')+': ':'';
   return <button key={room.id} className="chat-pick" aria-current={selected===room.id?'true':undefined} onClick={()=>navigate('messages',room.id)}>
    <RoomAvatar room={room} inbox={inbox}/><span className="chat-preview"><strong>{chatName(room,inbox)}</strong><small>{prefix}{last?.text||(room.group?room.memberIds.length+' members':'Start a conversation')}</small></span>
    <span className="chat-stamp">{stamp(room.updated)}{room.unread>0&&<b aria-label={room.unread+' unread'}>{count(room.unread)}</b>}</span>
   </button>;
  })}
  {!rows.length&&(query?<p>No matching chats</p>:<div className="fan-welcome"><Icon name="messages" size={30}/><h3>Your fan chats</h3><p>Start a private conversation from your friends list, or bring a few friends together in a group.</p></div>)}
  <button className="action secondary full" onClick={()=>navigate('messages','friends')}>Message a friend</button>
 </div>;
}
function FanThread({room}){
 const {inbox,refresh,uid,error:offline}=useFans(),{navigate,message}=useApp();
 const [details,setDetails]=useState(false),[items,setItems]=useState([]),[authors,setAuthors]=useState({}),[earlier,setEarlier]=useState(false);
 const [draft,setDraft]=useState(''),[sending,setSending]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [busy,act]=useAction(),log=useRef(null),stick=useRef(true),pending=useRef(null),newest=useRef(null);
 const chatId=room.id,lastId=room.last?.id,roomName=chatName(room,inbox);
 const peer=inbox.people[other(room,inbox)];
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  const ctl=new AbortController();
  async function latest(){
   try{
    const result=await api('/api/fans/history?chatId='+encodeURIComponent(chatId),{signal:ctl.signal});
    if(ctl.signal.aborted||result.uid!==uid)return;
    setError('');setLoading(false);setAuthors(old=>({...old,...result.people}));
    const previous=newest.current;
    // After a long absence the latest page may no longer overlap the log.
    if(!previous||!result.messages.some(m=>m.id===previous)){
     setEarlier(result.earlier);setItems(result.messages);
    }else{
     setItems(old=>old.concat(result.messages.filter(m=>m.id>previous)));
    }
    newest.current=result.messages.at(-1)?.id;
   }catch(err){if(!ctl.signal.aborted){setLoading(false);setError(err.message);}}
  }
  latest();return ()=>ctl.abort();
 },[chatId,lastId,uid,retry]);
 useLayoutEffect(()=>{
  const el=log.current;
  if(el&&stick.current)el.scrollTop=el.scrollHeight;
 },[items,details]);
 const seen=items.at(-1)?.id;
 useEffect(()=>{
  if(!seen||!room.unread||details)return;
  const mark=()=>{if(!document.hidden)fanAction('read',{chatId,messageId:seen}).then(refresh).catch(()=>{});};
  mark();document.addEventListener('visibilitychange',mark);
  return ()=>document.removeEventListener('visibilitychange',mark);
 },[seen,room.unread,details,chatId,refresh]);
 async function older(){
  if(loading||!items.length)return;
  setLoading(true);
  try{
   const result=await api('/api/fans/history?chatId='+encodeURIComponent(chatId)+'&before='+items[0].id);
   if(result.uid!==uid)return;
   const el=log.current,prevHeight=el?.scrollHeight||0,top=el?.scrollTop||0;
   stick.current=false;setEarlier(result.earlier);setAuthors(old=>({...old,...result.people}));setItems(old=>result.messages.concat(old));
   requestAnimationFrame(()=>{if(el)el.scrollTop=top+el.scrollHeight-prevHeight;});
  }catch(err){message(err.message);}finally{setLoading(false);}
 }
 async function send(e){
  e.preventDefault();
  const text=draft.trim();if(!text||sending)return;
  if(pending.current?.text!==text)pending.current={text,clientId:crypto.randomUUID()};
  setSending(true);
  try{
   await fanAction('send',{chatId,...pending.current});
   pending.current=null;stick.current=true;setDraft('');await refresh();
  }catch(err){message(err.message);}finally{setSending(false);}
 }
 function report(item){
  const reason=window.prompt('Send this message to USA50 moderators for review? You can include a reason.');
  if(reason!==null)act('report',{chatId,messageId:item.id,reason},()=>message('Message sent for review.'));
 }
 function leave(){
  if(window.confirm('Leave '+roomName+'? You will lose access to this conversation.'))act('leave',{chatId},()=>navigate('messages','chats'));
 }
 return <>
  <header className="react-msg-thread-head fan-chat-head">
   <button className="react-msg-back" aria-label="Back to chats" onClick={()=>navigate('messages','chats')}><Icon name="back"/></button>
   <RoomAvatar room={room} inbox={inbox}/>
   <div><strong>{roomName}</strong><small>{room.group?'Group chat · '+room.memberIds.length+' members':'Private chat · @'+peer?.handle}</small></div>
   <button className="circle-fan" aria-label={details?'Close chat details':'Chat details'} aria-expanded={details} onClick={()=>{stick.current=true;setDetails(!details);}}><Icon name={details?'x':'info'}/></button>
  </header>
  {details?<div className="friends-panel chat-details"><h2>{room.group?'Group members':'Your friend'}</h2>
   {room.memberIds.map(key=><FanRow key={key} person={inbox.people[key]} details={true}/>)}
   {room.group&&<button className="friend-control danger" disabled={busy} onClick={leave}>Leave group</button>}
  </div>:<>
   <div className="react-msg-log" ref={log} role="log" aria-label="Fan conversation" onScroll={e=>{const el=e.currentTarget;stick.current=el.scrollHeight-el.scrollTop-el.clientHeight<85;}}>
    {earlier&&<button className="text-link fan-older" disabled={loading} onClick={older}>Earlier messages</button>}
    {error?<button className="text-link" onClick={()=>setRetry(retry+1)}>Reconnect to chat</button>:!items.length&&<div className="fan-welcome"><Icon name="messages" size={27}/><p>{loading?'Loading messages…':'Say hello to '+roomName+'!'}</p></div>}
    {items.map((item,i)=>{
     const mine=item.authorId===uid,author=inbox.people[item.authorId]||authors[item.authorId];
     return <React.Fragment key={item.id}>
      {(!i||stamp(item.createdAt)!==stamp(items[i-1].createdAt))&&<div className="fan-day">{new Date(item.createdAt).toLocaleDateString('en-US',{weekday:'short',year:'numeric',month:'short',day:'numeric'})}</div>}
      <div className={'react-msg-row '+(mine?'out':'in')}>
       {room.group&&!mine&&<Avatar profile={author} size="sm"/>}
       <div className={'react-msg-bubble'+(mine?' mine':'')}>
        {room.group&&!mine&&<strong className="react-msg-sender">{author?.displayName||'Fan'} · @{author?.handle}</strong>}
        <p dir="auto">{item.text}</p><small title={dateTime(item.createdAt)}>{shortTime(item.createdAt)}</small>
       </div>
       {!mine&&<button className="flag-message" aria-label="Report message" title="Report message" disabled={busy} onClick={()=>report(item)}><Icon name="flag" size={14}/></button>}
      </div>
     </React.Fragment>;
    })}
   </div>
   <footer className="react-msg-compose fan-compose">
    {offline&&<p role="status">Reconnecting… Your draft is still here.</p>}
    {inbox.suspended||room.memberIds.length<2?<p>{inbox.suspended?'Messaging is suspended.':'You’re the only person left in this group.'}</p>:
     <form onSubmit={send}><textarea aria-label="Message fans" rows={1} maxLength={2000} value={draft} readOnly={sending}
      placeholder={'Message '+roomName+'…'} onChange={e=>setDraft(e.target.value)}
      onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia('(pointer:fine)').matches)send(e);}}/>
      <button type="submit" aria-label="Send fan message" disabled={sending||!draft.trim()}><Icon name="send" size={19}/></button>
     </form>}
   </footer>
  </>}
 </>;
}
export function FanChats({section}){
 const {inbox,refresh,error}=useFans(),{navigate}=useApp();
 const friends=section==='friends',create=section==='new-group';
 const room=inbox?.chats.find(chat=>chat.id===section);
 const selected=!friends&&section!=='chats';
 return <div className={'react-msg-shell fan-chat-shell'+(selected?' thread-open':'')}>
  <aside className="react-msg-inbox">
   <InboxHeader tab={friends?'friends':'chats'}/>
   {inbox&&error&&<p role="status" className="chat-warning">Reconnecting…</p>}
   {inbox?.suspended&&<p className="chat-warning">Messaging is suspended. You can still read your chats.</p>}
   {!inbox?<Loading error={error} refresh={refresh}/>:friends?<Friends/>:<ChatList selected={section}/>}
  </aside>
  <section className="react-msg-thread">
   {!inbox?<Loading error={error} refresh={refresh}/>:create?<NewGroup/>:room?<FanThread room={room} key={room.id}/>:
    <div className="react-msg-placeholder"><Icon name={friends?'community':'messages'} size={42}/>
     <h2>{selected?'Chat unavailable':friends?'Your friends':'Fan chats'}</h2>
     <p>{selected?'You may no longer be a member.':friends?'Choose a friend to start a conversation.':'Select a conversation or start a new group.'}</p>
     <button className="action secondary" onClick={()=>navigate('messages',selected?'chats':'new-group')}>{selected?'Back to chats':'New group'}</button>
    </div>}
  </section>
 </div>;
}
function Loading({error,refresh}){
 return <div className="fan-welcome" role="status">{error?<><p>{error}</p><button className="text-link" onClick={refresh}>Retry</button></>:'Loading…'}</div>;
}
