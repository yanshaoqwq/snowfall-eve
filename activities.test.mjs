import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import {createBellsGame} from './bells.mjs';
import {createCocoaGame} from './cocoa.mjs';

const src=['bells.js','cocoa.js','activities.js','snowplay.js'].map(file=>readFileSync(new URL(file,import.meta.url),'utf8')).join('\n');
const noop=()=>{};
const mesh={box:noop,point:noop,rod:noop,vertex:noop,face:noop};

function setup(x,z,media={}){
  const pen={arc:noop,scale:noop,fill:noop,roundRect:noop,fillText:noop,beginPath:noop,
    save:noop,restore:noop,translate:noop,stroke:noop,clearRect:noop,
    createLinearGradient:()=>({addColorStop:noop})};
  const panels=[];
  const document={createElement:()=>({style:{},getContext:()=>pen,
    getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v}}),
    querySelector:q=>q==='#bellVolume'?media.slider:{append:h=>panels.push(h)}};
  const {createActivities,createSnowplay}=runInNewContext(src+'\n;({createActivities,createSnowplay})',{document,...media});
  const camera={x,y:1.62,z,yaw:1.571,pitch:.115};
  const messages=[],sent=[];
  const server={bells:createBellsGame(),cocoa:createCocoaGame()};
  const link={online:true,auto:true};
  let joined='';
  function send(name,payload){
    sent.push([name,payload.type]);
    if(!link.online)return false;
    if(payload.type==='join'){
      server[name].join(1);
      joined=name;
    }else if(payload.type==='leave'){
      server[name].leave(1);
      joined='';
    }else server[name].action(1,payload);
    return true;
  }
  const game=createActivities({camera,flash:s=>messages.push(s),send});
  function sync(){
    if(link.auto&&joined)game.sync(joined,{...server[joined].state(),me:1,joined:true});
  }
  function press(code){
    const consumed=game.key(code,true);
    game.key(code,false);
    sync();
    return consumed;
  }
  function tick(seconds){
    for(let j=0;j<Math.round(seconds*60);j++){
      server[joined]?.tick(1/60);
      if(j%5===0)sync();
      game.update(1/60,mesh);
    }
    sync();
  }
  return {game,camera,hud:panels[0],counter:panels[1],press,tick,messages,createSnowplay,server,sent,link};
}

test('facing the bells at the tree fence joins the game, turning back offers the basket',()=>{
  const {game,camera,hud,press,sent}=setup(18.46,-25.6);
  const create=runInNewContext(readFileSync(new URL('./buddies.js',import.meta.url),'utf8')+';peaceApples',{
    document:{querySelector:()=>({})},starRelay:()=>({}),matchMedia:()=>({}),performance
  });
  const apples=create(camera,{people:()=>[]},noop);
  for(const held of [false,true]){
    apples.sync({held,now:Date.now()});
    camera.yaw=-Math.PI/2;
    assert.match(apples.prompt(),held?/寄存/:/摘苹果/);
    game.update(.02,mesh,!!apples.prompt());
    assert.ok(hud.hidden);
    camera.yaw=Math.PI/2;
    assert.equal(apples.prompt(),undefined);
    assert.equal(apples.act(),false);
    game.update(.02,mesh,!!apples.prompt());
    assert.equal(hud.hidden,false);
  }
  assert.equal(press('KeyF'),true);
  assert.deepEqual(sent,[['bells','join']]);
});

test('Walkers can opt out and leave at any point',()=>{
  const {game,camera,hud,tick,press}=setup(0,0);
  assert.equal(press('KeyF'),false);
  assert.equal(press('Space'),false);
  Object.assign(camera,{x:20.32,z:-22});
  tick(.1);
  assert.equal(hud.hidden,false);
  assert.equal(game.active(),'');
  press('KeyF');
  assert.equal(game.active(),'bells');
  assert.equal(press('Space'),false);
  press('KeyF');
  assert.equal(game.active(),'');
  press('KeyF');
  camera.z=56;
  tick(.1);
  assert.equal(hud.hidden,true);
  assert.equal(game.active(),'');
  Object.assign(camera,{x:-6,z:-33});
  press('KeyF');
  assert.equal(game.active(),'cocoa');
  camera.z=56;
  tick(.1);
  assert.equal(game.active(),'');
  assert.equal(press('Space'),false);
});

test('The seven bells remain audible with music paused and have independent live volume and mute',()=>{
  const sounds=[];
  class Audio{
    constructor(src){this.src=src;sounds.push(this)}
    play(){this.paused=false;return Promise.resolve()}
    pause(){this.paused=true}
  }
  const prefs=new Map([['eve.music','off']]);
  const slider={addEventListener(event,fn){this.input=fn}};
  const {game}=setup(18.46,-25.6,{Audio,slider,localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)}});
  for(let i=0;i<7;i++)game.hit('bell:'+i);
  assert.deepEqual(sounds.map(s=>s.playbackRate),[-7,-5,-3,-2,0,2,4].map(n=>2**(n/12)));
  assert.ok(sounds.every(s=>s.src==='music/bell.mp3'&&s.volume===.45&&!s.preservesPitch));
  slider.value='10';slider.input();
  assert.equal(prefs.get('eve.bellVolume'),'10');
  assert.ok(sounds.every(s=>s.volume===.1));
  slider.value='0';slider.input();
  game.hit('bell:1');
  assert.ok(sounds.every(s=>s.paused));
});

