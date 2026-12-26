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
const {furnish,furniture,propTiles,propBorder,packVertices}=runInNewContext(source+
  '\n({furnish:furnishRoom,furniture,propTiles,propBorder,packVertices})',{document});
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
    assert.deepEqual(Array.from(rear.fronts),[],'solid back walls do not request a street preview');
    camera.z=28;
    const distant=pick(doors,camera,touch,null,3);
    assert.ok(distant.fronts.length);
    assert.equal(distant.detail,null);
    camera.z=62;
    assert.equal(pick(doors,camera,touch,null,3).fronts.length,0);
  }
});

test('the opposite shop stays in view through entry, with no through-view from the back or upper floor',()=>{
  const pick=runInNewContext(readFileSync('main.js','utf8').split('(function(){')[0]+'\nnearbyInteriors');
  for(const [nx,nz] of [[0,1],[1,0],[0,-1],[-1,0]]){
    const d={x:0,z:0,nx,nz,span:1.8,left:-7,right:7,back:22,windows:[[-5,-2],[2,5]]};
    const across={...d,x:54*nx,z:54*nz,nx:-nx,nz:-nz};
    const behind={...across,x:-24*nx,z:-24*nz};
    const doors=[d,behind,across],yaw=Math.atan2(nx,-nz);
    for(const v of [.52,-.02,-1.31,-10]){
      const cam={x:nx*v,z:nz*v,yaw,inside:v<0?d:null};
      const choice=pick(doors,cam,true,d,2);
      assert.deepEqual(Array.from(choice.fronts),[d,across]);
      assert.equal(choice.detail,d);
      assert.equal(choice.door,v<0?null:d);
    }
    assert.deepEqual(Array.from(pick(doors,{inside:d,level:1},true,d,2).fronts),[d]);
  }
});

test('looking diagonally through a recessed window selects the visible bay, even on a two-room device',()=>{
  const pick=runInNewContext(readFileSync('main.js','utf8').split('(function(){')[0]+'\nnearbyInteriors');
  for(const [nx,nz] of [[0,1],[1,0],[0,-1],[-1,0]])for(const side of [-1,1]){
    const at=(u,v)=>({x:u*nz+v*nx,z:-u*nx+v*nz});
    const shop={...at(0,0),nx,nz,span:1.8,recess:.4,left:-8,right:8,back:22,
      windows:[[-4,-2,.4,3,-.55],[2,4,.4,3,-.55]]};
    const opposite=u=>({...shop,...at(u*side,52),nx:-nx,nz:-nz,left:-6,right:6});
    const straight=opposite(0),diagonal=opposite(38),pier=opposite(19);
    const doors=[shop,straight,pier,diagonal],look=at(side*38,57);
    const cam={...at(0,-5),yaw:Math.atan2(look.x,-look.z),inside:shop,fronts:[shop,straight]};
    const result=pick(doors,cam,true,shop,2);
    assert.deepEqual(Array.from(result.fronts),[shop,diagonal]);
    assert.equal(result.detail,shop);
    assert.equal(result.door,null);
    // The intermediate shop fits behind the solid post between door and window.
    assert.ok(!pick(doors,cam,false,shop,3).fronts.includes(pier));
    cam.fronts=result.fronts;
    cam.yaw=Math.atan2(nx,-nz);
    assert.deepEqual(Array.from(pick(doors,cam,true,shop,2).fronts),[shop,straight]);
    for(const depth of [.7,.03,-.03,-.7]){
      Object.assign(cam,at(0,-depth),{inside:depth>0?shop:null,yaw:Math.atan2(look.x,-look.z)});
      const near=pick(doors,cam,true,shop,2);
      assert.deepEqual(Array.from(near.fronts),[shop,diagonal]);
      assert.equal(near.door,depth>0?null:shop);
    }
  }
});

test('a side street keeps its shop through a turn without transferring the door handle',()=>{
  const pick=runInNewContext(readFileSync('main.js','utf8').split('(function(){')[0]+'\nnearbyInteriors');
  for(const [nx,nz] of [[0,1],[0,-1],[-1,0],[1,0]])for(const sign of [-1,1]){
    const at=(u,v)=>({x:u*nz+v*nx,z:-u*nx+v*nz});
    const shop={...at(0,0),nx,nz,left:-6,right:6,back:16,span:1.81,recess:.44,
      windows:[[-4,-2,.5,2.9,-.5]],sideWindows:[[-5,-2,.7,2.8,sign*6.4]]};
    const opposite={...at(24*sign,-3),nx:-nz*sign,nz:nx*sign,left:-7,right:7,back:15,span:1.81};
    const doors=[shop,opposite];
    const yaw=Math.atan2(nz*sign,nx*sign);
    let camera={...at(sign*8,-3),yaw:yaw+Math.PI};
    const side=pick(doors,camera,true,null,2);
    assert.equal(side.detail,shop);
    assert.equal(side.door,null);
    assert.ok(!pick([shop],{...camera,...at(-sign*9,-3)},false,null,2).fronts.length);
    camera={...at(sign*4,-3),inside:shop,yaw};
    assert.deepEqual(Array.from(pick(doors,camera,true,shop,2).fronts),doors);
    camera.yaw+=Math.PI;
    assert.deepEqual(Array.from(pick(doors,camera,true,shop,2).fronts),[shop]);
  }
});

test('empty apartments stay visible across the street and residents only upgrade detail',()=>{
  const {occupiedFloors,nearbyInteriors}=runInNewContext(readFileSync('main.js','utf8').split('(function(){')[0]+
    '\n({occupiedFloors,nearbyInteriors})');
  const {visibleFloors,shopGlazing}=runInNewContext(source+'\n({visibleFloors,shopGlazing})',{document});
  const levels=[0,...Array.from({length:9},(_,i)=>4.05+i*3.12)];
  const d={x:-26,z:-35,nx:1,nz:0,left:-14,right:12,back:27.66,span:1.86,recess:.449,
    levels,upperSide:[-11.46,-.66,-14.459],windows:[],glass:true,top:2.61};
  const cam={x:39,y:1.62,z:-35,yaw:-Math.PI/2};
  const west=[0,0,-1,0,1,0,-1,0,0];
  const mask=(eye,view=west)=>visibleFloors(d,eye,view,1.1,1.88);
  const resident=i=>({x:-28,z:-34,base:levels[i],y:levels[i]+1.62});
  const others=[resident(0),{...resident(1),x:-25},{...resident(4),z:2},{...resident(6),x:-54}];
  assert.equal(occupiedFloors(d,others,cam),0);
  const empty=nearbyInteriors([d],cam,true,null,2);
  assert.equal(empty.detail,null);
  assert.equal(empty.fronts[0],d);
  assert.equal(mask(cam),511);
  assert.equal(mask({...cam,x:-18}),1,'at street height only the first row is in frame');
  assert.equal(mask({...cam,x:-18,y:levels[9]+1.62}),384);
  assert.equal(mask({...cam,x:-15},west.map(n=>-n)),0,'facing away');
  assert.equal(mask({...cam,x:-33}),0,'behind the facade');
  const plaza={x:-33,y:1.62,z:45,yaw:0};
  assert.equal(mask(plaza,[1,0,0,0,1,0,0,0,-1]),511,'plaza facing the corner');
  assert.equal(nearbyInteriors([d],plaza,true,null,2).fronts[0],d);
  const panes=shopGlazing(d).vertices;
  assert.equal(panes.length,(9*2+2)*24);
  for(const [i,y] of levels.slice(1).entries())for(const side of [0,1]){
    const k=48*i+24*side;
    assert.ok(Math.abs(panes[k+1]-y-.59)<1e-5&&Math.abs(panes[k+9]-y-2.66)<1e-5);
    assert.equal(panes[k+3],side*2,'upper glass never slides with the lobby door');
  }
  cam.occupiedFloors=occupiedFloors(d,[...others,resident(9),resident(3),resident(3)].values(),cam);
  assert.equal(cam.occupiedFloors,260);
  assert.equal(mask(cam),511,'other floors do not go dark when a resident arrives');
  const result=nearbyInteriors([d],cam,true,null,2);
  assert.equal(result.detail,d);
  assert.equal(result.door,null);
  assert.equal(occupiedFloors(d,[resident(9)],{...cam,x:78}),0);
  cam.inside=d;cam.y=levels[9]+1.62;
  assert.equal(occupiedFloors(d,[resident(3)],cam),4,'going inside preserves other residents’ lights');
  assert.equal(mask(cam),384);
  cam.y=levels[3]+1.62;
  assert.equal(mask(cam),14);
});

test('apartment previews survive a two-front budget, including through the opposite shop',()=>{
  const pick=runInNewContext(readFileSync('main.js','utf8').split('(function(){')[0]+'\nnearbyInteriors');
  const d={x:-26,z:-35,nx:1,nz:0,left:-14,right:12,span:1.86,levels:[0,4.05]};
  const shop={x:27,z:-35,nx:-1,nz:0,left:-6,right:6,span:1.8,windows:[[-5,-3,.4,2.9,-.51]]};
  const doors=[shop,{...shop,z:-21},{...shop,z:-49},d];
  for(const x of [18,26,28,32]){
    const cam={x,z:-35,yaw:-Math.PI/2,inside:x>27?shop:null};
    const result=pick(doors,cam,true,shop,2);
    assert.deepEqual(Array.from(result.fronts),[shop,d]);
    assert.equal(result.detail,shop);
    assert.equal(result.door,x===26?shop:null);
  }
});

