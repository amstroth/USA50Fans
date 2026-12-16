// Page through the current bootstrap snapshot, after applying all filters.
export const PAGE_SIZE=30;
export const initialFeed={tab:'recent',query:'',limit:PAGE_SIZE};

export function browseFeed(social,{tab,query,limit}){
 const term=query.trim().toLowerCase();
 const following=new Set(social.following);
 const matching=(social.posts||[]).filter(post=>{
  if(tab==='following'&&!following.has(post.authorId))return false;
  if(tab==='fansites'&&post.category!=='fansite')return false;
  if(!term)return true;
  const handle=social.profiles?.[post.authorId]?.handle?.toLowerCase()||'';
  if(term.startsWith('@'))return term.length>1&&handle.includes(term.slice(1));
  return handle.includes(term)||(post.caption||'').toLowerCase().includes(term);
 });
 matching.sort((a,b)=>{
  const rank=tab==='top'&&((b.score||0)-(a.score||0)||(b.upvotes||0)-(a.upvotes||0));
  return rank||Date.parse(b.createdAt)-Date.parse(a.createdAt);
 });
 return {posts:matching.slice(0,limit),total:matching.length};
}

export function profileTabs(profile,viewerId){
 const tabs=[['posts','Posts']];
 if(profile.verifiedIdol)tabs.push(['hashtag','Hashtag'],['hearted','Hearted']);
 if(profile.id===viewerId)tabs.push(['saved','Saved']);
 return tabs;
}

export function profilePosts(social,profile,viewerId,tab){
 // savedPostIds always belongs to the signed-in viewer.
 const saved=tab==='saved'&&profile.id===viewerId?new Set(social.savedPostIds):null;
 return (social.posts||[]).filter(post=>{
  if(tab==='saved')return saved?.has(post.id);
  if(tab==='hearted')return post.heartedBy?.some(person=>person.id===profile.id);
  if(tab==='hashtag')return post.caption?.match(/#[A-Za-z0-9_]+/g)?.some(tag=>tag.toLowerCase()==='#'+profile.handle.toLowerCase());
  return post.authorId===profile.id;
 }).reverse();
}
