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
for (const file of ['renderer.js', 'geometry.js', 'collision.js', 'snowplay.js', 'textures.js', 'architecture.js', 'town.js', 'festival.js','districts.js','album.js']) {
  runInContext(readFileSync(new URL(file, import.meta.url), 'utf8'), context, { filename: file });
}
runInContext('surface = testSurface', context);

test('recessed surrounds leave the entire pane clear on all four elevations',()=>{
  const build=runInContext(`(nx,nz)=>{
    const g=new World(scenes[1],true);
    g.windowFrame(0,3,0,nx,nz,2,1.5,iron);
    return g;
  }`,context);
  for(const [nx,nz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const g=build(nx,nz),mesh=g.data.array(),indices=g.data.indices.array();
    assert.ok(indices.length>0&&indices.length<=4*3*6,'no hidden box backs or end caps');
    let depth=0;
    for(let i=0;i<indices.length;i+=3){
      const tri=Array.from(indices.subarray(i,i+3),j=>{
        const x=mesh[j*12],y=mesh[j*12+1],z=mesh[j*12+2];
        depth=Math.max(depth,nx*x+nz*z);
        return [nz*x-nx*z,y-3];
      });
      assert.ok([1,-1].some(s=>tri.every(([u])=>u*s>=1)||tri.every(([,v])=>v*s>=.75)),
        'rail crosses the glazing');
    }
    assert.ok(depth>.1&&depth<.27,'a visible reveal within the walking margin');
    assert.equal(g.obstacles.length,0);
  }
});

test('narrow gables clear the attic glass and shop plinths stay below the displays',()=>{
  const {g,boxes}=runInContext(`(()=>{
    const g=new World(scenes[1],true),boxes=[],box=g.box.bind(g);
    g.box=(...args)=>{boxes.push(args);box(...args)};
    snowBlock(g,18,134,9,16,1,4,true);
    streetDoors(g);
    return {g,boxes};
  })()`,context);
  const [shell]=g.shells,[door]=g.entrances;
  const loft=g.windows.filter(w=>w.y>shell.h*2);
  assert.equal(loft.length,2);
  assert.equal(door.nz,1);
  assert.equal(door.windows.length,2);
  for(const pane of loft){
    const sign=Math.sign(pane.z-shell.z);
    const face=shell.z+sign*shell.d;
    let peak=0;
    for(let i=0;i<g.data.n;i+=12){
      const [x,y,z]=g.data.data.subarray(i,i+3);
      if(Math.abs(z-face)<.001&&Math.abs(x-pane.x)<.001)peak=Math.max(peak,y);
      if(sign*(z-face)>.045&&Math.abs(x-pane.x)<pane.width/2){
        assert.ok(Math.abs(y-pane.y)>=pane.height/2,'timber intrudes on the attic window');
      }
    }
    assert.ok(peak>pane.y+pane.height/2+.2,'lintel extends past the ridge');
  }
  for(const [left,right,bottom] of door.windows){
    for(const [x,y,z,w,h,d] of boxes){
      if(z+d/2<=shell.z+shell.d||y>1||w<2)continue;
      if(x+w/2>door.x+left&&x-w/2<door.x+right)
        assert.ok(y+h/2<bottom,'stone obscures the shop display');
    }
  }
});

test('residential eaves stay with their own house on both sides of the street',()=>{
  for(const side of [-1,1]){
    const g=runInContext(`(()=>{
      const g=new World(scenes[0],true);
      residentialRow(g,${side*32},-30,17,20);
      return g;
    })()`,context);
    assert.ok(g.shells.length>=2);
    const data=g.data.array();
    for(let i=0;i<data.length;i+=12){
      const [x,y,z]=data.subarray(i,i+3);
      if(y<5)continue;
      assert.ok(g.shells.some(s=>Math.abs(z-s.z)<s.d+.35&&Math.abs(x-s.x)<s.w+.36),
        'roof beam projects beyond the eaves');
    }
  }
});

test('clock dials sit on the belfry and nave courses clear the stained glass',()=>{
  const build=runInContext(`chapels=>{
    const g=new World(scenes[1],true),panels=[],boxes=[];
    g.panel=(...args)=>panels.push(args);
    g.box=(...args)=>boxes.push(args);
    church(g,0,0,chapels?28.4:30.8,chapels);
    return {panels,boxes};
  }`,context);
  const {panels,boxes}=build(false);
  const clocks=panels.filter(p=>p[5]===8);
  assert.equal(clocks.length,3);
  for(const [x,y,z,w,h,,side] of clocks){
    assert.ok(boxes.some(([cx,cy,cz,width,height,depth])=>{
      const gap=side?(x-cx)*side-width/2:z-cz-depth/2;
      const span=side?depth:width,offset=side?z-cz:x-cx;
      return gap>0&&gap<.08&&Math.abs(offset)+w/2<span/2&&Math.abs(y-cy)+h/2<height/2;
    }),'dial missing supporting masonry');
  }
  const nave=build(true);
  for(const [x,y,z,w,h] of nave.panels.filter(p=>p[5]===9&&p[2]<-7)){
    const side=Math.abs(x)>10;
    if(side&&Math.abs(x)>10.1)continue; // Separate transept with its own tracery.
    for(const [cx,cy,cz,width,height,depth] of nave.boxes){
      if(Math.abs(cy-y)>=(h+height)/2)continue;
      if(side&&depth>20)assert.ok(Math.abs(cx)+width/2<=Math.abs(x),'course crosses side glazing');
      if(!side&&width>10)assert.ok(cz-depth/2>=z,'course crosses rear glazing');
    }
  }
});

test('corner slab ends and horizontal courses never coincide with a perpendicular shell',()=>{
  const build=runInContext(`(sign,w,d,type,floors)=>{
    const g=new World(scenes[1],true),boxes=[];
    g.box=(x,y,z,w,h,d)=>boxes.push([x-w/2,y-h/2,z-d/2,x+w/2,y+h/2,z+d/2]);
    building(g,4,sign*(27+w/2),-43,w,d,floors,type,true,true);
    return boxes;
  }`,context);
  for(const sign of [-1,1])for(const shape of [[21,17,0,8],[27,27,1,9],[21,19,5,9]]){
    const [wall,...boxes]=build(sign,...shape);
    for(const box of boxes)for(const axis of [0,2]){
      const other=2-axis;
      const overlap=k=>Math.min(box[k+3],wall[k+3])-Math.max(box[k],wall[k]);
      if(overlap(other)<.0001||overlap(1)<.0001)continue;
      for(const face of [axis,axis+3])assert.ok(Math.abs(wall[face]-box[face])>.0002,
        'end cap on wall '+[sign,shape,box,face].join(' '));
    }
  }
});

test('shop glass and seeded upper panes survive mobile packing on all four faces',()=>{
  const {data,packed}=runInContext(`(()=>{
    const g=new World(scenes[1]);
    for(const [i,side] of [0,-1,0,1].entries())for(const high of [false,true])
      g.panel(i,high?7:1.5,0,i===2?-2:2,1.5,1,side,.92,0,0,high?upperRoom(i,0,1,0,2,2):null);
    const data=g.data.array();
    return {data,packed:new Int16Array(packVertices(data).buffer)};
  })()`,context);
  const seeds=new Set();
  for(let i=0;i<8;i++){
    const mode=data[i*72+11];
    if(i%2){assert.ok(mode>=3.0625&&mode<3.3125);seeds.add(mode)}
    else assert.equal(mode,3);
    for(let j=0;j<6;j++)assert.equal(packed[(i*6+j)*14+13]/4096,mode);
    const [nx,,nz]=data.slice(i*72+3,i*72+6);
    assert.deepEqual([nx,nz],[[0,1],[-1,0],[0,-1],[1,0]][i>>1]);
  }
  assert.ok(seeds.size>1);
});

test('upper rooms span neighbouring bays without stretching across a mullion or reversing north glass',()=>{
  const {World,upperRoom,packVertices,scenes}=runInContext('({World,upperRoom,packVertices,scenes})',context);
  const g=new World(scenes[1],true),pitch=3.23,aperture=2.15;
  const layouts=new Set(),lights=new Set(),decor=new Set();
  for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]])for(const count of [1,4,5,8,9]){
    for(let f=0;f<8;f++){
      let previous=null;
      for(let i=0;i<count;i++){
        const u=(i+.5-count/2)*pitch;
        const room=upperRoom(nx*18,nz*18,f,i,count,pitch,f>4);
        const x=nx*18+nz*u,z=nz*18-nx*u;
        const start=g.data.n;
        g.panel(x,5.51+f*3.12,z,nz<0?-aperture:aperture,1.94,1,nx,1,0,0,room);
        const data=g.data.data.subarray(start,g.data.n);
        assert.equal(data.length,48);
        const packed=new Int16Array(packVertices(data).buffer);
        for(let j=0;j<4;j++){
          const k=12*j;
          for(let h=6;h<12;h++){
            assert.ok(Math.abs(packed[14*j+2+h]/4096-data[k+h])<=1/8192);
          }
          const s=data[k+9],t=data[k+10];
          assert.ok(s>0&&s<1&&t>0&&t<1);
          const actual=(data[k]-x)*nz-(data[k+2]-z)*nx;
          assert.ok(Math.abs((s-.5)*room.span-room.offset-actual)<.00001);
          assert.ok(Math.abs((t-.5)*2.89+data[k+1]-(5.51+f*3.12))<.00001);
        }
        assert.equal(data[11],3.0625+room.seed/1024);
        assert.ok(Math.abs(data[7]*2.89-room.span)<.00001);
        assert.equal(Math.floor(data[8]),room.ledge);
        assert.ok(Math.abs(data[8]-room.ledge-(1-1.94/2.89)/2)<1e-6);
        if(room.offset<=-room.span/2+pitch/2+.00001){
          if(previous)assert.notEqual(previous.ledge,room.ledge);
        }else{
          assert.deepEqual({...room,offset:0},{...previous,offset:0});
          assert.ok(Math.abs(room.offset-previous.offset-pitch)<.00001);
        }
        if(i===count-1)assert.ok(Math.abs(room.offset+pitch/2-room.span/2)<.00001);
        previous=room;
        layouts.add(room.seed);decor.add(room.ledge);
        lights.add(room.light<0?'office':room.light<.5?'night':'warm');
      }
    }
  }
  assert.ok(layouts.size>80);
  assert.equal(decor.size,8);
  assert.equal(lights.size,3);
});

