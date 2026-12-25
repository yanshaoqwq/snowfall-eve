'use strict';

// Keep real mouse samples separate from the recenter deltas produced by
// some window managers. Never queue excess rotation across animation frames.
function mouseLook(turn){
  let acceptAt=0,last=-Infinity,previous=0,guardUntil=0;
  function reset(now){
    acceptAt=now+60;
    last=-Infinity;previous=guardUntil=0;
  }
  function move(event,now){
    const group=event.getCoalescedEvents?.();
    const samples=group?.length?group:[event];
    for(const e of samples){
      const {movementX:x,movementY:y,timeStamp:t}=e;
      if(!Number.isFinite(x+y+t)||t<acceptAt||t<last||now-t>105)continue;
      const size=Math.hypot(x,y);
      if(!size)continue;
      // Reject the entire discontinuity, including its smaller trailing
      // steps. A real flick has consecutive samples at the device poll rate.
      const moving=t-last<26;
      const limit=moving?Math.min(160,Math.max(56,previous*3.5)):48;
      if(size>limit){
        guardUntil=t+115;last=-Infinity;previous=0;
        continue;
      }
      if(t<guardUntil&&size>20)continue;
      last=t;previous=size;
      turn(x,y,.0016);
    }
  }
  return {move,reset};
}

