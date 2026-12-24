import test from 'node:test';
import assert from 'node:assert/strict';
import {createTown} from './town-server.mjs';
import starRelay from './relay.js';

function play(t,options){
  let now=100000;
  t.mock.method(Date,'now',()=>now);
  const clients=new Set(),town=createTown(clients,options);
  function join(room=1){
    const s={readyState:1,send(data){
      const p=JSON.parse(data);
      if(p.type==='apple')s.state=p;
    }};
    clients.add(s);town.connect(s,room);
    s.post=p=>s.receive(JSON.stringify(p),false);
    s.move=(x=11.9,z=-18,props={})=>s.post({type:'move',scene:1,x,y:1.62,z,yaw:0,...props});
    s.appleAction=(action,to)=>s.post({type:'apple',action,to:to?.id});
    s.move();return s;
  }
  function advance(ms=750){now+=ms;town.tick()}
  function shoot(s){
    const goal=starRelay().hare(s.state.chase||{start:now+200},now+200);
    s.move(goal.x,goal.z+3);
    s.post({type:'snow',x:goal.x,y:1.4,z:goal.z+3,vx:0,vy:(goal.y-1.4+.1962)/.2,vz:-15});
    advance(200);s.appleAction('hunt');
  }
  return {join,advance,shoot};
}

test('apple handoff checks proximity, facing and room, consumes one fruit and protects the recipient from spam',t=>{
  const {join,advance}=play(t),a=join(),b=join(),far=join(2);
  a.move(0,0);a.appleAction('pick');assert.equal(a.state.held,false);
  advance();a.move();a.appleAction('pick');assert.equal(a.state.held,true);
  for(const target of [far,a,b]){
    advance();b.move(11.9,-16);a.appleAction('give',target);
    assert.equal(a.state.held,true);
    assert.equal(a.state.event,'miss');
    if(target!==a)assert.equal(target.state.event,undefined);
  }
  b.move(11.9,-19.5,{nickname:'冬夜',buddy:2});
  assert.equal(b.pose.buddy,2);
  advance();a.appleAction('give',b);
  assert.equal(a.state.event,'sent');assert.equal(a.state.who,'冬夜');
  assert.equal(a.state.held,false);assert.equal(b.state.held,true);assert.equal(b.state.event,'received');
  advance();a.appleAction('pick');advance();a.appleAction('give',b);
  assert.equal(a.state.event,'busy');assert.equal(a.state.held,true);
});

test('tree basket survives an empty square without saving identities and only one person can take each gift',t=>{
  let persisted;
  const basket={count:0,save:v=>persisted=v};
  const {join,advance}=play(t,{publicSquare:true,appleBasket:basket});
  const a=join();a.appleAction('pick');advance();a.appleAction('leave');
  assert.deepEqual(persisted,{count:1,gold:0});
  advance();a.appleAction('take');assert.equal(a.state.held,false);
  a.depart();
  const b=join(),c=join();
  assert.ok(b.state.waiting);b.appleAction('take');c.appleAction('take');
  assert.equal(b.state.held,true);assert.equal(c.state.held,false);
  assert.deepEqual(persisted,{count:0,gold:0});
});

test('only verified throws count, teammates share gold and a new hunt starts after cooldown or timeout',t=>{
  const {join,advance,shoot}=play(t);
  const a=join(),b=join(),watcher=join();
  a.appleAction('hunt');assert.ok(!a.state.chase);
  shoot(a);a.appleAction('hunt');
  assert.equal(b.state.chase.hits,1);
  shoot(b);assert.equal(a.state.chase.hits,2);
  advance();shoot(a);
  assert.equal(b.state.held,'gold');assert.equal(a.state.held,'gold');
  assert.equal(watcher.state.held,false);
  a.move();a.appleAction('leave');watcher.appleAction('take');
  assert.equal(watcher.state.held,'gold');
  advance(10001);assert.equal(a.state.chase,null);
  shoot(b);advance(30001);assert.equal(b.state.event,'escaped');
  assert.equal(a.state.chase,null);
  shoot(a);assert.equal(b.state.chase.hits,1);
});