test('upper windows stack by room, with a complete end bay and varied evening occupancy',()=>{
  const {upperRoom,apartmentLights}=runInContext('({upperRoom,apartmentLights})',context);
  for(const cols of [3,5,7,9]){
    for(let floor=0;floor<9;floor++){
      const end=Array.from({length:3},(_,i)=>upperRoom(7,8,floor,cols-3+i,cols,2.7));
      assert.equal(new Set(end.map(v=>v.seed)).size,1);
      assert.equal(new Set(end.map(v=>v.light)).size,1);
      for(const [i,v] of end.entries())assert.ok(Math.abs(v.offset-(i-1)*2.7)<1e-6);
    }
  }
  assert.equal(apartmentLights.length,9);
  assert.ok(apartmentLights.every(([,,hall])=>hall>=.18&&hall<.5));
  assert.ok(apartmentLights.filter(([a,b])=>Math.max(a,b)<.25).length>=2);
  assert.ok(apartmentLights.some(([a,b])=>a>.6&&b<.3));
  assert.ok(apartmentLights.some(([a,b])=>a<.3&&b>.6));
  const rate=office=>{
    const rooms=[];
    for(let f=0;f<22;f++)for(let i=0;i<16;i+=2)rooms.push(upperRoom(18,-33,f,i,16,2.7,office));
    return rooms.filter(p=>Math.abs(p.light)>.5).length/rooms.length;
  };
  assert.ok(rate(true)<rate(false)&&rate(false)<.55);
});

