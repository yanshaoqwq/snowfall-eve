'use strict';

// Render winter coats and hats in the world mesh so nearby walls occlude
// other visitors. Positions are interpolated between server snapshots.
function visitors(camera,receive,sync=()=>{},seatTaken=()=>{},notice=()=>{},onChat=()=>{},onRoomChange=()=>{},onRelay=()=>{},voice,onApple=()=>{},onMail=()=>{}){
  const solo=typeof soloActivities==='function'?soloActivities(sync):null;
  const square=solo&&location.origin==='https://yanshaoqwq.github.io';
  let ws,scene,timer,sendIn=0,retries=0,localGame=false;
  const picker=!solo&&typeof document!=='undefined'&&document.querySelector('#townRoom');
  const count=(picker||square)&&document.querySelector('#roomCount');
  if(solo&&typeof document!=='undefined'){
    document.querySelector('#townRoom').parentElement.hidden=true;
    if(!square)document.querySelector('#roomCount').textContent='本地静态预览 · 单人';
  }
  let room=Number(new URL(location.href).searchParams.get('room'))||0;
  if(!Number.isInteger(room)||room<0||room>99)room=0;
  if(picker){
    if(room){picker.add(new Option(room+' 号房',room));picker.value=room}
    picker.onchange=()=>{
      if(!post({type:'room',id:Number(picker.value)}))room=Number(picker.value);
    };
  }
  function rooms({current,capacity,list,voice:version}){
    voice?.connect(version===1,current,frame=>{
      if(ws?.readyState===1&&ws.bufferedAmount<2048)ws.send(frame);
    });
    if(square){
      const n=list[0]?.[1]||1;
      count.textContent='公共街区 · '+n+' / '+capacity+' 人';
      if(retries||room!==current)notice('已加入公共街区 · '+n+' 人在线');
      room=current;retries=0;
      return;
    }
    if(room!==current){
      onRoomChange();
      offline();
      room=current;
      move();
    }
    if(!picker)return;
    const counts=new Map(list);
    let empty=1;
    while(counts.has(empty))empty++;
    picker.replaceChildren(new Option('自动分配',0));
    for(const [id,n] of list){
      const option=new Option(id+' 号房 · '+n+'/'+capacity,id);
      option.disabled=id!==current&&n>=capacity;
      picker.add(option);
    }
    picker.add(new Option('新开 '+empty+' 号房',empty));
    picker.value=current;
    count.textContent='房内 '+counts.get(current)+' / '+capacity+' 人';
    const url=new URL(location.href);
    if(url.searchParams.get('room')!==String(current)){
      url.searchParams.set('room',current);
      history.replaceState(null,'',url);
    }
  }
  const present=new Map();
  const poses=new Map();
  const self={id:0,walk:0,phase:0,throwTime:0,marks:[]};
  function post(message){
    if(ws?.readyState!==1||ws.bufferedAmount>=4096)return false;
    ws.send(JSON.stringify(message));
    return true;
  }
  function move(){
    return post({type:'move',scene,x:camera.x,y:camera.y,z:camera.z,yaw:camera.yaw,pitch:camera.pitch,listen:voice?.listening(),
      base:camera.base||undefined,look:camera.look,hair:camera.hair,
      nickname:camera.nickname,meeting:camera.meeting,seat:camera.seat,seatYaw:camera.seatYaw,
      lieYaw:camera.lieYaw,other:camera.other,support:camera.support,lean:camera.lean});
  }
  function send(name,payload){
    if(solo&&(localGame||ws?.readyState!==1)){
      localGame=payload.type!=='leave';
      return solo.send(name,payload);
    }
    if(payload.type==='join'&&!move())return false;
    return post({type:'activity',name,payload});
  }
  function mark({x,y,z}){
    return move()&&post({type:'mark',x,y,z});
  }
  function snapshot(rows){
    const ids=new Set(rows.map(r=>r.id));
    for(const id of present.keys())if(!ids.has(id)){present.delete(id);poses.delete(id)}
    for(const pose of rows){
      const p=present.get(pose.id);
      const who=pose.nickname||'旅人'+pose.id;
      if(pose.wave>0&&!(p?.wave>0))notice(who+' 向你招手');
      if(pose.meeting&&pose.meeting!==p?.meeting&&meetingPlaces[pose.meeting])notice(who+' 约你在「'+meetingPlaces[pose.meeting][0]+'」见');
      if(!p||Math.hypot(pose.x-p.x,pose.y-p.y,pose.z-p.z)>6){
        present.set(pose.id,{...pose,goal:pose,walk:0,phase:0,throwTime:0});
      }else{
        p.goal=pose;
        if(p.held!==pose.held)p.appleMotion=pose.appleMotion;
        p.nickname=pose.nickname;p.meeting=pose.meeting;p.wave=pose.wave;
        p.marks=pose.marks;
        p.seat=pose.seat;p.seatYaw=pose.seatYaw;p.lieYaw=pose.lieYaw;
        p.other=pose.other;p.support=pose.support;p.lean=pose.lean;
        p.look=pose.look;p.hair=pose.hair;p.held=pose.held;
      }
    }
  }
  function offline(){
    resetCarry();
    onMail(null);
    onApple(null);
    present.clear();
    poses.clear();
    self.marks=[];self.wave=0;
    sync('bells',null);
    sync('cocoa',null);
  }
  function connect(){
    if(solo&&!square)return;
    if(!window.WebSocket||!/^https?:$/.test(location.protocol))return;
    const url=square?new URL('wss://snowfall-eve-town.snowfall-eve-art-demo.workers.dev/visitors'):new URL('/visitors',location.href);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    if(room&&!square)url.searchParams.set('room',room);
    if(count)count.textContent='连接中…';
    const socket=ws=new WebSocket(url);
    socket.binaryType='arraybuffer';
    socket.onopen=()=>{if(socket===ws)move()};
    socket.onmessage=({data})=>{
      if(socket!==ws)return;
      if(typeof data!=='string')return voice?.receive(data,present);
      const msg=JSON.parse(data);
      if(msg.type==='mail')onMail(msg);
      if(msg.type==='apple'){
        if(self.held!==msg.held)self.appleMotion=msg.event;
        self.held=msg.held;
        onApple(msg);
      }
      if(msg.type==='mailReady')onMail({event:'ready'});
      if(msg.type==='relay')onRelay(msg.state,msg.now);
      if(msg.type==='chat')onChat(msg,msg.id===self.id);
      if(msg.type==='rooms')rooms(msg);
      if(msg.type==='full')notice(msg.id+' 号房已满');
      if(msg.scene!==undefined&&msg.scene!==scene)return;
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
        voice?.disconnect();
        resetCarry();
        onApple(null);
        onRelay(null);
        if(!localGame)offline();
        else{onMail(null);present.clear();poses.clear()}
        if(count)count.textContent='连接中断 · 正在重试';
        if(square&&!retries)notice('暂时单人漫步，正在重连公共街区');
        timer=setTimeout(connect,Math.min(30000,3000*2**Math.min(4,retries++)));
      }
    };
  }
  function clear(){
    voice?.disconnect();
    solo?.clear();localGame=false;retries=0;
    clearTimeout(timer);
    ws?.close();ws=null;
    scene=undefined;
    if(count)count.textContent='开始漫步后联机';
    offline();
  }
  function enter(id){
    // Keep the same slot and identity while walking through doors.
    if(ws?.readyState===1){
      offline();
      scene=id;
      move();
    }else{
      clear();scene=id;
      connect();
    }
    Object.assign(self,{x:camera.x,z:camera.z,walk:0,phase:0,throwTime:0});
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
  function resetCarry(){
    self.appleMotion=undefined;
    self.held=self.fruit=false;
    self.carry=0;
  }
  function animate(p,dt,f,travel){
    // Keep the previous fruit through the first part of the release gesture.
    if(p.held)p.fruit=p.held;
    p.carry=Math.max(0,Math.min(1,(p.carry||0)+dt*(p.held?1/.58:-1/.46)));
    if(!p.carry)p.fruit=false;
    if(p.appleMotion==='left'||p.appleMotion==='taken'){
      const body=p===self?camera:p;
      const dx=peaceBasket.x-body.x,dz=peaceBasket.z-body.z;
      const forward=dx*Math.sin(body.yaw)-dz*Math.cos(body.yaw);
      const across=dx*Math.cos(body.yaw)+dz*Math.sin(body.yaw);
      p.atBasket=forward>0&&forward<1.55&&Math.abs(across)<.55;
    }
    if(!p.carry||p.carry===1)p.appleMotion=undefined;
    p.time=(p.time||0)+dt;
    if(p===self)p.wave=Math.max(0,(p.wave||0)-dt);
    p.walk+=f*(Math.min(1,travel/Math.max(.001,dt*2))-p.walk);
    p.phase+=Math.PI*travel/Math.max(.94,Math.min(2.37,.52+.35*travel/Math.max(dt,.001)));
    p.throwTime=Math.max(0,p.throwTime-dt);
    for(const mark of p.marks)mark.age+=dt;
  }
  // Reuse stationary poses between small breathing changes. Never cache an
  // input-driven movement, a hand gesture, or the transition into a seat.
  function paint(g,p,d,firstPerson=false){
    const id=firstPerson?-1:p.id;
    const eligible=g.data&&p.walk<.012&&!p.wave&&!p.throwTime&&!p.marks?.length&&(!p.carry||p.carry===1);
    if(!eligible){poses.delete(id);paintGuest(g,p,d,firstPerson);return}
    const key=[p.x,p.y,p.z,p.yaw,p.pitch,p.base,p.look,p.hair,p.seat,p.seatYaw,p.lieYaw,
      p.lean,p.other,p.support,p.fruit,d<3.25,d<10,d<13,d<23,!!faceMesh].join(',');
    const cached=poses.get(id);
    if(cached&&cached.key===key&&p.time<cached.expires){
      const offset=g.data.reserve(cached.data.length);
      g.data.data.set(cached.data,offset);
      return;
    }
    const start=g.data.n;
    paintGuest(g,p,d,firstPerson);
    const values=g.data.data.subarray(start,g.data.n);
    const data=cached?.data.length===values.length?cached.data:new Float32Array(values.length);
    data.set(values);
    poses.set(id,{key,data,expires:p.time+(d<10?.083:d<23?.14:.28)+id%5*.004});
  }
  function paintSelf(g,firstPerson=false,distance=2){
    if(scene===undefined)return;
    const body={...self,...camera,firstPerson};
    if(firstPerson)body.walk*=.7;
    paint(g,body,body.walk>.08?Math.max(3.3,distance):distance,firstPerson);
  }
  function update(dt,g){
    voice?.update(present);
    solo?.update(dt);
    sendIn-=dt;
    if(sendIn<=0){move();sendIn=.073}
    const f=1-Math.exp(-dt*18);
    const moved=Math.hypot(camera.x-self.x,camera.z-self.z);
    animate(self,dt,f,moved>6?0:moved);
    self.x=camera.x;self.z=camera.z;
    const visible=[];
    for(const p of present.values()){
      const a=p.goal,dx=a.x-p.x,dz=a.z-p.z;
      const travel=Math.hypot(dx,dz)*f;
      p.x+=dx*f;p.y+=(a.y-p.y)*f;p.z+=dz*f;
      p.base=(p.base||0)*(1-f)+(a.base||0)*f;
      p.yaw+=Math.atan2(Math.sin(a.yaw-p.yaw),Math.cos(a.yaw-p.yaw))*f;
      p.pitch=(p.pitch||0)+((a.pitch||0)-(p.pitch||0))*f;
      animate(p,dt,f,travel);
      const d=Math.hypot(p.x-camera.x,p.y-camera.y,p.z-camera.z);
      if(d>.47&&d<98)visible.push([p,d]);
      else poses.delete(p.id);
    }
    visible.sort((a,b)=>a[1]-b[1]);
    for(let i=0;i<visible.length;i++){
      const [p,d]=visible[i];
      const limit=i<2?0:i<5?3.4:i<9?10:24;
      paint(g,p,Math.max(limit,d));
    }
  }
  function targets(){
    const all=[];
    guestTargets({...self,...camera},'self',all);
    for(const p of present.values())guestTargets(p,'guest:'+p.id,all);
    return all;
  }
  const relay=id=>move()&&post({type:'relay',id});
  const apple=(action,to)=>move()&&post({type:'apple',action,to});
  const mail=packet=>move()&&post({type:'mail',...packet});
  return {enter,clear,wave,relay,apple,mail,chat:text=>post({type:'chat',text}),update,throwBall,mark,send,paintSelf,targets,
    carrying:()=>self.carry>0,people:()=>present.values(),waveLeft:()=>self.wave||0};
}
