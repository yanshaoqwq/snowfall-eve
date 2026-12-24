import starRelay from './relay.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { createTown } from './town-server.mjs';
import { shareTown } from './visitors.mjs';

async function until(check){
  const end=performance.now()+3000;
  while(!check()){
    if(performance.now()>end)assert.fail('Timed out waiting for '+check);
    await delay(10);
  }
}

// Real WebSockets and network ticks, with the wall clock advanced explicitly
// for note cues, recipe timing and melting snow.
async function town(t,options){
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const server=http.createServer();
  const hub=shareTown(server,options);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  t.after(async()=>{
    for(const socket of hub.clients)socket.terminate();
    server.close();
    await once(server,'close');
  });
  class BrowserSocket extends WebSocket{
    constructor(url){super(url,{origin})}
  }
  async function player(x,z,scene=1,room=0){
    const socket=new BrowserSocket(origin.replace('http:','ws:')+'/visitors?room='+room);
    const peer={};
    socket.on('message',data=>{
      const msg=JSON.parse(data);
      if(msg.type==='activity')peer[msg.name]=msg.state;
      else peer[msg.type]=msg;
    });
    await once(socket,'open');
    function post(packet){socket.send(JSON.stringify(packet))}
    function move(x,z,scene=1){post({type:'move',x,z,scene,y:1.62,yaw:0})}
    function action(name,type,extra){post({type:'activity',name,payload:{type,...extra}})}
    move(x,z,scene);
    await until(()=>peer.guests);
    return Object.assign(peer,{move,action,post,close:()=>socket.close(),id:peer.guests.self.id});
  }
  return {player,advance:ms=>{now+=ms},origin,BrowserSocket};
}

test('apartment elevation and reclining pose survive the room snapshot only in the tower',async t=>{
  const {player}=await town(t);
  const a=await player(-32,-35),b=await player(-31,-35);
  const move={type:'move',scene:1,x:-32,z:-35,yaw:0,y:29.985,base:29.01,lieYaw:1,seat:8510,seatYaw:0};
  a.post(move);
  await until(()=>b.guests.guests[0]?.base===29.01);
  assert.equal(b.guests.guests[0].lieYaw,1);
  a.post({...move,x:20});
  a.post({type:'wave'});
  await until(()=>b.guests.guests[0].wave>0);
  assert.equal(b.guests.guests[0].x,-32);
});

test('neighbors can sit at the same window on adjacent floors and swap floors',async t=>{
  const {player}=await town(t);
  const a=await player(-29,-31),b=await player(-29,-31);
  const sit=(p,level)=>{
    const base=level===1?4.05:7.17;
    p.post({type:'move',scene:1,x:-28.5,z:-31.35,base,y:base+1.33,yaw:1.57,
      seat:8192+level*32+5,seatYaw:1.57});
  };
  const other=p=>p.guests.guests[0]?.seat;
  sit(a,1);sit(b,2);
  await until(()=>other(a)===8261&&other(b)===8229);
  a.move(-29,-31);b.move(-29,-31);
  await until(()=>other(a)===undefined&&other(b)===undefined);
  sit(a,2);sit(b,1);
  await until(()=>other(a)===8229&&other(b)===8261);
  assert.ok(!a.seatTaken&&!b.seatTaken);
});

test('one visitor per seat, with seats freed on standing or disconnecting',async t=>{
  const {player}=await town(t);
  const a=await player(-6.25,-62.5),b=await player(-6.2,-63.5);
  const sit=(person,seat)=>person.post({type:'move',x:-5.17,z:-62.5-seat,y:1.33,yaw:0,scene:1,seat,seatYaw:-Math.PI/2});
  sit(a,0);
  await until(()=>b.guests.guests[0]?.seat===0);
  sit(b,0);
  await until(()=>b.seatTaken?.seat===0);
  sit(b,1);
  await until(()=>a.guests.guests[0]?.seat===1);
  a.move(-6.25,-62.5);
  await until(()=>b.guests.guests[0]?.seat===undefined);
  sit(b,0);
  await until(()=>a.guests.guests[0]?.seat===0);
  b.close();
  await until(()=>!a.guests.guests.length);
  const c=await player(-6.2,-63.5);
  sit(c,0);
  await until(()=>a.guests.guests[0]?.seat===0);
});

