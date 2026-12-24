'use strict';
(function(){
  const $=q=>document.querySelector(q);
  const canvas=$('#world');
  const params=new URLSearchParams(location.search);
  const app=$('#app');
  const cards=[...document.querySelectorAll('[data-scene]')];
  const keys=new Set();
  const camera={x:0,y:1.62,z:0,yaw:0,pitch:0,sway:0,bob:0};
  let pendingYaw=0,pendingPitch=0;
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
      (seated?.022:.017)*settings.motion()/.4;
  }
  let index=0, walking=false, slide, device, elapsed=0, dragging=false;
  let previous=0, tipTimer;
  const music=soundtrack(flash);
  const studio=wardrobe(camera);
  const settings=createSettings({music,flash,leave,resume(){
    if(walking){canvas.focus();lock()}
  }});
  const actors=World.movingObjects();
  const activities=createActivities({camera,flash,send:(name,payload)=>company.send(name,payload)});
  const company=visitors(camera,(shot,id)=>snow.receive(shot,id),activities.sync,seatTaken,flash);
  actors.paintSelf=g=>company.paintSelf(g);
  const map=streetMap(camera,company);
  const snow=createSnowplay({
    camera,canvas,flash,onThrow:company.throwBall,
    targets:()=>index===1?[...activities.targets(),...company.targets()]:company.targets(),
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
  function releaseControls(){
    keys.clear();dragging=false;
    pendingYaw=pendingPitch=0;
    vx=vz=0;
    snow.releaseControls();map.show(false);
  }
  function openSettings(){
    releaseControls();
    settings.open(walking);
    if(document.pointerLockElement)document.exitPointerLock();
  }
  const entrances=[
    {id:3,name:'高层公寓',x:-26.6,z:-36.85,viewpoint:[-11,20,1]},
    {id:4,name:'街角咖啡馆',x:-27.1,z:-61.9,viewpoint:[-6,0,-50]},
    {id:5,name:'教堂',x:-.9,z:-148.6,viewpoint:[-.9,0,-174]}
  ];
  let outside,prepared,request,failedDoor;
  function releaseRoom(){
    request=null;failedDoor=null;
    if(prepared)device.prepareRoom(null);
    prepared=null;
  }
  function preload(door){
    if(door===request)return;
    releaseRoom();
    if(!door)return;
    request=door;
    import('./interiors.js').then(({furnishRoom})=>{
      if(request!==door)return;
      const model=furnishRoom(door.id);
      device.prepareRoom(model);
      const area={id:1,maxX:4.64,far:-5.59,front:5.56};
      prepared={door,seats:model.seats,slide:walkingSurface(area,model.obstacles)};
    }).catch(error=>{
      if(request!==door)return;
      failedDoor=door;
      console.warn(error);
    });
  }
  function doorway(){
    if(camera.inside)return Math.hypot(camera.x,camera.z-5.9)<2.25?camera.inside:null;
    if(index!==1)return null;
    const door=entrances.find(d=>Math.hypot(d.x-camera.x,d.z-camera.z)<(d===request?10:8));
    preload(door||null);
    return door&&Math.hypot(camera.x-door.x,camera.z-door.z)<2.32?door:null;
  }
  function exitRoom(reconnect=true){
    if(!outside)return;
    const {pose}=outside;
    slide=outside.slide;seats=outside.seats;outside=null;
    delete camera.inside;
    home(pose);
    // Keep the same buffers for immediate re-entry. Walking away releases them.
    if(reconnect)company.enter(index);
  }
  function openDoor(door){
    if(camera.inside){exitRoom();flash('回到玻璃街区');return}
    if(prepared?.door!==door){
      if(failedDoor===door){releaseRoom();preload(door);flash('正在重新加载室内')}
      else flash('正在准备室内，稍后再试');
      return;
    }
    outside={slide,seats,pose:[camera.x,camera.z,camera.yaw+Math.PI,0]};
    camera.inside=door;
    slide=prepared.slide;seats=prepared.seats;
    home([0,3.42,0,-.08]);
    company.enter(door.id);
    flash(door.name+' · 回到门边'+(touch?'点出门':'按 F 出门'));
  }

  const seatHint=$('#seatHint');
  let foot=1,lift=0,velocity=0,pace=0,seats=[],rest=null,vx=0,vz=0;
  function closestSeat(){
    if(lift||velocity||snow.scooping()||activities.active()||settings.isOpen())return;
    let best,score=Infinity;
    for(const seat of seats){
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
    const {x,z,yaw,pitch}=camera;
    const turn=Math.atan2(Math.sin(seat.yaw-yaw),Math.cos(seat.yaw-yaw));
    rest={seat,x,z,yaw,pitch,turn,progress:0,leaving:false};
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
    p.progress=Math.max(0,Math.min(1,p.progress+dt*(p.leaving?-3.4:1.85)));
    const t=p.progress*p.progress*(3-2*p.progress);
    camera.x=p.x+(p.seat.x-p.x)*t;
    camera.z=p.z+(p.seat.z-p.z)*t;
    camera.y=1.62-.29*t;
    if(!p.leaving&&p.turn!==null){
      camera.yaw=p.yaw+p.turn*t;
      camera.pitch=p.pitch+(-.11-p.pitch)*t;
      if(t===1)p.turn=null;
    }
    if(p.leaving&&t===0)rest=null;
  }
  function home(pose=scenes[index].start){
    releaseControls();
    snow.clear();activities.clear();
    rest=null;seatHint.hidden=true;
    delete camera.seat;
    delete camera.seatYaw;
    [camera.x,camera.z,camera.yaw,camera.pitch]=pose;
    camera.y=1.62;
    lift=velocity=0;
    foot=1;
    pace=camera.sway=camera.bob=0;
    still=breathTime=breathStrength=camera.breath=0;
    device.stamp(camera.x,camera.z,0,0);
  }
  function select(i,view){
    exitRoom(false);releaseRoom();
    const style=scenes[i];
    const town=makeTown(style);
    device.load(town,style,touch);
    slide=walkingSurface(style,town.obstacles);
    seats=town.seats;
    index=i;
    snow.reset(town);
    map.load(town);
    home(style.views && Object.hasOwn(style.views,view) ? style.views[view] : style.start);
    if(walking)company.enter(index);
    for(let j=0;j<cards.length;j++) cards[j].setAttribute('aria-pressed',String(i===j));
    $('#locationName').textContent=style.name;
    $('#counter').textContent='0'+(i+1)+' / 03';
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
    if(touch||!walking||settings.isOpen()||document.pointerLockElement===canvas)return;
    try{canvas.requestPointerLock?.()?.catch(()=>{});}catch{}
  }
  function enter(preview=false){
    if(walking)return;
    walking=true;
    company.enter(index);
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
    exitRoom(false);releaseRoom();
    walking=dragging=false;
    company.clear();
    if(document.pointerLockElement)document.exitPointerLock();
    app.classList.remove('walking');
    $('#intro').hidden=false;
    $('#toast').classList.remove('show');
    home();
  }
  // Footfalls follow actual distance, so bobbing never pulls the player
  // forward or brakes them mid-stride. Ease input changes independently.
  const slowWalk={speed:1.32,period:.56,sway:.024,rise:.025};
  const walk={speed:2.6,period:.417,sway:.015,rise:.019};
  const sprint={speed:6.7,period:.29,sway:.022,rise:.036};
  function settle(dt){
    pace=0;
    const decay=Math.exp(-dt*16);
    camera.bob*=decay;
    camera.sway*=decay;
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
    slide(camera,dx,dz);
    const moved=Math.hypot(camera.x-x,camera.z-z);
    if(lift||moved<.00001){settle(dt);return}
    const next=pace+Math.min(moved/speed,dt*1.1)/gait.period;
    const phase=next*Math.PI,blend=1-Math.exp(-dt*29);
    const weight=settings.motion()*Math.min(1,moved/(speed*dt));
    camera.sway+=(-foot*gait.sway*Math.sin(phase)*weight-camera.sway)*blend;
    const height=-gait.rise*Math.cos(2*phase);
    camera.bob+=(height*weight-camera.bob)*blend;
    pace=next%1;
    if(next>=1&&!camera.inside){
      device.stamp(camera.x,camera.z,Math.atan2(camera.x-x,z-camera.z),foot);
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
        const door=doorway();
        const action=rest||lift||velocity||snow.scooping()||activities.active()||settings.isOpen()?''
          :door?(camera.inside?'出门':'进入'+door.name):closestSeat()?'坐下':'';
        seatHint.hidden=!action;
        if(seatHint.dataset.action!==action){
          seatHint.dataset.action=action;
          seatHint.lastChild.textContent=' '+action;
        }
        if(index===1&&!camera.inside)activities.update(dt,actors);
        company.update(dt,actors);
        if(!camera.inside)snow.update(dt,actors);
        map.draw();
      }
      camera.quality=settings.quality();
      camera.visibility=settings.visibility();
      pad.update({walking,scene:camera.inside?.id??index,menu:settings.isOpen(),seated:!!rest&&!rest.leaving,game:activities.active()});
      studio.update(elapsed,settings.isOpen());
      device.render(camera,elapsed,actors);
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
    select(['0','1','2'].includes(params.get('scene'))?Number(params.get('scene')):1,params.get('view'));
    if(params.get('walk')==='1')enter(true);
    requestAnimationFrame(frame);
  }catch(e){console.error(e);error(e.message);return}
  $('#help').onclick=openSettings;
  cards.forEach((card,i)=>card.addEventListener('click',()=>{if(i!==index)select(i)}));
  $('#enterButton').onclick=()=>enter();
  function keyDown(e){
    if(settings.isOpen())return;
    if(e.code==='Escape'){e.preventDefault();if(!e.repeat)openSettings();return}
    if(music.key(e))return;
    if(!walking){
      if(e.repeat)return;
      if(e.code==='ArrowRight'||e.code==='ArrowLeft')select((index+(e.code==='ArrowRight'?1:2))%3);
      if(e.code==='Enter'&&document.activeElement.tagName!=='BUTTON')enter();
    }else{
      if(index===1&&!camera.inside&&e.code==='Tab'){e.preventDefault();map.show(true);return}
      if(['KeyW','KeyA','KeyS','KeyD','ControlLeft','ControlRight','Space','KeyE','KeyQ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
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
      if(index===1&&!camera.inside&&activities.key(e.code,true)){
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
      if(e.code==='KeyR'){if(camera.inside)exitRoom();else home()}
      keys.add(e.code);
    }
    if(!e.repeat&&/^Digit[123]$/.test(e.code)){
      select(+e.code.slice(-1)-1);
      if(walking)flash(scenes[index].name);
    }
  }
  function keyUp(e){
    keys.delete(e.code);
    if(!walking)return;
    if(e.code==='Tab')map.show(false);
    if(index===1&&activities.key(e.code,false))return;
    if(e.code==='KeyE'||e.code==='KeyQ')snow.input(e.code==='KeyE'?'gather':'throw',false);
  }
  window.addEventListener('keydown',keyDown);
  window.addEventListener('keyup',keyUp);
  window.addEventListener('blur',releaseControls);
  window.addEventListener('pagehide',()=>company.clear());
  window.addEventListener('pageshow',e=>{if(e.persisted&&walking)company.enter(camera.inside?.id??index)});
  document.addEventListener('pointerlockchange',()=>{
    if(!document.pointerLockElement&&walking&&!settings.isOpen())openSettings();
  });
  document.addEventListener('pointerlockerror',()=>{
    if(walking&&!settings.isOpen())flash('点击画面或按住鼠标拖动环视　 Esc 设置');
  });
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onmousedown=e=>{
    if(!walking||settings.isOpen())return;
    if(!camera.inside&&e.button===2&&!rest&&!lift&&!velocity)snow.input('gather',true);
    if(e.button===0){
      if(document.pointerLockElement===canvas){if(!camera.inside)snow.input('throw',true)}
      else dragging=true;
    }
  };
  window.onmouseup=e=>{
    if(walking&&e.button===2)snow.input('gather',false);
    if(walking&&e.button===0&&!dragging)snow.input('throw',false);
    dragging=false;
  };
  canvas.onclick=()=>{music.begin();lock()};
  function turn(dx,dy,rate){
    if(!walking||settings.isOpen()||(rest&&(rest.turn!==null||rest.leaving)))return;
    const gain=settings.sensitivity()*rate;
    // Limit the queued angle so a fast swipe cannot keep turning after release.
    pendingYaw=Math.max(-.39,Math.min(.39,pendingYaw+dx*gain));
    pendingPitch=Math.max(-.24,Math.min(.24,pendingPitch-dy*gain));
  }
  function updateLook(dt){
    if(!pendingYaw&&!pendingPitch)return;
    const blend=1-Math.exp(-dt*24);
    const scale=Math.min(blend,dt/Math.hypot(pendingYaw/3.65,pendingPitch/2.55));
    camera.yaw+=pendingYaw*scale;
    camera.pitch=Math.min(1.08,Math.max(-1.29,camera.pitch+pendingPitch*scale));
    if(rest){
      const diff=camera.yaw-rest.seat.yaw;
      camera.yaw=rest.seat.yaw+Math.max(-1.49,Math.min(1.49,Math.atan2(Math.sin(diff),Math.cos(diff))));
    }
    pendingYaw*=1-scale;
    pendingPitch*=1-scale;
    if(Math.abs(pendingYaw)+Math.abs(pendingPitch)<.00001)pendingYaw=pendingPitch=0;
  }
  document.addEventListener('mousemove',e=>{
    if(!dragging&&document.pointerLockElement!==canvas)return;
    turn(e.movementX,e.movementY,.0016);
  });
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();leave();error('图形设备连接中断，请刷新页面。')});
})();