test('side liners leave a clear aperture in both models and a solid opposite wall',()=>{
  for(const side of [-1,1])for(const preview of [true,false]){
    const d={id:45,kind:'cafe',width:.84,length:.88,depth:10.12,back:10.56,
      left:-4.2,right:4.2,sideWindows:[[-3.6,-1.26,.94,2.5,4.54*side]]};
    const g=furnish(d.id,d.kind,preview?null:models(d.kind),d,preview);
    const a=g.data.array();
    function solidAt(x,y,z){
      for(let i=0;i<a.length;i+=36){
        if(Math.abs(a[i]-x)>.001||Math.abs(a[i+3])<.99)continue;
        const covers=(k,v)=>Math.min(a[i+k],a[i+k+12],a[i+k+24])<v&&Math.max(a[i+k],a[i+k+12],a[i+k+24])>v;
        if(covers(1,y)&&covers(2,z))return true;
      }
      return false;
    }
    const z=6-2.4/d.length;
    assert.ok(!solidAt(side*5,1.63,z));
    assert.ok(solidAt(-side*5,1.63,z));
    assert.ok(solidAt(side*5,.77,z)&&solidAt(side*5,2.62,z));
    for(const v of [-3.64,-1.22])assert.ok(solidAt(side*5,1.63,6+v/d.length));
  }
});

test('service wings vary by address and leave display fixtures and seat IDs intact',()=>{
  const {roomPlan,retailPlan}=runInNewContext(source+'\n({roomPlan,retailPlan})',{document});
  for(const kind of ['cafe','bakery']){
    const d={width:1,length:1,depth:19,back:19.66,left:-8,right:8};
    const variants=new Set();
    for(let id=1;id<=12&&variants.size<3;id++){
      const {variant}=roomPlan(kind,id);
      if(variants.has(variant))continue;
      variants.add(variant);
      const preview=furnish(id,kind,null,d,true),model=furnish(id,kind,models(kind),d);
      assert.deepEqual(preview.obstacles,model.obstacles);
      assert.deepEqual(preview.seats.map(s=>s.id),model.seats.map(s=>s.id));
      const end=kind==='cafe'?-3.77:-2.75;
      const wing=model.obstacles.find(([,a,,b])=>Math.abs(b-end-.27)<1e-5&&Math.abs(b-a-1.15)<1e-5);
      assert.equal(!!wing,variant!==2);
      if(wing)for(const b of model.obstacles)if(b!==wing){
        const overlap=i=>Math.min(b[i+2],wing[i+2])-Math.max(b[i],wing[i])-.54;
        assert.ok(Math.min(overlap(0),overlap(1))<.0001,kind+' wing intersects a fixture');
      }
    }
    assert.equal(variants.size,3);
  }
  for(const kind of ['flowers','gifts','toys']){
    const layouts=[30,31,32].map(id=>retailPlan(id,-10,10,5,-21,kind));
    for(const p of layouts)assert.deepEqual(p.seating,layouts[0].seating);
    const positions=layouts.map(p=>p.displays.map(b=>b.x).join(','));
    assert.equal(new Set(positions).size,2);
  }
});

test('rear transoms have solid backing across the entire room in preview and detail',()=>{
  const d={width:.836,length:1,left:-4.18,right:4.18,depth:16,back:16.44,rearWindows:[[-4,-2,2.63],[1.8,3.54,2.63]]};
  for(const preview of [true,false]){
    const room=furnish(46,'gifts',preview?null:models('gifts'),d,preview);
    const data=room.data.array(),extent=[];
    for(let j=0;j<data.length;j+=12){
      if(data[j+5]===1&&data[j+11]===0&&Math.abs(data[j+2]-(6-d.back+.114))<.001)
        extent.push([data[j],data[j+1]]);
    }
    for(const x of [-5,5])for(const y of [0,3.55]){
      assert.ok(extent.some(([u,t])=>Math.abs(x-u)+Math.abs(y-t)<.001),'missing back wall corner');
    }
  }
});

