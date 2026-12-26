'use strict';

function starWalk(camera,send,flash){
  const rules=starRelay(),card=document.querySelector('#starWalk');
  const title=card.querySelector('strong'),hint=card.querySelector('span');
  let state=rules.initial(),goals=rules.next(state),online=false,offset=0,nextSend=0;
  let lastTime=0,hidden=false,best=0,burst=null,tracked=null,attempt=null;
  const toggle=document.querySelector('#showRelay');
  try{toggle.checked=localStorage.getItem('eve.relay')!=='off'}catch{}
  hidden=!toggle.checked;
  toggle.onchange=()=>{
    hidden=!toggle.checked;
    tracked=attempt=burst=null;
    lastTime=0;
    try{localStorage.setItem('eve.relay',hidden?'off':'on')}catch{}
  };
  try{best=Number(localStorage.getItem('eve.relayBest'))||0}catch{}
  const now=()=>Date.now()+offset;
  const clock=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
  function sync(value,serverTime){
    if(!value){
      // Continue the current course offline while waiting for the next snapshot.
      online=false;return;
    }
    const joining=!online;
    if(joining){tracked=attempt=burst=null;lastTime=0}
    online=true;offset=serverTime-Date.now();
    state=value;
    changed(joining);
  }
  function changed(silent=false){
    const old=goals;
    goals=rules.next(state);
    nextSend=0;
    if(!state.last){tracked=attempt=burst=null;return}
    const previous=old.find(g=>g.id===state.last.id);
    if(!silent&&!hidden&&previous){
      burst={...previous,at:now()};
      // A neighbour reaching a checkpoint shouldn't pin a route for bystanders.
      if(attempt?.id===previous.id&&now()-attempt.at<3000){
        tracked=previous.i;attempt=null;
      }
      if(state.finish===null&&tracked===previous.i)flash(state.last.who+' 点亮了'+previous.name+' · '+(previous.j+1));
    }
    if(state.finish!==null&&!silent&&!hidden){
      const elapsed=state.finish-state.start;
      best=Math.min(best||Infinity,elapsed);
      try{localStorage.setItem('eve.relayBest',String(best))}catch{}
      flash('全城亮灯！抬头看烟花');
    }
  }
  function reach(id){
    const time=now();
    if(time<nextSend)return;
    nextSend=time+600;
    attempt={id,at:time};
    if(online){send(id);return}
    if(rules.advance(state,{...camera,id:0,nickname:camera.nickname||'我',scene:1},id,time))changed();
  }
  function targets(){
    if(hidden||camera.inside)return [];
    return goals.filter(g=>g.hit&&g.active!==false&&Math.hypot(camera.x-g.x,camera.z-g.z)<24)
      .map(g=>({id:g.id,x:g.x,y:1.72,z:g.z,r:.68}));
  }
  function hit(id){
    if(!goals.some(g=>g.hit&&g.id===id))return false;
    reach(id);return true;
  }
  // Flat enamel inlays replace the floating gates. Only throwable targets
  // need a star at eye height. The original collection radii still apply.
  function marker(g,goal,t,lit=false){
    const {x,z,color}=goal,dist=Math.hypot(x-camera.x,z-camera.z);
    if(dist>(lit?14:goal.hit?44:28))return;
    const active=goal.active!==false,c=active?color:0x66718a;
    const r=lit?.155:.38,center=[x,.053,z];
    const tip=(i,scale)=>{
      const a=i*tau/8,d=r*scale*(i%2?.32:1);
      return [x+d*Math.sin(a),.046,z+d*Math.cos(a)];
    };
    for(let i=0;i<8;i++){
      const a=tip(i,.82),b=tip(i+1,.82);
      g.face(center,a,b,null,i%2?c:0xffedc4,1);
      if(!lit)g.face(a,b,tip(i+1,1),tip(i,1),0x996837,0,[0,1,0]);
    }
    if(lit)return;
    const pulse=active&&!reduced.matches?.12*Math.sin(t*2.6):0;
    g.point(x,.082,z,c,.095,.78+pulse);
    if(!goal.hit)return;
    const angle=Math.atan2(camera.x-x,camera.z-z),dx=Math.cos(angle),dz=-Math.sin(angle);
    const p=i=>{
      const a=i*tau/10,u=(i%2?.126:.286)*Math.sin(a);
      return [x+dx*u,1.72+(i%2?.126:.286)*Math.cos(a),z+dz*u];
    };
    for(let i=0;i<10;i++)g.face([x,1.72,z],p(i),p(i+1),null,i%2&&active?0xffedc4:c,1);
    if(active)g.point(x,1.72,z,c,.133,.82+pulse);
  }
  function celebrate(g,age){
    const palette=[0xffbc57,0x75ddff,0xff6387,0xd296ff,0x83ffc1];
    for(let i=0;i<30;i++){
      const t=age-i*.88;
      if(t<0||t>3.45)continue;
      const x=(i%2?1:-1)*(9+14*Math.sin(i*9.7)),z=-149+18*Math.cos(i*5.71);
      const y=23+12*Math.sin(i*2.43),c=palette[i%palette.length];
      if(t<.8){
        for(let k=0;k<9;k++)g.point(x,2+(y-2)*t/.8-k*.46,z,c,.17,1.66-.17*k);
        continue;
      }
      const f=t-.8;
      for(let j=0;j<72;j++){
        const u=j*2.39996,h=1-(j+.5)/36,r=Math.sqrt(1-h*h);
        for(let k=0;k<3;k++){
          const v=Math.max(0,f-k*.057),s=(1-Math.exp(-v*1.34))*(8+i%4*1.28);
          g.point(x+s*Math.sin(u)*r,y+s*h-2.51*v*v,z+s*Math.cos(u)*r,c,.18,(1-k*.27)*(2.7-f)*.88);
        }
      }
    }
  }
  function update(g,show,request){
    const time=now(),t=time*.001;
    if(!online&&rules.reset(state,time))changed();
    const localTask=request&&(hidden||state.finish===null);
    if(localTask||hidden||camera.inside||state.finish!==null)card.hidden=!show||hidden&&!localTask;
    card.classList.toggle('compact',!localTask&&state.finish===null);
    if(localTask){
      title.textContent=request[0];hint.textContent=request[1];
      lastTime=0;
    }
    if(camera.inside||hidden)return;
    if(state.finish!==null){
      if(!reduced.matches)celebrate(g,(time-state.finish)*.001);
      if(time>=lastTime){
        title.textContent='全城亮灯  ·  '+clock(state.finish-state.start)+'  最快 '+clock(best||state.best);
        hint.textContent=state.leaders.slice(0,2).map(p=>p.name+' '+p.points+' 分').join(' · ')+'  /  '+Math.max(0,Math.ceil(30-(time-state.finish)*.001))+'s';
        lastTime=time+200;
      }
    }
    for(let i=0;i<3;i++)for(let j=0;j<state.progress[i];j++)marker(g,rules.step(state,i,j),t,true);
    if(!reduced.matches&&burst&&time-burst.at<1080){
      const f=(time-burst.at)*.001;
      for(let i=0;i<12;i++)g.point(burst.x+Math.cos(i*2.4)*f*.69,.1+f*(1.2+i%4*.4)-1.5*f*f,
        burst.z+Math.sin(i*2.4)*f*.69,burst.color,.054,1.08-f);
    }
    if(!goals.length)return;
    let nearest=Infinity,guide;
    for(const goal of goals){
      marker(g,goal,t);
      if(goal.active===false)continue;
      const d=Math.hypot(camera.x-goal.x,camera.z-goal.z);
      if(show&&!goal.hit&&d<1.82)reach(goal.id);
      const cost=d<5?d:d+(tracked!==null&&tracked!==goal.i?500:0);
      if(cost<nearest){nearest=cost;guide=goal}
    }
    if(localTask||!guide)return;
    // When exploring, show just a nearby hint. Full progress lives on the map.
    card.hidden=!show||tracked===null&&nearest>(guide.hit?14:5);
    if(card.hidden||time<lastTime)return;
    lastTime=time+100;
    const dx=guide.x-camera.x,dz=guide.z-camera.z,dist=Math.hypot(dx,dz);
    const a=Math.atan2(dx,-dz)-camera.yaw;
    const arrow='↑↗→↘↓↙←↖'[(Math.round(a*4/Math.PI)%8+8)%8];
    const count=state.progress.reduce((a,b)=>a+b,0)+state.chord;
    title.textContent='✦ '+count+'/18';
    hint.textContent=guide.hit&&dist<=15?'雪球击星 '+arrow:!guide.hit&&dist<5?'踩亮地星 '+arrow:arrow+' '+guide.name+' '+Math.round(dist)+'m';
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function drawMap(pen){
    if(hidden)return;
    pen.save();pen.textAlign="center";
    for(const goal of goals){
      if(goal.active===false)continue;
      const color='#'+goal.color.toString(16).padStart(6,'0');
      pen.beginPath();pen.arc(goal.x,goal.z,6,0,tau);
      pen.strokeStyle=color;pen.lineWidth=2;pen.stroke();
      pen.fillStyle=color;pen.fillText(goal.hit?'★':'◆',goal.x,goal.z+3.4);
    }
    pen.restore();
  }
  function progress(){
    if(hidden)return '';
    const count=state.progress.reduce((a,b)=>a+b,0)+state.chord;
    return '星灯 '+count+'/18'+(state.start===null?'  踩亮地星出发':'  '+clock((state.finish??now())-state.start));
  }
  function clear(){
    state=rules.initial();goals=rules.next(state);tracked=attempt=burst=null;
    offset=lastTime=nextSend=0;online=false;card.hidden=true;
  }
  return {sync,update,hit,targets,drawMap,progress,clear,now};
}
