import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync('eve.js','utf8');
const midnight=Date.UTC(2026,11,24,16);

test('Beijing holiday window and midnight special are independent of local timezone',()=>{
  const moment=runInNewContext(source+'\neveMoment');
  assert.equal(moment(midnight-21600001),null);
  assert.equal(moment(midnight-21600000).live,true);
  assert.equal(moment(midnight-1).next,'00:00');
  assert.equal(moment(midnight-1).remaining,1);
  assert.equal(moment(midnight).midnight,true);
  assert.equal(moment(midnight+179999).live,true);
  assert.equal(moment(midnight+180000).live,false);
  assert.equal(moment(midnight+1875000).live,false);
  assert.equal(moment(midnight+86400000-1800000).live,true);
  assert.equal(moment(midnight+86400000-1725000),null);
  assert.equal(moment(midnight+86400000),null);
});

test('no duplicate or catch-up strikes, synchronized fireworks, reduced motion and opt-out',()=>{
  let time=midnight-250,strikes=0,stars=0;
  const card={children:[{},{},{}]},toggle={checked:true},motion={matches:false};
  const document={querySelector:q=>q==='#eve'?card:toggle};
  const create=runInNewContext(source+'\neveShow',{document,matchMedia:()=>motion,star(){stars++}});
  const camera={x:-8,y:1.62,z:3,yaw:.227},company={waveLeft:()=>1,people:()=>[]};
  const init=()=>create(camera,company,{clockBell(play){if(play)strikes++}},()=>time);
  const show=init(),points=[],g={point(...p){points.push(p)},glow(){}};
  show.load([[3,5,1]]);
  const frame=(instance=show)=>{points.length=0;instance.update(g,true,true)};
  frame();time+=300;frame();frame();assert.equal(strikes,1);
  time=midnight+3040;frame();assert.equal(strikes,1);
  assert.ok(points.length>100&&points.length<8000&&points.flat().every(Number.isFinite));
  const observed=points.slice();frame(init());assert.deepEqual(observed,points);
  assert.ok(stars>0);motion.matches=true;frame();assert.equal(points.length,0);
  toggle.checked=false;motion.matches=false;frame();assert.equal(points.length,0);assert.ok(card.hidden);
});
