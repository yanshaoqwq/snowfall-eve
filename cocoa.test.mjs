import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createCocoaGame} from './cocoa.mjs';

function makeStep(game,id,slot){
  const {round,orders}=game.state();
  const o=orders[slot];
  game.action(id,{type:'pick',slot,round});
  game.tick(.4);
  if(o.gauge){
    const {phase,center}=game.state().orders[slot].gauge;
    game.tick(((center-phase+2)%2)/(.51+.09*o.step));
  }
  const input={type:'brew',slot,round,ticket:o.id,step:o.step,ingredient:o.recipe[o.step]};
  game.action(id,input);
  return input;
}

test('cooperative cocoa accepts handoffs and rejects stale or duplicated steps',()=>{
  const game=createCocoaGame();
  game.join(7);
  const press=makeStep(game,7,0);
  assert.equal(game.state().orders[0].step,1);
  game.join(8);
  assert.deepEqual(game.state().crew.map(p=>p.slot),[0,1]);
  game.tick(1);
  game.action(7,press);
  assert.equal(game.state().orders[0].step,1);
  makeStep(game,8,0);
  game.leave(7);
  makeStep(game,8,0);
  makeStep(game,8,0);
  assert.equal(game.state().cups,1);
  assert.equal(game.state().teamwork,1);
  assert.ok(game.state().score>=99);
  assert.equal(game.state().crew.length,1);
  assert.equal(game.state().crew[0].steps,3);
});

test('solo cocoa validates ingredients, timing, order expiry and next shift',()=>{
  const game=createCocoaGame();
  game.join(1);
  const {round,orders}=game.state();
  const action={type:'brew',slot:0,step:0,ticket:orders[0].id,round,ingredient:0};
  game.action(1,action);
  assert.equal(game.state().orders[0].step,0);
  game.tick(.6);
  game.action(1,{...action,ingredient:1});
  game.action(2,action);
  assert.equal(game.state().orders[0].step,0);
  game.tick(.6);
  for(let i=0;i<8;i++)makeStep(game,1,0);
  assert.equal(game.state().combo,2);
  assert.equal(game.state().teamwork,0);
  game.tick(45);
  assert.ok(game.state().lost>0);
  assert.equal(game.state().combo,0);
  game.tick(90);
  assert.equal(game.state().left,0);
  game.action(1,{type:'again',round});
  assert.equal(game.state().left,90);
  assert.equal(game.state().score,0);
  assert.equal(game.state().round,round+1);
  game.leave(1);
  assert.deepEqual(game.state().orders,[]);
});

test('cocoa HUD joins, switches orders, brews, releases keys on leaving',()=>{
  const game=createCocoaGame();
  const hud={style:{},getAttribute(key){return this[key]},setAttribute(key,value){this[key]=value},
    getContext(){return new Proxy({},{get:()=>()=>{}})}};
  const document={createElement:()=>hud,querySelector:()=>({append(){}})};
  const ui=runInNewContext(readFileSync(new URL('./cocoa.js',import.meta.url),'utf8')+'\ncreateCocoa',{document});
  const client=ui({camera:{x:-6,z:-33},flash(){},send:p=>{
    if(p.type==='join')game.join(1);
    else if(p.type==='leave')game.leave(1);
    else game.action(1,p);
  }});
  const sync=()=>client.sync({...game.state(),me:1,joined:true});
  client.key('KeyF',true);sync();
  assert.equal(client.active(),true);
  client.key('KeyE',true);
  assert.equal(game.state().crew[0].slot,1);
  client.key('KeyQ',true);
  game.tick(.51);
  sync();client.update(.02);
  client.key('Space',true);
  assert.equal(game.state().orders[0].step,1);
  game.tick(90);
  sync();client.update(.02);
  client.key('Space',true);
  assert.equal(game.state().left,90);
  client.key('KeyF',true);
  assert.equal(client.active(),false);
  assert.equal(client.key('KeyE',true),false);
});

test('touch cocoa board expands the selected recipe and restores the join card on exit',()=>{
  const state=createCocoaGame(),labels=[];
  const pen=new Proxy({fillText:t=>labels.push(t)},{get:(o,k)=>o[k]??(()=>{})});
  const hud={style:{},getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v},getContext:()=>pen,
    parentElement:{classList:{contains:name=>name==='touch-layout'}}};
  const document={createElement:()=>hud,querySelector:()=>({append(){}})};
  const create=runInNewContext(readFileSync(new URL('./cocoa.js',import.meta.url),'utf8')+'\ncreateCocoa',{document});
  const client=create({camera:{x:-6,z:-33},flash(){},send:p=>state.action(1,p)});
  const render=()=>{client.sync({...state.state(),me:1,joined:true});client.update(.01)};
  state.join(1);render();
  assert.deepEqual([hud.width,hud.height,hud['data-playing']],[640,448,'yes']);
  assert.deepEqual(labels.filter(t=>t.startsWith('#')),['#1','#2','#3']);
  assert.match(hud['aria-label'],/第 1 单.*需要黑巧.*已选黑巧/);
  client.key('ArrowDown',true);render();
  assert.match(hud['aria-label'],/已选白巧/);
  client.key('KeyE',true);render();
  assert.match(hud['aria-label'],/第 2 单/);
  client.clear();client.update(.01);
  assert.deepEqual([hud.width,hud.height,hud['data-playing']],[1128,568,'no']);
  assert.match(hud['aria-label'],/点加入/);
});
