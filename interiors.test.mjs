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

test('both storefronts stay selected through a turn and only the nearby door is interactive',()=>{
  const pick=runInNewContext(readFileSync('main.js','utf8').split('(function(){')[0]+'\nnearbyInteriors');
  const doors=[-18,0,18,36].map(x=>({x,z:0,nx:0,nz:1,left:-8,right:8,back:20}));
  for(const touch of [false,true]){
    const camera={x:9,z:7,yaw:0};
    let detail;
    for(const yaw of [-.5,.5,0,-.23]){
      camera.yaw=yaw;
      const result=pick(doors,camera,touch,detail,2);
      assert.equal(result.door,null);
      assert.equal(result.fronts.length,2);
      assert.ok(result.fronts.includes(doors[1])&&result.fronts.includes(doors[2]));
      camera.fronts=result.fronts;
      detail=result.detail;
    }
    Object.assign(camera,{x:18,z:1,yaw:-Math.PI/2});
    const near=pick(doors,camera,touch,detail,3);
    assert.equal(near.door,doors[2]);
    assert.equal(near.detail,near.door);
    assert.equal(near.fronts[0],near.door);
    Object.assign(camera,{x:9,z:-26,yaw:Math.PI});
    const rear=pick(doors,camera,touch,detail,2);
    assert.equal(rear.door,null);
    assert.ok(rear.fronts.includes(doors[1])&&rear.fronts.includes(doors[2]));
    camera.z=28;
    const distant=pick(doors,camera,touch,null,3);
    assert.ok(distant.fronts.length);
    assert.equal(distant.detail,null);
    camera.z=62;
    assert.equal(pick(doors,camera,touch,null,3).fronts.length,0);
  }
});

test('street previews need no downloads and retain the positions of detailed seating and counters',()=>{
  for(const [id,kind] of [[4,'cafe'],[15,'books'],[16,'books'],[17,'bakery'],[31,'flowers'],[19,'tea']]){
    const door={left:-9,right:8,back:21,depth:20.34,width:1,length:1};
    const quick=furnish(id,kind,null,door,true),full=furnish(id,kind,models(kind),door);
    assert.ok(quick.preview&&!quick.decor&&quick.art.width===256);
    assert.ok(quick.data.array().every(Number.isFinite)&&quick.lights.array().every(Number.isFinite));
    assert.ok(quick.data.n<full.data.n/2,kind);
    assert.deepEqual(quick.seats.map(s=>[s.id,s.x,s.z,s.yaw]),full.seats.map(s=>[s.id,s.x,s.z,s.yaw]));
    assert.deepEqual(quick.obstacles,full.obstacles);
  }
});