test('only non-playable upper windows receive the layered view, including towers and all four outer faces',()=>{
  const {World,scenes,building,snowBlock}=runInContext('({World,scenes,building,snowBlock})',context);
  const g=new World(scenes[1],true);
  let panes=[];
  g.panel=(x,y,z,w,h,index,side,brightness,leaf,strip,room)=>{
    if([0,1,2,3,14].includes(index))panes.push({x,y,z,room,normal:side?'x'+side:'z'+Math.sign(w)});
    else assert.ok(!room);
  };
  function inspect(build){
    panes=[];build();
    // As in streetDoors, the lower displays are built after entry selection.
    const {doors}=g.buildings.at(-1);
    for(const face of doors)face.draw(face===doors[0],false);
    assert.ok(panes.some(p=>p.y<3));
    for(const p of panes)if(p.y<4)assert.ok(!p.room,'entrances and shop displays keep real glass');
    return panes.filter(p=>p.y>4);
  }
  const home=inspect(()=>building(g,4,-40.5,-35.5,27,27,9,1,true,false));
  const real=home.filter(p=>!p.room);
  assert.equal(real.length,9*(10+4));
  assert.ok(real.every(p=>p.normal==='x1'||p.normal==='z1'&&p.x> -37.8));
  const cafe=inspect(()=>building(g,4,-41,-61.9,27,21,11,1,true,false));
  assert.equal(cafe.length,11*(8+10));
  assert.ok(cafe.every(p=>p.room));
  const low=cafe.filter(p=>p.y<9);
  assert.ok(low.some(p=>Math.abs(p.room.light)<.5)&&low.some(p=>Math.abs(p.room.light)>.5));
  assert.ok(cafe.every(p=>[2,6,7].includes((p.room.seed>>3)&7)),'meeting rooms and desks above the cafe');
  assert.ok(home.filter(p=>p.room).every(p=>p.room.ledge===7),'privacy blinds on the solid bedroom wall');
  const east=inspect(()=>building(g,4,37.9,-60.4,21,20,7,0,true,true));
  assert.ok(east.every(p=>p.room));
  const office=inspect(()=>building(g,4,-37.5,-83.3,21,17,8,0,true,false));
  assert.ok(office.every(p=>p.room));
  assert.ok(office.some(p=>p.y>50&&p.room.light<0));
  assert.equal(new Set(office.filter(p=>p.y>50).map(p=>p.normal)).size,4,'upper storeys wrap the service elevations');
  // The rear elevation has seven bays, the sides five. A room next
  // to the service core must end at the last glazed jamb.
  for(const [normal,count,span] of [['z-1',7,21],['x-1',5,17]]){
    const back=office.filter(p=>p.y>50&&p.normal===normal);
    const pitch=(span-1.8)/count,wing=(count-1)/2;
    assert.ok(back.length>=wing*2);
    for(const p of back){
      assert.ok(Math.abs(p.room.span-wing*pitch)<.00001);
      assert.ok(Math.abs(p.room.offset)<=(wing-1)*pitch/2+.00001);
    }
  }
  const hotel=inspect(()=>snowBlock(g,73,74,31,30,9,5));
  assert.ok(hotel.every(p=>p.room));
  assert.equal(new Set(hotel.map(p=>p.normal)).size,4);
  const lodge=inspect(()=>snowBlock(g,18,134,9,16,1,4,true));
  assert.ok(lodge.every(p=>!p.room));
});

