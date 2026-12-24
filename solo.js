// Only the current participant can advance the melody. Issuing a new token on
// each transition also invalidates duplicate and late hits from an older turn.
function createBellsGame(){
  const players=[];
  let phase='idle',round=0,notes=[],step=0,turn=null,token=0,seconds=0;
  let strikes=0,streak=0,best=0,event=null,serial=0,hint=0,played=0;
  const rounds=[[0,2,4],[0,1,2,4,5],[0,1,2,3,4,5,6]];
  function emit(kind,note=null,by=null){
    event={serial:++serial,kind,note,by};
  }
  function transition(next,duration=0){
    phase=next;
    seconds=duration;
    hint=0;
    token++;
  }
  function listen(){
    played=0;
    transition('listen',1.25);
    emit('listen');
  }
  function startRound(n){
    round=n;
    step=0;
    // Begin with the tonic triad, then add the remaining scale degrees.
    const melody=[...rounds[n-1]];
    for(let i=melody.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [melody[i],melody[j]]=[melody[j],melody[i]];
    }
    notes=melody;
    listen();
  }
  function start(){
    strikes=streak=best=0;
    turn=players[0];
    startRound(1);
  }
  function join(id){
    if(players.includes(id))return;
    players.push(id);
    if(players.length===1)start();
  }
  function leave(id){
    const seat=players.indexOf(id);
    if(seat<0)return;
    players.splice(seat,1);
    if(!players.length){
      notes=[];
      round=step=played=strikes=streak=best=0;
      turn=event=null;
      transition('idle');
    }else if(turn===id){
      turn=players[seat%players.length];
      if(phase==='play'){
        transition('play',15);
        emit('pass');
      }
    }
  }
  function rotate(){
    turn=players[(players.indexOf(turn)+1)%players.length];
  }
  function action(id,payload){
    if(!players.includes(id)||payload?.token!==token)return false;
    if(payload.type==='replay'&&phase==='complete'){
      start();
      return true;
    }
    if(phase!=='play'||turn!==id)return false;
    if(payload.type==='replay'){
      listen();
      return true;
    }
    const {note}=payload;
    if(payload.type!=='hit'||!Number.isInteger(note)||note<0||note>6)return false;
    if(notes[step]!==note){
      strikes++;
      streak=0;
      transition('play',15);
      hint=3.2;
      emit('miss',note,id);
      return true;
    }
    best=Math.max(best,++streak);
    step++;
    rotate();
    emit('hit',note,id);
    if(step<notes.length)transition('play',15);
    else if(round<rounds.length)transition('interlude',2.4);
    else transition('complete');
    return true;
  }
  function tick(dt){
    if(!Number.isFinite(dt)||dt<=0)return;
    hint=Math.max(0,hint-dt);
    while(seconds>0&&dt>=seconds){
      dt-=seconds;
      if(phase==='listen'){
        if(played<notes.length){
          emit('cue',notes[played++]);
          seconds=1.1;
        }else{
          transition('play',15);
          emit('go');
        }
      }else if(phase==='interlude')startRound(round+1);
      else{
        rotate();
        transition('play',15);
        hint=3.2;
        emit('pass');
      }
    }
    seconds=Math.max(0,seconds-dt);
  }
  function state(){
    // Reveal the melody note by note, then conceal the unfinished phrase.
    const visible=phase==='listen'?played:step;
    return {players:[...players],turn,phase,token,round,step,seconds:+seconds.toFixed(2),
      notes:notes.map((note,i)=>i<visible?note:null),best,streak,strikes,event,
      hint:phase==='play'&&(hint>0||seconds<5)?notes[step]:null};
  }
  return {join,leave,action,tick,state};
}

