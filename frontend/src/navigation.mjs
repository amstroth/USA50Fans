// The optional second segment identifies a public diary entry or a collection.
// Keep ordinary links such as #/community and the classic bridge unchanged.
export function readRoute(hash,nav){
 const [name,detail]=hash.replace(/^#\/*/,'').split('/');
 try{
  const route=decodeURIComponent(name);
  if(nav.some(item=>item.id===route)){
   return {route,routeDetail:detail?decodeURIComponent(detail):null};
  }
 }catch{
  // Malformed links should still open a usable app.
 }
 return {route:'home',routeDetail:null};
}

export function mailDestination(type){
 if(type?.startsWith('fancall'))return 'events';
 switch(type){
  case 'livestream-live':return 'live';
  case 'fan-rank':return 'rankings';
  case 'vip-tier':return 'vip';
  case 'idol-heart':return 'community';
  case 'idol-reply':return 'messages';
  default:return 'profile';
 }
}

export function groupDiaries(entries){
 const byAuthor=new Map();
 for(const entry of entries){
  const group=byAuthor.get(entry.authorId);
  if(group)group.count++;
  else byAuthor.set(entry.authorId,{entry,count:1});
 }
 return [...byAuthor.values()];
}