test('lying across a bench reserves both places, leaning back uses only one',async t=>{
  const {player}=await town(t);
  const a=await player(18,-33),b=await player(19,-33);
  const pose={type:'move',scene:1,x:18,z:-33,yaw:0,seatYaw:0,seat:0,y:1.33};
  const bench={...pose,lieYaw:Math.PI,other:1,support:.534,y:.774};
  a.post(bench);
  await until(()=>b.guests.guests[0]?.other===1);
  assert.equal(b.guests.guests[0].support,.534);
  b.post({...pose,seat:1});
  await until(()=>b.seatTaken?.seat===1);
  a.post({...pose,lean:1});
  await until(()=>b.guests.guests[0]?.lean===1);
  assert.equal(b.guests.guests[0].other,undefined);
  b.post({...pose,seat:1});
  await until(()=>a.guests.guests[0]?.seat===1);
  a.post(bench);
  await until(()=>a.seatTaken?.seat===0);
  b.close();
  await until(()=>!a.guests.guests.length);
  const c=await player(17,-33);
  a.post(bench);
  await until(()=>c.guests.guests[0]?.other===1);
  a.close();
  await until(()=>!c.guests.guests.length);
  const d=await player(18,-33);
  c.post({...pose,seat:1});
  await until(()=>d.guests.guests[0]?.seat===1);
});

test('the bell stall shares cues and rotates turns only for guests at the stall',async t=>{
  const {player,advance}=await town(t);
  const a=await player(18,-25.6);
  const b=await player(19,-25.6,2);
  b.action('bells','join');
  await until(()=>b.bells===null);
  b.move(16,-25.6);
  b.bells=undefined;
  b.action('bells','join');
  await until(()=>b.bells===null);
  a.action('bells','join');
  await until(()=>a.bells?.joined);
  b.move(16.1,-25.6);
  b.action('bells','join');
  await until(()=>b.bells?.joined&&a.bells.players.length===2);
  assert.equal(a.bells.me,a.id);
  assert.equal(b.bells.me,b.id);
  assert.deepEqual(a.bells.players,[a.id,b.id]);
  advance(3700);
  await until(()=>a.bells.notes[2]!==null);
  const melody=a.bells.notes;
  advance(1000);
  await until(()=>b.bells.phase==='play');
  const hit={note:melody[0],token:b.bells.token};
  b.action('bells','hit',hit);
  a.action('bells','hit',hit);
  a.action('bells','hit',hit);
  await until(()=>b.bells.step===1);
  assert.equal(b.bells.turn,b.id);
  assert.equal(b.bells.event.by,a.id);
  b.close();
  await until(()=>a.bells.players.length===1&&a.bells.turn===a.id);
  a.move(22.91,-25.6);
  await until(()=>a.bells===null);
  a.move(18,-25.6);
  a.action('bells','join');
  await until(()=>a.bells?.phase==='listen');
  assert.equal(a.bells.step,0);
});

test('the cocoa counter shares brewing steps and frees seats on leave or scene change',async t=>{
  const {player,advance}=await town(t);
  const a=await player(-6,-33),b=await player(-7,-33);
  a.action('cocoa','join');
  await until(()=>a.cocoa?.joined);
  b.action('cocoa','join');
  await until(()=>b.cocoa?.joined&&a.cocoa.crew.length===2);
  const {round,orders}=a.cocoa;
  const order={slot:0,round,ticket:orders[0].id,ingredient:orders[0].recipe[0],step:0};
  b.action('cocoa','pick',{slot:0,round});
  advance(500);
  await until(()=>b.cocoa.orders[0].gauge.phase>.24);
  a.action('cocoa','brew',order);
  await until(()=>b.cocoa.orders[0].step===1);
  b.action('cocoa','brew',order);
  b.action('cocoa','leave');
  await until(()=>b.cocoa===null&&a.cocoa.crew.length===1);
  assert.equal(a.cocoa.orders[0].step,1);
  b.action('cocoa','join');
  await until(()=>b.cocoa?.crew.length===2);
  a.move(-6,-33,0);
  await until(()=>a.cocoa===null&&b.cocoa.crew.length===1&&!b.guests.guests.length);
  assert.equal(b.cocoa.crew[0].id,b.id);
});

