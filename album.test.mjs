import test from 'node:test';
import assert from 'node:assert/strict';
import winterJournal from './album.js';

const views=Object.fromEntries(['clock','glass','park','harbour','chapel','stalls'].map((id,i)=>[id,[i*30,0,0,.2]]));

test('journal remembers shots and walking distance without drawing a line across a reset',()=>{
  const data=new Map(),storage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)};
  const book=winterJournal(views,storage),cam={x:30,z:1,yaw:2*Math.PI,pitch:.2};
  const p=book.nearest(cam);
  assert.equal(p.letter,'B');assert.ok(book.facing(cam,p));
  assert.equal(book.nearest({...cam,inside:true}),undefined);
  assert.equal(book.facing({...cam,yaw:Math.PI},p),false);
  book.step(1,0,1);book.step(3,0,1);book.breakPath();book.step(4,0,.5);book.flush();
  book.collect(p,'data:image/jpeg;base64,YQ==');
  const next=winterJournal(views,storage);
  assert.equal(next.total,1);assert.equal(next.meters,2);
  assert.deepEqual(next.path.map(p=>p[2]),[0,1,0]);
});

test('a visitor can download the first photo even if local storage is disabled',()=>{
  const book=winterJournal(views);
  assert.equal(book.collect(book.places[0],'data:image/jpeg;base64,YQ=='),false);
  assert.equal(book.total,1);
});
