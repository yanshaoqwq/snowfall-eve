import { WebSocketServer, WebSocket } from 'ws';
import { createBellsGame } from './bells.mjs';
import { createCocoaGame } from './cocoa.mjs';

// Same thresholds as nearby() in the two stalls. A visitor can watch the
// street without joining a game or receiving its private turn information.
function venue({scene,x,z}){
  if(scene!==1)return;
  if(x>=16.1&&x<22.91&&Math.abs(z+25.6)<5.2)return 'bells';
  if(x>=-8.95&&x< -3.87&&Math.abs(z+33)<4.65)return 'cocoa';
}

function position(p){
  return [p.x,p.y,p.z].every(Number.isFinite)&&Math.abs(p.x)<=210&&Math.abs(p.z)<=210&&p.y>=.2&&p.y<=2.85;
}

// A hit belongs to its recipient. Keep coordinates local to the outfit so
// snow turns with the wearer even if a later snapshot has a different yaw.
function mark(socket,hit,now){
  if(![hit.x,hit.y,hit.z].every(Number.isFinite))return;
  const {x,y,z,seatYaw,yaw:look}=socket.pose,yaw=seatYaw??look;
  const dx=hit.x-x,dz=hit.z-z;
  if(Math.hypot(dx,dz)>.79||hit.y<0||hit.y>y+.42)return;
  const u=dx*Math.cos(yaw)+dz*Math.sin(yaw),v=dx*Math.sin(yaw)-dz*Math.cos(yaw);
  socket.marks.push({angle:Math.atan2(u,v),y:Math.max(.1,Math.min(1.86,hit.y-y+1.62)),at:now});
  if(socket.marks.length>5)socket.marks.shift();
}