// One entrance controls movement, while several shop windows can share the view.
function nearbyInteriors(entrances,camera,touch,request,limit){
  let door=null,distance=2.32;
  const nearby=[],range=touch?32:42,fx=Math.sin(camera.yaw),fz=-Math.cos(camera.yaw);
  for(const d of entrances){
    const x=camera.x-d.x,z=camera.z-d.z;
    const v=d.nx*x+d.nz*z,u=d.nz*x-d.nx*z;
    if(v>=-.08){
      const r=Math.hypot(x,z);
      if(r<distance){door=d;distance=r}
    }else if(d.hall||v> -d.back+.05)continue;
    // Use the closest point on the whole facade, including the back window.
    const lateral=d.hall?u:Math.max(0,d.left-u,u-d.right);
    const gap=Math.hypot(lateral,v<-.08?v+d.back:v);
    if(gap>range+(camera.fronts?.includes(d)?4:0))continue;
    const facing=-(x*fx+z*fz)/Math.max(.1,Math.hypot(x,z));
    const score=gap+(1-facing)*9-(camera.fronts?.includes(d)?2:0)-(d===request?2:0);
    nearby.push({d,gap,score});
  }
  nearby.sort((a,b)=>a.score-b.score);
  const focus=door||nearby[0]?.d;
  const fronts=focus?[focus]:[];
  for(const {d} of nearby){
    if(d!==focus&&!d.hall)fronts.push(d);
    if(fronts.length===limit)break;
  }
  const detailRange=(touch?12:17)+(focus===request?5:0);
  const needsDetail=focus&&(door||focus.hall||nearby[0].gap<detailRange);
  return {fronts,door,detail:needsDetail?focus:null};
}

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
  const mouse=mouseLook(turn);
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
  const relay=starWalk(camera,id=>company.relay(id),flash);
  const voice=nearbyVoice(camera,flash,'./voice-input.js?v=01086d4e90da');
  const company=visitors(camera,(shot,id)=>snow.receive(shot,id),activities.sync,seatTaken,flash,displayMessage,clearChat,relay.sync,voice,
    message=>apples.sync(message),message=>mail.sync(message));
  const panelsOpen=()=>settings.isOpen()||mail.isOpen()||album.isOpen()||!composer.hidden;
  function pauseForPanel(){
    if(!walking||panelsOpen())return false;
    if(activities.active()){flash('请先离开小游戏');return false}
    releaseControls();
    if(document.pointerLockElement)document.exitPointerLock();
    return true;
  }
  function returnToStreet(){canvas.focus();lock()}
  const mail=christmasPost(camera,company,pauseForPanel,returnToStreet,flash);
  const album=winterAlbum(camera,canvas,avenueMap.views,pauseForPanel,returnToStreet,flash);
  const apples=peaceApples(camera,company,flash);
  const festival=eveShow(camera,company,ambient,relay.now);
  actors.paintSelf=company.paintSelf;
  actors.carrying=company.carrying;
  const buddies=snowBuddies(camera,company,flash);
  const map=streetMap(camera,company,relay,buddies,mail,album);
  const snow=createSnowplay({
    camera,canvas,flash,onThrow:company.throwBall,
    targets:()=>[...relay.targets(),...buddies.targets(),...apples.targets(),...activities.targets(),...company.targets()],
    onImpact(id,hit){
      if(id==='self'){frostOnLens();company.mark(hit);flash('啪，接到一个雪球')}
      else if(id==='golden-hare')company.apple('hunt');
      else if(!buddies.hit(id)&&!relay.hit(id)&&!activities.hit(id))flash('雪球落在了朋友身上');
    }
  });
  const pad=mobileControls({canvas,settings:openSettings,zoomMap:map.zoom,
    look:(x,y)=>turn(x,y,.0038),press:code=>keyDown({code,preventDefault(){}}),release:code=>keyUp({code})});
  const touch=app.classList.contains('touch-layout');
  camera.touch=touch;
  if(touch){
    canvas.addEventListener('pointerdown',()=>music.begin());
    $('#touchPad').addEventListener('pointerdown',()=>music.begin());
  }
  let mouseButtons=0,leaveTimer;
  function releaseControls(){
    voice.stop();
    if(mouseButtons&2)finishRightDrag();
    mouseButtons=0;
    keys.clear();dragging=false;
    mouse.reset(performance.now());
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
  // A first view through the glass must not queue behind a furniture download.
  const builders=[null,null];
  let job=0,previewJob,previewDoor;
  const skippedPreviews=new Set();
  let background=typeof Worker==='function'&&typeof OffscreenCanvas==='function';
  function buildRoom(door,signal,preview=false){
    const lane=preview?1:0;
    const fallback=async()=>{
      if(signal.aborted)return;
      const {loadDecor,furnishRoom}=await import('./interiors.js?v=0245f86dbd25');
      const assets=preview?null:await loadDecor(door.kind,signal);
      if(!signal.aborted)return furnishRoom(door.id,door.kind,assets,door,preview);
    };
    if(!background)return fallback();
    return new Promise((resolve,reject)=>{
      const builder=builders[lane]??=new Worker('./room-worker.js?v=d817df6ab39e');
      const id=++job;
      builder.onerror=e=>reject(Error(e.message));
      builder.onmessage=({data})=>{
        if(data.job!==id||signal.aborted){
          data.model?.art.close();data.model?.decor?.close();return;
        }
        if(data.error)reject(Error(data.error));
        else resolve(data.model);
      };
      signal.addEventListener('abort',()=>{builder?.postMessage({});resolve()},{once:true});
      const scripts=Array.from(document.scripts,s=>s.src).filter(s=>/\/(renderer|geometry|town)\.js(\?|$)/.test(s));
      builder.postMessage({job:id,door,preview,scripts,source:new URL('./interiors.js?v=0245f86dbd25',location.href).href});
    }).catch(error=>{
      if(signal.aborted)return;
      console.warn('Room worker unavailable',error);
      builders[lane]?.terminate();builders[lane]=null;background=false;
      return fallback();
    });
  }
  function previewFronts(list){
    if(previewJob){
      if(list.includes(previewDoor))return;
      previewJob.abort();previewJob=null;
    }
    const d=list.find(d=>!d.hall&&!device.hasPreview(d)&&!skippedPreviews.has(d));
    if(!d)return;
    previewDoor=d;
    previewJob=new AbortController();
    const {signal}=previewJob;
    buildRoom(d,signal,true).then(async model=>{
      if(signal.aborted)return;
      await device.stageRoom(model,signal,d);
      if(!signal.aborted)device.prepareRoom(model,d,null);
    }).catch(error=>{
      if(!signal.aborted){skippedPreviews.add(d);console.warn('Window preview unavailable',error)}
    }).finally(()=>{if(!signal.aborted)previewJob=null});
  }
  function releaseRoom(){
    previewJob?.abort();previewJob=null;skippedPreviews.clear();
    camera.fronts=[];
    loading?.abort();
    request=null;failedDoor=null;pendingEntry=null;
    opened=false;opening=0;
    delete camera.building;
    device.prepareRoom(null);
    prepared=null;
  }
  function preload(door){
    if(door===request)return;
    loading?.abort();
    prepared=null;camera.building=null;camera.doorSlide=0;
    failedDoor=pendingEntry=null;
    opened=false;opening=0;
    request=door;
    if(!door)return;
    const ready=device.recallRoom(door);
    if(ready){prepared=ready;return}
    loading=new AbortController();
    const {signal}=loading;
    buildRoom(door,signal).then(async model=>{
      if(signal.aborted)return;
      await device.stageRoom(model,signal,door);
      if(signal.aborted)return;
      // Collision checks keep their input alive. Leave the large upload buffers out.
      const {obstacles,bounds,tower,seats,beds}=model;
      prepared=roomSurface(door,{obstacles,bounds,tower,seats,beds});
      device.prepareRoom(model,door,prepared);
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
    if(camera.inside)return !camera.base&&Math.hypot(camera.x-camera.inside.x,camera.z-camera.inside.z)<2.25?camera.inside:null;
    const {fronts,door,detail}=nearbyInteriors(entrances,camera,touch,request,device.frontLimit);
    camera.fronts=fronts;
    previewFronts(fronts);
    preload(detail);
    if(door)return door;
    pendingEntry=null;
    return null;
  }
  function openDoor(door){
    if(prepared?.door!==door){
      if(failedDoor===door){preload(null);preload(door)}
      pendingEntry=pendingEntry===door?null:door;
      flash(pendingEntry?'正在准备室内…':'已取消开门');
      return;
    }
    if(opened){
      const p=roomPoint(door,camera);
      if(p.z<6 && (6-p.z)*door.length<door.recess+.27+(door.hall?door.span*.5:0)){flash('往旁边退一步再关门');return}
    }
    opened=!opened;
  }
  function drawDoor(dt){
    if(!request)return;
    opening=Math.max(0,Math.min(1,opening+(opened?1:-1)*dt*(request.hall?1.3:2.4)));
    const d=request;
    const t=opening*opening*(3-2*opening);
    camera.building=prepared?.door||null;
    camera.doorSlide=t*(d.span*.5+.035);
  }

  const seatHint=$('#seatHint');
  let foot=1,lift=0,velocity=0,pace=0,seats=[],rest=null,vx=0,vz=0;
  function occupied(id){
    for(const p of company.people())if(p.seat===id||p.other===id)return true;
    return false;
  }
  function closestSeat(){
    if(camera.flight!=null||lift||velocity||snow.scooping()||activities.active()||settings.isOpen())return;
    let best,score=Infinity;
    for(const seat of camera.inside?prepared.seats:seats){
      if((seat.level||0)!==(camera.level||0))continue;
      const dx=seat.x-camera.x,dz=seat.z-camera.z;
      if(Math.abs(dx)>2.1||Math.abs(dz)>2.1)continue;
      const distance=Math.hypot(dx,dz);
      if(distance>2.1)continue;
      const facing=(dx*Math.sin(camera.yaw)-dz*Math.cos(camera.yaw))/distance;
      const cost=distance+.95*(1-facing);
      if(cost>=score||facing<.28||camera.pitch>.65)continue;
      if(camera.inside&&prepared.canReach&&!prepared.canReach(camera,seat))continue;
      if(!occupied(seat.id)){best=seat;score=cost}
    }
    return best;
  }
  function sit(seat){
    releaseControls();
    const {x,z,yaw}=camera;
    const turn=Math.atan2(Math.sin(seat.yaw-yaw),Math.cos(seat.yaw-yaw));
    // Side approaches to a dining seat otherwise leave the place setting
    // outside the view. Keep the player's framing if the table is in sight.
    const table=motion()>0&&['cafe','tea','bakery'].includes(camera.inside?.kind);
    const seaward=seat.seaward&&motion()>0;
    const correction=Math.sign(turn)*Math.max(0,Math.abs(turn)-(seaward?.12:table?.28:1.35));
    const pitch=camera.pitch;
    const tilt=table?Math.min(-.24,Math.max(-.64,pitch))-pitch:
      seaward?Math.min(.25,Math.max(.08,pitch))-pitch:0;
    rest={seat,x,z,yaw,pitch,tilt,turn:correction,progress:0,leaving:false,
      duration:Math.max(.64,Math.abs(correction)*.6,Math.hypot(seat.x-x,seat.z-z)*.43)};
    camera.seat=seat.id;
    camera.seatYaw=seat.yaw;
    seatHint.hidden=true;
    flash(touch?'点躺下休息，推摇杆起身':'Z 躺下 · F、空格或移动起身');
  }
  function nearbyBed(){
    if(!camera.inside||camera.flight!=null)return;
    const room=roomPoint(camera.inside,camera);
    for(const bed of prepared.beds){
      if((bed.level||0)!==(camera.level||0))continue;
      if(bed.roomSide&&(room.z> -1.16||room.z< -5.23||room.x*bed.roomSide<.88||Math.abs(room.x)>4.75))continue;
      const dx=camera.x-bed.x,dz=camera.z-bed.z;
      const along=dx*Math.sin(bed.yaw)-dz*Math.cos(bed.yaw);
      const across=dx*Math.cos(bed.yaw)+dz*Math.sin(bed.yaw);
      if(Math.hypot(across,along-Math.max(0,Math.min(1.44,along)))<1.66&&
        (!prepared.canReach||prepared.canReach(camera,bed)))return bed;
    }
  }
  function recline(seat){
    if(!rest)sit(seat);
    if(rest.progress<1){rest.requestLie=true;return}
    if(seat.bed&&!occupied(seat.bed.other)){
      lieDown({...seat.bed,id:seat.id});
      return;
    }
    const s=Math.sin(seat.yaw),c=Math.cos(seat.yaw);
    lieDown({...seat,x:seat.x-.22*s,z:seat.z+.22*c},true);
    if(seat.bed)flash('旁边有人，先靠着休息');
  }
  function lieDown(bed,lean=false){
    if(lift||velocity||snow.scooping()||activities.active())return;
    if(!bed&&!canRecline(camera,slide,prepared)){
      flash('这里伸不开腿，换个方向或去空地试试');return;
    }
    if(bed&&occupied(bed.id)){
      flash('这个位置有人了');return;
    }
    releaseControls();
    const {x,y,z,yaw,pitch}=camera;
    const sky=motion()>0?(lean?.36:1.32):pitch;
    const turn=bed?Math.atan2(Math.sin(bed.yaw-yaw),Math.cos(bed.yaw-yaw)):0;
    const correction=Math.sign(turn)*Math.max(0,Math.abs(turn)-.85);
    rest={lying:true,lean,returnTo:rest,seat:bed||{x,z,yaw},x,y,z,yaw,pitch,sky,turn:correction,progress:0,leaving:false,
      duration:Math.max(1.12,Math.abs(sky-pitch)*.83,Math.abs(correction)*.65)};
    if(!lean)camera.lieYaw=rest.seat.yaw;
    if(bed?.other!==undefined){camera.other=bed.other;camera.support=bed.support}
    if(bed){camera.seat=bed.id;camera.seatYaw=bed.yaw}
    seatHint.hidden=true;
    flash(touch?'点起身或推动摇杆':'Z、F、空格或移动起身');
  }
  function clearSeat(){
    for(const key of ['seat','seatYaw','lieYaw','other','support','lean'])delete camera[key];
  }
  function rise(){
    rest.leaving=true;
    pendingYaw=pendingPitch=0;
    if(rest.lying){
      rest.exitPitch=camera.pitch;
      rest.exitProgress=rest.progress;
    }else rest.requestLie=false;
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
    const speed=p.leaving?(p.lying?-1/p.duration:-1.7):1/p.duration;
    p.progress=Math.max(0,Math.min(1,p.progress+dt*speed));
    const t=p.progress*p.progress*(3-2*p.progress);
    camera.x=p.x+(p.seat.x-p.x)*t;
    camera.z=p.z+(p.seat.z-p.z)*t;
    if(p.lying){
      const height=(camera.base||0)+(p.lean?1.247:.24+(p.seat.support??(Number.isInteger(p.seat.id)?.735:0)));
      camera.y=p.y+(height-p.y)*t;
      if(p.lean)camera.lean=t;
      if(p.leaving){
        const f=p.progress/(p.exitProgress||1);
        camera.pitch=p.pitch+(p.exitPitch-p.pitch)*f*f*(3-2*f);
        if(!t){
          clearSeat();
          rest=p.returnTo;
          if(rest){
            camera.seat=rest.seat.id;camera.seatYaw=rest.seat.yaw;
            rise();
          }
        }
      }else if(p.turn!==null){
        camera.pitch=p.pitch+(p.sky-p.pitch)*t;
        camera.yaw=p.yaw+p.turn*t;
        if(t===1)p.turn=null;
      }
      return;
    }
    camera.y=(camera.base||0)+1.62-.29*t;
    if(!p.leaving&&p.turn!==null){
      camera.yaw=p.yaw+p.turn*t;
      if(p.tilt)camera.pitch=p.pitch+p.tilt*t;
      if(t===1)p.turn=null;
    }
    if(p.leaving&&t===0){clearSeat();rest=null}
    else if(t===1&&p.requestLie){p.requestLie=false;recline(p.seat)}
  }
  function home(pose=avenueMap.start){
    album.breakPath();
    releaseControls();
    snow.clear();activities.clear();
    rest=null;seatHint.hidden=true;
    clearSeat();
    [camera.x,camera.z,camera.yaw,camera.pitch]=pose;
    camera.level=camera.base=0;delete camera.flight;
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
    // Old bookmarks now lead to landmarks on the same street network.
    const view=params.get('view')||({'0':'clock','2':'crossing'})[params.get('scene')];
    home(Object.hasOwn(avenueMap.views,view)?avenueMap.views[view]:avenueMap.start);
    doorway();
    device.load(town,avenueMap,touch);
    slide=walkingSurface(avenueMap,town.obstacles);
    album.load(avenueMap,town.obstacles,slide);
    seats=town.seats;
    festival.load(town.lamps);
    snow.reset(town);
    map.load(town);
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
    if(touch||!walking||panelsOpen()||document.pointerLockElement===canvas)return;
    try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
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
    relay.clear();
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
    const before=camera.inside,level=camera.level;
    walkThrough(camera,dx,dz,slide,prepared,opened&&opening>.84&&!lift&&!velocity&&!snow.scooping()&&!activities.active());
    if(camera.inside?.levels){
      camera.y=camera.base+1.62;
      if(!before)flash('高层公寓 · 进门右转，沿楼梯可到 10 楼');
      else if(level!==camera.level)flash('高层公寓 · '+(camera.level+1)+' 楼'+(camera.level===9?' · 顶层':''));
    }
    const moved=Math.hypot(camera.x-x,camera.z-z);
    if(moved>.00001)album.step(camera.x,camera.z,moved);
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
        if(camera.inside&&prepared?.tower)prepared.tower.doors.update(dt,camera,company.people());
        if(rest)sitting(dt);
        else move(dt);
        breathe(dt,Math.hypot(camera.x-x,camera.z-z));
        ambient.update();
        const door=doorway();
        drawDoor(dt);
        const action=rest||lift||velocity||snow.scooping()||activities.active()||panelsOpen()?''
          :door?((opened?'关门':'开门')+' · '+door.name):mail.near()?'邮局 · 写信或拾信':apples.prompt()||
            (nearbyBed()?'躺下':closestSeat()?(touch?'坐下':'坐下 · Z 躺下'):'');
        seatHint.hidden=!action;
        if(seatHint.dataset.action!==action){
          seatHint.dataset.action=action;
          seatHint.lastChild.textContent=' '+action;
        }
        if(!camera.inside)activities.update(dt,actors,!!action||!!rest);
        const guide=!camera.inside&&!panelsOpen()&&!activities.active()&&!rest;
        const chase=apples.update(dt,actors,guide,buddies.animal);
        const task=buddies.update(dt,actors,slide,guide,snow.ready());
        relay.update(actors,guide,chase||task);
        company.update(dt,actors);
        app.classList.toggle('carrying',company.carrying());
        if(!camera.inside)snow.update(dt,actors);
        map.draw();
      }
      marketHands(actors,camera);
      if(motion()>0)cupSteam(actors,camera,elapsed);
      festival.update(actors,walking,!panelsOpen()&&!activities.active());
      camera.quality=settings.quality();
      camera.visibility=settings.visibility();
      pad.update({walking,scene:avenueMap.id,indoors:!!camera.inside,menu:panelsOpen(),seated:!!rest&&!rest.leaving,lying:!!rest?.lying,game:activities.active()});
      studio.update(elapsed,settings.isOpen());
      // Keep the full crouching pose for other players and the reflection.
      // Most of the gathering motion comes from the hands in first person.
      const eye=snow.scooping()?{...camera,y:1.62+(camera.y-1.62)*motion()*.35}:camera;
      device.render(eye,elapsed,actors);
      album.frame(dt,walking&&!panelsOpen()&&!activities.active()&&!camera.inside);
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
      if(e.repeat)return;
      if(e.code==='Tab'){map.show(true);return}
      if(e.code==='KeyB'){mail.open();return}
      if(e.code==='KeyJ'){album.open();return}
      if(e.code==='KeyV'){voice.press();return}
      if(e.code==='KeyZ'){
        if(rest?.leaving)return;
        if(rest?.lying)rise();
        else if(rest)recline(rest.seat);
        else{
          const bed=nearbyBed(),seat=!bed&&closestSeat();
          if(seat)recline(seat);else lieDown(bed);
        }
        return;
      }
      if(rest&&['KeyF','Space','KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
        if(!rest.leaving)rise();
        if(e.code.startsWith('Key')&&e.code!=='KeyF')keys.add(e.code);
        return;
      }
      if(!rest&&e.code==='KeyF'){
        const door=doorway();
        if(door&&!activities.active()&&!lift&&!velocity&&!snow.scooping()){openDoor(door);return}
        if(!activities.active()&&!lift&&!velocity&&!snow.scooping()){
          if(mail.near()){mail.open();return}
          if(apples.act())return;
        }
        const bed=nearbyBed();
        if(bed){lieDown(bed);return}
        const seat=closestSeat();
        if(seat){sit(seat);return}
      }
      if(rest?.lying&&!['KeyH','KeyR'].includes(e.code))return;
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
    if(e.code==='KeyV')voice.release();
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
    const inGame=walking&&!panelsOpen();
    const shortcut=e.altKey||e.ctrlKey||e.metaKey;
    // Keep normal text editing and menu focus traversal. Block navigation
    // shortcuts even when the game has released its pointer for chat.
    if(!inGame){
      if(walking&&(e.code==='F5'||e.code.startsWith('Browser')||
        (shortcut&&['KeyW','KeyR','KeyT','KeyN','KeyL','F4'].includes(e.code))||
        (e.altKey&&['ArrowLeft','ArrowRight'].includes(e.code)))){
        consume(e);return;
      }
      if(settings.isOpen()||mail.isOpen()||album.isOpen())return;
    }else{
      consume(e);
      // Ctrl is also slow walk. Never turn Ctrl+R into a respawn.
      if(down&&(e.altKey||e.metaKey||(e.ctrlKey&&!['ControlLeft','ControlRight','KeyW','KeyA','KeyS','KeyD','Space','KeyE','KeyQ','KeyF','ShiftLeft','ShiftRight','Escape'].includes(e.code))))return;
    }
    if(down)keyDown(e);else keyUp(e);
  }
  window.addEventListener('keydown',keyboard,true);
  window.addEventListener('keyup',keyboard,true);
  let focused=true;
  function resetLook(){
    mouse.reset(performance.now());
    pendingYaw=pendingPitch=0;
  }
  window.addEventListener('blur',()=>{focused=false;releaseControls()});
  window.addEventListener('focus',()=>{focused=true;resetLook()});
  window.addEventListener('resize',resetLook);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)releaseControls();
    else resetLook();
  });
  window.addEventListener('pagehide',()=>{ambient.stop();company.clear()});
  window.addEventListener('pageshow',e=>{if(e.persisted&&walking)company.enter(avenueMap.id)});
  let dragX=0,dragY=0;
  document.addEventListener('pointerlockchange',()=>{
    resetLook();
    dragging=false;
    if(!document.pointerLockElement&&walking&&!panelsOpen())openSettings();
  });
  document.addEventListener('pointerlockerror',()=>{
    if(walking&&!settings.isOpen())flash('点击画面或按住鼠标拖动环视　 Esc 设置');
  });
  // Own the stroke at window capture, before document-level gesture handlers.
  const playing=()=>walking&&!panelsOpen();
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
        if(document.pointerLockElement===canvas){if(!camera.inside&&!rest?.lying)snow.input('throw',true)}
        else dragging=true;
      }else{
        if(!dragging)snow.input('throw',false);
        dragging=false;
      }
    }
  }
  function playPointer(e){
    if(e.pointerType!=='mouse'||!focused||document.hidden||!playing()||(e.target!==canvas&&!mouseButtons))return;
    if(e.type==='pointercancel'){releaseControls();return}
    if(e.type==='pointerdown'&&!document.pointerLockElement&&canvas.hasPointerCapture(e.pointerId)===false){
      if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
    }
    // Additional mouse buttons transition via pointermove while one is held.
    // Canceling pointerdown suppresses the corresponding legacy mouse events.
    const held=mouseButtons;
    if(e.type==='pointerdown'){dragX=e.clientX;dragY=e.clientY}
    if(e.type!=='pointermove'||held||e.button!==-1)updateButtons(e.buttons&3);
    if(e.type==='pointermove'){
      if(e.button===-1){
        if(document.pointerLockElement===canvas)mouse.move(e,performance.now());
        else if(dragging)turn(e.clientX-dragX,e.clientY-dragY,.0016);
      }
      dragX=e.clientX;dragY=e.clientY;
      if(!held&&!mouseButtons)return;
    }
    consume(e);
  }
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])
    window.addEventListener(type,playPointer,capture);
  for(const type of ['mousedown','mouseup','mousemove','contextmenu','auxclick','dragstart','wheel']){
    window.addEventListener(type,e=>{
      if(type==='wheel'&&!e.ctrlKey&&e.deltaY)map.zoom(e.deltaY<0);
      if(playing()&&(e.target===canvas||mouseButtons)&&(type!=='mousemove'||mouseButtons||e.buttons))consume(e);
    },capture);
  }
  canvas.onclick=()=>{if(!composer.hidden)toggleChat(false);else{music.begin();lock()}};
  function turn(dx,dy,rate){
    if(!Number.isFinite(dx+dy)||!walking||settings.isOpen()||!composer.hidden||(rest&&(rest.turn!==null||rest.leaving)))return;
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
    camera.pitch=Math.min(rest?.lying?1.54:1.08,Math.max(rest?.lying&&!rest.lean?Math.min(-.2,rest.pitch):-1.51,camera.pitch+pendingPitch*scale));
    if(rest){
      const base=rest.seat.yaw;
      const diff=camera.yaw-base;
      camera.yaw=base+Math.max(-1.49,Math.min(1.49,Math.atan2(Math.sin(diff),Math.cos(diff))));
    }
    pendingYaw=pendingPitch=0;
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();leave();error('图形设备连接中断，请刷新页面。')});
})();