test('smooth snow shares rows and expands to the same triangles on WebGL 1',()=>{
  const build=runInContext(`indexed=>{
    const g=new World(scenes[1],indexed);
    g.drift(1,.2,2,1.2,.37,.49,ice,10);
    snowBank(g,-7,3,0,-1,12);
    g.drift(4,.1,-3,.36,.52,.45,0x2b7759,7);
    return g.data;
  }`,context);
  const fallback=build(false).array(),stream=build(true);
  const vertices=stream.array(),indices=stream.indices.array();
  assert.ok(vertices.length<fallback.length*.22);
  assert.equal(indices.length*12,fallback.length);
  for(let j=0;j<indices.length;j++)for(let k=0;k<12;k++)
    assert.equal(vertices[indices[j]*12+k],fallback[j*12+k]);
});

test('entrance decorations clear the opening and the brass pulls move with both timber leaves',()=>{
  const build=runInContext(`(nx,nz,timber,indexed)=>{
    const g=new World(scenes[1],indexed);
    const venue=address(g,0,0,'cafe');
    const d=timber?timberDoor(g,venue,0,0,nx,nz,.397,1.42,1.65,2.82):
      Object.assign(threshold(venue,0,0,nx,nz,1.81),{recess:.449,glass:true,top:2.61});
    if(timber)d.draw(true);
    const start=g.data.n;
    dressEntrance(g,d);
    return {d,g,start};
  }`,context);
  for(const [nx,nz] of [[1,0],[-1,0],[0,1],[0,-1]])for(const timber of [false,true]){
    const {d,g,start}=build(nx,nz,timber,true);
    const mesh=g.data.array();
    assert.ok(mesh.every(Number.isFinite));
    assert.ok(mesh.length/12<800);
    assert.equal(g.obstacles.length,0);
    assert.equal(g.windows.length,0);
    const local=j=>[mesh[j]*nz-mesh[j+2]*nx,mesh[j+1],mesh[j]*nx+mesh[j+2]*nz];
    let snow=0,step=0,lamps=0;
    for(let j=start;j<mesh.length;j+=12){
      const [u,y,v]=local(j);
      if(y<.23)step++;
      else if(y>d.top)snow++;
      else{
        assert.ok(Math.abs(u)>d.span*.5,'clear walking width');
        assert.ok(v>.11,'clear retracted panels and pulls');
        lamps++;
      }
    }
    assert.ok(snow&&step&&lamps);
    if(timber)for(const {dir,start,end} of d.leaves){
      let proud=0;
      for(let j=start;j<end;j+=12){
        const [u,y,v]=local(j);
        if(mesh[j+11]===2)continue;
        assert.ok(u*dir>.075&&u*dir<.15&&y>.8&&y<1.21);
        assert.ok(v+.38<.11,'sliding pull clears the lanterns');
        proud=Math.max(proud,v+d.recess);
      }
      assert.ok(proud>.09);
    }
  }
});

