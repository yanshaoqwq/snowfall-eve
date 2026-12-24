'use strict';

// The camera anchors are also valid street links in town.js.
function winterJournal(views,storage){
  const places=[
    ['clock','钟塔灯街','沿着琥珀色的树灯，望向西街尽头。'],
    ['glass','玻璃街区','蓝白树灯亮起，暖窗里有另一个街角。'],
    ['park','雪灯之路','走过烛火之间，鞋底沾了一层细雪。'],
    ['harbour','南岸港湾','海面上多了一棵摇晃的圣诞树。'],
    ['chapel','雪中教堂','抬头看，铜绿圆顶上还压着一圈雪。'],
    ['stalls','圣诞市集','在檐下停一停，看看木架上的小礼物。']
  ].map(([id,name,line],i)=>{
    const [x,z,yaw,pitch]=views[id];
    return {id,name,line,x,z,yaw,pitch,letter:'ABCDEF'[i],radius:id==='stalls'?5:11};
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
if(typeof module!=='undefined')module.exports=winterJournal;

function winterAlbum(camera,canvas,views,pause,resume,flash){
  const el=id=>document.getElementById(id),dialog=el('album'),button=el('albumButton');
  const grid=el('albumPages'),hint=el('albumHint'),status=el('albumStatus'),guide=el('albumGuide');
  const shoot=el('albumShoot'),download=el('albumSave');
  let storage;
  try{storage=localStorage}catch{}
  const book=winterJournal(views,storage),spots=book.places;
  let selected,target,delay=0,retry=0,manual=false;
  const distance=p=>Math.hypot(p.x-camera.x,p.z-camera.z);
  const date=time=>new Date(time).toLocaleDateString('zh-CN',{month:'long',day:'numeric'});
  const count=()=>book.total+' / 6';
  function caption(){button.firstChild.textContent='纪念册 '+book.total+'/6 '}
  caption();
  function drawMap(pen){
    pen.save();pen.lineCap='round';pen.strokeStyle='#ffe7b6';pen.lineWidth=1.8;pen.setLineDash([.8,3]);
    pen.beginPath();
    for(const [x,z,line] of book.path)line?pen.lineTo(x,z):pen.moveTo(x,z);
    pen.stroke();pen.setLineDash([]);pen.textAlign='center';pen.font='bold 10px Georgia';
    for(const p of spots){
      pen.beginPath();pen.arc(p.x,p.z,6.8,0,Math.PI*2);
      pen.fillStyle=p.photo?'#267568':'#273c62';pen.fill();
      pen.lineWidth=p===target?2.3:1;pen.strokeStyle=p===target?'#ffc968':'#fff';pen.stroke();
      pen.fillStyle='#fff';pen.fillText(p.letter,p.x,p.z+3.5);
    }
    pen.restore();
  }
  function render(){
    el('albumTotal').textContent=count()+'　·　已走 '+book.meters+' 米';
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
    status.textContent=book.available?'照片与足迹仅保存在此浏览器。':'有内容未写入浏览器，请在离开前下载纪念册。';
    render();dialog.showModal();
  }
  function close(){if(dialog.open){dialog.close();resume()}}
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.onpointerdown=e=>{if(e.target===dialog){e.preventDefault();close()}};
  el('albumClose').onclick=close;button.onclick=open;
  guide.onclick=()=>{target=target===selected?null:selected;close()};
  shoot.onclick=()=>{manual=true;close()};
  function capture(p){
    // Read WebGL immediately after the final snow pass, before the browser
    // discards the buffer. DOM overlays, chat and controls are never drawn.
    const copy=document.createElement('canvas');
    const scale=Math.min(1,900/Math.max(canvas.width,canvas.height));
    copy.width=Math.round(canvas.width*scale);copy.height=Math.round(canvas.height*scale);
    copy.getContext('2d').drawImage(canvas,0,0,copy.width,copy.height);
    const saved=book.collect(p,copy.toDataURL('image/jpeg',.86));
    if(target===p)target=null;
    caption();
    flash(saved?(book.total===6?'六处雪景已集齐 · 打开纪念册保存合照':p.name+' 已收录 · '+count()):'存储空间不足，请打开纪念册检查并下载');
  }
  function frame(dt,active){
    delay+=dt;if(delay>6){book.flush();delay=0}
    const p=book.nearest(camera);
    retry=Math.max(0,retry-dt);
    const auto=book.ready(camera,active&&p,dt);
    if(active&&p&&(manual||auto&&!retry)){
      try{capture(p)}catch{flash('未能读取画面，请稍后重拍');retry=6}
    }
    manual=false;
    const dest=target||(p&&!p.photo?p:null);
    hint.hidden=!active||!dest;
    if(hint.hidden)return;
    const here=dest===p,angle=(here?dest.yaw:Math.atan2(dest.x-camera.x,camera.z-dest.z))-camera.yaw;
    const arrow='↑↗→↘↓↙←↖'[(Math.round(angle*4/Math.PI)%8+8)%8];
    let text=arrow+' '+dest.name+' · '+Math.round(distance(dest))+' m';
    if(here){
      const turn=Math.sin(angle)>0?'向右转':'向左转';
      const align=Math.cos(angle)<=.87?turn:camera.pitch<dest.pitch-.38?'抬头':camera.pitch>dest.pitch+.38?'低头':p.photo?'打开纪念册重拍':'停稳片刻自动留影';
      text=dest.letter+'  '+dest.name+' · '+align;
    }
    if(hint.textContent!==text)hint.textContent=text;
  }
  async function exportAlbum(){
    const sheet=document.createElement('canvas');sheet.width=1600;sheet.height=1670;
    const g=sheet.getContext('2d');g.fillStyle='#e9f2f6';g.fillRect(0,0,1600,1670);
    g.fillStyle='#183856';g.font='bold 56px serif';g.fillText('雪落之夜　冬日纪念册',68,96);
    g.font='28px Georgia';g.fillText('SNOWFALL EVE    /    '+count()+'     ·     '+book.meters+' m',1100,94);
    for(const [i,p] of spots.entries()){
      const x=68+i%2*746,y=156+Math.floor(i/2)*490;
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
  return {open,frame,drawMap,step:book.step,breakPath:book.breakPath,isOpen:()=>dialog.open};
}
