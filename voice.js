'use strict';

function voicePosition(camera,p){
  const dx=p.x-camera.x,dz=p.z-camera.z,d=Math.hypot(dx,p.y-camera.y,dz);
  return {gain:Math.min(1,Math.max(0,(12-d)/10))**1.65,
    pan:.88*(dx*Math.cos(camera.yaw)+dz*Math.sin(camera.yaw))/Math.max(1,d)};
}

function nearbyVoice(camera,flash,module='./voice-input.js'){
  const $=id=>document.getElementById(id);
  const mode=$('voiceMode'),volume=$('voiceVolume'),button=$('talk'),peers=$('voicePeers');
  const active=new Map(),muted=new Set();
  const decode=Float32Array.from({length:256},(_,i)=>(i<128?1:-1)*(256**((i&127)/127)-1)/255);
  let send,room,request,worklet,master,bus,lastList='',nextList=0,pointer;
  try{
    volume.value=localStorage.getItem('eve.voiceVolume')??65;
    if(localStorage.getItem('eve.mic')==='off')mode.value='off';
  }catch{}
  const listening=()=>!!send&&!document.hidden&&+volume.value>0&&townAudio?.state==='running';
  function label(){
    const hold=mode.value==='hold',off=mode.value==='off',touch=camera.touch;
    const key=touch?'「说话」':' V ';
    $('voiceHelp').textContent=(off?'麦克风已关闭。':hold?'按住'+key+'说话，松开关麦。':
      '按'+key+'开麦，再按一次关麦。')+'声音经服务器转给 12 米内的玩家，切出或打开菜单即关麦。';
    button.hidden=!send||off;
    button.setAttribute('aria-pressed',String(!!request?.input));
    button.textContent=request?(request.input?(hold?'开麦中':'开麦中 · 关麦'):'授权中…'):
      (touch?(hold?'按住说话':'说话'):(hold?'按住 V 说话':'V 开麦'));
  }
  function stop(){
    const old=request;
    request=null;
    if(!old)return;
    if(old.input){old.input.port.onmessage=null;old.input.port.close();old.input.disconnect()}
    old.source?.disconnect();
    old.filter?.disconnect();
    old.stream?.getTracks().forEach(track=>track.stop());
    label();
  }
  async function press(){
    if(mode.value==='off'||document.hidden)return;
    if(request){if(mode.value==='toggle')stop();return}
    if(!send)return flash('语音需要连接公共街区');
    const ctx=unlockAudio();
    if(!navigator.mediaDevices?.getUserMedia||!ctx?.audioWorklet)
      return flash('麦克风需要支持语音的浏览器和 HTTPS 或本机地址');
    const token=request={};
    label();
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true
      }});
      // A permission prompt may outlive the key, focus or even the socket.
      if(token!==request){stream.getTracks().forEach(t=>t.stop());return}
      token.stream=stream;
      const track=stream.getAudioTracks()[0];
      track.onended=()=>{if(request===token)stop()};
      worklet??=ctx.audioWorklet.addModule(module).catch(e=>{worklet=null;throw e});
      await worklet;
      if(token!==request)return;
      if(document.hidden||track.readyState!=='live'||ctx.state!=='running'){
        stop();flash('麦克风未就绪，请再按一次');return;
      }
      const source=token.source=ctx.createMediaStreamSource(stream);
      const filter=token.filter=ctx.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=5100;
      const input=token.input=new AudioWorkletNode(ctx,'nearby-input',{
        channelCount:1,channelCountMode:'explicit',numberOfOutputs:0
      });
      input.port.onmessage=({data})=>{
        if(request===token&&send&&!document.hidden&&ctx.currentTime-data.time<.16)send(data.frame);
      };
      source.connect(filter).connect(input);
      label();
    }catch(error){
      if(token!==request)return;
      stop();
      flash(error.name==='NotAllowedError'?'未授权麦克风，仍可听附近语音':'麦克风不可用，请检查设备后再试');
    }
  }
  function release(){if(mode.value==='hold')stop()}
  button.onpointerdown=e=>{
    if(pointer!=null||e.button!==0)return;
    e.preventDefault();pointer=e.pointerId;
    button.setPointerCapture(pointer);press();
  };
  button.onlostpointercapture=button.onpointerup=button.onpointercancel=e=>{
    if(pointer!==e.pointerId)return;
    pointer=null;release();
  };
  button.oncontextmenu=e=>e.preventDefault();
  mode.onchange=()=>{
    stop();label();
    try{localStorage.setItem('eve.mic',mode.value==='off'?'off':'hold')}catch{}
  };
  function remove(id){
    const channel=active.get(id);
    if(!channel)return;
    channel.gain.disconnect();channel.pan.disconnect();active.delete(id);
  }
  function silence(){
    for(const id of active.keys())remove(id);
    $('speaking').textContent='';
    $('speaking').hidden=true;
  }
  function level(){
    $('voiceValue').value=+volume.value?volume.value+'%':'静音';
    if(master)master.gain.value=+volume.value/100;
    if(!+volume.value)silence();
  }
  volume.oninput=()=>{
    level();
    try{localStorage.setItem('eve.voiceVolume',volume.value)}catch{}
  };
  function connect(supported,id,transmit){
    if(!supported||room!==id)disconnect();
    if(supported){room=id;send=transmit;label()}
  }
  function disconnect(){
    stop();silence();send=room=null;pointer=null;
    muted.clear();peers.replaceChildren();lastList='';label();
  }
  function receive(data,people){
    if(!listening()||data.byteLength!==484)return;
    const id=new DataView(data).getUint32(0),p=people.get(id);
    if(!p||muted.has(id))return;
    const pos=voicePosition(camera,p);
    if(!pos.gain)return;
    const ctx=townAudio,t=ctx.currentTime;
    if(!bus){
      bus=ctx.createDynamicsCompressor();
      bus.threshold.value=-14;bus.ratio.value=16;bus.knee.value=4;
      master=ctx.createGain();level();
      bus.connect(master).connect(ctx.destination);
    }
    let ch=active.get(id);
    if(!ch){
      const gain=ctx.createGain(),pan=ctx.createStereoPanner();
      gain.gain.value=pos.gain;pan.pan.value=pos.pan;
      gain.connect(pan).connect(bus);
      ch={gain,pan,next:0};active.set(id,ch);
    }
    // Absorb short network jitter, drop a backlog instead of playing old speech.
    if(ch.next>t+.2)return;
    if(ch.next<t+.004)ch.next=t+.068;
    const buffer=ctx.createBuffer(1,480,12000),pcm=buffer.getChannelData(0),bytes=new Uint8Array(data,4);
    for(let i=0;i<480;i++)pcm[i]=decode[bytes[i]];
    const src=ctx.createBufferSource();
    src.buffer=buffer;src.connect(ch.gain);src.start(ch.next);
    ch.next+=.04;
  }
  function update(people){
    if(!send)return;
    if(!listening()&&active.size)silence();
    const names=[];
    for(const [id,ch] of active){
      const p=people.get(id),pos=p&&voicePosition(camera,p),t=townAudio.currentTime;
      if(!pos?.gain||ch.next<t-.35){remove(id);continue}
      ch.gain.gain.setTargetAtTime(pos.gain,t,.03);
      ch.pan.pan.setTargetAtTime(pos.pan,t,.03);
      names.push(p.nickname||'旅人'+id);
    }
    const status=$('speaking'),text=names.length?'◖ '+names.join('、')+' 正在说话':'';
    if(status.textContent!==text){status.textContent=text;status.hidden=!text}
    if(!$('settings').open||performance.now()<nextList)return;
    nextList=performance.now()+350;
    const rows=[...people.values()].filter(p=>muted.has(p.id)||voicePosition(camera,p).gain)
      .map(p=>[p.id,(p.nickname||'旅人')+' · '+p.id]);
    const key=JSON.stringify(rows);
    if(lastList===key)return;
    lastList=key;
    peers.replaceChildren(...rows.map(([id,name])=>{
      const row=document.createElement('div'),who=document.createElement('span'),btn=document.createElement('button');
      row.className='option';who.textContent=name;btn.type='button';
      const refresh=()=>btn.textContent=muted.has(id)?'取消静音':'静音';
      btn.onclick=()=>{
        if(!muted.delete(id)){muted.add(id);remove(id)}
        refresh();
      };
      refresh();row.append(who,btn);return row;
    }));
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();silence()}});
  label();level();
  return {press,release,stop,connect,disconnect,listening,receive,update};
}
