import { WebSocketServer, WebSocket } from 'ws';
import { createTown } from './town-server.mjs';

export function shareTown(server,{roomSize=24}={}){
  if(!Number.isInteger(roomSize)||roomSize<2||roomSize>40)throw RangeError('ROOM_SIZE must be 2–40');
  const visitors=new WebSocketServer({server,path:'/visitors',maxPayload:512,
    verifyClient:({origin,req})=>origin==='http://'+req.headers.host||origin==='https://'+req.headers.host});
  const town=createTown(visitors.clients,{roomSize});
  visitors.on('connection',(socket,req)=>{
    const requested=Number(new URL(req.url,'http://localhost').searchParams.get('room'));
    town.connect(socket,requested);
    socket.on('close',()=>socket.depart?.());
    socket.on('pong',()=>{socket.live=true});
    socket.on('error',()=>socket.terminate());
    socket.on('message',(raw,binary)=>socket.receive?.(raw,binary));
  });
  const timer=setInterval(town.tick,80);
  const keepAlive=setInterval(()=>{
    for(const s of visitors.clients){
      if(!s.live)s.terminate();
      else {s.live=false;s.ping()}
    }
  },15000);
  server.on('close',()=>{clearInterval(timer);clearInterval(keepAlive);visitors.close()});
  return visitors;
}