test('the browser mirror shares the server outfit, jump and five most recent snow marks',async t=>{
  const {player,advance,origin,BrowserSocket}=await town(t);
  const observer=await player(-6,-30);
  const source=['geometry.js','portraits.js','character.js','company.js'].map(f=>readFileSync(new URL(f,import.meta.url),'utf8')).join('\n');
  const actors=[];
  const visitors=runInNewContext(source+'\nvisitors',{
    location:new URL(origin),window:{WebSocket:BrowserSocket},URL,WebSocket:BrowserSocket,
    setTimeout,clearTimeout,tau:2*Math.PI,white:0xffedc5,
    paintFrost(g,p,dist,at,lift){actors.push({...p,lift})}
  });
  const mesh={face(){},vertex(){},rod(a,b){assert.ok([...a,...b].every(Number.isFinite))}};
  const camera={x:-6,y:2.68,z:-33,yaw:Math.PI/2,look:2,hair:3,pitch:.21};
  const activities={};
  const company=visitors(camera,()=>{},(name,state)=>{activities[name]=state});
  assert.equal(company.send('cocoa',{type:'join'}),false);
  company.enter(1);
  t.after(()=>company.clear());
  await until(()=>observer.guests.guests.length===1&&[...company.people()].length===1);
  const guest=()=>observer.guests.guests[0];
  assert.equal(guest().y,2.68);
  assert.deepEqual([guest().hair,guest().look,guest().pitch],[3,2,.21]);
  assert.equal(company.send('cocoa',{type:'join'}),true);
  await until(()=>activities.cocoa?.joined);
  company.throwBall({x:-6,y:2.59,z:-33,vx:14,vy:.82,vz:0});
  await until(()=>observer.snow);
  assert.equal(observer.snow.owner,guest().id);
  for(let i=0;i<6;i++)company.mark({x:-5.65,y:2+i*.1,z:-33});
  company.mark({x:44,y:2,z:-33});
  function mirror(){
    actors.length=0;
    company.paintSelf(mesh);
    return actors[0];
  }
  await until(()=>guest().marks.length===5&&mirror().marks.length===5);
  assert.equal(mirror().id,guest().id);
  assert.equal(mirror().look,guest().look);
  assert.equal(mirror().hair,guest().hair);
  assert.equal(mirror().id,activities.cocoa.me);
  assert.deepEqual(JSON.parse(JSON.stringify(mirror().marks)),guest().marks);
  assert.ok(Math.abs(mirror().lift-1.06)<.001);
  assert.ok(Math.abs(guest().marks[0].y-1.04)<.001);
  assert.ok(Math.abs(guest().marks[4].angle)<.001);
  camera.yaw=0;
  camera.x+=.12;
  company.update(.1,mesh);
  assert.ok(mirror().walk>0);
  advance(11900);
  await until(()=>guest().marks[0]?.age===11.9);
  assert.ok(Math.abs(guest().marks[4].angle)<.001);
  advance(100);
  await until(()=>!guest().marks.length&&!mirror().marks.length);
  company.clear();
  assert.equal(activities.cocoa,null);
  assert.equal(mirror(),undefined);
});

