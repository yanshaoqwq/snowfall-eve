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
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let state=null,t=0,last=-1,glitter=0,thanks=0,celebrate=false;
  let basketFruit=false,placeAt=0;
  const distance=()=>Math.hypot(tree.x-camera.x,tree.z-camera.z);
  function sync(message){
    // Older rooms may include unrelated events. Retain just the gift state.
    state=message&&{held:message.held,waiting:message.waiting,basketFruit:message.basketFruit};
    if(!state){status.hidden=true;glitter=thanks=placeAt=0;basketFruit=false;return}
    const {event,who}=message;
    // The depositor can see the gift, even though only others may collect it.
    // Wait for the mittens to lower before showing the fruit in the basket.
    const next=state.basketFruit??state.waiting;
    if(event==='left')placeAt=t+.2;
    if(!next||event==='taken')placeAt=0;
    if(!placeAt)basketFruit=next;
    if(!event)return;
    const fruit=message.gold||state.held==='gold'?'金苹果':'平安果';
    const messages={
      picked:'摘到一颗平安果，面向朋友送给他吧',
      taken:'收到陌生人留下的'+fruit+'，愿你今晚平安',
      left:'苹果已放进树下的礼篮，等下一位旅人来取',
      sent:'你送给了「'+who+'」一颗'+fruit,
      received:'「'+who+'」送你一颗'+fruit+'，祝你平安！',
      busy:'朋友刚收到祝福，稍等几秒再送吧',full:'树下的礼篮已经满了',
      miss:'再靠近一些，面向对方试试',changed:'礼篮刚刚变了，请再试一次'
    };
    if(event==='received'||event==='taken')thanks=6;
    if(['received','taken','sent','left','picked'].includes(event)){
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
  function update(dt,g,show){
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
  }
  return {sync,prompt:()=>action()?.[1],act,update};
}
