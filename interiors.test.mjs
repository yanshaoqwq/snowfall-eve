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

for(const [id,name,seats,depth] of [[4,'cafe',18,27.66],[15,'books',10,20.66],[3,'home',4],[4,'cafe',6],[5,'church',32],[100,'clock',16],[10,'books',2],[8,'toys',1],[9,'inn',2],[11,'tea',8],[18,'gifts',2],[17,'bakery',4],[31,'flowers',3]]){
  test(name+(depth?' at depth '+depth:'')+' has usable seats, a walkable entrance, and finite geometry',()=>{
    const door=depth?{length:1,back:depth}:null;
    const room=furnish(id,name,models(name),door);
    if(depth){
      assert.equal(room.bounds.far,6-depth+.41);
      assert.ok(room.seats.some(s=>s.z< -6));
      assert.ok(room.seats.length<=32);
      const vertices=room.data.array();
      for(let j=2;j<vertices.length;j+=12)assert.ok(vertices[j]>6-depth-.26,'mesh beyond exterior');
    }
    assert.ok(room.data.n>furnish(id,name,null,door).data.n);
    assert.equal(room.seats.length,seats);
    assert.equal(room.beds.length,name==='inn'?2:0);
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
        if(Math.abs(u)>(room.bounds?.maxX??4.6)*10||v<(room.bounds?.far??-5.5)*10||v>55||reachable.has(key)||!clear(u/10,v/10))continue;
        reachable.add(key);queue.push([u,v]);
      }
    }
    for(const [i,seat] of room.seats.entries()){
      assert.equal(seat.id,i);
      if(seat.bed){
        const other=room.seats[seat.bed.other];
        assert.equal(other.bed.other,seat.id);
        assert.equal(seat.bed.support,other.bed.support);
        assert.ok(Math.abs(Math.cos(seat.bed.yaw-other.bed.yaw)+1)<.001);
      }
      assert.ok(queue.some(([u,v])=>Math.hypot(seat.x-u/10,seat.z-v/10)<2.1),
        'no approach to seat '+i);
    }
    for(const bed of room.beds){
      const s=bed.roomSide;
      assert.ok(!clear(bed.x,-1.09),'lobby partition missing');
      assert.ok(queue.some(([x,z])=>Math.abs(x/10-s*1.26)<.1&&Math.abs(z/10-bed.z)<.3),'bed unreachable');
    }
  });
}

test('a wide off-centre shop meets both walls without exposing wood beyond the storefront',()=>{
  const door={back:21.66,depth:21,length:1,width:1,left:-10.81,right:8.18};
  const room=furnish(8,'toys',models('toys'),door);
  assert.equal(room.bounds.minX,door.left+.36);
  assert.equal(room.bounds.maxX,door.right-.36);
  assert.ok(room.seats.some(p=>p.x< -5)&&room.seats.some(p=>p.x>5));
  const vertices=room.data.array();
  let min=0,max=0;
  for(let i=0;i<vertices.length;i+=12){
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
    min=Math.min(min,x);max=Math.max(max,x);
    if(y>.05)assert.ok(z<=5.34,'interior beyond facade: '+z);
  }
  assert.ok(min>=door.left-.32&&min<=door.left&&max<=door.right+.32&&max>=door.right);
});

test('apartment stairs reach all ten floors and return via both halves of every landing',()=>{
  const d={id:3,x:-26.34,z:-36.85,nx:1,nz:0,angle:Math.PI/2,span:1.863,recess:.449,
    back:27.66,depth:27,length:1,width:1,left:-14.53,right:11.83,
    levels:[0,...Array.from({length:9},(_,i)=>4.05+i*3.12)]};
  const model=furnish(3,'home',null,d);
  const {roomSurface,walkThrough,roomPoint,streetPoint,canRecline}=runInNewContext(source+'\n'+
    readFileSync('collision.js','utf8')+'\n({roomSurface,walkThrough,roomPoint,streetPoint,canRecline})',{document});
  const room=roomSurface(d,model),camera={inside:d,level:0,base:0,yaw:0,...streetPoint(d,0,3.5)};
  const walk=(x,z)=>{
    const target=streetPoint(d,x,z);
    const n=Math.ceil(Math.hypot(target.x-camera.x,target.z-camera.z)/.054)||1;
    for(let i=n;i>0;i--){
      const height=camera.base;
      walkThrough(camera,(target.x-camera.x)/i,(target.z-camera.z)/i,noop,room,true);
      assert.ok(Math.abs(camera.base-height)<.04,'abrupt stair height');
    }
    const pos=roomPoint(d,camera);
    assert.ok(Math.hypot(pos.x-x,pos.z-z)<.01,JSON.stringify({pos,x,z}));
  };
  assert.equal(room.beds.length,18);
  assert.equal(new Set([...room.seats,...room.beds].map(p=>p.id)).size,room.seats.length+18);
  walk(7.22,3.5);walk(7.22,-1);
  assert.equal(canRecline(camera,noop,room),false);
  walk(7.22,2.5);assert.equal(camera.base,0);
  for(let i=1;i<=9;i++){
    walk(7.22,2.5);walk(7.22,-3.7);walk(9.65,-3.7);walk(9.65,2.5);
    assert.equal(camera.base,d.levels[i]);
    assert.equal(camera.level,i);
  }
  walk(0,2.5);walk(0,4.91);walk(0,2.5);
  for(let i=8;i>=0;i--){
    walk(9.65,2.5);walk(9.65,-3.7);walk(7.22,-3.7);walk(7.22,2.5);
    assert.equal(camera.base,d.levels[i]);assert.equal(camera.level,i);
  }
});