test('24 visitors see the same invitation and wave, and rooms isolate guests',async t=>{
  const {player,advance}=await town(t);
  const [host,...others]=await Promise.all(Array.from({length:24},(_,i)=>player(i,0)));
  const invite={type:'move',x:0,y:1.62,z:0,yaw:0,scene:1,nickname:' <初雪>\u202e ',meeting:'harbour'};
  host.post(invite);
  host.post({type:'wave'});
  const peer=p=>p.guests.guests.find(g=>g.id===host.id);
  await until(()=>others.every(p=>p.guests.guests.length===23&&peer(p)?.wave>0));
  assert.equal(peer(others[0]).nickname,'初雪');
  assert.equal(peer(others[0]).meeting,'harbour');
  advance(1800);
  host.post({...invite,meeting:'unknown'});
  await until(()=>peer(others[0]).wave===0&&!peer(others[0]).meeting);
  host.move(0,0,3);
  await until(()=>others.every(p=>!peer(p))&&!host.guests.guests.length);
  others[0].move(1,0,3);
  await until(()=>host.guests.guests.length===1);
  assert.equal(host.guests.guests[0].id,others[0].id);
});

test('public rooms cap entry, isolate games, seats and snow, and keep the room through doors',async t=>{
  const {player,advance}=await town(t,{roomSize:2});
  const a=await player(18,-25),b=await player(19,-25),c=await player(18,-25,1,1);
  await until(()=>a.rooms?.list.length===2);
  assert.deepEqual(a.rooms.list,[[1,2],[2,1]]);
  assert.equal(c.full.id,1);
  assert.equal(c.rooms.current,2);
  assert.deepEqual(c.guests.guests,[]);
  for(const p of [a,b,c])p.action('bells','join');
  await until(()=>a.bells?.players.length===2&&c.bells?.joined);
  assert.deepEqual(c.bells.players,[c.id]);
  const sit={type:'move',scene:1,x:18,y:1.33,z:-25,yaw:0,seat:5,seatYaw:0};
  a.post(sit);c.post(sit);
  a.post({type:'snow',x:18,y:1.3,z:-25,vx:10,vy:1,vz:1});
  await until(()=>b.snow&&b.guests.guests[0]?.seat===5);
  assert.equal(c.snow,undefined);
  assert.equal(c.seatTaken,undefined);
  b.post({type:'room',id:2});
  await until(()=>b.rooms.current===2&&a.bells?.players.length===1);
  assert.equal(b.bells,null);
  b.move(1,1,4);
  c.move(0,0,4);
  await until(()=>b.guests.guests[0]?.id===c.id);
  assert.equal(b.rooms.current,2);
  advance(800);
  c.post({type:'room',id:7});
  await until(()=>b.rooms.list.length===3&&!b.guests.guests.length);
  c.close();
  await until(()=>a.rooms.list.length===2);
  assert.deepEqual(a.rooms.list,[[1,1],[2,1]]);
});

test('public square keeps all visitors on the same map and ignores room switches',()=>{
  const clients=new Set(),hub=createTown(clients,{publicSquare:true,roomSize:40});
  function join(id,x){
    const messages=[];
    const socket={readyState:1,send:text=>messages.push(JSON.parse(text)),messages};
    clients.add(socket);
    hub.connect(socket,id);
    socket.receive(JSON.stringify({type:'move',scene:1,x,z:-25,y:1.62,yaw:0}));
    return socket;
  }
  const a=join(2,18),b=join(3,19);
  a.receive(JSON.stringify({type:'room',id:7}));
  for(const s of clients)s.receive(JSON.stringify({type:'activity',name:'bells',payload:{type:'join'}}));
  hub.tick();
  assert.equal(a.room,b.room);
  for(const socket of clients)assert.equal(socket.messages.filter(m=>m.type==='relay').length,1);
  assert.equal(a.messages.findLast(m=>m.type==='guests').guests[0].x,19);
  assert.equal(b.messages.findLast(m=>m.type==='activity').state.players.length,2);
  clients.delete(b);b.depart();hub.tick();
  assert.equal(a.messages.findLast(m=>m.type==='guests').guests.length,0);
});

