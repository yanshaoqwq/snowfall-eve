'use strict';

function createActivities({camera,flash,send}){
  const held=new Set();
  let requested='',waiting=0;
  const games={
    bells:createBells({camera,flash,send:p=>transmit('bells',p)}),
    cocoa:createCocoa({camera,flash,send:p=>transmit('cocoa',p)})
  };
  function active(){
    return games.bells.active()?'bells':games.cocoa.active()?'cocoa':'';
  }
  function transmit(name,payload){
    if(payload.type==='leave'){
      if(requested!==name)return;
      requested='';
      send(name,payload);
      return;
    }
    if(payload.type==='join'){
      requested=name;
      waiting=0;
    }
    if(send(name,payload)===false){
      requested='';
      games[name].sync(null);
      games[name].clear();
      flash('暂未连上小镇，按 F 重试');
    }
  }
  function clear(){
    games.bells.clear();
    games.cocoa.clear();
    // An unacknowledged join also needs a leave, even before either HUD opens.
    if(requested)transmit(requested,{type:'leave'});
  }
  function sync(name,state){
    if(name!=='bells'&&name!=='cocoa')return;
    const game=games[name];
    // A stale snapshot must not reopen an activity after Escape, blur or F.
    if(state?.joined&&requested!==name)return;
    if(!state?.joined&&game.active())requested='';
    game.sync(state);
  }
  function key(code,down){
    // The owner of a keydown also owns its release, across joins and exits.
    if(!down)return held.delete(code);
    held.delete(code);
    if(code==='KeyF'&&requested)clear();
    else if(!games.bells.key(code,true)&&!games.cocoa.key(code,true))return false;
    held.add(code);
    return true;
  }
  function update(dt,mesh,busy=false){
    if(requested&&!active()&&(waiting+=dt)>=2.4){
      clear();
      flash('暂未连上小镇，按 F 重试');
    }
    games.bells.update(dt,mesh,busy);
    games.cocoa.update(dt,mesh);
  }
  return {key,update,active,clear,targets:games.bells.targets,hit:games.bells.hit,sync};
}
