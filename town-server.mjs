import { createBellsGame } from './bells.mjs';
import { createCocoaGame } from './cocoa.mjs';
import starRelay from './relay.js';
import {postOffice} from './post-office.mjs';
const relay=starRelay();

// Same thresholds as nearby() in the two stalls. A visitor can watch the
// street without joining a game or receiving its private turn information.
function venue({scene,x,z}){
  if(scene!==1)return;
  if(x>=16.1&&x<22.91&&Math.abs(z+25.6)<5.2)return 'bells';
  if(x>=-8.95&&x< -3.87&&Math.abs(z+33)<4.65)return 'cocoa';
}

function position(p){
  const base=p.base??0;
  if(base!==0&&!(p.type==='move'&&p.scene===1&&Number.isFinite(base)&&base>0&&base<=29.02&&
    p.x>=-54.1&&p.x<=-27&&p.z>=-49&&p.z<=-22))return false;
  return [p.x,p.y,p.z].every(Number.isFinite)&&Math.abs(p.x)<=210&&p.z>=-276&&p.z<=210&&p.y-base>=.19&&p.y-base<=2.85;
}

// A hit belongs to its recipient. Keep coordinates local to the outfit so
// snow turns with the wearer even if a later snapshot has a different yaw.
function mark(socket,hit,now){
  if(![hit.x,hit.y,hit.z].every(Number.isFinite))return;
  const {x,y,z,lieYaw,seatYaw,yaw:look}=socket.pose,yaw=lieYaw??seatYaw??look;
  const dx=hit.x-x,dz=hit.z-z;
  const u=dx*Math.cos(yaw)+dz*Math.sin(yaw),forward=dx*Math.sin(yaw)-dz*Math.cos(yaw);
  const support=socket.pose.support??(seatYaw===undefined?0:.735);
  const upright=lieYaw===undefined?Math.cos((socket.pose.lean||0)*.46):Math.max(0,1-(1.62-y)/(1.38-support));
  const flat=Math.sqrt(1-upright*upright);
  const v=forward*upright+(hit.y-y)*flat,height=1.62+(hit.y-y)*upright-forward*flat;
  if(Math.hypot(u,v)>.79||hit.y<0||height<-.12||height>2.04)return;
  socket.marks.push({angle:Math.atan2(u,v),y:Math.max(.1,Math.min(1.86,height)),at:now});
  if(socket.marks.length>5)socket.marks.shift();
}

