'use strict';

// The camera anchors are also valid street links in town.js.
function winterJournal(views,storage){
  const places=[
    ['clock','钟塔灯街','沿着琥珀色的树灯，望向西街尽头。'],
    ['glass','玻璃街区','蓝白树灯亮起，暖窗里有另一个街角。'],
    ['park','雪灯之路','走过烛火之间，鞋底沾了一层细雪。'],
    ['harbour','南岸港湾','海面上多了一棵摇晃的圣诞树。'],
    ['chapel','雪中教堂','抬头看，铜绿圆顶上还压着一圈雪。'],
    ['stalls','圣诞市集','在檐下停一停，看看木架上的小礼物。',5],
    ['north','星桥广场','两盏星灯之间，远处的树顶还亮着一颗星。',6],
    ['arcade','星光廊','一架架蓝色的拱门，把雪夜折进长廊。',5],
    ['cottages','木屋街','沿着木屋亮着灯的窗子，一路走向海边。',7]
  ].map(([id,name,line,radius=11],i)=>{
    const [x,z,yaw,pitch]=views[id];
    return {id,name,line,x,z,yaw,pitch,letter:String.fromCharCode(65+i),radius};
  });
  let meters=0,path=[],dirty=false,available=!!storage;
  const save=(name,value)=>{
    try{storage.setItem('eve.walk.'+name,JSON.stringify(value));return true}
    catch{return false}
  };
  function load(name){
    try{return JSON.parse(storage.getItem('eve.walk.'+name))}catch{return null}
  }
  const progress=load('route');
  if(Number.isFinite(progress?.meters)&&progress.meters>0)meters=progress.meters;
  if(Array.isArray(progress?.path))path=progress.path.slice(-600).filter(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite));
  for(const p of places){
    const photo=load(p.id);
    if(Number.isFinite(photo?.time)&&typeof photo.src==='string'&&photo.src.startsWith('data:image/jpeg;base64,'))p.photo=photo;
  }
  let last;
  function step(x,z,distance){
    if(!Number.isFinite(distance)||distance<=0||distance>1.25){last=null;return}
    meters+=distance;dirty=true;
    if(last&&Math.hypot(last[0]-x,last[1]-z)<1.7)return;
    const point=[Math.round(x*10)/10,Math.round(z*10)/10,last&&Math.hypot(last[0]-x,last[1]-z)<4?1:0];
    path.push(point);last=point;
    if(path.length>600)path.shift();
  }
  function flush(){
    if(dirty){available=save('route',{meters,path});dirty=false}
  }
  function nearest(cam){
    if(cam.inside||cam.base)return;
    return places.find(p=>Math.hypot(cam.x-p.x,cam.z-p.z)<p.radius);
  }
  function facing(cam,p){
    const a=cam.yaw-p.yaw;
    return Math.cos(a)>.87&&Math.abs(cam.pitch-p.pitch)<.38;
  }
  // Measure drift from the start of the exposure, not just the last frame.
  // Walking slowly at a high refresh rate should still reset the timer.
  let anchor,steady=0;
  function ready(cam,p,dt){
    if(!p||p.photo||!facing(cam,p)){anchor=null;steady=0;return false}
    if(anchor?.p!==p||Math.hypot(cam.x-anchor.x,cam.z-anchor.z,(cam.y||0)-anchor.y)>.045||
      Math.cos(cam.yaw-anchor.yaw)<.9998||Math.abs(cam.pitch-anchor.pitch)>.02){
      anchor={p,x:cam.x,y:cam.y||0,z:cam.z,yaw:cam.yaw,pitch:cam.pitch};
      steady=0;
      return false;
    }
    steady+=dt;
    return steady>=.55;
  }
  const temporary=new Set();
  function collect(p,src){
    const photo={time:Date.now(),src};
    const saved=save(p.id,photo);
    p.photo=photo;
    if(saved)temporary.delete(p);else temporary.add(p);
    return saved;
  }
  return {places,step,flush,collect,nearest,facing,ready,breakPath(){last=null;anchor=null},get path(){return path},
    get meters(){return Math.floor(meters)},get available(){return available&&!temporary.size},get total(){return places.filter(p=>p.photo).length}};
}
// A short route uses the same camera anchors as the street bookmarks. The
// tree anchor is on the customer side of the fruit basket. The two shop
// anchors are outside their doors, so the route never asks a visitor to walk
// through a wall before a stop is counted.
function winterRoute(views){
  const anchor=(id,name,line,kind,landing,radius)=>{
    const [x,z,yaw=0,pitch=0]=views[id]||[0,0,0,0];
    return {id,name,line,kind,landing,x,z,yaw,pitch,radius};
  };
  return [
    anchor('tree','平安树','在树下捡起一颗平安果。','pickup','customer',7.65),
    anchor('bakery','面包摊小铺','看一眼檐下刚出炉的面包。','shop','door',2.8),
    anchor('lounge','4号街角咖啡馆','在门外闻到咖啡和烘焙的香气。','shop','door',2.8),
    anchor('glass','玻璃街 B 机位','回到玻璃街，找一扇亮着暖光的窗。','photo','view',9.5),
  ];
}

