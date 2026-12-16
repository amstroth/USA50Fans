'use strict';
// Friendship and conversation data live on the same persistent volume as the
// account store. Nothing here is included in public profiles or bootstrap.
const {DatabaseSync}=require('node:sqlite');
const {join}=require('node:path');
const {createHash}=require('node:crypto');

module.exports=function fanChats({db,dataDir,id,now,save,userFrom,json,fail,social}){
 const sql=new DatabaseSync(join(dataDir,'fan-chats.sqlite'));
 sql.exec(`
  PRAGMA foreign_keys=ON;
  PRAGMA busy_timeout=3000;
  CREATE TABLE IF NOT EXISTS friendships(
   a TEXT NOT NULL, b TEXT NOT NULL, requester TEXT NOT NULL, accepted INTEGER NOT NULL DEFAULT 0,
   created TEXT NOT NULL, PRIMARY KEY(a,b), CHECK(a<b), CHECK(requester=a OR requester=b)
  );
  CREATE INDEX IF NOT EXISTS friendship_peer ON friendships(b);
  CREATE TABLE IF NOT EXISTS blocks(
   owner TEXT NOT NULL, target TEXT NOT NULL, PRIMARY KEY(owner,target)
  );
  CREATE TABLE IF NOT EXISTS chats(
   id TEXT PRIMARY KEY, title TEXT, directKey TEXT UNIQUE, created TEXT NOT NULL, creator TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS participants(
   chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, userId TEXT NOT NULL,
   lastRead INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(chatId,userId)
  );
  CREATE INDEX IF NOT EXISTS user_chats ON participants(userId);
  CREATE TABLE IF NOT EXISTS messages(
   id INTEGER PRIMARY KEY AUTOINCREMENT, chatId TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
   authorId TEXT NOT NULL, text TEXT NOT NULL, createdAt TEXT NOT NULL, clientId TEXT,
   UNIQUE(chatId,authorId,clientId)
  );
  CREATE INDEX IF NOT EXISTS message_history ON messages(chatId,id);
  CREATE INDEX IF NOT EXISTS sender_activity ON messages(authorId,createdAt);
 `);
 const queries=new Map();
 function stmt(query){
  if(!queries.has(query))queries.set(query,sql.prepare(query));
  return queries.get(query);
 }
 const one=(query,...args)=>stmt(query).get(...args);
 const all=(query,...args)=>stmt(query).all(...args);
 const run=(query,...args)=>stmt(query).run(...args);
 function transaction(fn){
  sql.exec('BEGIN IMMEDIATE');
  try{const value=fn();sql.exec('COMMIT');return value;}
  catch(err){sql.exec('ROLLBACK');throw err;}
 }
 const isFan=u=>Boolean(u&&(u.role||'fan')==='fan');
 const fanId=key=>typeof key==='string'&&Object.hasOwn(db.users,key)&&isFan(db.users[key]);
 const suspended=key=>Boolean(db.messagingBans?.[key]||db.social?.bans?.[key]);
 const pair=(a,b)=>[a,b].sort();
 const blocked=(a,b)=>Boolean(one('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)',a,b,b,a));
 const relation=(a,b)=>one('SELECT * FROM friendships WHERE a=? AND b=?',...pair(a,b));
 const peerIds=chat=>all('SELECT userId FROM participants WHERE chatId=? ORDER BY rowid',chat).map(r=>r.userId);
 const members=(ids)=>Object.fromEntries([...new Set(ids)].filter(fanId).map(uid=>[uid,social.identity(uid)]));
 const recent=ms=>new Date(Date.now()-ms).toISOString();
 function roomFor(uid,key){
  if(typeof key!=='string'||!key)return null;
  const room=one('SELECT c.*,p.lastRead FROM chats c JOIN participants p ON p.chatId=c.id WHERE p.userId=? AND c.id=?',uid,key);
  if(!room)return null;
  const memberIds=peerIds(key);
  const peer=memberIds.find(p=>p!==uid);
  if(room.directKey&&(!fanId(peer)||!relation(uid,peer)?.accepted||blocked(uid,peer)))return null;
  return {id:key,title:room.title,group:!room.directKey,created:room.created,memberIds,lastRead:room.lastRead};
 }
 function snapshot(uid,summary){
  const result={uid,incoming:[],outgoing:[],friends:[],blocked:[],chats:[],unread:0,suspended:suspended(uid)};
  const people=[uid];
  for(const edge of all('SELECT * FROM friendships WHERE a=? OR b=? ORDER BY created DESC',uid,uid)){
   const peer=edge.a===uid?edge.b:edge.a;
   if(!fanId(peer))continue;
   result[edge.accepted?'friends':edge.requester===uid?'outgoing':'incoming'].push(peer);
   people.push(peer);
  }
  if(!summary){
   result.blocked=all('SELECT target FROM blocks WHERE owner=?',uid).map(r=>r.target).filter(fanId);
   people.push(...result.blocked);
  }
  for(const {chatId} of all('SELECT chatId FROM participants WHERE userId=?',uid)){
   const room=roomFor(uid,chatId);
   if(!room)continue;
   const count=one('SELECT count(*) AS n FROM messages WHERE chatId=? AND id>? AND authorId<>?',chatId,room.lastRead,uid).n;
   result.unread+=count;
   if(summary)continue;
   const last=one('SELECT id,authorId,substr(text,1,100) AS text,createdAt FROM messages WHERE chatId=? ORDER BY id DESC LIMIT 1',chatId);
   result.chats.push({...room,unread:count,last,updated:last?.createdAt||room.created});
   people.push(...room.memberIds);
  }
  if(summary)return {uid,unread:result.unread,requests:result.incoming.length};
  result.people=members(people);
  result.chats.sort((a,b)=>b.updated.localeCompare(a.updated));
  return result;
 }
 function history(uid,params,res){
  const room=roomFor(uid,params.get('chatId'));
  if(!room)return fail(res,404,'This chat is unavailable.');
  const cursor=Number(params.get('before')||Number.MAX_SAFE_INTEGER);
  if(!Number.isSafeInteger(cursor)||cursor<1)return fail(res,400,'Invalid message page.');
  const rows=all('SELECT id,authorId,text,createdAt FROM messages WHERE chatId=? AND id<? ORDER BY id DESC LIMIT 51',room.id,cursor);
  const messages=rows.slice(0,50).reverse();
  return json(res,200,{uid,chatId:room.id,messages,earlier:rows.length>50,people:members(messages.map(m=>m.authorId))});
 }
 function get(uid,route,params,res){
  if(route==='summary')return json(res,200,snapshot(uid,true));
  if(route==='inbox'){
   const inbox=snapshot(uid,false);
   const version=createHash('sha256').update(JSON.stringify(inbox)).digest('base64url');
   return json(res,200,params.get('version')===version?{uid,unchanged:true}:{...inbox,version});
  }
  if(route==='history')return history(uid,params,res);
  if(route==='search'){
   const q=(params.get('q')||'').trim().replace(/^@/,'').toLowerCase().slice(0,60);
   const people=[];
   if(q)for(const other of Object.values(db.users)){
    if(!isFan(other)||other.id===uid||other.mustChangePassword||suspended(other.id))continue;
    const {handle,displayName}=social.identity(other.id);
    if(![handle,displayName].some(v=>v.toLowerCase().includes(q))||blocked(uid,other.id))continue;
    people.push(social.identity(other.id));
    if(people.length===30)break;
   }
   return json(res,200,{uid,people});
  }
  if(route==='profile'){
   const target=params.get('userId');
   if(!fanId(target)||blocked(uid,target))return fail(res,404,'Fan unavailable.');
   return json(res,200,{uid,profile:social.fanProfile(target,uid)});
  }
  return fail(res,404,'Unknown fan endpoint.');
 }
 function friendship(uid,{userId:peer,action},res){
  if(!fanId(peer)||peer===uid)return fail(res,400,'Choose another fan.');
  const keys=pair(uid,peer),edge=relation(uid,peer);
  if(action==='block'){
   transaction(()=>{
    run('INSERT OR IGNORE INTO blocks(owner,target) VALUES(?,?)',uid,peer);
    run('DELETE FROM friendships WHERE a=? AND b=?',...keys);
    // The blocker leaves shared groups. The blocked person cannot see new
    // messages from them or put them together again through a mutual friend.
    run(`DELETE FROM participants WHERE userId=? AND chatId IN
      (SELECT p.chatId FROM participants p JOIN chats c ON p.chatId=c.id WHERE p.userId=? AND c.directKey IS NULL)`,uid,peer);
   });
  }else if(action==='unblock'){
   run('DELETE FROM blocks WHERE owner=? AND target=?',uid,peer);
  }else if(action==='request'){
   if(blocked(uid,peer)||suspended(peer)||db.users[peer].mustChangePassword)return fail(res,403,'This fan is unavailable.');
   if(edge)return fail(res,409,edge.accepted?'Already friends.':'A request is already pending.');
   if(one('SELECT count(*) n FROM friendships WHERE requester=? AND created>?',uid,recent(3600000)).n>=30)
    return fail(res,429,'Try sending more requests later.');
   run('INSERT INTO friendships(a,b,requester,created) VALUES(?,?,?,?)',...keys,uid,now());
  }else if(action==='accept'||action==='decline'){
   if(!edge||edge.accepted||edge.requester!==peer)return fail(res,409,'No incoming request from this fan.');
   if(action==='accept'){
    if(blocked(uid,peer)||suspended(peer))return fail(res,403,'This fan is unavailable.');
    run('UPDATE friendships SET accepted=1 WHERE a=? AND b=?',...keys);
   }else run('DELETE FROM friendships WHERE a=? AND b=?',...keys);
  }else if(action==='cancel'||action==='remove'){
   if(!edge||(action==='cancel'?(edge.accepted||edge.requester!==uid):!edge.accepted))
    return fail(res,409,'This connection has already changed.');
   run('DELETE FROM friendships WHERE a=? AND b=?',...keys);
  }else return fail(res,400,'Unknown friend action.');
  return json(res,200,{ok:true});
 }
 function newRoom(uid,group,body,res){
  const selected=group?body.memberIds:[body.userId];
  if(!Array.isArray(selected)||selected.length<(group?2:1)||selected.length>24||new Set(selected).size!==selected.length)
   return fail(res,400,'Select 2 to 24 different friends.');
  const title=group&&typeof body.title==='string'?body.title.trim():'';
  if(group&&(!title||title.length>50))return fail(res,400,'Name the group in 1 to 50 characters.');
  if(!selected.every(peer=>fanId(peer)&&peer!==uid&&!suspended(peer)&&relation(uid,peer)?.accepted))
   return fail(res,403,'Choose accepted friends who can receive messages.');
  const ids=[uid,...selected];
  if(ids.some((a,i)=>ids.slice(i+1).some(b=>blocked(a,b))))return fail(res,403,'These fans cannot share a chat.');
  const key=group?null:JSON.stringify(pair(uid,selected[0]));
  const existing=key&&one('SELECT id FROM chats WHERE directKey=?',key);
  if(existing)return json(res,200,{chatId:existing.id});
  if(group&&one('SELECT count(*) n FROM chats WHERE creator=? AND directKey IS NULL AND created>?',uid,recent(3600000)).n>=12)
   return fail(res,429,'Try creating more groups later.');
  const chatId=id();
  transaction(()=>{
   run('INSERT INTO chats(id,title,directKey,created,creator) VALUES(?,?,?,?,?)',chatId,title||null,key,now(),uid);
   for(const member of ids)run('INSERT INTO participants(chatId,userId) VALUES(?,?)',chatId,member);
  });
  return json(res,201,{chatId});
 }
 function post(uid,route,body,res){
  const safeAction=route==='friend'&&['remove','block','unblock','decline','cancel'].includes(body.action);
  if(suspended(uid)&&!safeAction&&!['report','leave','read'].includes(route))return fail(res,403,'Messaging is suspended.');
  if(route==='friend')return friendship(uid,body,res);
  if(route==='direct'||route==='group')return newRoom(uid,route==='group',body,res);
  const room=roomFor(uid,body.chatId);
  if(!room)return fail(res,404,'This chat is unavailable.');
  if(route==='leave'){
   if(!room.group)return fail(res,400,'Only group chats can be left.');
   run('DELETE FROM participants WHERE chatId=? AND userId=?',room.id,uid);
   return json(res,200,{ok:true});
  }
  if(route==='send'){
   const text=typeof body.text==='string'?body.text.trim():'';
   if(!text||text.length>2000)return fail(res,400,'Write a message of 1 to 2,000 characters.');
   if(!room.memberIds.some(x=>x!==uid&&fanId(x)&&!suspended(x)))return fail(res,403,'There are no other active members.');
   const clientId=typeof body.clientId==='string'&&body.clientId.length<=80&&body.clientId||null;
   const existing=clientId&&one('SELECT id FROM messages WHERE chatId=? AND authorId=? AND clientId=?',room.id,uid,clientId);
   if(existing)return json(res,200,{messageId:existing.id});
   if(one('SELECT count(*) n FROM messages WHERE authorId=? AND createdAt>?',uid,recent(60000)).n>=60)
    return fail(res,429,'Please pause before sending another message.');
   const row=run('INSERT INTO messages(chatId,authorId,text,createdAt,clientId) VALUES(?,?,?,?,?)',room.id,uid,text,now(),clientId);
   return json(res,201,{messageId:row.lastInsertRowid});
  }
  const mid=body.messageId;
  if(!Number.isSafeInteger(mid)||mid<1)return fail(res,400,'Choose a message.');
  const message=one('SELECT authorId,text FROM messages WHERE chatId=? AND id=?',room.id,mid);
  if(!message)return fail(res,404,'Message unavailable.');
  if(route==='read'){
   run('UPDATE participants SET lastRead=max(lastRead,?) WHERE chatId=? AND userId=?',mid,room.id,uid);
   return json(res,200,{ok:true});
  }
  if(route==='report'){
   if(message.authorId===uid)return fail(res,400,'Choose another fan’s message.');
   if(!db.messagingReports.some(r=>r.messageId===mid&&r.reportedBy===uid&&r.status==='pending')){
    db.messagingReports.push({id:id(),messageId:mid,reportedBy:uid,authorId:message.authorId,
     reason:typeof body.reason==='string'&&body.reason.trim().slice(0,250)||'Fan chat report',
     excerpt:message.text,status:'pending',createdAt:now()});
    save();
   }
   return json(res,200,{ok:true});
  }
  return fail(res,404,'Unknown fan endpoint.');
 }
 return function handle(req,res,url,body){
  const u=userFrom(req);
  if(!u)return fail(res,401,'Sign in to use fan chat.');
  if(!isFan(u)||u.mustChangePassword)return fail(res,403,'An active fan account is required.');
  const route=url.pathname.slice('/api/fans/'.length);
  if(req.method==='GET')return get(u.id,route,url.searchParams,res);
  if(!body||typeof body!=='object'||Array.isArray(body))return fail(res,400,'Invalid request.');
  return post(u.id,route,body,res);
 };
};
