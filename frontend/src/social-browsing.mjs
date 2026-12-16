// Page through the current bootstrap snapshot, after applying all filters.
export const PAGE_SIZE=30;
export const initialFeed={tab:'recent',query:'',limit:PAGE_SIZE};

function searchable(post){
 const sections=post.media?.kind==='blog'?post.media.images.map(image=>image.text):[];
 return [post.caption,...sections].join('\n').toLowerCase();
}
function tagged(post,tag){
 return searchable(post).match(/#[a-z0-9_]+/g)?.includes(tag);
}
export function suggestedTags(members,top=[]){
 const tags=['#USA50','#NYC50','#LA50',...members.map(m=>'#'+m.name)];
 const first=tags.length;
 for(const {tag} of top){
  if(tags.length>=first+5)break;
  if(tag.length<=20&&!tags.some(t=>t.toLowerCase()===tag.toLowerCase()))tags.push(tag==='#truelove'?'#TrueLove':tag);
 }
 return tags;
}

export function browseFeed(social,{tab,query,limit}){
 const term=query.trim().toLowerCase();
 const following=new Set(social.following);
 const matching=(social.posts||[]).filter(post=>{
  if(tab==='following'&&!following.has(post.authorId))return false;
  if(tab==='fansites'&&post.category!=='fansite')return false;
  if(tab==='blogs'&&post.media?.kind!=='blog')return false;
  if(!term)return true;
  if(/^#[a-z0-9_]+$/.test(term))return tagged(post,term);
  const handle=social.profiles?.[post.authorId]?.handle?.toLowerCase()||'';
  if(term.startsWith('@'))return term.length>1&&handle.includes(term.slice(1));
  return handle.includes(term)||searchable(post).includes(term);
 });
 matching.sort((a,b)=>{
  const rank=tab==='top'&&((b.score||0)-(a.score||0)||(b.upvotes||0)-(a.upvotes||0));
  return rank||Date.parse(b.createdAt)-Date.parse(a.createdAt);
 });
 return {posts:matching.slice(0,limit),total:matching.length};
}

export function isTextPost(post){
 return post.embedKind==='text'||post.platform==='Text';
}

export function profileTabs(profile,viewerId){
 const tabs=[['posts','Posts'],['text','Text']];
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
  if(tab==='hashtag')return tagged(post,'#'+profile.handle.toLowerCase());
  return post.authorId===profile.id&&isTextPost(post)===(tab==='text');
 }).reverse();
}
