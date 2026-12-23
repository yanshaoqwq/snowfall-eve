import { createBellsGame } from './bells.mjs';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

function hear(game){
  // Only use snapshots available to a real participant.
  const notes=[];
  for(let tick=0;tick<180;tick++){
    const s=game.state();
    if(s.phase==='play')return notes;
    if(s.phase==='listen')s.notes.forEach((n,i)=>{if(n!==null)notes[i]=n});
    game.tick(.08);
  }
  assert.fail('The melody did not finish');
}
function hit(game,note,id=game.state().turn){
  return game.action(id,{type:'hit',note,token:game.state().token});
}

for(const count of [1,3]){
  test('Three increasingly long phrases can be played by '+count+' participant(s)',()=>{
    const game=createBellsGame();
    for(let id=1;id<=count;id++)game.join(id);
    let turns=0;
    for(const length of [3,5,7]){
      const sequence=hear(game);
      assert.equal(sequence.length,length);
      if(length===7)assert.deepEqual([...sequence].sort(),[0,1,2,3,4,5,6]);
      assert.ok(game.state().notes.every(n=>n===null));
      for(const note of sequence){
        const {turn,token}=game.state();
        assert.equal(turn,turns%count+1);
        game.tick(2.2);
        assert.ok(hit(game,note));
        assert.equal(game.action(turn,{type:'hit',note,token}),false);
        turns++;
      }
    }
    assert.equal(game.state().phase,'complete');
    assert.equal(game.state().best,15);
    game.action(count,{type:'replay',token:game.state().token});
    assert.equal(game.state().round,1);
    assert.equal(game.state().best,0);
  });
}

test('Only the current player can advance and a replay preserves progress',()=>{
  const game=createBellsGame();
  game.join(11);
  game.join(22);
  game.join(22);
  const seq=hear(game);
  assert.equal(hit(game,seq[0],22),false);
  assert.equal(hit(game,seq[0],999),false);
  assert.equal(hit(game,7,11),false);
  hit(game,seq[0]);
  hit(game,(seq[1]+1)%7);
  assert.equal(game.state().hint,seq[1]);
  assert.equal(game.state().strikes,1);
  assert.ok(game.action(22,{type:'replay',token:game.state().token}));
  assert.deepEqual(hear(game),seq);
  assert.equal(game.state().step,1);
  game.tick(15.1);
  assert.equal(game.state().turn,11);
  assert.equal(game.state().hint,seq[1]);
  game.join(33);
  game.leave(11);
  assert.equal(game.state().turn,22);
  assert.equal(game.state().step,1);
  game.leave(22);
  assert.equal(game.state().turn,33);
  game.leave(33);
  assert.equal(game.state().phase,'idle');
  game.join(44);
  assert.equal(game.state().step,0);
});

test('Two clients share turns, cue sounds and voluntary exits',()=>{
  const server=createBellsGame();
  const source=readFileSync(new URL('./bells.js',import.meta.url),'utf8');
  const noop=()=>{},mesh={rod:noop,box:noop,point:noop};
  function client(id){
    const pen={scale:noop,beginPath:noop,roundRect:noop,fill:noop,stroke:noop,fillText:noop,clearRect:noop};
    const hud={style:{},setAttribute:noop,getAttribute:noop,getContext:()=>pen};
    const document={createElement:()=>hud,querySelector:()=>({append:noop})};
    const sounds=[];
    class Audio{
      play(){sounds.push(this.playbackRate);return Promise.resolve()}
      pause(){}
    }
    const create=runInNewContext(source+'\ncreateBells',{document,Audio,localStorage:{getItem:()=>null}});
    const camera={x:18.46,z:-25.6,yaw:1.571};
    const game=create({camera,flash:noop,send:p=>{
      if(p.type==='join')server.join(id);
      else if(p.type==='leave')server.leave(id);
      else server.action(id,p);
    }});
    function sync(){
      const snapshot=server.state();
      game.sync({...snapshot,me:id,joined:snapshot.players.includes(id)});
      game.update(.08,mesh);
    }
    return {camera,game,sync,sounds};
  }
  const a=client(7),b=client(4);
  a.game.key('KeyF',true);
  b.game.key('KeyF',true);
  a.sync();b.sync();
  let first;
  while(server.state().phase==='listen'){
    server.tick(.08);
    a.sync();b.sync();
    first??=server.state().notes[0];
  }
  assert.equal(a.sounds.length,3);
  a.game.hit('bell:'+first);
  a.sync();b.sync();a.sync();b.sync();
  assert.equal(server.state().turn,4);
  assert.equal(a.sounds.length,4);
  assert.deepEqual(a.sounds,b.sounds);
  b.camera.x=2;
  b.sync();
  assert.equal(server.state().turn,7);
  a.game.key('KeyF',true);
  assert.equal(server.state().phase,'idle');
  assert.equal(a.game.active(),'');
});
