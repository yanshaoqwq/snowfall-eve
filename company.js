'use strict';

// Render winter coats and hats in the world mesh so nearby walls occlude
// other visitors. Positions are interpolated between server snapshots.
function paintGuest(g,p,dist){
  const coat=[0xc53840,0x267b83,0x4556a1,0xc17b2c][p.id%4];
  const wool=[0xffde9e,0xff9e63,0xffebe0,0x7de0cb][p.id%4];
  const seated=Number.isInteger(p.seat);
  const yaw=seated?p.seatYaw:p.yaw;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const jump=p.jump=Math.max(0,p.y-1.62);
  const crouch=Math.max(0,1.62-p.y),walk=seated?0:p.walk*Math.sin(p.phase);
  const lift=.036*Math.abs(walk)-crouch+jump;
  const sit=seated?Math.min(1,crouch/.29):0;
  const at=(u,y,v)=>[p.x+u*cos+v*sin,y,p.z+u*sin-v*cos];
  const ring=(y,h,r,top,c,v=0)=>g.rod(at(0,y+lift,v),at(0,y+h+lift,v),r,c,dist>20?7:14,top);
  const dark=0x273347,boots=0x523636,skin=0xffc195;
  for(let i=0;i<14;i++){
    const edge=a=>at(.43*Math.cos(a),.012,.29*Math.sin(a));
    g.face(at(0,.012,0),edge(i*tau/14),edge((i+1)*tau/14),null,0x4a5161,0,[0,1,0]);
  }
  for(const side of [-1,1]){
    const u=.119*side,s=side*walk,step=Math.max(0,s)*.098+jump;
    const forward=s*.28+sit*.47;
    const knee=at(u,.49+jump+(lift-jump)*.42+sit*.18,.052+s*.14+crouch*.42+sit*.24),ankle=at(u,.155+step,forward);
    g.rod(at(u,.862+lift,0),knee,.109,dark,7,.085);
    g.rod(knee,ankle,.085,dark,7,.064);
    g.rod(ankle,at(u,.25+step,forward),.093,boots,8);
    g.rod(at(u,.103+step,forward-.075),at(u,.092+step,forward+.161),.096,boots,8,.083);
    const reach=side>0?Math.max(0,p.throwTime/.42):0;
    const elbow=at(.293*side,1.092+lift+reach*.25,-s*.13);
    const hand=at(.295*side,.885+lift+reach*.68+sit*.12,.115-s*.24+reach*.32+sit*.18);
    g.rod(at(.203*side,1.351+lift,0),elbow,.127,coat,8,.098);
    g.rod(elbow,hand,.098,coat,8,.089);
    g.rod(hand,hand.map((value,i)=>i===1?value-.104:value),.091,wool,8,.05);
  }
  ring(.746,.43,.285,.236,coat);
  ring(1.176,.196,.236,.267,coat);
  ring(1.372,.088,.267,.151,coat);
  ring(.72,.048,.278,.289,wool);
  ring(1.438,.122,.208,.174,wool);
  ring(1.53,.186,.126,.152,skin,.022);
  ring(1.681,.077,.177,.179,wool);
  ring(1.758,.109,.174,.121,coat);
  ring(1.867,.037,.121,.044,coat);
  ring(1.904,.064,.056,.034,wool);
  if(dist<25){
    for(const side of [-1,1]){
      const u=side*.055;
      g.rod(at(u,1.604+lift,.156),at(u,1.637+lift,.156),.012,0x35282c,6);
      g.rod(at(u*2.5,1.569+lift,.035),at(u*2.6,1.69+lift,.033),.033,boots,6);
    }
    for(let j=0;j<5;j++){
      const y=.842+.117*j;
      g.rod(at(.017,y+lift,.286-j*.009),at(.017,y+lift+.027,.286-j*.009),.017,white,6);
    }
    g.rod(at(-.119,1.52+lift,.131),at(-.136,1.13+lift,.238),.076,wool,7);
  }
  paintFrost(g,p,dist,at,lift,walk);
}