for(const [id,name,seats,depth] of [[4,'cafe',18,27.66],[15,'books',2,20.66],[3,'home',4],[4,'cafe',6],[5,'church',32],[100,'clock',16],[10,'books',2],[8,'toys',1],[9,'inn',2],[11,'tea',8],[18,'gifts',2],[17,'bakery',4],[31,'flowers',3]]){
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

test('bookshops have wall shelves, low displays and a return route from every window desk',()=>{
  const {roomSurface,streetPoint}=runInNewContext(source+'\n'+readFileSync('collision.js','utf8')+'\n({roomSurface,streetPoint})',{document});
  for(const [id,left,right,back,width] of [[33,-4.18,4.18,31.44,.836],[65,-16.555,12.805,31.44,1],[101,-8.43,4.93,13.44,.986],[15,-9.013,6.347,20.66,1]]){
    const d={id,kind:'books',left,right,back,width,length:1,depth:back-.66,x:0,z:0,nx:0,nz:1,angle:0};
    const m=furnish(id,'books',models('books'),d);
    const {solve,seats,canReach}=roomSurface(d,m);
    const p={x:0,z:3.46};
    const go=(x,z)=>{
      solve(p,x-p.x,z-p.z);
      assert.ok(Math.hypot(p.x-x,p.z-z)<.01,JSON.stringify({id,x,z,p}));
    };
    assert.ok(m.obstacles.some(o=>o[4]===1.36));
    for(const [l,,r,,height] of m.obstacles){
      if(height===2.36)assert.ok(l<left/width+.1||r>right/width-.1);
    }
    for(const chair of m.seats){
      assert.equal(chair.yaw,0);
      assert.ok(chair.z<6-back+2.7);
      assert.ok(m.obstacles.some(([l,k,r,f,h])=>h===.82&&chair.x>l&&chair.x<r&&chair.z>f&&chair.z-f<.6));
      const aisle=chair.z+1.06;
      go(0,aisle);go(chair.x,aisle);
      assert.ok(canReach(streetPoint(d,p.x,p.z),seats[chair.id]));
      assert.ok(!canReach(streetPoint(d,p.x,6-back+.49),seats[chair.id]));
      go(0,aisle);go(0,1.5);go(0,3.46);
    }
  }
});

function visitShop(kind,id,left,right,back,width=1){
  const d={id,kind,left,right,back,width,length:1,depth:back-.66,x:0,z:0,nx:0,nz:1,angle:0};
  const model=furnish(id,kind,models(kind),d);
  const {roomSurface,streetPoint}=runInNewContext(source+'\n'+readFileSync('collision.js','utf8')+'\n({roomSurface,streetPoint})',{document});
  const room=roomSurface(d,model),p={x:0,z:3.6};
  const go=(x,z)=>{
    room.solve(p,x-p.x,z-p.z);
    assert.ok(Math.hypot(x-p.x,z-p.z)<.01,JSON.stringify({kind,id,x,z,p}));
  };
  const reach=(x,z,seat)=>room.canReach(streetPoint(d,x,z),seat);
  assert.ok(room.seats.length<=30);
  for(const seat of model.seats){
    const approach=Array.from({length:32},(_,i)=>i*Math.PI/16).some(a=>{
      const x=seat.x+1.24*Math.cos(a),z=seat.z+1.24*Math.sin(a);
      return x>model.bounds.minX&&x<model.bounds.maxX&&z>model.bounds.far&&z<5.02&&
        !model.obstacles.some(([l,k,r,f])=>x>l&&x<r&&z>k&&z<f)&&reach(x,z,room.seats[seat.id]);
    });
    assert.ok(approach,kind+' '+id+' no clear approach to seat '+seat.id);
  }
  return {room,model,reach,go};
}

test('staff can work behind the counter while customers pass the till and approach a table',()=>{
  for(const args of [['cafe',4,-11.49,8.87,27.66],['cafe',45,-4.18,4.18,16.44,.836],
                     ['bakery',17,-14.53,11.83,26.66],['bakery',64,-7.8,4.55,24.44,.91]]){
    const {room,go,reach}=visitShop(...args);
    const cafe=args[0]==='cafe',side=cafe||args[1]%2?1:-1;
    const line=side*(cafe?-1.36:-1.15),staff=side*(cafe?-3.91:-3.42);
    go(0,4.36);go(staff,4.36);go(staff,-4.31);go(staff,4.36);
    go(line,4.36);go(line,1.8);go(line,-.45);go(line,-2.59);go(0,-2.59);
    const z=cafe?-2.39:-1.4;
    go(0,z);go(side*1.36,z);
    assert.ok(reach(side*1.36,z,room.seats[cafe?0:1]));
    assert.ok(!reach(side*(cafe?2.56:2.45),cafe?-4.75:-3.61,room.seats[cafe?0:1]));
    go(0,z);go(0,3.6);
  }
});

test('tea screens block seat selection and benches support paired reclining',()=>{
  const {model,room,reach,go}=visitShop('tea',19,-9.18,9.18,27.66);
  const bench=room.seats[0];
  assert.equal(room.seats.find(s=>s.id===bench.bed.other).bed.other,bench.id);
  assert.equal(bench.bed.support,.51);
  const chair=model.seats[2];
  assert.equal(reach(chair.x,-2.63,room.seats[2]),false);
  go(0,-.87);go(-1.38,-.87);
  assert.ok(reach(-1.38,-.87,room.seats[3]));
  go(0,-.87);go(0,-18.1);go(0,3.6);
});

test('both inn rooms have a clear foot aisle, reachable bed and a screened approach',()=>{
  const {room,reach,go}=visitShop('inn',9,-9.18,9.18,27.66);
  for(const bed of room.beds){
    const s=bed.roomSide;
    assert.ok(!reach(s*2.58,.05,bed));
    assert.ok(!reach(0,-4.21,bed));
    go(0,-1.8);go(s*3.42,-1.8);go(s*1.29,-1.8);go(s*1.29,-4.26);
    assert.ok(reach(s*1.29,-4.26,bed));
    go(s*1.29,-1.8);go(0,-1.8);
  }
  go(0,-19.6);go(0,3.6);
});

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

test('deep retail floors reserve the back aisle for merchandise and keep a clear centre path',()=>{
  for(const kind of ['flowers','gifts','toys']){
    const room=furnish(14,kind,models(kind),{back:25.66,depth:25,length:1,width:1,left:-9.68,right:9.68});
    const displays=room.obstacles.filter(([l,k,r,f])=>Math.abs(r-l-1.92)<.001&&Math.abs(f-k-3)<.001);
    assert.ok(displays.length>=6,kind);
    for(const [l,k,r,f] of displays){
      assert.ok(l>1||r< -1);
      assert.ok(!room.seats.some(p=>p.x>l&&p.x<r&&p.z>k&&p.z<f));
    }
    assert.ok(!room.obstacles.some(([l,k,r,f])=>f> -16&&k< -6&&l<.9&&r>-.9));
    assert.ok(room.data.array().every(Number.isFinite));
  }
});

test('apartment stairs reach all ten floors and return via both halves of every landing',()=>{
  const d={id:3,x:-26.34,z:-36.85,nx:1,nz:0,angle:Math.PI/2,span:1.863,recess:.449,
    back:27.66,depth:27,length:1,width:1,left:-14.53,right:11.83,
    levels:[0,...Array.from({length:9},(_,i)=>4.05+i*3.12)]};
  const model=furnish(3,'home',models('home'),d);
  const {roomSurface,walkThrough,roomPoint,streetPoint,canRecline}=runInNewContext(source+'\n'+
    readFileSync('collision.js','utf8')+'\n({roomSurface,walkThrough,roomPoint,streetPoint,canRecline})',{document});
  const room=roomSurface(d,model),camera={inside:d,level:0,base:0,yaw:0,...streetPoint(d,0,3.5)};
  const {doors}=room.tower;
  const peer=(level,x,z)=>({level,base:d.levels[level],...streetPoint(d,x,z)});
  const hall=peer(1,-4.7,-9.4),inside=peer(1,-7,-9.4);
  assert.equal(doors.floors[1].slide.length,3);
  doors.update(.5,hall,[]);
  assert.equal(doors.floors[1].slide[0],0);
  assert.equal(room.canReach(hall,inside),false);
  const closed={...hall,inside:d};
  walkThrough(closed,inside.x-hall.x,inside.z-hall.z,noop,room,true);
  assert.ok(roomPoint(d,closed).x> -5.72,'closed door stops a sprint');
  doors.update(.3,hall,[peer(1,-6,-9.4)]);
  assert.ok(room.canReach(hall,inside));
  assert.equal(canRecline({...hall,inside:d,yaw:-Math.PI},noop,room),false,'no sleeping across a doorway');
  assert.equal(doors.floors[2].slide[0],0);
  assert.equal(doors.floors[1].slide[1],0);
  for(let i=0;i<12;i++)doors.update(.1,hall,[]);
  assert.equal(room.canReach(hall,inside),false);
  assert.equal(room.canReach(peer(1,1.32,-14.9),peer(1,1.32,-16.7)),false);
  const walk=(x,z)=>{
    const target=streetPoint(d,x,z);
    const n=Math.ceil(Math.hypot(target.x-camera.x,target.z-camera.z)/.054)||1;
    for(let i=n;i>0;i--){
      const height=camera.base;
      doors.update(.054/2.6,camera,[]);
      walkThrough(camera,(target.x-camera.x)/i,(target.z-camera.z)/i,noop,room,true);
      assert.ok(Math.abs(camera.base-height)<.04,'abrupt stair height');
    }
    const pos=roomPoint(d,camera);
    assert.ok(Math.hypot(pos.x-x,pos.z-z)<.01,JSON.stringify({pos,x,z}));
  };
  assert.equal(room.beds.length,18);
  const tower=model.tower;
  assert.equal(tower.layouts.length,2);
  assert.notEqual(tower.byLevel[1],tower.byLevel[2]);
  assert.ok(model.data.array().every(Number.isFinite));
  assert.ok(model.lights.array().every(Number.isFinite));
  let mesh=tower.common.meshEnd,light=tower.common.lightEnd;
  for(const layout of tower.layouts){
    assert.equal(layout.mesh,mesh);assert.equal(layout.light,light);
    assert.ok(layout.meshEnd>mesh&&layout.meshEnd%3===0);
    mesh=layout.meshEnd;light=layout.lightEnd;
  }
  assert.equal(mesh,model.data.n/12);assert.equal(light,model.lights.n/8);
  for(const [level,plan] of [model,...tower.layouts].entries()){
    const clear=(x,z,pad=0)=>!plan.obstacles.some(([l,k,r,f])=>x>l+pad&&x<r-pad&&z>k+pad&&z<f-pad);
    const origin=(x,z)=>({level,...streetPoint(d,x,z)});
    const seats=room.seats.filter(p=>(p.level||0)===level);
    assert.equal(seats.length,plan.seats.length);assert.ok(seats.length<=30);
    for(const p of plan.seats){
      const x=p.x+.61*Math.sin(p.yaw),z=p.z-.61*Math.cos(p.yaw);
      assert.ok(clear(x,z,.2),'leg space on floor '+(level+1)+' seat '+p.id);
      const seat=seats[p.id];
      assert.ok(Array.from({length:24},(_,i)=>i*Math.PI/12).some(angle=>{
        const u=p.x+1.21*Math.cos(angle),v=p.z+1.21*Math.sin(angle);
        return clear(u,v)&&room.canReach(origin(u,v),seat);
      }),'no clear approach to seat '+p.id);
    }
    for(const bed of room.beds.filter(p=>p.level===level)){
      const {x,z}=roomPoint(d,bed);
      assert.ok(clear(x+2.54,z)&&room.canReach(origin(x+2.54,z),bed));
      assert.ok(!room.canReach({...origin(x+2.54,z),level:0},bed));
    }
    if(level){
      const chair=seats.find(p=>roomPoint(d,p).x< -11&&roomPoint(d,p).z>3);
      assert.ok(room.canReach(origin(-11.6,2.5),chair));
      assert.ok(!room.canReach(origin(-10.05,3.91),chair),'through the side table');
    }
  }
  assert.equal(new Set([...room.seats,...room.beds].map(p=>p.id)).size,room.seats.length+18);
  walk(7.22,3.5);walk(7.22,-1);
  assert.equal(canRecline(camera,noop,room),false);
  walk(7.22,2.5);assert.equal(camera.base,0);
  for(let i=1;i<=9;i++){
    walk(7.22,2.5);walk(7.22,-3.7);walk(9.65,-3.7);walk(9.65,2.5);
    assert.equal(camera.base,d.levels[i]);
    assert.equal(camera.level,i);
    // Both bedrooms open off the passage. Continue to the screened bath,
    // laundry, kitchen and study without crossing through any furniture.
    walk(-4.7,2.5);
    for(const bed of room.beds.filter(p=>p.level===i)){
      const z=roomPoint(d,bed).z;
      walk(-4.7,z);walk(-11.25,z);walk(-4.7,z);
    }
    walk(-4.7,-14.9);walk(1.32,-14.9);walk(1.32,-16.73);
    walk(-1.65,-16.73);walk(-1.65,-19.19);walk(-1.65,-16.73);
    walk(1.32,-16.73);walk(1.32,-14.9);walk(5.32,-14.9);
    walk(5.32,-18.72);walk(5.32,-14.9);walk(9.84,-14.9);
    walk(9.84,-5.54);walk(4.5,-5.54);walk(4.5,2.5);
    walk(0,2.5);walk(0,-6.95);walk(0,2.5);
  }
  walk(0,2.5);walk(0,4.91);walk(0,2.5);
  for(let i=8;i>=0;i--){
    walk(9.65,2.5);walk(9.65,-3.7);walk(7.22,-3.7);walk(7.22,2.5);
    assert.equal(camera.base,d.levels[i]);assert.equal(camera.level,i);
  }
});