test('shop back walls carry three-dimensional stock rather than repeated landscape prints',()=>{
  const layouts=new Set();
  for(const kind of ['books','toys','gifts','flowers','cafe','tea','bakery']){
    const door={width:1,length:1,back:21.66,depth:21,left:-9.68,right:9.68};
    const model=furnish(18,kind,null,door);
    const vertices=model.data.array(),stock=[];
    for(let j=0;j<vertices.length;j+=12){
      const x=vertices[j],y=vertices[j+1],z=vertices[j+2]+15.66;
      if(z>.19&&z<.46&&y>1.13&&y<2.68&&Math.abs(x)<3.7){
        assert.notEqual(vertices[j+11],-5,kind+' rear wall print');
        stock.push(x,y,z);
      }
    }
    assert.ok(stock.length>80,kind+' rear stock');
    layouts.add(JSON.stringify(stock));
  }
  assert.equal(layouts.size,7);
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

// Collect only the vertices in a local display case. These checks exercise
// the generated triangles, including the reduced street mesh.
function displayMesh(id,kind,preview,layout){
  const door={left:-9.18,right:9.18,back:21.66,depth:21,width:1,length:1,
    windows:[[-5,-1.8,.24,3,-.55],[1.8,5,.24,3,-.55]]};
  const room=furnish(id,kind,null,layout||door,preview);
  const data=room.data.array().subarray(0,room.tower?room.tower.ground*12:room.data.n);
  const mesh=(x,y,z,w,h,d)=>{
    const vertices=[];
    for(let i=0;i<data.length;i+=12){
      if(Math.abs(data[i]-x)>w/2+.00001||Math.abs(data[i+1]-y)>h/2+.00001||
        Math.abs(data[i+2]-z)>d/2+.00001)continue;
      vertices.push({x:data[i],y:data[i+1],z:data[i+2],ny:data[i+4],u:data[i+9],v:data[i+10],material:data[i+11]});
    }
    return vertices;
  };
  // Check an actual upward-facing triangle directly below the sample.
  // A nearby vertex at the same height can belong to the object itself.
  mesh.supports=(x,y,z,top=y)=>{
    for(let i=0;i<data.length;i+=36){
      const t=data[i+1];
      if(data[i+4]<.999||t<y-.0001||t>top+.0001||!near(data[i+13],t)||!near(data[i+25],t))continue;
      const edge=(a,b)=>(data[a]-x)*(data[b+2]-z)-(data[b]-x)*(data[a+2]-z);
      const a=edge(i,i+12),b=edge(i+12,i+24),c=edge(i+24,i);
      if(Math.abs(a+b+c)>1e-8&&(Math.min(a,b,c)>=-1e-7||Math.max(a,b,c)<=1e-7))return true;
    }
    return false;
  };
  return mesh;
}
const near=(a,b)=>Math.abs(a-b)<.0001;

test('terracotta pots sit on their shelves with a real lip, recessed soil and rooted leaves',()=>{
  for(const preview of [true,false]){
    const cafe=displayMesh(4,'cafe',preview),flowers=displayMesh(31,'flowers',preview);
    for(const [mesh,x,y,z,size,poinsettia] of [
      [cafe,3,.831,-3.9,.84,true],[cafe,3.13+2.28*.326,.684,4.995,.836],
      [cafe,3.13-2.28*.326,.684,4.995,.836,true],
      [flowers,2.206,.59,-2.858,1.05],[flowers,-4.304,.715,0,.825,true],
      [flowers,-6.42,.6115,-15.66+.264,.68]
    ]){
      const points=mesh(x,y+.275*size,z,.405*size,.55*size,.405*size);
      const radius=p=>Math.hypot(p.x-x,p.z-z)/size;
      const level=t=>points.filter(p=>near(p.y,y+t*size));
      const foot=level(0).filter(p=>radius(p)>.09&&radius(p)<.12);
      assert.ok(foot.length>=6,'missing planter base');
      for(const s of [-1,1])assert.ok(mesh.supports(x+s*.1*size,y,z),'base overhangs support');
      const rim=level(.206).map(radius);
      assert.ok(Math.max(...rim)-Math.min(...rim)>.015,'rim needs an inside and outside edge');
      assert.ok(level(.185).some(p=>radius(p)<.001&&p.ny>.99),'soil below the lip');
      assert.ok(level(.185).some(p=>radius(p)>.02&&radius(p)<.07),'outer leaves meet soil');
      if(poinsettia){
        assert.ok(level(.53).some(p=>radius(p)<.001),'flower centre');
        assert.ok(level(.473).some(p=>near(radius(p),.011)),'stem meets bracts');
        assert.ok(level(.424).some(p=>radius(p)>.16),'outer bracts');
      }else assert.ok(level(.55).some(p=>radius(p)>.09),'upright shoots retained in preview');
    }
  }
});

test('hanging planters have a closed underside and three stays from the collar to the knot',()=>{
  for(const preview of [true,false]){
    const mesh=displayMesh(31,'flowers',preview);
    for(const s of [-1,1]){
      const x=2.66,z=-2.858+s*.496,y=s>0?2.278:2.137;
      const pot=mesh(x,(y+2.96)/2,z,.54,2.96-y,.54);
      assert.ok(pot.some(p=>near(p.x,x)&&near(p.y,y)&&near(p.z,z)&&p.ny<-.99));
      const distance=(p,u,t,v)=>Math.hypot(p.x-u,p.y-t,p.z-v);
      for(let j=0;j<3;j++){
        const a=j*2*Math.PI/3,dx=Math.cos(a),dz=Math.sin(a);
        const lug=[x+.16*1.222*dx,y+.186*1.222,z+.16*1.222*dz];
        assert.ok(pot.some(p=>near(distance(p,...lug),.013*1.222)),'missing ear on rim');
        assert.ok(pot.some(p=>near(distance(p,...lug),.007*1.222)),'stay misses ear');
        assert.ok(pot.some(p=>near(distance(p,x,2.94,z),.007*1.222)&&
          (p.x-x)*dx+(p.z-z)*dz>.007),'stay misses knot');
      }
    }
  }
});

test('the lobby bouquet and low table flowers keep their stems, open neck and sightline',()=>{
  const layout={left:-14.53,right:11.83,back:27.66,depth:27,width:1,length:1,levels:[0,4.05]};
  for(const preview of [true,false]){
    const mesh=displayMesh(3,'home',preview,layout);
    for(const [x,y,z,h] of [[4.78,1.1225,-.31,.531],[6.8,.83,-12.54,.403]]){
      const points=mesh(x,y+.3,z,.48,.6,.48);
      const r=p=>Math.hypot(p.x-x,p.z-z);
      assert.ok(mesh.supports(x,y,z)&&points.some(p=>near(p.y,y)&&r(p)>.08&&r(p)<.1));
      const rim=points.filter(p=>near(p.y,y+.25)).map(r);
      assert.ok(Math.max(...rim)-Math.min(...rim)>.01,'rolled neck');
      assert.ok(points.some(p=>near(p.y,y+.23)&&r(p)<.001&&p.ny>.99),'recessed water');
      assert.ok(points.some(p=>near(p.y,y+h)&&r(p)<.001),'centre flower');
      assert.ok(points.some(p=>near(p.y,y+h)&&r(p)>.005&&r(p)<.008),'supporting stem');
      for(const s of [-1,1])assert.ok(points.some(p=>p.y>y+.31&&s*(p.z-z)>.16),'outer blooms');
      if(y<1)assert.ok(Math.max(...points.map(p=>p.y))<1.33,'flowers block the opposite seat');
    }
  }
});

test('every guest case is supported by the folding rack in preview and detail',()=>{
  for(const preview of [true,false]){
    const mesh=displayMesh(9,'inn',preview);
    for(const s of [-1,1])for(const row of [0,1]){
      const x=s*3.54,z=-2.48-row*(21.66-6-2.48)/2-.82;
      const rack=mesh(x,.54,z,.59,1.08,1.034);
      for(const end of [-1,1])for(const side of [-1,1]){
        const u=x+side*.235,v=z+end*.404+side*.034;
        assert.ok(mesh.supports(u,0,v),'missing floor under shoe');
        assert.ok(!mesh.supports(u,.003,v,.04),'rug under shoe');
        assert.ok(rack.some(p=>near(p.y,0)&&near(Math.hypot(p.x-u,p.z-v),.043)),'missing shoe');
        assert.ok(rack.some(p=>near(p.z,v+.029)&&near(p.x,u)&&near(p.y,.034)),'leg misses shoe');
        assert.ok(rack.some(p=>near(p.z,v+.029)&&near(p.x,x-side*.235)&&near(p.y,.4745)),'leg misses rail');
        assert.ok(mesh.supports(x+side*.235,.5125,z+end*.26),'rail beneath webbing');
        assert.ok(mesh.supports(x+side*.16,.5275,z+end*.26),'webbing beneath strap');
        assert.ok(rack.some(p=>p.ny<-.99&&near(p.y,.5275)&&side*(p.x-x)>.16&&near(p.z,z+end*.26+.027)),
          'belt must sit on the webbing');
      }
      const grip=rack.filter(p=>Math.abs(p.x-x)<.08&&Math.abs(p.z-z)<.11&&p.y>1);
      assert.ok(grip.some(p=>p.y>1.07)&&grip.some(p=>p.y<1.04),'solid raised grip');
      assert.ok(!rack.some(p=>p.y>1&&p.y<1.027&&Math.abs(p.z-z)<.07),'space for fingers');
    }
  }
});

test('both reception desks support the bell, curved ledger and pencil at the counter surface',()=>{
  const layout={left:-14.53,right:11.83,back:27.66,depth:27,width:1,length:1,levels:[0,4.05]};
  for(const preview of [true,false]){
    for(const [mesh,y,x,z,u,v] of [
      [displayMesh(9,'inn',preview),1.0635,1.65,1,2.675,.9],
      [displayMesh(3,'home',preview,layout),1.1225,2.21,-.22,3.22,-.29]
    ]){
      const bell=mesh(x,y+.095,z,.27,.19,.27);
      const ring=(t,r)=>bell.some(p=>near(p.y,y+t)&&near(Math.hypot(p.x-x,p.z-z),r));
      assert.ok(mesh.supports(x-.12,y,z)&&mesh.supports(x+.12,y,z)&&ring(0,.122),'bell base');
      assert.ok(ring(.09,.103)&&ring(.169,.014)&&ring(.188,0),'dome, stem and button');
      assert.equal(mesh(x+.043,y+.159,z,.038,.016,.04).length,0,'button travel');
      const pages=mesh(u,y+.039,v,.58,.078,.398);
      for(const s of [-1,1]){
        assert.ok(mesh.supports(u+s*.28,y,v)&&pages.some(p=>near(p.x,u+s*.286)&&near(p.y,y)));
        assert.ok(pages.some(p=>near(p.y,y+.073)&&near(p.x,u+s*.131)),'raised paper');
        if(!preview)assert.ok(pages.some(p=>near(p.y,y+.074)&&near(p.x,u+s*.131)&&near(p.z,v-.119)),
          'rule follows the curve of the paper');
      }
      assert.ok(pages.some(p=>near(p.x,u)&&near(p.y,y+.041)),'gutter');
      if(!preview)for(const [a,b] of [[.348,-.142],[.411,.113]]){
        assert.ok(mesh.supports(u+a,y,v+b)&&mesh(u+a,y,v+b,.001,.001,.001).length,'pencil touches desk');
      }
    }
  }
});

test('four inn keys hang from the tops of pegs and clear the board and counter',()=>{
  const x=3.73,y=1.0635,z=.64;
  for(const preview of [true,false]){
    const mesh=displayMesh(9,'inn',preview);
    for(const s of [-1.5,-.5,.5,1.5]){
      const u=x+s*.18,v=z+.112,centre=y+.471;
      const points=mesh(u,centre-.108,v,.191,.32,.096);
      const at=(a,b,c)=>points.some(p=>near(p.x,u+a)&&near(p.y,centre+b)&&near(p.z,v+c));
      assert.ok(mesh.supports(u,y,z)&&mesh.supports(u,y+.044,z),'supported stand');
      assert.ok(at(0,.031,.028)&&at(0,.031,0),'ring bears on peg');
      assert.ok(points.some(p=>p.y<centre-.25&&near(p.z,v+.009)),'numbered fob');
      assert.ok(points.some(p=>p.y<centre-.25&&near(p.z,v-.009)),'fob thickness');
      assert.ok(points.some(p=>p.x>u+.075&&p.y<centre-.19),'bit of brass key');
      assert.equal(mesh(u,centre-.16,z+.078,.19,.21,.036).length,0,'clear of back panel');
      assert.equal(mesh(u,y+.123,v,.19,.15,.05).length,0,'clear of counter base');
    }
  }
});

test('window and table candles retain a foot, wax and a solid flame in the street mesh',()=>{
  for(const preview of [true,false]){
    const books=displayMesh(15,'books',preview),bakery=displayMesh(17,'bakery',preview);
    for(const [mesh,x,y,z,size] of [[books,3.13+2.28*.326,.684,4.995,.86],[bakery,2.45,.832,1.71,.67]]){
      if(mesh===books)assert.ok(mesh.supports(x,y,z),'support beneath the foot');
      const points=mesh(x,y+.22*size,z,.2*size,.44*size,.2*size);
      const radius=p=>Math.hypot(p.x-x,p.z-z)/size;
      assert.ok(points.some(p=>near(p.y,y)&&radius(p)>.07),'foot on support');
      assert.ok(points.some(p=>near(p.y,y+.33*size)&&radius(p)>.032),'wax column');
      const fire=points.filter(p=>p.material===1);
      assert.ok(fire.some(p=>near(p.y,y+.44*size))&&fire.some(p=>radius(p)>.018),'flame volume');
      if(preview){
        assert.ok(fire.every(p=>!p.u&&!p.v),'street flames stay static');
        continue;
      }
      assert.ok(fire.every(p=>p.u===fire[0].u&&p.u>=0&&p.u<=1),'one phase per flame');
      assert.ok(fire.every(p=>near(p.y+p.v,y+.345*size)),'bend around the wick');
      assert.ok(fire.some(p=>near(p.v,0))&&fire.some(p=>p.v<-.05),'fixed root and free tip');
      const rim=points.filter(p=>near(p.y,y+.33*size)).map(radius);
      assert.ok(Math.max(...rim)-Math.min(...rim)>.005,'wax rim has thickness');
      assert.ok(points.some(p=>p.y<y+.33*size&&p.y>y+.3*size&&radius(p)<.01),'recessed wick');
    }
  }
});

test('packed candle animation stays on the wick, including the suspended tapers',()=>{
  const m=furnish(5,'church'),data=m.data.array(),packed=new Int16Array(packVertices(data).buffer);
  const roots=new Set(),phases=new Set();
  for(let i=0;i<data.length;i+=12){
    const j=i/12*14;
    if(packed[j+13]!==4096||packed[j+12]>=0)continue;
    const phase=packed[j+11],height=packed[j+12]/4096;
    assert.ok(phase>=0&&phase<=4096);
    assert.ok(Math.abs(height-data[i+10])<=.5/4096);
    roots.add(phase+':'+(data[i+1]+height).toFixed(2));
    phases.add(phase);
  }
  assert.ok(roots.size>=48,'chandelier candles included');
  assert.ok(phases.size>12,'candles do not sway in unison');
});

test('candle feet meet the mantel, sanctuary platform and altar without crossing the next base',()=>{
  for(const preview of [true,false]){
    const home=displayMesh(3,'home',preview),church=displayMesh(5,'church',preview);
    for(const s of [-1,1]){
      for(const [mesh,x,y,z,spacing,count] of [
        [home,-4.05,1.56,-1.9+s*.68,.22,3],
        [church,s*1.85,.305,-22.26,.31,6],
        [church,s*.98,1.395,-22.54,.28,2]
      ]){
        for(let i=0;i<count;i++){
          const u=x+(mesh===church?s*i*spacing:0),v=z+(mesh===home?s*i*spacing:0);
          const base=mesh(u,y+.021,v,spacing,.042,spacing);
          const radii=base.filter(p=>near(p.y,y)).map(p=>Math.hypot(p.x-u,p.z-v));
          assert.ok(Math.max(...radii)>.048&&Math.max(...radii)<spacing/2,'separate feet on shelf');
        }
      }
    }
  }
});

test('mirrored tills have a supported display, an inclined keypad and outward-facing prices',()=>{
  for(const id of [17,64])for(const preview of [true,false]){
    const mesh=displayMesh(id,'bakery',preview),side=id%2?1:-1;
    const x=-side*2.39,y=1.048,z=-.842;
    const till=mesh(x,y+.26,z,.52,.52,.54);
    assert.ok(till.some(p=>near(p.y,y)&&Math.abs(p.x-x)>.19),'base on counter');
    assert.ok(till.some(p=>p.y>y+.44&&Math.abs(p.z-z)>.17),'display case');
    const stem=till.filter(p=>Math.abs(p.z-z)<.08);
    assert.ok(stem.some(p=>p.y>y+.25&&p.y<y+.32),'display stand');
    const deck=till.filter(p=>side*(p.x-x)<-.01&&p.y>y+.095&&p.y<y+.23);
    assert.ok(deck.some(p=>side*(p.x-x)<-.17&&p.y<y+.15),'low end of key deck');
    assert.ok(deck.some(p=>side*(p.x-x)>-.09&&p.y>y+.18),'high end of key deck');
    if(preview)continue;
    // Read the seven segments in screen space on both sides. The price
    // should read 320 even when the whole register turns round.
    for(const face of [side,-side]){
      const digits=till.filter(p=>p.material===1&&face*(p.x-x-side*.069)>0);
      const lit=new Set();
      for(let i=0;i<digits.length;i+=6){
        const stroke=digits.slice(i,i+6);
        const v=-face*(stroke[0].z+stroke[2].z-2*z)/2;
        const t=(stroke[0].y+stroke[2].y)/2-y;
        lit.add([Math.round(v*1000),Math.round(t*1000)].join());
      }
      for(const [i,pattern] of ['1111001','1101101','1111110'].entries()){
        const segments=[[0,2],[1,1],[1,-1],[0,-2],[-1,-1],[-1,1],[0,0]];
        const actual=segments.map(([a,b])=>Number(lit.has([i*67-41+a*18,390+b*17].join()))).join('');
        assert.equal(actual,pattern,'incorrect or reversed price');
      }
    }
    assert.ok(till.some(p=>side*(p.x-x)<-.04&&p.y>y+.25&&Math.abs(p.z-z)>.08),'receipt');
  }
});

test('the tongs rest on the tray at both jaws and the spring, and the stacked rims meet',()=>{
  for(const id of [17,64])for(const preview of [true,false]){
    const mesh=displayMesh(id,'bakery',preview),side=id%2?1:-1;
    const x=side*(-2.39+.259),y=1.048,z=2.22,top=y+.024;
    const tool=mesh(x,top+.035,z,.285,.07,.48);
    for(const s of [-1,1]){
      const jaw=tool.filter(p=>s*(p.x-x)>.02&&p.z<z-.12);
      assert.ok(jaw.some(p=>near(p.y,top))&&jaw.some(p=>p.y>top+.02),'solid jaw on tray');
    }
    assert.ok(tool.some(p=>p.z>z+.155&&near(p.y,top)),'spring touches tray');
    const stackX=x-side*.518;
    const stack=mesh(stackX,y+.1,z,.5,.2,.644);
    for(let j=1;j<=5;j++){
      const lip=stack.filter(p=>near(p.y,y+j*.04)).map(p=>Math.abs(p.x-stackX));
      assert.ok(lip.some(r=>r>.24)&&lip.some(r=>r>.22&&r<.24),'rim '+j);
    }
  }
});

test('cake shapes are distinct on both bakery counters and the food rests on the trays',()=>{
  for(const id of [17,64])for(const preview of [true,false]){
    const mesh=displayMesh(id,'bakery',preview),side=id%2?1:-1;
    const shapes=new Set();
    for(let j=0;j<3;j++){
      const z=.69+(j-1)*.661;
      for(const row of [0,1]){
        const x=side*(-2.39+.273-row*.53),top=1.048+row*.208+.024;
        const food=mesh(x,top+.14,z,.369,.28,.54);
        assert.ok(food.some(p=>near(p.y,top)),'missing contact with tray');
        assert.ok(food.some(p=>p.y>top+.095),'empty tray');
        if(!row){
          const outline=food.filter(p=>p.y>top+.031).map(p=>Math.round((p.x-x)*1000));
          shapes.add([Math.min(...outline),Math.max(...outline)].join());
        }
      }
    }
    assert.equal(shapes.size,3);
  }
});

test('the French press has a pouring lip, a raised plunger and a grip clear of the beaker',()=>{
  const x=3,y=.831,z=2.432;
  for(const preview of [true,false]){
    const mesh=displayMesh(4,'cafe',preview);
    const press=mesh(x,y+.212,z,.45,.424,.24);
    const at=(u,t)=>press.some(p=>near(p.x,x+u)&&near(p.y,y+t)&&near(p.z,z));
    for(const s of [-1,1]){
      assert.ok(mesh.supports(x+s*.10,.815,z),'table beneath runner');
      assert.ok(mesh.supports(x+s*.10,y,z)&&at(s*.103,0),'foot meets runner');
      assert.ok(at(s*.097,.19),'coffee level');
    }
    assert.ok(at(-.158,.292)&&at(-.148,.292)&&at(-.12,.268),'folded spout with a recess');
    assert.ok(at(.012,.304)&&at(.012,.374)&&at(0,.415),'raised plunger');
    for(const t of [.05,.25]){
      assert.ok(press.some(p=>near(p.x,x+.091)&&near(Math.hypot(p.y-y-t,p.z-z),preview?.016:.014)),
        'handle anchor lies inside a band');
    }
    assert.ok(press.some(p=>p.x>x+.19&&Math.abs(p.z-z)>.01),'solid hand grip');
    assert.equal(mesh(x+.135,y+.147,z,.05,.102,.064).length,0,'hand clearance');
  }
});

test('cups on the warmer and rear shelves rest rim down while served cups retain coffee',()=>{
  for(const preview of [true,false]){
    const mesh=displayMesh(4,'cafe',preview);
    function checkStored(x,y,z,side){
      const points=mesh(x,y+.078,z,.30,.156,.19);
      const ring=(h,r)=>points.some(p=>near(p.y,y+h)&&near(Math.hypot(p.x-x,p.z-z),r));
      assert.ok(ring(0,.084)&&ring(.156,.052),'rim below the smaller foot');
      for(const s of [-1,1])assert.ok(mesh.supports(x,y,z+s*.08),'shelf under rim');
      assert.ok(points.some(p=>(p.x-x)*side>.12&&Math.abs(p.z-z)>.006),'loop handle');
      if(!preview)assert.ok(ring(.148,0)&&ring(.156,.042),'recessed foot ring');
    }
    for(const v of [-1.63,-1.18,-.73])checkStored(-2.686,1.796,v,-1);
    for(const y of [1.23,1.72])for(let i=-3;i<=3;i++)checkStored(i*.329,y,-15.66+.275,i>0?-1:1);
    const x=2.473,z=2.41;
    assert.ok(mesh.supports(x,.815,z),'table beneath cup');
    assert.ok(mesh(x,.815+(preview?.156:.137),z,.001,.001,.001).some(p=>p.ny>.99),'coffee');
    assert.ok(mesh(x+.13,.907,z,.05,.10,.03).some(p=>Math.abs(p.z-z)>.006));
    assert.equal(mesh(x+.095,.907,z,.022,.031,.031).length,0,'finger clearance');
  }
});

test('only hot drinks emit steam, starting on the actual latte or tea surface',()=>{
  const key=(x,y,z)=>[x,y,z].map(t=>t.toFixed(4)).join(',');
  const centres=['latte','tea'].map(name=>{
    const [x,y,w,h]=propTiles[name];
    return [(x+w/2)/1024,(y+h/2)/2048];
  });
  for(const [id,kind] of [[4,'cafe'],[17,'bakery'],[19,'tea'],[3,'home']]){
    const door={left:-9.18,right:9.18,back:21.66,depth:21,width:1,length:1};
    assert.equal(furnish(id,kind,null,door,true).steam,undefined);
    const m=furnish(id,kind,models(kind),door),data=m.data.array(),cups=new Set();
    for(let i=0;i<data.length;i+=12){
      if(data[i+11]!==-8||data[i+4]<.99)continue;
      if(centres.some(([u,v])=>near(data[i+9],u)&&near(data[i+10],v)))
        cups.add(key(data[i],data[i+1],data[i+2]));
    }
    assert.ok(cups.size>0,kind);
    const s=m.steam;
    assert.ok(s.every(Number.isFinite));
    assert.equal(s.length%5,0);
    const sources=new Map();
    for(let i=0;i<s.length;i+=5){
      const base=key(s[i],s[i+1],s[i+2]);
      assert.ok(cups.has(base),'no steam on empty or inverted cups');
      if(!sources.has(base))sources.set(base,new Set());
      sources.get(base).add(s[i+3]+':'+s[i+4]);
      assert.ok(s[i+4]>=0&&s[i+4]<=1);
      // A strip spanning two different anchors must be degenerate.
      if(i&&base!==key(s[i-5],s[i-4],s[i-3])){
        assert.deepEqual(s.slice(i-10,i-5),s.slice(i-5,i));
        assert.deepEqual(s.slice(i,i+5),s.slice(i+5,i+10));
      }
    }
    assert.deepEqual(new Set(sources.keys()),cups,kind);
    for(const edges of sources.values())for(const side of [-2,-1,1,2]){
      assert.ok(edges.has(side+':0')&&edges.has(side+':1'),'both edges reach the tip');
    }
  }
});

test('coffee tins rest on the two shelf types with labels following the front facets',()=>{
  for(const preview of [true,false]){
    const mesh=displayMesh(4,'cafe',preview);
    for(const [x,y,z,r,h,top,rear] of [
      [-4.63,1.4485,3.24,.095,.29,.333,false],[-4.63,1.9285,-3.24,.095,.29,.333,false],
      [0,2.21,-15.66+.263,.103,.257,.283,true]
    ]){
      const tin=mesh(x,y+top/2,z,.23,top,.23);
      const radius=p=>Math.hypot(p.x-x,p.z-z);
      assert.ok(mesh.supports(x,y,z)&&tin.some(p=>near(p.y,y)&&near(radius(p),preview?r:r-.004)));
      assert.ok(tin.some(p=>near(p.y,y+top)&&radius(p)>r),'overhanging lip');
      if(preview)continue;
      for(const t of [-.08,.08]){
        const label=tin.filter(p=>near(p.y,y+h*.52+t));
        assert.equal(label.length,18);
        for(let i=-3;i<=3;i++){
          const a=i*Math.PI/10;
          const dx=(rear?Math.sin(a):Math.cos(a)),dz=(rear?Math.cos(a):-Math.sin(a));
          assert.ok(label.some(p=>near(p.x,x+dx*(r+.001))&&near(p.z,z+dz*(r+.001))),
            'paper follows every facet one millimetre above the metal');
          assert.ok(tin.some(p=>near(p.x,x+dx*r)&&near(p.z,z+dz*r)),'matching wall facet below the label');
        }
      }
    }
  }
});

test('the baked sheets have separate mip gutters, colour, tangent normals and polish',async()=>{
  const {default:sharp}=await import('sharp');
  const file=readFileSync(new URL('./decor/props.webp',import.meta.url));
  const {data,info}=await sharp(file).raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[1024,2048,3]);
  const pixels=new Uint8Array(1024*1024);
  for(const [name,[x,y,w,h]] of Object.entries(propTiles)){
    assert.ok(x>=0&&x+w<=1024&&y>=0&&y+h<=1024,name);
    assert.ok(w>2*propBorder&&h>2*propBorder,name);
    let lo=255,hi=0,slope=0,gloss=0;
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
      const k=i+1024*j;
      if(pixels[k]++)assert.fail('overlapping island '+name);
      const n=3*(k+1024*1024);
      lo=Math.min(lo,data[3*k]);hi=Math.max(hi,data[3*k]);
      slope=Math.max(slope,Math.abs(data[n]-128),Math.abs(data[n+1]-128));
      gloss+=data[n+2];
    }
    assert.ok(hi>lo&&gloss>0,'missing material '+name);
    if(['ironware','china','chased','cinnamon','leaf','strap'].includes(name))
      assert.ok(slope>=8,'flat normal map '+name);
  }
});

