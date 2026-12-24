import { DurableObject } from 'cloudflare:workers';
import { createTown } from './town-server.mjs';

export default {
  fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname!=='/visitors')return new Response('Snowfall Eve');
    if(request.headers.get('Origin')!=='https://yanshaoqwq.github.io')return new Response(null,{status:403});
    if(request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket'){
      return new Response(null,{status:426});
    }
    return env.TOWN.getByName('glass-avenue').fetch(request);
  }
};

export class SnowTown extends DurableObject{
  clients=new Set();
  constructor(ctx,env){
    super(ctx,env);
    const basket={count:0,gold:0,save:value=>ctx.waitUntil(ctx.storage.put('apples',value))};
    ctx.blockConcurrencyWhile(async()=>{
      const value=await ctx.storage.get('apples');
      if(value){basket.count=value.count;basket.gold=value.gold}
    });
    this.town=createTown(this.clients,{roomSize:40,publicSquare:true,appleBasket:basket});
  }
  timer=null;
  fetch(){
    if(this.clients.size>=40)return new Response('Full',{status:503});
    const [client,ws]=Object.values(new WebSocketPair());
    ws.binaryType='arraybuffer';
    ws.accept();
    const player={
      get readyState(){return ws.readyState},
      get bufferedAmount(){return ws.bufferedAmount||0},
      send(data){try{ws.send(data)}catch{close()}},
      close(){close()}
    };
    const close=()=>{
      if(!this.clients.delete(player))return;
      try{ws.close(1000)}catch{}
      player.depart?.();
      if(!this.clients.size){
        clearInterval(this.timer);
        this.timer=null;
      }
    };
    this.clients.add(player);
    this.town.connect(player);
    let last=Date.now(),tokens=50;
    ws.addEventListener('message',({data})=>{
      const now=Date.now();
      // Voice has its own rate budget in createTown. Never charge game
      // inputs for audio frames, or decode arbitrary binary as game JSON.
      if(data instanceof ArrayBuffer){
        if(data.byteLength!==480)return close();
        return player.receive(data,true);
      }
      tokens=Math.min(50,tokens+(now-last)*.032);
      last=now;
      if(typeof data!=='string'||data.length>512||--tokens<0)return close();
      player.receive(data,false);
    });
    ws.addEventListener('close',close);
    ws.addEventListener('error',close);
    if(!this.timer)this.timer=setInterval(this.town.tick,80);
    return new Response(null,{status:101,webSocket:client});
  }
}
