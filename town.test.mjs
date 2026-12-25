import starRelay from './relay.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

// These tests inspect geometry and collision bounds without a browser canvas.
const drawingContext = {
  canvas: { width: 2048, height: 2048 },
  scale() {}, translate() {}, fillRect() {}, save() {}, restore() {}, rotate() {},
  beginPath() {}, ellipse() {}, fill() {},
  createRadialGradient() { return { addColorStop() {} }; },
};
const context = createContext({ testSurface: () => drawingContext });
runInContext(readFileSync('postboxes.js','utf8'),context);
for (const file of ['renderer.js', 'geometry.js', 'collision.js', 'textures.js', 'architecture.js', 'town.js', 'festival.js','districts.js','album.js']) {
  runInContext(readFileSync(new URL(file, import.meta.url), 'utf8'), context, { filename: file });
}
runInContext('surface = testSurface', context);

test('room groups cover whole triangles and moving leaves in every entrance orientation',()=>{
  const {roomGroups,streetPoint}=runInContext('({roomGroups,streetPoint})',context);
  const mesh=new Float32Array(1025*3*12);
  for(let i=0;i<mesh.length;i+=12)mesh.set(i<3072*12?[2,1,-3]:[-5,4,7],i);
  mesh[10]=-2;
  for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]]){
    const door={x:50,z:-29,width:1.3,length:.8,nx,nz};
    const groups=roomGroups(mesh,door);
    assert.deepEqual(Array.from(groups,g=>[g.first,g.end]),[[0,3072],[3072,3075]]);
    for(const [group,x,y,z] of [[groups[0],2,1,-3],[groups[1],-5,4,7]]){
      const p=streetPoint(door,x,z);
      assert.ok(Math.hypot(group.x-p.x,group.y-y,group.z-p.z)<.001);
      const travel=group===groups[0]?.86:0;
      for(const [a,b] of [[travel,0],[-travel,0],[0,travel],[0,-travel]]){
        const q=streetPoint(door,x+a,z+b);
        assert.ok(Math.abs(group.x-q.x)<=group.w&&Math.abs(group.z-q.z)<=group.d);
      }
      assert.ok(group.w<1.14&&group.d<1.14&&group.h<.02);
    }
  }
});

test('the relay stays low and quiet until approached, with the same snowball hit radius',()=>{
  const toggle={checked:true},label={},card={classList:{toggle(){}},querySelector:()=>label};
  const ctx=createContext({starRelay,tau:2*Math.PI,matchMedia:()=>({matches:true}),
    document:{querySelector:s=>s==='#starWalk'?card:toggle},
    localStorage:{getItem(){},setItem(){}}});
  runInContext(readFileSync('starwalk.js','utf8'),ctx);
  const camera={x:-8,z:3,yaw:0};
  const walk=ctx.starWalk(camera,()=>{},()=>{});
  let top=0,lights=0;
  const mesh={face(a,b,c,d){top=Math.max(top,a[1],b[1],c[1],d?.[1]||0)},point(){lights++}};
  walk.update(mesh,true);
  assert.ok(card.hidden&&top>0&&top<.1);
  assert.equal(lights,2);
  camera.z=-1;
  walk.update(mesh,true);
  assert.equal(card.hidden,false);
  assert.match(label.textContent,/踩亮地星/);
  camera.z=-4;
  walk.update(mesh,true);
  assert.match(walk.progress(),/1\/18/);
  Object.assign(camera,{x:-60,z:0});
  walk.update(mesh,true);
  assert.ok(top>1.72);
  assert.equal(walk.targets()[0].r,.68);
  toggle.checked=false;toggle.onchange();
  top=lights=0;
  walk.update(mesh,true);
  assert.ok(card.hidden&&top===0&&lights===0);
  assert.equal(walk.targets().length,0);
  assert.equal(walk.progress(),'');
  toggle.checked=true;toggle.onchange();
  Object.assign(camera,{x:-8,z:3});
  const rules=starRelay(),state=rules.initial();
  walk.sync(state,Date.now());
  rules.advance(state,{id:4,x:-7,z:-4,scene:1},'star:0:0',Date.now());
  walk.sync(state,Date.now());
  walk.update(mesh,true);
  assert.ok(card.hidden,'a neighbour starting a route should not pin its directions');
});