function visitors(camera,receive,sync=()=>{},seatTaken=()=>{}){
  const solo=typeof soloActivities==='function'?soloActivities(sync):null;
  let ws,scene,timer,sendIn=0;
  const present=new Map();
  const self={id:0,walk:0,phase:0,throwTime:0,marks:[]};
  function post(message){
    if(ws?.readyState!==1||ws.bufferedAmount>=4096)return false;
    ws.send(JSON.stringify(message));
    return true;
  }
  function move(){
    return post({type:'move',scene,x:camera.x,y:camera.y,z:camera.z,yaw:camera.yaw,seat:camera.seat,seatYaw:camera.seatYaw});
  }
  function send(name,payload){
    if(solo)return solo.send(name,payload);
    if(payload.type==='join'&&!move())return false;
    return post({type:'activity',name,payload});
  }
  function mark({x,y,z}){
    return move()&&post({type:'mark',x,y,z});
  }
  function snapshot(rows){
    const ids=new Set(rows.map(r=>r.id));
    for(const id of present.keys())if(!ids.has(id))present.delete(id);
    for(const pose of rows){
      const p=present.get(pose.id);
      if(!p||Math.hypot(pose.x-p.x,pose.z-p.z)>6){
        present.set(pose.id,{...pose,goal:pose,walk:0,phase:0,throwTime:0});
      }else{
        p.goal=pose;
        p.marks=pose.marks;
        p.seat=pose.seat;p.seatYaw=pose.seatYaw;
      }
    }
  }
  function offline(){
    present.clear();
    self.marks=[];
    sync('bells',null);
    sync('cocoa',null);
  }
  function connect(){
    if(solo)return;
    if(!window.WebSocket||!/^https?:$/.test(location.protocol))return;
    const url=new URL('/visitors',location.href);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const socket=ws=new WebSocket(url);
    socket.onopen=()=>{if(socket===ws)move()};
    socket.onmessage=({data})=>{
      if(socket!==ws)return;
      const msg=JSON.parse(data);
      if(msg.type==='guests'){
        snapshot(msg.guests);
        if(msg.self)Object.assign(self,msg.self);
      }
      if(msg.type==='activity')sync(msg.name,msg.state);
      if(msg.type==='seatTaken')seatTaken(msg.seat);
      if(msg.type==='snow'){
        const p=present.get(msg.owner);
        if(p)p.throwTime=.42;
        receive(msg,'guest:'+msg.owner);
      }
    };
    socket.onclose=()=>{
      if(socket===ws){
        offline();
        timer=setTimeout(connect,4500);
      }
    };
  }
  function clear(){
    solo?.clear();
    clearTimeout(timer);
    ws?.close();ws=null;
    scene=undefined;
    offline();
  }
  function enter(id){
    clear();scene=id;
    Object.assign(self,{x:camera.x,z:camera.z,walk:0,phase:0,throwTime:0});
    connect();
  }
  function throwBall(shot){
    self.throwTime=.42;
    if(move())post({type:'snow',...shot});
  }
  function animate(p,dt,f,travel){
    p.walk+=f*(Math.min(1,travel/Math.max(.001,dt*2))-p.walk);
    p.phase+=travel*3.65;
    p.throwTime=Math.max(0,p.throwTime-dt);
    for(const mark of p.marks)mark.age+=dt;
  }
  function paintSelf(g){
    if(scene===undefined)return;
    // The mirror follows the local camera, without network interpolation.
    paintGuest(g,{...self,x:camera.x,y:camera.y,z:camera.z,yaw:camera.yaw,seat:camera.seat,seatYaw:camera.seatYaw},2);
  }
  function update(dt,g){
    solo?.update(dt);
    sendIn-=dt;
    if(sendIn<=0){move();sendIn=.073}
    const f=1-Math.exp(-dt*18);
    const moved=Math.hypot(camera.x-self.x,camera.z-self.z);
    animate(self,dt,f,moved>6?0:moved);
    self.x=camera.x;self.z=camera.z;
    for(const p of present.values()){
      const a=p.goal,dx=a.x-p.x,dz=a.z-p.z;
      const travel=Math.hypot(dx,dz)*f;
      p.x+=dx*f;p.y+=(a.y-p.y)*f;p.z+=dz*f;
      p.yaw+=Math.atan2(Math.sin(a.yaw-p.yaw),Math.cos(a.yaw-p.yaw))*f;
      animate(p,dt,f,travel);
      const d=Math.hypot(p.x-camera.x,p.z-camera.z);
      if(d>.47&&d<98)paintGuest(g,p,d);
    }
  }
  function targets(){
    const all=[];
    for(const p of [camera,...present.values()]){
      const id=p===camera?'self':'guest:'+p.id;
      for(const y of [p.y,p.y-.46,Math.max(.31,p.y-1.01)])
        all.push({id,x:p.x,y,z:p.z,r:y===p.y?.225:.351});
    }
    return all;
  }
  return {enter,clear,update,throwBall,mark,send,paintSelf,targets,people:()=>present.values()};
}