test('Bells synthesize missing cues, reuse one download and stop on mute',async()=>{
  const slider={addEventListener(event,fn){this.input=fn}};
  let downloads=0,played=0,tones=0,stops=0;
  const env={setValueAtTime:noop,linearRampToValueAtTime:noop,exponentialRampToValueAtTime:noop};
  const context={state:'running',currentTime:0,createGain:()=>({context,gain:{...env},connect:noop}),
    createBufferSource:()=>({playbackRate:{},connect:noop,start(){played++},stop(){stops++}}),
    createOscillator:()=>({frequency:{},connect:noop,start(){tones++},stop(){}})};
  class OfflineAudioContext{decodeAudioData(){return Promise.resolve({})}}
  const media={slider,unlockAudio:()=>context,OfflineAudioContext,
    localStorage:{getItem:()=>null},fetch:async()=>{downloads++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}}};
  const {game,camera,tick}=setup(0,0,media);
  tick(.3);
  assert.equal(downloads,0);
  camera.x=18;camera.z=-25;
  tick(.3);game.hit('bell:1');
  assert.equal(tones,3);
  await new Promise(resolve=>setImmediate(resolve));
  game.hit('bell:4');
  game.hit('bell:1');game.hit('bell:1');
  assert.equal(played,3);
  assert.equal(downloads,1);
  slider.value='0';slider.input();
  assert.equal(stops,3);
  game.hit('bell:1');
  assert.equal(played,3);
});

test('Real snowballs hit the bells before the stall and play the shared melody',()=>{
  const {game,camera,press,tick,server,sent,createSnowplay}=setup(18.46,-25.6);
  const hits=[];
  const snow=createSnowplay({camera,flash:noop,onThrow:noop,targets:game.targets,
    onImpact:id=>{hits.push(id);game.hit(id)}});
  snow.reset({obstacles:[[22.78,-28.495,26.58,-22.705]]});
  function shoot(){
    snow.input('gather',true);
    snow.input('gather',false);
    for(let i=0;i<43;i++)snow.update(1/60,mesh);
    snow.input('throw',true);
    snow.input('throw',false);
    for(let i=0;i<30;i++)snow.update(1/60,mesh);
    tick(1.2);
  }
  shoot();
  assert.equal(game.active(),'');
  assert.deepEqual(sent,[]);
  press('KeyF');
  tick(3.6);
  const melody=server.bells.state().notes;
  assert.deepEqual([...melody].sort(),[0,2,4]);
  tick(1.1);
  for(const i of melody){
    const target=game.targets()[i];
    camera.yaw=Math.atan2(target.x-camera.x,camera.z-target.z);
    camera.pitch=Math.atan2(target.y-camera.y,Math.hypot(target.x-camera.x,target.z-camera.z));
    shoot();
  }
  assert.deepEqual(hits,['bell:3',...melody.map(i=>'bell:'+i)]);
  assert.equal(server.bells.state().phase,'interlude');
  assert.equal(server.bells.state().strikes,0);
  assert.equal(game.active(),'bells');
});

test('The cocoa counter captures orders, ingredients and Space until the customer leaves',()=>{
  const {game,counter,tick,press,server,sent}=setup(-5.82,-32.7);
  assert.equal(game.key('KeyQ',true),false);
  press('KeyF');
  assert.equal(game.active(),'cocoa');
  assert.equal(game.key('KeyQ',false),false);
  assert.equal(press('KeyE'),true);
  assert.equal(server.cocoa.state().crew[0].slot,1);
  assert.equal(press('KeyQ'),true);
  assert.equal(press('ArrowUp'),true);
  assert.equal(press('ArrowDown'),true);
  assert.equal(press('Space'),true);
  assert.equal(server.cocoa.state().orders[0].step,0);
  for(const duration of [.65,.83,1.07,.35]){
    tick(duration);
    press('Space');
  }
  assert.equal(server.cocoa.state().cups,1);
  assert.equal(game.key('Space',true),true);
  const late={...server.cocoa.state(),me:1,joined:true};
  game.clear();
  game.clear();
  game.sync('cocoa',late);
  assert.equal(game.active(),'');
  assert.equal(game.key('Space',false),true);
  for(const key of ['Space','KeyQ','KeyE'])assert.equal(press(key),false);
  assert.equal(counter.hidden,true);
  assert.deepEqual(sent.filter(([,action])=>action==='leave'),[['cocoa','leave']]);
});

for(const [name,x,z] of [['cocoa',-6,-33],['bells',18.46,-25.6]]){
  test(name+' offline, pending join and delayed confirmation cannot trap the player',()=>{
    const {game,server,press,tick,messages,link,sent}=setup(x,z);
    link.online=false;
    press('KeyF');
    tick(3);
    assert.equal(messages.length,1);
    assert.equal(game.active(),'');
    link.online=true;
    link.auto=false;
    press('KeyF');
    const late={...server[name].state(),me:1,joined:true};
    game.clear();
    game.clear();
    game.sync(name,late);
    assert.equal(game.active(),'');
    assert.deepEqual(sent,[[name,'join'],[name,'join'],[name,'leave']]);
    link.auto=true;
    press('KeyF');
    assert.equal(game.active(),name);
    game.sync(name,null);
    assert.equal(game.active(),'');
    game.clear();
    assert.deepEqual(sent.at(-1),[name,'join']);
  });
}
