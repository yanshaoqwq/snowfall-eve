'use strict';

// Separate the melody from a wide, slow swell. Independent channels keep the
// diffuse tail spread across the stereo field instead of doubling the lead.
function winterRoom(context){
  const rate=context.sampleRate;
  const buffer=context.createBuffer(2,Math.ceil(rate*4.2),rate);
  for(let channel=0;channel<2;channel++){
    const samples=buffer.getChannelData(channel);
    let energy=0;
    for(let i=Math.ceil(rate*.068);i<samples.length;i++){
      const t=i/rate-.068;
      const value=(Math.random()*2-1)*(1-Math.exp(-t*15))*Math.exp(-t*1.7);
      samples[i]=value;
      energy+=value*value;
    }
    const scale=1.15/Math.sqrt(energy);
    for(let i=0;i<samples.length;i++)samples[i]*=scale;
    for(const [ms,level] of [[48,.15],[67,-.1],[89,.07],[116,.06]]){
      samples[Math.round(rate*(ms+channel*(level>0?8:-7))*.001)]+=level;
    }
  }
  return buffer;
}

// Unlock one output for music and effects, including keyboard-only play.
let townAudio;
function unlockAudio(){
  const Engine=window.AudioContext||window.webkitAudioContext;
  if(!Engine)return;
  try{
    if(!townAudio||townAudio.state==='closed')townAudio=new Engine();
    if(townAudio.state!=='running')townAudio.resume().catch(()=>{});
    return townAudio;
  }catch{return}
}