// Copy the WebGL canvas before the browser presents the frame. Keeping this
// operation separate lets the caller surface a useful retry when readback is
// blocked or the temporary 2D canvas is unavailable.
function captureCanvas(canvas,doc=globalThis.document){
  const copy=doc.createElement('canvas');
  const scale=Math.min(1,900/Math.max(canvas.width,canvas.height));
  copy.width=Math.round(canvas.width*scale);copy.height=Math.round(canvas.height*scale);
  const pen=copy.getContext('2d');
  if(!pen)throw Error('2d canvas unavailable');
  pen.drawImage(canvas,0,0,copy.width,copy.height);
  return copy.toDataURL('image/jpeg',.86);
}
if(typeof module!=='undefined'){
  module.exports=winterJournal;
  module.exports.captureCanvas=captureCanvas;
  module.exports.winterRoute=winterRoute;
  module.exports.photoDirections=photoDirections;
}

// Build a reverse walking field only when a destination is chosen. The
// street bounds already include the width of a pedestrian. Leave half
// a grid square extra so a shortcut cannot clip a corner or a thin post.
function photoDirections({maxX,far,front},obstacles,walk){
  const width=maxX*2+3,height=front-far+3,size=width*height;
  let next,queue;
  const index=(x,z)=>Math.round(x)+maxX+1+(Math.round(z)-far+1)*width;
  const point=i=>({x:i%width-maxX-1,z:Math.floor(i/width)+far-1});
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  function clear(a,b){
    const p={x:a.x,z:a.z};
    walk(p,b.x-a.x,b.z-a.z);
    return gap(p,b)<.001;
  }
  function nearby(p,connected){
    let best=0,limit=3.5;
    for(let z=-3;z<=3;z++)for(let x=-3;x<=3;x++){
      const i=index(p.x+x,p.z+z);
      if(connected?!(next[i]>0):next[i]!==0)continue;
      const q=point(i),d=gap(p,q);
      if(d<limit&&clear(p,q)){limit=d;best=i}
    }
    return best;
  }
  // Traverse every cell crossed by a sightline. This avoids simulating
  // hundreds of metres of movement for every shortcut while walking.
  function visible(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,sx=Math.sign(dx),sz=Math.sign(dz);
    let x=Math.round(a.x),z=Math.round(a.z);
    if(next[index(x,z)]<=0)return false;
    const endX=Math.round(b.x),endZ=Math.round(b.z);
    while(x!==endX||z!==endZ){
      if(z===endZ||x!==endX&&Math.abs((x+sx*.5-a.x)*dz)<Math.abs((z+sz*.5-a.z)*dx))x+=sx;
      else z+=sz;
      if(next[index(x,z)]<=0)return false;
    }
    return true;
  }
  let destination;
  function build(goal){
    destination=goal;
    next??=new Int32Array(size);
    queue??=new Int32Array(size);
    next.fill(0);
    next.fill(-1,0,width);next.fill(-1,size-width);
    for(let i=0;i<size;i+=width)next[i]=next[i+width-1]=-1;
    for(const [l,k,r,f] of obstacles){
      const a=Math.max(-maxX,Math.ceil(l-.5)),b=Math.min(maxX,Math.floor(r+.5));
      if(a>b)continue;
      for(let z=Math.max(far,Math.ceil(k-.5));z<=Math.min(front,f+.5);z++)
        next.fill(-1,index(a,z),index(b,z)+1);
    }
    const end=nearby(goal,false);
    if(!end)return;
    next[end]=end;queue[0]=end;
    let tail=1;
    const offsets=[1,-1,width,-width];
    for(let head=0;head<tail;head++){
      const i=queue[head];
      for(const step of offsets){
        const j=i+step;
        if(!next[j]){next[j]=i;queue[tail++]=j}
      }
    }
  }
  return (camera,goal)=>{
    if(destination!==goal)build(goal);
    let i=nearby(camera,true);
    if(!i)return [];
    const path=[];
    for(;i!==next[i];i=next[i])path.push(point(i));
    path.push(point(i),goal);
    // The first and last steps can be inside the extra padding. Use
    // the walking solver there, and the conservative grid in between.
    const route=[];
    let from=camera;
    for(let j=0;j<path.length;){
      let k=j,limit=path.length;
      while(limit-k>1){
        const mid=(limit+k)>>1;
        if(visible(from,path[mid]))k=mid;else limit=mid;
      }
      from=path[k];j=k+1;
      route.push(from);
    }
    if(route.length>1&&gap(route[0],camera)<1.25&&clear(camera,route[1]))route.shift();
    return route;
  };
}