function checkDoors(scene,world){
  // Flood-fill the walkable map from spawn. Use the padded rectangles
  // conservatively, then run the actual walking solver for the last metre.
  const scale=4,width=2*scene.maxX*scale+1,length=(scene.front-scene.far)*scale+1;
  const grid=new Uint8Array(width*length),queue=new Int32Array(grid.length);
  const X=x=>(x+scene.maxX)*scale,Z=z=>(z-scene.far)*scale;
  const key=(x,z)=>Math.round(X(x))+width*Math.round(Z(z));
  for(const [l,k,r,f] of world.obstacles){
    const left=Math.max(0,Math.ceil(X(l))),right=Math.min(width-1,Math.floor(X(r)));
    if(left>right)continue;
    for(let j=Math.max(0,Math.ceil(Z(k)));j<=Math.min(length-1,Math.floor(Z(f)));j++){
      grid.fill(1,j*width+left,j*width+right+1);
    }
  }
  let tail=1;
  queue[0]=key(...scene.start);
  grid[queue[0]]=2;
  function visit(i){
    if(grid[i]===0){grid[i]=2;queue[tail++]=i}
  }
  for(let i=0;i<tail;i++){
    const p=queue[i];
    if(p%width)visit(p-1);
    if((p+1)%width)visit(p+1);
    visit(p-width);visit(p+width);
  }
  const {roomSurface,walkThrough}=runInContext('({roomSurface,walkThrough})',context);
  const clear=new Set(),walk=runInContext('walkingSurface',context)(scene,world.obstacles);
  for(const building of world.buildings){
    const doors=building.doors.filter(d=>d.leaves.length);
    assert.equal(doors.length,1,'duplicate door on building '+building.id);
    assert.ok(world.entrances.includes(doors[0]));
    assert.ok(building.doors.every(d=>!d.draw&&!d.signboard));
  }
  for(const d of world.entrances){
    assert.deepEqual(Array.from(d.leaves,l=>l.dir),[-1,1]);
    assert.ok(d.windows.length<=12);
    const building=world.buildings.find(b=>b.id===d.id);
    const center=(building.x-d.x)*d.nz-(building.z-d.z)*d.nx;
    assert.ok(Math.abs((d.left+d.right)/2-center)<1e-5);
    assert.ok(Math.abs(d.right-d.left+.64-(d.nx?building.depth:building.w))<1e-5);
    if(!d.hall)assert.ok(d.back>=12*d.length-.001 && d.back<=35);
    assert.ok(d.windows.length>=2||['church','clock'].includes(d.kind));
    for(const [l,r,b,t,v] of d.windows){
      assert.ok(l<r&&b<t&&v<0&&l>=d.left&&r<=d.right);
    }
    for(const {dir,start,end} of d.leaves){
      for(let i=start+9;i<end;i+=12){
        const u=world.data.data[i]-2*dir;
        assert.ok(u>=0&&u<=1);
      }
    }
    const {nx,nz,x,z}=d,cam={x:x+nx*1.25,z:z+nz*1.25};
    if(grid[key(cam.x,cam.z)]!==2)continue;
    walk(cam,-1.4*nx,-1.4*nz);
    const depth=(cam.x-x)*nx+(cam.z-z)*nz;
    if(depth<-.1||depth>.26)continue;
    const room=roomSurface(d,{seats:[],obstacles:[]});
    const step=sign=>{
      const start={...cam};
      walkThrough(cam,nx*sign*.06,nz*sign*.06,walk,room,true);
      assert.ok(Math.hypot(cam.x-start.x,cam.z-start.z)<.06001,'unexpected displacement at '+d.id);
    };
    for(let i=0;i<40;i++)step(-1);
    assert.equal(cam.inside?.id,d.id);
    const closed={...cam};
    walkThrough(closed,3*nx,3*nz,walk,room,false);
    assert.ok((closed.x-x)*nx+(closed.z-z)*nz<=-d.recess-.25);
    for(let i=0;i<45;i++)step(1);
    assert.equal(cam.inside,undefined);
    clear.add(d.id);
  }
  assert.equal(new Set(world.buildings.map(b=>b.id)).size,world.buildings.length);
  assert.deepEqual(Array.from(world.buildings).filter(b=>!clear.has(b.id)).map(b=>b.id),[]);
  assert.ok(clear.size>=119);
  const relay=starRelay(),last=relay.initial();
  last.progress.fill(5);
  for(const [x,z] of [...relay.routes.flatMap(r=>r.points),...relay.next(last).map(g=>[g.x,g.z])]){
    assert.equal(grid[key(x,z)],2,'Unreachable relay station '+x+','+z);
  }
  assert.ok(world.buildings.filter(b=>['cafe','books','tea','gifts','toys','flowers','bakery'].includes(b.kind)).length>clear.size*.8);
}