test('every prop island is used, stays in bounds after packing and is absent from street meshes',()=>{
  const layout={left:-9.18,right:9.18,back:21.66,depth:21,width:1,length:1,
    windows:[[-5,-1.8,.24,3,-.55],[1.8,5,.24,3,-.55]]};
  const islands=Object.entries(propTiles).map(([name,[x,y,w,h]])=>({name,x,y,w,h})),used=new Set();
  for(const [id,kind] of [[4,'cafe'],[9,'inn'],[19,'tea'],[17,'bakery'],[31,'flowers']]){
    const preview=furnish(id,kind,null,layout,true);
    assert.ok(!preview.hasProps);
    for(let i=11;i<preview.data.n;i+=12)if(preview.data.data[i]<-7.5)assert.fail('prop in preview');
    const room=furnish(id,kind,null,layout);
    const data=room.data.array(),packed=new Int16Array(packVertices(data).buffer);
    let count=0;
    for(let j=0;j<data.length;j+=36){
      if(data[j+11]>=-7.5)continue;
      count++;
      const start=j/12*14,mode=data[j+11];
      const u=k=>packed[start+11+k*14]/4,v=k=>packed[start+12+k*14]/2;
      const island=islands.find(({x,y,w,h})=>u(0)>x&&u(0)<x+w&&v(0)>y&&v(0)<y+h);
      if(!island)assert.fail('unmapped prop in '+kind);
      const {name,x,y,w,h}=island;
      used.add(name);
      for(let k=0;k<3;k++){
        const i=j+k*12;
        if(mode!==packed[start+13+k*14]/4096||![-7.75,-8].includes(mode))assert.fail('material tag overflow '+name);
        if(Math.abs(Math.hypot(data[i+3],data[i+4],data[i+5])-1)>.0001)assert.fail('non-unit normal '+name);
        if(Math.min(u(k)-x,v(k)-y,x+w-u(k),y+h-v(k))<propBorder-.25)assert.fail('UV outside '+name);
      }
      const area=(u(1)-u(0))*(v(2)-v(0))-(v(1)-v(0))*(u(2)-u(0));
      if(!area)assert.fail('collapsed tangent frame '+name+' in '+kind+' at '+j);
    }
    assert.equal(!!room.hasProps,count>0);
  }
  assert.deepEqual(Object.keys(propTiles).filter(key=>!used.has(key)),[]);
});

