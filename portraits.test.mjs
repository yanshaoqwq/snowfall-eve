import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=['geometry.js','portraits.js','character.js'].map(f=>readFileSync(f,'utf8')).join('\n');
const bytes=readFileSync('face.bin');
const {mesh,drawFace,guestPose}=runInNewContext(source+
  '\nfaceMesh=decodeFace(buffer);({mesh:faceMesh,drawFace,guestPose})',
  {buffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)});

test('packed face, hair, eyelids and atlas stay aligned for every hairstyle',()=>{
  const png=readFileSync('face.png');
  assert.equal(png.readUInt32BE(16),1024);
  assert.equal(png.readUInt32BE(20),1024);
  assert.equal(mesh.indices.length%3,0);
  const parts=new Set(mesh.vertices.map(v=>v.part));
  for(let m=0;m<9;m++)assert.ok(parts.has(m));
  for(let hair=0;hair<4;hair++){
    const pose=guestPose({x:0,z:0,y:1.62,yaw:hair,walk:0,phase:0,id:0});
    const render=blink=>{
      let n=0;
      drawFace({vertex(p,normal,color,u,v,mode){
        assert.ok(Number.isFinite(p[0]+p[1]+p[2]+normal[0]+normal[1]+normal[2]));
        assert.ok(u>=0&&u<=1&&v>=0&&v<=1);
        assert.ok(mode===6||mode===7);
        n++;
      }},pose.head,pose.headNormal,hair,blink,0);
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