const streetLine=runInContext('streetLine',context);
function along(name,from,to){
  const count=Math.ceil(Math.abs(to-from)/3);
  return Array.from({length:count+1},(_,i)=>{
    const t=from+(to-from)*i/count,u=streetLine(name,t);
    return ['west','south','east'].includes(name)?[u,t]:[t,u];
  });
}
function checkAvenuePaths(scene,world) {
  const {market,church,cafe,fire,bells,cocoa,park,arcade,cottages}=scene.views;
  const walks=[
    [scene.start,[0,0],church,[0,-147]],
    [scene.start,[market[0],0],market,[market[0],-54],[0,-54],church],
    [scene.start,[0,0],[0,-17],cafe,fire],
    [market,[market[0],bells[1]],bells],
    [[0,cocoa[1]],cocoa],
    [[-119,park[1]],park],
    [[119,arcade[1]],arcade],
    [...along('south',0,131),cottages],
    [...along('crossing',0,-115),...along('west',-4,scene.views.clock[1]),scene.views.clock],
    [...along('crossing',0,119),scene.views.crossing],
  ];
  for (const route of walks) {
    for(let i=1;i<route.length;i++){
      const [x,z]=route[i-1], [endX,endZ]=route[i];
      const steps=Math.ceil(Math.hypot(endX-x,endZ-z)/.15);
      for(let j=0;j<=steps;j++){
        const u=x+(endX-x)*j/steps,v=z+(endZ-z)*j/steps;
        assert.ok(!world.obstacles.some(([l,k,r,f])=>u>l&&u<r&&v>k&&v<f),
          `Avenue blocked at (${u}, ${v})`);
      }
    }
  }
}

function checkWaterfront(scene,world){
  const walk=runInContext('walkingSurface',context)(scene,world.obstacles);
  const cam={x:scene.views.cottages[0],z:scene.views.cottages[1]};
  function go(x,z){
    walk(cam,x-cam.x,z-cam.z);
    assert.ok(Math.hypot(x-cam.x,z-cam.z)<.001,'quay walk blocked at '+x+','+z);
  }
  for(const [x,z] of along('south',131,178))go(x,z);
  go(0,180);go(0,190);go(...scene.views.harbour);
  const benches=world.seats.filter(s=>s.seaward);
  assert.equal(benches.length,4);
  for(const seat of benches){
    const other=world.seats[seat.bed.other];
    assert.equal(other.bed.other,seat.id);
    assert.equal(other.z,seat.z);
    assert.ok(Math.cos(seat.yaw)<-.99);
    assert.ok(Math.sin(seat.bed.yaw)*(other.x-seat.x)>.99);
    go(seat.x,190);go(seat.x,seat.z+1.16);go(seat.x,190);
  }
  for(const x of [-38,-14,0,14,38]){
    go(x,190);walk(cam,0,4);
    assert.ok(cam.z>191.5&&cam.z<191.9,'rail at '+x);
    go(x,190);
  }
  const cedar=world.buildings.filter(b=>b.w===9&&b.z>120);
  assert.equal(cedar.length,6);
  for(const b of cedar){
    const door=world.entrances.find(d=>d.id===b.id);
    assert.equal(door.nz,1,'sign must point towards the entrance of '+b.id);
  }
}

