'use strict';

// Offline fallback keeps activities playable while the public square reconnects.
function soloActivities(sync){
  const games={bells:createBellsGame(),cocoa:createCocoaGame()};
  let current='',timer=0;
  function clear(){
    if(!current)return;
    games[current].leave(1);
    const previous=current;
    current='';
    sync(previous,null);
  }
  function send(name,payload){
    if(payload.type==='join'){
      clear();
      games[name].join(1);
      current=name;
    }else if(current===name){
      if(payload.type==='leave')clear();
      else games[name].action(1,payload);
    }
    timer=0;
    return true;
  }
  function update(dt){
    if(!current)return;
    games[current].tick(dt);
    timer-=dt;
    if(timer>0)return;
    timer=.075;
    sync(current,{...games[current].state(),joined:true,me:1});
  }
  return {send,update,clear};
}