test('the espresso groups leave clearance above the cups on the staff side',()=>{
  for(const preview of [true,false]){
    const mesh=displayMesh(4,'cafe',preview);
    for(const v of [-1.63,-1.18,-.73]){
      const x=-2.72-.324;
      const cup=mesh(x,1.281,v,.28,.154,.26);
      assert.ok(cup.some(p=>near(p.y,1.204))&&cup.some(p=>p.y>1.35));
      assert.ok(mesh.supports(x,1.204,v),'drip tray beneath cup');
      assert.ok(cup.some(p=>near(p.y,1.238)&&near(p.x,x)&&near(p.z,v)),'empty bowl under spout');
      assert.ok(cup.some(p=>p.x<x-.118),'handle faces the barista');
      assert.equal(mesh(x,1.341,v,.09,.022,.09).length,0,'no foam under spout');
      assert.equal(mesh(x,1.372,v,.155,.019,.155).length,0,'spout intersects cup');
      const filter=mesh(x,1.49,v,.236,.135,.23);
      assert.ok(filter.some(p=>near(p.y,1.429))&&filter.some(p=>p.y>1.53));
    }
  }
});

test('the kettle stands on its tray with a recessed mouth and a raised handle',()=>{
  for(const preview of [true,false]){
    const mesh=displayMesh(19,'tea',preview),x=-2.86,z=.42,y=.669;
    const kettle=mesh(x,y+.22,z,.57,.44,.44);
    assert.ok(kettle.some(p=>near(p.y,y)&&Math.abs(p.x-x)<.1));
    assert.ok(kettle.some(p=>p.y>y+.40&&near(p.z,z)));
    const bore=mesh(x+.206,y+.188,z,.001,.001,.001);
    assert.ok(bore.length>=5);
    assert.equal(mesh(x,y+.327,z,.1,.048,.1).length,0,'no gap below the grip');
  }
});

