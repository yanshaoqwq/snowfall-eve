// Only the current participant can advance the melody. Issuing a new token on
// each transition also invalidates duplicate and late hits from an older turn.
export function createBellsGame(){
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
