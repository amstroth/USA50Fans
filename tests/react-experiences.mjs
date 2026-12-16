import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const main=read('frontend/src/main.jsx'),state=read('frontend/src/state.jsx');
const drops=read('frontend/src/drops.jsx'),diary=read('frontend/src/diary.jsx');
const collector=read('frontend/src/collector.jsx'),live=read('frontend/src/live.jsx'),css=read('frontend/src/experience.css'),serverSource=read('server.js');
const photoCode=read('frontend/src/photo-crop.jsx'),profileCode=read('frontend/src/profile.jsx'),idolCode=read('frontend/src/idols.jsx');
assert.match(photoCode,/import\('heic-to\/csp'\)/,'Missing HEIC fallback conversion for iPhone files');
assert.match(main,/react-top-quick vip/,'VIP shortcut must be in the top navigation');
assert.match(main,/react-top-quick rank/,'Fan Rank shortcut must be in the top navigation');
assert.match(diary,/DiaryAuthorPhoto/,'Diary entries must show the posting idol profile photo');
assert.match(photoCode,/PROFILE_IMAGE_ACCEPT/,'Profile uploader must include mobile image formats');
assert.match(photoCode,/validatePhoto\(file\)/,'Photo type is checked before normalization');
assert.doesNotMatch(photoCode,/file\.size>15_000_000/,'Do not reject large mobile photos before attempting compression');
assert.match(photoCode,/canvas\.toDataURL\('image\/jpeg'/,'Profile upload must emit backend-compatible JPEG');
assert.match(photoCode,/Math\.max\(120,Math\.round\(current\.width\*\.82\)\)/,'Cropped avatar output should shrink to fit strict backend limits');
assert.match(profileCode,/accept=\{PROFILE_IMAGE_ACCEPT\}/,'All profile avatars must accept mobile photo formats');
// Smoke tests cover the server-side password rotation and session expiry.
assert.match(profileCode,/own&&data.me.mustChangePassword&&<TemporaryPasswordForm/,'My Page must expose temporary-password recovery to the owner');
assert.match(profileCode,/\/api\/account\/change-password/,'Use the same account endpoint as the classic app');
assert.match(profileCode,/localStorage\.removeItem\('usa50_dev_token'\)/,'Remove the invalidated session before refreshing');
assert.match(profileCode,/preparing&&/,'Users should get progress feedback during conversion');
assert.match(idolCode,/accept=\{PROFILE_IMAGE_ACCEPT\}/,'Idol gallery and circle photo editors must accept iPhone photos');
assert.match(main,/route==='drops'\?<DropsPage\/>/,'Card Drops must use React rather than legacy iframe');
assert.match(main,/route==='diary'\?<DiaryPage\/>/,'Diary route must use React rather than legacy iframe');
assert.match(state,/\{id:'drops',name:'Card Drops',icon:'drops'\}/);
assert.match(state,/\{id:'diary',name:'Diary Entries',icon:'collection'\}/);
assert.match(live,/setFeed\(null\);setGiftForm\(false\);load\(\);/);
assert.doesNotMatch(live,/feedRef\./,'Livestream must not access an undefined feed ref');
for(const term of ['pull-fullscreen','pull-animation-scene','pull-results-grid','/api/cards/pull10','/api/cards/pull-points','/api/cards/pull','data?.gacha?.paidOdds','data?.economy?.tenPullStars']){
 assert.ok(drops.includes(term),'Missing React draw feature: '+term);
}
assert.ok(drops.includes('createPortal('),'Draw animation must use a full-screen portal');
const pullPlan=read('frontend/src/pull-sequence.js');
assert.match(pullPlan,/UR:5,MR:4,SSR:3,SR:2,R:1/,'Reward sorting uses official rarity hierarchy');
assert.match(pullPlan,/extras=entries.filter/,'Non-card rewards should retain randomized order');
assert.match(pullPlan,/type:'common'/,'SR and R should appear together at regular size');
assert.match(drops,/function ShowcaseFlip\(/,'High rarity cards must get a front and back flip');
assert.match(drops,/card\.backArtUrl/,'High rarity spin must use published card back art where available');
assert.match(drops,/function RevealStep\(/,'Reveals must progress by step');
assert.match(drops,/stepIndex>=steps.length/,'All steps end at the result grid');
assert.match(drops,/Pull again x10/,'Ten-pull results should repeat the same count');
assert.match(drops,/Fancall Ticket/,'Drawn idol Fancall Tickets must be clearly labelled');
assert.match(serverSource,/ticketPool:pullTicketPool\(data.albumId\)/,'Ten-pulls must select the correct idol ticket pool');
assert.match(serverSource,/ticketPool:pullTicketPool\(albumId\)/,'Single paid pulls must select the correct idol ticket pool');
assert.match(drops,/Pull again/,'Single-pull results should expose a repeat action');
assert.match(drops,/onRepeat=\{\(\)=>pull\(result.mode,result.albumId\)\}/,
 'The repeat action must use the original mode and pack, not the current selector');
assert.match(drops,/key=\{pullRound\}/,'Every repeat should remount the reveal animation');
assert.match(css,/\.pull-showcase-rotator\{[^}]*pull-rare-full-spin/,
 'SSR-UR cards must spin through front and back');
assert.match(css,/\.pull-reveal-common-grid\{/,'SR and R cards should reveal as a simultaneous group');
assert.match(css,/\.pull-results-grid \.pull-reward-reveal\{animation:none/,
 'Standard result cards must not animate one-by-one');
for(const term of ['/api/diary/publish','placedItems:items.map','onPointerDown','setPointerCapture','data-resize','onPointerMove','onPointerCancel','photos:photos.map','scale:','rotation:']){
 assert.ok(diary.includes(term),'Missing native diary editor feature: '+term);
}
for(const term of ['createPortal(','/collector-three-v12.js','/card-face-text.js','USA50ThreeCard','instance.destroy()','onSide','onWarning',"import('three')",'USA50ReactThreeRuntime','activateImmersiveBackground']){
 assert.ok(collector.includes(term),'Missing 3D collector lifecycle feature: '+term);
}
assert.match(read('frontend/src/core-pages.jsx'),/setViewerCard\(card\)/,'Owned card should open 3D viewer');
assert.match(read('frontend/src/core-pages.jsx'),/Checkout · Add /,'Every signed-in account should see demo STAR checkout');
assert.match(css,/\.pull-fullscreen\{position:fixed;inset:0;z-index:10000/);
assert.match(css,/\.react-collector-fullscreen\{position:fixed;inset:0;z-index:11000/);
assert.match(css,/\.react-diary-decoration\{[^}]*touch-action:none/);
assert.match(css,/\.pull-fullscreen\{[^}]*background:#000/,'Card pulls need a truly black fullscreen backdrop');
assert.match(css,/\.react-collector-fullscreen\{[^}]*background:#000/,'3D collector needs a truly black fullscreen backdrop');
const immersive=read('frontend/src/immersive-theme.js');
assert.match(immersive,/theme-color/,'Immersive mode must darken the mobile status bar theme');
assert.match(immersive,/black-translucent/,'Immersive mode should use a dark transparent iOS status bar');
// Profile grid post navigation is its own scrollable, author-scoped React feed.
const social=read('frontend/src/social.jsx'),profile=read('frontend/src/profile.jsx'),appCSS=read('frontend/src/app.css');
assert.doesNotMatch(state,/name:'Recycle'/,'Recycle must be removed from React navigation');
assert.doesNotMatch(state,/name:'Creator Studio'/,'Creator Studio must be removed from React navigation');
assert.doesNotMatch(read('frontend/src/core-pages.jsx'),/navigate\('recycle'\)/,'Collection should not navigate to removed page');
assert.match(social,/export function PostCard\(/,'Profile feed should reuse existing Social post renderer');
assert.match(social,/function CommentSection\(/,'Posts must have an expandable comment thread');
assert.match(social,/Delete post permanently/,'Post edit screen must expose deletion');
assert.match(social,/role="alertdialog"/,'Deletion needs an accessible are-you-sure confirmation');
assert.match(social,/function DailyPostLimitPopup\(/,'Sixth fan post must show an actual popup');
assert.match(social,/setLimitOpen\(true\)/,'The daily-limit response must open the popup');
assert.match(social,/Woah slow down there\. Only 5 posts are allowed per day\. Make sure you're only posting your own content\. <#3/,'The user-defined posting-limit message must be exact');
assert.match(appCSS,/\.social-daily-limit-backdrop\{position:fixed;inset:0;z-index:9800/,'Popup must overlay full-screen Add Post');
assert.match(social,/all XP awarded from those hearts/,'Deletion must warn about irreversible idol-heart XP reversal');
assert.match(social,/export function Compose\(/,'Post composer must support create and edit');
assert.match(social,/\/api\/social\/post-edit/,'Edit existing post endpoint should be wired up');
assert.match(social,/Please only add posts you've created here\. If you're found to be in violation of this you may be banned from posting :\(/,
 'Add Post must display the exact authorship policy warning above the link field');
assert.ok(social.indexOf('social-post-ownership-warning" id=')<social.indexOf('Instagram or TikTok post link'),
 'Authorship notice must appear immediately before the link input');
assert.match(social,/navigate\('community','new'\)/,'New post should navigate to its own page');
assert.match(main,/routeDetail==='new'/,'The composer needs its own header and navigation');
assert.match(social,/role="group" aria-label="Post type"/,'Choose a format before posting');
assert.match(social,/\/api\/social\/upload/,'Native posts must upload to the server');
assert.match(read('frontend/src/post-studio.css'),/\.is-composing>\.react-sidebar,\.is-composing>\.react-bottom-nav\{display:none\}/,
 'The separate screen should have no app navigation');
assert.match(social,/thumbnailDataUrl:cover/,'Optional grid cover should be submitted');
assert.match(social,/Use original embed preview/,'Removing an uploaded thumbnail must restore the source embed');
assert.doesNotMatch(profile,/post\.thumbnailHidden/,'Removing an uploaded cover must not hide the embedded player');
assert.match(profile,/function ProfilePostFeed\(/,'Profile should support continuous post scrolling');
assert.match(profile,/selectedPostId/,'The tapped profile post should be selected');
assert.match(profile,/onOpen=\{setFeedStart\}/,'Grid taps should open profile feed');
assert.match(profile,/profile-feed-overlay social-page/,'Use Social feed presentation inside profile viewer');
assert.match(profile,/function ProfileEmbedPreview\(/,'Grid defaults to the original embed when no cover exists');
assert.match(appCSS,/\.profile-feed-overlay\.social-page/);
assert.match(appCSS,/\.social-compose-cover-overlay\.react-modal-cover\{z-index:9500\}/);
const chat=read('frontend/src/messages.jsx');
assert.match(chat,/react-msg-subscribe/,'Fan messaging input should display a subscription toggle');
assert.match(chat,/\/api\/demo\/subscriber-preview/,'Subscription toggle should use the existing persisted demo endpoint');
assert.match(chat,/aria-pressed=\{subscribed\}/,'The subscription button must reflect subscriber state');
assert.match(chat,/disabled=\{!canReply\|\|busy\}/,'Unsubscribed fans should not be able to reply');


console.log('React immersive experience checks passed: native routes, live crash fix, full-screen card pull, 3D viewer lifecycle and diary pointer editing.');