test('chat uses the server identity, limits spam and stays in the current room',async t=>{
  const {player,advance}=await town(t);
  const a=await player(0,0,1,1),b=await player(1,0,1,1),c=await player(0,0,1,2);
  a.post({type:'move',scene:1,x:0,y:1.62,z:0,yaw:0,nickname:'小雪'});
  a.post({type:'chat',name:'伪造',id:9,text:'  你好\u202e  '});
  a.post({type:'chat',text:'重复发送'});
  await until(()=>a.chat&&b.chat);
  assert.deepEqual(b.chat,{type:'chat',name:'小雪',id:a.id,text:'你好'});
  advance(1300);
  a.post({type:'chat',text:'❄'.repeat(130)});
  await until(()=>b.chat.text.length===100);
  assert.equal(c.chat,undefined);
});

test('relay shares all 18 stops, checks throws, and restarts only after the fireworks',async t=>{
  const {player,advance}=await town(t);
  const a=await player(0,0),b=await player(0,0),other=await player(0,0,1,2);
  const rules=starRelay();
  const current=()=>a.relay.state;
  const count=state=>state.progress.reduce((a,b)=>a+b,0)+state.chord;
  const post=(p,id)=>p.post({type:'relay',id});
  const check=async(p,n)=>{
    // Join after preceding requests have been processed on this same socket.
    p.chat=null;
    p.post({type:'chat',text:'checkpoint'});
    await until(()=>p.chat);
    assert.equal(count(p.relay.state),n);
  };
  post(a,'star:0:0');
  await check(a,0);
  for(let n=0;n<18;n++){
    const p=n%2?b:a,peer=p===a?b:a;
    advance(1600);
    const active=rules.next(current()).filter(g=>g.active!==false);
    const goal=active[n%active.length];
    const {id,x,z,hit}=goal;
    p.move(x,z+(hit?4:0));
    if(hit){
      if(n===3||n===16){
        post(p,id);
        await check(p,n);
      }
      const shoot=async vz=>{
        peer.snow=null;
        p.post({type:'snow',x,y:1.52,z:z+4,vx:0,vy:2.1,vz});
        await until(()=>peer.snow);
        advance(280);
      };
      if(n===4){
        await shoot(14);
        post(p,id);
        await check(p,n);
        advance(850);
      }
      await shoot(-14);
    }
    post(p,id);post(p,id);
    await until(()=>count(current())===n+1&&count(b.relay.state)===n+1);
    if(n===7){
      const late=await player(0,0);
      assert.deepEqual(late.relay.state,current());
      late.close();
    }
  }
  assert.equal(count(other.relay.state),0);
  assert.equal(current().leaders.length,2);
  assert.equal(current().leaders.reduce((a,p)=>a+p.points,0),27);
  const best=current().finish-current().start;
  assert.ok(best>0);
  advance(29999);
  await check(a,18);
  advance(1);
  await until(()=>current().round===2&&b.relay.state.round===2);
  assert.equal(count(current()),0);
  assert.equal(current().best,best);
  assert.equal(other.relay.state.round,1);
});

test('other visitors see a fixed lying direction, a bed is exclusive and standing clears both',async t=>{
  const {player}=await town(t);
  const a=await player(-8,3),b=await player(-7,3);
  const pose={type:'move',scene:1,x:-8,z:3,y:.24,yaw:.4,lieYaw:0,pitch:1.32};
  a.post(pose);
  await until(()=>b.guests.guests[0]?.lieYaw===0);
  assert.equal(b.guests.guests[0].yaw,.4);
  a.post({type:'mark',x:-8,y:.32,z:1.6});
  await until(()=>b.guests.guests[0]?.marks.length===1);
  assert.ok(Math.abs(b.guests.guests[0].marks[0].y-.22)<.001);
  const bed={...pose,y:.975,seat:1086,seatYaw:1,lieYaw:1};
  a.post(bed);
  await until(()=>b.guests.guests[0]?.seat===1086);
  b.post(bed);
  await until(()=>b.seatTaken?.seat===1086);
  a.move(-8,3);
  await until(()=>b.guests.guests[0]?.lieYaw===undefined);
  b.post(bed);
  await until(()=>a.guests.guests[0]?.seat===1086);
  assert.equal(a.guests.guests[0].lieYaw,1);
});
