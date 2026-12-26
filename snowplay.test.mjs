import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('snowplay.js',import.meta.url),'utf8');
const create=runInNewContext(source+'\ncreateSnowplay');
function setup(objects=[],obstacles=[]){
  const camera={x:0,y:1.62,z:0,yaw:0,pitch:0};
  const impacts=[],contacts=[],shots=[],mesh={
    powder:0,vertices:0,
    face(p){assert.ok(p.every(Number.isFinite));this.powder++},
    vertex(p){assert.ok(p.every(Number.isFinite));this.vertices++},
    point(){},
  };
  const game=create({camera,flash(){},targets:()=>objects,
    onThrow:s=>shots.push(s),onImpact(id,hit){impacts.push(id);contacts.push(hit)}});
  game.reset({obstacles});
  function tick(dt){game.update(dt,mesh)}
  function tap(action){game.input(action,true);game.input(action,false)}
  return {game,shots,impacts,contacts,mesh,camera,tick,tap};
}

test('one scoop makes one snowball, releasing the throw key launches it',()=>{
  const {game,shots,tick,tap,camera,mesh}=setup();
  tap('throw');
  tap('gather');tick(.34);
  assert.ok(camera.y<1.3);
  tap('throw');tick(.36);
  assert.equal(camera.y,1.62);
  assert.equal(shots.length,0);
  tap('throw');tap('throw');
  assert.equal(shots.length,1);
  tick(.29);
  assert.ok(mesh.vertices>0);
  game.input('gather',true);tick(.7);
  game.input('throw',true);tick(.94);
  assert.equal(shots.length,1);
  game.input('throw',false);
  assert.ok(shots[1].vz<shots[0].vz);
  tick(.32);tick(.32);
  assert.ok(camera.y<1.3);
  game.clear();
  assert.equal(camera.y,1.62);
  tap('throw');
  assert.equal(shots.length,2);
});

test('aim at the market bell with a gentle throw, ignore own hitbox',()=>{
  const {camera,tick,tap,impacts}=setup([
    {x:18.46,y:1.58,z:-25.6,r:.42,id:'self'},
    {x:22.1,y:2.04,z:-25.6,r:.36,id:'bell:1'}
  ],[[22.78,-28.495,26.58,-22.705,3.4]]);
  Object.assign(camera,{x:18.46,z:-25.6,yaw:Math.PI/2,pitch:.115});
  tap('gather');tick(.7);tap('throw');tick(.35);
  assert.deepEqual(impacts,['bell:1']);
});

test('a thin barrier stops a fast shot but a low bench allows a lob',()=>{
  for(const height of [1,2]){
    const {game,tick,tap,impacts,mesh}=setup(
      [{id:0,x:0,y:1.62,z:-4,r:.3}], [[-1,-2.28,1,-1.72,height]]);
    tap('gather');tick(.7);game.input('throw',true);tick(1);
    game.input('throw',false);tick(.25);
    assert.deepEqual(impacts,height===1?[0]:[]);
    assert.ok(mesh.powder>0);
  }
});

test('remote shots ignore the sender, only report self hits, reject invalid velocities',()=>{
  const shot={x:0,y:1.62,z:0,vx:0,vy:1,vz:-14};
  const {game,tick,impacts,contacts,mesh}=setup([
    {id:'guest:1',x:0,y:1.62,z:0,r:.45},
    {id:'self',x:0,y:1.62,z:-4,r:.45},
  ]);
  for(const vx of [NaN,Infinity,95,'3'])game.receive({...shot,vx},'guest:1');
  tick(.12);
  assert.equal(mesh.vertices,0);
  game.receive(shot,'guest:1');tick(.34);
  assert.deepEqual(impacts,['self']);
  assert.equal(contacts[0].x,0);
  assert.ok(contacts[0].z>-4&&contacts[0].z<-3.4);
  assert.ok(contacts[0].y>1.5&&contacts[0].y<1.7);
  game.receive(shot,'guest:2');tick(.34);
  assert.deepEqual(impacts,['self']);
});

test('fresh snow follows a turning visitor and transient marks melt away',()=>{
  const source=['geometry.js','portraits.js','character.js','frost.js'].map(f=>readFileSync(new URL(f,import.meta.url),'utf8')).join('\n');
  const draw=runInNewContext(source+'\npaintGuest',{});
  const guest={id:0,x:0,z:0,y:1.72,yaw:Math.PI/2,walk:0,phase:0,throwTime:.1,marks:[{angle:0,y:1.1,age:0}]};
  const marks=[],caps=[];
  const g={
    vertex(){},rod(){},
    face(a,b,c,d,color,mode){
      if(mode!==-2)return;
      assert.ok([...a,...b,...c].every(Number.isFinite));
      marks.push(a);
    },
    drift(...args){caps.push(args)},
  };
  draw(g,guest,5);
  assert.ok(caps.length>=3);
  assert.ok(marks[0][0]>.15&&Math.abs(marks[0][1]-1.2)<.001);
  marks.length=0;
  guest.marks=[.1,.4,.7,1.1,1.55,1.86].map(y=>({y,angle:Math.PI/2,age:9}));
  Object.assign(guest,{y:1.42,yaw:Math.PI,walk:.83,phase:1});
  draw(g,guest,5);
  assert.ok(marks.length>0);
  for(const mark of guest.marks)mark.age=12;
  marks.length=0;
  draw(g,guest,5);
  assert.equal(marks.length,0);
});

test('powder follows the posed sleeve, coat and pleats at the original hit coordinates',()=>{
  const source=['geometry','portraits','character','frost'].map(f=>readFileSync(f+'.js','utf8')).join('\n');
  const draw=runInNewContext(source+`
    const frost=paintFrost;
    paintFrost=(...args)=>{args[0].surface=args.at(-1);frost(...args)};
    paintGuest`);
  for(const [look,y,angle] of [[1,1.088,Math.PI/2],[2,.843,0],[3,.74,0]]){
    const positions=[];
    for(const change of [{},{walk:.9,phase:1.1},{seat:1,y:1.33}]){
      let first;
      const g={vertex(){},rod(){},drift(){},face(a,b,c,d,color,mode){if(mode===-2)first??=a}};
      draw(g,{id:look,look,x:0,y:1.62,z:0,yaw:0,walk:0,phase:0,time:1,marks:[{angle,y,age:0}],...change},5);
      const {limbs,coat,skirt}=g.surface,offset=.007+.21*(look===1?.051:.082);
      const target=look===1?limbs[1].sleeve(1,angle,offset):look===3?skirt(angle,y,offset):coat(angle,y,offset);
      assert.ok(first.every((v,i)=>Math.abs(v-target[i])<1e-6));
      positions.push(first);
    }
    assert.notDeepEqual(positions[0],positions[1]);
    assert.notDeepEqual(positions[0],positions[2]);
  }
});

test('gravity leaves a transient mark on the road, cleared after eight seconds',()=>{
  const {tick,tap,mesh}=setup();
  tap('gather');tick(.7);tap('throw');tick(.9);
  assert.ok(mesh.powder>0);
  mesh.powder=0;tick(.15);assert.ok(mesh.powder>0);
  for(let i=0;i<80;i++)tick(.1);
  mesh.powder=0;tick(.1);assert.equal(mesh.powder,0);
});
