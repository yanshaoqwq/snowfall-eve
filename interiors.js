const furniture={
  home:['sofa','arm','table','book'],cafe:['chair','dining','settee'],church:['arm'],clock:['arm'],
  books:['book','arm'],flowers:['dining','chair','day'],bakery:['dining','chair'],
  gifts:['book','table','settee'],tea:['arm'],inn:['bed','arm','table','rock'],toys:['book','table','rock']
};

const roomCanvas=()=>typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
// The same ten furniture models recur across the district. Keep only the
// downloaded bytes, never an aborted request or a decoded GPU image.
const decorFiles=new Map();
export async function loadDecor(kind,signal){
  const atlas=roomCanvas(),items={};
  atlas.width=atlas.height=1024;
  const paint=atlas.getContext('2d');
  await Promise.all(furniture[kind].map(async (name,slot)=>{
    async function get(ext){
      const path='decor/'+name+'.'+ext;
      if(decorFiles.has(path))return decorFiles.get(path);
      const response=await fetch(path,{signal});
      if(!response.ok)throw Error(name+' '+response.status);
      const file=await (ext==='bin'?response.arrayBuffer():response.blob());
      decorFiles.set(path,file);
      return file;
    }
    try{
      const [data,blob]=await Promise.all([get('bin'),get('jpg')]);
      if(typeof createImageBitmap==='function'){
        const image=await createImageBitmap(blob);
        paint.drawImage(image,512*(slot%2),512*(slot>>1));
        image.close();
        items[name]={slot,data};
        return;
      }
      const image=new Image(),url=URL.createObjectURL(blob);
      try{
        image.src=url;
        await image.decode();
        if(signal.aborted)return;
        paint.drawImage(image,512*(slot%2),512*(slot>>1));
        items[name]={slot,data};
      }finally{URL.revokeObjectURL(url)}
    }catch(e){if(!signal.aborted)console.warn('Using simple furniture',name,e)}
  }));
  return {atlas,items};
}

// Each asset has a vertex count, 14-byte vertices (position, normal,
// padding, UV), then a triangle list of 16-bit indices.
function addFurniture(g,item,x,y,z,angle,scale,tint){
  const {data,slot}=item,view=new DataView(data),count=view.getUint32(0,true);
  const indices=new Uint16Array(data,4+count*14);
  const c=Math.cos(angle),s=Math.sin(angle),verts=new Float32Array(count*12);
  for(let i=0;i<count;i++){
    const a=4+14*i,u=view.getInt16(a,true)*.0001*scale,v=view.getInt16(a+4,true)*.0001*scale;
    const nx=view.getInt8(a+6)/127,nz=view.getInt8(a+8)/127;
    const uv=k=>.002+.496*Math.min(1,Math.max(0,view.getInt16(a+k,true)/8192));
    verts.set([x+c*u+s*v,y+view.getInt16(a+2,true)*.0001*scale,z-s*u+c*v,
      c*nx+s*nz,view.getInt8(a+7)/127,c*nz-s*nx,...rgb(tint),uv(10)+.5*(slot%2),uv(12)+.5*(slot>>1),-7],12*i);
  }
  for(const index of indices){
    const off=g.data.reserve(12);
    g.data.data.set(verts.subarray(index*12,index*12+12),off);
  }
}


// Paint, joinery, floor, textiles and fixture shapes follow the use of each room.
// Building IDs are stable across visits, including the two adjoining bookshops.
function roomFinish(kind,id){
  const night=id%2===0;
  const finishes={
    cafe:id%3===1?[0xb1c7b5,0x245650,0x734431,0x265853,'enamel']
      :[0xe4c99b,0x6d4035,0xa16c49,0xa34934,'copper'],
    books:night?[0x436174,0x1e3544,0x664234,0x244a63,'library']
      :[0xd0b285,0x694534,0xa57750,0x7a3734,'linen'],
    flowers:[0xd1ddbe,0x608573,0xb29e82,0x52846d,'glass'],
    bakery:[0xffe0ae,0x994e2e,0xaf7349,0x913b27,'copper'],
    tea:[0xdcc8a2,0x514630,0xa17c53,0x445947,'paper'],
    gifts:[0xd8af98,0x733145,0x864c38,0x892945,'linen'],
    toys:[0xd5dfd6,0x315274,0xba8651,0x356c8c,'enamel'],
    inn:[0xbba28d,0x583840,0x754835,0x663547,'paper']
  };
  const [wall,trim,wood,fabric,shade]=finishes[kind]||[0xc6ac92,0x604036,0x945d40,0x923945,'linen'];
  return {wall,trim,wood,fabric,shade};
}

