import test from 'node:test';
import assert from 'node:assert/strict';
import {createTown} from './town-server.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function room(){
  const clients=new Set(),town=createTown(clients);
  return {town,join(x=0,scene=1,room=1,listen=true){
    const frames=[];
    const s={frames,readyState:1,send(data){if(typeof data!=='string')frames.push(data)}};
    clients.add(s);town.connect(s,room);
    s.move=(x,listen=true)=>s.receive(JSON.stringify({type:'move',scene,x,y:1.62,z:0,yaw:0,listen}),false);
    s.move(x,listen);return s;
  }};
}

test('voice only reaches nearby listeners in the same scene and room and carries the server ID',()=>{
  const {join}=room(),a=join(),b=join(11.9),others=[a,join(12),join(1,2),join(2,1,2),join(1,1,1,false)];
  const payload=Buffer.alloc(480);payload[1]=7;
  a.receive(payload,true);
  assert.equal(b.frames.length,1);
  assert.equal(new DataView(b.frames[0]).getUint32(0),a.id);
  assert.deepEqual(Buffer.from(b.frames[0],4),payload);
  for(const o of others)assert.equal(o.frames.length,0);
  b.move(15);a.receive(new ArrayBuffer(480),true);
  b.move(3,false);a.receive(payload,true);
  b.move(1);a.receive(Buffer.alloc(479),true);
  b.bufferedAmount=5000;a.receive(payload,true);
  b.bufferedAmount=0;a.depart();a.receive(payload,true);
  assert.equal(b.frames.length,1);
});

test('voice bursts are bounded independently from controls and crowded listeners hear closest four',t=>{
  let now=1000;t.mock.method(Date,'now',()=>now);
  const {town,join}=room(),b=join(),players=[1,2,3,4,5,6].map(x=>join(x));
  const frame=new ArrayBuffer(480);
  for(const p of players)p.receive(frame,true);
  town.tick();b.frames.length=0;now+=40;
  for(const p of players)p.receive(frame,true);
  assert.deepEqual(b.frames.map(f=>new DataView(f).getUint32(0)),players.slice(0,4).map(p=>p.id));
  for(let i=0;i<100;i++)players[0].receive(frame,true);
  assert.equal(b.frames.length,9);
  players[0].move(10);assert.equal(players[0].pose.x,10);
  now+=320;town.tick();players[5].receive(frame,true);assert.equal(b.frames.length,10);
});

test('speech fades away, respects camera rotation and stays centered at zero distance',()=>{
  const mix=runInNewContext(readFileSync('voice.js','utf8')+'\nvoicePosition');
  const c={x:0,y:0,z:0,yaw:0};
  assert.equal(mix(c,c).pan,0);assert.equal(mix(c,c).gain,1);
  assert.ok(mix(c,{...c,x:6}).pan>0);
  assert.ok(mix({...c,yaw:Math.PI},{...c,x:6}).pan<0);
  assert.ok(mix(c,{...c,x:3}).gain>mix(c,{...c,x:7}).gain);
  assert.equal(mix(c,{...c,z:12}).gain,0);
});
