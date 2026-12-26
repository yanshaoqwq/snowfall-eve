import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import sharp from 'sharp';

test('each garment panel has tangent relief, occlusion and a padded seam',async()=>{
  const {data,info}=await sharp('decor/winter-cloth.webp').raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[1024,1024,3]);
  for(const [x,y,w,h] of [[0,0,1024,512],[0,512,256,512],[256,512,512,256],
    [768,512,256,256],[256,768,256,256],[512,768,512,256]]){
    let u=0,v=0,ao=0;
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
      const p=(j*1024+i)*3;
      u+=Math.abs(data[p]-128);v+=Math.abs(data[p+1]-128);ao+=255-data[p+2];
      if(i===x||j===y){
        const q=(Math.max(j,y+5)*1024+Math.max(i,x+5))*3;
        assert.equal(data.readUIntBE(p,3),data.readUIntBE(q,3));
      }
    }
    assert.ok(Math.min(u,v)>w*h&&ao>5*w*h,[x,y]);
  }
});

const source=['geometry.js','portraits.js','character.js'].map(f=>readFileSync(f,'utf8')).join('\n');
const bytes=readFileSync('face.bin');
const {mesh,drawFace,guestPose}=runInNewContext(source+
  '\nfaceMesh=decodeFace(buffer);({mesh:faceMesh,drawFace,guestPose})',
  {buffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)});

test('packed face and eyelids stay aligned with the atlas and omit the baked catchlight',()=>{
  const png=readFileSync('face.png');
  assert.equal(png.readUInt32BE(16),1024);
  assert.equal(png.readUInt32BE(20),1024);
  assert.equal(mesh.indices.length%3,0);
  const parts=new Set(Array.from(mesh.indices,i=>mesh.vertices[i].part));
  assert.deepEqual([...parts],[0,1,2,3,4,5,7]);
  for(let hair=0;hair<4;hair++){
    const pose=guestPose({x:0,z:0,y:1.62,yaw:hair,walk:0,phase:0,id:0});
    const render=blink=>{
      let n=0;
      drawFace({vertex(p,normal,color,u,v,mode){
        assert.ok(Number.isFinite(p[0]+p[1]+p[2]+normal[0]+normal[1]+normal[2]));
        assert.ok(u>=0&&u<=1&&v>=0&&v<=1);
        assert.equal(mode,6);
        n++;
      }},pose.head,pose.headNormal,hair,blink);
      assert.equal(n,mesh.indices.length);
      return mesh.vertices.filter(v=>v.part===2).map(v=>v.point[1]);
    };
    const open=render(0),closed=render(1);
    assert.ok(open.some((h,i)=>h-closed[i]>.01));
  }
});

test('breathing moves the upper body while standing and sitting, with grounded boots',()=>{
  for(const y of [1.62,1.33]){
    const frame=time=>guestPose({id:0,x:0,z:0,y,yaw:0,time,walk:0,phase:0,
      seat:y<1.62?0:undefined,seatYaw:0});
    const a=frame(1),b=frame(4);
    assert.ok(a.head(0,1.62,0)[1]-b.head(0,1.62,0)[1]>.018);
    assert.ok(a.limbs[0].shoulder[1]>b.limbs[0].shoulder[1]);
    assert.deepEqual(a.limbs[0].ankle,b.limbs[0].ankle);
  }
});

test('the four sculpted haircuts keep the eyes clear and move from fixed roots',()=>{
  const sections=runInNewContext(source+'\nhairSections');
  const lengths=[];
  for(let hair=0;hair<4;hair++){
    for(const level of [0,1,2]){
      const locks=sections(hair,level);
      assert.equal(sections(hair,level),locks);
      const tips=locks.map(lock=>lock.at(-1)[0]);
      assert.ok(locks.length>=16);
      const bottom=Math.min(...tips.map(t=>t.y));
      assert.ok(hair%2?bottom>1.32:bottom<1.1);
      if(level===2)lengths.push(bottom);
      for(const lock of locks){
        for(const p of lock[0]){
          assert.equal(p.sway,0);
          assert.equal(p.drape,0);
          if(p.y>1.75)assert.ok(Math.hypot(p.x,p.z)<.18,'roots inside brim');
        }
        for(const row of lock)for(const p of row){
          assert.ok(Number.isFinite(p.x+p.y+p.z+p.nx+p.ny+p.nz+p.u+p.v));
          assert.ok(Math.hypot(p.nx,p.ny,p.nz)>.01);
          // The central point of the silver fringe hangs over the bridge.
          if(p.y>1.595&&p.y<1.64&&p.z>.113)
            assert.ok(Math.abs(p.x)<.024||Math.abs(p.x)>.106,'lash line is clear');
        }
      }
      if(hair%2===0){
        const long=tips.find(t=>t.y===bottom);
        assert.equal(long.drape,1);
        assert.ok(long.z<-.278,'long hair clears the back of the collar');
        const pose=yaw=>guestPose({id:0,x:0,y:1.33,z:0,walk:0,phase:0,seat:0,seatYaw:0,yaw});
        const tip=p=>p.head(long.x,long.y,long.z,long.drape);
        const left=tip(pose(-.9)),right=tip(pose(.9));
        assert.ok(Math.hypot(...left.map((v,i)=>v-right[i]))<.001,'hair rests on the back in a head turn');
      }
    }
  }
  assert.equal(new Set(lengths).size,4);
});

