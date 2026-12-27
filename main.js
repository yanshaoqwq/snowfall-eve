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

// The network already supplies a world-space position and support height.
// A stair landing belongs to the nearest storey. Only a real resident
// warrants the detailed model at a distance. Empty windows still transmit.
function occupiedFloors(d,people,camera){
  if(!d)return 0;
  let mask=0;
  for(const p of people){
    if(!(p.base>2)||Math.hypot(p.x-camera.x,p.y-camera.y,p.z-camera.z)>=98)continue;
    const x=p.x-d.x,z=p.z-d.z,u=x*d.nz-z*d.nx,v=x*d.nx+z*d.nz;
    if(u<d.left||u>d.right||v> -d.recess||v< -d.back)continue;
    const floor=Math.round((p.base-d.levels[1])/3.12);
    if(floor>=0&&floor<d.levels.length-1)mask|=1<<floor;
  }
  return mask;
}

// Turn a row of side windows into the same local view as a street front.
// The cached plane is for sight lines only. It never gets a door or a handle.
const sideViews=new WeakMap();
function sideView(d){
  if(!d.sideWindows?.length&&!d.upperSide)return;
  if(sideViews.has(d))return sideViews.get(d);
  const u=d.upperSide?.[2]??d.sideWindows[0][4],s=Math.sign(u);
  const windows=d.upperSide?[[d.upperSide[0],d.upperSide[1],d.levels[1]+.59,d.levels.at(-1)+2.66,0]]:
    d.sideWindows.map(([a,b,lo,hi])=>s<0?[a,b,lo,hi,0]:[-b,-a,lo,hi,0]);
  const face={x:d.x+u*d.nz,z:d.z-u*d.nx,nx:s*d.nz,nz:-s*d.nx,
    left:Math.min(...windows.map(w=>w[0])),right:Math.max(...windows.map(w=>w[1])),windows};
  sideViews.set(d,face);
  return face;
}

// One entrance controls movement, while several shop windows can share the view.
function nearbyInteriors(entrances,camera,touch,request,limit){
  if(camera.inside){
    const current=camera.inside;
    return {door:null,detail:current,fronts:streetView(current,entrances,camera,limit)};
  }
  let door=null,distance=2.32,tower;
  const nearby=[],range=touch?32:42,fx=Math.sin(camera.yaw),fz=-Math.cos(camera.yaw);
  for(const d of entrances){
    const x=camera.x-d.x,z=camera.z-d.z;
    const v=d.nx*x+d.nz*z,u=d.nz*x-d.nx*z;
    if(v>=-.08){
      const r=Math.hypot(x,z);
      if(r<distance){door=d;distance=r}
    }
    const lateral=d.hall?u:Math.max(0,d.left-u,u-d.right);
    let gap=v>=-.08?Math.hypot(lateral,v):Infinity;
    const side=sideView(d);
    if(side){
      const a=camera.x-side.x,b=camera.z-side.z;
      const distance=a*side.nx+b*side.nz,along=a*side.nz-b*side.nx;
      if(distance>=-.08)gap=Math.min(gap,Math.hypot(distance,Math.max(0,side.left-along,along-side.right)));
    }
    const occupied=d.levels&&camera.occupiedFloors;
    const facing=-(x*fx+z*fz)/Math.max(.1,Math.hypot(x,z));
    // The roofline is visible from well beyond the shop preview radius.
    // Reserve a view, never the handle, when looking across the avenue.
    const skyline=d.levels&&facing>.28;
    if(gap>(occupied||skyline?98:range)+(camera.fronts?.includes(d)?4:0))continue;
    if(skyline)tower=d;
    const score=gap-(occupied&&facing>.1?86:0)+(1-facing)*9-(camera.fronts?.includes(d)?2:0)-(d===request?2:0);
    nearby.push({d,gap,score});
  }
  nearby.sort((a,b)=>a.score-b.score);
  const focus=door||nearby[0]?.d;
  const fronts=door&&!door.hall?streetView(door,entrances,camera,limit):focus?[focus]:[];
  for(const {d} of nearby){
    if(fronts.length===limit)break;
    if(!d.hall&&!fronts.includes(d))fronts.push(d);
  }
  // The street model includes the upper windows but owns no collision data.
  // Start preparing the stairs before the handle comes within reach.
  const detailRange=(focus?.levels?5:touch?12:17)+(focus===request?5:0);
  const needsDetail=focus&&(door||focus.hall||(focus.levels?
    camera.occupiedFloors||Math.hypot(camera.x-focus.x,camera.z-focus.z)<detailRange:
    nearby[0].gap<detailRange));
  if(tower&&limit>1&&!fronts.includes(tower))fronts[limit-1]=tower;
  return {fronts,door,detail:needsDetail?focus:null};
}