test('indexed street quads preserve the fallback triangles, door tags and snowball contacts',()=>{
  const build=runInContext(`indexed=>{
    const g=new World(scenes[1],indexed);
    building(g,4,-40,-61.9,27,21,11,1,false,true);
    fir(g,8,0,7);
    snowBank(g,15,-5,0,1,10);
    g.box(0,1,0,2,2,2,iron);
    streetDoors(g);
    return {g,hits:streetSurfaces(g.data)};
  }`,context);
  const plain=build(false),compact=build(true);
  const a=plain.g.data.array(),b=compact.g.data.array(),indices=compact.g.data.indices.array();
  assert.equal(plain.g.entrances.length,1);
  assert.equal(compact.g.entrances[0].leaves.length,2);
  assert.ok(b.length<a.length*.75);
  assert.equal(indices.length*12,a.length);
  for(let i=0;i<indices.length;i++)for(let k=0;k<12;k++){
    if(a[i*12+k]!==b[indices[i]*12+k])assert.fail('attribute '+k+' differs at corner '+i);
  }
  const shot=(hits,x)=>hits.sweep([x,1,5],[0,0,-10],.094,1);
  for(const x of [0,7.4,8,8.6])assert.deepEqual(shot(compact.hits,x),shot(plain.hits,x));
  assert.ok(shot(compact.hits,0));
  const patch=hits=>hits.imprint([0,1,1],[0,0,1]);
  assert.ok(patch(compact.hits).length);
  assert.deepEqual(patch(compact.hits),patch(plain.hits));
});