test('each boot lifts on the forward swing and plants before the passing foot rises',()=>{
  const pose=phase=>guestPose({id:0,x:0,y:1.62,z:0,walk:1,phase,yaw:0});
  for(const [side,phase] of [[1,0],[0,Math.PI]]){
    const passing=pose(phase).limbs,landing=pose(phase+Math.PI/2).limbs;
    assert.ok(passing[side].toe>.07);
    assert.equal(passing[1-side].toe,0);
    assert.ok(landing.every(l=>l.toe<.001));
    assert.ok(landing[side].forward>passing[side].forward+.24);
    assert.ok(passing[side].knee[2]>passing[1-side].knee[2]);
  }
});

test('embroidered cuffs wrap both wrists across camera modes, outfits and moving poses',()=>{
  const bytes=readFileSync('face.bin');
  const {paintGuest,World}=runInNewContext(readFileSync('renderer.js','utf8')+'\n'+source+
    '\nfaceMesh=decodeFace(buffer);({paintGuest,World})',
    {buffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),paintFrost(){}});
  const g=World.movingObjects();
  for(let look=0;look<4;look++){
    const p={id:0,x:0,z:0,y:1.62,yaw:0,walk:0,phase:0,look,hair:3-look,time:1.2};
    for(const [dist,change] of [[2,{}],[3.3,{walk:1,phase:1.1}],[2,{carry:1,held:true}],
      [3.3,{walk:1,phase:.7,carry:1,held:true}],
      [2,{seat:1,y:1.33}],[2,{lieYaw:0,y:.24,pitch:1.32}]]){
      for(const firstPerson of [true,false]){
        g.data.n=0;
        const person={...p,firstPerson,...change};
        paintGuest(g,person,dist,firstPerson);
        const a=g.data.array(),pose=guestPose(person);
        const wrists=pose.limbs.map(({hand})=>pose.at(...hand));
        const sides=[0,0];
        let brim=0;
        for(let j=0;j<a.length;j+=36){
          const mode=Math.round(a[j+11]*1000);
          if(mode===5160+look)brim++;
          if(mode!==5180+look)continue;
          const u=[a[j+9],a[j+21],a[j+33]];
          assert.ok(Math.max(...u)-Math.min(...u)<.08,'no triangle interpolates across the wrap');
          const ds=wrists.map(([x,y,z])=>Math.hypot(x-a[j],y-a[j+1],z-a[j+2]));
          assert.ok(Math.min(...ds)<.2,'cuff follows the wrist');
          sides[Number(ds[0]>ds[1])]++;
        }
        assert.equal(brim>0,!firstPerson&&look!==3);
        assert.ok(sides.every(n=>n>0));
        const budget=firstPerson?(dist<3?37000:25000):(dist<3?92000:55000);
        assert.ok(a.length/12<budget,'pose exceeds '+budget+' vertices');
      }
    }
    for(const [dist,budget] of [[14,36000],[34,4200]])for(const carry of [0,1]){
      g.data.n=0;paintGuest(g,{...p,carry,held:!!carry},dist);
      assert.ok(g.data.n/12<budget);
      const a=g.data.array();
      for(let j=11;j<a.length;j+=36)assert.ok(a[j]<5.15||a[j]>=5.19);
    }
  }
});

test('lying facing the sky keeps the head, boots, normals and snow contacts aligned',()=>{
  const guestTargets=runInNewContext(source+'\nguestTargets');
  for(const bed of [false,true]){
    const base=bed?.735:0;
    const person={id:1,x:0,z:0,y:base+.24,lieYaw:Math.PI/2,yaw:Math.PI/2,pitch:1.32,walk:0,phase:0,seat:bed?1030:undefined};
    const pose=guestPose(person),targets=[];
    guestTargets(person,'self',targets);
    assert.ok(pose.headNormal(0,0,1)[1]>.99);
    assert.ok(pose.head(0,1.62,0)[1]>base+.21);
    assert.ok(targets.every(t=>t.y>base&&t.y<base+.55));
    assert.ok(targets.some(t=>t.x>1.5));
    assert.ok(targets.some(t=>t.x<-.25));
    assert.ok(pose.at(...pose.limbs[0].ankle)[0]>1.4);
  }
});