// Street previews and full rooms share the floor plan. Coordinates are
// metres from the centre. The panoramic window faces local -Z.
export function furnishRoom(id,kind=id===5?'church':id===4?'cafe':'home',assets,door,preview=false){
  const g=World.movingObjects(),church=kind==='church'||kind==='clock',cafe=kind==='cafe';
  g.type=church?5:kind==='home'?3:4;
  g.decor=assets?.atlas;
  g.preview=preview;
  if(preview){
    // Keep large surfaces, lamp shades and furniture silhouettes. Suppress
    // the hundreds of tiny fittings which cannot be read from the pavement.
    const {box,rod,point,drift}=g;
    g.drift=(x,y,z,w,h,d,c)=>{
      if(Math.max(w,d)>.13)drift.call(g,x,y,z,w,h,d,c,6);
    };
    g.box=(x,y,z,w,h,d,c,m)=>{
      if(Math.max(w*h,h*d,d*w)>.018||m)box.call(g,x,y,z,w,h,d,c,m);
    };
    g.rod=(a,b,r,c,n=6,end=r,m)=>{
      if(Math.max(r,end)>.072||Math.abs(a[1]-b[1])>.52)rod.call(g,a,b,r,c,Math.min(n,6),end,m);
    };
    g.point=(x,y,z,c,size=.055,power)=>{
      if(Math.abs(size)>.079)point.call(g,x,y,z,c,size,power);
    };
  }
  function place(name,x,y,z,angle=0,scale=1,tint=0xffffff){
    const item=assets?.items[name];
    if(!item)return false;
    addFurniture(g,item,x,y,z,angle,scale,tint);
    return true;
  }
  g.obstacles=[];g.seats=[];g.beds=[];
  const box=(...args)=>g.box(...args),oak=0x935c3b,brass=0xe7af60,dark=0x402b31;
  const cream=0xffe0af,green=0x244942,red=0x9e3543;
  const pine=0x1b5144,walnut=0x613b2e,wax=0xfff0cc;
  const finish=roomFinish(kind,id);
  const {fabric,trim,shade:fixture}=finish;
  const cathedral=kind==='church';
  const h=church?7:3.55;
  // Extend the room itself to the rear facade. Furnishings stay metre-sized.
  const depth=church||!door?12:door.back/door.length;
  const rear=6-depth,center=6-depth*.5;
  const left=church||door?.left==null?-5:door.left/door.width;
  const right=church||door?.right==null?5:door.right/door.width;
  const width=right-left,mid=(left+right)/2;
  // Keep the liner, mouldings and ceiling behind the exterior masonry.
  const front=church||!door?.depth?6:6-(door.back-door.depth+.015)/door.length;
  const inside=front-rear,halfway=(front+rear)/2;
  const levels=door?.levels;
  // Keep light footprints beside the fixtures that cast them. The two
  // apartment plans share ceiling lights but have different bedside lamps.
  let lamps=[];
  const lightPlans=[lamps];
  const pool=(x,z,radius=3.45)=>lamps.push([x,z,radius]);
  const stairs=levels&&{left:6.1,right:10.9,split:8.5,start:1,turn:-2.7,end:-4.65};
  // Slabs wrap the well on all four sides. Keep the opening in both the
  // lobby ceiling and the floor above it, including the half landing.
  function slab(y,thickness,color){
    const rect=(x,u,z,v)=>box((x+u)/2,y,(z+v)/2,u-x,thickness,v-z,color);
    rect(left,stairs.left,rear,front);
    rect(stairs.right,right,rear,front);
    rect(stairs.left,stairs.right,rear,stairs.end);
    rect(stairs.left,stairs.right,stairs.start,front);
  }
  if(!church)g.bounds={minX:left+.36,maxX:right-.36,far:rear+.41};
  function hangingLamp(x,y,z){
    const bar=(a,b,r,c,end=r,mode=0)=>g.rod([x,y+a,z],[x,y+b,z],r,c,12,end,mode);
    bar(.22,h-y,.014,iron);
    bar(h-y-.056,h-y,.081,trim);
    if(fixture==='library'){
      // Twin suspended rails and a broad frosted diffuser.
      for(const u of [-.43,.43])g.rod([x+u,y+.18,z],[x+u,h,z],.012,brass);
      box(x,y+.15,z,1.19,.121,.284,trim);
      box(x,y+.084,z,1.13,.047,.224,0xffefca,1);
      box(x,y+.224,z,1.1,.032,.216,brass);
      bar(.209,.277,.041,brass);
    }else if(fixture==='paper'||fixture==='linen'){
      const paper=fixture==='paper';
      bar(-.05,.36,paper?.182:.31,0xffdc9c,paper?.182:.245,1);
      for(const t of [-.05,.36])bar(t,t+.024,paper?.193:t<0?.32:.255,trim);
      if(paper)for(let i=1;i<6;i++)bar(i*.067-.05,i*.067-.042,.186,0xb67d44);
      bar(.35,.36,paper?.181:.244,oak,0);
    }else{
      const metal=fixture==='copper'?0xbe693c:fixture==='glass'?0x7baca0:trim;
      bar(.19,.33,.079,brass);
      bar(.08,.23,.249,metal,.074);
      bar(0,.08,.329,metal,.249);
      bar(-.015,.012,.337,brass);
      bar(-.011,-.008,.318,cream,0,1);
      bar(-.088,.012,.061,0xffe8b0,.082,1);
    }
    const glow=fixture==='glass'||fixture==='library'?0xffe5bd:0xffbd71;
    g.point(x,y-.089,z,glow,.13,.98);
    g.glow(x,y-.119,z,glow,2.27,.16);
    pool(x,z);
  }
  if(!cathedral){
    const boards=Math.ceil(width/.49),board=width/boards;
    for(let i=0;i<boards;i++){
      const x=left+(i+.5)*board;
      box(x,-.064,center,board+.001,.128,depth,tone(finish.wood,i%2?1:.91));
      for(let j=1;3.6*j+i%2<depth;j++)box(x,.001,6-3.6*j-i%2,board-.007,.003,.012,dark);
    }
    if(levels&&!preview)slab(h+.1,.2,cream);
    else box(mid,h+.1,halfway,width+.4,.2,inside,cream);
    for(const side of [-1,1]){
      const wall=side<0?left:right;
      box(wall+side*.15,h/2,halfway,.3,h,inside,church?0xf1dfc5:finish.wall);
      const panels=Math.ceil(inside),interval=inside/panels;
      for(let i=0;i<panels;i++){
        const z=rear+(i+.5)*interval;
        box(wall-side*.04,.54,z,.11,1.08,interval,oak);
        box(wall-side*.11,.56,z,.06,.83,interval-.04,trim);
      }
      box(wall-side*.08,1.14,halfway,.17,.12,inside,brass);
      for(let z=4.5;z>rear+.5;z-=3){
        if(church||side>0)box(wall-side*.13,h/2,z,.25,h,.25,dark);
        if(side===1){
          const end=levels&&z<stairs.start&&z>stairs.end?stairs.left:right;
          box((left+end)/2,h-.08,z,end-left,.18,.21,church?oak:trim);
        }
        const x=side*(church?3.35:2.84),y=church?4.32:2.56;
        if(!church){hangingLamp(x,y,z);continue}
        g.rod([x,y,z],[x,h,z],.016,brass);
        g.rod([x,y,z],[x,y+.25,z],.29,brass,14,.073);
        box(x,y-.05,z,.28,.12,.28,cream,1);
        g.point(x,y-.14,z,0xffbb65,.24,1.12);
        g.glow(x,y-.18,z,0xffa442,2.75,.19);
        box(side*4.94,3.41,z+1.42,.08,3.54,1.91,iron);
        g.panel(side*4.86,3.42,z+1.42,1.72,3.31,9,-side,1.28);
      }
    }
    // A sealed sill, reveal and transom meet the outside wall at the glass.
    const panes=Math.round(width/1.65);
    for(let i=0;i<=panes;i++)box(left+.05+i*(width-.1)/panes,h/2,rear+.065,.087,h,.132,dark);
    box(mid,.29,rear+.076,width,.58,.18,walnut);
    box(mid,.57,rear+.15,width,.083,.37,oak);
    box(mid,.607,rear+.31,width,.026,.038,brass);
    box(mid,h-.189,rear+.071,width,.38,.18,walnut);
    box(mid,h-.72,rear+.086,width,.074,.133,oak);
  }
  function rug(x,z,w,d,color=red){
    box(x,.009,z,w,.012,d,color);
    box(x,.017,z,w-.14,.007,d-.14,brass);
    box(x,.024,z,w-.21,.007,d-.21,color===red?0x762c39:tone(color,.78));
    for(const side of [-1,1]){
      const u=x+side*(w*.5-.187);
      box(u,.029,z,.016,.003,d-.31,brass);
      for(let i=0;i<d-.5;i++){
        const v=z-d*.5+.43+i;
        g.face([u,.032,v-.104],[u+.055,.032,v],[u,.032,v+.104],[u-.055,.032,v],brass,0,[0,1,0]);
      }
    }
  }
  function mug(x,y,z){
    g.rod([x,y,z],[x,y+.15,z],.071,cream,12,.087);
    g.rod([x,y+.148,z],[x,y+.152,z],.078,dark,12,0);
    rod([x,y+.134,z],[x,y+.142,z],.088,brass,12);
    for(let j=0;j<6;j++){
      const p=i=>[x+.074+.054*Math.sin(i*Math.PI/6),y+.078+.05*Math.cos(i*Math.PI/6),z];
      g.rod(p(j),p(j+1),.012,cream,5);
    }
  }
  function benchSeat(x,z,w,color){
    box(x,.36,z,w,.16,.66,church?walnut:color);
    box(x,.469,z,w-.04,.08,.64,church?red:color);
    box(x,1.059,z+.31,w+.03,.051,.202,church?walnut:color);
    box(x,1.02,z+.402,w,.019,.016,brass);
    box(x,.575,z+.402,w,.025,.016,walnut);
    for(let k=-2;k<=2;k++){
      const u=x+k*w*.18;
      if(church)box(u,.806,z+.411,.035,.436,.027,walnut);
      else for(const side of [-1,1])box(u,.78,z+.31+.089*side,.029,.028,.021,brass);
    }
    box(x,.72,z+.31,w,.67,.17,color);
    g.block(x,z,w,.83,1.08);
    const pair=g.seats.length;
    for(const side of [-1,1]){
      box(x+side*(w/2-.11),.16,z,.13,.32,.57,dark);
      g.seats.push({id:g.seats.length,x:x+side*w*.22,z:z-.05,yaw:0,
        bed:{x:x+side*.6,z:z-.054,yaw:-side*Math.PI/2,support:.509,other:pair+(side<0?1:0)}});
    }
  }

  const rod=(...args)=>g.rod(...args);
  function round(x,y,z,r,height,color,n=12){
    rod([x,y,z],[x,y+height,z],r,color,n);
    rod([x,y+height,z],[x,y+height+.002,z],r,color,n,0);
  }
  function candle(x,y,z,size=1){
    round(x,y,z,.097*size,.04*size,brass);
    round(x,y+.04*size,z,.045*size,.29*size,wax);
    rod([x,y+.334*size,z],[x+.01,y+.44*size,z],.032*size,0xffbc54,7,0,1);
    g.point(x,y+.37*size,z,0xffbe60,.078*size,1.35);
    g.glow(x,y+.37*size,z,0xff9b43,.89*size,.26);
  }
  function greenery(at,length){
    let prev=at(0);
    for(let j=1;j<=length;j++){
      const p=at(j/length);
      rod(prev,p,.061,pine,5);
      for(const sign of [-1,1]){
        rod(p,[p[0]+sign*.116,p[1]+.095*Math.sin(j*6.8),p[2]+.083],.038,j%2?pine:0x3f7650,5,.002);
      }
      if(j%4===1)g.drift(p[0],p[1]-.045,p[2]+.057,.061,.085,.061,red,6);
      g.point(p[0],p[1],p[2]+.09,j%5?0xffd98a:0xff6e54,.033,1.17);
      prev=p;
    }
  }
  function wreath(x,y,z,r){
    greenery(t=>[x+Math.cos(t*tau)*r,y+Math.sin(t*tau)*r,z],32);
    for(const side of [-1,1]){
      rod([x,y+r,z-.07],[x+side*.19,y+r+.044,z-.075],.046,red,5,.115);
      rod([x,y+r,z-.061],[x+side*.13,y+r-.24,z-.1],.054,red,4,.068);
    }
  }
  function parcel(x,z,w,color,y=0){
    box(x,y+w*.34,z,w,w*.68,w*.84,color);
    box(x,y+w*.7,z,w*1.05,w*.12,w*.88,color);
    box(x,y+w*.39,z,w*.14,w*.78,w*.89,brass);
    box(x,y+w*.39,z,w*1.06,w*.78,w*.14,brass);
    for(const s of [-1,1])rod([x,y+w*.8,z],[x+s*.18*w,y+w*.92,z],w*.04,brass,6,w*.105);
    if(!y)g.block(x,z,w,w*.88,w*.92);
  }
  function pastry(x,y,z,type){
    round(x,y,z,.153,.018,cream);
    const icing=[0xffedcc,0x753327,0xfad085][type];
    for(let j=0;j<3;j++)round(x,y+.02+j*.039,z,.105,.038,j===1?cream:0xb36732);
    round(x,y+.137,z,.108,.018,icing);
    for(let j=-1;j<=1;j++)g.drift(x+.047*j,y+.152,z,.031,.039,.035,wax,6);
    g.drift(x,y+.179,z,.033,.05,.033,type===1?dark:0xc3283a,7);
  }
  function print(x,y,z,w,d,side,u,v,width,height){
    const n=[side,0,side?0:1];
    const corner=(a,b)=>g.vertex([x+(side?0:w*(a-.5)),y+d*(.5-b),z-side*w*(a-.5)],n,white,
      (u+a*width)/1024,(v+b*height)/1024,-5);
    corner(0,0);corner(0,1);corner(1,1);corner(0,0);corner(1,1);corner(1,0);
  }
  function picture(x,y,z,w,d,side,draw){
    const canvas=roomCanvas();
    canvas.width=canvas.height=preview?256:1024;
    g.art=canvas;
    const c=canvas.getContext('2d');
    if(preview)c.scale(.25,.25);
    c.save();c.scale(1,.625);c.beginPath();c.rect(0,0,1024,512);c.clip();
    draw(c);c.restore();
    print(x,y,z,w,d,side,2,2,1020,316);
  }
  // Three winter prints share the strip between the sign and light map.
  const painted=new Set();
  function framedView(x,y,z,w,side,index){
    const u=342*index,h=w*.52;
    if(!painted.has(index)){
      painted.add(index);
      const c=g.art.getContext('2d');
      c.save();c.translate(u,320);c.beginPath();c.rect(0,0,340,192);c.clip();
      const sky=c.createLinearGradient(0,0,0,144);
      sky.addColorStop(0,['#102444','#47355e','#164055'][index]);
      sky.addColorStop(1,['#91cbd8','#ffb789','#a8ddce'][index]);
      const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
      function peak(x,y,w,h,color){
        c.fillStyle=color;c.beginPath();c.moveTo(x-w,y);c.lineTo(x,y-h);c.lineTo(x+w,y);c.fill();
      }
      rect(0,0,340,192,sky);
      c.fillStyle='#ffedba';c.beginPath();c.arc(index===1?91:246,53,19,0,tau);c.fill();
      for(let j=0;j<6;j++){
        const x=j*84-36,h=48+45*Math.abs(Math.sin(j*4+index));
        peak(x,145,95,h,'#597992');peak(x,145-h*.77,22,h*.23,'#cce0ed');
      }
      rect(0,136,340,56,index===1?'#52658a':'#c2dae3');
      if(index===1){
        for(let j=0;j<40;j++)rect(65+j*23%46,137+j*7%55,4+j%9,1.5,'#ffc985');
        rect(188,124,119,6,'#23344e');
        for(let j=0;j<6;j++)rect(195+j*21,130,4,19,'#23344e');
      }
      for(let j=0;j<3;j++){
        const x=([64,211,136][index])+j*34,y=index===1?124:142+j*3;
        rect(x-14,y-19,28,19,j%2?'#743f42':'#263857');
        peak(x,y-18,19,16,'#ecf5ff');
        for(const s of [-1,1])rect(x+s*6-2,y-13,5,7,'#ffcf70');
      }
      for(let j=0;j<18;j++){
        const x=j%2?340-j*3:j*3,y=147+j*3,h=28+(j*53+index*28)%89;
        for(let k=0;k<3;k++)peak(x,y-k*h*.23,h*(.24-.04*k),h*.59,'#12344a');
      }
      for(let j=0;j<107;j++)rect(j*177%339,j*43%183,1+j%2,1+j%2,'#fff9df');
      c.restore();
    }
    const layer=(offset,pad,thickness,color)=>box(x+side*offset,y,z+(side?0:offset),
      side?thickness:w+pad,h+pad,side?w+pad:thickness,color);
    layer(.027,.21,.06,walnut);layer(.061,.148,.012,brass);layer(.069,.115,.008,wax);
    print(x+side*.076,y,z+(side?0:.076),w,h,side,u+7,331,326,170);
  }
  function readingSeat(name,x,z,angle=0,size=1){
    const wide=name==='sofa'||name==='settee'||name==='day';
    const w=(wide?(name==='settee'?1.58:name==='day'?2:1.8):.82)*size;
    const c=Math.cos(angle),s=Math.sin(angle);
    const detailed=place(name,x,0,z,Math.PI-angle,size);
    if(!detailed){
      const part=(v,y,d,h)=>box(x-s*v,y,z+c*v,Math.abs(c)*w+Math.abs(s)*d,h,Math.abs(s)*w+Math.abs(c)*d,green);
      part(0,.36,.73,.27);
      part(.31,.68,.14,.66);
      for(const u of [-1,1])for(const v of [-1,1])box(x+c*u*w*.4-s*v*.27,.12,z+s*u*w*.4+c*v*.27,.08,.24,.08,walnut);
    }
    const depth=wide?.82*size:.8;
    g.block(x,z,Math.abs(c)*w+Math.abs(s)*depth,Math.abs(s)*w+Math.abs(c)*depth,1);
    const pair=g.seats.length;
    for(const u of wide?[-w*.23,w*.23]:[0]){
      const seat={id:g.seats.length,x:x+c*u+s*.08,z:z+s*u-c*.08,yaw:angle};
      if(w>=2.21){
        const side=Math.sign(u);
        seat.bed={x:x+c*side*.6+s*.08,z:z+s*side*.6-c*.08,yaw:angle-side*Math.PI/2,
          support:detailed?(name==='day'?.52:.4)*size:.495,other:pair+(u<0?1:0)};
      }
      g.seats.push(seat);
    }
  }
  function coffeeTable(x,z){
    if(!place('table',x,0,z,0,1.07)){
      round(x,.44,z,.69,.08,oak,24);
      round(x,0,z,.12,.44,dark);
    }
    g.post(x,z,.69,.53);
    const surface=assets?.items.table ? .491*1.07 : .522;
    candle(x-.31,surface,z,.72);
    mug(x+.31,surface,z+.14);
    pastry(x+.06,surface,z-.26,0);
  }
  function diningTable(x,z){
    if(!place('dining',x,0,z,0,.83)){
      round(x,.76,z,.59,.07,oak,24);
      round(x,0,z,.13,.76,walnut);
    }
    g.post(x,z,.59,.84);
    candle(x,.835,z,.67);
    for(const s of [-1,1]){
      mug(x+s*.27,.835,z+.14);
      pastry(x+s*.27,.835,z-.19,s+1);
    }
  }
  function pot(x,y,z,size=1){
    const p=(u,v,w)=>[x+u*size,y+v*size,z+w*size];
    rod(p(0,0,0),p(0,.19,0),.094*size,0xba6040,10,.129*size);
    rod(p(0,.169,0),p(0,.206,0),.139*size,0xd7905a,10);
    rod(p(0,.191,0),p(0,.192,0),.131*size,dark,10,0);
    for(let i=0;i<12;i++){
      const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a),h=.31+.24*(i%4)/3;
      const root=p(0,.19,0),tip=p(dx*.21,h,dz*.21),color=[pine,green,0x609458][i%3];
      const rim=s=>p(.12*dx+.063*s*dz,h*.79,.12*dz-.063*s*dx);
      const spine=p(dx*.1,h*.87,dz*.1);
      for(const s of [-1,1])g.face(root,rim(s),tip,spine,s>0?color:tone(color,1.35),0,[dx*.5,.78,dz*.5]);
    }
  }
  function bouquet(x,y,z,n){
    const color=[red,0xffcf95,0xec91a6,cream][n%4];
    rod([x,y,z],[x,y+.24,z],.104,0x548580,12,.145);
    round(x,y+.224,z,.155,.026,brass);
    for(let j=0;j<7;j++){
      const a=j*2.4,u=x+.14*Math.sin(a),v=z+.14*Math.cos(a),h=y+.47+.093*Math.sin(3*j+n);
      rod([x,y+.2,z],[u,h,v],.012,pine,4);
      rod([u,h-.12,v],[u+.09*Math.cos(a),h-.05,v+.08],.043,green,5,.005);
      for(let i=0;i<5;i++){
        const b=i*tau/5;
        rod([u,h,v],[u+.067*Math.sin(b),h+.048,v+.067*Math.cos(b)],.024,color,5,.043);
      }
      round(u,h+.018,v,.034,.038,brass,6);
    }
  }
  // Merchandise on low, freestanding islands. Keep the full perimeter open
  // for browsing and use the same footprint for the top and the collider.
  function retailIsland(x,z,index){
    const flower=kind==='flowers',gift=kind==='gifts';
    const w=1.38,d=2.46,y=flower?.69:.82;
    box(x,y*.5-.04,z,w-.23,y-.08,d-.24,walnut);
    box(x,y-.044,z,w,.088,d,oak);
    g.block(x,z,w,d,y+.63);
    for(const side of [-1,1]){
      box(x+side*.58,y*.5,z,.016,.054,d-.26,brass);
      box(x+side*.55,y+.006,z,.025,.012,d-.12,brass);
    }
    if(flower){
      box(x,y+.117,z,.56,.234,2.34,green);
      for(const p of [-.78,0,.78])bouquet(x,y+.234,z+p,index+Math.round(p/.78)+1);
      for(const dir of [-1,1])for(const v of [-.62,.62]){
        const u=x+dir*.46;
        rod([u,y,z+v],[u,y+.227,z+v],.108,0xa35e43,9,.145);
        round(u,y+.225,z+v,.138,.015,dark);
        for(let j=-1;j<=1;j++)rod([u,y+.233,z+v],[u+.099*j,y+.456-.045*j*j,z+v+.06],.061,pine,6,.014);
      }
    }else if(gift){
      box(x,y+.128,z,.92,.256,.83,green);
      parcel(x,z,.61,red,y+.256);
      for(const s of [-1,1])for(const t of [-1,1])parcel(x+s*.29,z+t*.813,s===t?.51:.368,s===t?cream:green,y);
    }else{
      for(const s of [-1,1])box(x+s*.212,y+.022,z,.032,.044,2.26,iron);
      for(let j=-1;j<=1;j++){
        const v=z+j*.706,col=[red,green,0x395581][j+1];
        box(x,y+.19,v,.49,.12,.635,col);
        for(const s of [-1,1])for(const t of [-1,1]){
          rod([x+s*.187,y+.129,v+t*.19],[x+s*.255,y+.129,v+t*.19],.086,iron,10);
          rod([x+s*.255,y+.129,v+t*.19],[x+s*.264,y+.129,v+t*.19],.083,brass,10,0);
        }
        box(x,y+.376,v+.081,.402,.269,.394,col);
        box(x,y+.548,v+.081,.496,.072,.446,cream);
        for(const s of [-1,1])box(x+s*.204,y+.412,v+.082,.017,.128,.226,white);
        if(j===-1)round(x,y+.246,v-.215,.066,.26,iron);
      }
    }
  }
  function bread(x,y,z,type){
    if(type===0){
      // Three lobes baked together in a pullman tin.
      box(x,y+.064,z,.193,.128,.315,0xb95e2f);
      for(let i=-1;i<=1;i++)g.drift(x,y+.126,z+i*.103,.102,.061,.072,0xe69d51,7);
    }else if(type===1){
      g.drift(x,y,z,.116,.143,.165,0xc77836,9);
      for(const t of [-1,1])rod([x-.073,y+.105,z+t*.04],[x+.073,y+.105,z+t*.04],.016,0xffce79,5);
    }else{
      for(const s of [-1,1]){
        const v=z+s*.084;
        g.drift(x,y,v,.101,.084,.075,0x9a4b2e,7);
        for(let j=-1;j<=1;j++)box(x+.039*j,y+.081-.009*Math.abs(j),v,.019,.01,.031,0xffdfa1);
      }
    }
  }
  function shelves(x,z,side,index){
    const books=kind==='books'||kind==='home',h=books?2.36:2.04;
    if(!place('book',x,0,z,side*Math.PI/2,h/2.06)){
      const bakery=kind==='bakery';
      box(x-side*.22,h*.5,z,.08,h,1.42,walnut);
      for(const s of [-1,1])box(x+(bakery?side*.083:0),h*.5,z+s*.723,bakery?.722:.54,h,.068,oak);
      if(bakery){
        box(x+side*.086,h,z,.77,.087,1.61,walnut);
        box(x+side*.322,h-.061,z,.185,.029,1.38,cream,1);
      }
    }
    g.block(x,z,.72,1.61,h);
    for(let j=0;j<4;j++){
      const y=.22+j*h*.22;
      box(x+side*.16,y,z,.58,.048,1.43,walnut);
      box(x+side*.455,y,z,.022,.034,1.44,brass);
      for(let k=0;k<(books?10:3);k++){
        const p=z+(books?(k-4.5)*.134:(k-1)*.441),u=x+side*.31;
        const n=(index*7+j*3+k+id)%6,color=[red,cream,green,0x40658c,0x8e503c,brass][n];
        if(books){
          // Shelf runs mix cloth spines with short horizontal stacks.
          if(k===2+(j+index+id)%6){
            for(let layer=0;layer<4;layer++){
              const v=y+.064+layer*.076;
              box(u,v,p,.25,.072,.134,layer%2?trim:color);
              box(u+side*.007,v,p,.25,.045,.124,wax);
            }
            continue;
          }
          const height=.277+.025*n;
          box(u,y+.025+height*.5,p,.25,height,.121,color);
          if(n%2===0)box(u+side*.127,y+height*.63,p,.013,.072,.075,wax);
          for(const t of [.084,.117,height-.025])box(u+side*.127,y+t,p,.012,.013,.102,brass);
        }else if(kind==='bakery'){
          box(u,y+.031,p,.266,.014,.39,0xe8c18d);
          bread(u,y+.038,p,(j+index)%3);
        }else if(kind==='toys'){
          // Painted wooden locomotives.
          box(u,y+.138,p,.158,.124,.326,color);
          box(u,y+.238,p-.081,.15,.14,.149,green);
          box(u,y+.312,p-.081,.19,.023,.184,red);
          for(const v of [-.104,.104])rod([u,y+.092,p+v],[u+side*.103,y+.092,p+v],.061,brass,9);
        }else{
          box(u,y+.174,p,.28,.3,.32,color);
          box(u,y+.174,p,.287,.303,.043,brass);
          box(u,y+.174,p,.289,.045,.326,brass);
        }
      }
    }
  }
  function newBooks(x,z,index){
    // Low enough to see the reading desks from the till. Two sides of
    // face-out covers, a price strip, and stacked stock on the lower shelf.
    box(x,.095,z,1.07,.19,2.16,walnut);
    box(x,.217,z,1.29,.08,2.36,oak);
    for(const s of [-1,1])box(x,.535,z+s*1.047,1.11,.592,.085,walnut);
    box(x,.839,z,1.34,.09,2.42,oak);
    box(x,1.118,z,.086,.47,2.29,green);
    g.block(x,z,1.34,2.42,1.36);
    const palette=[red,green,0x315078,0xac6542,0x6d415c];
    for(const s of [-1,1]){
      box(x+s*.62,.911,z,.041,.06,2.33,brass);
      for(let j=-2;j<=2;j++){
        const v=z+j*.438,color=palette[(index+j+4+s)%5];
        box(x+s*.087,1.11,v,.081,.45,.362,color);
        box(x+s*.132,1.18,v,.011,.14,.253,wax);
        for(const y of [1.152,1.2])box(x+s*.14,y,v,.007,.014,.172,slate);
        box(x+s*.132,.95,v,.01,.025,.174,brass);
        for(let k=0;k<2+(j+2)%2;k++){
          const y=.884+k*.068;
          box(x+s*.37,y+.034,v,.4,.066,.317,color);
          box(x+s*.383,y+.034,v,.38,.045,.31,wax);
        }
        if(j%2===0)for(let k=0;k<5;k++)box(x+s*.329,.295+k*.077,v,.375,.074,.282,palette[(k+index)%5]);
      }
    }
  }
  function bookshop(side){
    for(const sign of [-1,1]){
      const wall=sign<0?left:right,span=Math.abs(wall);
      // Leave the sign and its frame unobstructed on the cashier's side.
      const last=sign===side?2.63:-3.06;
      const count=Math.min(7,1+Math.floor((last-rear-4.65)/1.92));
      for(let j=0;j<count;j++){
        const z=count>1?last-j*(last-rear-4.65)/(count-1):last;
        shelves(wall-sign*.59,z,-sign,j);
      }
      if(count>0){
        const run=(count>1?last-rear-4.65:0)+1.58;
        const u=wall-sign*.62,v=last+.79-run/2;
        box(u,2.396,v,1.027,.086,run,trim);
        box(u-sign*.471,2.346,v,.077,.025,run-.09,0xffcc83,1);
        if(fixture==='library'){
          for(let k=0;k<count;k++){
            const t=last+.79-(k+.5)*run/count;
            box(u,2.68,t,.87,.482,run/count-.034,trim);
            box(u-sign*.44,2.683,t,.037,.401,run/count-.12,walnut);
            box(u-sign*.466,2.657,t,.047,.05,.229,brass);
          }
        }
      }
      const desks=Math.max(1,Math.floor((span-1.48)/2.92));
      for(let j=0;j<desks;j++){
        const x=sign*(2.65+j*(span-4.54)/Math.max(1,desks-1));
        writingDesk(x,rear+1.28);
      }
      // Leave a cross aisle behind the chairs and a clear line to the exit.
      const rows=Math.max(0,1+Math.floor((depth-18)/4.08));
      const cols=1+Math.floor((span-5)/4.27);
      for(let j=0;j<cols;j++){
        const x=sign*(2.46+j*4.27);
        for(let k=0;k<rows;k++){
          const z=-6.36-k*4.08;
          newBooks(x,z,j+k);if(j)pendant(x,z,h);
        }
        if(j||sign===side){
          newBooks(x,.12,j);
          if(j)pendant(x,.12,h);
        }
      }
    }
  }
  function register(x,y,z,face){
    box(x,y+.035,z,.44,.07,.49,iron);
    box(x,y+.19,z,.08,.28,.12,slate);
    box(x,y+.36,z,.077,.269,.424,iron);
    box(x-face*.042,y+.36,z,.014,.224,.38,0x68938c);
    box(x+face*.043,y+.361,z,.012,.104,.303,green);
    for(let i=-2;i<=2;i++)box(x+face*.052,y+.36,z+i*.045,.008,.048,.024,cream,1);
    for(let i=-1;i<=1;i++)for(let j=-2;j<=2;j++){
      box(x-face*(.121+i*.046),y+.079,z+j*.062,.034,.021,.05,j===2?red:cream);
    }
    round(x+face*.125,y+.07,z+.168,.052,.072,brass);
  }
  function tray(x,y,z,stack=1){
    for(let j=0;j<stack;j++){
      const v=y+j*.04;
      box(x,v+.012,z,.49,.024,.634,oak);
      for(const s of [-1,1]){
        box(x+s*.237,v+.032,z,.016,.023,.634,walnut);
        box(x,v+.032,z+s*.31,.46,.023,.014,walnut);
      }
    }
    return y+(stack-1)*.04+.024;
  }
  function tongs(x,y,z){
    for(const s of [-1,1]){
      rod([x,y+.016,z+.14],[x+s*.048,y+.016,z-.097],.013,slate);
      box(x+s*.048,y+.017,z-.143,.046,.022,.102,brass);
    }
    round(x,y,z+.136,.029,.03,brass,8);
  }
  function drawDigit(digit,segment){
    const mask=[63,6,91,79,102,109,125,7,127,111][digit];
    [[0,2],[1,1],[1,-1],[0,-2],[-1,-1],[-1,1],[0,0]].forEach(([a,b],i)=>{
      if(mask&(1<<i))segment(a,b);
    });
  }
  function bakeryCounter(face){
    const x=-face*2.39;
    box(x,.49,0,1.04,.98,5.38,walnut);
    box(x,1.014,0,1.16,.068,5.5,oak);
    g.block(x,0,1.16,5.5,1.63);
    for(let i=-14;i<=14;i++)box(x+face*.528,.495,i*.184,.032,.85,.154,0x995138);
    for(const y of [.114,.893])box(x+face*.55,y,0,.032,.029,5.36,brass);
    // Follow the customer from the tray stack to the till and bag shelf.
    const y=1.048;
    tray(x-face*.259,y,2.22,5);
    tongs(x+face*.259,tray(x+face*.259,y,2.22),2.22);
    for(let row=0;row<2;row++){
      const u=x+face*(.273-row*.53),base=y+row*.208;
      if(row)box(u,y+.104,.69,.53,.208,1.98,walnut);
      for(let j=0;j<3;j++){
        const v=.69+(j-1)*.661,top=tray(u,base,v);
        if(!row)pastry(u,top,v,j);
        else for(const s of [-1,1]){
          const cx=u+s*.106;
          g.drift(cx,top,v,.095,.128,.25,0xd98a3d,10);
          for(let k=-1;k<=1;k++)rod([cx-.04,top+.098,v+k*.104-.026],[cx+.04,top+.107,v+k*.104+.026],.019,cream);
        }
        const label=u+face*.222;
        box(label,base+.082,v,.018,.112,.181,cream);
        const price=(row?['260','320','280']:['480','520','460'])[j];
        for(let digit=0;digit<3;digit++){
          const center=v-face*(digit-1)*.048;
          drawDigit(price[digit],(a,b)=>box(label+face*.011,base+.087+b*.014,center-face*a*.016,
            .006,a?.028:.006,a?.006:.032,walnut));
        }
      }
    }
    // Upright baguettes in a divided wicker basket, behind the bag shelf.
    const bx=x+face*.247,bz=-1.513;
    box(bx,y+.147,bz,.468,.294,.423,oak);
    for(let j=0;j<6;j++)box(bx,y+.041+j*.046,bz,.482,.019,.434,j%2?0xcc8a50:0xdca464);
    for(const side of [-1,1])for(const row of [-1,0,1]){
      const u=bx+side*.079,v=bz+row*.128;
      const height=.651+.061*Math.cos(row*3+side);
      const p=t=>[u+side*t*.069,y+.12+height*t,v+row*t*.047];
      rod(p(.16),p(.938),.053,0xd78736,9,.063);
      rod(p(.938),p(1),.063,0xedac58,9,.036);
      rod(p(1),p(1.019),.036,0xf7bf6b,8,0);
      if(!preview)for(const t of [.45,.59,.73,.87]){
        const [a,b,c]=p(t);
        rod([a+face*.054,b-.023,c-.03],[a+face*.054,b+.023,c+.03],.009,cream,5);
      }
    }
    register(x,y,-.842,face);
    tray(x+face*.23,y,-2.03);
    for(const v of [-2.29,-1.841]){
      box(x-face*.251,y+.214,v,.262,.428,.301,0xd29a60);
      box(x-face*.251,y+.447,v,.275,.041,.308,oak);
      box(x-face*.117,y+.233,v,.016,.102,.17,green);
    }
  }
  function teaSetting(x,z,windowSeat=false){
    // A lacquer tray and a handled pot in the middle leave both edges
    // free for cups. The seats use the same height as the seated pose.
    box(x,.589,z,1.87,.092,.99,walnut);
    box(x,.639,z,1.78,.011,.91,oak);
    for(const s of [-1,1])for(const t of [-1,1])box(x+s*.773,.277,z+t*.348,.083,.554,.083,walnut);
    g.block(x,z,1.87,.99,.645);
    const y=tray(x,.645,z);
    round(x,y,z,.091,.045,dark);
    rod([x,y+.036,z],[x,y+.142,z],.116,green,14,.143);
    rod([x,y+.142,z],[x,y+.216,z],.143,green,14,.095);
    round(x,y+.216,z,.104,.022,brass);
    round(x,y+.238,z,.032,.033,dark);
    rod([x+.087,y+.097,z],[x+.229,y+.218,z],.059,green,9,.034);
    rod([x+.229,y+.218,z],[x+.234,y+.222,z],.035,brass,9,.035);
    rod([x+.234,y+.222,z],[x+.235,y+.223,z],.026,dark,9,0);
    const arc=i=>[x,y+.115+.284*Math.sin(i*Math.PI/10),z+.135*Math.cos(i*Math.PI/10)];
    for(let j=0;j<10;j++)rod(arc(j),arc(j+1),.014,walnut);
    for(const s of [-1,1])for(const t of windowSeat?[1]:[-1,1]){
      const u=x+s*.523,v=z+t*.269;
      round(u,.645,v,.12,.016,green);
      rod([u,.661,v],[u,.773,v],.052,cream,12,.087);
      rod([u,.764,v],[u,.773,v],.085,brass,12,.088);
      rod([u,.773,v],[u,.762,v],.087,wax,12,.078);
      round(u,.759,v,.079,.006,0x885121);
      round(u+s*.214,.645,v,.088,.02,wax);
      g.drift(u+s*.214,.665,v,.066,.062,.058,s===t?0xb5ab63:0xd98884,8);
    }
  }
  function teaBooth(x,z){
    rug(x,z,3.25,4.17,green);
    teaSetting(x,z);
    const v=z+1.29;
    box(x,.271,v,2.34,.302,.81,walnut);
    box(x,.734,v+.364,2.34,.837,.102,oak);
    const pair=g.seats.length;
    for(const s of [-1,1]){
      const u=x+s*.567;
      box(x+s*1.02,.076,v,.12,.152,.734,walnut);
      box(u,.459,v-.048,1.105,.101,.685,0xa84839);
      box(u,.799,v+.258,1.105,.534,.12,0x8c393b);
      box(u,.476,v-.395,1.08,.012,.013,brass);
      g.seats.push({id:g.seats.length,x:u,z:v-.088,yaw:0,
        bed:{x:x+s*.6,z:v-.09,yaw:-s*Math.PI/2,support:.51,other:pair+(s<0?1:0)}});
    }
    g.block(x,v,2.34,.84,1.16);
    for(const s of [-1,1])readingSeat('arm',x+s*.567,z-1.29,Math.PI);
  }
  function teaScreen(x,z){
    box(x,1.01,z,3.19,1.97,.079,walnut);
    box(x,1.254,z,3.04,1.31,.091,cream);
    for(let j=-5;j<=5;j++)box(x+.285*j,1.25,z,.027,1.35,.119,oak);
    for(let j=-2;j<=2;j++)box(x,1.25+.254*j,z,3.09,.026,.12,oak);
    for(const s of [-1,1])box(x+s*1.35,.043,z,.14,.086,.64,walnut);
    g.block(x,z,3.19,.18,2);
  }
  function luggageRack(x,z,color){
    for(const v of [-.404,.404])for(const s of [-1,1]){
      rod([x+s*.235,.018,z+v],[x-s*.235,.49,z+v],.031,brass);
    }
    box(x,.497,z,.59,.061,1.034,walnut);
    box(x,.761,z,.37,.467,.77,color);
    for(const s of [-1,1]){
      box(x,.761,z+s*.26,.394,.492,.053,oak);
      box(x,.994,z+s*.103,.042,.122,.037,brass);
      for(const dir of [-1,1])box(x+dir*.201,.799,z+s*.26,.013,.078,.079,brass);
    }
    box(x,1.053,z,.055,.042,.234,dark);
    g.block(x,z,.59,1.034,1.08);
  }
  function shop(){
    const side=id%2?1:-1,display=-side,offset=(id%3-1)*.38;
    const theme={books:0x244942,flowers:0x365748,gifts:0x8b2845,toys:0x324668,bakery:0x9b5331,tea:0x324938,inn:0x593648}[kind];
    const name={books:'北 星 書 店',flowers:'冬 青 花 店',gifts:'聖 夜 の 贈 物',toys:'木 の 玩 具',bakery:'冬 の パ ン',tea:'雪 夜 茶 房',inn:'雪 松 旅 館'}[kind];
    const subtitle={books:'HOKUSEI   •   BOOKS',flowers:'HOLLY   &   PINE',gifts:'NOËL   •   GIFTS',toys:'TINSEL   TOYS',bakery:'BOULANGERIE',tea:'WINTER   TEA   HOUSE',inn:'CEDAR   LODGE'}[kind];
    const signWall=display<0?left:right;
    box(signWall-display*.14,2.53,0,.12,1.42,3.67,brass);
    picture(signWall-display*.22,2.53,0,3.56,1.32,side,c=>{
      c.fillStyle='#'+theme.toString(16);c.fillRect(0,0,1024,512);
      c.lineWidth=5;c.strokeStyle='#e4bc79';c.strokeRect(22,22,980,468);
      c.textAlign='center';c.fillStyle='#ffeccc';c.font='96px serif';c.fillText(name,512,232);
      c.font='italic 45px Georgia';c.fillText(subtitle,512,353);
    });
    if(kind==='inn'){
      // Keep the centre corridor open all the way to the rear lounge.
      function partition(x,z,w,d){
        box(x,h/2,z,w,h,d,0xcda17e);
        box(x,.51,z,w+.035,1.02,d+.035,walnut);
        for(const y of [.11,1.02,3.42])box(x,y,z,w+.065,.065,d+.065,oak);
        box(x,1.07,z,w+.052,.022,d+.052,brass);
        g.block(x,z,w,d,h);
      }
      for(const s of [-1,1]){
        const x=2.58*s;
        partition(s*2.83,-5.31,4.16,.16);
        partition(s*4.83,-3.2,.16,4.22);
        partition(s*2.83,-1.09,4.16,.16);
        partition(s*.83,-3.91,.16,2.8);
        // A recessed entrance faces the hallway, out of sight from the lobby.
        box(s*.83,2.99,-1.8,.16,1.12,1.42,oak);
        for(const z of [-2.52,-1.13])box(s*.83,1.23,z,.245,2.46,.115,walnut);
        box(s*.83,2.41,-1.82,.25,.13,1.55,walnut);
        rug(s*2.74,-2.2,3.11,1.57);
        box(x,1.17,-5.15,2.34,1.92,.16,walnut);
        for(let i=-4;i<=4;i++)box(x+i*.24,1.37,-5.05,.223,1.31,.085,theme);
        for(const y of [.71,2.055])box(x,y,-5.01,2.27,.034,.033,brass);
        framedView(x,2.77,-5.23,1.67,0,s<0?1:2);
        box(x,1.96,-.993,1.25,1.26,.068,walnut);
        g.panel(x,1.96,-.952,1.13,1.14,15,0,.95);
        for(const u of [-1.04,1.04]){
          box(x+u,2.08,-.96,.17,.41,.14,cream,1);
          for(const y of [1.85,2.31])box(x+u,y,-.96,.22,.056,.19,brass);
          g.point(x+u,2.09,-.79,0xffc178,.14,1.18);
          pool(x+u,-.79,2.1);
        }
        if(!place('bed',x,0,-3.64,0,1.17))box(x,.28,-3.64,1.76,.56,2.4,walnut);
        g.block(x,-3.64,1.77,2.42,1.3);
        g.beds.push({x,z:-4.26,yaw:Math.PI,roomSide:s});
        // Bring the sleeping surface up to the shared .735 m bed pose.
        box(x,.612,-3.65,1.62,.246,2.185,wax);
        box(x,.726,-3.385,1.64,.04,1.56,cream);
        for(const v of [-.378,.378])g.drift(x+v,.734,-4.389,.366,.101,.244,wax,14);
        box(x,.764,-2.96,1.646,.038,.51,theme);
        for(const v of [-.177,.177])box(x,.785,-2.96+v,1.648,.006,.029,brass);
        luggageRack(s*4.199,-2.71,s<0?green:0x904135);
        box(x+s*1.31,.34,-4.15,.66,.68,.67,oak);
        candle(x+s*1.31,.68,-4.15,1.28);
        g.block(x+s*1.31,-4.15,.66,.67,1);
      }
      readingSeat('rock',-3.66,1.63,Math.PI/2,1.08);
      readingSeat('arm',-2.01,3.31,0);
      coffeeTable(-2.01,1.63);
      // Reception desk with a brass bell, open register and room keys.
      box(2.62,.49,.85,2.83,.98,.77,walnut);
      box(2.62,1.016,.85,3,.095,.9,oak);
      box(2.62,.94,1.25,2.85,.045,.044,brass);
      for(let j=0;j<13;j++)box(1.39+j*.205,.47,1.25,.174,.81,.04,theme);
      g.block(2.62,.85,3,.9,1.08);
      for(const u of [2.52,2.83])box(u,1.09,.9,.3,.047,.43,cream);
      round(1.65,1.065,1,.13,.032,dark);
      g.drift(1.65,1.1,1,.102,.099,.102,brass,12);
      round(1.65,1.18,1,.019,.046,brass);
      box(3.73,1.41,.64,.45,.71,.08,walnut);
      for(const u of [3.62,3.83])for(const y of [1.36,1.65]){
        box(u,y,.707,.058,.052,.075,brass);
        box(u,y-.102,.73,.084,.154,.02,cream);
      }
      return;
    }
    if(kind==='tea'){
      teaRoom();
      return;
    }
    if(kind==='flowers'){
      for(let i=0;i<3;i++){
        const z=-3.87+i*2.79;
        for(let j=0;j<2;j++){
          const x=display*(4.31-j*.64),y=.96-j*.43;
          box(x,y/2,z,.62,y,2.53,j?walnut:oak);
          for(let k=0;k<4;k++)bouquet(x,y,z-.9+.6*k,i+j+k);
        }
        g.block(display*4,z,1.38,2.55,1.51);
      }
      readingSeat('day',side*2.4,2.61,0,1.16);
      diningTable(side*2.4,1.26);
      readingSeat('chair',side*2.4,.19,Math.PI);
      for(let j=0;j<3;j++){
        const x=side*(1.31+j),z=-3.97+.34*Math.sin(j);
        round(x,0,z,.3,.53,oak);bouquet(x,.53,z,j);g.post(x,z,.3,1.13);
      }
    }else if(kind==='books'){
      bookshop(side);
    }else{
      for(let i=0;i<4;i++)shelves(display*4.28,-3.32+i*1.83,side,i);
      if(kind==='bakery'){
        bakeryCounter(side);
        for(const z of [-2.69,1.71]){
          diningTable(side*2.45,z);
          for(const s of [-1,1])readingSeat('chair',side*2.45,z+s*1.29,s===1?0:Math.PI);
        }
        return;
      }else{
        readingSeat(kind==='toys'?'rock':'settee',side*2.62,2.66,-.24*side,1.22);
        coffeeTable(side*2.25,1.24);
        for(let i=0;i<3;i++){
          const x=side*(1.51+i*.87),z=-2.2+offset+i*.38;
          parcel(x,z,.76,i%2?green:red);
          g.block(x,z,.76,.76,.85);
        }
      }
    }
    // A low sales counter with a ribbed front, a till and a lit display.
    const x=display*2.17,z=offset;
    box(x,.49,z,.88,.98,4.09,kind==='books'?trim:theme);
    box(x,1.01,z,1.06,.1,4.21,kind==='flowers'?cream:oak);
    g.block(x,z,1.06,4.21,1.4);
    if(kind==='books'){
      // Card catalog drawers have label holders and small brass pulls.
      const rows=fixture==='library'?3:2,cols=rows===3?7:4;
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const y=.12+(i+.5)*.81/rows,v=z+((j+.5)/cols-.5)*3.94;
        box(x+side*.45,y,v,.037,.81/rows-.02,3.94/cols-.025,rows===3?fabric:oak);
        box(x+side*.476,y+.033,v,.019,.088,.185,brass);
        box(x+side*.487,y+.033,v,.008,.055,.146,wax);
        box(x+side*.495,y-.054,v,.052,.025,.139,brass);
      }
    }else{
      for(let i=-11;i<=11;i++)box(x+side*.45,.49,z+i*.17,.046,.89,.018,kind==='flowers'?oak:brass);
    }
    register(x,1.06,z+1.542,side);
    for(let i=0;i<5;i++){
      const v=z-1.76+i*.64;
      if(kind==='flowers')bouquet(x,1.06,v,i);
      else if(kind==='books'){
        if(i===1){pot(x,1.06,v,1.14);continue}
        for(let j=0;j<2+i%3;j++){
          const u=x+.019*j,y=1.099+j*.078;
          box(u,y,v,.43,.078,.33,[red,green,cream,slate][(i+j)%4]);
          box(u+side*.012,y,v,.427,.05,.31,wax);
        }
      }else candle(x,1.06,v,.71+.22*(i%3));
    }
  }

  function lounge(){
    // Coffee bar, two shelves of cakes and a chalkboard painted at load.
    const bar=-2.72;
    box(bar,.53,0,1.13,1.06,7.4,walnut);
    for(let j=-17;j<=17;j++)box(bar+.576,.54,j*.21,.04,.96,.184,j%2?oak:0xb37b49);
    for(const y of [.13,.92])box(bar+.61,y,0,.08,.042,7.4,brass);
    box(bar,1.08,0,1.31,.1,7.54,cream);
    g.block(bar,0,1.31,7.54,1.96);
    register(bar,1.13,.05,1);
    tongs(bar-.36,tray(bar-.36,1.13,1.16),1.16);
    tray(bar-.36,1.13,2.29,4);
    for(const z of [-3.21,-2.43]){
      const top=tray(bar+.227,1.13,z);
      mug(bar+.23,top,z+.151);pastry(bar+.23,top,z-.112,1);
    }
    for(const y of [1.14,1.48,1.83]){
      box(bar+.294,y,1.93,.62,.043,2.85,dark);
      box(bar+.615,y,1.93,.035,.034,2.89,brass);
      if(y>1.2)box(bar+.51,y-.031,1.93,.033,.016,2.72,0xffd38b,1);
      if(y<1.8)for(let k=0;k<7;k++)pastry(bar+.32,y+.022,.78+k*.38,(k+(y>1.3?1:0))%3);
    }
    for(const z of [.515,1.93,3.346])for(const x of [bar,bar+.58])box(x,1.5,z,.035,.73,.035,brass);
    // Handles, gauges and the drip tray face the staff aisle.
    box(bar+.106,1.46,-1.18,.42,.66,1.47,trim);
    box(bar-.12,1.68,-1.18,.77,.19,1.53,iron);
    box(bar-.175,1.165,-1.18,.73,.07,1.5,slate);
    for(let j=-7;j<=7;j++)box(bar+.321,1.364,-1.18+j*.082,.014,.151,.029,walnut);
    for(const y of [1.23,1.507,1.752])box(bar+.323,y,-1.18,.019,.019,1.401,brass);
    rod([bar+.315,1.622,-1.18],[bar+.345,1.622,-1.18],.094,brass,16);
    rod([bar+.345,1.622,-1.18],[bar+.351,1.622,-1.18],.094,cream,16,0);
    for(let j=0;j<3;j++)box(bar+.355,1.623,-1.222+j*.043,.012,.061,.015,oak);
    for(let i=-1;i<=1;i++){
      const z=-1.18+i*.45;
      rod([bar-.5,1.68,z],[bar-.57,1.68,z],.073,brass,12,.048);
      rod([bar-.57,1.68,z],[bar-.58,1.68,z],.048,cream,12,0,1);
      box(bar-.34,1.54,z,.068,.16,.06,brass);
      rod([bar-.34,1.51,z],[bar-.58,1.5,z+.11],.029,dark);
      mug(bar-.34,1.2,z);mug(bar+.08,1.79,z);
    }
    if(left< -5.12){
      box(-4.97,1.63,0,.17,3.26,8.84,walnut);
      g.block(-4.97,0,.17,8.84,3.26);
      box(-4.97,3.29,0,.24,.07,8.96,brass);
    }
    for(const z of [-3.24,3.24]){
      g.block(-4.67,z,.42,2.25,2.3);
      for(let j=0;j<2;j++){
        const y=1.42+j*.48;
        box(-4.67,y,z,.42,.057,2.25,walnut);
        for(let i=-3;i<=3;i++){
          const p=z+i*.29;
          round(-4.63,y+.03,p,.095,.29,i%2?green:red);
          round(-4.63,y+.32,p,.104,.043,brass);
          box(-4.53,y+.18,p,.016,.11,.128,cream);
        }
      }
    }
    box(-4.86,2.57,0,.12,1.54,3.95,brass);
    picture(-4.792,2.57,0,3.83,1.44,1,c=>{
      c.fillStyle='#143436';c.fillRect(0,0,1024,512);
      c.strokeStyle='#dcba80';c.lineWidth=3;c.strokeRect(14,14,996,484);
      c.fillStyle='#ffdda0';c.font='italic 63px Georgia';c.textAlign='center';
      c.fillText('Yukiakari   •   Café',512,103);
      c.font='24px Georgia';c.fillText('D E C E M B E R    /    W I N T E R   M E N U',512,154);
      for(const [i,item] of ['ホットココア','カフェラテ','ブレンド','いちごケーキ','チョコケーキ','チーズケーキ'].entries()){
        const x=i<3?67:551,y=229+i%3*77;
        c.textAlign='left';c.font='36px serif';c.fillStyle='#fff1d3';c.fillText(item,x,y);
        c.textAlign='right';c.font='italic 35px Georgia';c.fillText('¥ '+[500,480,400,620,580,550][i],x+394,y);
      }
    });
    g.panel(bar+.651,.58,2.04,2.05,.54,4,1,.94);
    g.panel(right-.17,2.02,.03,1.11,1.59,15,-1);
    for(const z of [-3.68,-.56,2.56]){
      if(z===-.56){
        for(const s of [-1,1])readingSeat('chair',3+s*1.29,z,-s*Math.PI/2);
        diningTable(3,z);
        continue;
      }
      readingSeat('settee',3,z+1.29,0,1.21);
      box(3,.76,z,1.83,.11,1.1,oak);
      box(3,.38,z,.37,.72,.43,dark);
      g.block(3,z,1.83,1.1,.82);
      box(3,.824,z,.35,.014,1.12,fabric);
      for(const s of [-1,1]){
        mug(3+s*.527,.815,z-.15);
        pastry(3+s*.527,.815,z+.204,s+1);
      }
      if(z<0)pot(3,.831,z-.22,.84);
      else{
        // French press: steel base, coffee level, plunger and loop handle.
        const u=3,v=z-.128;
        round(u,.831,v,.109,.023,iron);
        round(u,.854,v,.097,.167,0x532d20);
        round(u,1.021,v,.097,.081,0xafa597);
        round(u,1.102,v,.107,.028,iron);
        round(u,1.13,v,.012,.088,brass);
        round(u,1.218,v,.037,.028,walnut);
        for(const s of [-1,1])box(u+s*.086,.981,v+.055,.018,.259,.019,brass);
        for(const t of [.902,1.081])box(u+.141,t,v,.105,.024,.034,iron);
        box(u+.189,.991,v,.022,.202,.034,iron);
      }
      box(3,.055,z,.82,.11,.81,walnut);
    }
  }

  function sideboard(x,z){
    box(x,.423,z,.88,.846,2.24,walnut);
    box(x,.881,z,.96,.07,2.32,oak);
    g.block(x,z,.96,2.32,.916);
    const face=-Math.sign(x);
    for(let i=-1;i<=1;i++){
      const v=z+i*.724;
      box(x+face*.45,.439,v,.041,.713,.68,green);
      box(x+face*.485,.663,v,.055,.034,.226,brass);
    }
    const variant=(id+Math.round(Math.abs(z)*.37)+(face>0?1:0))%3;
    if(variant===0)bouquet(x,.916,z-.661,2);
    else if(kind==='bakery'||kind==='cafe'){
      const y=tray(x,.916,z-.63,variant+1);
      if(kind==='bakery')tongs(x,y,z-.63);
      else for(const v of [-.76,-.5])mug(x,y,z+v);
    }else{
      for(let j=0;j<3;j++){
        const y=.947+.062*j,v=z-.63+.018*j;
        box(x,y,v,.38,.062,.48,[red,green,oak][j]);
        box(x+.01*face,y,v,.378,.043,.473,wax);
      }
    }
    if(kind==='inn'){
      for(let i=0;i<4;i++)box(x,.971+i*.11,z+.431,.682,.106,.822,i%2?cream:wax);
    }else if(variant===2){
      for(const v of [z+.24,z+.79])for(let j=0;j<4;j++){
        round(x,.916+j*.036,v,.192,.031,cream);
        round(x,.947+j*.036,v,.192,.005,brass);
      }
    }else{
      for(const [j,v] of [z+.12,z+.51,z+.9].entries()){
        const height=[.261,.35,.294][j];
        round(x,.916,v,.129,height,[green,red,walnut][j]);
        round(x,.916+height,v,.137,.038,brass);
        box(x+face*.129,.916+height*.5,v,.018,.115,.137,wax);
      }
    }
  }
  function guestLounge(){
    if(depth<16)return;
    // Two quiet seating groups beyond the rooms. The rear window stays
    // accessible from the central hall without crossing a seating group.
    const z=(rear-5.31)/2;
    for(const s of [-1,1]){
      const wall=s<0?left:right,x=s*3.29;
      rug(x,z,4.08,4.72,s<0?red:green);
      coffeeTable(x,z);
      readingSeat('arm',x,z+1.61);
      readingSeat('arm',x,z-1.61,Math.PI);
      readingSeat('rock',x+s*1.75,z,-s*Math.PI/2);
      pendant(x,z,h);
      if(Math.abs(wall)>7.8){
        for(const v of [-2.89,z])sideboard(wall-s*.83,v);
        framedView(wall,2.19,Math.round(z/3)*3,2.16,-s,s<0?0:1);
        luggageRack(wall-s*.85,1.38,red);
      }
      for(const u of [1.86,4.47])readingSeat('arm',s*u,rear+1.78);
      const table=s*3.165,v=rear+1.61;
      round(table,0,v,.263,.054,walnut);
      round(table,.054,v,.043,.536,brass);
      round(table,.59,v,.451,.065,oak,20);
      g.post(table,v,.451,.657);
      mug(table-.206,.657,v+.067);
      box(table+.127,.676,v+.043,.231,.038,.31,green);
      box(table+.137,.676,v+.043,.219,.021,.306,wax);
      round(table,.657,v-.236,.09,.026,brass);
      round(table,.683,v-.236,.016,.369,brass);
      rod([table,.928,v-.236],[table,1.182,v-.236],.15,cream,12,.104,1);
      g.glow(table,.943,v-.236,0xffbc64,1.13,.18);
      pool(table,v-.236,1.36);
    }
  }
  function teaRoom(){
    const rows=Math.min(3,Math.max(1,Math.floor((depth-5.25)/5.4)));
    for(const s of [-1,1]){
      const wall=s<0?left:right;
      for(let i=0;i<rows;i++){
        const z=.42-i*5.46;
        teaBooth(s*2.86,z);
        teaScreen(s*2.86,z-2.64);
        if(Math.abs(wall)>7.8)sideboard(wall-s*.84,z);
        if(i>0)framedView(wall,2.26,Math.round(z/3)*3,1.86,-s,(i+(s>0?1:0))%3);
      }
      if(Math.abs(wall)>7.8){
        const x=s*5.81,z=rear+2.23;
        teaSetting(x,z,true);
        for(const dir of [-1,1])readingSeat('arm',x+dir*.567,z+1.29);
        pendant(x,z,h);
      }
    }
  }
  function diningPair(x,z){
    rug(x,z,2.63,3.71,fabric);
    diningTable(x,z);
    for(const dir of [-1,1])readingSeat('chair',x,z+dir*1.29,dir<0?Math.PI:0);
  }
  function diningRoom(){
    // Space occupied by each pair includes both chair backs. Stop short
    // of the Christmas tree and gifts, even in the shallowest branches.
    const rows=Math.min(4,Math.max(0,1+Math.floor((depth-17.96)/4.66)));
    for(let i=0;i<rows;i++)for(const s of [-1,1])diningPair(s*2.86,-7.22-i*4.66);
    for(const s of [-1,1]){
      const wall=s<0?left:right,span=Math.abs(wall);
      if(span<8.1)continue;
      const x=s*(5+(span-5)*.48),count=Math.max(1,Math.floor(inside/5.34));
      for(let k=0;k<count;k++){
        const z=front-(k+.5)*inside/count;
        const panelZ=Math.round(z/3)*3;
        if(panelZ<=-6&&panelZ>rear+1.62&&k%2===1)
          framedView(wall,2.25,panelZ,2.16,-s,(id+k+(s>0?1:0))%3);
        if(kind==='bakery'&&k%2===0){
          for(const v of [z-.94,z+.94])shelves(x,v,-s,k);
        }else if(g.seats.length<=28)diningPair(x,z);
        else sideboard(x,z);
        pendant(x,z,h);
        if(span>11&&k%2===1)sideboard(wall-s*.83,z);
      }
    }
  }
  function apartment(){
    // Recessed firebox and a stone hearth against the west wall.
    const z=-1.9;
    box(-4.72,1.76,z,.56,3.5,2.42,0x8b5141);
    for(let row=0;row<14;row++){
      const y=.13+row*.25;
      for(let j=-2;j<=2;j++){
        const u=j*.47+(row%2?.081:-.081);
        box(-4.402,y,z+u,.085,.222,.454,[0xac6a52,0x985344,0x8d4e3d][(j+row+3)%3]);
      }
    }
    g.block(-4.49,z,1.13,2.87,1.5);
    box(-4.4,.09,z,1.22,.18,2.85,slate);
    box(-4.33,.67,z,.13,1.08,1.95,0x20151e);
    for(const sign of [-1,1]){
      box(-4.21,.71,z+sign*1.09,.35,1.35,.37,0xb89e88);
      box(-4.21,1.23,z+sign*1.09,.41,.11,.49,brass);
      box(-4.21,.23,z+sign*1.09,.44,.31,.49,walnut);
    }
    box(-4.23,1.39,z,.86,.19,2.97,walnut);
    box(-4.23,1.52,z,.92,.08,3.04,oak);
    for(let j=-2;j<=2;j++){
      rod([-4.15,.24,z+j*.31-.17],[-3.99,.33,z+j*.31+.27],.115,walnut,9);
      rod([-3.984,.27,z+j*.31-.17],[-4.111,.36,z+j*.31+.22],.078,0x412027,7);
      g.point(-4.02,.31,z+j*.31,0xff6619,.12,.86);
      for(let k=0;k<3;k++)g.point(-4.09+k*.046,.26,z+j*.31+k*.04,0xff912e,.26,-.45-j*.08-k*.18);
    }
    // Flame material on a recessed plane, with the logs in front.
    g.face([-4.198,.28,z-.94],[-4.198,1.17,z-.94],[-4.198,1.17,z+.94],[-4.198,.28,z+.94],white,-6);
    g.glow(-3.91,.56,z,0xff8839,3.26,.38);
    greenery(t=>[-4.25,2.46+.49*Math.sin(t*tau),z+.49*Math.cos(t*tau)],35);
    for(const sign of [-1,1])rod([-4.22,2.01,z],[-4.22,1.84,z+.13*sign],.073,red,5,.096);
    for(const sign of [-1,1]){
      for(let j=0;j<3;j++)candle(-4.05,1.57,z+sign*(.68+j*.22),.76+j*.27);
    }
    // A little lamp, a notebook and a seat facing the falling snow.
    box(-1.96,.78,-4.89,2.53,.115,.84,walnut);
    g.block(-1.96,-4.89,2.53,.84,.85);
    for(const x of [-3.03,-.89])for(const v of [-5.24,-4.58])box(x,.38,v,.077,.77,.077,brass);
    for(const u of [-2.43,-1.47])readingSeat('arm',u,-3.62,0,.96);
    round(-2.87,.84,-4.86,.18,.04,brass);
    round(-2.87,.87,-4.86,.026,.59,brass);
    rod([-2.87,1.29,-4.86],[-2.87,1.64,-4.86],.26,0xffce82,16,.136,1);
    g.point(-2.87,1.29,-4.86,0xffbd69,.153,1.27);
    mug(-1.14,.84,-4.86);
    for(const s of [-1,1]){
      box(-1.98+s*.168,.856,-4.79,.321,.03,.409,wax);
      for(let j=-3;j<=3;j++)box(-1.98+s*.168,.875,-4.79+j*.04,.19+.027*Math.cos(j*4),.003,.008,walnut);
    }
    // Framed winter landscape over the reading chair.
    box(left+.125,2.11,-4.37,.093,1.08,2.06,brass);
    picture(left+.18,2.11,-4.37,1.96,.98,1,c=>{
      const sky=c.createLinearGradient(0,0,0,512);
      sky.addColorStop(0,'#172345');sky.addColorStop(1,'#7faed1');
      c.fillStyle=sky;c.fillRect(0,0,1024,512);
      c.fillStyle='#ffdf99';c.beginPath();c.arc(714,133,63,0,tau);c.fill();
      for(let j=0;j<3;j++){
        for(let i=0;i<1024;i+=3){
          const top=289+72*j+48*Math.cos(.009*i+j*3)+25*Math.sin(i*.016+j);
          c.fillStyle=['#526790','#355578','#d8efff'][j];c.fillRect(i,top,3,512);
          if(j===2&&i%27===0){
            c.fillStyle='#192f48';const height=38+113*Math.abs(Math.cos(18*i));
            c.beginPath();c.moveTo(i-21,top);c.lineTo(i,top-height);c.lineTo(i+21,top);c.fill();
          }
        }
      }
      c.fillStyle='#fff';for(let i=0;i<230;i++)c.fillRect(i*449%1024,i*173%409,3,3);
    });
    if(levels){lobby();return}
    readingSeat('sofa',-1.35,1.55,0,1.32);
    coffeeTable(-1.35,-.06);
    for(const z of [-1.72,.15,2.02]){
      if(!place('book',4.44,0,z,-Math.PI/2,1.22))box(4.53,1.34,z,.83,2.68,1.8,dark);
    }
    // The shelf contents sit in front of the carved frames.
    // Remove the continuous backing when an imported shelf is present.
    if(!assets?.items.book)box(4.53,1.34,.15,.83,2.68,4.45,dark);
    g.block(4.53,.15,.85,4.5,2.7);
    for(let i=0;i<5;i++){
      const y=.17+.51*i;
      box(4.47,y,.15,.93,.066,4.39,oak);
      for(let j=0;j<28;j++){
        const p=j*.15-1.88,height=.366+.07*Math.sin(j*4+i);
        box(4.17,y+.034+height/2,p,.37,height,.14,[green,red,cream,oak,slate][(j+i*3)%5]);
        if(j%3)box(3.977,y+.12,p,.015,.034,.12,brass);
      }
    }
  }
  function pendant(x,z,ceiling=2.91){
    rod([x,2.44,z],[x,ceiling,z],.018,brass);
    rod([x,2.25,z],[x,2.53,z],.34,oak,14,.16);
    round(x,2.215,z,.29,.045,cream,14);
    g.point(x,2.19,z,0xffce88,.122,1.1);
    g.glow(x,2.17,z,0xffb25f,2.36,.21);
    pool(x,z);
  }
  function writingDesk(x,z){
    box(x,.77,z,2.12,.1,.89,walnut);
    g.block(x,z,2.12,.89,.82);
    for(const s of [-1,1])for(const t of [-1,1])box(x+s*.93,.36,z+t*.33,.085,.72,.085,oak);
    for(const s of [-1,1]){
      box(x+s*.137,.839,z+.11,.266,.038,.35,wax);
      for(let j=-2;j<=2;j++)box(x+s*.137,.86,z+.11+j*.046,.165,.004,.009,walnut);
    }
    round(x-.78,.82,z-.16,.13,.024,brass);
    round(x-.78,.844,z-.16,.018,.46,brass);
    rod([x-.78,1.19,z-.16],[x-.78,1.42,z-.16],.207,green,14,.091);
    g.point(x-.78,1.17,z-.16,0xffcb78,.124,1.14);
    pool(x-.78,z-.16,1.5);
    mug(x+.73,.82,z+.06);
    readingSeat('arm',x,z+1.24,0,.94);
  }
  function readingCorner(x,z,angle){
    readingSeat('arm',x,z,angle);
    // The lamp sits behind the book, within reach of the left armrest.
    const u=x-.89;
    box(u,.29,z,.72,.58,.74,walnut);
    box(u,.598,z,.76,.036,.78,oak);
    g.block(u,z,.76,.78,.616);
    round(u-.116,.616,z+.176,.12,.033,brass);
    round(u-.116,.649,z+.176,.021,.57,brass);
    rod([u-.116,1.07,z+.176],[u-.116,1.36,z+.176],.213,cream,14,.131,1);
    g.glow(u-.116,1.06,z+.176,0xffbe66,1.45,.24);
    pool(u-.116,z+.176,1.55);
    box(u+.082,.645,z-.128,.37,.058,.29,green);
    box(u+.093,.644,z-.128,.36,.04,.281,wax);
    box(u+.1,.678,z-.128,.34,.009,.26,red);
    box(u+.151,.686,z-.152,.023,.009,.316,brass);
  }
  function lobby(){
    // Back the freestanding hearth with a double-sided masonry spine.
    box(-4.98,1.77,-1.9,.35,3.54,4.05,0x724939);
    g.block(-4.98,-1.9,.35,4.05,3.54);
    rug(-2.22,-1.16,3.84,3.86);
    readingSeat('sofa',-.87,-1.43,-Math.PI/2,1.24);
    coffeeTable(-2.43,-1.33);
    readingSeat('arm',-2.83,.47,0);
    // Concierge desk with a return, a lamp and a bank of brass letter boxes.
    box(3.55,.52,-.34,3.76,1.04,.86,walnut);
    box(3.55,1.08,-.34,3.91,.085,1.04,oak);
    g.block(3.55,-.34,3.91,1.04,1.13);
    for(let i=0;i<23;i++)box(1.79+i*.16,.52,.103,.084,.92,.042,oak);
    box(5.11,.56,-1.34,.66,1.12,1.35,walnut);
    g.block(5.11,-1.34,.66,1.35,1.12);
    bouquet(4.78,1.123,-.31,2);
    pendant(3.58,-.48,h);
    box(3.22,1.142,-.29,.57,.038,.39,cream);
    round(2.21,1.123,-.22,.14,.055,dark);
    rod([2.21,1.18,-.22],[2.21,1.29,-.22],.125,brass,12,.041);
    round(2.21,1.29,-.22,.037,.034,brass);
    box(3.6,1.31,-3.58,4.13,2.62,.42,walnut);
    g.block(3.6,-3.58,4.13,.42,2.62);
    for(let i=-4;i<=4;i++)for(let j=0;j<5;j++){
      const x=3.6+i*.43,y=.67+j*.387;
      box(x,y,-3.34,.4,.352,.068,green);
      box(x,y+.067,-3.299,.257,.05,.017,brass);
      box(x,y+.066,-3.286,.211,.019,.01,dark);
      box(x,y-.067,-3.3,.134,.053,.021,cream);
    }
    // Window seats and a separate library on the quiet side of the lobby.
    for(const x of [-11.5,-8.3])readingSeat('arm',x,3.62,Math.PI);
    for(const z of [-7,-9.25,-11.5,-13.75,-16])shelves(left+.52,z,1,1);
    for(const x of [-10.65,-7.68]){writingDesk(x,-10.45);pendant(x,-10,h)}
    rug(-9,-15.66,6,4.41,green);
    readingSeat('sofa',-9,-17.13,Math.PI,1.3);
    coffeeTable(-9,-15.5);
    for(const side of [-1,1])readingSeat('arm',-9+side*1.95,-15.5,-side*Math.PI/2);
    pendant(-9,-15.5,h);
    // A communal table, away from the clear entrance-to-stair route.
    rug(6.8,-12.54,5.56,6.73);
    familyTable(6.8,-12.54,h);
    for(const z of [-9,-12.54,-16]){
      box(right-.69,.41,z,.84,.82,2.1,oak);g.block(right-.69,z,.84,2.1,.82);
      bouquet(right-.69,.82,z,1);
    }
    for(const x of [-3.4,.17])readingSeat('arm',x,rear+1.56,0);
  }
  function familyTable(x,z,ceiling){
    box(x,.769,z,1.45,.102,3.06,oak);
    g.block(x,z,1.45,3.06,.82);
    box(x,.825,z,.42,.01,3.08,red);
    for(const s of [-1,1])for(const t of [-1,1]){
      box(x+s*.61,.36,z+t*1.38,.112,.72,.112,walnut);
      readingSeat('arm',x+s*1.53,z+t*.79,-s*Math.PI/2,.94);
      round(x+s*.443,.821,z+t*.79,.184,.021,wax,16);
      mug(x+s*.366,.822,z+t*1.13);
    }
    bouquet(x,.831,z,1);pendant(x,z,ceiling);
  }
  function sanctuary(){
    for(const z of [-4.5,-1.5,1.5,4.5]){
      // Ribbed timber vaults, gold keystones and column capitals.
      for(const side of [-1,1]){
        const arch=t=>[side*4.75*Math.cos(t),3.75+3.09*Math.sin(t),z];
        box(side*4.75,1.89,z,.29,3.78,.37,walnut);
        for(const y of [.41,3.56,3.75])box(side*4.75,y,z,.45,.127,.47,brass);
        for(let j=0;j<16;j++){
          const a=arch(j*Math.PI/32),b=arch((j+1)*Math.PI/32);
          rod(a,b,.15,walnut,8);
          rod([a[0],a[1]-.1,z+.105],[b[0],b[1]-.1,z+.105],.032,brass);
        }
      }
      box(0,6.74,z,.36,.42,.48,brass);
    }
    g.panel(0,5.61,-5.82,1.85,1.85,10,0,1.25);
    for(let j=0;j<32;j++){
      const ring=i=>[.96*Math.sin(i*tau/32),5.61+.96*Math.cos(i*tau/32),-5.79];
      rod(ring(j),ring(j+1),.052,brass);
    }
    for(const side of [-1,1]){
      const x=side*2.26;
      box(x,.18,-4.61,1.59,.23,2.28,walnut);
      round(x,.3,-4.12,.32,.09,brass);
      round(x,.39,-4.12,.064,.91,brass);
      for(let i=-2;i<=2;i++){
        const y=1.63-.153*Math.abs(i),u=x+i*.246;
        rod([x,1.08,-4.12],[u,y-.09,-4.12],.032,brass,7);
        round(u,y-.1,-4.12,.043,.1,brass);candle(u,y,-4.12,1.17);
      }
      greenery(t=>[side*(1.49+2.83*t),2.89-.49*Math.sin(Math.PI*t),-5.72],25);
      for(let i=0;i<4;i++){
        const z=-1.79+i*1.28;
        benchSeat(side*2.7,z,2.86,oak);
        for(const end of [-1,1]){
          const u=side*2.7+end*1.41;
          box(u,.44,z,.095,.84,.81,walnut);
          box(u,.86,z,.124,.044,.83,brass);
        }
        box(side*2.7,.63,z+.46,2.62,.06,.21,walnut);
        for(let j=-1;j<=1;j++){
          const p=side*2.7+j*.61;
          box(p,.75,z+.45,.26,.19,.06,j===0?green:red);
          box(p,.75,z+.487,.026,.115,.014,brass);
          box(p,.768,z+.487,.086,.023,.014,brass);
        }
      }
    }
    for(let j=-2;j<=2;j++){
      box(j*.5,.77,-3.827,.41,.72,.055,walnut);
      box(j*.5,.77,-3.79,.34,.62,.024,0xca904b);
    }
    box(0,.76,-3.765,.083,.51,.036,wax,1);
    box(0,.842,-3.765,.307,.075,.039,wax,1);
  }

  // The nave has its own metre-scale plan. Seats and props retain the
  // same dimensions as elsewhere in town, even in the high vaulted bays.
  function cathedralHall(){
    g.bounds={maxX:8.58,far:-25.56};
    box(0,-.077,-10,18.3,.15,32.1,0xb7a392);
    for(let i=-8;i<=8;i++)box(i,.001,-10,.017,.003,32,0x615046);
    for(let i=-26;i<=6;i++)box(0,.001,i,18,.003,.016,0x746154);
    rug(0,-9,2.64,29.87);
    for(const s of [-1,1]){
      box(s*9.16,4.1,-10,.32,8.2,32.4,cream);
      box(s*7,7.48,-10,4,.29,32,walnut);
      box(s*8.95,.61,-10,.22,1.22,32,walnut);
      box(s*8.84,1.26,-10,.14,.09,32,brass);
      for(let i=0;i<8;i++){
        const z=3.97-i*4;
        g.panel(s*8.96,4.24,z,2.14,5.18,9,-s,1.32);
        for(const side of [-1,1])box(s*8.86,4.15,z+side*1.15,.24,5.6,.19,oak);
        box(s*8.85,1.58,z,.34,.18,2.6,brass);
        g.glow(s*8.55,3.76,z,0x93caff,4.6,.18);
        const x=s*5.36;
        g.post(x,z,.42,7);
        round(x,0,z,.43,.46,walnut);
        round(x,.46,z,.29,5.05,0xecd1af);
        for(const y of [.47,.69,5.1,5.36])round(x,y,z,.36,.12,brass);
        for(let k=0;k<12;k++){
          const a=k*Math.PI/24,b=(k+1)*Math.PI/24;
          const arch=t=>[x*Math.cos(t),5.43+5.47*Math.sin(t),z];
          rod(arch(a),arch(b),.167,walnut);
          const low=t=>[s*8.8,4.92+2.1*Math.sin(t),z+1.15*Math.cos(t)];
          rod(low(a),low(b),.096,brass);
          const rib=t=>[x,5.31+1.76*Math.sin(t),z+2*Math.cos(t)];
          rod(rib(a),rib(b),.144,oak);
          rod(rib(Math.PI-a),rib(Math.PI-b),.144,oak);
        }
        box(x,7.21,z,.54,.57,4.04,walnut);
        box(x,7.02,z,.58,.085,4.05,brass);
        if(i%2===0)wreath(x-s*.29,2.54,z+.18,.4);
      }
      for(let i=0;i<8;i++){
        const z=2.13-i*2.84-(i>=4?1.27:0);
        benchSeat(s*3.07,z,3.05,oak);
        for(const end of [-1,1]){
          box(s*3.07+end*1.5,.47,z,.128,.93,.81,walnut);
          box(s*3.07+end*1.5,.96,z,.142,.048,.86,brass);
        }
        box(s*3.07,.63,z+.46,2.85,.062,.19,walnut);
        for(let k=-1;k<=1;k++)box(s*3.07+k*.79,.78,z+.44,.25,.22,.065,k?green:red);
      }
      for(let j=0;j<12;j++){
        const arch=t=>[s*5.4*Math.cos(t),5.44+5.63*Math.sin(t)];
        const [a,b]=arch(j*Math.PI/24),[c,d]=arch((j+1)*Math.PI/24);
        g.face([a,b,-26],[a,b,6],[c,d,6],[c,d,-26],j%2?0x846455:0x926b56,0,[-s*.45,-.6,0]);
        rod([a,b,-26],[a,b,6],.042,brass);
      }
      for(let j=0;j<4;j++){
        const x=s*(2.62+j*1.64);
        g.panel(x,3.71,-25.85,1.34,5.74,9,0,1.26);
        box(x-.74,3.82,-25.78,.134,6.69,.2,walnut);
      }
      greenery(t=>[s*(1.4+6.8*t),6.8-1.09*Math.sin(Math.PI*t),-25.36],52);
      place('arm',3.72*s,0,-23.6,-s*.65,1.1);
      for(let i=0;i<6;i++)candle(s*(1.85+i*.31),.32,-22.26,1.22+Math.abs(i-2.5)*.65);
    }
    for(const z of [2,-6,-14,-22]){
      rod([0,10.86,z],[0,5.82,z],.043,brass);
      for(let i=0;i<12;i++){
        const p=j=>[1.37*Math.cos(j*tau/12),5.3,z+1.37*Math.sin(j*tau/12)];
        rod(p(i),p(i+1),.057,brass);
        if(i%3===0)rod([0,6.37,z],p(i),.026,brass);
        const [x,y,v]=p(i);
        candle(x,y,v,.95);
      }
      star(g,0,4.94,z,.43);
      g.glow(0,5.22,z,0xffbc64,6,.27);
    }
    box(0,5.6,-26.14,18.3,11.2,.28,0x814b40);
    g.panel(0,8.24,-25.84,4.48,4.48,10,0,1.36);
    box(0,.15,-23.67,10.37,.31,4.55,oak);
    box(0,.79,-22.94,3.02,1.04,1.14,walnut);
    box(0,1.34,-22.94,3.26,.11,1.33,cream);
    for(const x of [-1.26,-.98,.98,1.26])candle(x,1.41,-22.94,1.12);
    box(0,3.42,-25.47,.17,4.83,.2,brass,1);
    box(0,4.31,-25.47,2.33,.17,.2,brass,1);
    g.block(0,-23.67,10.37,4.55,1.42);
  }

  // The street facade is also the inside face. Keep the view through the
  // entrance clear and hang the decorations from the first ceiling beam.
  if(church){
    g.panel(0,5.36,5.3,2.58,2.58,10,0,1.09);
    const pipes=3.14;
    for(const side of [-1,1]){
      for(let j=0;j<12;j++){
        const u=side*(1.85+.23*j),top=5.81-1.77*Math.sin(j*.241);
        rod([u,1.63,pipes],[u,top,pipes],.097,brass,10);
        box(u,top-.18,pipes-.1,.135,.054,.015,walnut);
        box(u,1.96,pipes-.1,.11,.24,.017,walnut);
      }
      box(side*3.14,1.37,pipes,2.98,.61,.46,walnut);
      box(side*3.14,1.68,pipes-.05,3.04,.079,.61,brass);
      g.block(side*3.14,pipes,3,.62,1.68);
    }
  }else{
    for(const side of [-1,1]){
      const x=side*3.13;
      box(x,.64,4.9,2.14,.088,.41,oak);
      for(const sign of [-1,1]){
        box(x+sign*.93,.3,4.9,.08,.6,.33,walnut);
        candle(x+sign*.75,.69,4.9,.86);
      }
      parcel(x,4.9,.37,side>0?red:green,.684);
      g.block(x,4.9,2.14,.41,.68);
    }
  }
  if(cathedral)cathedralHall();
  else if(church){
    rug(0,0,1.82,11.7);
    for(const side of [-1,1]){
      for(let j=0;j<12;j++){
        const angle=j*Math.PI/24;
        box(side*(4.66-.17*j),5.97+.8*Math.sin(angle),-5.91,.21,2.1-1.6*Math.sin(angle),.27,oak);
      }
      box(side*4.38,2.6,-5.93,1.25,5.2,.24,oak);
      g.panel(side*4.38,2.8,-5.79,1.04,4.42,9,0,1.12);
    }
    sanctuary();
    for(const sign of [-1,1])place('arm',3.46*sign,0,-3.69,sign*-.61,1.14);
    if(kind==='clock')g.panel(0,5.61,-5.73,1.81,1.81,8,0,1.14);
    box(0,.13,-4.88,6.54,.25,2.1,oak);
    box(0,.74,-4.32,2.8,.96,.71,0xc69257);
    box(0,1.24,-4.32,3,.09,.9,brass);
    g.block(0,-4.89,6.54,2.16,1.35);
    box(0,2.98,-5.56,.14,3.62,.13,brass,1);
    box(0,3.64,-5.56,1.89,.13,.13,brass,1);
    for(const x of [-1.21,-.88,.88,1.21]){
      box(x,1.52,-4.27,.085,.49,.085,cream,1);
      g.point(x,1.82,-4.27,0xffc474,.089,1.5);
    }
  }else{
    if(!levels&&!['tea','bakery','flowers'].includes(kind))rug(0,0,5.42,6.2,fabric);
    if(cafe)lounge();
    else if(kind==='home')apartment();
    else shop();
    // Keep the central aisle clear between the counter and the back window.
    if(cafe||kind==='bakery')diningRoom();
    if(kind==='inn')guestLounge();
    const retail=['flowers','toys','gifts'].includes(kind);
    const bays=retail?Math.min(5,Math.floor((depth-12)/4)):0;
    for(let i=0;i<bays;i++){
      const z=-6-(i+.5)*(depth-12)/bays;
      for(const s of [-1,1]){
        const x=s*2.86;
        if(i===bays-1)readingSeat(kind==='toys'?'rock':kind==='flowers'?'chair':'settee',x,z,-s*Math.PI/2);
        else retailIsland(x,z,i);
      }
    }
    // Furnish wider wings in metre-sized groups, keeping cross aisles open.
    for(const sign of [-1,1]){
      const wall=sign<0?left:right,extra=Math.abs(wall)-5;
      if(retail&&extra>2.8){
        const count=Math.max(1,Math.floor(inside/5));
        for(let k=0;k<count;k++){
          const x=wall-sign*extra*.48,z=front-(k+.5)*inside/count;
          if(k===0)readingSeat(kind==='flowers'?'chair':kind==='toys'?'rock':'settee',x,z,-sign*Math.PI/2);
          else retailIsland(x,z,k);
          pendant(x,z,h);
        }
      }
      if(['tea','flowers','cafe','bakery'].includes(kind))continue;
      for(let j=0;j<9;j++){
        const u=wall-sign*(.09+j*.116);
        rod([u,.08,rear+.28],[u,3.3,rear+.28],.084,j%2?fabric:tone(fabric,.7),7,.078);
      }
      box(wall-sign*.55,1.38,rear+.39,1.14,.109,.052,brass);
    }
    if(cafe||kind==='flowers'){
      // Planters rest directly on the deep window sill.
      for(let i=1;i<width/2-1;i++){
        const u=left+.85+i*1.91;
        if(i%2===0||kind==='flowers')pot(u,.612,rear+.183,.83+i%3*.11);
      }
    }else if(kind==='tea'||kind==='bakery'){
      // Slatted blinds stop above eye level.
      for(let j=0;j<6;j++)box(mid,3.14-j*.075,rear+.21,width-.24,.039,.112,j%2?oak:trim);
    }else if(kind!=='books'){
      greenery(t=>[mid+(t-.5)*(width-.75),3.19-.38*Math.abs(Math.sin(t*3*Math.PI)),rear+.36],87);
    }
    if(['toys','gifts','inn'].includes(kind))for(const u of [-3,-1.53,0,1.53,3]){
      const y=2.36+.18*Math.cos(3*u);
      box(u,(y+3.21)/2,rear+.43,.011,3.21-y,.011,brass);
      star(g,u,y,rear+.43,.166);
    }
    if(['gifts','toys','inn','home'].includes(kind)||cafe&&id%3===1)holidayTree();
  }
  function holidayTree(){
    const x=cafe?-4:kind==='home'?3.61:kind==='inn'?3.59:kind==='tea'?3.64:0,z=kind==='inn'?3.22:rear+1.49;
    g.post(x,z,.86,2.96);
    box(x,.33,z,.33,.66,.33,oak);
    for(let i=0;i<6;i++)g.rod([x,.42+i*.36,z],[x,1.51+i*.31,z],.95-i*.125,green,16,.03);
    for(let j=0;j<106;j++){
      const r=.91-j*.0077;
      g.point(x+r*Math.sin(j*.49),.56+j*.022,z+r*Math.cos(j*.49),j%4?0xffcd79:0xff5859,.052,1.17);
    }
    star(g,x,3.04,z,.22);
    if(!preview)for(let j=0;j<32;j++){
      const a=j*2.4,y=.66+j*.062,r=.91-j*.021;
      bauble(g,x+Math.cos(a)*r,y,z+Math.sin(a)*r,.073,[red,brass,cream][j%3]);
    }
    const dir=cafe?1:-1;
    const spread=cafe||['inn','tea','bakery'].includes(kind);
    parcel(x+dir*(spread?.84:.75),z+(spread?.886:.77),.49,red);
    parcel(x+dir*(spread?1.43:1.29),z+.56,.51,green);
    parcel(x+dir*(spread?.33:.53),z+1.12,.31,cream);
  }
  if(levels&&!preview)buildTower();
  function buildTower(){
    const {left:a,right:b,split:m,start:s,turn:t,end:e}=stairs;
    const top=levels.at(-1)+3.04;
    const tower=g.tower={stairs,levels,ground:g.data.n/12,doors:[]};
    const height=top/2;
    const wallColor=0xc19a78;
    for(const x of [a,b]){
      box(x,height,(e+s)/2,.16,top,s-e,wallColor);
      box(x,1.74,s,.21,3.48,.2,walnut);
    }
    box(m,height,e,b-a,top,.19,wallColor);
    box(m,height,(s+t)/2,.135,top,s-t,walnut);
    box(mid,top,halfway,width,.12,inside,cream);
    function barriers(){
      for(const x of [a,b])g.block(x,(e+s)/2,.16,s-e,top);
      g.block(m,e,b-a,.19,top);
      g.block(m,(s+t)/2,.135,s-t,top);
    }
    barriers();
    g.block(a-.69,s-.06,1.27,.18,2.8);
    const accents=[0x3d635e,0x994856,0x43537a];
    function number(x,y,z,value){
      const text=String(value);
      box(x,y,z,1.04,.73,.063,walnut);
      for(let i=0;i<text.length;i++){
        const u=x+(i-(text.length-1)/2)*.33;
        drawDigit(text[i],(dx,dy)=>box(u+dx*.119,y+dy*.111,z+.037,dx?.033:.23,dx?.204:.034,.018,0xffce78,1));
      }
    }
    for(let i=0;i<levels.length;i++){
      const base=levels[i],next=levels[i+1],accent=accents[i%3];
      const ceiling=next||top,h=ceiling-base;
      if(i){
        slab(base-.115,.23,i%2?0xac7856:0x986846);
        for(const x of [left,right])box(x,base+h/2,halfway,.17,h,inside,wallColor);
        box(mid,base+h/2,rear+.1,width,h,.2,accent);
        box(mid,base+.31,front-.07,width,.62,.14,walnut);
        box(mid,base+.62,front-.12,width,.065,.23,oak);
        box(mid,base+h-.24,front-.08,width,.48,.18,cream);
          const bay=width/10;
          for(let j=0;j<=10;j++){
            const x=left+j*bay;
            box(x,base+h/2,front-.07,.135,h,.16,iron);
            if(j<10)box(x+bay/2,base+2.12,front-.08,bay,.045,.12,brass);
        }
        // Each landing has its own runner and a lit floor number.
        box(1.4,base+.011,1.99,18.95,.021,1.16,accent);
        for(const v of [1.5,2.48])box(1.4,base+.024,v,18.95,.005,.027,brass);
        for(const x of [-10.1,-3.3,3.45,8.46]){
          box(x,base+2.8,2.29,.86,.12,.51,brass);
          box(x,base+2.72,2.29,.76,.052,.46,cream,1);
          g.glow(x,base+2.66,2.29,0xffba57,2,.24);
        }
      }
      number(a-.69,base+1.73,s+.08,i+1);
      box(a-.69,base+1.4,s-.06,1.27,2.8,.18,accent);
      if(i===0||!next){
        const x=m+(i===0?1.2:-1.2);
        box(x,base+.52,s,2.4,1.04,.12,walnut);
        box(x,base+1.05,s,2.4,.06,.15,brass);
      }
      if(!next)break;
      const rise=h/2,count=Math.ceil(rise/.18),run=(s-t)/count;
      box(m,base+rise-.1,(e+t)/2,b-a,.2,t-e,oak);
      box(m,base+rise+1.95,e+.13,1.08,.15,.08,cream,1);
      g.glow(m,base+rise+1.94,e+.23,0xffc474,2.12,.29);
      number(m,base+rise+1.37,e+.14,i+2);
      for(const side of [-1,1]){
        const x=m+side*1.2;
        const y=v=>base+rise*(1+side*v);
        for(let j=0;j<count;j++){
          const z=t+run*(j+.5),surface=y((j+.5)/count);
          box(x,surface-.135,z,2.39,.27,run+.001,oak);
          box(x,surface+.006,z,1.62,.012,run,accent);
          box(x,surface+.007,z-side*run*.44,2.35,.014,.036,brass);
          if(j%3===1)g.point(m+side*.12,surface+.21,z,0xffc279,.09,1);
        }
        for(const u of [m+side*.16,m+side*2.24]){
          rod([u,y(0)+.92,t],[u,y(1)+.92,s],.042,brass,8);
          for(let k=0;k<=6;k++)box(u,y(k/6)+.44,t+(s-t)*k/6,.041,.96,.041,walnut);
        }
      }
    }
    // Build the shared rooms once, then append just the furniture that varies.
    // Each range has its own seats and collision bounds, in local coordinates.
    const saved={seats:g.seats,obstacles:g.obstacles,beds:g.beds};
    function section(build,common){
      const range={mesh:g.data.n/12,light:g.lights.n/8};
      const shared=lamps;
      if(common)lightPlans.push(lamps=shared.slice());
      for(const key of ['seats','obstacles','beds'])g[key]=range[key]=common?common[key].slice():[];
      build();
      lamps=shared;
      range.meshEnd=g.data.n/12;range.lightEnd=g.lights.n/8;
      return range;
    }
    function wall(x,z,w,d){
      box(x,1.46,z,w,2.92,d,0xd4b491);
      box(x,.085,z,w+.034,.17,d+.034,walnut);
      box(x,2.83,z,w+.044,.126,d+.044,oak);
      g.block(x,z,w,d,2.92);
    }
    const along=(x,lo,hi)=>wall(x,(lo+hi)/2,.16,hi-lo);
    const across=(z,lo,hi)=>wall((lo+hi)/2,z,hi-lo,.16);
    function doorway(x,z,side,finish){
      for(const n of [-1,1])box(x+(side?0:n*.885),1.14,z+(side?n*.885:0),side?.25:.094,2.28,side?.094:.25,walnut);
      box(x,2.58,z,side?.16:1.8,.68,side?1.8:.16,0xd4b491);
      box(x,2.23,z,side?.25:1.94,.11,side?1.94:.25,oak);
      if(!finish)return;
      // Two leaves retract inside the wall. The signed second texture
      // coordinate selects the door and direction on untextured timber.
      const slot=tower.doors.push({x,z,side});
      const strip=(u,y,v,w,h,d,color)=>box(x+(side?v:u),y,z+(side?u:v),side?d:w,h,side?w:d,color);
      strip(0,.012,0,1.72,.024,.19,brass);
      strip(0,2.16,0,1.72,.038,.096,iron);
      for(const dir of [-1,1]){
        const start=g.data.n,u=dir*.43;
        strip(u,1.09,0,.858,2.14,.052,walnut);
        for(const face of [-1,1]){
          for(const [y,h] of [[.47,.68],[1.49,1.14]]){
            strip(u,y,.03*face,.704,h,.012,oak);
            strip(u,y,.038*face,.652,h-.058,.009,finish);
          }
          strip(u,.86,.032*face,.708,.018,.012,brass);
          strip(.123*dir,1.12,.045*face,.076,.277,.014,brass);
          strip(.123*dir,1.12,.054*face,.044,.228,.007,dark);
        }
        for(let j=start+10;j<g.data.n;j+=12){
          g.data.data[j-1]=side?1:0;
          g.data.data[j]=dir*(slot+1);
        }
      }
    }
    function cabinet(x,z,w,height,d,color=green){
      box(x,height/2,z,w,height,d,walnut);
      g.block(x,z,w,d,height);
      const count=Math.max(2,Math.round(w/.64)),span=w/count;
      for(let i=0;i<count;i++){
        const u=x+(i+.5-count/2)*span;
        box(u,height*.51,z+d/2,span-.025,height-.093,.052,color);
        box(u+span*(i%2?-.32:.32),height*.54,z+d/2+.059,.025,Math.min(.27,height*.19),.074,brass);
      }
      box(x,height+.025,z,w+.038,.05,d+.065,oak);
    }
    function bedroom(z,accent,guest,desk){
      const x=left+1.42;
      rug(x+1.52,z,5.28,4.14,accent);
      // Headboard against the outside wall, a clear approach at the foot.
      box(x-1.22,.676,z,.17,1.35,2.38,walnut);
      box(x-1.117,.871,z,.064,.74,2.07,accent);
      framedView(left+.085,2.05,z,1.77,1,guest?(desk?0:1):(desk?2:1));
      box(x,.258,z,2.35,.465,2.06,walnut);
      box(x,.583,z,2.28,.232,2.02,wax);
      box(x+.35,.721,z,1.59,.084,2.065,accent);
      box(x+.967,.768,z,.28,.038,2.075,cream);
      for(const edge of [-1,1]){
        box(x+.967+edge*.096,.79,z,.015,.008,2.075,accent);
        box(x+.35,.63,z+edge*1.032,1.59,.24,.024,accent);
        box(x+.35,.545,z+edge*1.046,1.59,.016,.008,brass);
      }
      for(const side of [-1,1]){
        const pillow=z+side*.476;
        box(x-.724,.732,pillow,.48,.066,.78,cream);
        g.drift(x-.724,.759,pillow,.275,.106,.42,cream,16);
        const v=z+side*1.51;
        box(x-.84,.32,v,.68,.64,.69,oak);
        for(const y of [.2,.471]){
          box(x-.49,y,v,.024,.245,.614,walnut);
          box(x-.459,y+.04,v,.043,.035,.192,brass);
        }
        g.block(x-.84,v,.68,.69,.64);
        round(x-.84,.64,v,.111,.043,brass);
        round(x-.84,.68,v,.018,.34,brass);
        rod([x-.84,.94,v],[x-.84,1.19,v],.191,cream,12,.126,1);
        g.glow(x-.81,.936,v,0xffac55,1.26,.24);
        pool(x-.81,v,1.64);
      }
      g.block(x,z,2.43,2.14,.83);
      g.beds.push({x:x-.68,z,yaw:Math.PI/2});
      const back=guest?rear+.625:-13.32;
      if(desk){
        writingDesk(-8.31,back+.11);
        cabinet(-11.28,back,2.27,2.38,.76,accent);
      }else{
        cabinet(-8.34,back,3.42,2.38,.76,accent);
        readingCorner(-10.19,guest?-15.54:-7.28,-.37);
      }
      pendant(-10.22,z);
    }
    function kitchen(){
      // One worktop, with a sink, backsplash and hob under the extractor.
      const x=right-.61;
      box(x,.45,-10,.93,.9,7.21,walnut);
      box(x,.93,-10,1.06,.064,7.29,wax);
      g.block(x,-10,1.06,7.29,1);
      for(let i=-4;i<=4;i++){
        const z=-10+i*.796;
        box(x-.477,.483,z,.06,.742,.766,green);
        box(x-.527,.746,z,.052,.035,.244,brass);
        box(x+.477,1.447,z,.06,.96,.782,cream);
        if(i===-2)continue;
        box(x+.158,2.294,z,.624,.866,.774,oak);
        box(x-.169,2.29,z,.038,.818,.729,green);
        box(x-.207,2.01,z,.041,.036,.218,brass);
      }
      box(x,.973,-8.4,.688,.029,1.12,slate);
      box(x,.991,-8.4,.57,.012,.96,iron);
      rod([x+.364,.96,-8.4],[x+.364,1.35,-8.4],.029,brass);
      rod([x+.364,1.35,-8.4],[x+.04,1.35,-8.4],.029,brass);
      rod([x+.04,1.35,-8.4],[x+.04,1.27,-8.4],.03,brass);
      box(x,.975,-11.59,.804,.028,1.13,iron);
      for(const v of [-11.85,-11.33])round(x,.99,v,.204,.017,slate);
      box(x+.14,1.95,-11.59,.86,.139,.82,slate);
      box(x+.31,2.44,-11.59,.42,.92,.598,iron);
      box(x,.984,-9.87,.584,.042,.84,oak);
      mug(x,.962,-7.26);
      // The fridge opens onto the work aisle, clear of the stair return.
      box(x,1.06,-5.68,.97,2.12,1.23,slate);
      g.block(x-.04,-5.68,1.05,1.23,2.12);
      for(const [y,h] of [[.408,.648],[1.407,1.307]]){
        box(x-.519,y,-5.68,.082,h,1.203,cream);
        box(x-.588,y,-5.247,.055,h*.57,.046,brass);
      }
      box(x-.57,1.61,-5.877,.02,.266,.198,wax);
      for(let j=0;j<4;j++)box(x-.582,1.66-j*.044,-5.877,.006,.009,.116,slate);
      rod([x-.572,1.73,-5.88],[x-.604,1.73,-5.88],.033,red,10,0);
      familyTable(6.95,-10.28,2.91);
      rug(6.95,-10.28,4.59,4.46,green);
    }
    function washroom(){
      // A turning entry screens the bath from the hall.
      across(-15.8,-3.4,.42);across(-15.8,2.22,3.5);doorway(1.32,-15.8,false,0x527c79);
      along(3.5,rear,-15.8);along(-3.4,rear,-15.8);
      across(-17.82,-.66,3.5);
      box(.05,.008,-18.72,6.69,.016,5.61,0xb6c9c4);
      const z=rear+1.08;
      box(-1.36,.286,z,2.95,.55,1.45,cream);
      box(-1.36,.57,z,2.59,.026,1.11,0x75a5ac);
      for(const n of [-1,1])box(-1.36,.62,z+n*.648,2.96,.156,.145,wax);
      g.block(-1.36,z,2.97,1.45,.71);
      cabinet(2.11,rear+.71,1.86,.81,.92);
      box(2.11,.89,rear+.71,1.94,.079,.98,cream);
      box(2.11,.935,rear+.71,1.03,.022,.57,slate);
      rod([2.11,.92,rear+.41],[2.11,1.16,rear+.41],.027,brass);
      rod([2.11,1.16,rear+.41],[2.11,1.16,rear+.65],.027,brass);
      box(2.11,1.69,rear+.24,1.53,1.17,.08,brass);
      box(2.11,1.69,rear+.29,1.41,1.06,.046,0x819eaa);
      // Cistern against the privacy screen, bowl facing into the room.
      box(2.53,.49,-18.09,.69,.98,.344,wax);
      box(2.53,.995,-18.09,.732,.052,.387,cream);
      box(2.53,1.026,-18.09,.128,.018,.066,slate);
      rod([2.53,.02,-18.55],[2.53,.42,-18.55],.22,wax,16,.342);
      round(2.53,.42,-18.55,.355,.06,cream,16);
      g.block(2.53,-18.43,.74,1.04,1.04);
      pendant(-1.66,-18.48);
      across(-15.8,3.5,4.42);across(-15.8,6.22,right);doorway(5.32,-15.8,false);
      cabinet(8.92,rear+.68,4.33,2.28,.78);
      cabinet(5.33,rear+.68,1.96,.83,.8,oak);
      for(const u of [7.8,9.02]){
        box(u,.52,-16.52,1.16,1.04,1.12,wax);
        rod([u,.49,-17.06],[u,.49,-17.14],.378,slate,16);
        rod([u,.49,-17.14],[u,.49,-17.15],.32,iron,16,0);
        box(u,.93,-17.09,.95,.098,.052,slate);
      }
      box(8.41,1.075,-16.52,2.51,.07,1.19,oak);
      g.block(8.41,-16.52,2.51,1.19,1.11);
      pendant(7.29,-18.56);
    }
    lamps=[];
    for(const x of [-10.1,-3.3,3.45,8.46])pool(x,2.29,2.8);
    tower.common=section(()=>{
      barriers();g.block(a-.69,s-.06,1.27,.18,2.8);
      // A 2.6 m passage serves both bedrooms directly. The cross passage
      // between study and bathroom also leads to the kitchen and laundry.
      along(-6,-8.5,-5.9);along(-6,-16.8,-10.3);along(-6,rear,-18.6);
      doorway(-6,-9.4,true,green);doorway(-6,-17.7,true,0x894b44);
      across(-5.9,left,-6);across(-14,left,-6);
      along(-3.4,-14,-5.9);along(3.5,-14,-5.9);
      across(-5.9,-3.4,-.90);across(-5.9,.90,3.5);doorway(0,-5.9,false);
      across(-14,-3.4,3.5);
      for(const z of [-9.4,-14.88,-18.77])pendant(-4.7,z);
      pendant(0,-9.78);
      kitchen();washroom();
      // Sideboard by the study. Coats and wet boots stay by the landing.
      cabinet(2.51,-5.46,1.71,.82,.65);
      bouquet(2.84,.87,-5.44,2);
      box(5.69,.45,-.49,.61,.087,2.35,oak);
      box(5.69,.13,-.49,.58,.056,2.31,walnut);
      for(const z of [-1.59,.61])box(5.69,.215,z,.58,.43,.088,walnut);
      g.block(5.69,-.49,.61,2.35,.5);
      box(5.973,1.71,-.49,.09,.21,2.36,walnut);
      for(let j=-2;j<=2;j++){
        const z=-.49+j*.421;
        rod([5.95,1.69,z],[5.806,1.74,z],.027,brass);
        round(5.806,1.73,z,.036,.058,brass);
      }
      for(const z of [-1.2,-1.01,-.22,-.03]){
        box(5.704,.191,z,.32,.066,.135,dark);
        g.drift(5.668,.22,z,.122,.071,.07,oak,8);
      }
      for(const x of [-11.6,-5.5]){
        readingSeat('arm',x,3.76,Math.PI);
        box(x+.91,.343,3.91,.66,.686,.62,walnut);
        g.block(x+.91,3.91,.66,.62,.69);
        mug(x+.91,.686,3.91);
      }
      for(const x of [-12.8,-10.68])cabinet(x,-5.42,2.06,.75,.68);
      pot(-13.52,.8,-5.33,1.71);
      for(const z of [-8.03,-10.18,-12.33])shelves(-2.85,z,1,2);
      for(const x of [-9.94,-2.21,3.38])pendant(x,-1.74);
    });
    tower.layouts=[false,true].map(alternate=>section(()=>{
      const color=alternate?0x374d70:green;
      if(alternate){
        framedView(-11.74,1.91,-5.82,2.26,0,1);
        // A small turntable and record sleeves on the existing cabinet.
        box(-11.75,.855,-5.4,.974,.11,.53,walnut);
        round(-11.87,.91,-5.4,.242,.026,iron,22);
        round(-11.87,.938,-5.4,.084,.008,red);
        rod([-11.39,.966,-5.54],[-11.72,.963,-5.31],.016,brass);
        box(-11.72,.953,-5.31,.046,.029,.078,iron);
        for(let i=0;i<8;i++){
          const x=-13.143+i*.045;
          box(x,1.036,-5.383,.041,.472,.429,[slate,red,cream,green][i%4]);
          box(x,1.138,-5.166,.028,.107,.009,brass);
        }
        round(-11.39,.91,-5.54,.044,.063,brass);
        for(const u of [-12.65,-10.51]){
          box(u,1.09,-5.42,.364,.58,.361,dark);
          for(const y of [.979,1.24])rod([u,y,-5.239],[u,y,-5.218],y>1?.067:.119,iron,14,0);
        }
      }else{
        framedView(-12.43,1.906,-5.82,1.835,0,2);
        framedView(-10.646,2.31,-5.82,1.043,0,0);
        framedView(-10.646,1.486,-5.82,1.043,0,1);
        for(let j=0;j<5;j++)box(-11.72+j*.019,.839+j*.078,-5.38,.58,.074,.361,[green,red,oak][j%3]);
        pot(-10.19,.8,-5.36,1.3);
      }
      bedroom(alternate?-9.92:-9.45,color,false,!alternate);
      bedroom(alternate?-17.53:-18.22,alternate?green:red,true,alternate);
      // A conversation group or a window-facing lounge. In both
      // plans the route behind the sofa connects the two passages.
      if(alternate){
        rug(-9.75,-1.48,5.6,5.48,color);
        readingSeat('sofa',-9.8,-3.35,Math.PI,1.31);
        coffeeTable(-9.8,-1.51);
        readingSeat('arm',-7.72,-1.51,-Math.PI/2);
        writingDesk(1.46,-12.91);
        readingSeat('arm',1.79,-8.38,-Math.PI/2);
        coffeeTable(.11,-8.38);
      }else{
        rug(-10,-1.39,6.26,4.71,color);
        readingSeat('sofa',-12.06,-1.51,Math.PI/2,1.3);
        coffeeTable(-10.19,-1.51);
        for(const z of [-2.48,-.54])readingSeat('arm',-8.36,z,-Math.PI/2+Math.sign(z+1.51)*.29);
        writingDesk(.36,-12.91);
        shelves(2.97,-11.62,-1,3);
        readingCorner(1.96,-8.95,-.35);
      }
      // A low media cabinet and a screen on the study wall, opposite the sofa.
      cabinet(-2.19,-5.42,2.02,.55,.68,color);
      box(-2.19,1.51,-5.76,1.93,1.11,.08,iron);
      box(-2.19,1.51,-5.708,1.81,.992,.031,0x243846);
      readingSeat('sofa',-2.21,alternate?-.65:-1.33,0,1.29);
      rug(-2.21,-2.88,3.52,4.02,color);
      coffeeTable(-2.21,alternate?-2.58:-3.05);
    },tower.common));
    tower.byLevel=levels.map((_,i)=>i?(i-1)%tower.layouts.length:null);
    Object.assign(g,saved);
  }
  // Lower atlas: red for contact shadows, green for overhead light,
  // blue for low lamps. One sample covers the floor and furniture.
  if(!g.art){
    g.art=roomCanvas();
    g.art.width=g.art.height=preview?256:512;
  }
  const shade=g.art.getContext('2d'),size=g.art.width;
  shade.setTransform(1,0,0,1,0,0);
  shade.save();
  shade.fillStyle='#f00';
  shade.fillRect(0,size/2,size,size/2);
  shade.beginPath();shade.rect(0,size/2,size,size/2);shade.clip();
  // Share the existing picture atlas across the lobby and both apartment
  // layouts. Clip each column so long partitions cannot stain the next one.
  const plans=g.tower?[g,...g.tower.layouts]:[g],column=size/plans.length;
  for(const [i,plan] of plans.entries()){
    shade.save();
    shade.beginPath();shade.rect(i*column,size/2,column,size/2);shade.clip();
    if(cathedral)shade.setTransform(size/18,0,0,size/64,size/2,size*(.75+10/64));
    else shade.setTransform(column/width,0,0,size/(depth*2),column*(i-left/width),size*(.75-center/(depth*2)));
    for(const [l,k,r,f] of plan.obstacles){
      shade.save();
      shade.translate((l+r)/2,(k+f)/2);
      shade.scale((r-l)*.72,(f-k)*.7);
      const shadow=shade.createRadialGradient(0,0,0,0,0,1);
      shadow.addColorStop(0,'#160000b0');shadow.addColorStop(.48,'#1c000077');shadow.addColorStop(1,'#22000000');
      shade.fillStyle=shadow;shade.fillRect(-1,-1,2,2);
      shade.restore();
    }
    shade.globalCompositeOperation='lighter';
    for(const [x,z,r] of lightPlans[i]){
      const color=r<2?'#0000ff':'#00ff00';
      const falloff=shade.createRadialGradient(x,z,0,x,z,r);
      falloff.addColorStop(0,color+'ff');falloff.addColorStop(.32,color+'ae');
      falloff.addColorStop(.68,color+'39');falloff.addColorStop(1,color+'00');
      shade.fillStyle=falloff;shade.fillRect(x-r,z-r,2*r,2*r);
    }
    shade.restore();
  }
  shade.restore();
  return g;
}