test('a wall hides only entire tiles, including the far corners at oblique angles',()=>{
  const {wallShadows,behindWall}=runInContext('({wallShadows,behindWall})',context);
  const eye={x:0,y:2,z:0};
  for(const alongX of [false,true])for(const sign of [-1,1]){
    const at=(depth,u)=>alongX?{x:sign*depth,z:u}:{x:u,z:sign*depth};
    const wall={...at(11,4),w:alongX?1:2,d:alongX?2:1,y:3,h:3};
    const shadows=wallShadows([wall],eye,[],null,.3);
    const hidden=(depth,u,y=2,r=.2)=>{
      const {x,z}=at(depth,u);
      return behindWall(shadows,{w:r,d:r,h:r},x,y-eye.y,z);
    };
    assert.ok(hidden(20,8));
    assert.ok(!hidden(8,3),'in front of the wall');
    assert.ok(!hidden(10.1,4),'straddling the wall');
    assert.ok(!hidden(-20,8),'behind the eye');
    assert.ok(!hidden(20,5.2,2,1),'far corner clears the left edge');
    assert.ok(!hidden(20,10.9,2,1),'near corner clears the right edge');
    assert.ok(!hidden(20,8,10),'over the roof');
    assert.ok(!hidden(20,8,-2),'below the wall');
  }
});