export function shareTown(server,{roomSize=24}={}){
  if(!Number.isInteger(roomSize)||roomSize<2||roomSize>40)throw RangeError('ROOM_SIZE must be 2–40');
  const visitors=new WebSocketServer({server,path:'/visitors',maxPayload:512,
    verifyClient:({origin,req})=>origin==='http://'+req.headers.host||origin==='https://'+req.headers.host});
  const rooms=new Map();
  function publishRooms(recipients=visitors.clients){
    const list=Array.from(rooms.values(),r=>[r.id,r.members.size]).sort((a,b)=>a[0]-b[0]);
    for(const s of recipients){
      if(s.room&&s.readyState===WebSocket.OPEN)
        s.send(JSON.stringify({type:'rooms',current:s.room.id,capacity:roomSize,list}));
    }
  }
  function depart(s){
    if(!s.room)return;
    leave(s);
    s.room.members.delete(s);
    if(!s.room.members.size)rooms.delete(s.room.id);
    s.room=null;
  }
  function assign(s,requested){
    if(requested===s.room?.id)return;
    let room=rooms.get(requested);
    if(room?.members.size>=roomSize){
      s.send(JSON.stringify({type:'full',id:requested}));
      if(s.room){publishRooms([s]);return}
      requested=0;
    }
    if(!requested)room=[...rooms.values()].find(r=>r.members.size<roomSize);
    if(s.room&&room===s.room){publishRooms([s]);return}
    if(!room){
      let id=requested;
      if(!id){id=1;while(rooms.has(id))id++}
      room={id,members:new Set(),games:{bells:createBellsGame(),cocoa:createCocoaGame()}};
      rooms.set(id,room);
    }
    depart(s);
    s.room=room;
    s.room.members.add(s);
    s.pose=null;s.active=null;s.waveUntil=0;s.marks=[];
    publishRooms();
  }
  function sync(socket,name,state){
    socket.send(JSON.stringify({type:'activity',name,state}));
  }
  function leave(socket){
    const name=socket.game;
    if(!name)return;
    socket.room.games[name].leave(socket.id);
    socket.game=null;
    if(socket.readyState===WebSocket.OPEN)sync(socket,name,null);
  }
  function activity(socket,name,payload){
    const {games}=socket.room;
    if(typeof name!=='string'||!Object.hasOwn(games,name)||!payload)return;
    if(payload.type==='leave'){
      if(socket.game===name)leave(socket);
    }else if(payload.type==='join'){
      if(!socket.pose||venue(socket.pose)!==name)return sync(socket,name,null);
      if(socket.game===name)return;
      leave(socket);
      games[name].join(socket.id);
      socket.game=name;
    }else if(socket.game===name){
      games[name].action(socket.id,payload);
    }
  }
  let next=0;
  visitors.on('connection',(socket,req)=>{
    if(visitors.clients.size>40)return socket.close(1013);
    socket.id=++next;
    socket.live=true;
    const requested=Number(new URL(req.url,'http://localhost').searchParams.get('room'));
    assign(socket,Number.isInteger(requested)&&requested>0&&requested<=99?requested:0);
    socket.on('close',()=>{depart(socket);publishRooms()});
    socket.on('pong',()=>{socket.live=true});
    socket.on('error',()=>socket.terminate());
    socket.on('message',(raw,binary)=>{
      if(binary)return;
      let p;
      try{p=JSON.parse(raw.toString())}catch{return}
      if(!p||typeof p!=='object')return;
      if(p.type==='room'){
        if(Number.isInteger(p.id)&&p.id>=0&&p.id<=99&&Date.now()>=(socket.changeAt||0)){
          socket.changeAt=Date.now()+600;
          assign(socket,p.id);
        }else publishRooms([socket]);
        return;
      }
      if(p.type==='activity')return activity(socket,p.name,p.payload);
      const now=Date.now();
      const pose=socket.pose;
      if(p.type==='mark'&&pose)return mark(socket,p,now);
      if(p.type==='wave'&&pose){
        if(now>=(socket.waveUntil||0))socket.waveUntil=now+1700;
        return;
      }
      if(!position(p))return;
      if(p.type==='move'){
        if(![0,1,2,3,4,5].includes(p.scene)||!Number.isFinite(p.yaw))return;
        if(socket.game&&venue(p)!==socket.game)leave(socket);
        if(pose&&pose.scene!==p.scene){socket.marks.length=0;socket.waveUntil=0;socket.active=null}
        // A join or hit can immediately follow a move. Keep the last pose
        // accurate while broadcasting only one pose per 80 ms tick.
        socket.pose={id:socket.id,scene:p.scene,x:p.x,y:p.y,z:p.z,yaw:p.yaw%(Math.PI*2)};
        if(typeof p.nickname==='string'){
          socket.pose.nickname=Array.from(p.nickname.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>]/gu,'').trim()).slice(0,12).join('');
        }
        if(p.scene===1&&['tree','fire','church','cocoa','bells','harbour','park'].includes(p.meeting))socket.pose.meeting=p.meeting;
        if(Number.isFinite(p.pitch))socket.pose.pitch=Math.min(1.54,Math.max(-1.54,p.pitch));
        for(const key of ['look','hair']){
          if(Number.isInteger(p[key])&&p[key]>=0&&p[key]<4)socket.pose[key]=p[key];
        }
        if(Number.isInteger(p.seat)&&p.seat>=0&&Number.isFinite(p.seatYaw)){
          const occupied=[...socket.room.members].some(other=>other!==socket&&
            other.pose?.scene===p.scene&&other.pose.seat===p.seat);
          if(occupied)socket.send(JSON.stringify({type:'seatTaken',scene:p.scene,seat:p.seat}));
          else{
            socket.pose.seat=p.seat;
            socket.pose.seatYaw=p.seatYaw%(Math.PI*2);
          }
        }
      }else if(p.type==='snow'&&pose&&pose.scene<3&&now-socket.lastShot>=400){
        if(![p.vx,p.vy,p.vz].every(Number.isFinite)||Math.hypot(p.vx,p.vy,p.vz)>28.01||
          Math.hypot(p.x-pose.x,p.z-pose.z)>3.5)return;
        socket.lastShot=now;
        const data=JSON.stringify({type:'snow',scene:pose.scene,owner:socket.id,x:p.x,y:p.y,z:p.z,vx:p.vx,vy:p.vy,vz:p.vz});
        for(const other of socket.room.members){
          if(other!==socket&&other.pose?.scene===pose.scene&&other.readyState===WebSocket.OPEN)other.send(data);
        }
      }
    });
    socket.lastShot=0;
  });
  let previous=Date.now();
  const timer=setInterval(()=>{
    const now=Date.now(),dt=(now-previous)/1000;
    previous=now;
    for(const room of rooms.values())tickRoom(room,dt,now);
  },80);
  function tickRoom({games,members},dt,now){
    for(const game of Object.values(games))game.tick(dt);
    const states={};
    const people=[...members].filter(s=>s.pose&&s.readyState===WebSocket.OPEN);
    const rows=people.map(s=>{
      s.marks=s.marks.filter(m=>now-m.at<12000);
      const marks=s.marks.map(m=>({angle:m.angle,y:m.y,age:(now-m.at)/1000}));
      return {...s.pose,marks,wave:Math.max(0,((s.waveUntil||0)-now)/1000)};
    });
    for(const [i,s] of people.entries()){
      if(s.bufferedAmount>32768)continue;
      const guests=rows.filter(p=>p.id!==s.id&&p.scene===s.pose.scene);
      const self={id:s.id,marks:rows[i].marks};
      const active=guests.length>0||self.marks.length>0;
      if(active||s.active!==false)s.send(JSON.stringify({type:'guests',scene:s.pose.scene,guests,self}));
      s.active=active;
      if(s.game){
        const state=states[s.game]??=games[s.game].state();
        sync(s,s.game,{...state,joined:true,me:s.id});
      }
    }
  }
  const keepAlive=setInterval(()=>{
    for(const s of visitors.clients){
      if(!s.live)s.terminate();
      else {s.live=false;s.ping()}
    }
  },15000);
  server.on('close',()=>{clearInterval(timer);clearInterval(keepAlive);visitors.close()});
  return visitors;
}
