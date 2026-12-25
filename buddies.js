'use strict';

// Reusable curved surfaces for small ornaments, fruit and packed snow.
const winterRounds=new Map();
function winterRound(g,x,y,z,w,h,d,c,n=10,fruit=false){
  const key=n+(fruit?100:0);
  if(!winterRounds.has(key)){
    const mesh=[],steps=Math.ceil(n*.65);
    let last;
    for(let j=0;j<=steps;j++){
      const a=Math.PI*(j/steps-.5),v=Math.sin(a),r=Math.cos(a),row=[];
      for(let i=0;i<n;i++){
        const u=tau*i/n,l=Math.sin(u),k=Math.cos(u);
        const radius=r*(fruit?1+.17*v+.036*Math.cos(5*u):1);
        row.push([l*radius,fruit?v-.29*v**9:v,k*radius,[r*l,v,r*k]]);
      }
      if(last)for(let i=0;i<n;i++){
        const next=(i+1)%n;
        if(j>1)mesh.push(last[i],last[next],row[i]);
        if(j<steps)mesh.push(last[next],row[next],row[i]);
      }
      last=row;
    }
    winterRounds.set(key,mesh);
  }
  for(const v of winterRounds.get(key))
    g.vertex([x+v[0]*w,y+v[1]*h,z+v[2]*d],v[3],c,0,0,5.03);
}

