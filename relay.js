'use strict';

// Shared rules for the public square, Node rooms and a disconnected walk.
function starRelay(){
  const routes=[
    {name:'钟塔',color:0x8cdfff,points:[[-7,-4],[-65,0],[-119,-104],[-119,-150],[-69,-224]]},
    {name:'东街',color:0xff9894,points:[[7,-4],[101,0],[119,-70],[119,-166],[48,-221]]},
    {name:'港湾',color:0xffda88,points:[[0,42],[0,102],[0,178],[-6,-44],[-6,-86]]}
  ];
  // Reverse alternating rounds, keeping the first checkpoint near spawn.
  const finale=[[-3,-131],[0,-131],[3,-131]];
  function initial(round=1){
    return {round,progress:[0,0,0],chord:0,start:null,finish:null,leaders:[],best:0};
  }
  function step(state,i,j=state.progress[i]){
    if(j>=5)return null;
    const route=routes[i];
    const [x,z]=route.points[state.round%2===0&&j>0?5-j:j];
    return {x,z,i,j,hit:j===1||j===4,id:'star:'+i+':'+j,name:route.name,color:route.color};
  }
  function next(state){
    if(state.finish!==null)return [];
    const open=routes.map((_,i)=>step(state,i)).filter(Boolean);
    if(open.length)return open;
    const i=(state.round-1+state.chord)%3;
    return finale.map(([x,z],k)=>({x,z,i:k,j:state.chord,hit:true,final:true,active:k===i,
      id:'final:'+k+':'+state.chord,name:'教堂',color:routes[k].color}));
  }
  function advance(state,player,id,now){
    if(player.scene!==1||state.finish!==null)return false;
    const goal=next(state).find(g=>g.id===id);
    if(!goal||goal.active===false)return false;
    const distance=Math.hypot(player.x-goal.x,player.z-goal.z);
    if(!Number.isFinite(distance)||distance>(goal.hit?18:2.3))return false;
    if(state.start===null)state.start=now;
    if(goal.final){
      if(++state.chord===3){
        state.finish=now;
        state.best=Math.min(state.best||Infinity,now-state.start);
      }
    }else state.progress[goal.i]++;
    let score=state.leaders.find(s=>s.id===player.id);
    if(!score){
      score={id:player.id,name:player.nickname||'旅人'+player.id,points:0};
      state.leaders.push(score);
    }
    score.points+=goal.hit?2:1;
    state.leaders.sort((a,b)=>b.points-a.points);
    state.last={id:goal.id,who:score.name,color:goal.i};
    return true;
  }
  function reset(state,now){
    if(state.finish===null||now-state.finish<30000)return false;
    const best=state.best;
    Object.assign(state,initial(state.round+1),{last:null,best});
    return true;
  }
  return {routes,initial,step,next,advance,reset};
}
if(typeof module!=='undefined')module.exports=starRelay;