// Keep the same view across the street on both sides of the threshold.
// Compare the visible angle of each opposite window with the direction of
// the gaze. A wide shop's door can be well off screen while its windows fill it.
// Only request a preview, never transfer door control to the other shop.
function streetView(current,entrances,camera,limit){
  const fronts=[current];
  if(current.hall||!current.span||camera.level||camera.flight!=null||limit<=1)return fronts;
  const scores=new Map();
  const fx=Math.sin(camera.yaw),fz=-Math.cos(camera.yaw);
  function through(face){
    const {x,z,nx,nz}=face;
    const depth=(x-camera.x)*nx+(z-camera.z)*nz;
    const eye=(camera.x-x)*nz-(camera.z-z)*nx;
    const forward=fx*nx+fz*nz;
    if(face!==current&&(forward<=0||depth<=0))return;
    const aim=forward>0?Math.atan2(fx*nz-fz*nx,forward):0;
    const openings=[];
    function opening(l,r,v=0){
      const distance=depth+v;
      if(distance<=0)openings.push([-Infinity,Infinity]);
      else openings.push([(l-eye)/distance,(r-eye)/distance]);
    }
    if(face.span)opening(-face.span*.5,face.span*.5,-(face.recess||0));
    if(depth>0)for(const [lo,hi,,,v] of face.windows||[])opening(lo,hi,v);
    function opposite(d,f){
      if(!f||f.nx!==-nx||f.nz!==-nz)return;
      const across=(f.x-x)*nx+(f.z-z)*nz;
      if(across<1||across>62||across+depth<=0)return;
      const offset=(f.x-x)*nz-(f.z-z)*nx-eye;
      const gap=Math.max(offset-f.right,f.left-offset,0);
      if(Math.hypot(gap,across)>66)return;
      let miss=Infinity;
      function project(l,r,v=0){
        const distance=across+depth-v;
        const a=(offset-r)/distance,b=(offset-l)/distance;
        for(const [lo,hi] of openings){
          const start=Math.max(a,lo),end=Math.min(b,hi);
          if(start>=end)continue;
          miss=Math.min(miss,Math.max(0,Math.atan(start)-aim,aim-Math.atan(end)));
        }
      }
      if(f.span)project(-f.span*.5,f.span*.5,-(f.recess||0));
      if(f.levels)project(f.left,f.right,-.521);
      for(const [lo,hi,,,v] of f.windows||[])project(lo,hi,v);
      if(miss===Infinity)return;
      // Penalise a face behind the viewer, retaining it as a fallback while
      // turning around. A corner can see the same shop through both faces.
      const score=miss*100+across*.12+gap*.04-(camera.fronts?.includes(d)?1:0)+
        (1-Math.max(0,forward))*12;
      scores.set(d,Math.min(scores.get(d)??Infinity,score));
    }
    for(const d of entrances)if(d!==current&&!d.hall){
      opposite(d,d);
      opposite(d,sideView(d));
    }
  }
  through(current);
  const side=current.sideWindows?.length&&sideView(current);
  if(side)through(side);
  const options=Array.from(scores,([d,score])=>({d,score}));
  options.sort((a,b)=>a.score-b.score);
  for(const {d} of options)if(fronts.length<limit)fronts.push(d);
  return fronts;
}