// Transport-independent game state shared by Node and the public Worker.
export function createTown(clients,{roomSize=24,publicSquare=false,appleBasket={count:0},mailStore}={}){
  const rooms=new Map();
  const offices=new Map();
  if(publicSquare)offices.set(1,postOffice(mailStore));
  function publishRooms(recipients=clients){
    const list=Array.from(rooms.values(),r=>[r.id,r.members.size]).sort((a,b)=>a[0]-b[0]);
    for(const s of recipients){
      if(s.room&&s.readyState===1)
        s.send(JSON.stringify({type:'rooms',current:s.room.id,capacity:roomSize,list,voice:1}));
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
      if(!offices.has(id))offices.set(id,postOffice());
      room={id,office:offices.get(id),members:new Set(),relay:relay.initial(),basket:publicSquare?appleBasket:{count:0},
        games:{bells:createBellsGame(),cocoa:createCocoaGame()}};
      rooms.set(id,room);
    }
    depart(s);
    s.room=room;
    s.room.members.add(s);
    s.pose=null;s.active=null;s.waveUntil=0;s.marks=[];
    s.mailKey=s.mailBox=undefined;
    s.shot=null;s.listen=false;s.voiceUntil=0;s.apple=false;s.contribution=null;s.appleMotion=undefined;
    publishRooms();
    // Wait for the client to finish its WebSocket handshake before the first snapshot.
  }
  function sendRelay(room,members=room.members){
    const packet=JSON.stringify({type:'relay',state:room.relay,now:Date.now()});
    for(const s of members)if(s.readyState===1)s.send(packet);
  }
  // Keep only an anonymous count across restarts. Live handoffs never enter
  // storage. A connection cannot immediately take its own deposited fruit.
  function appleState(s,event,who,gold=false){
    const {basket,chase}=s.room;
    // Only completed exchanges affect the pose. A room update or a failed
    // attempt must not interrupt a gesture that's already in progress.
    if(['sent','left','received','taken','picked','won'].includes(event)){
      s.appleMotion=event;s.motionUntil=Date.now()+900;
    }
    if(s.readyState===1)s.send(JSON.stringify({type:'apple',held:s.apple,
      basketFruit:basket.count>0&&(basket.gold?'gold':true),
      waiting:basket.count>0&&basket.last!==s.id,event,who,gold,chase,now:Date.now()}));
  }
  function hunt(s,now){
    const {room,pose,shot}=s,chase=room.chase||{start:now,hits:0};
    if(!shot||pose.base||now-shot.at>1900||chase.finish||now-chase.start>=30000)return;
    const age=(now-shot.at)*.001;
    let hit=false;
    for(let t=Math.max(0,age-.34);t<=age+.14;t+=.02){
      const p=relay.hare(chase,shot.at+t*1000);
      if(Math.hypot(shot.x+shot.vx*t-p.x,shot.y+shot.vy*t-4.905*t*t-p.y,
          shot.z+shot.vz*t-p.z)<1.09){hit=true;break}
    }
    if(!hit)return;
    s.shot=null;
    room.chase=chase;
    s.contribution=chase.start;
    chase.hits++;
    if(chase.hits===2)chase.second=now;
    if(chase.hits===3)chase.finish=now;
    for(const peer of room.members){
      const won=chase.finish&&peer.contribution===chase.start&&peer.pose?.scene===1;
      if(won)peer.apple='gold';
      appleState(peer,won?'won':undefined);
    }
  }
  function apples(s,p,now){
    const a=s.pose;
    if(!a||a.scene!==1||s.game)return;
    if(p.action==='hunt')return hunt(s,now);
    if(now<(s.appleAt||0))return;
    s.appleAt=now+600;
    const basket=s.room.basket;
    if(p.action==='give'&&s.apple){
      const other=[...s.room.members].find(o=>o.id===p.to),b=other?.pose;
      if(!b||s===other||other.readyState!==1||b.scene!==1||other.game||
        (a.base||0)!==(b.base||0)||Math.abs(a.y-b.y)>1.75)return appleState(s,'miss');
      const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
      if(d>3.4||dx*Math.sin(a.yaw)-dz*Math.cos(a.yaw)<d*.52)return appleState(s,'miss');
      if(now<(other.giftAt||0))return appleState(s,'busy');
      other.giftAt=now+4500;
      const gold=s.apple==='gold';
      s.apple=false;
      if(!other.apple||gold)other.apple=gold?'gold':true;
      appleState(s,'sent',b.nickname||'旅人'+other.id,gold);
      appleState(other,'received',a.nickname||'旅人'+s.id,gold);
      return;
    }
    if(a.base||Math.hypot(a.x-11.9,a.z+25)>8)return appleState(s,'miss');
    if(p.action==='pick'&&!s.apple){
      s.apple=true;
      return appleState(s,'picked');
    }
    if(p.action==='leave'&&s.apple){
      if(basket.count>=40)return appleState(s,'full');
      if(s.apple==='gold')basket.gold=(basket.gold||0)+1;
      s.apple=false;basket.count++;basket.last=s.id;
    }else if(p.action==='take'&&!s.apple&&basket.count>0&&basket.last!==s.id){
      basket.count--;s.apple=basket.gold?'gold':true;
      if(basket.gold)basket.gold--;
    }else return appleState(s,'changed');
    basket.save?.({count:basket.count,gold:basket.gold||0});
    for(const peer of s.room.members)
      appleState(peer,peer===s?(s.apple?'taken':'left'):undefined);
  }
  function relayAction(socket,id,now){
    const room=socket.room,pose=socket.pose;
    if(!pose||pose.scene!==1||socket.game||typeof id!=='string')return;
    const goal=relay.next(room.relay).find(g=>g.id===id);
    if(!goal)return;
    if(goal.hit){
      // Reconstruct the actual thrown arc near the reported impact time.
      // Each throw can light at most one target, even on a duplicated frame.
      const shot=socket.shot;
      if(!shot||now-shot.at>2600)return;
      const age=(now-shot.at)*.001;
      let near=false;
      for(let t=Math.max(0,age-.36);t<age+.18;t+=.02){
        if(Math.hypot(shot.x+shot.vx*t-goal.x,shot.y+shot.vy*t-4.905*t*t-1.72,
          shot.z+shot.vz*t-goal.z)<.91){near=true;break}
      }
      if(!near)return;
    }
    if(!relay.advance(room.relay,pose,id,now))return;
    if(goal.hit)socket.shot=null;
    sendRelay(room);
  }
  function sync(socket,name,state){
    socket.send(JSON.stringify({type:'activity',name,state}));
  }
  function leave(socket){
    const name=socket.game;
    if(!name)return;
    socket.room.games[name].leave(socket.id);
    socket.game=null;
    if(socket.readyState===1)sync(socket,name,null);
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
  // One 40 ms mono frame. Only the server assigns the four-byte sender ID.
  // Route immediately without retaining any samples or replaying late frames.
  function voice(s,raw){
    if(!s.pose||raw.byteLength!==480)return;
    const now=Date.now();
    s.voiceBudget=Math.min(6,(s.voiceBudget??6)+(now-(s.voiceAt??now))*.026);
    s.voiceAt=now;
    if(s.voiceBudget<1)return;
    s.voiceBudget--;
    s.voiceUntil=now+200;
    let frame;
    for(const other of s.room.members){
      if(other===s||!other.listen||other.pose?.scene!==s.pose.scene||
         other.readyState!==1||other.bufferedAmount>4096)continue;
      const a=s.pose,b=other.pose;
      if((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2>=144)continue;
      if(other.audible&&!other.audible.has(s.id))continue;
      if(!frame){
        frame=new ArrayBuffer(484);
        new DataView(frame).setUint32(0,s.id);
        new Uint8Array(frame,4).set(raw instanceof ArrayBuffer?new Uint8Array(raw):raw);
      }
      other.send(frame);
    }
  }
  let next=0;
  function connect(socket,requested=0){
    if(clients.size>40)return socket.close(1013);
    socket.id=++next;
    socket.live=true;
    if(publicSquare)requested=1;
    assign(socket,Number.isInteger(requested)&&requested>0&&requested<=99?requested:0);
    socket.depart=()=>{depart(socket);publishRooms()};
    socket.receive=(raw,binary)=>{
      if(!socket.room)return;
      if(binary)return voice(socket,raw);
      let p;
      try{p=JSON.parse(raw.toString())}catch{return}
      if(!p||typeof p!=='object')return;
      if(publicSquare&&p.type==='room')return;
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
      if(p.type==='mail')return socket.room.office.receive(socket,p,now);
      if(p.type==='apple')return apples(socket,p,now);
      if(p.type==='relay')return relayAction(socket,p.id,now);
      if(p.type==='chat'&&pose){
        if(typeof p.text!=='string'||now<(socket.chatAt||0))return;
        const text=Array.from(p.text.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').trim()).slice(0,100).join('');
        if(!text)return;
        socket.chatAt=now+1100;
        const data=JSON.stringify({type:'chat',id:socket.id,name:pose.nickname||'旅人'+socket.id,text});
        for(const other of socket.room.members){
          if(other.readyState===1&&!(other.bufferedAmount>32768))other.send(data);
        }
        return;
      }
      if(p.type==='mark'&&pose)return mark(socket,p,now);
      if(p.type==='wave'&&pose){
        if(now>=(socket.waveUntil||0))socket.waveUntil=now+1700;
        return;
      }
      if(!position(p))return;
      if(p.type==='move'){
        if((publicSquare?p.scene!==1:![0,1,2,3,4,5].includes(p.scene))||!Number.isFinite(p.yaw))return;
        socket.listen=p.listen===true;
        if(!pose){
          sendRelay(socket.room,[socket]);appleState(socket);
          socket.send(JSON.stringify({type:'mailReady'}));
        }
        if(socket.game&&venue(p)!==socket.game)leave(socket);
        if(pose&&pose.scene!==p.scene){socket.marks.length=0;socket.waveUntil=0;socket.active=null}
        // A join or hit can immediately follow a move. Keep the last pose
        // accurate while broadcasting only one pose per 80 ms tick.
        socket.pose={id:socket.id,scene:p.scene,x:p.x,y:p.y,z:p.z,yaw:p.yaw%(Math.PI*2)};
        if(p.base)socket.pose.base=p.base;
        if(typeof p.nickname==='string'){
          socket.pose.nickname=Array.from(p.nickname.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>]/gu,'').trim()).slice(0,12).join('');
        }
        if(p.scene===1&&['tree','fire','church','cocoa','bells','harbour','park'].includes(p.meeting))socket.pose.meeting=p.meeting;
        if(Number.isFinite(p.pitch))socket.pose.pitch=Math.min(1.54,Math.max(-1.54,p.pitch));
        if(p.scene===1&&!p.base&&Number.isInteger(p.buddy)&&p.buddy>=1&&p.buddy<=3)socket.pose.buddy=p.buddy;
        for(const key of ['look','hair']){
          if(Number.isInteger(p[key])&&p[key]>=0&&p[key]<4)socket.pose[key]=p[key];
        }
        if(Number.isFinite(p.lieYaw)&&p.y-(p.base||0)<=1.621)socket.pose.lieYaw=p.lieYaw%(Math.PI*2);
        if(Number.isInteger(p.seat)&&p.seat>=0&&Number.isFinite(p.seatYaw)){
          const paired=Number.isFinite(p.lieYaw)&&Number.isInteger(p.other)&&p.other>=0&&
            Math.abs(p.other-p.seat)===1&&Math.floor(p.seat/32)===Math.floor(p.other/32)&&
            Number.isFinite(p.support)&&p.support>=.35&&p.support<=.72;
          const occupied=[...socket.room.members].some(other=>other!==socket&&
            other.pose?.scene===p.scene&&(other.pose.seat===p.seat||other.pose.other===p.seat||
            paired&&(other.pose.seat===p.other||other.pose.other===p.other)));
          if(occupied){
            delete socket.pose.lieYaw;
            socket.send(JSON.stringify({type:'seatTaken',scene:p.scene,seat:p.seat}));
          }
          else{
            socket.pose.seat=p.seat;
            socket.pose.seatYaw=p.seatYaw%(Math.PI*2);
            if(paired){socket.pose.other=p.other;socket.pose.support=p.support}
            if(!Number.isFinite(p.lieYaw)&&Number.isFinite(p.lean))socket.pose.lean=Math.max(0,Math.min(1,p.lean));
          }
        }
      }else if(p.type==='snow'&&pose&&pose.scene<3&&now-socket.lastShot>=400){
        if(![p.vx,p.vy,p.vz].every(Number.isFinite)||Math.hypot(p.vx,p.vy,p.vz)>28.01||
          Math.hypot(p.x-pose.x,p.z-pose.z)>3.5)return;
        socket.lastShot=now;
        socket.shot={...p,at:now};
        const data=JSON.stringify({type:'snow',scene:pose.scene,owner:socket.id,x:p.x,y:p.y,z:p.z,vx:p.vx,vy:p.vy,vz:p.vz});
        for(const other of socket.room.members){
          if(other!==socket&&other.pose?.scene===pose.scene&&other.readyState===1)other.send(data);
        }
      }
    };
    socket.lastShot=0;
  }
  let previous=Date.now();
  function tick(){
    const now=Date.now(),dt=(now-previous)/1000;
    previous=now;
    for(const room of rooms.values())tickRoom(room,dt,now);
  }
  function tickRoom(room,dt,now){
    const {games,members}=room;
    if(room.chase&&now>=(room.chase.finish?room.chase.finish+10000:room.chase.start+30000)){
      const lost=!room.chase.finish;
      room.chase=null;
      for(const peer of members){
        appleState(peer,lost&&peer.contribution?'escaped':undefined);
        peer.contribution=null;
      }
    }
    if(relay.reset(room.relay,now))sendRelay(room);
    for(const game of Object.values(games))game.tick(dt);
    const states={};
    const people=[...members].filter(s=>s.pose&&s.readyState===1);
    const speakers=people.filter(s=>s.voiceUntil>now);
    const rows=people.map(s=>{
      s.marks=s.marks.filter(m=>now-m.at<12000);
      const marks=s.marks.map(m=>({angle:m.angle,y:m.y,age:(now-m.at)/1000}));
      return {...s.pose,held:s.apple||undefined,appleMotion:now<s.motionUntil?s.appleMotion:undefined,
        marks,wave:Math.max(0,((s.waveUntil||0)-now)/1000)};
    });
    for(const [i,s] of people.entries()){
      s.audible=null;
      if(s.listen&&speakers.length>4){
        const distance=p=>Math.hypot(s.pose.x-p.x,s.pose.y-p.y,s.pose.z-p.z);
        const nearby=speakers.filter(o=>o!==s&&o.pose.scene===s.pose.scene);
        nearby.sort((a,b)=>distance(a.pose)-distance(b.pose));
        s.audible=new Set(nearby.slice(0,4).map(o=>o.id));
      }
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
  function expireMail(){for(const office of offices.values())office.prune(Date.now())}
  return {connect,tick,expireMail};
}
