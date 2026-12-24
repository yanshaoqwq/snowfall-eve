'use strict';

// Render winter coats and hats in the world mesh so nearby walls occlude
// other visitors. Positions are interpolated between server snapshots.
function visitors(camera,receive,sync=()=>{},seatTaken=()=>{},notice=()=>{}){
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
    return post({type:'move',scene,x:camera.x,y:camera.y,z:camera.z,yaw:camera.yaw,pitch:camera.pitch,
      look:camera.look,hair:camera.hair,nickname:camera.nickname,meeting:camera.meeting,seat:camera.seat,seatYaw:camera.seatYaw});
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
      const who=pose.nickname||'旅人'+pose.id;
      if(pose.wave>0&&!(p?.wave>0))notice(who+' 向你招手');
      if(pose.meeting&&pose.meeting!==p?.meeting&&meetingPlaces[pose.meeting])notice(who+' 约你在「'+meetingPlaces[pose.meeting][0]+'」见');
      if(!p||Math.hypot(pose.x-p.x,pose.z-p.z)>6){
        present.set(pose.id,{...pose,goal:pose,walk:0,phase:0,throwTime:0});
      }else{
        p.goal=pose;
        p.nickname=pose.nickname;p.meeting=pose.meeting;p.wave=pose.wave;
        p.marks=pose.marks;
        p.seat=pose.seat;p.seatYaw=pose.seatYaw;
        p.look=pose.look;p.hair=pose.hair;
      }
    }
  }
  function offline(){
    present.clear();
    self.marks=[];self.wave=0;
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
  function wave(){
    if(self.wave>0)return;
    self.wave=1.7;
    if(post({type:'wave'}))notice('你挥了挥手');
    else notice('你向雪夜挥了挥手');
  }
  function throwBall(shot){
    self.throwTime=.42;
    if(move())post({type:'snow',...shot});
  }
  function animate(p,dt,f,travel){
    p.time=(p.time||0)+dt;
    if(p===self)p.wave=Math.max(0,(p.wave||0)-dt);
    p.walk+=f*(Math.min(1,travel/Math.max(.001,dt*2))-p.walk);
    p.phase+=travel*3.65;
    p.throwTime=Math.max(0,p.throwTime-dt);
    for(const mark of p.marks)mark.age+=dt;
  }
  function paintSelf(g){
    if(scene===undefined)return;
    // The mirror follows the local camera, without network interpolation.
    paintGuest(g,{...self,...camera},2);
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
      p.pitch=(p.pitch||0)+((a.pitch||0)-(p.pitch||0))*f;
      animate(p,dt,f,travel);
      const d=Math.hypot(p.x-camera.x,p.z-camera.z);
      if(d>.47&&d<98)paintGuest(g,p,d);
    }
  }
  function targets(){
    const all=[];
    guestTargets({...self,...camera},'self',all);
    for(const p of present.values())guestTargets(p,'guest:'+p.id,all);
    return all;
  }
  return {enter,clear,wave,update,throwBall,mark,send,paintSelf,targets,people:()=>present.values()};
}