test('book jackets use all five atlas slots, clear of the sign and light map, facing both aisles',()=>{
  for(const id of [15,16])for(const preview of [true,false]){
    const mesh=displayMesh(id,'books',preview);
    const x=id%2?2.46:-2.46;
    for(const s of [-1,1]){
      const jackets=mesh(x+s*.14,1.109,.12,.09,.45,2.31).filter(p=>p.material===-5);
      assert.equal(jackets.length,30);
      assert.ok(jackets.every(p=>p.v>320/1024&&p.v<.5&&p.u>0&&p.u<1));
      assert.equal(new Set(jackets.map(p=>Math.floor(p.u*1024/204))).size,5);
      for(let i=0;i<jackets.length;i+=6){
        const book=jackets.slice(i,i+6);
        const bottom=book.find(p=>near(p.y,.884)),top=book.find(p=>near(p.y,1.334));
        assert.ok(bottom&&top&&s*(bottom.x-top.x)>0,'heel on shelf, top against divider');
      }
    }
    const window=mesh(3.13,1.16,5.325-.33,.4,.48,.2).filter(p=>p.material===-5);
    assert.equal(window.length,12);
    assert.equal(new Set(window.map(p=>p.z)).size,2);
  }
});

test('both ends of the suspended hull connect to a crossbar under the central rail',()=>{
  for(const preview of [true,false]){
    const mesh=displayMesh(20,'toys',preview),x=-2.66,z=-2.858;
    const crossbar=mesh(x,3.035,z,1,.048,.08);
    for(const s of [-1,1]){
      const line=mesh(x+s*.443,2.672,z,.022,.74,.022);
      const high=Math.max(...line.map(p=>p.y)),low=Math.min(...line.map(p=>p.y));
      assert.ok(crossbar.some(p=>s*(p.x-x)>.452&&p.y>high));
      assert.ok(crossbar.some(p=>s*(p.x-x)>.452&&p.y<high));
      assert.ok(low<=2.05+.263&&low>=2.05+.249,'suspension reaches the deck');
    }
  }
});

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

test('an occupied, hidden or behind-the-player bed never claims the interaction hint',()=>{
  const pick=runInNewContext(readFileSync('main.js','utf8').split('(function(){')[0]+'\nbedInReach');
  const bed={x:0,z:0,yaw:Math.PI,id:30};
  const room={beds:[bed],canReach:()=>true};
  const eye={inside:{},x:-1.3,z:1.44,yaw:Math.PI/2,pitch:0};
  assert.equal(pick(eye,room,()=>false),bed);
  assert.equal(pick(eye,room,()=>true),undefined);
  eye.yaw*=-1;
  assert.equal(pick(eye,room,()=>false),undefined);
  assert.equal(pick(eye,room,()=>false,false),bed);
  room.canReach=()=>false;
  assert.equal(pick(eye,room,()=>false,false),undefined);
});

