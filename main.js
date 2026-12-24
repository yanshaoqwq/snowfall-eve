'use strict';
(function(){
  const $=q=>document.querySelector(q);
  const canvas=$('#world');
  const params=new URLSearchParams(location.search);
  const app=$('#app');
  drawSnowEdge($('#snowEdge'));
  const avenueMap=scenes[1];
  const keys=new Set();
  const camera={x:0,y:1.62,z:0,yaw:0,pitch:0,bob:0};
  let pendingYaw=0,pendingPitch=0;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const motion=()=>reducedMotion.matches?0:settings.motion();
  let still=0,breathTime=0,breathStrength=0;
  function breathe(dt,travel){
    const seated=rest&&!rest.leaving&&rest.progress===1;
    const quiet=(seated||!rest)&&travel<.009*dt&&!lift&&!velocity&&!snow.scooping();
    still=quiet?still+dt:0;
    const ready=still>(seated?1.9:4.2);
    breathStrength+=((ready?1:0)-breathStrength)*(1-Math.exp(-dt*(ready?.56:6)));
    if(ready||breathStrength>.001)breathTime+=dt;
    else breathTime=0;
    // A shorter inhale, a slow release, and a small pause at the bottom.
    const cycle=breathTime*(Math.PI*2/5.65)+.17*Math.sin(breathTime*.53);
    camera.breath=-Math.cos(cycle+.31*(1-Math.cos(cycle)))*breathStrength*
      (seated?.014:.011)*motion();
  }
  let walking=false, slide, device, elapsed=0, dragging=false;
  let previous=0, tipTimer;
  const music=soundtrack(flash);
  const ambient=winterAmbience(camera);
  const studio=wardrobe(camera);
  const settings=createSettings({music,flash,leave,resume(){
    if(walking){canvas.focus();lock()}
  }});
  const actors=World.movingObjects();
  const activities=createActivities({camera,flash,send:(name,payload)=>company.send(name,payload)});
  const company=visitors(camera,(shot,id)=>snow.receive(shot,id),activities.sync,seatTaken,flash,displayMessage,clearChat);
  actors.paintSelf=g=>company.paintSelf(g);
  const map=streetMap(camera,company);
  const snow=createSnowplay({
    camera,canvas,flash,onThrow:company.throwBall,
    targets:()=>[...activities.targets(),...company.targets()],
    onImpact(id,hit){
      if(id==='self'){frostOnLens();company.mark(hit);flash('啪，接到一个雪球')}
      else if(!activities.hit(id))flash('雪球落在了朋友身上');
    }
  });
  const pad=mobileControls({canvas,settings:openSettings,
    look:(x,y)=>turn(x,y,.0038),press:code=>keyDown({code,preventDefault(){}}),release:code=>keyUp({code})});
  const touch=app.classList.contains('touch-layout');
  camera.touch=touch;
  if(touch){
    canvas.addEventListener('pointerdown',()=>music.begin());
    $('#touchPad').addEventListener('pointerdown',()=>music.begin());
  }
  let mouseButtons=0,leaveTimer;
  function releaseControls(){
    if(mouseButtons&2)finishRightDrag();
    mouseButtons=0;
    keys.clear();dragging=false;
    pendingYaw=pendingPitch=0;
    vx=vz=0;
    snow.releaseControls();map.show(false);
  }
  const chat=$('#chat'),chatButton=$('#chatButton'),composer=$('#composer'),chatInput=$('#chatInput');
  const messages=$('#messages'),feedback=$('#chatStatus'),mute=$('#chatMute');
  let muted=false,chatAt=0,hideMessages;
  function clearChat(){
    clearTimeout(hideMessages);
    chat.classList.remove('recent');
    messages.replaceChildren();chatInput.value='';
  }
  function displayMessage({id,name,text},mine){
    if(muted&&!mine)return;
    const line=document.createElement('p'),author=document.createElement('b');
    author.textContent=mine?'我':name==='旅人'+id?name:name+' · '+id;
    line.append(author,document.createTextNode(text));
    messages.append(line);
    while(messages.childElementCount>30)messages.firstChild.remove();
    clearTimeout(hideMessages);
    chat.classList.add('recent');
    messages.scrollTop=messages.scrollHeight;
    hideMessages=setTimeout(()=>chat.classList.remove('recent'),6500);
  }
  function toggleChat(show,resume=true){
    if(show){
      if(!walking||settings.isOpen())return;
      releaseControls();
      composer.hidden=false;
      if(document.pointerLockElement)document.exitPointerLock();
      chatInput.focus({preventScroll:true});
      messages.scrollTop=messages.scrollHeight;
    }else{
      composer.hidden=true;
      feedback.textContent='';
      if(resume){canvas.focus();lock()}
    }
    chatButton.setAttribute('aria-expanded',String(show));
  }
  chatButton.onclick=()=>toggleChat(true);
  $('#chatClose').onclick=()=>toggleChat(false);
  mute.onclick=()=>{
    muted=!muted;
    mute.textContent=muted?'显示消息':'屏蔽消息';
    mute.setAttribute('aria-pressed',String(muted));
    if(muted)messages.replaceChildren();
    chatInput.focus();
  };
  composer.onsubmit=e=>{
    e.preventDefault();
    const text=chatInput.value.trim();
    if(!text){toggleChat(false);return}
    if(performance.now()<chatAt){feedback.textContent='稍等一下再发';return}
    if(!company.chat(text)){feedback.textContent='尚未连接，消息未发送';return}
    chatAt=performance.now()+1200;
    chatInput.value='';
    toggleChat(false);
  };

  function openSettings(){
    releaseControls();
    settings.open(walking);
    if(document.pointerLockElement)document.exitPointerLock();
  }
  let entrances=[],prepared,request,failedDoor,pendingEntry,loading;
  let opened=false,opening=0;
  function releaseRoom(){
    loading?.abort();
    request=null;failedDoor=null;pendingEntry=null;
    opened=false;opening=0;
    delete camera.building;
    if(prepared)device.prepareRoom(null);
    prepared=null;
  }
  function preload(door){
    if(door===request)return;
    releaseRoom();
    if(!door)return;
    request=door;
    loading=new AbortController();
    const {signal}=loading;
    import('./interiors.js?v=1861fada78c1').then(async ({furnishRoom,loadDecor})=>{
      if(signal.aborted)return;
      const assets=await loadDecor(door.kind,signal);
      if(signal.aborted)return;
      const model=furnishRoom(door.id,door.kind,assets);
      device.prepareRoom(model);
      prepared=roomSurface(door,model);
      if(pendingEntry===door){
        pendingEntry=null;
        if(walking&&!settings.isOpen()&&!rest&&!lift&&!velocity&&!snow.scooping()&&doorway()===door)openDoor(door);
      }
    }).catch(error=>{
      if(signal.aborted)return;
      failedDoor=door;
      if(pendingEntry)flash('室内加载失败，请再按一次开门');
      pendingEntry=null;
      console.warn(error);
    });
  }
  function doorway(){
    if(camera.inside)return Math.hypot(camera.x-camera.inside.x,camera.z-camera.inside.z)<2.25?camera.inside:null;
    let distance=8,door=null;
    for(const d of entrances){
      const x=camera.x-d.x,z=camera.z-d.z;
      if(Math.abs(x)>10||Math.abs(z)>10||d.nx*x+d.nz*z<-.08)continue;
      const r=Math.hypot(x,z);
      if(r<distance){door=d;distance=r}
    }
    if(!door&&request&&Math.hypot(camera.x-request.x,camera.z-request.z)<10)door=request;
    preload(door);
    if(door&&distance<2.32)return door;
    pendingEntry=null;
    return null;
  }
  function openDoor(door){
    if(prepared?.door!==door){
      if(failedDoor===door){releaseRoom();preload(door)}
      pendingEntry=pendingEntry===door?null:door;
      flash(pendingEntry?'正在准备室内…':'已取消开门');
      return;
    }
    if(opened){
      const p=roomPoint(door,camera);
      if(Math.abs(p.z-6)*door.length<.24){flash('往旁边退一步再关门');return}
    }
    opened=!opened;
  }
  function drawDoor(dt){
    if(!request)return;
    opening=Math.max(0,Math.min(1,opening+(opened?1:-1)*dt*2.4));
    const d=request,inside=!!camera.inside;
    const t=opening*opening*(3-2*opening);
    camera.building=t>0||inside?d:null;
    const {nx,nz,x,z}=d;
    const box=(u,y,v,w,h,depth,c,m)=>actors.box(x+nz*u+nx*v,y,z-nx*u+nz*v,nx?depth:w,h,nx?w:depth,c,m);
    const brass=0xe2b36e,wood=0x57392f,trim=0x2c2628;
    for(const s of [-1,1]){
      box(s*.975,1.32,0,.129,2.64,.14,trim);
      const u=s*(.456+.923*t);
      box(u,1.31,0,.914,2.62,.074,wood);
      for(const v of [-1,1]){
        box(u,1.62,v*.04,.758,1.64,.02,trim);
        box(u,1.62,v*.052,.676,1.55,.013,v<0?0x668098:0xd39c60,1);
        box(u,.49,v*.041,.74,.44,.018,0x84523c);
        box(u,1.62,v*.062,.032,1.56,.018,brass);
        for(const y of [1.39,2.02])box(u,y,v*.062,.68,.03,.018,brass);
        box(u-s*.338,1.14,v*.085,.044,.45,.066,brass,1);
      }
    }
    box(0,2.66,0,2.13,.13,.18,wood);
    box(0,2.72,0,2.19,.034,.19,brass,1);
  }

  const seatHint=$('#seatHint');
  let foot=1,lift=0,velocity=0,pace=0,seats=[],rest=null,vx=0,vz=0;
  function closestSeat(){
    if(lift||velocity||snow.scooping()||activities.active()||settings.isOpen())return;
    let best,score=Infinity;
    for(const seat of camera.inside?prepared.seats:seats){
      const dx=seat.x-camera.x,dz=seat.z-camera.z;
      if(Math.abs(dx)>2.1||Math.abs(dz)>2.1)continue;
      const distance=Math.hypot(dx,dz);
      if(distance>2.1)continue;
      const facing=(dx*Math.sin(camera.yaw)-dz*Math.cos(camera.yaw))/distance;
      const cost=distance+.95*(1-facing);
      if(cost>=score||facing<.28||camera.pitch>.65)continue;
      let taken=false;
      for(const person of company.people())if(person.seat===seat.id){taken=true;break}
      if(!taken){best=seat;score=cost}
    }
    return best;
  }
  function sit(seat){
    releaseControls();
    const {x,z,yaw}=camera;
    const turn=Math.atan2(Math.sin(seat.yaw-yaw),Math.cos(seat.yaw-yaw));
    // Keep the existing view when it fits the seated head range.
    const correction=Math.sign(turn)*Math.max(0,Math.abs(turn)-1.35);
    rest={seat,x,z,yaw,turn:correction,progress:0,leaving:false,
      duration:Math.max(.64,Math.abs(correction)*.6,Math.hypot(seat.x-x,seat.z-z)*.43)};
    camera.seat=seat.id;
    camera.seatYaw=seat.yaw;
    seatHint.hidden=true;
    flash(touch?'点起身或推动摇杆':'F、空格或移动起身');
  }
  function rise(){
    rest.leaving=true;
    pendingYaw=pendingPitch=0;
    delete camera.seat;
    delete camera.seatYaw;
    $('#toast').classList.remove('show');
  }
  function seatTaken(id){
    if(rest&&!rest.leaving&&rest.seat.id===id){
      rise();
      flash('这个位置有人了，试试旁边吧');
    }
  }
  function sitting(dt){
    settle(dt);
    const p=rest;
    p.progress=Math.max(0,Math.min(1,p.progress+dt*(p.leaving?-1.7:1/p.duration)));
    const t=p.progress*p.progress*(3-2*p.progress);
    camera.x=p.x+(p.seat.x-p.x)*t;
    camera.z=p.z+(p.seat.z-p.z)*t;
    camera.y=1.62-.29*t;
    if(!p.leaving&&p.turn!==null){
      camera.yaw=p.yaw+p.turn*t;
      if(t===1)p.turn=null;
    }
    if(p.leaving&&t===0)rest=null;
  }
  function home(pose=avenueMap.start){
    releaseControls();
    snow.clear();activities.clear();
    rest=null;seatHint.hidden=true;
    delete camera.seat;
    delete camera.seatYaw;
    [camera.x,camera.z,camera.yaw,camera.pitch]=pose;
    camera.y=1.62;
    lift=velocity=0;
    foot=1;
    pace=camera.bob=0;
    still=breathTime=breathStrength=camera.breath=0;
    device.stamp(camera.x,camera.z,0,0);
  }
  function loadTown(){
    const town=makeTown(avenueMap);
    entrances=town.entrances;
    device.load(town,avenueMap,touch);
    slide=walkingSurface(avenueMap,town.obstacles);
    seats=town.seats;
    snow.reset(town);
    map.load(town);
    // Old bookmarks now lead to landmarks on the same street network.
    const view=params.get('view')||({'0':'clock','2':'crossing'})[params.get('scene')];
    home(Object.hasOwn(avenueMap.views,view)?avenueMap.views[view]:avenueMap.start);
    device.render(camera,elapsed);
  }
  function flash(message){
    const tip=$('#toast');
    tip.textContent=message;
    tip.classList.add('show');
    clearTimeout(tipTimer);
    tipTimer=setTimeout(()=>tip.classList.remove('show'),3000);
  }
  function lock(){
    if(touch||!walking||settings.isOpen()||!composer.hidden||document.pointerLockElement===canvas)return;
    try{canvas.requestPointerLock?.()?.catch(()=>{});}catch{}
  }
  function enter(preview=false){
    if(walking)return;
    walking=true;
    company.enter(avenueMap.id);
    app.classList.add('walking');
    $('#intro').hidden=true;
    canvas.focus();
    if(touch){
      if(!preview)music.begin();
      flash('左侧摇杆移动 · 右侧滑动环视 · 按住抛雪蓄力');
    }else if(!preview){
      music.begin();
      flash('WASD 移动　 空格跳跃　 E 捧雪　 左键抛球　 Esc 设置');
      lock();
    }else flash('点击画面开始漫步和播放音乐　 E 捧雪　 左键抛球');
  }
  function leave(){
    if(!walking)return;
    delete camera.inside;releaseRoom();
    walking=dragging=false;
    toggleChat(false,false);clearChat();
    ambient.stop();
    company.clear();
    if(document.pointerLockElement)document.exitPointerLock();
    app.classList.remove('walking');
    $('#intro').hidden=false;
    $('#toast').classList.remove('show');
    home();
  }
  // Footfalls follow actual distance, so bobbing never pulls the player
  // forward or brakes them mid-stride. Ease input changes independently.
  const slowWalk={speed:1.32,period:.76,rise:.003};
  const walk={speed:2.6,period:.575,rise:.0045};
  const sprint={speed:6.7,period:.365,rise:.007};
  let stride=1,effort=0;
  function settle(dt){
    effort=0;
    pace=0;
    const decay=Math.exp(-dt*16);
    camera.bob*=decay;
  }
  function move(dt){
    if(lift||velocity){
      lift=Math.max(0,lift+velocity*dt-8*dt*dt);
      velocity=lift?velocity-16*dt:0;
      camera.y=1.62+lift;
    }
    const axes=pad.axes();
    const a=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+axes.y;
    const b=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+axes.x;
    const input=Math.hypot(a,b);
    if(!input&&Math.hypot(vx,vz)<.015){vx=vz=0;settle(dt);return}
    const run=keys.has('ShiftLeft')||keys.has('ShiftRight');
    const slow=keys.has('ControlLeft')||keys.has('ControlRight')||keys.has('KeyC');
    const gait=slow?slowWalk:run?sprint:walk;
    const speed=gait===walk?settings.walkSpeed():gait.speed;
    const scale=speed/Math.max(1,input);
    const targetX=scale*(Math.sin(camera.yaw)*a+Math.cos(camera.yaw)*b);
    const targetZ=scale*(-Math.cos(camera.yaw)*a+Math.sin(camera.yaw)*b);
    const rate=input?13:24, response=1-Math.exp(-rate*dt);
    const dx=targetX*dt+(vx-targetX)*response/rate;
    const dz=targetZ*dt+(vz-targetZ)*response/rate;
    vx+=(targetX-vx)*response;
    vz+=(targetZ-vz)*response;
    const {x,z}=camera;
    walkThrough(camera,dx,dz,slide,prepared,opened&&opening>.84&&!lift&&!velocity&&!snow.scooping()&&!activities.active());
    const moved=Math.hypot(camera.x-x,camera.z-z);
    if(lift||moved<.00001){settle(dt);return}
    effort+=dt;
    const strideLength=gait.period*(gait.speed*.55+speed*.45)*stride;
    const next=pace+moved/strideLength;
    // Keep footsteps audible without shifting the horizon sideways. Fade in
    // over the first half-stride and avoid reinforcing the landing impulse.
    const weight=motion()*Math.min(1,effort*3.5,moved/(speed*dt));
    const height=-gait.rise*Math.cos(2*Math.PI*next);
    camera.bob+=(height*weight-camera.bob)*(1-Math.exp(-dt*20));
    pace=next%1;
    if(next>=1){
      const force=(foot===1?1:.81)*(.88+Math.random()*.16)*Math.min(1,.52+effort*.52);
      ambient.step(moved/dt,force);
      stride=1+.028*foot+.07*(Math.random()-.5);
      if(!camera.inside)device.stamp(camera.x,camera.z,Math.atan2(camera.x-x,z-camera.z),foot);
      foot=-foot;
    }
  }
  function frame(now){
    const dt=Math.max(0,Math.min((now-previous)*.001,.12)); previous=now;
    if(!document.hidden){
      elapsed+=dt;
      actors.data.n=actors.lights.n=0;
      if(walking){
        const x=camera.x,z=camera.z;
        updateLook(dt);
        if(rest)sitting(dt);
        else move(dt);
        breathe(dt,Math.hypot(camera.x-x,camera.z-z));
        ambient.update();
        const door=doorway();
        drawDoor(dt);
        const action=rest||lift||velocity||snow.scooping()||activities.active()||settings.isOpen()?''
          :door?((opened?'关门':'开门')+' · '+door.name):closestSeat()?'坐下':'';
        seatHint.hidden=!action;
        if(seatHint.dataset.action!==action){
          seatHint.dataset.action=action;
          seatHint.lastChild.textContent=' '+action;
        }
        if(!camera.inside)activities.update(dt,actors);
        company.update(dt,actors);
        if(!camera.inside)snow.update(dt,actors);
        map.draw();
      }
      camera.quality=settings.quality();
      camera.visibility=settings.visibility();
      pad.update({walking,scene:avenueMap.id,indoors:!!camera.inside,menu:settings.isOpen()||!composer.hidden,seated:!!rest&&!rest.leaving,game:activities.active()});
      studio.update(elapsed,settings.isOpen());
      // Keep the full crouching pose for other players and the reflection.
      // Most of the gathering motion comes from the hands in first person.
      const eye=snow.scooping()?{...camera,y:1.62+(camera.y-1.62)*motion()*.35}:camera;
      device.render(eye,elapsed,actors);
    }
    requestAnimationFrame(frame);
  }
  function error(message){
    $('#failure').hidden=false;
    $('#failure').textContent=message;
    $('#enterButton').disabled=true;
  }
  try{
    device=renderer(canvas);
    loadTown();
    if(params.get('walk')==='1')enter(true);
    requestAnimationFrame(frame);
  }catch(e){console.error(e);error(e.message);return}
  $('#help').onclick=openSettings;
  $('#enterButton').onclick=()=>enter();
  function keyDown(e){
    if(settings.isOpen())return;
    if(!composer.hidden){
      if(e.repeat&&e.code==='Enter'&&!e.isComposing)e.preventDefault();
      if(e.code==='Escape'&&!e.isComposing){e.preventDefault();toggleChat(false)}
      return;
    }
    if(walking&&!e.isComposing&&(e.code==='Enter'||e.code==='NumpadEnter')){
      e.preventDefault();if(!e.repeat)toggleChat(true);return;
    }
    if(walking)e.preventDefault();
    if(e.code==='Escape'||(walking&&e.code==='KeyP')){e.preventDefault();if(!e.repeat)openSettings();return}
    if(music.key(e))return;
    if(!walking){
      if(e.repeat)return;
      if(e.code==='Enter'&&document.activeElement.tagName!=='BUTTON')enter();
    }else{
      if(e.code==='Tab'){map.show(true);return}
      if(e.repeat)return;
      if(rest&&['KeyF','Space','KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
        if(!rest.leaving)rise();
        if(e.code.startsWith('Key')&&e.code!=='KeyF')keys.add(e.code);
        return;
      }
      if(!rest&&e.code==='KeyF'){
        const door=doorway();
        if(door&&!activities.active()&&!lift&&!velocity&&!snow.scooping()){openDoor(door);return}
        const seat=closestSeat();
        if(seat){sit(seat);return}
      }
      if(!camera.inside&&activities.key(e.code,true)){
        e.preventDefault();
        if(e.code==='KeyF')snow.releaseControls();
        return;
      }
      if(camera.inside&&['KeyE','KeyQ','Space'].includes(e.code))return;
      if(e.code==='Space'){
        if(!lift&&!velocity&&!snow.scooping()){
          snow.input('gather',false);
          velocity=5.5;
        }
        return;
      }
      if(e.code==='KeyE'||e.code==='KeyQ'){
        if(e.code==='KeyQ'||(!rest&&!lift&&!velocity))snow.input(e.code==='KeyE'?'gather':'throw',true);
        return;
      }
      if(!e.repeat&&['KeyW','KeyA','KeyS','KeyD'].includes(e.code))music.begin();
      if(e.code==='KeyH'){company.wave();return}
      if(e.code==='KeyR'){delete camera.inside;releaseRoom();home()}
      keys.add(e.code);
    }
  }
  function keyUp(e){
    keys.delete(e.code);
    if(!walking||!composer.hidden||settings.isOpen())return;
    e.preventDefault?.();
    if(e.code==='Tab')map.show(false);
    if(activities.key(e.code,false))return;
    if(e.code==='KeyE'||e.code==='KeyQ')snow.input(e.code==='KeyE'?'gather':'throw',false);
  }
  function keyboard(e){
    if(e.code==='AltLeft'||e.code==='AltRight'||e.code==='MetaLeft'||e.code==='MetaRight')return;
    if(e.code==='Tab'&&(e.altKey||e.metaKey)){
      if(e.type==='keydown')releaseControls();
      return;
    }
    if(e.isComposing)return;
    const down=e.type==='keydown';
    const inGame=walking&&composer.hidden&&!settings.isOpen();
    const shortcut=e.altKey||e.ctrlKey||e.metaKey;
    // Keep normal text editing and menu focus traversal. Block navigation
    // shortcuts even when the game has released its pointer for chat.
    if(!inGame){
      if(walking&&(e.code==='F5'||e.code.startsWith('Browser')||
        (shortcut&&['KeyW','KeyR','KeyT','KeyN','KeyL','F4'].includes(e.code))||
        (e.altKey&&['ArrowLeft','ArrowRight'].includes(e.code)))){
        consume(e);return;
      }
      if(settings.isOpen())return;
    }else{
      consume(e);
      // Ctrl is also slow walk. Never turn Ctrl+R into a respawn.
      if(down&&(e.altKey||e.metaKey||(e.ctrlKey&&!['ControlLeft','ControlRight','KeyW','KeyA','KeyS','KeyD','Space','KeyE','KeyQ','KeyF','ShiftLeft','ShiftRight','Escape'].includes(e.code))))return;
    }
    if(down)keyDown(e);else keyUp(e);
  }
  window.addEventListener('keydown',keyboard,true);
  window.addEventListener('keyup',keyboard,true);
  window.addEventListener('blur',releaseControls);
  window.addEventListener('pagehide',()=>{ambient.stop();company.clear()});
  window.addEventListener('pageshow',e=>{if(e.persisted&&walking)company.enter(avenueMap.id)});
  let lockSettlesAt=0;
  document.addEventListener('pointerlockchange',()=>{
    pendingYaw=pendingPitch=0;
    dragging=false;
    // Ignore cursor recentering when a menu hands control back to the game.
    lockSettlesAt=document.pointerLockElement===canvas?performance.now()+50:0;
    if(!document.pointerLockElement&&walking&&composer.hidden&&!settings.isOpen())openSettings();
  });
  document.addEventListener('pointerlockerror',()=>{
    if(walking&&!settings.isOpen())flash('点击画面或按住鼠标拖动环视　 Esc 设置');
  });
  // Own the stroke at window capture, before document-level gesture handlers.
  const playing=()=>walking&&composer.hidden&&!settings.isOpen();
  const capture={capture:true,passive:false};
  function consume(e){
    if(e.cancelable)e.preventDefault();
    e.stopImmediatePropagation();
  }
  // Native browser gestures may navigate without a cancelable DOM event.
  // Only request confirmation during a right-button stroke and its release.
  function confirmGestureExit(e){
    e.preventDefault();
    e.returnValue=true;
  }
  function finishRightDrag(){
    clearTimeout(leaveTimer);
    leaveTimer=setTimeout(()=>window.removeEventListener('beforeunload',confirmGestureExit),450);
  }
  function updateButtons(buttons){
    const changed=buttons^mouseButtons;
    mouseButtons=buttons;
    if(changed&2){
      if(buttons&2){
        clearTimeout(leaveTimer);
        window.addEventListener('beforeunload',confirmGestureExit);
        if(!camera.inside&&!rest&&!lift&&!velocity)snow.input('gather',true);
      }else{
        finishRightDrag();
        snow.input('gather',false);
      }
    }
    if(changed&1){
      if(buttons&1){
        if(document.pointerLockElement===canvas){if(!camera.inside)snow.input('throw',true)}
        else dragging=true;
      }else{
        if(!dragging)snow.input('throw',false);
        dragging=false;
      }
    }
  }
  function playPointer(e){
    if(e.pointerType!=='mouse'||!playing()||(e.target!==canvas&&!mouseButtons))return;
    if(e.type==='pointercancel'){releaseControls();return}
    if(e.type==='pointerdown'&&!document.pointerLockElement&&canvas.hasPointerCapture(e.pointerId)===false){
      if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
    }
    // Additional mouse buttons transition via pointermove while one is held.
    // Canceling pointerdown suppresses the corresponding legacy mouse events.
    const held=mouseButtons;
    if(e.type!=='pointermove'||held||e.button!==-1)updateButtons(e.buttons&3);
    if(e.type==='pointermove'){
      if((dragging||document.pointerLockElement===canvas)&&e.timeStamp>=lockSettlesAt)
        turn(e.movementX,e.movementY,.0016);
      if(!held&&!mouseButtons)return;
    }
    consume(e);
  }
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])
    window.addEventListener(type,playPointer,capture);
  for(const type of ['mousedown','mouseup','mousemove','contextmenu','auxclick','dragstart','wheel']){
    window.addEventListener(type,e=>{
      if(playing()&&(e.target===canvas||mouseButtons)&&(type!=='mousemove'||mouseButtons||e.buttons))consume(e);
    },capture);
  }
  canvas.onclick=()=>{if(!composer.hidden)toggleChat(false);else{music.begin();lock()}};
  function turn(dx,dy,rate){
    if(!walking||settings.isOpen()||!composer.hidden||(rest&&(rest.turn!==null||rest.leaving)))return;
    const gain=settings.sensitivity()*rate;
    pendingYaw+=dx*gain;
    pendingPitch-=dy*gain*.8;
  }
  function updateLook(dt){
    if(!pendingYaw&&!pendingPitch)return;
    // Consume only input since the last frame. Drop excess movement on a
    // hitch or a pointer-lock spike, never replay it after the hand stops.
    const budget=Math.min(dt,1/30);
    const scale=Math.min(1,budget/Math.hypot(pendingYaw/4.8,pendingPitch/3.2));
    camera.yaw+=pendingYaw*scale;
    camera.pitch=Math.min(1.08,Math.max(-1.29,camera.pitch+pendingPitch*scale));
    if(rest){
      const diff=camera.yaw-rest.seat.yaw;
      camera.yaw=rest.seat.yaw+Math.max(-1.49,Math.min(1.49,Math.atan2(Math.sin(diff),Math.cos(diff))));
    }
    pendingYaw=pendingPitch=0;
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();leave();error('图形设备连接中断，请刷新页面。')});
})();