test('bench poses follow the seat height and keep boots inside both armrests',()=>{
  for(const support of [.509,.534,.68]){
    const pose=guestPose({id:0,x:0,z:0,seat:0,other:1,support,lieYaw:Math.PI/2,
      y:support+.24,yaw:Math.PI/2,pitch:1.32,walk:0,phase:0});
    assert.ok(Math.abs(pose.head(0,1.62,0)[1]-support-.275)<.01);
    for(const limb of pose.limbs){
      const ankle=pose.at(...limb.ankle);
      assert.ok(ankle[1]>support&&ankle[0]>1.42&&ankle[0]<1.65);
      assert.ok(Math.abs(pose.at(...limb.elbow)[2])<.25);
    }
  }
});

test('coats flex across poses and first-person meshes omit the head and hat',()=>{
  const {paintGuest,World}=runInNewContext(readFileSync('renderer.js','utf8')+'\n'+source+
    '\n({paintGuest,World})',{paintFrost(){}});
  const g=World.movingObjects();
  for(let look=0;look<4;look++){
    for(const change of [{},{wave:.8},{throwTime:.28},{walk:1,phase:1.2},{y:1.08},
      {seat:3,y:1.33},{seat:3,y:1.247,lean:1},{lieYaw:0,y:.24,pitch:1.32}]){
      for(const firstPerson of [false,true]){
        g.data.n=0;
        paintGuest(g,{id:0,look,x:0,z:0,y:1.62,yaw:0,walk:0,phase:0,time:1,firstPerson,...change},2,firstPerson);
        const data=g.data.array();
        assert.ok(data.length%36===0&&data.length>1000&&data.every(Number.isFinite));
        if(firstPerson)for(let i=11;i<data.length;i+=12)assert.ok(data[i]<6);
      }
    }
  }
});

test('the pleated skirt follows bent knees and has progressively lighter distant meshes',()=>{
  const {paintGuest,World}=runInNewContext(readFileSync('renderer.js','utf8')+'\n'+source+
    '\n({paintGuest,World})',{paintFrost(){}});
  const g=World.movingObjects();
  const p={id:3,look:3,x:0,z:0,y:1.62,yaw:0,walk:0,phase:0,time:1};
  let last=Infinity;
  for(const distance of [2,5,15,35]){
    g.data.n=0;
    paintGuest(g,p,distance);
    assert.ok(g.data.array().every(Number.isFinite));
    assert.ok(g.data.n<last);
    last=g.data.n;
  }
  for(const pose of [{y:1.33,seat:0},{y:1.08}]){
    g.data.n=0;
    paintGuest(g,{...p,...pose},2);
    const a=g.data.array();
    const knee=guestPose({...p,...pose}).limbs[1].knee;
    let front=0;
    for(let i=0;i<a.length;i+=12){
      if(a[i+11]===5&&a[i+10]>.42&&a[i+10]<.44&&Math.abs(a[i]-.104)<.025&&a[i+1]<knee[1]+.08)
        front=Math.max(front,-a[i+2]);
    }
    assert.ok(front>knee[2]+.066);
  }
});

test('idle pose reuse keeps both views distinct, refreshes after changing clothes and bypasses waving',()=>{
  const {visitors,Stream}=runInNewContext(['renderer.js','company.js'].map(f=>readFileSync(f,'utf8')).join('\n')+
    '\n({visitors,Stream})',{URL,location:new URL('http://localhost'),window:{},clearTimeout,faceMesh:{},
    paintGuest(g,p,d,first){draws++;g.data.push(p.look,Number(first),p.wave)}});
  let draws=0;
  const camera={x:0,y:1.62,z:0,yaw:0,look:3,hair:1},team=visitors(camera,()=>{});
  const g={data:new Stream()};
  team.enter(1);
  team.update(.016,g);
  for(const first of [false,true,false,true])team.paintSelf(g,first);
  assert.equal(draws,2);
  assert.deepEqual([...g.data.array()],[3,0,0,3,1,0,3,0,0,3,1,0]);
  camera.look=1;
  team.paintSelf(g);
  assert.equal(draws,3);
  team.wave();
  team.paintSelf(g);
  team.paintSelf(g);
  assert.equal(draws,5);
  team.clear();
});
