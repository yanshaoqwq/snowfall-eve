'use strict';

function eveMoment(ms){
  const local=ms+8*3600000,day=new Date(local);
  if(day.getUTCMonth()!==11)return null;
  const date=day.getUTCDate(),hour=day.getUTCHours();
  if(!(date===24&&hour>=18||date===25))return null;
  const start=local-local%1800000,age=(local-start)/1000;
  const midnight=start%86400000===0,duration=midnight?180:75;
  const next=new Date(start+1800000);
  if(age>=duration&&next.getUTCDate()===26)return null;
  return {start:start-8*3600000,age,duration,midnight,live:age<duration,
    remaining:Math.ceil(1800-age),next:next.toISOString().slice(11,16)};
}

function eveShow(camera,company,ambient,now){
  const card=document.querySelector('#eve'),toggle=document.querySelector('#showEve');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const sites=[[5,-58],[0,-155],[2,92],[-86,-15],[84,-47],[-10,-245],[110,117],[-114,117]];
  const colors=[0xffca72,0x9aeaff,0xff889f,0xc4aaff,0xffefd3];
  let lamps=[],lastStrike=-1,last='',previous=0;
  try{toggle.checked=localStorage.getItem('eve.show')!=='off'}catch{}
  toggle.onchange=()=>{
    try{localStorage.setItem('eve.show',toggle.checked?'on':'off')}catch{}
  };
  function load(rows){
    lamps=rows.map(([x,y,z])=>[x,y,z,Math.hypot(x+.9,z+151)/32]);
  }
  function fireworks(g,show){
    const {age,duration,midnight}=show;
    const spacing=midnight?.86:1.38;
    for(const [index,[cx,cz]] of sites.entries()){
      if(Math.hypot(cx-camera.x,cz-camera.z)>135)continue;
      const local=age-.13*index;
      for(let i=Math.floor(local/spacing);i>=0&&local-i*spacing<4.3;i--){
        if(i*spacing>duration-4.3)continue;
        const seed=i+index*17,t=local-i*spacing;
        const x=cx+Math.sin(seed*5.01)*17,z=cz+Math.sin(seed*3.91)*9;
        const y=24+6*Math.sin(seed*2.33)+(index===1?15:0);
        const color=colors[seed%colors.length];
        if(t<1.1){
          for(let k=0;k<12;k++){
            const v=Math.max(0,(t-k*.022)/1.1);
            g.point(x,3+(y-3)*v*(1.4-.4*v),z,color,.21,2-k*.15);
          }
          continue;
        }
        const f=t-1.1,n=camera.touch?44:84;
        for(let j=0;j<n;j++){
          const ring=seed%3===1,a=ring?j*2*Math.PI/n:j*2.39996;
          const h=ring?Math.cos(a):1-2*(j+.5)/n,r=ring?1:Math.sqrt(1-h*h);
          const speed=ring?10+2.5*Math.cos(6*a):9+seed%5;
          for(let k=0;k<(camera.touch?2:3);k++){
            const u=Math.max(0,f-k*.066),s=speed*(1-Math.exp(-1.43*u));
            g.point(x+s*r*Math.sin(a)+.68*u,y+s*h-1.88*u*u,z+(ring?0:s*r*Math.cos(a)),
              j%7?color:0xffefcb,.213,(3.2-f)*(1-.28*k));
          }
        }
      }
    }
  }
  function wish(g,p,left){
    if(!(left>0)||Math.hypot(p.x-camera.x,p.z-camera.z)>42)return;
    const t=1.7-left,y=p.y+.3+1.65*t+1.4*t*t;
    const x=p.x+Math.sin(p.yaw)*2+.25*Math.sin(t*3),z=p.z-Math.cos(p.yaw)*2;
    g.glow(x,y,z,0xffb854,1.15,left*.38);
    star(g,x,y,z,.15*Math.min(1,left*3));
  }
  function update(g,walking,clear){
    const ms=now(),show=toggle.checked&&!document.hidden&&eveMoment(ms);
    const continuous=previous&&ms-previous<750;
    previous=walking&&show?ms:0;
    if(!show){card.hidden=true;return}
    const {remaining,live,midnight,age,start,duration,next}=show;
    const countdown=remaining<=60;
    card.hidden=!clear||walking&&!countdown&&(!live||age>10&&age<duration-6);
    const label=live?(midnight?'圣诞快乐':'雪夜灯会'):countdown?'灯会倒计时':'下一场灯会';
    const text=live?(age>=duration-6?'愿你平安':'全城亮灯'):countdown?remaining+' 秒':next+' 北京时间';
    const hint=walking&&live&&!reduced.matches?(camera.touch?'点招手，放飞一颗星':'按 H，放飞一颗星'):'';
    if(!card.hidden&&last!==label+text+hint){
      last=label+text+hint;
      card.children[0].textContent=label;card.children[1].textContent=text;card.children[2].textContent=hint;
    }
    if(!walking)return;
    if(countdown&&remaining<=12)ambient.clockBell(false);
    if(!live)return;
    const beat=Math.floor(age/3),strike=start+beat*3000;
    if(beat<(midnight?12:3)&&age-beat*3<.65&&strike>lastStrike){
      lastStrike=strike;
      ambient.clockBell(!!continuous);
    }
    for(const [x,y,z,delay] of lamps){
      const dx=camera.x-x,dz=camera.z-z,d=Math.hypot(dx,dz);
      if(d>100||d<.1)continue;
      const phase=age-delay;
      if(phase<0)continue;
      const c=Math.floor(phase/12)%2?0x92dcff:0xffbb5b;
      const power=Math.min(1,(duration-age)/2)*(reduced.matches?.36:.26+.66*Math.exp(-(phase%12)*.8));
      g.glow(x+dx*.33/d,y,z+dz*.33/d,c,4.6,power);
    }
    if(reduced.matches)return;
    fireworks(g,show);
    wish(g,camera,company.waveLeft());
    for(const p of company.people())wish(g,p,p.wave);
  }
  return {load,update};
}
