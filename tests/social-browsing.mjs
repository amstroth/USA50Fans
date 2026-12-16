import assert from 'node:assert/strict';
import {browseFeed,initialFeed,PAGE_SIZE,profilePosts,profileTabs,suggestedTags} from '../frontend/src/social-browsing.mjs';

const story={id:1,media:{kind:'blog',images:[{text:'Opening with #Zoe'},{text:'Encore #Maggie'}]}};
const updates={posts:[story,{id:2,caption:'#Z'},{id:3,caption:'#ZFan'}]};
assert.deepEqual(browseFeed(updates,{...initialFeed,tab:'blogs'}).posts,[story]);
assert.equal(browseFeed(updates,{...initialFeed,query:'#Z'}).total,1);
assert.equal(browseFeed(updates,{...initialFeed,query:'encore'}).total,1);
assert.deepEqual(profilePosts(updates,{id:'m',handle:'Maggie'},null,'hashtag'),[story]);
assert.deepEqual(suggestedTags([{name:'Z'},{name:'Zoe'}],[{tag:'#zoe'}]),['#USA50','#NYC50','#LA50','#Z','#Zoe']);

const fan={id:'fan',handle:'Edits'};
const creator={id:'creator',handle:'London50'};
const idol={id:'idol',handle:'Arielle',verifiedIdol:true};
const posts=Array.from({length:67},(_,id)=>({
 id,authorId:id%2?'creator':'fan',category:id===1?'fansite':'fan',
 createdAt:new Date(Date.UTC(2026,0,id+1)).toISOString(),
 caption:id===1?'An early #Arielle edit':'#ArielleFan @London50',
 score:id<2?20:0,upvotes:id<2?20:0,heartedBy:id===0?[idol]:[]
}));
const social={profiles:{fan,creator,idol},following:['creator'],savedPostIds:[1,2],posts};
const browse=opts=>browseFeed(social,{...initialFeed,...opts});
const ids=items=>items.map(post=>post.id);

const first=browse();
assert.equal(first.total,67);
assert.equal(first.posts.length,PAGE_SIZE);
const second=browse({limit:PAGE_SIZE*2});
assert.deepEqual(second.posts.slice(0,PAGE_SIZE),first.posts);
assert.deepEqual(ids(browse({limit:PAGE_SIZE*3}).posts),ids(posts).reverse());
assert.equal(posts[0].id,0,'Sorting should never mutate the shared snapshot');
assert.deepEqual(ids(browse({tab:'top'}).posts.slice(0,2)),[1,0],'Top ranks before paging and breaks ties by date');
assert.equal(browse({query:'  @loNDON50 '}).total,33,'Handle search ignores unrelated caption mentions');
assert.equal(browse({query:'@'}).total,0);
assert.deepEqual(ids(browse({tab:'following',query:'EARLY'}).posts),[1]);
assert.deepEqual(ids(browse({tab:'fansites',query:'#arielle'}).posts),[1]);
assert.equal(browse({tab:'following',query:'@edits'}).total,0);
assert.deepEqual(browse(initialFeed),first,'A full reset restores the recent feed');

const mixed={posts:[{id:1,authorId:'fan',embedKind:'text',caption:'Hi'},{id:2,authorId:'fan',embedKind:'carousel',media:{kind:'carousel'}},
 {id:3,authorId:'fan',platform:'Text',repostOf:1},{id:4,authorId:'fan',url:'https://instagram.com/p/test/'},
 {id:5,authorId:'creator',embedKind:'text'}],savedPostIds:[1,4]};
for(const viewer of ['fan','creator']){
 assert.deepEqual(ids(profilePosts(mixed,fan,viewer,'posts')),[4,2]);
 assert.deepEqual(ids(profilePosts(mixed,fan,viewer,'text')),[3,1]);
}
assert.deepEqual(ids(profilePosts(mixed,fan,'fan','saved')),[4,1]);
const canSeeSaved=(profile,viewer)=>profileTabs(profile,viewer).some(([tab])=>tab==='saved');
assert.equal(canSeeSaved(fan,fan.id),true);
assert.equal(canSeeSaved(idol,idol.id),true);
assert.equal(canSeeSaved(creator,fan.id),false);
assert.equal(canSeeSaved(idol,fan.id),false);
assert.deepEqual(ids(profilePosts(social,fan,fan.id,'saved')),[2,1]);
assert.deepEqual(profilePosts(social,creator,fan.id,'saved'),[],'A stale Saved tab must not display bookmarks on another profile');
assert.deepEqual(ids(profilePosts(social,idol,fan.id,'hashtag')),[1]);
assert.deepEqual(ids(profilePosts(social,idol,fan.id,'hearted')),[0]);
assert.equal(profilePosts(social,creator,fan.id,'posts').length,33);
console.log('Social browsing passed: paging, filters, ranking, bookmarks and idol grids.');