// One shared counter. Each ticket can change hands between any two steps.
function createCocoaGame(){
  const crew=new Map();
  const duration=90;
  let orders=[],round=0,serial=0,left=0,score=0,combo=0,longest=0,cups=0,lost=0,teamwork=0;
  let event='',eventTime=0;
  function ticket(slot){
    const id=++serial;
    const recipe=[0,1,2].map((_,k)=>id===1?0:Math.floor(Math.random()*3));
    const patience=38+slot*6;
    return {id,recipe,step:0,patience,life:patience,perfect:0,workers:[],heat:0};
  }
  function reset(){
    round++;
    score=combo=longest=cups=lost=teamwork=eventTime=0;
    event='';
    left=duration;
    orders=[0,1,2].map(ticket);
    let i=0;
    for(const person of crew.values())Object.assign(person,{slot:i++%3,steps:0,wait:0,note:''});
  }
  function join(id){
    if(crew.has(id))return;
    const loads=[0,0,0];
    for(const p of crew.values())loads[p.slot]++;
    crew.set(id,{id,slot:loads.indexOf(Math.min(...loads)),steps:0,wait:0,note:''});
    if(crew.size===1)reset();
  }
  function leave(id){
    crew.delete(id);
    if(!crew.size){left=0;orders=[]}
  }
  function announce(message){
    event=message;
    eventTime=2;
  }
  function tick(dt){
    if(!crew.size||!left||!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,left);
    left=Math.max(0,left-dt);
    eventTime=Math.max(0,eventTime-dt);
    for(const p of crew.values()){
      p.wait=Math.max(0,p.wait-dt);
      if(!p.wait)p.note='';
    }
    orders.forEach((o,i)=>{
      o.life-=dt;
      o.heat+=dt;
      if(o.life<=0){
        lost++;
        combo=0;
        announce('第 '+(i+1)+' 单超时，已换新单');
        orders[i]=ticket(i);
      }
    });
  }
  function gauge(o){
    const step=o.step;
    if(step===3)return null;
    return {
      phase:(o.heat*(.51+.09*step))%2,
      center:.26+((o.recipe[step]+step)%3)*.24,
      radius:.185-step*.025
    };
  }
  function action(id,payload){
    const p=crew.get(id);
    if(!p||payload?.round!==round)return;
    if(!left){
      if(payload.type==='again')reset();
      return;
    }
    const {type,slot}=payload;
    if(!Number.isInteger(slot)||slot<0||slot>2)return;
    if(type==='pick'){p.slot=slot;return}
    if(type!=='brew'||slot!==p.slot||p.wait>0)return;
    const o=orders[slot];
    // Guard against a delayed press resolving the next cook's step.
    if(payload.ticket!==o.id||payload.step!==o.step)return;
    p.wait=.32;
    if(o.step===3){
      const shared=o.workers.some(uid=>uid!==id);
      if(shared)teamwork++;
      cups++;
      longest=Math.max(longest,++combo);
      const bonus=50+Math.ceil(o.life)+8*o.perfect+Math.min(5,combo-1)*10+(shared?25:0);
      score+=bonus;
      announce((shared?'合做':'送出')+'第 '+(slot+1)+' 单  +'+bonus+(shared?'（协作 +25）':''));
      orders[slot]=ticket(slot);
      p.steps++;
      return;
    }
    const {phase,center,radius}=gauge(o);
    const delta=Math.abs(1-Math.abs(phase-1)-center);
    const wrong=payload.ingredient!==o.recipe[o.step];
    // Allow roughly one network tick of travel near the band edges.
    if(wrong||delta>radius+.055){
      p.wait=.6;
      p.note=wrong?'配料不对，按 ↑ ↓ 换料':'错过火候，等光点回到金区';
      return;
    }
    if(delta<.067)o.perfect++;
    if(!o.workers.includes(id))o.workers.push(id);
    p.steps++;
    p.note=delta<.067?'完美火候 +8':'完成一步';
    o.step++;
    o.heat=0;
    if(o.step===3)o.life=Math.min(o.life,12);
  }
  function state(){
    return {round,left,score,combo,longest,cups,lost,teamwork,event:eventTime>0?event:'',
      crew:Array.from(crew.values(),p=>({...p})),
      orders:orders.map(o=>({id:o.id,recipe:o.recipe.slice(),step:o.step,life:o.life,
        gauge:gauge(o),helpers:o.workers.length}))};
  }
  return {join,leave,action,tick,state};
}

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
