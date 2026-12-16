import assert from 'node:assert/strict';
import {groupDiaries,mailDestination,readRoute} from '../frontend/src/navigation.mjs';

const nav=['home','community','diary','drops'].map(id=>({id}));
const link=hash=>readRoute(hash,nav);
assert.deepEqual(link('#/community'),{route:'community',routeDetail:null});
assert.deepEqual(link('#/diary/post%2F123'),{route:'diary',routeDetail:'post/123'});
assert.deepEqual(link('#/diary/new'),{route:'diary',routeDetail:'new'});
assert.deepEqual(link('#/drops/nyc50-predebut'),{route:'drops',routeDetail:'nyc50-predebut'});
for(const hash of ['','#/unknown','#/%','#/diary/%xx'])assert.deepEqual(link(hash),{route:'home',routeDetail:null});
const entries=[{id:'latest',authorId:'arielle'},{id:'other',authorId:'z'},{id:'older',authorId:'arielle'}];
assert.deepEqual(groupDiaries(entries),[{entry:entries[0],count:2},{entry:entries[1],count:1}]);
assert.deepEqual(groupDiaries([]),[]);
for(const [type,route] of Object.entries({
 'livestream-live':'live','fan-rank':'rankings','vip-tier':'vip','idol-reply':'messages',
 'idol-heart':'community','fancall-won':'events','fancall-lost':'events',general:'profile'
}))assert.equal(mailDestination(type),route,type);
console.log('Navigation passed: diary and pack links, malformed routes, grouped stories and mail destinations.');