// Interaction points already include the room's translation and floor height.
// Rotate the attachment around that point, finishing parallel to the aisle.
function drawOperatedProp(g,door,toy,dt,animate){
  // The room mesh is cached, so an inspected object is represented by a
  // small animated overlay. The player's first-person body receives the same
  // state through camera.propAction below.
  toy.time=(toy.time||0)+(animate?dt:0);
  if(!animate)toy.progress=1;
  if(animate&&toy.progress<1)toy.progress=Math.min(1,toy.progress+dt/.9);
  const ease=t=>t*t*(3-2*t);
  const t=ease(toy.progress||0),p=toy.prop,train=p.type==='train';
  if(toy.mesh&&['train','sail'].includes(p.type)&&toy.progress>=1){
    const start=g.data.reserve(toy.mesh.length);
    g.data.data.set(toy.mesh,start);
    return;
  }
  const start=g.data.n;
  const angle=(train?2:1)*Math.PI*(1-t);
  const u=Math.sin(angle)*door.width,v=Math.cos(angle)*door.length;
  const dx=door.nz*u+door.nx*v,dz=door.nz*v-door.nx*u;
  const at=(r,h)=>[p.x+r*dx,p.y+h,p.z+r*dz];
  const brass=0xffc468,edge=0xffdc94;
  if(train){
    // Two open bows around the spindle, clear of the cab and chimney.
    g.rod(at(0,-.004),at(0,.114),.015,brass,8);
    g.rod(at(0,.044),at(0,.064),.024,edge,8,.016);
    for(const side of [-1,1]){
      let last=at(0,.115);
      for(let i=1;i<=12;i++){
        const a=i*Math.PI/6;
        const next=at(side*.046*(1-Math.cos(a)),.115+.046*Math.sin(a));
        g.rod(last,next,.01,brass,6);
        last=next;
      }
    }
  }else if(p.type==='sail'){
    // The pointer and swallowtail pivot together above the mast socket.
    g.rod(at(0,-.006),at(0,.096),.013,brass,8);
    g.rod(at(0,.096),at(0,.13),.023,edge,8,0);
    g.rod(at(-.077,.071),at(.157,.071),.01,brass,8);
    g.rod(at(.144,.071),at(.23,.071),.042,edge,8,0);
    const notch=at(-.168,.071),red=0xf04b50;
    g.face(at(-.077,.071),at(-.077,.014),at(-.215,.014),notch,red);
    g.face(notch,at(-.215,.128),at(-.077,.128),at(-.077,.071),red);
    g.rod(at(-.077,.014),at(-.077,.128),.006,edge,6);
  }else if(p.type==='record'){
    // Keep the turntable visibly running after the initial inspection.
    const spin=(toy.time||0)*3.4;
    const c=[p.x,p.y+.004,p.z],r=.19;
    for(let i=0;i<18;i++){
      const a=i*Math.PI/9+spin,b=(i+1)*Math.PI/9+spin;
      g.face(c,[c[0]+Math.cos(a)*r,c[1],c[2]+Math.sin(a)*r],
        [c[0]+Math.cos(b)*r,c[1],c[2]+Math.sin(b)*r],null,0,[0,1,0]);
    }
    g.rod([p.x-.11,p.y+.085,p.z+.13],[p.x-.11+Math.cos(spin)*.11,p.y+.087,p.z+.13+Math.sin(spin)*.11],.008,0xffd77a,5);
  }else if(p.type==='candle'){
    const glow=.25+.55*t;
    g.point(p.x,p.y+.12,p.z,0xffb44f,-.35,glow);
    g.rod([p.x,p.y-.03,p.z],[p.x,p.y+.095,p.z],.018,0xffe7a7,8,.009);
    g.rod([p.x,p.y+.085,p.z],[p.x,p.y+.18+.018*Math.sin(toy.time*7),p.z],.026,0xffa43d,7,0);
  }else if(p.type==='book'){
    // A page edge lifts and settles, making the page turn legible from the
    // room even when the held copy is outside the camera's near plane.
    const fold=.5+.5*Math.sin((toy.time||0)*5.5)*Math.max(0,1-t);
    const y=p.y+.074,half=.19;
    const page=(side,amount)=>{
      const x0=p.x+side*.012,x1=p.x+side*(.012+half*amount);
      g.face([x0,y,p.z-.13],[x1,y+.025,p.z-.11],[x1,y+.025,p.z+.13],[x0,y,p.z+.13],0xfff0cf,5,[0,1,0]);
    };
    page(-1,fold);page(1,1-fold);
  }else if(p.type==='cake'){
    const bob=.006*Math.sin((toy.time||0)*4);
    g.box(p.x,p.y+.045+bob,p.z,.16,.09,.13,0xe8a85b);
    g.box(p.x,p.y+.094+bob,p.z,.145,.018,.12,0xffe2aa);
    g.point(p.x-.045,p.y+.112+bob,p.z+.02,0xe94b5e,.035,.4);
  }else if(p.type==='coffee'||p.type==='tea'||p.type==='pot'){
    const steam=p.type==='pot'?2:1;
    for(let i=0;i<steam;i++){
      const a=(toy.time||0)*1.7+i*2.1;
      g.rod([p.x-.025+i*.05,p.y+.08,p.z],[p.x-.025+i*.05+.018*Math.sin(a),p.y+.22,p.z+.018*Math.cos(a)],.004,0xffefc7,5,0);
    }
  }
  // Reuse only this visit's settled vertices, never the whole actor stream.
  if(toy.progress>=1&&['train','sail'].includes(p.type))toy.mesh=g.data.data.slice(start,g.data.n);
}