function soundtrack(flash){
  for(const event of ['keydown','pointerdown','touchend']){
    document.addEventListener(event,unlockAudio,{capture:true,passive:true});
  }
  // Match typical one-second levels while preserving each track's dynamics.
  const tracks=[['silent','平安夜',1],['midnight','午夜报佳音',1.36],['bells','铃儿响叮当 · 慢板',2]];
  const trim=()=>special ? .4 : tracks[index][2];
  const player=new Audio();
  const gift=document.querySelector('#gift'),giftFile='music/gift.mp3';
  let special=false;
  const title=()=>special?'星座の見分け方は':tracks[index][1];
  if(document.documentElement.hasAttribute('data-gift'))gift.hidden=false;
  else if(!document.documentElement.hasAttribute('data-static'))fetch(giftFile,{method:'HEAD',cache:'no-store'}).then(response=>{
    if(response.ok&&response.headers.get('content-type')?.startsWith('audio/'))gift.hidden=false;
  }).catch(()=>{});
  const toggle=document.querySelector('#musicToggle'),slider=document.querySelector('#volume');
  const reverb=document.querySelector('#reverb'),mixLabel=document.querySelector('#reverbValue');
  const AudioEngine=window.AudioContext||window.webkitAudioContext;
  let room;
  let enabled=true,volume=30,index=0,animation,started=false;
  try{
    enabled=localStorage.getItem('eve.music')!=='off';
    volume=Number(localStorage.getItem('eve.volume')??30);
    reverb.value=localStorage.getItem('eve.reverb')??42;
  }catch{}
  slider.value=volume;
  function mix(){
    const amount=Number(reverb.value)/100;
    mixLabel.value=reverb.disabled?'不可用':reverb.value+'%';
    if(!room)return;
    const {context,dry,wet}=room;
    dry.gain.setTargetAtTime(1-.32*amount,context.currentTime,.025);
    wet.gain.setTargetAtTime(1.22*amount,context.currentTime,.025);
  }
  reverb.disabled=!AudioEngine;
  reverb.oninput=()=>{
    mix();
    try{localStorage.setItem('eve.reverb',reverb.value)}catch{}
  };
  mix();
  function enableRoom(){
    if(reverb.disabled)return;
    if(!room){
      let context;
      try{
        context=unlockAudio();
        const dry=context.createGain(),wet=context.createGain();
        wet.gain.value=0;
        const low=context.createBiquadFilter(),high=context.createBiquadFilter();
        low.type='highpass';low.frequency.value=230;
        high.type='lowpass';high.frequency.value=6300;
        const tail=context.createConvolver();
        tail.normalize=false;
        tail.buffer=winterRoom(context);
        dry.connect(context.destination);
        low.connect(high).connect(tail).connect(wet).connect(context.destination);
        // Lateral reflections arrive at different times. The direct signal
        // stays centred, and both the taps and the hall fade out at zero.
        for(const [time,pan,level] of [[.021,-.94,.39],[.034,.93,.36],[.073,.72,.21],[.106,-.79,.15]]){
          const path=context.createDelay(.2),side=context.createStereoPanner(),gain=context.createGain();
          path.delayTime.value=time;side.pan.value=pan;gain.gain.value=level;
          high.connect(path).connect(side).connect(gain).connect(wet);
        }
        const input=context.createGain();
        context.createMediaElementSource(player).connect(input);
        input.connect(dry);
        input.connect(low);
        room={context,dry,wet,input};
        mix();
      }catch{
        reverb.disabled=true;mix();
        return;
      }
    }
    if(room.context.state==='suspended')room.context.resume().catch(()=>{});
  }
  function sync(){
    const on=started&&enabled;
    toggle.setAttribute('aria-pressed',String(on));
    toggle.setAttribute('aria-label',on?'暂停音乐':'播放音乐');
    toggle.querySelector('span').textContent=on?'暂停':'音乐';
    toggle.title=(on?(player.readyState<3?'加载中 · ':'')+title():'音乐')+' · M';
    gift.setAttribute('aria-pressed',String(special));
    gift.querySelector('span').textContent=special?'单曲循环 · 返回歌单':'拆开听听';
    gift.title=special?'SMEE, SONO MAKERS - 星座の見分け方は':'作者的礼物';
    try{
      localStorage.setItem('eve.music',enabled?'on':'off');
      localStorage.setItem('eve.volume',volume);
    }catch{}
  }
  function ramp(target,ms){
    if(!room)target=Math.min(1,target*trim());
    cancelAnimationFrame(animation);
    const start=performance.now(),from=player.volume;
    function tick(now){
      const t=Math.max(0,Math.min(1,(now-start)/ms));
      player.volume=from+(target-from)*t;
      if(t<1)animation=requestAnimationFrame(tick);
      else if(!enabled)player.pause();
    }
    animation=requestAnimationFrame(tick);
  }
  function begin(){
    if(!enabled||started||document.hidden)return;
    enableRoom();
    started=true;
    if(room)room.input.gain.value=trim();
    if(!player.src)player.src='music/'+tracks[index][0]+'.mp3';
    player.volume=0;
    sync();
    player.play().then(()=>{if(enabled)ramp(volume/100,1700)}).catch(error=>{
      if(error.name==='AbortError')return;
      started=false;
      sync();
      flash(error.name==='NotAllowedError'?'点击画面或按 M 播放音乐':'音乐加载失败，按 N 切换曲目');
    });
  }
  function pauseOrPlay(){
    enabled=!started;
    started=false;
    if(enabled){
      if(!volume)volume=Number(slider.value=30);
      begin();
    }else ramp(0,320);
    sync();
    flash(enabled?'♫  '+title():'音乐已暂停');
  }
  function switchTrack(useGift,manual){
    cancelAnimationFrame(animation);
    special=useGift;
    player.loop=special;
    player.src=special?giftFile:'music/'+tracks[index][0]+'.mp3';
    started=false;
    if(manual){
      enabled=true;
      if(!volume)volume=Number(slider.value=30);
    }
    sync();
    begin();
    if(manual)flash('♫  '+title());
  }
  function next(manual){
    if(!special)index=(index+1)%tracks.length;
    switchTrack(false,manual);
  }
  function level(n){
    volume=Math.min(100,Math.max(0,n));
    slider.value=volume;
    if(started)ramp(volume/100,100);
    sync();
  }
  slider.oninput=()=>level(Number(slider.value));
  toggle.onclick=pauseOrPlay;
  gift.onclick=()=>switchTrack(!special,true);
  player.onwaiting=player.onplaying=()=>{if(started)sync()};
  player.onended=()=>{if(!special)next(false)};
  document.addEventListener('visibilitychange',()=>{
    if(!started)return;
    if(document.hidden)player.pause();
    else {started=false;begin()}
  });
  sync();
  return {begin,key(e){
    if(e.code==='KeyM'){if(!e.repeat)pauseOrPlay()}
    else if(e.code==='KeyN'){if(!e.repeat)next(true)}
    else if(['Minus','Equal','NumpadAdd','NumpadSubtract'].includes(e.code)){
      level(volume+(['Minus','NumpadSubtract'].includes(e.code)?-5:5));
      flash('音乐音量  '+volume+'%');
    }else return false;
    return true;
  }};
}

