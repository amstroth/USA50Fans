// Canonicalize public post links while accepting the short/share links copied on phones.
// Short links do not include a media ID, so they are link-only previews until
// a trusted redirect is resolved. Never treat arbitrary hosts as social posts.
export function sourceUrl(raw){
  let u;
  try{u=new URL(String(raw||'').trim());}catch{return null;}
  if(u.protocol!=='https:'||u.username||u.password)return null;
  const h=u.hostname.toLowerCase().replace(/^www\./,'');
  const path=u.pathname;
  if(h==='tiktok.com'||h==='m.tiktok.com'){
    const m=path.match(/^\/@([A-Za-z0-9._]+)\/(video|photo)\/(\d{12,25})\/?$/i);
    if(m){
      const format=m[2].toLowerCase();
      return {url:'https://www.tiktok.com/@'+m[1]+'/'+format+'/'+m[3],platform:'TikTok',embedKind:format==='video'?'tiktok':'link',embedId:format==='video'?m[3]:null};
    }
    const share=path.match(/^\/t\/([A-Za-z0-9_-]{4,80})\/?$/i);
    if(share)return {url:'https://www.tiktok.com/t/'+share[1]+'/',platform:'TikTok',embedKind:'link',embedId:null};
    return null;
  }
  if(h==='vt.tiktok.com'||h==='vm.tiktok.com'){
    const m=path.match(/^\/([A-Za-z0-9_-]{4,80})\/?$/);
    if(!m)return null;
    return {url:'https://'+h+'/'+m[1]+'/',platform:'TikTok',embedKind:'link',embedId:null};
  }
  if(h==='instagram.com'||h==='m.instagram.com'){
    const m=path.match(/^\/(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,32})\/?$/i);
    if(m){
      const kind=m[1].toLowerCase()==='reels'?'reel':m[1].toLowerCase();
      return {url:'https://www.instagram.com/'+kind+'/'+m[2]+'/',platform:'Instagram',embedKind:kind,embedId:m[2]};
    }
    const share=path.match(/^\/share\/(reel|reels|p|post|tv)\/([A-Za-z0-9_-]{4,100})\/?$/i);
    if(share)return {url:'https://www.instagram.com/share/'+share[1]+'/'+share[2]+'/',platform:'Instagram',embedKind:'link',embedId:null};
    return null;
  }
  return null;
}