// Measure the line of sight to the nearest point along a mattress.
// The far end should work even when the pillow is outside the view.
function bedInReach(camera,room,occupied,requireView=true){
  if(!camera.inside||camera.flight!=null)return;
  let best,score=Infinity;
  for(const bed of room.beds){
    if((bed.level||0)!==(camera.level||0))continue;
    const s=Math.sin(bed.yaw),c=Math.cos(bed.yaw);
    const along=Math.max(0,Math.min(1.44,(camera.x-bed.x)*s-(camera.z-bed.z)*c));
    const dx=bed.x+along*s-camera.x,dz=bed.z-along*c-camera.z;
    const distance=Math.hypot(dx,dz);
    if(distance>=1.66)continue;
    const facing=(dx*Math.sin(camera.yaw)-dz*Math.cos(camera.yaw))/Math.max(.01,distance);
    if(requireView&&(facing<.22||camera.pitch>.65))continue;
    const cost=distance+.95*(1-facing);
    if(cost>=score||occupied(bed.id)||room.canReach&&!room.canReach(camera,bed))continue;
    best=bed;score=cost;
  }
  return best;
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
  const map=streetMap(camera,company,relay,mail,album);
  const snow=createSnowplay({
    camera,canvas,flash,onThrow:company.throwBall,
    targets:()=>[...relay.targets(),...activities.targets(),...company.targets()],
    onImpact(id,hit){
      if(id==='self'){frostOnLens();company.mark(hit);flash('啪，接到一个雪球')}
      else if(!relay.hit(id)&&!activities.hit(id))flash('雪球落在了朋友身上');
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
  let entrances=[],dials=[],chimneys=[],apartment,prepared,request,failedDoor,pendingEntry,loading;
  let opened=false,opening=0;
  // A first view through the glass must not queue behind a furniture download.
  const builders=[null,null];
  let job=0,previewJob,previewDoor,previewDetailed;
  const skippedPreviews=new Set();
  let background=typeof Worker==='function'&&typeof OffscreenCanvas==='function';
  function buildRoom(door,signal,preview=false,lane=preview?1:0){
    const fallback=async()=>{
      if(signal.aborted)return;
      const {loadDecor,furnishRoom}=await import('./interiors.js?v=1351771367e5');
      const assets=preview?null:await loadDecor(door.kind,signal);
      if(!signal.aborted)return furnishRoom(door.id,door.kind,assets,door,preview);
    };
    if(!background)return fallback();
    return new Promise((resolve,reject)=>{
      const builder=builders[lane]??=new Worker('./room-worker.js?v=5131ecdae2ab');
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
      builder.postMessage({job:id,door,preview,scripts,source:new URL('./interiors.js?v=1351771367e5',location.href).href});
    }).catch(error=>{
      if(signal.aborted)return;
      console.warn('Room worker unavailable',error);
      builders[lane]?.terminate();builders[lane]=null;background=false;
      return fallback();
    });
  }
  // Surface queries retain their input. Never give them the upload buffers.
  function roomCollisions(door,{obstacles,bounds,tower,roomDoors,seats,beds,props}){
    return roomSurface(door,{obstacles,bounds,tower,roomDoors,seats,beds,props});
  }
  function previewFronts(list){
    // Always secure the lightweight floors first. A separate request can
    // add detailed furniture for the residents while the lobby stays open.
    const upper=d=>!!(d.levels&&camera.occupiedFloors&&d!==request&&device.hasPreview(d));
    if(previewJob){
      if(list.includes(previewDoor)&&previewDetailed===upper(previewDoor)&&
          !device.hasPreview(previewDoor,previewDetailed))return;
      previewJob.abort();previewJob=null;
    }
    // Looking through another shop's glass may put an occupied apartment
    // in the secondary slot. Build it in the preview lane, leaving door
    // control and the active room's collision model alone.
    const d=list.find(d=>!d.hall&&!skippedPreviews.has(d)&&!device.hasPreview(d,upper(d)));
    if(!d)return;
    previewDoor=d;
    previewJob=new AbortController();
    const {signal}=previewJob;
    const detailed=previewDetailed=upper(d);
    buildRoom(d,signal,!detailed,1).then(async model=>{
      if(signal.aborted)return;
      await device.stageRoom(model,signal,d);
      if(signal.aborted)return;
      // A furnished tower seen across the street can be reused on approach.
      // Only preload() can make it the player's active collision surface.
      device.prepareRoom(model,d,detailed?roomCollisions(d,model):null);
    }).catch(error=>{
      if(!signal.aborted){skippedPreviews.add(d);console.warn('Window preview unavailable',error)}
    }).finally(()=>{if(!signal.aborted)previewJob=null});
  }
  function releaseRoom(){
    clearNotes();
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
      prepared=roomCollisions(door,model);
      device.prepareRoom(model,door,prepared);
      if(pendingEntry===door){
        pendingEntry=null;
        if(walking&&interaction(doorway())?.door===door)openDoor(door);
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
    camera.occupiedFloors=occupiedFloors(apartment,company.people(),camera);
    const {fronts,door,detail}=nearbyInteriors(entrances,camera,touch,request,device.frontLimit);
    camera.fronts=fronts;
    if(!camera.inside)preload(detail);
    previewFronts(fronts);
    if(camera.inside)return !camera.base&&Math.hypot(camera.x-camera.inside.x,camera.z-camera.inside.z)<2.25?camera.inside:null;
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
  // Local observations use the existing interaction key and toast. Keep
  // each page or tasting note for this visit only, even in a cached room.
  const notes={
    coffee:['喝一口','第一口是奶泡，杯沿还沾着一点可可粉。','捧一会儿杯子，指尖也暖起来了。'],
    tea:['品茶','茶汤有淡淡的烤米香。','又抿了一口，回味有点甜。'],
    pot:['续茶','斟了半杯热茶，壶盖轻轻碰了一下壶口。','杯子还满着，先让茶叶再泡一会儿。'],
    cake:['尝点心','奶油化开了，蛋糕里还藏着一点果香。','抹掉嘴角的一粒糖霜。'],
    book:['翻一页','「雪停时，码头上多了一串小脚印。」','「沿着脚印走，找到了守着船灯的猫。」'],
    candle:['看烛台','烛芯旁积了一小汪金色的蜡。','蜡泪凝在铜盘边，像一瓣花。'],
    record:['看唱片','唱片的红纸标上写着《初雪靠岸》。','纸套背面有一行手写字「留给下雪的夜晚」。'],
    train:['上发条','车顶的黄铜钥匙转了一圈，发条上紧了。','发条已经满了，小火车正等着出发。','看火车'],
    sail:['转风向标','风向标转了半圈，金色箭头朝向了店门。','箭尾的小红旗剪成了燕尾形。','看风向标']
  };
  const pages=new Map();
  let noteRoom,noteText,operatedToy;
  const actionProps=new Set(['coffee','tea','pot','cake','book','candle','record','train','sail']);
  function clearNotes(){
    if(noteText&&$('#toast').textContent===noteText)$('#toast').classList.remove('show');
    pages.clear();operatedToy=noteRoom=noteText=undefined;
    delete camera.propAction;
  }
  function inspectProp(p){
    const [,first,next,look]=notes[p.type];
    noteRoom=camera.inside;
    if(look){
      // Each toy shop has one working model. Never mark the cached prop.
      const used=operatedToy?.prop===p;
      if(!used)operatedToy={prop:p,progress:0};
      noteText=used?next:first;
    }else{
      const page=pages.get(p);
      noteText=page?next:first;
      pages.set(p,!page);
    }
    if(actionProps.has(p.type)){
      // A second inspection repeats the physical gesture. At the settled
      // state the object remains in the player's hand until leaving the room.
      const same=operatedToy?.prop===p;
      operatedToy=same?{...operatedToy,progress:0,mesh:undefined}: {
        prop:p,progress:0,time:0,mesh:undefined
      };
      camera.propAction=operatedToy;
    }
    flash(noteText);
  }
  // Resolve the hint and the action together, including the mobile F button.
  // Looking directly at a small item takes precedence over nearby furniture.
  function interaction(door){
    if(rest||lift||velocity||snow.scooping()||activities.active()||panelsOpen())return;
    const prop=focusedProp(camera,prepared);
    if(prop)return {label:notes[prop.type][operatedToy?.prop===prop?3:0],run:()=>inspectProp(prop)};
    const handle=door&&{door,label:(opened?'关门':'开门')+' · '+door.name,run:()=>openDoor(door)};
    if(door&&(door.x-camera.x)*Math.sin(camera.yaw)-(door.z-camera.z)*Math.cos(camera.yaw)>=0)return handle;
    if(mail.near())return {label:'邮局 · 写信或拾信',run:()=>mail.open()};
    const apple=apples.prompt();
    if(apple)return {label:apple,run:()=>apples.act()};
    const bed=bedInReach(camera,prepared,occupied);
    if(bed)return {label:'躺下',run:()=>lieDown(bed)};
    const seat=closestSeat();
    if(seat)return {label:touch?'坐下':'坐下 · Z 躺下',run:()=>sit(seat)};
    // Allow closing an open door behind us while walking away.
    if(opened)return handle;
  }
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
    const town=makeTown(avenueMap,device.indexed);
    entrances=town.entrances;dials=town.dials;chimneys=town.chimneys;
    apartment=entrances.find(d=>d.levels);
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
      const animate=motion()>0;
      actors.data.n=actors.lights.n=0;
      if(walking){
        const x=camera.x,z=camera.z;
        updateLook(dt);
        if(camera.inside)prepared?.doors?.update(dt,camera,company.people());
        if(rest)sitting(dt);
        else move(dt);
        breathe(dt,Math.hypot(camera.x-x,camera.z-z));
        ambient.update();
        if(noteRoom&&noteRoom!==camera.inside)clearNotes();
        const door=doorway();
        drawDoor(dt);
        const action=interaction(door)?.label||'';
        seatHint.hidden=!action;
        if(seatHint.dataset.action!==action){
          seatHint.dataset.action=action;
          seatHint.lastChild.textContent=' '+action;
        }
        if(!camera.inside)activities.update(dt,actors,!!action||!!rest);
        const guide=!camera.inside&&!panelsOpen()&&!activities.active()&&!rest;
        apples.update(dt,actors,guide);
        relay.update(actors,guide);
        company.update(dt,actors);
        app.classList.toggle('carrying',company.carrying());
        if(!camera.inside)snow.update(dt,actors);
        map.draw();
        if(operatedToy&&camera.inside===prepared?.door){
          drawOperatedProp(actors,camera.inside,operatedToy,dt,animate);
          camera.propAction=operatedToy;
        }else delete camera.propAction;
      }
      clockHands(actors,camera,dials);
      if(animate){
        cupSteam(actors,camera,elapsed);
        chimneySmoke(actors,camera,chimneys,elapsed);
      }
      app.classList.toggle('indoors',!!camera.inside);
      camera.roomMotion=animate&&!!camera.inside;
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
          const bed=bedInReach(camera,prepared,occupied,false),seat=!bed&&closestSeat();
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
        const action=interaction(doorway());
        if(action){action.run();return}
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
