import assert from 'node:assert/strict';
import {gridRows,GRID_OPTIONS,PHOTO_LIMIT,blogError,cropFocus} from '../social-formats.mjs';
import {trimRange,stamp} from '../frontend/src/reel-range.mjs';
import {members} from '../idol-roster.js';

assert.deepEqual(members.filter(m=>m.team==='NYC50').map(m=>m.name),['Arielle','Jaylene','Z']);
assert.deepEqual(members.filter(m=>m.team==='LA50').map(m=>m.name),['Michelle','Zoe','Miu','Maggie']);
assert.equal(PHOTO_LIMIT,12);
for(const style of GRID_OPTIONS)for(let n=1;n<=PHOTO_LIMIT;n++){
 const rows=gridRows(n,style);
 assert.equal(new Set(rows.join('')).size,n);
 assert.ok(rows.every(row=>row.length===rows[0].length));
 for(let i=0;i<n;i++){
  const id=String.fromCharCode(97+i);
  const positions=rows.flatMap((row,y)=>[...row].flatMap((cell,x)=>cell===id?[{x,y}]:[]));
  assert.ok(positions.length);
  const span=axis=>Math.max(...positions.map(p=>p[axis]))-Math.min(...positions.map(p=>p[axis]))+1;
  assert.equal(positions.length,span('x')*span('y'),style+' '+n+' photos, tile '+id+' must be rectangular');
 }
}
assert.ok(blogError(Array(12).fill('x'.repeat(1001)),12));
assert.equal(blogError(['Story',''],2),'');
assert.deepEqual([-1,50,120,undefined,'50%'].map(cropFocus),[0,50,100,50,50]);
const clip={start:0,end:60,cover:10,duration:300};
assert.deepEqual(trimRange(clip,'shift',800),{start:240,end:300,cover:250,duration:300});
const trimmed=trimRange(clip,'start',59.9);
assert.equal(trimmed.start,59.7);
assert.equal(trimmed.cover,59.7);
assert.equal(trimRange(trimmed,'cover',90).cover,59.9);
assert.equal(trimRange(trimmed,'end',290).end,119.7);
assert.equal(trimRange(trimmed,'shift',-200).end,.3);
assert.equal(trimRange(trimmed,'reset').end,60);
assert.equal(stamp(59.99),'1:00.0');
console.log('Active idol teams, all Grid layouts, Blog limits and Reel trim boundaries passed.');