test('inn corridors keep every room private with a clear turn to the bed and bathroom',()=>{
  const {walkThrough,roomPoint}=runInNewContext(source+'\n'+readFileSync('collision.js','utf8')+'\n({walkThrough,roomPoint})',{document});
  for(const dims of [[9,-9.18,9.18,27.66],[25,-9.68,9.68,25.66],[63,-13.001,9.195,23.544],[99,-11.749,11.749,28.204]]){
    const {room,model,reach,go}=visitShop('inn',...dims),d=room.door;
    const pitch=(d.back-6-2.48)/2;
    assert.equal(room.beds.length,4);
    assert.equal(new Set([...room.beds,...room.seats].map(s=>s.id)).size,room.beds.length+room.seats.length);
    const doors=room.doors,slides=doors.floors[0].slide;
    assert.equal(slides.length,8);
    const mesh=model.data.array(),bytes=new Int16Array(packVertices(mesh).buffer);
    const markers=new Set();
    for(let k=0;k<mesh.length;k+=12)if(mesh[k+11]===0&&Math.abs(mesh[k+10])>1.5){
      const code=mesh[k+10];
      assert.equal(bytes[k/12*14+12]/4096,code);
      markers.add(code);
    }
    assert.equal(markers.size,16);
    const p={x:0,z:-8,inside:d,level:0,base:0},walk=(x,z)=>{
      z-=6;
      walkThrough(p,x-p.x,z-p.z,null,room,false);
      assert.ok(Math.hypot(p.x-x,p.z-z)<.01,JSON.stringify([d.id,x,z,p.x,p.z]));
    };
    const tick=(n=8)=>{for(let j=0;j<n;j++)doors.update(.05,p,[])};
    go(0,model.bounds.far+.14);go(0,3.6);
    for(const [i,bed] of room.beds.entries()){
      const s=bed.roomSide,near=-2.48-Math.floor(i/2)*pitch,far=near-pitch;
      const entry=near-1.94,bath=far+3.15,turn=(bath+near-2.935)/2;
      const {x,z}=roomPoint(d,bed);
      assert.ok(!reach(s*2.58,.05,bed)&&!reach(0,entry,bed));
      walk(0,entry);tick(28);
      assert.ok(slides.every(v=>!v),'passing in the hall must not open a room');
      walkThrough(p,s*2.56,0,null,room,false);
      assert.ok(Math.abs(p.x)<1.1,'closed door');
      tick();
      assert.ok(slides[2*i]>.85);
      assert.ok(!reach(0,entry,bed),'wardrobe screens the pillows');
      walk(s*2.61,entry);walk(s*2.61,turn);
      walk(s*3.16,turn);walk(s*3.16,bath+.46);tick();
      assert.ok(slides[2*i+1]>.85);
      walk(s*3.16,bath-.61);tick(26);
      assert.equal(slides[2*i],0);
      walk(s*3.16,turn);walk(x,turn);walk(x,z+2.28);
      walk(x-s*1.34,z+2.28);walk(x-s*1.34,z);
      assert.ok(reach(x-s*1.34,z,bed));
      walk(x-s*1.34,z+2.28);walk(s*2.61,turn);walk(s*2.61,entry);
      walk(s*1.99,entry);tick();walk(0,entry);
    }
  }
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

test('retail displays fit real panes, leave both sides of the till open and agree with previews',()=>{
  const {roomSurface,streetPoint}=runInNewContext(source+'\n'+readFileSync('collision.js','utf8')+
    '\n({roomSurface,streetPoint})',{document});
  for(const [id,kind,left,right,back,width,length,pane,sill] of [
    [8,'toys',-8.18,8.18,21.66,1,1,[1.8,5],.24],
    [31,'flowers',-12.18,12.18,11.44,1,11.44/12,[1.9,5.2],.415],
    [46,'gifts',-4.18,4.18,16.44,.836,1,[2.1,3.9],.94],
    [49,'toys',-13.18,9.33,27,1,1,[2.7,5],.94],
    [14,'gifts',-9.68,9.68,25.66,1,1,[3.41,8.99],.33],
  ]){
    const [a,b]=pane,windows=[[a,b,sill,3,-.42],[-b,-a,sill,3,-.42]];
    const d={id,kind,left,right,back,depth:back-.66,width,length,windows,x:0,z:0,nx:1,nz:0,angle:Math.PI/2};
    const m=furnish(id,kind,models(kind),d),quick=furnish(id,kind,null,d,true);
    assert.deepEqual(m.obstacles,quick.obstacles);
    assert.deepEqual(m.seats.map(s=>[s.id,s.x,s.z,s.yaw]),quick.seats.map(s=>[s.id,s.x,s.z,s.yaw]));
    assert.ok(quick.data.n<m.data.n/2);
    assert.ok(quick.data.array().every(Number.isFinite)&&m.lights.array().every(Number.isFinite));
    // Obstacles carry 27 cm of solver padding on each edge.
    const cases=m.obstacles.filter(([,k,,f])=>k>4&&Math.abs(f-k-.54-.635)<.001);
    assert.equal(cases.length,2);
    for(const [l,k,r,f] of cases){
      assert.ok(windows.some(([lo,hi])=>(l+.27)*width>lo&&(r-.27)*width<hi));
      assert.ok(f-.27<6-.66/length);
      const vertices=m.data.array(),top=Math.max(.59,sill+.05);
      let supported=false;
      for(let j=0;j<vertices.length;j+=12){
        if(Math.abs(vertices[j]-l-.27)<.001&&Math.abs(vertices[j+2]-k-.27)<.001&&
          Math.abs(vertices[j+1]-top)<.001){supported=true;break}
      }
      assert.ok(supported,'plinth meets the window sill');
    }
    for(const [i,[l,k,r,f,h]] of m.obstacles.entries())for(const [a,b,c,e,t] of m.obstacles.slice(0,i)){
      if(h===2.96||t===2.96)continue; // Parcels tuck under the tree.
      assert.ok(Math.min(r,c)-Math.max(l,a)<.541||Math.min(f,e)-Math.max(k,b)<.541,
        id+' mixed footprints '+[l,k,r,f]+' / '+[a,b,c,e]);
    }
    const room=roomSurface(d,m),p={x:0,z:3.934},side=id%2?1:-1;
    const go=(x,z)=>{
      room.solve(p,x-p.x,z-p.z);
      assert.ok(Math.hypot(x-p.x,z-p.z)<.001,JSON.stringify({id,x,z,p}));
    };
    for(const x of [-side*3.32,-side*1.08]){
      go(x,3.934);go(x,-4.53);go(0,-4.53);go(0,3.934);
    }
    go(0,6-back/length+3.42);go(0,3.934);
    const seat=room.seats[0],from=(x,z)=>streetPoint(d,x,z);
    assert.ok(!room.canReach(from(side*2.66,.51),seat),'cannot sit through the demonstration table');
    assert.ok(room.canReach(from(side*1.12,2.78),seat));
  }
});

test('retail stock meets the display tops and both rail lights stay over the feature',()=>{
  const cases=[
    [8,'toys',-8.18,8.18,21.66,.69,9],
    [20,'toys',-10.18,7.18,21.66,.69,6],
    [18,'gifts',-11.35,8.01,21.66,.78,9],
    [14,'gifts',-9.68,9.68,25.66,.78,11],
    [31,'flowers',-12.18,12.18,11.44,.59,3],
    [66,'flowers',-12.18,12.18,11.44,.59,3],
    [69,'flowers',-4.18,4.18,23.44,.59,3],
  ];
  for(const [id,kind,left,right,back,displayTop,count] of cases)for(const preview of [false,true]){
    const depth=back-(id<28?.66:.44);
    const d={id,kind,left,right,back,depth,width:Math.min(1,right/5),length:Math.min(1,back/12),
      windows:[[1.9,5.2,.415,3,-.42],[-5.2,-1.9,.415,3,-.42]],rearWindows:[]};
    const model=furnish(id,kind,preview?null:models(kind),d,preview),vertices=model.data.array();
    const near=(a,b)=>Math.abs(a-b)<.0001;
    function supported([l,k,r,f],y){
      const corners=new Set();
      let stock=false;
      for(let i=0;i<vertices.length;i+=36){
        for(let j=i;j<i+36;j+=12){
          const x=vertices[j],z=vertices[j+2];
          if(!near(vertices[j+1],y))continue;
          if(vertices[j+4]>.99&&(near(x,l+.27)||near(x,r-.27))&&(near(z,k+.27)||near(z,f-.27)))
            corners.add(x+','+z);
          // A vertical or sloped face rises from the top, inside its trim.
          if(x>l+.3&&x<r-.3&&z>k+.3&&z<f-.3&&
             Math.max(vertices[i+1],vertices[i+13],vertices[i+25])>y+.01)stock=true;
        }
        if(stock&&corners.size===4)return;
      }
      assert.fail(JSON.stringify({id,preview,l,k,y,corners:corners.size,stock}));
    }
    const stands=model.obstacles.filter(([l,k,r,f])=>near(r-l,1.38+.54)&&near(f-k,2.46+.54));
    assert.equal(stands.length,count,kind+' display stands');
    for(const stand of stands)supported(stand,displayTop);
    const panes=model.obstacles.filter(([,k,,f])=>k>4&&near(f-k,.635+.54));
    assert.equal(panes.length,2,kind+' window displays');
    for(const pane of panes)supported(pane,.59);
    const side=id%2?1:-1,fx=side*2.66,fz=-2.858;
    const lights=model.lights.array();
    let featureBulbs=0;
    for(let i=0;i<lights.length;i+=8){
      if(Math.abs(lights[i]-fx)<.01&&Math.abs(lights[i+1]-2.847)<.01&&
         Math.abs(Math.abs(lights[i+2]-fz)-1.092)<.01)featureBulbs++;
    }
    assert.equal(featureBulbs,2,kind+' feature rail bulbs');
    for(const sign of [-1,1]){
      let attached=false;
      for(let j=0;j<vertices.length;j+=12){
        if(near(vertices[j+1],3.55)&&Math.abs(vertices[j]-fx)<.025&&
           Math.abs(vertices[j+2]-fz-sign*.962)<.025){attached=true;break}
      }
      assert.ok(attached,kind+' rail suspension missing');
    }
  }
});

test('branches with the same orientation change their window silhouettes in preview and detail',()=>{
  const door={left:-8.18,right:8.18,back:21.66,depth:21,width:1,length:1,
    windows:[[-5,-1.8,.24,3,-.55],[1.8,5,.24,3,-.55]]};
  for(const [kind,a,b] of [['toys',8,20],['gifts',18,14],['flowers',31,75]]){
    for(const preview of [true,false]){
      const shapes=[a,b].map(id=>{
        const m=furnish(id,kind,preview?null:models(kind),door,preview);
        const v=m.data.array(),shape=[];
        for(let i=0;i<v.length;i+=12){
          const x=v[i],y=v[i+1],z=v[i+2];
          if(x>2&&x<4.3&&z>4.59&&z<5.21&&y>.59&&y<1.54)shape.push(x,y,z);
        }
        assert.ok(shape.length>100,kind+' empty window');
        return shape;
      });
      assert.notDeepEqual(shapes[0],shapes[1],kind+' duplicate collection');
    }
  }
});

test('no shop furniture protrudes into a missing or narrow display pane',()=>{
  const {windowBay}=runInNewContext(source+'\n({windowBay})',{document});
  const door={width:1,windows:[[1.2,2.61,.32,2.8,-.5],[-4.66,-2.25,.31,3,-.5]]};
  assert.equal(windowBay(door,-5,5,5.4,1),undefined);
  assert.ok(windowBay(door,-5,5,5.4,-1));
  assert.equal(windowBay(null,-5,5,5.4,-1),undefined);
});

test('apartment stairs reach all ten floors and return via both halves of every landing',()=>{
  const d={id:3,x:-26.34,z:-36.85,nx:1,nz:0,angle:Math.PI/2,span:1.863,recess:.449,
    back:27.66,depth:27,length:1,width:1,left:-14.53,right:11.83,
    levels:[0,...Array.from({length:9},(_,i)=>4.05+i*3.12)],upperSide:[-11.46,-.66,-14.989]};
  const model=furnish(3,'home',models('home'),d);
  const preview=furnish(3,'home',null,d,true);
  assert.ok(preview.preview&&!preview.decor&&preview.data.n<model.data.n/2);
  assert.ok(preview.data.array().every(Number.isFinite)&&preview.lights.array().every(Number.isFinite));
  assert.deepEqual(preview.tower.byLevel,model.tower.byLevel);
  for(const [i,layout] of preview.tower.layouts.entries()){
    const seats=p=>p.seats.filter(s=>s.z> -4).map(s=>[s.x,s.z,s.yaw]);
    assert.deepEqual(seats(layout),seats(model.tower.layouts[i]));
    assert.ok(layout.lightEnd>layout.light&&layout.meshEnd>layout.mesh);
    assert.equal(layout.beds.length,0);
  }
  assert.ok(model.tower.ground<model.tower.lobbyEnd&&model.tower.lobbyEnd<model.tower.common.mesh);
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
  assert.equal(tower.layouts.length,4);
  assert.deepEqual(Array.from(tower.byLevel),[null,0,1,2,3,0,1,2,3,0]);
  assert.deepEqual(Array.from(tower.layouts,p=>p.seats.length),[16,15,16,15]);
  const study=(plan,x,z)=>plan.obstacles.some(([l,k,r,f])=>x>l&&x<r&&z>k&&z<f);
  assert.deepEqual(Array.from(tower.layouts,p=>[
    study(p,3.5,-9.6),study(p,-1.25,-7.1),study(p,1.09,-5.9)
  ]),[[true,false,true],[false,false,true],[true,false,false],[false,true,false]]);
  assert.equal(new Set(tower.layouts.map(p=>p.beds.map(b=>b.z).join(','))).size,4);
  for(let i=1;i<d.levels.length;i++){
    const ids=room.seats.filter(p=>p.level===i).map(p=>p.id);
    assert.deepEqual(Array.from(ids),Array.from({length:i%2?16:15},(_,k)=>8192+i*32+k));
    assert.deepEqual(Array.from(room.beds.filter(p=>p.level===i),p=>p.id),[8192+i*32+30,8192+i*32+31]);
    assert.equal(room.props[i].some(p=>p.type==='record'),tower.byLevel[i]===1);
    assert.ok(room.props[i].every(p=>p.level===i&&p.y>d.levels[i]&&p.y<d.levels[i]+2.89));
  }
  // Each slab has exactly one walkable skin and one ceiling. Count only
  // horizontal faces larger than a square metre, ignoring trim and treads.
  const v=model.data.array(),decks=new Map();
  for(let j=tower.ground*12;j<tower.common.mesh*12;j+=36){
    if(Math.abs(v[j+4])!==1||v[j+1]!==v[j+13]||v[j+1]!==v[j+25])continue;
    const area=Math.abs((v[j+12]-v[j])*(v[j+26]-v[j+2])-(v[j+24]-v[j])*(v[j+14]-v[j+2]))*.5;
    if(area<1)continue;
    const h=Math.round(v[j+1]*1000);
    if(v[j+4]<0&&d.levels.some(y=>Math.round(y*1000)===h))continue; // wall foot
    decks.set(h,(decks.get(h)||0)+area);
  }
  const q=tower.stairs,area=(d.right-d.left)*(d.depth-.015)-(q.right-q.left)*(q.start-q.end);
  for(const y of [3.55,...d.levels.slice(1),...d.levels.slice(1,-1).map(y=>y+2.89)]){
    const measured=decks.get(Math.round(y*1000));
    assert.ok(Math.abs(measured-area)<.001,'single slab skin at '+y+' measured '+measured+' vs '+area);
  }
  // In the fully open pose both leaves (including their pulls) fit behind
  // the split jamb, without projection into the corridor or the opening.
  const tags=new Set();
  for(let j=tower.common.mesh*12;j<tower.common.meshEnd*12;j+=12){
    if(v[j+11]!==0||Math.abs(v[j+10])<1.5)continue;
    const tag=v[j+10],door=tower.doors[Math.abs(tag)-2];
    tags.add(tag);
    assert.equal(v[j+9],Number(door.side));
    const dx=v[j]-door.x,dz=v[j+2]-door.z;
    assert.ok(Math.abs(door.side?dx:dz)<.066);
    assert.ok((door.side?dz:dx)*Math.sign(tag)+.86>.837);
  }
  assert.equal(tags.size,6);
  assert.notEqual(tower.byLevel[1],tower.byLevel[2]);
  assert.ok(model.data.array().every(Number.isFinite));
  assert.ok(model.lights.array().every(Number.isFinite));
  let mesh=tower.common.meshEnd,light=tower.common.lightEnd,steam=tower.common.steamEnd;
  assert.ok(tower.common.steam>0&&steam>tower.common.steam,'lobby and shared upper floor cups');
  for(const layout of tower.layouts){
    assert.equal(layout.mesh,mesh);assert.equal(layout.light,light);
    assert.equal(layout.steam,steam);
    assert.ok(layout.steamEnd>steam);
    steam=layout.steamEnd;
    assert.ok(layout.meshEnd>mesh&&layout.meshEnd%3===0);
    mesh=layout.meshEnd;light=layout.lightEnd;
  }
  assert.equal(mesh,model.data.n/12);assert.equal(light,model.lights.n/8);
  assert.equal(steam,model.steam.length/5);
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

test('prop focus respects partitions, storeys, distance and seated actions',()=>{
  const {roomSurface,focusedProp}=runInNewContext(source+'\n'+readFileSync('collision.js','utf8')+
    '\n({roomSurface,focusedProp})',{document});
  const d={id:4,kind:'cafe',x:0,z:0,nx:0,nz:1,width:1,length:1,angle:0};
  const model={seats:[],obstacles:[],props:[{type:'book',x:0,y:.82,z:4}]};
  const room=roomSurface(d,model);
  const eye={inside:d,x:0,y:1.62,z:-1,pitch:Math.atan2(-.8,1),yaw:0};
  assert.equal(focusedProp(eye,room)?.type,'book');
  for(const change of [{level:1},{flight:0},{pitch:0},{yaw:1},{seat:0},{inside:null},{z:0}])
    assert.equal(focusedProp({...eye,...change},room),undefined);
  model.obstacles.push([-.67,3.33,.67,4.67]);
  assert.ok(focusedProp(eye,room),'target resting on its table');
  model.obstacles.push([-.7,4.31,.7,4.91]);
  assert.equal(focusedProp(eye,room),undefined,'wall in front of the table');
});

test('only detailed rooms offer readable objects and the church keeps its aisles',()=>{
  for(const [id,kind,types] of [[4,'cafe',['coffee']],[15,'books',['book']],[19,'tea',['tea','pot']],
    [17,'bakery',['cake']],[5,'church',['candle']]]){
    const preview=furnish(id,kind,null,undefined,true),room=furnish(id,kind);
    assert.equal(preview.props.length,0);
    for(const type of types)assert.ok(room.props.some(p=>p.type===type),kind+' '+type);
    assert.ok(room.props.every(p=>Number.isFinite(p.x+p.y+p.z)));
    if(kind!=='church')continue;
    assert.equal(room.seats.length,32);
    assert.equal(room.props.length,16,'no suspended tapers within reach');
    for(const x of [0,-6.5,6.5])for(let z=3;z>=-21;z-=.125)
      assert.ok(!room.obstacles.some(([l,k,r,f])=>x>l&&x<r&&z>k&&z<f),'aisle at '+x+' '+z);
    assert.ok(room.data.n/36<65000);
  }
});

test('the two toy shops expose reachable interactive models without changing the aisle',()=>{
  const {roomSurface,streetPoint,focusedProp}=runInNewContext(source+'\n'+
    readFileSync('collision.js','utf8')+'\n({roomSurface,streetPoint,focusedProp})',{document});
  for(const [id,left,right,type] of [[8,-8.18,8.18,'train'],[20,-10.18,7.18,'sail']]){
    const nx=id===8?1:-1;
    const d={id,kind:'toys',x:-26.34*nx,z:id===8?-83.3:-123.5,nx,nz:0,angle:nx*Math.PI/2,left,right,back:21.66,depth:21,
      width:1,length:1,windows:[[1.9,5.2,.415,3,-.42],[-5.2,-1.9,.415,3,-.42]],rearWindows:[]};
    const preview=furnish(id,'toys',null,d,true),model=furnish(id,'toys',models('toys'),d);
    assert.equal(preview.props.length,0,'preview must not expose the interaction');
    assert.equal(model.props.length,1);
    assert.equal(model.props[0].type,type);
    const local=model.props[0],room=roomSurface(d,model),prop=room.props[0][0];
    // Anchor on the engine's red cab, not the middle carriage, or on the
    // middle boat's mast. Both must actually meet their brass socket.
    const [x,y,z]=id===8?[2.17,1.4675,.605]:[2.20922,1.75264,.004];
    assert.ok(near(local.x,x)&&near(local.y,y)&&near(local.z,z));
    const vertices=model.data.array();
    let mounted=false;
    for(let i=0;i<vertices.length;i+=12){
      if(near(vertices[i+1],y)&&Math.hypot(vertices[i]-x,vertices[i+2]-z)<.032){
        mounted=true;break;
      }
    }
    assert.ok(mounted,'missing mount for '+type);
    assert.deepEqual(model.obstacles,preview.obstacles,'the prop adds no blocking footprint');
    const approach=streetPoint(d,1,local.z),dx=prop.x-approach.x,dz=prop.z-approach.z;
    const eye={inside:d,x:approach.x,y:1.62,z:approach.z,
      yaw:Math.atan2(dx,-dz),pitch:Math.atan2(prop.y-1.62,Math.hypot(dx,dz))};
    assert.equal(room.canInspect(eye,prop),true,'the aisle has a clear approach');
    assert.equal(focusedProp(eye,room)?.type,type,'the operation is focusable from the aisle');
    assert.equal(room.seats.some(s=>Math.hypot(s.x-prop.x,s.z-prop.z)<.8),false,
      'the prop does not steal a seat position');
  }
  for(const id of [49,85])assert.equal(furnish(id,'toys').props.length,0,'display-only branch '+id);
});

test('the key and vane turn on their mounts and settle identically with reduced motion',()=>{
  const {World,drawOperatedProp}=runInNewContext(source+'\n'+
    readFileSync('main.js','utf8').split('(function(){')[0]+'\n({World,drawOperatedProp})',{document});
  for(const type of ['train','sail']){
    const door={nx:type==='train'?1:-1,nz:0,width:1,length:1};
    const prop=Object.freeze({type,x:24.5,y:1.5,z:-83});
    const g=World.movingObjects(),toy={prop,progress:0};
    function render(state,dt,animate=true){
      g.data.n=0;
      // Another actor's vertices must not be copied into the settled model.
      g.face([0,0,0],[0,1,0],[1,0,0],null,0xffffff);
      const start=g.data.n;
      drawOperatedProp(g,door,state,dt,animate);
      return g.data.array().slice(start);
    }
    const turning=render(toy,.225),settled=render(toy,.9);
    assert.notDeepEqual(turning,settled);
    assert.deepEqual(render(toy,.1),settled);
    assert.deepEqual(render({prop,progress:0},0,false),settled);
    assert.ok(settled.every(Number.isFinite));
    let lo=Infinity,hi=-Infinity,front=-Infinity,back=Infinity;
    for(let i=0;i<settled.length;i+=12){
      const h=settled[i+1]-prop.y,r=(settled[i]-prop.x)*door.nx;
      lo=Math.min(lo,h);hi=Math.max(hi,h);
      front=Math.max(front,r);back=Math.min(back,r);
      assert.ok(Math.abs(settled[i+2]-prop.z)<.05,'faces along the aisle');
    }
    assert.ok(lo<0&&lo>-.01&&hi>.12,'base meets the socket and clears the roof');
    if(type==='train')assert.ok(front>.09&&back<-.09,'both key loops are exposed');
    else assert.ok(front>.22&&back<-.21,'the arrow points toward the shop front');
  }
});
