import test from 'node:test';
import assert from 'node:assert/strict';
import {createTown} from './town-server.mjs';
import {mailLifetime} from './post-office.mjs';
import boxes from './postboxes.js';

function setup(options={}){
  const clients=new Set(),town=createTown(clients,options);
  function player(letter,room=1){
    const s={readyState:1,send(raw){
      const m=JSON.parse(raw);
      if(m.type==='mail')s.mail=m;
    }};
    clients.add(s);town.connect(s,room);
    const post=packet=>s.receive(JSON.stringify(packet));
    const move=({x,z})=>post({type:'move',scene:1,x,z,y:1.62,yaw:0});
    const act=(action,fields={})=>post({type:'mail',action,box:0,...fields});
    move(boxes[0]);act('hello',{key:letter.repeat(32)});act('open');
    return Object.assign(s,{move,act,leave(){s.depart();clients.delete(s)}});
  }
  return {player,town};
}

test('mail survives an empty room and a storage reload, only the sender sees the first reply',()=>{
  let cards;
  const options=()=>({publicSquare:true,mailStore:{cards,save:value=>cards=structuredClone(value)}});
  const {player}=setup(options());
  const a=player('a');a.act('send',{text:'  愿你\n平安  '});
  assert.equal(a.mail.street.length,0);assert.equal(a.mail.own[0].text,'愿你 平安');
  const {id}=a.mail.own[0];a.leave();
  const b=player('b'),c=player('c');
  assert.equal(b.mail.street[0].id,id);
  assert.ok(!JSON.stringify(b.mail).includes('a'.repeat(32)));
  b.act('reply',{id,text:'圣诞快乐'});
  assert.equal(b.mail.event,'replied');assert.equal(c.mail.street.length,0);
  c.act('reply',{id,text:'晚一步'});assert.equal(c.mail.event,'changed');
  assert.ok(!JSON.stringify(c.mail).includes('圣诞快乐'));
  const fresh=setup(options()).player('a');assert.equal(fresh.mail.own[0].reply,'圣诞快乐');
  fresh.act('remove',{id});assert.equal(cards.length,0);
});

test('no remote sending, self replies, cross-room delivery, or removal of another sender’s card',()=>{
  const {player}=setup();const a=player('a'),b=player('b');
  a.act('send',{text:'hello'});const {id}=a.mail.own[0];
  assert.equal(player('c',2).mail.street.length,0);
  const same=player('a');same.act('reply',{id,text:'hello'});assert.equal(same.mail.event,'changed');
  b.act('remove',{id});assert.equal(b.mail.event,'changed');
  b.move(boxes[1]);b.act('open',{box:1});assert.equal(b.mail.street.length,0);
  b.act('reply',{box:1,id,text:'wrong box'});assert.equal(b.mail.event,'changed');
  b.act('send',{text:'remote'});assert.equal(b.mail.event,'far');
  b.move(boxes[2]);b.act('open',{box:2});b.act('send',{box:2,text:'港湾'});
  assert.deepEqual(a.mail.counts,[0,0,1]);assert.equal(a.mail.own.length,1);
});

test('postcards reject empty or long text, throttle repeats and expire seven days after a reply',t=>{
  let now=Date.now(),cards;t.mock.method(Date,'now',()=>now);
  const {player,town}=setup({publicSquare:true,mailStore:{save:v=>cards=structuredClone(v)}});
  const a=player('a'),b=player('b');
  for(const text of ['  \u200b','a'.repeat(81),null]){a.act('send',{text});assert.equal(a.mail.event,'invalid')}
  a.act('send',{text:'雪'.repeat(80)});a.act('send',{text:'again'});assert.equal(a.mail.event,'slow');
  now+=mailLifetime-1;b.act('reply',{id:cards[0].id,text:'回信'});assert.equal(a.mail.event,'received');
  now+=mailLifetime-1;town.expireMail();assert.equal(cards.length,1);
  now++;town.expireMail();assert.equal(cards.length,0);
});