function winterAlbum(camera,canvas,views,pause,resume,flash){
  const el=id=>document.getElementById(id),dialog=el('album'),button=el('albumButton');
  const grid=el('albumPages'),hint=el('albumHint'),status=el('albumStatus'),guide=el('albumGuide');
  const shoot=el('albumShoot'),download=el('albumSave');
  const routeButton=el('albumRouteStart'),routeStatus=el('albumRouteStatus');
  let storage;
  try{storage=localStorage}catch{}
  const book=winterJournal(views,storage),spots=book.places;
  const stops=winterRoute(views);
  let selected,target,delay=0,retry=0,manual=false,lastFailure;
  let routeIndex=-1,routeStarted=false,routeComplete=false;
  let navigate,origin,route=[];
  const activeStop=()=>routeStarted&&routeIndex<stops.length?stops[routeIndex]:null;
  const activeTarget=()=>activeStop()||target;
  function directions(){
    const destination=activeTarget();
    if(!navigate||!destination||camera.inside)return [];
    if(!origin||origin.target!==destination||distance(origin)>.75||
        (route.length>1&&distance(route[0])<.45&&distance(origin)>.1)){
      route=navigate(camera,destination);
      origin={x:camera.x,z:camera.z,target:destination};
    }
    return route;
  }
  const distance=p=>Math.hypot(p.x-camera.x,p.z-camera.z);
  const compass=document.createElement('span'),direction=document.createElement('span');
  compass.textContent='↑';
  hint.replaceChildren(compass,direction);
  const date=time=>new Date(time).toLocaleDateString('zh-CN',{month:'long',day:'numeric'});
  const count=()=>book.total+' / '+spots.length;
  function caption(){button.firstChild.textContent='纪念册 '+book.total+'/'+spots.length+' '}
  caption();
  function drawMap(pen,local=false){
    pen.save();pen.lineCap='round';pen.strokeStyle='#ffe7b6';pen.lineWidth=1.8;pen.setLineDash([.8,3]);
    pen.beginPath();
    for(const [x,z,line] of book.path)line?pen.lineTo(x,z):pen.moveTo(x,z);
    pen.stroke();pen.setLineDash([]);
    if(routeIndex>=0){
      pen.save();pen.setLineDash([2.2,2.2]);pen.lineWidth=2.1;pen.strokeStyle='#83d5d0';
      pen.beginPath();pen.moveTo(stops[0].x,stops[0].z);
      for(const stop of stops.slice(1))pen.lineTo(stop.x,stop.z);
      pen.stroke();pen.setLineDash([]);
      pen.font='bold 9px Georgia';
      for(const [i,stop] of stops.entries()){
        pen.beginPath();pen.arc(stop.x,stop.z,5.8,0,Math.PI*2);
        pen.fillStyle=i<routeIndex?'#267568':i===routeIndex&&routeStarted?'#d27d3f':'#31536a';
        pen.fill();pen.lineWidth=i===routeIndex&&routeStarted?2.3:1;pen.strokeStyle='#fff5d6';pen.stroke();
        pen.fillStyle='#fff';pen.fillText(String(i+1),stop.x,stop.z+3.2);
      }
      pen.restore();
    }
    const path=directions();
    if(path.length){
      pen.beginPath();pen.moveTo(camera.x,camera.z);
      for(const p of path)pen.lineTo(p.x,p.z);
      pen.lineJoin='round';pen.strokeStyle='#153648';pen.lineWidth=5;pen.stroke();
      pen.strokeStyle='#ffcb64';pen.lineWidth=2.6;pen.stroke();
    }
    pen.textAlign='center';pen.font='bold 10px Georgia';
    for(const p of spots){
      pen.save();pen.translate(p.x,p.z);
      if(local)pen.scale(.69,.69);
      pen.beginPath();pen.arc(0,0,6.8,0,Math.PI*2);
      pen.fillStyle=p.photo?'#267568':'#273c62';pen.fill();
      pen.lineWidth=p===target?2.3:1;pen.strokeStyle=p===target?'#ffc968':'#fff';pen.stroke();
      pen.fillStyle='#fff';pen.fillText(p.letter,0,3.5);
      pen.restore();
    }
    pen.restore();
  }
  function render(){
    el('albumTotal').textContent=count()+'　·　已走 '+book.meters+' 米';
    routeStatus.textContent=routeStarted
      ?'短线 '+(routeIndex+1)+' / '+stops.length+'　·　下一站 '+stops[routeIndex].name
      :routeComplete?'短线已完成　·　四处都到过了':'平安树 · 面包摊小铺 · 4号街角咖啡馆 · 玻璃街 B 机位';
    routeButton.textContent=routeStarted?'结束短线':'开始四站短线';
    grid.replaceChildren();
    for(const p of spots){
      const tile=document.createElement('button'),label=document.createElement('span');
      tile.type='button';tile.setAttribute('aria-pressed',String(p===selected));
      if(p.photo){const img=new Image();img.src=p.photo.src;img.alt='';tile.append(img)}
      else{const letter=document.createElement('b');letter.textContent=p.letter;tile.append(letter)}
      label.textContent=p.letter+'　'+p.name;tile.append(label);
      tile.onclick=()=>{selected=p;status.textContent='';render();grid.children[spots.indexOf(p)].focus({preventScroll:true})};
      grid.append(tile);
    }
    const p=selected,photo=p.photo,here=book.nearest(camera)===p;
    el('albumLine').textContent=photo?date(photo.time)+'　'+p.line:here?'转身对准取景方向，停留片刻就会自动留影。':'距离取景点约 '+Math.round(distance(p))+' 米。按住地图可看路线和脚印。';
    guide.textContent=target===p?'取消指引':here?'查看取景方向':'带我去 '+p.name;
    shoot.hidden=!here;shoot.textContent=photo?'用当前画面重拍':'拍下当前画面';
    download.disabled=!book.total;
    el('albumPhoto').hidden=!photo;
    if(photo){el('albumPhoto').href=photo.src;el('albumPhoto').download='雪落之夜-'+p.name+'.jpg'}
  }
  function open(){
    if(dialog.open||!pause())return;
    book.flush();
    selected=book.nearest(camera)||target||spots.find(p=>!p.photo)||spots[0];
    status.textContent=lastFailure?.p===selected
      ?lastFailure.message+' 可点击“'+(selected.photo?'用当前画面重拍':'拍下当前画面')+'”重试。'
      :book.available?'照片与足迹仅保存在此浏览器。':'有内容未写入浏览器，请在离开前下载纪念册。';
    render();dialog.showModal();
  }
  function close(){if(dialog.open){dialog.close();resume()}}
  function startRoute(){
    routeIndex=0;routeStarted=true;routeComplete=false;target=null;origin=null;route=[];
    flash('短线开始 · '+stops[0].name);close();
  }
  function stopRoute(){
    routeStarted=false;origin=null;route=[];routeButton.textContent='开始四站短线';
  }
  function arriveRouteStop(){
    const stop=activeStop();
    if(!stop||camera.inside||distance(stop)>stop.radius)return;
    const arrived=routeIndex++;
    origin=null;route=[];
    if(routeIndex>=stops.length){
      routeStarted=false;routeComplete=true;
      flash('四站短线完成 · 回到玻璃街 B 机位');
    }else flash('已到达 '+stops[arrived].name+' · 下一站 '+stops[routeIndex].name);
  }
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.onpointerdown=e=>{if(e.target===dialog){e.preventDefault();close()}};
  el('albumClose').onclick=close;button.onclick=open;
  routeButton.onclick=()=>routeStarted?stopRoute():startRoute();
  guide.onclick=()=>{if(routeStarted)stopRoute();target=target===selected?null:selected;origin=null;close()};
  shoot.onclick=()=>{manual=true;close()};
  function capture(p){
    // Read WebGL immediately after the final snow pass, before the browser
    // discards the buffer. DOM overlays, chat and controls are never drawn.
    const saved=book.collect(p,captureCanvas(canvas));
    lastFailure=undefined;
    if(target===p)target=null;
    caption();
    flash(saved?(book.total===spots.length?'雪景已集齐 · 打开纪念册保存整册':p.name+' 已收录 · '+count()):'存储空间不足，请打开纪念册检查并下载');
  }
  function frame(dt,active){
    delay+=dt;if(delay>6){book.flush();delay=0}
    const p=book.nearest(camera);
    arriveRouteStop();
    retry=Math.max(0,retry-dt);
    const auto=book.ready(camera,active&&p,dt);
    if(active&&p&&(manual||auto&&!retry)){
      try{capture(p)}catch{
        lastFailure={p,message:'未能读取画面，请稍后重拍'};
        flash(lastFailure.message);retry=6;
      }
    }
    manual=false;
    const stop=activeStop(),dest=stop||target||(p&&!p.photo?p:null);
    hint.hidden=!active||!dest;
    if(hint.hidden)return;
    const here=stop?distance(stop)<=stop.radius:dest===p,path=here?[]:directions(),turnAt=path[0]||dest;
    const angle=(here?dest.yaw:Math.atan2(turnAt.x-camera.x,camera.z-turnAt.z))-camera.yaw;
    compass.hidden=here;
    if(!here)compass.style.transform='rotate('+angle.toFixed(3)+'rad)';
    let meters=distance(turnAt);
    for(let i=1;i<path.length;i++)meters+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);
    let text=dest.name+' · '+(path.length?'':'直线 ')+Math.round(meters)+' m';
    if(here){
      if(stop)text=(routeIndex+1)+' / '+stops.length+'　'+dest.name+' · 已到达';
      else{
        const turn=Math.sin(angle)>0?'向右转':'向左转';
        const align=Math.cos(angle)<=.87?turn:camera.pitch<dest.pitch-.38?'抬头':camera.pitch>dest.pitch+.38?'低头':p.photo?'打开纪念册重拍':'停稳片刻自动留影';
        text=dest.letter+'  '+dest.name+' · '+align;
      }
    }
    if(direction.textContent!==text)direction.textContent=text;
  }
  async function exportAlbum(){
    const columns=3,sheet=document.createElement('canvas');
    sheet.width=108+columns*746;sheet.height=200+Math.ceil(spots.length/columns)*490;
    const g=sheet.getContext('2d');g.fillStyle='#e9f2f6';g.fillRect(0,0,sheet.width,sheet.height);
    g.fillStyle='#183856';g.font='bold 56px serif';g.fillText('雪落之夜　冬日纪念册',68,96);
    g.font='28px Georgia';g.textAlign='right';g.fillText('SNOWFALL EVE    /    '+count()+'     ·     '+book.meters+' m',sheet.width-68,94);
    g.textAlign='left';
    for(const [i,p] of spots.entries()){
      const x=68+i%columns*746,y=156+Math.floor(i/columns)*490;
      g.fillStyle='#cfdee9';g.fillRect(x,y,718,404);
      if(p.photo){
        const img=new Image();img.src=p.photo.src;await img.decode();
        const scale=Math.min(718/img.width,404/img.height),w=img.width*scale,h=img.height*scale;
        g.drawImage(img,x+(718-w)/2,y+(404-h)/2,w,h);
      }else{g.fillStyle='#718fa8';g.font='italic 90px Georgia';g.fillText(p.letter,x+322,y+230)}
      g.fillStyle='#284867';g.font='bold 28px serif';g.fillText(p.letter+'    '+p.name,x,y+449);
      g.font='24px serif';g.fillText(p.photo?date(p.photo.time):'待探访',x+556,y+447);
    }
    const a=document.createElement('a');a.download='雪落之夜-冬日纪念册.jpg';a.href=sheet.toDataURL('image/jpeg',.92);a.click();
  }
  download.onclick=async()=>{
    download.disabled=true;
    try{await exportAlbum()}
    catch{status.textContent='未能生成整册，请重试或先保存单张。'}
    finally{download.disabled=!book.total}
  };
  window.addEventListener('pagehide',book.flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)book.flush()});
  return {open,frame,drawMap,step:book.step,breakPath:book.breakPath,isOpen:()=>dialog.open,startRoute,stopRoute,
    load(area,obstacles,walk){navigate=photoDirections(area,obstacles,walk);origin=null}};
}