function peaceApples(camera,company,flash){
  const status=document.querySelector('#appleStatus');
  const tree={x:11.9,z:-25};
  const rules=starRelay(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let state=null,t=0,last=-1,glitter=0,thanks=0,offset=0,celebrate=false;
  let basketFruit=false,placeAt=0;
  const now=()=>Date.now()+offset;
  function rabbit(){
    if(!state||camera.inside||state.chase?.finish||distance()>35)return;
    const time=now();
    return rules.hare(state.chase||{start:time},time);
  }
  function targets(){
    const p=rabbit();
    return p?[p]:[];
  }
  const distance=()=>Math.hypot(tree.x-camera.x,tree.z-camera.z);
  function sync(message){
    state=message;
    if(!state){status.hidden=true;glitter=thanks=placeAt=0;basketFruit=false;return}
    offset=state.now-Date.now();
    // The depositor can see the gift, even though only others may collect it.
    // Wait for the mittens to lower before showing the fruit in the basket.
    const next=state.basketFruit??state.waiting;
    if(state.event==='left')placeAt=t+.2;
    if(!next||state.event==='taken')placeAt=0;
    if(!placeAt)basketFruit=next;
    if(!state.event)return;
    const {event,who}=state;
    const fruit=state.gold||state.held==='gold'?'金苹果':'平安果';
    const messages={
      won:'抓到雪兔了！金苹果可以送给朋友，或寄存在平安树下',
      escaped:'雪兔逃回树下了，再打中它就能重来',
      picked:'摘到一颗平安果，面向朋友送给他吧',
      taken:'收到陌生人留下的'+fruit+'，愿你今晚平安',
      left:'苹果已放进树下的礼篮，等下一位旅人来取',
      sent:'你送给了「'+who+'」一颗'+fruit,
      received:'「'+who+'」送你一颗'+fruit+'，祝你平安！',
      busy:'朋友刚收到祝福，稍等几秒再送吧',full:'树下的礼篮已经满了',
      miss:'再靠近一些，面向对方试试',changed:'礼篮刚刚变了，请再试一次'
    };
    if(event==='received'||event==='taken')thanks=6;
    if(['received','taken','sent','left','picked','won'].includes(event)){
      celebrate=fruit==='金苹果';glitter=1.55;
    }
    if(messages[event])flash(messages[event]);
  }
  function action(){
    if(!state)return;
    if(state.held){
      let winner,score=Infinity;
      for(const p of company.people()){
        const dx=p.x-camera.x,dz=p.z-camera.z,d=Math.hypot(dx,dz);
        if(d>3||d<.12||Math.abs(p.y-camera.y)>1.6||Math.abs((p.base||0)-(camera.base||0))>.05)continue;
        const facing=(dx*Math.sin(camera.yaw)-dz*Math.cos(camera.yaw))/d;
        const cost=d+6*(1-facing);
        if(facing>.78&&cost<score){winner=p;score=cost}
      }
      if(winner)return ['give',(state.held==='gold'?'送金果':'送苹果')+' · '+(winner.nickname||'旅人'+winner.id),winner.id];
    }
    if(camera.inside||distance()>7.65)return;
    // Across the fence the bell stand shares the tree's interaction radius.
    // Only offer the basket here when the player looks back at the tree.
    if(camera.x>17.3&&Math.sin(camera.yaw)*(tree.x-camera.x)-Math.cos(camera.yaw)*(tree.z-camera.z)<=0)return;
    if(state.held)return ['leave','寄存 · 留给下一位旅人'];
    return state.waiting?['take','收下 · 旅人留下的苹果']:['pick','摘苹果 · 平安树'];
  }
  function act(){
    const a=action();
    if(!a)return false;
    const time=performance.now()*.001;
    if(time-last>.65){
      last=time;
      if(!company.apple(a[0],a[2]))flash('公共街区正在重连');
    }else flash('慢一点，稍后再按一次');
    return true;
  }
  function update(dt,g,show,animal){
    t+=dt;glitter=Math.max(0,glitter-dt);thanks=Math.max(0,thanks-dt);
    const dist=distance();
    let text='';
    if(state&&show){
      if(thanks>0)text='🍎  收到一份平安祝福';
      else if(state.held)text=(state.held==='gold'?'✨ 金苹果  ':'🍎  ')+(dist<8?'面向朋友送出，或寄存树下':'走近朋友送出');
      else if(dist<38&&!camera.inside){
        const yaw=Math.atan2(tree.x-camera.x,camera.z-tree.z)-camera.yaw;
        const arrow='↑↗→↘↓↙←↖'[(Math.round(yaw*4/Math.PI)%8+8)%8];
        text='🍎  '+(state.waiting?'有人留下苹果':'平安树摘苹果')+'  '+arrow+' '+Math.round(dist)+' m';
      }
    }
    if(status.textContent!==text)status.textContent=text;
    status.hidden=!text;
    if(glitter>0&&!reduced.matches){
      const age=1.55-glitter;
      for(let i=0;i<24;i++){
        const a=camera.yaw+(i%2?1:-1)*(.09+.37*age+i*.004);
        if(celebrate){
          const b=i*tau/24,u=.42*Math.sin(b)**3*(1+age*.55);
          const v=.025*(13*Math.cos(b)-5*Math.cos(2*b)-2*Math.cos(3*b)-Math.cos(4*b));
          g.point(camera.x+Math.sin(camera.yaw)*1.6+u*Math.cos(camera.yaw),camera.y+v+age*.37-.26,
            camera.z-Math.cos(camera.yaw)*1.6+u*Math.sin(camera.yaw),0xffd763,.07,glitter*1.34);
        }else g.point(camera.x+Math.sin(a)*1.45,camera.y-.42+age*(.52+.094*(i%7))-.17*age*age,
          camera.z-Math.cos(a)*1.45,i%3?0xffba59:0xff426b,.038,glitter*.8);
      }
    }
    if(!state||camera.inside||dist>42)return;
    if(placeAt&&t>=placeAt){basketFruit=state.basketFruit??state.waiting;placeAt=0}
    if(basketFruit){
      const {x,z}=peaceBasket;
      winterRound(g,x,.913,z+.069,.119,.14,.119,basketFruit==='gold'?0xffb622:0xf13849,dist<14?18:8,true);
      g.rod([x,.99,z+.069],[x+.023,1.065,z+.064],.01,0x48291d,5);
      winterRound(g,x+.064,1.042,z+.059,.055,.016,.029,0x62a748,7);
      g.point(x,1.139,z+.074,0xffcc65,.043,.99);
    }
    for(let i=0;i<9;i++){
      const a=tau*i/9,x=tree.x+Math.sin(a)*5.18,z=tree.z+Math.cos(a)*5.18;
      const y=(i===0?2.23:1.59+.24*(i%3))+.046*Math.sin(t*1.9+i);
      g.rod([x,y+.27,z],[x-.38*Math.sin(a),y+1.85,z-.38*Math.cos(a)],.009,0xfbc070,4);
      winterRound(g,x,y,z,.226,.264,.226,0xf52344,dist<15?16:8,true);
      g.rod([x,y+.16,z],[x+.032,y+.31,z],.019,0x62341e,6);
      winterRound(g,x+.106,y+.257,z,.102,.036,.056,0x61bc69,7);
      g.glow(x,y,z,0xff542f,1.38,.54);
      g.point(x,y+.36,z,0xffd982,.067,1.5);
    }
    const p=rabbit();
    if(!p)return;
    const dx=p.x-camera.x,dz=p.z-camera.z,d=Math.hypot(dx,dz);
    const a=Math.atan2(-dx,-dz),b=Math.sin(a),c=Math.cos(a);
    animal(g,0,p.x,p.z,3,1.1,p.y-1.02,0);
    const x=p.x+b*.55,z=p.z+c*.55,y=p.y-.36;
    winterRound(g,x,y,z,.287,.328,.287,0xffac21,14,true);
    g.rod([x,y+.21,z],[x+.055,y+.357,z],.028,0x784121,6);
    winterRound(g,x+.131,y+.32,z,.12,.043,.086,0xb7de4a,8);
    g.glow(x,y,z,0xffb82b,1.5,.87);
    if(!show)return;
    if(state.chase){
      const seconds=Math.max(0,Math.ceil((state.chase.start+30000-now())/1000));
      const dir=Math.atan2(dx,-dz)-camera.yaw;
      const arrow='↑↗→↘↓↙←↖'[(Math.round(dir*4/Math.PI)%8+8)%8];
      return ['追回金苹果  '+state.chase.hits+'/3   ·   '+seconds+' 秒',arrow+' 雪兔 '+Math.round(d)+' m  ·  雪球合击'];
    }
    if(d<14&&dx*Math.sin(camera.yaw)-dz*Math.cos(camera.yaw)>d*.55)
      return ['雪兔偷走了金苹果！','用雪球打中它，开始追逐'];
  }
  return {sync,prompt:()=>action()?.[1],act,update,targets};
}

function snowBuddies(camera,company,flash){
  const spots=[
    {x:-6.15,z:-1.7,name:'雪兔',color:0xe64862},
    {x:-4,z:-55,name:'雪猫',color:0x2cae95},
    {x:4,z:-115,name:'雪熊',color:0x5580e2}
  ];
  const picker=document.querySelector('#buddy'),toggle=document.querySelector('#showBuddies');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const followers=new Map();
  let t=0,progress=[0,0,0],chosen=0,burst;
  try{
    const saved=JSON.parse(localStorage.getItem('eve.buddies'));
    if(saved&&Array.isArray(saved.progress)){
      progress=spots.map((_,i)=>[1,2,3].includes(saved.progress[i])?saved.progress[i]:0);
      if(Number.isInteger(saved.chosen)&&progress[saved.chosen-1]===3)chosen=saved.chosen;
      toggle.checked=!saved.hidden;
    }
  }catch{}
  spots.forEach((s,i)=>picker.add(new Option(s.name,i+1)));
  function refresh(){
    camera.buddy=toggle.checked?chosen:0;
    picker.disabled=!toggle.checked;
    spots.forEach((s,i)=>{
      const opt=picker.options[i+1];
      opt.disabled=progress[i]<3;
      opt.textContent=s.name+(opt.disabled?' · '+progress[i]+'/3':'');
    });
    picker.value=String(chosen);
    try{localStorage.setItem('eve.buddies',JSON.stringify({progress,chosen,hidden:!toggle.checked}))}catch{}
  }
  refresh();
  picker.onchange=()=>{chosen=Number(picker.value);refresh()};
  toggle.onchange=refresh;
  function target(i){
    const s=spots[i],j=progress[i],shift=reduced.matches?0:i*.51*Math.sin(t*(1.2+i*.32)+j);
    return {x:s.x+shift,y:[2.35,1.78,2.19][j],z:s.z,r:[.82,.64,.52][i],id:'buddy:'+i};
  }
  const dist=s=>Math.hypot(camera.x-s.x,camera.z-s.z);
  function targets(){
    if(!toggle.checked||camera.inside)return [];
    const out=[];
    for(let i=0;i<3;i++)if(progress[i]<3&&dist(spots[i])<20)out.push(target(i));
    return out;
  }
  function hit(id){
    const i=spots.findIndex((_,j)=>id==='buddy:'+j);
    if(i<0)return false;
    if(!toggle.checked||camera.inside||progress[i]===3||dist(spots[i])>=20)return true;
    const s=spots[i];
    burst={...target(i),t};
    progress[i]++;
    if(progress[i]===3){
      chosen=i+1;
      followers.set(camera,{x:s.x,z:s.z});
      flash(s.name+' 跟上你了！'+(camera.touch?'点招手':'按 H')+' 和它打招呼');
    }else flash(progress[i]===1?'堆好身子了，再来一球！':'最后一球，给'+s.name+'系上围巾');
    refresh();return true;
  }
  function animal(g,i,x,z,stage,size,hop=0,wave=0){
    const s=spots[i],a=Math.atan2(camera.x-x,camera.z-z),c=Math.cos(a),b=Math.sin(a);
    const ball=(u,h,v,w,r,d,col,n=7)=>winterRound(g,x+size*(u*c+v*b),hop+size*h,z+size*(v*c-u*b),
      w*size,r*size,d*size,col,n);
    const white=0xe6f5ff,coal=0x28233b;
    ball(0,.32,0,.433,stage?.43:.284,.43,white,12);
    if(stage===0)return;
    for(const k of [-1,1]){
      ball(k*.206,.115,.28,.16,.112,.157,white);
      ball(k*.41,.43+(k===1?wave*.31:0),.05,.127,.154,.127,white);
    }
    ball(0,.39,.433,.043,.043,.043,coal);
    if(stage<2)return;
    ball(0,.94,0,.492,.443,.492,white,14);
    for(const k of [-1,1]){
      if(i===0){
        ball(k*.219,1.46,0,.141,.353,.141,white,10);
        ball(k*.219,1.49,.096,.077,.244,.077,0xff9fb5);
      }else if(i===1){
        const tip=[x+size*k*.405*c,hop+size*1.55,z-size*k*.405*b];
        g.rod([x+size*k*.26*c,hop+size*1.2,z-size*k*.26*b],tip,.19*size,white,12,.021*size,5);
        for(let j=0;j<2;j++)g.rod([x+size*(k*.26*c+.39*b),hop+size*(.84+j*.052),z+size*(.39*c-k*.26*b)],
          [x+size*(k*.57*c+.4*b),hop+size*(.8+j*.13),z+size*(.4*c-k*.57*b)],.011*size,coal,4);
      }else{
        ball(k*.36,1.265,0,.177,.173,.177,white,10);
        ball(k*.36,1.28,.114,.094,.09,.094,0xb28977);
      }
      ball(k*.163,.98,.455,.051,wave>.72?.019:.072,.051,coal,8);
      ball(k*.169,.999,.5,.013,.013,.013,0xffffff,5);
      ball(k*.269,.873,.393,.065,.034,.046,0xff98ae);
    }
    ball(0,.881,.485,.049,.032,.042,i===2?coal:0xd15e69);
    if(stage===3){
      ball(0,.615,0,.45,.099,.45,s.color,12);
      ball(.167,.495,.388,.084,.195,.084,s.color);
      ball(.167,.384,.408,.087,.019,.087,0xffe199);
    }
  }
  function follow(g,p,key,dt,slide,wave){
    if(!p.buddy||p.base||dist(p)>15){followers.delete(key);return}
    const c=Math.cos(p.yaw),b=Math.sin(p.yaw);
    let f=followers.get(key);
    if(!f||Math.hypot(f.x-p.x,f.z-p.z)>5){
      f={x:p.x,z:p.z};
      followers.set(key,f);
    }
    f.seen=t;
    const side=p===camera?.71:-.82;
    const dx=p.x+c*side+b*1.45-f.x,dz=p.z+b*side-c*1.45-f.z;
    const length=Math.hypot(dx,dz),fraction=Math.min(1-Math.exp(-dt*5),dt*6/Math.max(.01,length));
    slide(f,dx*fraction,dz*fraction);
    if(dist(f)<.58)return;
    const jump=reduced.matches?0:Math.abs(Math.sin(t*7))*(Math.min(.105,length*.14)+(wave>0?.207:0));
    animal(g,p.buddy-1,f.x,f.z,3,.48,jump,wave>0?.85:0);
  }
  function update(dt,g,slide,show,ready){
    t+=dt;
    if(!toggle.checked||camera.inside){followers.clear();return}
    let task;
    for(let i=0;i<3;i++){
      const s=spots[i],d=dist(s);
      if(progress[i]===3||d>36)continue;
      const goal=target(i);
      animal(g,i,s.x,s.z,progress[i],.91);
      const facing=(s.x-camera.x)*Math.sin(camera.yaw)-(s.z-camera.z)*Math.cos(camera.yaw);
      // Keep the forgiving hit radius, but leave the skyline clear. The
      // little gold pin faces the player from either side of the crossing.
      if(d<20){
        const r=ready?.17:.115,angle=Math.atan2(camera.x-goal.x,camera.z-goal.z);
        const point=i=>{
          const a=i*tau/10,l=i%2?r*.46:r,u=l*Math.sin(a);
          return [goal.x+u*Math.cos(angle),goal.y+l*Math.cos(a),goal.z-u*Math.sin(angle)];
        };
        for(let k=0;k<10;k++)g.face([goal.x,goal.y,goal.z],point(k),point(k+1),null,k%2?0xffb234:0xffe38c,1);
        g.point(goal.x,goal.y,goal.z,0xffc875,.048,.8);
      }
      if(show&&d<(ready?13:4.6)&&facing>d*.54){
        const hint=ready?(camera.touch?'对准金星，点抛雪':'对准金星，左键抛出'):(camera.touch?'点捧雪，再抛向金星':'按 E 捧雪，抛向金星');
        task=['堆一只'+s.name+'陪你走  '+progress[i]+'/3',hint];
      }
    }
    if(burst&&t-burst.t<1&&!reduced.matches){
      const q=t-burst.t;
      for(let i=0;i<30;i++)g.point(burst.x+Math.sin(i*2.4)*q,burst.y+q*(i%6)-4*q*q,
        burst.z+Math.cos(i*2.4)*q,0xffd190,.07,1.4*(1-q));
    }
    follow(g,camera,camera,dt,slide,company.waveLeft());
    for(const p of company.people())follow(g,p,p.id,dt,slide,p.wave);
    for(const [key,f] of followers)if(f.seen!==t)followers.delete(key);
    return task;
  }
  function drawMap(pen,local=false){
    if(!toggle.checked)return;
    pen.save();
    spots.forEach((s,i)=>{
      if(progress[i]===3)return;
      pen.fillStyle='#ffe3a7';
      const label='✦ '+s.name+' '+progress[i]+'/3';
      const x=s.x+7,z=s.z+(local?5:i===1?-6:12);
      pen.strokeText(label,x,z);
      pen.fillText(label,x,z);
    });
    pen.restore();
  }
  return {targets,hit,update,drawMap,animal};
}
