import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const mouseLook=runInNewContext(readFileSync('main.js','utf8').split('(function(){')[0]+'\nmouseLook');
const sample=(movementX,timeStamp,movementY=0)=>({movementX,timeStamp,movementY});
test('mouse lock rejects a sequence of warps and their tail, then resumes normal input',()=>{
  const log=[],mouse=mouseLook((x,y)=>log.push([x,y]));
  mouse.reset(20);
  const send=(x,t)=>mouse.move(sample(x,t),t);
  send(10,30);
  [512,508,513,120,78,290,41,35,22].forEach((x,i)=>send(x,100+i*17));
  assert.deepEqual(log,[]);
  send(-4,250);send(-11,259);send(37,400);
  assert.deepEqual(log,[[-4,0],[-11,0],[37,0]]);
});
test('coalesced fast turns are consumed once, ignoring old and pre-focus samples',()=>{
  const log=[],mouse=mouseLook(x=>log.push(x));
  mouse.move({...sample(255,140),getCoalescedEvents:()=>[8,23,61,83,80].map((x,i)=>sample(x,132+i*2))},141);
  mouse.move(sample(9,142),280);
  mouse.reset(290);
  mouse.move(sample(-11,295),301);
  mouse.move(sample(12,355),356);
  assert.deepEqual(log,[8,23,61,83,80,12]);
});
