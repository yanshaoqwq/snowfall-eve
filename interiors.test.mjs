import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=['renderer.js','geometry.js','town.js','interiors.js'].map(file=>
  readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('export ','')
).join('\n');
const noop=()=>{};
const brush={
  save:noop,restore:noop,setTransform:noop,translate:noop,scale:noop,
  fillText:noop,fillRect:noop,strokeRect:noop,beginPath:noop,rect:noop,clip:noop,
  moveTo:noop,lineTo:noop,arc:noop,fill:noop,
  createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})
};
const document={createElement:()=>({getContext:()=>brush})};
const {furnish,furniture}=runInNewContext(source+'\n({furnish:furnishRoom,furniture})',{document});
function models(kind){
  const items={};
  for(const [slot,name] of furniture[kind].entries()){
    const bin=readFileSync(new URL('./decor/'+name+'.bin',import.meta.url));
    items[name]={slot,data:bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength)};
    assert.ok(readFileSync(new URL('./decor/'+name+'.jpg',import.meta.url)).length>1000);
  }
  return {items};
}

for(const [id,name,seats] of [[3,'home',4],[4,'cafe',6],[5,'church',16],[100,'clock',16],[10,'books',2],[8,'toys',1],[9,'inn',2],[11,'tea',8],[18,'gifts',2],[17,'bakery',4],[31,'flowers',3]]){
  test(name+' has usable seats, a walkable entrance, and finite geometry',()=>{
    const room=furnish(id,name,models(name));
    assert.ok(room.data.n>furnish(id,name).data.n);
    assert.equal(room.seats.length,seats);
    assert.ok(room.data.n>0&&room.data.n%36===0);
    assert.ok(room.data.array().every(Number.isFinite));
    assert.ok(room.lights.n>0&&room.lights.array().every(Number.isFinite));
    assert.ok(room.art.width===room.art.height&&room.art.width<=1024);
    const clear=(x,z)=>!room.obstacles.some(([l,k,r,f])=>x>l&&x<r&&z>k&&z<f);
    for(let z=3.42;z<=5.5;z+=.1)assert.ok(clear(0,z));
    // Flood from the door, allowing the same clearance used by furniture.
    const reachable=new Set(['0,34']),queue=[[0,34]];
    for(const [x,z] of queue){
      for(const [u,v] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]]){
        const key=u+','+v;
        if(Math.abs(u)>46||Math.abs(v)>55||reachable.has(key)||!clear(u/10,v/10))continue;
        reachable.add(key);queue.push([u,v]);
      }
    }
    for(const [i,seat] of room.seats.entries()){
      assert.equal(seat.id,i);
      assert.ok(queue.some(([u,v])=>Math.hypot(seat.x-u/10,seat.z-v/10)<2.1),
        'no approach to seat '+i);
    }
  });
}