function checkStreetNetwork(scene,world) {
  for(const [name,pose] of Object.entries(scene.views)){
    const [x,z]=pose;
    assert.ok(pose.length===4&&pose.every(Number.isFinite),name+' has an invalid camera pose');
    assert.ok(Math.abs(x)<scene.maxX&&z>scene.far&&z<scene.front,name+' is outside the map');
    assert.ok(!world.obstacles.some(([l,k,r,f])=>x>l&&x<r&&z>k&&z<f),name+' is blocked');
  }
  // Check the full width between junctions so a narrow pole between two
  // samples cannot silently block a route. The centre lane ends at church.
  function clearLane(l,k,r,f){
    assert.ok(l>=-scene.maxX&&r<=scene.maxX&&k>=scene.far&&f<=scene.front);
    const obstacle=world.obstacles.find(([a,b,c,d])=>a<r&&b<f&&c>l&&d>k);
    assert.equal(obstacle,undefined,`Street [${l},${k},${r},${f}] obstructed by ${obstacle}`);
  }
  // Sweep the six-metre corridor, including each bend between sloping streets.
  const northLane=runInContext('northLane',context);
  for(const name of ['west','south','east','chapel','crossing','quay','north']){
    const horizontal=['chapel','crossing','quay','north'].includes(name);
    const lane=name==='north'?northLane:t=>streetLine(name,t);
    const start=horizontal?-196:name==='south'?-143:-186;
    let min=Infinity,max=-Infinity;
    for(let i=start;i<(horizontal?196:182);i++){
      const u=lane(i),v=lane(i+1);
      min=Math.min(min,u);max=Math.max(max,u);
      const l=Math.min(u,v)-3,r=Math.max(u,v)+3;
      if(horizontal)clearLane(i,l,i+1,r);else clearLane(l,i,r,i+1);
    }
    assert.ok(max-min>8,name+' still straight');
  }
  for(const b of world.buildings)for(const c of world.buildings){
    if(c.id<=b.id||[b,c].some(d=>d.kind==='clock'||d.kind==='church'))continue;
    assert.ok(Math.abs(b.x-c.x)>=(b.w+c.w)/2||Math.abs(b.z-c.z)>=(b.depth+c.depth)/2,
      'overlapping buildings '+b.id+' and '+c.id);
  }
}

for (const id of [0, 1, 2]) {
  test(`scene ${id + 1} generates valid meshes and has a walkable spawn`, async t => {
    const { scene, world } = runInContext(`({scene:scenes[${id}],world:makeTown(scenes[${id}])})`, context);
    assert.ok(world.data.n > 0 && world.data.n % 36 === 0);
    assert.ok(world.data.array().every(Number.isFinite));
    assert.ok(world.lights.array().every(Number.isFinite));
    assert.equal(world.flakes.n, 5 * scene.count);
    assert.ok(world.seats.length>=4);
    for(const [i,seat] of world.seats.entries()){
      assert.equal(seat.id,i);
      assert.ok(Number.isFinite(seat.yaw)&&Number.isFinite(seat.x)&&Number.isFinite(seat.z));
    }
    const [x, z] = scene.start;
    assert.ok(Math.abs(x) < scene.edge && z < scene.front);
    assert.ok(scene.sidewalk >= 11 && scene.cross >= 13);
    assert.ok(!world.obstacles.some(([l,k,r,f]) => x > l && x < r && z > k && z < f));
    assert.ok(world.obstacles.some(([l,k,r,f]) => r-l>14 && Math.abs((l+r)/2)<20 && k<-126 && f>scene.far));
    if(id===1){
      await t.test('photo directions lead to every viewpoint without walking through walls',()=>{
        const {walkingSurface,photoDirections,winterJournal}=runInContext('({walkingSurface,photoDirections,winterJournal})',context);
        const walk=walkingSurface(scene,world.obstacles),route=photoDirections(scene,world.obstacles,walk);
        const spots=winterJournal(scene.views).places;
        for(const goal of spots){
          for(const start of [{x,z},...spots]){
            if(start===goal)continue;
            const cam={x:start.x,z:start.z},path=route(cam,goal);
            assert.equal(path.at(-1),goal,goal.id+' from '+(start.id||'spawn'));
            for(const p of path){
              walk(cam,p.x-cam.x,p.z-cam.z);
              assert.ok(Math.hypot(cam.x-p.x,cam.z-p.z)<.001,goal.id+' blocked');
            }
          }
        }
      });
      await t.test('at least one door of each building is reachable from spawn',()=>checkDoors(scene,world));
      await t.test('all glass district views, six streets and the north promenade are clear',()=>checkStreetNetwork(scene,world));
      await t.test('landmarks and activities connect to the street network',()=>checkAvenuePaths(scene,world));
      await t.test('the cedar street reaches both seaward benches and the harbour railing',()=>checkWaterfront(scene,world));
      await t.test('Glass Street reaches all five counters without an obstruction',()=>{
        const walk=runInContext('walkingSurface',context)(scene,world.obstacles);
        const [x,z]=scene.views.glass,cam={x,z};
        const go=(x,z)=>{
          walk(cam,x-cam.x,z-cam.z);
          assert.ok(Math.hypot(cam.x-x,cam.z-z)<.001,'blocked at '+x+','+z);
        };
        go(10,-34.74);go(20.32,-34.74);go(...scene.views.market);
        for(const [i,dx] of runInContext('marketSetbacks.entries()',context)){
          const z=-25.6-i*6.15;
          go(20.32,z);go(22+dx,z);go(20.32,z);
        }
        go(20.32,-54);
      });
    }
  });
}