test('window openings, mirror clipping and the near plane disqualify unsafe blockers',()=>{
  const {wallShadows,behindWall}=runInContext('({wallShadows,behindWall})',context);
  const eye={x:0,y:1.6,z:0},tile={w:1,h:1,d:1};
  const wall={x:0,y:4,z:12,w:5,h:4,d:2};
  const opening={x:5.1,z:10,w:.2,d:1};
  const blocked=(open,mirror,near=.3)=>behindWall(wallShadows([wall],eye,open,mirror,near),tile,0,0,30);
  assert.ok(blocked([],null));
  assert.ok(!blocked([opening],null),'a neighbouring aperture overlaps the shell');
  assert.ok(!blocked([],null,10),'near plane reaches the facade');
  assert.ok(!blocked([],[0,1,-11]),'mirror plane clips the near face');
  assert.ok(blocked([opening],[0,1,-8]),'reflected shells have no cutouts');
  const distant={...wall,z:52};
  assert.ok(!behindWall(wallShadows([distant],eye,[],null,.3),tile,0,0,90));
  const split=[-5,5].map(x=>({...wall,x}));
  assert.ok(!behindWall(wallShadows(split,eye,[],null,.3),tile,0,0,30),'do not bridge a seam');
});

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
  // Keep the original D framing and the full sidestep along the rail.
  assert.deepEqual(Array.from(scene.views.harbour),[2,191.35,3.435,.166]);
  const [anchor,rail]=scene.views.harbour;
  for(const offset of [-8,8,0])go(anchor+offset,rail);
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
      await t.test('the tower and market clock agree in local time on every outward face',()=>{
        const {clockHands,bakeryDial}=runInContext('({clockHands,bakeryDial})',context);
        const now=new Date(2026,11,25,15,42,30);
        const minute=42.5/60,hour=(3+minute)/12;
        const rods=[];
        const g={rod:(a,b)=>rods.push(b)};
        function pair(d,offset){
          for(const [i,turn] of [hour,minute].entries()){
            const [x,y,z]=rods[offset+i];
            const u=(x-d.x)*d.nz-(z-d.z)*d.nx,v=y-d.y,r=Math.hypot(u,v);
            assert.ok(Math.abs(u/r-Math.sin(turn*2*Math.PI))<1e-6);
            assert.ok(Math.abs(v/r-Math.cos(turn*2*Math.PI))<1e-6);
          }
        }
        assert.equal(world.dials.length,3);
        clockHands(g,world.dials[0],world.dials,now);
        world.dials.forEach((d,i)=>pair(d,i*4));
        rods.length=0;
        clockHands(g,{...bakeryDial,x:bakeryDial.x-2},[],now);
        pair({...bakeryDial,nx:-1,nz:0},0);
      });
      await t.test('each return window matches an exterior pane and its own glass quad',()=>{
        const {shopGlazing,roomPlan}=runInContext('({shopGlazing,roomPlan})',context);
        const withSide=new Set();
        for(const d of world.entrances){
          const {panes,sideCount,vertices}=shopGlazing(d);
          const n=d.sideWindows.length;
          assert.ok(vertices.every(Number.isFinite),d.id+' nonfinite glass');
          assert.ok(d.windows.length+n<=12&&n<=roomPlan(d.kind,d.id).count);
          assert.equal(Math.abs(sideCount),n);
          if(!n)continue;
          withSide.add(d.kind);
          for(const [i,[a,b,y,t,u]] of d.sideWindows.entries()){
            assert.ok(a<b&&y<t&&Math.sign(u)===Math.sign(sideCount));
            if(i)assert.ok(b<=d.sideWindows[i-1][0]);
            const outer=u<0?d.left-u:u-d.right;
            assert.ok(outer>0&&outer<.46);
            assert.ok(world.windows.some(p=>{
              if(p.leaf||p.alongX===!!d.nx||p.y-p.height/2>y+.0001||p.y+p.height/2<t-.0001)return false;
              const x=p.x-d.x,z=p.z-d.z,v=x*d.nx+z*d.nz;
              return Math.abs(x*d.nz-z*d.nx-u)<1e-5&&v-p.width/2<=a+.0001&&v+p.width/2>=b-.0001;
            }),d.id+' missing exterior glass');
            const at=(11-i)*4,k=(d.windows.length+i)*24;
            assert.deepEqual(Array.from(panes.slice(at,at+4)),[a,b,y,t].map(Math.fround));
            assert.deepEqual(Array.from(vertices.slice(k,k+12)),[a,y,u,2,b,y,u,2,b,t,u,2].map(Math.fround));
          }
          assert.equal(vertices.at(-25),-1);
          assert.equal(vertices.at(-1),1);
        }
        assert.deepEqual([...withSide].sort(),['bakery','cafe','flowers','gifts','tea','toys']);
      });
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
      await t.test('D throws pass over the rail to the water, while a low throw hits the rail',()=>{
        const [x,z,yaw,pitch]=scene.views.harbour,camera={x,z,yaw,pitch,y:1.62};
        const game=runInContext('createSnowplay',context)({camera,flash(){},targets:()=>[],onThrow(){},onImpact(){}});
        game.reset(world);
        for(const [angle,power] of [[pitch,1],[pitch,0],[.12,1],[-.72,0]]){
          game.clear();camera.pitch=angle;
          let hit,flight=0;
          const mesh={point(){},vertex(p,n,c,u,v,m){if(m===-2)flight=Math.max(flight,p[2])},face(p){hit??=p}};
          game.input('gather',true);game.input('gather',false);game.update(.7,mesh);
          game.input('throw',true);game.update(power,mesh);game.input('throw',false);
          for(let i=0;i<180&&!hit;i++)game.update(1/60,mesh);
          assert.ok(hit,'a real impact');
          if(angle<0)assert.ok(hit[1]>.9&&hit[1]<1.2&&Math.abs(hit[2]-192.1)<.14,'railing');
          else{
            assert.ok(flight>(power?218:203),'clears the quay and distant backdrop');
            assert.ok(hit[1]<.1&&hit[2]>193,'impact at water level '+hit);
          }
        }
      });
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
