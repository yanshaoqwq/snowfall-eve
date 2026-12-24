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

// The soundscape is generated locally after a user gesture. No microphone,
// extra downloads or audio work on the title screen.
function winterAmbience(camera){
  const slider=document.querySelector('#ambience'),label=document.querySelector('#ambienceValue');
  const courtyard=[[-7.68,-63],[8.73,-83],[-8.19,38],[-51,-9.3]];
  const fireplace=[[-4.05,-1.9]];
  let volume,stage,nextPop=0,nextMix=0;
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
  function stop(){
    if(!stage)return;
    const {ctx,master,wind,fire}=stage;
    master.gain.setTargetAtTime(0,ctx.currentTime,.012);
    wind.src.stop(ctx.currentTime+.08);
    fire.src.stop(ctx.currentTime+.08);
    stage=null;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  function start(ctx){
    const master=ctx.createGain();
    master.gain.value=volume;
    master.connect(ctx.destination);
    const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    function layer(freq,speed){
      const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),level=ctx.createGain();
      const pan=ctx.createStereoPanner?.();
      src.buffer=noise;src.loop=true;src.playbackRate.value=speed;
      filter.type='lowpass';filter.frequency.value=freq;
      level.gain.value=0;
      src.connect(filter).connect(level).connect(pan||master);
      if(pan)pan.connect(master);
      src.start();
      return {src,level,filter,pan};
    }
    stage={ctx,master,noise,wind:layer(290,.78),fire:layer(660,1.14)};
    nextMix=nextPop=0;
  }
  function burst(freq,duration,amount,pan,rate=1,delay=0){
    const {ctx,master,noise}=stage;
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),env=ctx.createGain();
    src.buffer=noise;src.playbackRate.value=rate;
    filter.type='bandpass';filter.Q.value=.74;filter.frequency.value=freq;
    const t=ctx.currentTime+delay;
    env.gain.setValueAtTime(.00001,t);
    env.gain.linearRampToValueAtTime(amount,t+Math.min(.014,duration*.14));
    env.gain.exponentialRampToValueAtTime(.00001,t+duration);
    src.connect(filter).connect(env).connect(pan||master);
    src.start(t,Math.random());src.stop(t+duration);
  }
  function update(){
    const ctx=townAudio;
    if(!volume||!ctx||ctx.state!=='running')return;
    if(!stage||stage.ctx!==ctx)start(ctx);
    const now=ctx.currentTime;
    if(now<nextMix)return;
    nextMix=now+.07;
    const {wind,fire}=stage;
    const inside=camera.inside?.id;
    const gust=.5+.32*Math.sin(now*.61)+.18*Math.sin(now*1.44+.5);
    wind.level.gain.setTargetAtTime((.026+.038*gust)*(inside ? .105 : 1),now,.38);
    wind.filter.frequency.setTargetAtTime(inside?150:240+270*gust,now,.5);
    let distance=12,pan=0;
    const fires=inside===3?fireplace:inside?[]:courtyard;
    for(const [x,z] of fires){
      const dx=x-camera.x,dz=z-camera.z,d=Math.hypot(dx,dz);
      if(d>=distance)continue;
      distance=d;
      pan=(dx*Math.cos(camera.yaw)+dz*Math.sin(camera.yaw))/Math.max(1,d);
    }
    const strength=Math.max(0,1-distance/10)**2;
    fire.pan?.pan.setTargetAtTime(.89*pan,now,.07);
    fire.level.gain.setTargetAtTime(strength*(.124+.012*Math.sin(now*6.17)),now,.14);
    if(strength>.02&&now>=nextPop){
      nextPop=now+.084+Math.random()**2*.46;
      burst(1050+Math.random()*2800,.035+Math.random()*.095,strength*(.064+.12*Math.random()),fire.pan);
    }
  }
  function step(speed){
    if(!stage||!volume||document.hidden||stage.ctx.state!=='running')return;
    const gain=Math.min(1,.23+speed*.17);
    const {x,z,inside}=camera;
    const road=Math.min(Math.abs(x)+(z< -135?12:0),Math.abs(Math.abs(x)-119),Math.abs(z),Math.abs(z+104),Math.abs(z-108))<4.9&&!(z>183&&Math.abs(x)<54);
    const rate=.92+Math.random()*.16;
    burst((inside?178:road?260:350)*rate,.166,gain*.43,null,rate);
    if(!inside){
      burst((road?2740:1540)*rate,road ? .099 : .24,gain*(road ? .089 : .149),null,rate,.022);
      if(!road)burst(3170*rate,.14,.071*gain,null,rate,.079);
    }
  }
  return {update,step,stop};
}