test('the five counters stop walkers and all seven bells have a clear throw from the street',()=>{
  const {world,surfaces,slide}=runInContext(`(()=>{
    const world=new World(scenes[1]);
    marketRow(world);
    return {world,surfaces:streetSurfaces(world.data),slide:walkingSurface(scenes[1],world.obstacles)};
  })()`,context);
  assert.ok(world.data.array().every(Number.isFinite));
  for(let j=0;j<5;j++){
    const camera={x:20.6,z:-25.6-j*6.15};slide(camera,4,0);
    const edge=25+runInContext('marketSetbacks',context)[j]-1.37-1.05/2;
    assert.ok(Math.abs(camera.x+.235-edge)<.001,'counter '+j);
  }
  for(let k=-3;k<=3;k++){
    const start=[18.46,1.532,-25.6],travel=[3.64,.508-.068*Math.abs(k),k*.9];
    assert.equal(surfaces.sweep(start,travel,.094,1),undefined,'blocked bell '+k);
  }
});

test('light groups cover the original buffer in order, including full sprites and moving embers',()=>{
  const {lightGroups}=runInContext('({lightGroups})',context);
  assert.equal(lightGroups([]).length,0);
  const lights=[[0,1,0,.1,1],[2,2,2,-4,.2],[-62,0,0,.05,-3],[-62,5,-12,.05,1],[10,12,-81,.25,1]];
  const groups=lightGroups(lights.flatMap(([x,y,z,size,power])=>[x,y,z,1,1,1,size,power]));
  let offset=0;
  assert.ok(groups.length>1);
  for(const c of groups){
    assert.equal(c.first,offset);
    assert.ok(c.end>c.first);
    for(;offset<c.end;offset++){
      const [x,y,z,size,power]=lights[offset],r=size<0?-size*.5:size*6.5;
      assert.ok(Math.abs(x-c.x)+r+(power<0?.63:0)<=c.w+1e-6);
      assert.ok(Math.abs(z-c.z)+r<=c.d+1e-6);
      assert.ok(y-r>=c.y-c.h-1e-6&&y+r+(power<0?2.34:0)<=c.y+c.h+1e-6);
    }
  }
  assert.equal(offset,lights.length);
});

test('lying down checks both the head and the feet without moving the player',()=>{
  const {canRecline,walkingSurface}=runInContext('({canRecline,walkingSurface})',context);
  const area={id:1,maxX:10,front:10,far:-10};
  const camera=Object.freeze({x:0,z:0,yaw:0});
  for(const [z,ok] of [[-1.1,false],[.35,false],[3,true]]){
    const wall=[-4,z-.28,4,z+.28,2];
    assert.equal(canRecline(camera,walkingSurface(area,[wall]),null),ok);
  }
});

test('changing the atmosphere leaves the district mesh intact', () => {
  const [first, relit] = runInContext('[makeTown(scenes[0]), makeTown({...districts[0],...looks[1]})]', context);
  assert.equal(first.data.n, relit.data.n);
  const relitMesh = relit.data.array();
  assert.ok(first.data.array().every((value, i) => relitMesh[i] === value));
  assert.equal(JSON.stringify(first.obstacles), JSON.stringify(relit.obstacles));
  assert.notEqual(first.flakes.n, relit.flakes.n);
});
