// Shared between the draft preview and the published media renderer.
export const PHOTO_LIMIT=12;
export const BLOG_SECTION_LIMIT=1500;
export const BLOG_LIMIT=12000;
export const GRID_OPTIONS=['mosaic','mirror','rows'];
// Only the overflowing dimension of an object-fit cover image is affected.
export function cropFocus(value){
 return Number.isFinite(value)?Math.min(100,Math.max(0,Math.round(value))):50;
}
export function canPublish(kind,{fansite=false,idol=false}={}){
 if(kind==='grid')return fansite;
 if(kind==='blog')return fansite||idol;
 return ['carousel','reel','text','link'].includes(kind);
}
export function blogError(texts,n){
 if(!Array.isArray(texts)||texts.length!==n||texts.some(t=>typeof t!=='string'||t.length>BLOG_SECTION_LIMIT))
  return 'Use up to 1,500 characters beneath each photo.';
 const body=texts.join('');
 if(!body.trim())return 'Write some text under at least one photo.';
 if(body.length>BLOG_LIMIT)return 'Keep the blog post under 12,000 characters.';
 return '';
}
// One letter per picture. Each rectangle is fully packed, regardless of count.
// Rows also travel with public posts so older clients can display the spread.
const mosaic=[
 [],['a'],['ab'],['aab','aac'],['aabc','aabd'],['aabc','aade'],
 ['aabc','aade','ffde'],['aabc','aade','ffgg'],
 ['aaabbc','aaaddc','eefggg','eefhhh'],
 ['aabccc','aabddd','eeffgh','iiffgh'],
 ['aabccd','aabeed','ffgghh','iiggjj'],
 ['aabccd','aabeef','gghhii','jjhhkk'],
 ['aabccd','aabeef','gghhij','kkhhll']
];
export function gridRows(n,style='mosaic'){
 const rows=mosaic[n]||[];
 if(style==='mirror')return rows.map(row=>[...row].reverse().join(''));
 if(style!=='rows'||n<3)return rows;
 const perRow=n<=4?2:n===8||n>=10?4:3;
 const count=Math.ceil(n/perRow);
 let used=0;
 return Array.from({length:count},(_,i)=>{
  const across=Math.ceil((n-used)/(count-i));
  return Array.from({length:across},()=>String.fromCharCode(97+used++).repeat(12/across)).join('');
 });
}