// Cache decoded recordings, never pending notes. Only the current frame
// can start a loop or a step after a download finishes.
function winterAmbience(camera){
  const slider=document.querySelector('#ambience'),label=document.querySelector('#ambienceValue');
  const courtyard=[[-7.68,-63],[8.73,-83],[-8.19,38],[-51,-9.3]];
  const samples=new Map(),last=[-1,-1,-1];
  let volume,stage,nextMix=0;
  try{slider.value=localStorage.getItem('eve.ambience')??35}catch{}
  function adjust(){
    label.value=slider.value+'%';
    volume=Number(slider.value)/100;
    if(!volume)stop();
    else if(stage)stage.master.gain.setTargetAtTime(volume,stage.ctx.currentTime,.04);
  }
  slider.oninput=()=>{
    adjust();
    try{localStorage.setItem('eve.ambience',slider.value)}catch{}
  };
  adjust();
  function sample(ctx,name){
    const entry=samples.get(name);
    if(entry&&(!entry.retry||Date.now()<entry.retry))return entry.buffer;
    const state={};
    samples.set(name,state);
    fetch('music/'+name+'.mp3').then(r=>{
      if(!r.ok)throw Error(r.status);
      return r.arrayBuffer();
    }).then(bytes=>ctx.decodeAudioData(bytes)).then(buffer=>{state.buffer=buffer})
      .catch(()=>{state.retry=Date.now()+30000});
  }
  function stop(){
    if(!stage)return;
    const {ctx,master,wind,fire}=stage;
    master.gain.setTargetAtTime(0,ctx.currentTime,.012);
    wind.src.stop(ctx.currentTime+.08);
    fire?.src.stop(ctx.currentTime+.08);
    stage=null;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  function start(ctx){
    const master=ctx.createGain(),src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),level=ctx.createGain();
    master.gain.value=volume;
    master.connect(ctx.destination);
    src.buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const samples=src.buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    src.loop=true;src.playbackRate.value=.78;
    filter.type='lowpass';filter.frequency.value=290;
    level.gain.value=0;
    src.connect(filter).connect(level).connect(master);
    src.start();
    stage={ctx,master,wind:{src,level,filter}};
    nextMix=0;
  }
  function update(){
    const ctx=townAudio;
    if(document.hidden||!volume||!ctx||ctx.state!=='running')return;
    if(!stage||stage.ctx!==ctx)start(ctx);
    const now=ctx.currentTime;
    if(now<nextMix)return;
    nextMix=now+.07;
    const {wind,master}=stage;
    const inside=camera.inside;
    sample(ctx,'footfalls');
    const gust=.5+.32*Math.sin(now*.61)+.18*Math.sin(now*1.44+.5);
    wind.level.gain.setTargetAtTime((.014+.024*gust)*(inside ? .105 : 1),now,.38);
    wind.filter.frequency.setTargetAtTime(inside?150:240+270*gust,now,.5);
    let distance=12,pan=0;
    const hearth=inside?.kind==='home'&&!camera.base&&streetPoint(inside,-4.05,-1.9);
    const fires=hearth?[[hearth.x,hearth.z]]:inside?[]:courtyard;
    for(const [x,z] of fires){
      const dx=x-camera.x,dz=z-camera.z,d=Math.hypot(dx,dz);
      if(d>=distance)continue;
      distance=d;
      pan=(dx*Math.cos(camera.yaw)+dz*Math.sin(camera.yaw))/Math.max(1,d);
    }
    if(distance<9&&!stage.fire){
      const buffer=sample(ctx,'embers');
      if(!buffer)return;
      const src=ctx.createBufferSource(),level=ctx.createGain(),panner=ctx.createStereoPanner?.();
      src.buffer=buffer;src.loop=true;level.gain.value=0;
      src.connect(level).connect(panner||master);
      if(panner)panner.connect(master);
      src.start(0,now%buffer.duration);
      stage.fire={src,level,panner};
    }
    const fire=stage.fire;
    if(!fire)return;
    fire.level.gain.setTargetAtTime(.049*Math.max(0,1-distance/9)**2,now,.12);
    fire.panner?.pan.setTargetAtTime(.77*pan,now,.08);
    if(distance>10){fire.src.stop(now+.55);stage.fire=null}
  }
  function step(speed,force=1){
    if(!stage||!volume||document.hidden||stage.ctx.state!=='running')return;
    const {ctx,master}=stage,buffer=samples.get('footfalls')?.buffer;
    if(!buffer)return;
    const {x,z,inside}=camera;
    const road=Math.min(Math.abs(x)+(z< -135?12:0),Math.abs(Math.abs(x)-119),Math.abs(z),Math.abs(z+104),Math.abs(z-108))<4.9&&!(z>183&&Math.abs(x)<54);
    const surface=inside?2:road?1:0;
    const variation=last[surface]=(last[surface]+1+Math.floor(Math.random()*3))%4;
    const src=ctx.createBufferSource(),env=ctx.createGain();
    src.buffer=buffer;
    src.playbackRate.value=.965+Math.random()*.07;
    env.gain.value=force*(inside?.078:.095)*Math.min(1,.25+speed*.16);
    src.connect(env).connect(master);
    src.start(0,(surface*4+variation)*.5,.41);
  }
  // Reuse the town's recorded bronze bell for the distant church clock.
  // Never queue a missed strike while the tab is hidden or the sample loads.
  function clockBell(strike){
    if(!stage||!volume||document.hidden||stage.ctx.state!=='running')return;
    const {ctx,master}=stage,buffer=sample(ctx,'bell');
    if(!strike||!buffer)return;
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    const distance=Math.hypot(camera.x+.9,camera.z+151);
    gain.gain.value=(camera.inside?.14:.31)/(1+distance/140);
    src.buffer=buffer;src.playbackRate.value=.32;
    src.connect(gain).connect(master);
    src.start();
  }
  return {update,step,stop,clockBell};
}
