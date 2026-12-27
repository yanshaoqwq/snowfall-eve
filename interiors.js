const furniture={
  home:['sofa','arm','table','book'],cafe:['chair','dining','settee'],church:['arm'],clock:['arm'],
  books:['book','arm'],flowers:['dining','chair','day'],bakery:['dining','chair'],
  gifts:['table','settee'],tea:['arm'],inn:['bed','arm','table','rock'],toys:['table','rock']
};

// UV islands, in texels. The offline sculpt and the room mesh must agree on
// both the inner edges and the seam padding. The second sheet sits below RGB.
export const propBorder=8;
export const propTiles={
  china:[0,0,512,128],ironware:[0,128,512,128],chased:[0,256,512,128],
  plum:[0,384,512,128],clay:[0,512,512,128],beaker:[0,640,512,128],
  label:[0,768,256,256],latte:[256,768,256,256],
  croissant:[512,0,256,256],cinnamon:[768,0,256,256],
  leather:[512,256,256,256],leaf:[768,256,128,256],strap:[896,256,128,256],
  sponge:[512,512,256,128],berry:[512,640,256,128],saucer:[768,512,256,256],
  metal:[512,768,256,128],wood:[512,896,256,128],
  glaze:[768,768,128,128],tea:[896,768,128,128],
  ganache:[768,896,128,128],crust:[896,896,128,128]
};
// Both tags survive packVertices' signed 12-fractional-bit representation.
// The full-colour stamps retain a vertex tint for slow or missing downloads.
const tintedProps=new Set(['ironware','metal','wood','glaze','leaf','strap','leather','crust']);
function propVertex(g,name,p,n,c,u,v){
  const [x,y,w,h]=propTiles[name];
  g.hasProps=true;
  g.vertex(p,n,c,(x+propBorder+u*(w-2*propBorder))/1024,
    (y+propBorder+v*(h-2*propBorder))/2048,tintedProps.has(name)?-7.75:-8);
}

// Measure the generator curve, not the number of rings. A narrow rolled
// edge should take much less of a motif than the belly of a cup.
export function turnDistances(profile,a,b){
  const step=Math.sign(b-a),distance=[];
  distance[a]=0;
  for(let i=a;i!==b;i+=step){
    const [h,r]=profile[i],[t,s]=profile[i+step];
    distance[i+step]=distance[i]+Math.hypot(t-h,s-r);
  }
  return distance.map(d=>d/distance[b]);
}

// A band spans two profile stations, in either direction. Map a turned
// wall around the Y axis, or project a plate/meniscus in the XZ plane.
// Neighbouring sections share normals except across a hard lip or ledge.
function turnedProp(g,x,y,z,profile,steps,bands){
  const finishes=[],normals=[],edges=[];
  for(const [name,a,b,flat] of bands){
    const radius=flat&&Math.max(...profile.slice(a,b+1).map(row=>row[1]));
    const band={name,radius,v:flat?null:turnDistances(profile,a,b)};
    for(let i=Math.min(a,b)+1;i<=Math.max(a,b);i++)finishes[i]=band;
  }
  function unit(r,h){
    const len=Math.hypot(r,h);
    return [r/len,h/len];
  }
  for(let i=1;i<profile.length;i++){
    const [h,r]=profile[i-1],[t,s]=profile[i];
    edges[i]=unit(t-h,r-s);
  }
  for(let i=1;i<profile.length;i++){
    const [r,h]=edges[i];
    const smooth=e=>e&&e[0]*r+e[1]*h>.64?unit(r+e[0],h+e[1]):edges[i];
    normals[i]=[smooth(edges[i-1]),smooth(edges[i+1])];
  }
  function column(i){
    const angle=(i%steps)*tau/steps,c=Math.cos(angle),s=Math.sin(angle);
    const points=profile.map(([t,r])=>[x+r*c,y+t,z+r*s]);
    return {points,c,s,u:1-i/steps};
  }
  let left=column(0);
  for(let i=1;i<=steps;i++){
    const right=column(i);
    for(let j=1;j<profile.length;j++){
      const [,r,color,mode]=profile[j],finish=finishes[j];
      function emit(col,end){
        const k=j-1+end,radius=profile[k][1],p=col.points[k];
        const [out,up]=normals[j][end];
        const n=radius?[out*col.c,up,out*col.s]:[0,Math.sign(up)||1,0];
        if(!finish){g.vertex(p,n,color,0,0,mode);return}
        const {name,radius:flat}=finish;
        const u=flat?.5+.5*col.c*radius/flat:col.u;
        const v=flat?.5+.5*col.s*radius/flat:1-finish.v[k];
        propVertex(g,name,p,n,color,u,v);
      }
      emit(left,0);emit(left,1);
      if(!r)emit(right,0);
      else{
        emit(right,1);
        if(profile[j-1][1]){emit(left,0);emit(right,1);emit(right,0)}
      }
    }
    left=right;
  }
}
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
  // Branches often share the same even/odd door orientation. Change their
  // window collection independently, in groups of four addresses.
  const collection=(id%8<4
    ?{flowers:'bulbs',gifts:'parcels',toys:'rail'}
    :{flowers:'stems',gifts:'ornaments',toys:'harbour'})[kind];
  const finishes={
    cafe:id%3===1?[0xb1c7b5,0x245650,0x734431,0x265853,'enamel']
      :[0xe4c99b,0x6d4035,0xa16c49,0xa34934,'copper'],
    books:night?[0x436174,0x1e3544,0x664234,0x244a63,'library']
      :[0xd0b285,0x694534,0xa57750,0x7a3734,'linen'],
    flowers:collection==='bulbs'?[0xe2d3ab,0x3c665e,0xa06446,0x985344,'linen']
      :[0xd1ddbe,0x608573,0xb29e82,0x52846d,'glass'],
    bakery:[0xffe0ae,0x994e2e,0xaf7349,0x913b27,'copper'],
    tea:[0xdcc8a2,0x514630,0xa17c53,0x445947,'paper'],
    gifts:collection==='ornaments'?[0xc3cbb3,0x235247,0x8d5438,0x285649,'copper']
      :[0xd8af98,0x733145,0x864c38,0x892945,'linen'],
    toys:collection==='harbour'?[0xb2cad0,0x214662,0x926447,0xa74638,'copper']
      :[0xd5dfd6,0x315274,0xba8651,0x356c8c,'enamel'],
    inn:[0xbba28d,0x583840,0x754835,0x663547,'paper']
  };
  const [wall,trim,wood,fabric,shade]=finishes[kind]||[0xc6ac92,0x604036,0x945d40,0x923945,'linen'];
  return {wall,trim,wood,fabric,shade,collection};
}

// Measure each wing from the actual door, which is often a half bay off
// centre. Keep the middle and both ends of a run open for walking round it.
function retailPlan(id,left,right,front,rear,kind='retail'){
  const displays=[],seating=[];
  const style=(id+kind.length)%3;
  function run(s,x,start,end,count,seatAtFront){
    const gap=(start-end)/count;
    for(let i=0;i<count;i++){
      const z=start-(i+.5)*gap;
      if(i===(seatAtFront?0:count-1)){
        seating.push({x,z,angle:-s*Math.PI/2});
      }else{
        // Stagger the two accent displays, without narrowing the centre aisle.
        const shift=Math.min(.48,(gap-3.7)*.5);
        const offset=style===1&&Math.abs(x)<4?-.28*s:0;
        displays.push({x:x+offset,z:z+s*shift,index:id+i+(s>0?1:0)+(seatAtFront?1:0)});
      }
    }
  }
  const rows=Math.min(5,Math.floor((-rear-6)/4));
  for(const s of [-1,1])if(rows>0)run(s,s*2.86,-6,rear,rows,false);
  for(const s of [-1,1]){
    const span=s<0?-left:right,extra=span-5;
    if(extra>2.8){
      const n=Math.max(1,Math.floor((front-rear)/5));
      run(s,s*(5+extra*.52),front,rear,n,true);
    }
  }
  return {displays,seating,style};
}

// Measure in local metres. Even on a wide pane keep the display close to
// the door, outside the sliding leaves and clear of the first row of chairs.
function windowBay(door,left,right,front,s){
  const panes=(door?.windows||[]).filter(([l,r])=>s>0?l>0:r<0)
    .sort((a,b)=>s*(a[0]+a[1]-b[0]-b[1]));
  for(const [l,r,b] of panes){
    const a=Math.max(left+.36,l/door.width+.11,s>0?1.62:-Infinity);
    const u=Math.min(right-.36,r/door.width-.11,s<0?-1.62:Infinity);
    if(u-a<1.46)continue;
    const w=Math.min(2.28,u-a),x=Math.max(a+w/2,Math.min(u-w/2,s*3.13));
    return {x,z:front-.44,w,y:Math.max(.59,b+.05),s};
  }
}

// Street previews and full rooms share the floor plan. Coordinates are
// metres from the centre. The street entrance faces local +Z.
export function furnishRoom(id,kind=id===5?'church':id===4?'cafe':'home',assets,door,preview=false){
  const g=World.movingObjects(),church=kind==='church'||kind==='clock',cafe=kind==='cafe';
  g.type=church?5:kind==='home'?3:4;
  g.decor=assets?.atlas;
  g.preview=preview;
  // Keep structural pieces like stays, stems and rack legs even when
  // the street mesh omits small decorative rods.
  const wire=(a,b,r,color)=>World.prototype.rod.call(g,a,b,r,color,4);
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
  g.obstacles=[];g.seats=[];g.beds=[];g.props=[];
  function inspect(type,x,y,z){
    if(!preview)g.props.push({type,x,y,z});
  }
  const box=(...args)=>g.box(...args),oak=0x935c3b,brass=0xe7af60,dark=0x402b31;
  const cream=0xffe0af,green=0x244942,red=0x9e3543;
  const pine=0x1b5144,walnut=0x613b2e,wax=0xfff0cc;
  const finish=roomFinish(kind,id);
  const {fabric,trim,shade:fixture,collection}=finish;
  const plan=roomPlan(kind,id);
  const cathedral=kind==='church';
  const h=church?7:3.55;
  // Extend the room itself to the rear facade. Furnishings stay metre-sized.
  const depth=church||!door?12:door.back/door.length;
  const rear=6-depth,center=6-depth*.5;
  const ledgeTop=.57+.083/2,ledgeExtension=(cafe||kind==='flowers')?.06:0;
  const left=church||door?.left==null?-5:door.left/door.width;
  const right=church||door?.right==null?5:door.right/door.width;
  const width=right-left,mid=(left+right)/2;
  // Keep the liner, mouldings and ceiling behind the exterior masonry.
  const front=church||!door?.depth?6:6-(door.back-door.depth+.015)/door.length;
  const inside=front-rear,halfway=(front+rear)/2;
  // Use the same apertures for wall fixtures and for the inner reveals.
  // Keep the entire object, including its trim, on one continuous pier.
  function wallRun(sign,z,span,bottom){
    const gaps=(door?.sideWindows||[]).filter(([a,b,lo,hi,u])=>sign*u>0&&hi>bottom)
      .map(([a,b])=>[6+a/door.length-.15,6+b/door.length+.15]).sort((a,b)=>a[0]-b[0]);
    let start=rear+.42,nearest,dist=Infinity;
    for(const [end,next] of [...gaps,[front-.25]]){
      if(end-start>=span){
        const v=Math.max(start+span/2,Math.min(end-span/2,z));
        if(Math.abs(v-z)<dist){nearest=v;dist=Math.abs(v-z)}
      }
      start=next;
    }
    return nearest;
  }
  const retail=['flowers','toys','gifts'].includes(kind)?retailPlan(id,left,right,front,rear,kind):null;
  const levels=door?.levels;
  // Keep light footprints beside the fixtures that cast them. The
  // apartment plans share ceiling lights but have different bedside lamps.
  let lamps=[];
  const lightPlans=[lamps];
  const pool=(x,z,radius=3.45)=>lamps.push([x,z,radius]);
  const stairs=levels&&{left:6.1,right:10.9,split:8.5,start:1,turn:-2.7,end:-4.65};
  // One continuous deck between floors. The long strips end at the
  // stair walls, which hide the joins. Only the landing has an exposed edge.
  function slab(bottom,top,color){
    const {left:a,right:b,end,start}=stairs;
    function rect(x,u,z,v){
      g.face([x,top,z],[x,top,v],[u,top,v],[u,top,z],color,0,[0,1,0]);
      g.face([x,bottom,z],[u,bottom,z],[u,bottom,v],[x,bottom,v],cream,0,[0,-1,0]);
    }
    rect(left,right,rear,end);
    rect(left,a,end,start);
    rect(b,right,end,start);
    rect(left,right,start,front);
    g.face([a,bottom,start],[a,top,start],[b,top,start],[b,bottom,start],walnut,0,[0,0,-1]);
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
      box(x,-.064,center,board,.128,depth,tone(finish.wood,i%2?1:.91));
      for(let j=1;3.6*j+i%2<depth;j++)box(x,.001,6-3.6*j-i%2,board-.007,.003,.012,dark);
    }
    if(!levels)box(mid,h+.1,halfway,width+.4,.2,inside,cream);
    for(const side of [-1,1]){
      const wall=side<0?left:right;
      // Exterior apertures are in door metres. Convert once, then build the
      // reveal, panelling and sill around exactly the same interval as glass.
      const holes=(door?.sideWindows||[]).filter(p=>side*p[4]>0)
        .map(([a,b,lo,hi])=>[6+a/door.length,6+b/door.length,lo,hi]).reverse();
      function liner(a,b){
        const span=b-a;
        if(span<.001)return;
        const middle=(a+b)/2;
        box(wall+side*.15,h/2,middle,.3,h,span,church?0xf1dfc5:finish.wall);
        const panels=Math.ceil(span),interval=span/panels;
        for(let i=0;i<panels;i++){
          const z=a+(i+.5)*interval;
          box(wall-side*.04,.54,z,.11,1.08,interval,oak);
          box(wall-side*.11,.56,z,.06,.83,interval-.04,trim);
        }
        box(wall-side*.08,1.14,middle,.17,.12,span,brass);
      }
      let start=rear;
      for(const [a,b,lo,hi] of holes){
        liner(start,a);
        const z=(a+b)/2,span=b-a;
        box(wall+side*.15,lo/2,z,.3,lo,span,finish.wall);
        box(wall+side*.15,(hi+h)/2,z,.3,h-hi,span,finish.wall);
        box(wall+side*.062,lo-.042,z,.53,.084,span+.18,finish.wood);
        box(wall+side*.1,hi+.047,z,.45,.094,span+.14,trim);
        for(const v of [a-.036,b+.036])box(wall+side*.061,(lo+hi)/2,v,.503,hi-lo,.072,trim);
        start=b;
      }
      liner(start,front);
      for(let z=4.5;z>rear+.5;z-=3){
        if(church||side>0&&!holes.some(([a,b])=>z>a-.14&&z<b+.14))box(wall-side*.13,h/2,z,.25,h,.25,dark);
        if(side===1){
          const end=levels&&z<stairs.start&&z>stairs.end?stairs.left:right;
          box((left+end)/2,h-.08,z,end-left,.18,.21,church?oak:trim);
        }
        const x=side*(church?3.35:2.84),y=church?4.32:2.56;
        if(!church){
          if(kind==='home')hangingLamp(x,y,z);
          continue;
        }
        g.rod([x,y,z],[x,h,z],.016,brass);
        g.rod([x,y,z],[x,y+.25,z],.29,brass,14,.073);
        box(x,y-.05,z,.28,.12,.28,cream,1);
        g.point(x,y-.14,z,0xffbb65,.24,1.12);
        g.glow(x,y-.18,z,0xffa442,2.75,.19);
        box(side*4.94,3.41,z+1.42,.08,3.54,1.91,iron);
        g.panel(side*4.86,3.42,z+1.42,1.72,3.31,9,-side,1.28);
      }
    }
    // The back of a shop is a wall even when no other interiors are loaded.
    // A few frosted transoms borrow light from actual exterior window bays.
    if(!church){
      // Keep the outer face off the exterior shell. The finished inner
      // plane stays at .114 m for the trim and the frosted transoms.
      box(mid,h/2,rear+.07,width,h,.088,finish.wall);
      box(mid,1.04,rear+.131,width,.074,.04,trim);
      const bays=Math.ceil(width/1.34),span=width/bays;
      for(let i=0;i<bays;i++){
        const x=left+(i+.5)*span;
        box(x,.804,rear+.129,span-.042,.398,.026,trim);
      }
      for(const [a,b,t] of door?.rearWindows||[]){
        // Keep the frame and sill within one bay. In the inn the last
        // cross walls return to the facade at the hall and shower rooms.
        const inn=kind==='inn',s=Math.sign(a+b),hall=inn&&a<0&&b>0;
        const bath=inn&&!hall&&Math.abs((a+b)/door.width)<9.92;
        const lo=hall?-1.06:bath?1.68:inn?5.22:
          ({toys:3.91,gifts:3.87,books:2.92}[kind]||2.15);
        const hi=hall?1.06:bath?4.68:Math.abs(s<0?left:right)-(['books','gifts','toys'].includes(kind)?1.31:.51);
        const start=Math.max(lo,(s<0?-b:a)/door.width+.11);
        const end=Math.min(hi,(s<0?-a:b)/door.width-.11),w=Math.min(2.26,end-start);
        if(w<.73)continue;
        const x=(s||1)*(start+end)*.5;
        // The basin mirror and headboard finish below the frosted light.
        const height=inn&&!hall?Math.min(.5,t-2.25):.5,y=t-height/2;
        if(height<.26)continue;
        box(x,y,rear+.142,w+.104,height+.107,.056,trim);
        box(x,y,rear+.175,w,height,.016,0x859da6,1);
        for(const k of [-1,0,1])box(x+k*w*.25,y,rear+.197,.032,height,.036,walnut);
        box(x,t-height-.027,rear+.19,w+.158,.054,.157,oak);
      }
    }
    box(mid,.29,rear+.096,width,.58,.14,walnut);
    box(mid,.57,rear+.18+ledgeExtension/2,width,.083,.31+ledgeExtension,oak);
    box(mid,.607,rear+.31+ledgeExtension,width,.026,.038,brass);
    box(mid,h-.189,rear+.093,width,.38,.136,walnut);
    if(church)box(mid,h-.72,rear+.086,width,.074,.133,oak);
  }
  function rug(x,z,w,d,color=red){
    if(levels){
      // Keep contrasting inlays on a single surface. A stack of thin
      // boxes loses depth precision when seen from the far end of a hall.
      const panel=(a,b,u,v,c)=>g.face([x+a,.023,z+u],[x+b,.023,z+u],
        [x+b,.023,z+v],[x+a,.023,z+v],c,0,[0,1,0]);
      const a=w/2,b=d/2;
      let inset=0;
      for(const [k,c] of [[.07,color],[.036,brass],[.07,tone(color,.78)],[.019,brass]]){
        const l=a-inset,t=b-inset;
        panel(-l,l,-t,-t+k,c);panel(-l,l,t-k,t,c);
        panel(-l,-l+k,-t+k,t-k,c);panel(l-k,l,-t+k,t-k,c);
        inset+=k;
      }
      panel(-a+inset,a-inset,-b+inset,b-inset,tone(color,.78));
      return;
    }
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
  // Revolve a section from the foot to the lip and back inside. Flat
  // annuli and caps share the exact rim, even on very small tableware.
  function turned(x,y,z,profile,steps=12,bands){
    if(bands&&!preview)return turnedProp(g,x,y,z,profile,steps,bands);
    function section(i){
      const a=i*tau/steps,c=Math.cos(a),s=Math.sin(a);
      return profile.map(([t,r])=>[x+r*c,y+t,z+r*s]);
    }
    let last=section(0);
    for(let i=1;i<=steps;i++){
      const next=section(i%steps);
      for(let j=1;j<profile.length;j++){
        const [,r,color,mode]=profile[j];
        if(!r)g.face(last[j-1],last[j],next[j-1],null,color,mode);
        else g.face(last[j-1],last[j],next[j],profile[j-1][1]?next[j-1]:null,color,mode);
      }
      last=next;
    }
  }
  // Join consecutive cross sections into a single loop. Both ends run
  // into the vessel and the bends share their edges, even at street LOD.
  function loopGrip(x,y,z,sections,color,side=1,steps=6,material){
    const n=preview?3:steps;
    let last,previous,index=0;
    for(const [u,t,angle,r,finish=color] of sections){
      const row=[],normals=[],c=Math.cos(angle),s=Math.sin(angle);
      for(let j=0;j<n;j++){
        const a=tau*j/n,b=r*Math.cos(a);
        row.push([x+side*(u-s*b),y+t+c*b,z+side*r*Math.sin(a)]);
        if(material&&!preview)normals.push([-side*s*b/r,c*b/r,side*Math.sin(a)]);
      }
      if(last)for(let j=0;j<n;j++){
        const k=(j+1)%n;
        if(!material||preview)g.face(last[j],last[k],row[k],row[j],finish);
        else{
          const name=finish===color?material:'metal';
          const put=(q,b)=>propVertex(g,name,(b?row:last)[q%n],(b?normals:previous)[q%n],
            finish,(index-1+b)/(sections.length-1),q/n);
          put(j,0);put(j+1,0);put(j+1,1);put(j,0);put(j+1,1);put(j,1);
        }
      }
      last=row;previous=normals;index++;
    }
  }
  // Two soft ribbons per drink. Only the anchor and strip coordinates
  // travel with the room. Duplicate the ends so separate strips can share
  // one draw, including all the cups along a counter.
  const steam=[];
  function hotDrink(x,y,z){
    inspect(cafe||kind==='bakery'?'coffee':'tea',x,y,z);
    for(const strand of [1,2]){
      const edge=(side,t)=>steam.push(x,y,z,side*strand,t);
      edge(-1,0);
      for(let i=0;i<=16;i++){
        edge(-1,i/16);edge(1,i/16);
      }
      edge(1,1);
    }
  }
  function mug(x,y,z,use='served',side=1){
    const glaze=cafe?trim:kind==='tea'?green:0x486678;
    const stored=use==='stored',empty=use==='empty';
    const handle=preview?[[.056,.05,0,.012],[.133,.091,Math.PI/2,.013],[.074,.132,Math.PI,.012]]:[
      [.056,.05,0,.011],[.096,.05,.11,.012],[.122,.066,.78,.012],
      [.133,.093,1.57,.013],[.121,.121,2.39,.012],[.097,.132,3.02,.012],[.074,.132,Math.PI,.011]];
    // Invert the handle along with the cup. The two anchor points sit
    // at different radii on the flared body.
    if(stored){
      for(const p of handle){p[1]=.156-p[1];p[2]=Math.PI-p[2]}
      handle.reverse();
    }
    loopGrip(x,y,z,handle,glaze,side,stored?6:8,'glaze');
    if(stored){
      // Clean cups stand on their rims on the warmer and back shelves.
      turned(x,y,z,preview?[[0,.084],[.156,.052,cream],[.156,0,glaze]]:[
        [0,.084],[.007,.084,brass],[.052,.078,glaze],
        [.115,.063,cream],[.136,.052,cream],[.156,.052,glaze],
        [.156,.042,wax],[.148,.041,cream],[.148,0,wax]],preview?5:14,
        [['metal',0,1],['china',4,1],['glaze',4,5],['glaze',5,8,true]]);
      return;
    }
    if(preview){
      turned(x,y,z,empty?[[0,.052],[.15,.084,cream],[.156,.075,brass],
        [.047,.052,cream],[.034,0,wax]]:[[0,.052],[.156,.084,cream],[.156,0,walnut]],6);
      return;
    }
    if(empty){
      // No saucer or foam under a portafilter. Expose the hollow bowl.
      turned(x,y,z,[[0,.052],[.021,.052,glaze],[.041,.063,cream],[.104,.078,cream],
        [.123,.081,glaze],[.151,.084,cream],[.156,.082,brass],[.156,.075,wax],
        [.095,.068,wax],[.047,.052,cream],[.034,.039,wax],[.034,0,wax]],20,
        [['glaze',0,1],['china',1,5],['metal',5,6],['glaze',6,10],['glaze',10,11,true]]);
      return;
    }
    // Turn the saucer, foot, flared cup, rolled lip and inside wall as one
    // profile. The coffee sits below the rim, visible when seated.
    const rings=[[0,.076],[.014,.117,wax],[.02,.117,brass],[.014,.059,cream],
      [.022,.052,glaze],[.041,.063,cream],[.104,.078,cream],[.123,.081,glaze],
      [.151,.084,cream],[.156,.082,brass],[.156,.075,wax],[.137,.074,wax],[.137,0,0x673823]];
    turned(x,y,z,rings,20,[['glaze',0,1],['metal',1,2],['saucer',2,3,true],['glaze',3,4],
      ['china',4,8],['metal',8,9],['glaze',9,11],[cafe||kind==='bakery'?'latte':'tea',11,12,true]]);
    hotDrink(x,y+rings.at(-1)[0],z);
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
  function candle(x,y,z,size=1,suspended=false){
    if(!suspended)inspect('candle',x,y+.3*size,z);
    // Tall tapers share a narrow shelf. Limit the dish to the available
    // spacing without shortening the wax or moving the light down the wick.
    const width=Math.min(size,church?1.48:1.14),bronze=0xa96133;
    // The 48 chandelier candles are always seen from below. Close their
    // bases and leave the melt pool and drips to the table-height models.
    const simple=preview||suspended;
    const profile=simple?[
      [0,.089],[.042,.091,brass],[.042,.044,brass],
      [.33,.044,wax],[.33,.008,cream],[.369,.029,0xffe59b,1],[.44,0,0xffac46,1]
    ]:church?[
      [0,.086],[.018,.067,bronze],[.053,.091,brass],[.04,.052,bronze],
      [.083,.055,brass],[.083,.044,cream],[.33,.044,wax],[.33,.034,cream],
      [.315,.005,0xf2b460],[.345,.005,dark],[.37,.028,0xffefac,1],[.44,0,0xff9d3b,1]
    ]:[
      [0,.086],[.013,.091,bronze],[.025,.064,brass],[.049,.091,bronze],
      [.057,.091,brass],[.057,.082,0xffd687],[.039,.059,bronze],[.039,.051,brass],
      [.076,.055,bronze],[.083,.055,brass],[.083,.044,0xffcf76],
      [.33,.044,wax],[.33,.034,0xfff7df],[.315,.024,cream],[.315,.005,0xf2b460],
      [.345,.005,dark],[.352,.021,0xff9d3b,1],[.371,.028,0xffefac,1],
      [.391,.021,0xffd064,1],[.44,0,0xff9d3b,1]
    ];
    if(suspended||kind==='clock'){
      profile[0][2]=bronze;
      profile.unshift([0,0]);
    }
    const start=g.data.n;
    turned(x,y,z,profile.map(([t,r,c,m])=>[t*size,r*width,c,m]),simple?4:church?6:8);
    if(!preview){
      // Emissive faces have no texture. Give every copy of a flame
      // vertex the same phase and negative height above the wick.
      const data=g.data.data,wick=y+(simple?.33:.345)*size;
      const seed=x*1.37+z*2.41+y*.73,phase=seed-Math.floor(seed);
      for(let j=start;j<g.data.n;j+=12)if(data[j+11]===1){
        const rise=Math.max(0,data[j+1]-wick);
        // Interpolate from the amber foot to a pale centre and back
        // to orange at the tip, without hard bands between the rings.
        const heat=Math.max(0,1-Math.abs((data[j+1]-y)/size-.37)/.044);
        data[j+7]=.545+.43*heat;
        data[j+8]=.15+.58*heat*heat;
        data[j+9]=phase;
        data[j+10]=-rise;
      }
    }
    if(!simple&&!church)for(const [a,length] of [[0,.074],[Math.PI/2,.041],[Math.PI*1.25,.092]]){
      const at=(r,t,u=0)=>[x+width*(r*Math.cos(a)-u*Math.sin(a)),y+t*size,
        z+width*(r*Math.sin(a)+u*Math.cos(a))];
      const tip=at(.044,.33-length);
      for(const s of [-1,1])g.face(at(.05,.314),at(.034,.33),at(.039,.33,s*.01),
        tip,0xffe3b6,0,[Math.cos(a+s*.58),.16,Math.sin(a+s*.58)]);
    }
    g.point(x,y+.37*size,z,0xffbe60,.078*size,candlePower);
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
    const ring=t=>[x+Math.cos(t*tau)*r,y+Math.sin(t*tau)*r,z];
    if(preview)for(let i=0;i<16;i++)wire(ring(i/16),ring((i+1)/16),.073,pine);
    else greenery(ring,32);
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
    if(!preview){
      const silk=color===cream?red:0xffd483;
      const at=(u,t,v)=>[x+u*w,y+t*w,z+v*w];
      for(const s of [-1,1]){
        // A broad folded strip with a darker lining and a forked tail.
        const loop=(i,v)=>{
          const a=tau*i/10;
          return at(s*(.148-.128*Math.cos(a)),.876+.071*Math.sin(a)-.032*Math.cos(a),v);
        };
        for(let j=0;j<10;j++)
          g.face(loop(j,-.061),loop(j,.061),loop(j+1,.061),loop(j+1,-.061),
            j>4?tone(silk,.74):silk,0,[s*Math.sin(j*tau/10),.8,.17]);
        const knot=at(0,.852,0),notch=at(s*.18,.778,s*.273);
        for(const t of [-1,1])g.face(knot,at(.102*t,.794,s*.099),
          at(s*.206+.058*t,.773,s*.353),notch,silk,0,[0,1,0]);
      }
      box(x,y+.855*w,z,.133*w,.12*w,.151*w,silk);
      box(x+w*.198,y+.769*w,z-w*.211,w*.173,w*.012,w*.287,wax);
      box(x+w*.198,y+.779*w,z-w*.269,w*.098,w*.008,w*.021,red);
    }
    if(!y)g.block(x,z,w,w*.88,w*.92);
  }
  function pastry(x,y,z,type){
    // The three cakes on the chalkboard share a porcelain plate. Keep
    // the outline of each slice in the street mesh, omit the garnishes.
    turned(x,y,z,preview?[[0,.109],[.02,.153,cream],[.02,0,wax]]:
      [[0,.098],[.018,.153,cream],[.024,.153,brass],[.027,.147,wax],[.02,.119,wax],[.02,0,wax]],preview?7:20,
      [['glaze',0,1],['metal',1,2],['saucer',2,5,true]]);
    const p=(u,t,v)=>[x+u,y+t,z+v];
    if(type===0){
      // Cut strawberry shortcake. The curved heel faces away from the
      // point, exposing two cut faces with berries between sponge layers.
      const edge=[[.116,0],[-.072,.081],[-.091,.043],[-.098,0],[-.091,-.043],[-.072,-.081]];
      const sponge=0xe6ac60;
      let base=.02;
      for(const [t,c] of (preview?[[.132,sponge],[.157,wax]]:
        [[.055,sponge],[.091,wax],[.132,sponge],[.157,wax]])){
        for(let i=0;i<edge.length;i++){
          const [a,b]=edge[i],[u,v]=edge[(i+1)%edge.length];
          if(!preview&&c===sponge){
            const length=Math.hypot(v-b,u-a),normal=[(v-b)/length,0,(a-u)/length];
            const put=(x,y)=>propVertex(g,'sponge',p(x?u:a,y?base:t,x?v:b),normal,c,x*length/.205,y);
            put(0,1);put(0,0);put(1,0);put(0,1);put(1,0);put(1,1);
          }else g.face(p(a,base,b),p(a,t,b),p(u,t,v),p(u,base,v),c);
          if(t===.157)g.face(p(a,t,b),p(0,t,0),p(u,t,v),null,wax);
        }
        base=t;
      }
      if(preview)return;
      for(const s of [-1,1])for(let j=0;j<3;j++){
        const u=.057-j*.053,v=s*((.116-u)*.081/.188+.001);
        const at=(a,t)=>p(u+a,t,v-s*a*.081/.188);
        g.face(at(-.019,.056),at(-.012,.082),at(.012,.082),at(.019,.056),0xcd3942,0,[.4,0,s*.92]);
        g.face(at(-.012,.082),at(0,.09),at(.012,.082),null,0xe6554b,0,[.4,0,s*.92]);
      }
      // A star nozzle twists as it lifts, leaving a bent tip on each peak.
      for(const s of [-1,1]){
        const peak=(i,h,r)=>{
          const a=i*tau/12+h*24,d=i%2?r*.68:r;
          return p(-.061+d*Math.cos(a)+h*h*4,.157+h,s*.043+d*Math.sin(a));
        };
        for(let i=0;i<12;i++){
          const side=(h,r,t,q)=>g.face(peak(i,h,r),peak(i,t,q),q?peak(i+1,t,q):peak(i+1,h,r),
            q?peak(i+1,h,r):null,i%2?cream:wax);
          side(0,.023,.015,.026);side(.015,.026,.032,.015);side(.032,.015,.046,0);
        }
      }
      turned(x-.012,y+.157,z,[[0,.019],[.023,.036,0xe3493c],[.067,.029,0xbf233b],
        [.077,.008,0xa62436],[.077,0,0x982336]],16,[['berry',0,3]]);
      for(let j=0;j<5;j++){
        const a=j*tau/5;
        const leaf=(r,t,d)=>p(-.012+r*Math.sin(a+d),t,r*Math.cos(a+d));
        g.face(leaf(0,.235,0),leaf(.022,.231,-.56),leaf(.043,.237,0),leaf(.022,.231,.56),pine,0,[0,1,0]);
      }
    }else if(type===1){
      // A square of dark opera cake, with a folded chocolate ribbon.
      if(preview){box(x,y+.083,z,.164,.126,.158,0x633026);return}
      for(let i=0;i<5;i++)box(x,y+.031+i*.022,z,.164,.022,.158,i%2?0xc67d48:0x572522);
      const icing=0x431b17;
      const edge=(i,t)=>{
        const bevel=t===.146?.003:0;
        return p(i===0||i===3?-.084+bevel:.084-bevel,t,i<2?.081-bevel:-.081+bevel);
      };
      for(let i=0;i<4;i++){
        const k=(i+1)%4;
        for(const [a,b] of [[.13,.143],[.143,.146]])
          g.face(edge(i,a),edge(k,a),edge(k,b),edge(i,b),icing);
      }
      for(const i of [0,1,2,0,2,3])
        propVertex(g,'ganache',edge(i,.146),[0,1,0],icing,i===0||i===3?0:1,i<2?1:0);
      for(const s of [-1,1]){
        const curl=(j,v)=>{
          const a=j*Math.PI/7;
          return p(s*(.031-.032*Math.cos(a)),.145+.049*Math.sin(a),v+s*.012);
        };
        for(let j=0;j<7;j++)g.face(curl(j,-.014),curl(j,.014),curl(j+1,.014),curl(j+1,-.014),
          s<0?0xa85b3b:0x733526,0,[-s*Math.cos(j*Math.PI/7),.8,0]);
      }
      for(const s of [-1,1])g.drift(x+s*.041,y+.146,z-s*.046,.016,.019,.016,brass,6);
    }else{
      // A baked cheesecake with a biscuit base and a fan of citrus.
      turned(x,y,z,preview?[[.02,.089],[.126,.102,cream],[.126,0,0xe89839]]:
        [[.02,.089],[.046,.098,0x995128],[.109,.101,0xffdf95],[.126,.096,0xd5893b],
          [.128,.087,0xf1aa42],[.128,0,0xffce61]],preview?7:20,
          [['crust',0,1],['crust',1,2],['glaze',2,4],['glaze',4,5,true]]);
      if(preview)return;
      for(let i=0;i<4;i++){
        const at=(r,j)=>p(-.04+r*Math.cos(j),.129+r*.13,.023+r*Math.sin(j));
        const a=-1.73+i*.515,b=a+.466;
        g.face(at(0,0),at(.081,b),at(.081,a),null,0xff9627);
        g.face(at(.081,a),at(.081,b),at(.091,b),at(.091,a),wax);
      }
      for(const s of [-1,1])g.face(p(-.04,.129,.023),p(-.052,.142,.026+s*.023),
        p(-.071,.149,.021+s*.029),p(-.065,.14,.02),s<0?pine:0x65944a,0,[0,1,0]);
    }
  }
  function print(x,y,z,w,d,side,u,v,width,height,lean=0){
    const n=[side,lean/d,side?0:Math.sign(w)];
    const corner=(a,b)=>g.vertex([x+(side?side*lean*(b-.5):w*(a-.5)),y+d*(.5-b),z-side*w*(a-.5)],n,white,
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
  function readingSeat(name,x,z,angle=0,size=1,tint=0xffffff){
    const wide=name==='sofa'||name==='settee'||name==='day';
    const w=(wide?(name==='settee'?1.58:name==='day'?2:1.8):.82)*size;
    const c=Math.cos(angle),s=Math.sin(angle);
    const detailed=place(name,x,0,z,Math.PI-angle,size,tint);
    if(!detailed){
      const part=(v,y,d,h)=>box(x-s*v,y,z+c*v,Math.abs(c)*w+Math.abs(s)*d,h,Math.abs(s)*w+Math.abs(c)*d,tint===0xffffff?green:tint);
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
  function coffeeTable(x,z,empty=false){
    if(!place('table',x,0,z,0,1.07)){
      round(x,.44,z,.69,.08,oak,24);
      round(x,0,z,.12,.44,dark);
    }
    g.post(x,z,.69,.53);
    const surface=assets?.items.table ? .491*1.07 : .522;
    if(empty)return surface;
    candle(x-.31,surface,z,.72);
    mug(x+.31,surface,z+.14);
    pastry(x+.06,surface,z-.26,0);
  }
  function diningTable(x,z,empty=false){
    const detailed=place('dining',x,0,z,0,.83);
    if(!detailed){
      round(x,.76,z,.59,.07,oak,24);
      round(x,0,z,.13,.76,walnut);
    }
    g.post(x,z,.59,.84);
    const top=detailed?1.005*.83:.832;
    if(empty)return top;
    candle(x,top,z,.67);
    for(const s of [-1,1]){
      mug(x+s*.27,top,z+.14);
      pastry(x+s*.27,top,z-.19,s+1);
      if(kind==='bakery')inspect('cake',x+s*.27,top+.07,z-.19);
    }
  }
  // Both halves meet on a raised midrib. Split at the bend so normals
  // follow the tip when a leaf arches back down over the rim.
  function leaf(root,spine,tip,dx,dz,w,fold,color){
    if(!preview){
      // Curve the midrib through all three anchors. Keep the tip and stem
      // as single vertices while opening a rounded blade through the bend.
      const sections=[0,.72,1,.66,0].map((width,i)=>{
        const t=i/4;
        const p=root.map((a,k)=>a+(tip[k]-a)*t+4*t*(1-t)*(spine[k]-(a+tip[k])*.5));
        const slope=root.map((a,k)=>tip[k]-a+4*(1-2*t)*(spine[k]-(a+tip[k])*.5));
        const lift=slope[0]*dx+slope[2]*dz,len=Math.hypot(lift,slope[1])||1;
        return [-1,0,1].map(side=>{
          const offset=width*side,tilt=2*offset*fold/w;
          const n=[-dx*slope[1]/len+dz*tilt,lift/len,-dz*slope[1]/len-dx*tilt];
          const pos=[p[0]+dz*w*offset,p[1]-fold*Math.abs(offset),p[2]-dx*w*offset];
          const length=Math.hypot(...n);
          return [pos,n.map(q=>q/length),tone(color,1.27-.1*side),.5+.5*offset,1-t];
        });
      });
      const put=vertex=>propVertex(g,'leaf',...vertex);
      for(let i=1;i<sections.length;i++)for(const side of [0,2]){
        const a=sections[i-1],b=sections[i];
        if(i>1){put(a[1]);put(b[1]);put(a[side])}
        if(i<4){put(a[side]);put(b[1]);put(b[side])}
      }
      return;
    }
    const [x,y,z]=spine;
    const a=[x+dz*w,y-fold,z-dx*w],b=[x-dz*w,y-fold,z+dx*w];
    const light=tone(color,1.29);
    g.face(root,spine,a,null,color);
    g.face(spine,tip,a,null,color);
    g.face(root,b,spine,null,light);
    g.face(spine,b,tip,null,light);
  }
  function pot(x,y,z,size=1,{knot,poinsettia=false}={}){
    const clay=0xba6040,lip=0xe29561,soil=.185;
    // A sill pot sits in its own saucer. For a hanging pot the underside
    // is visible, so close the base and fasten three ears to the collar.
    const profile=knot?[[0,0],[0,.093,walnut],[.021,.1,clay]]:
      preview?[[0,.104]]:[[0,.104],[.024,.124,clay],[.03,.122,lip],[.018,.093,oak]];
    if(!preview)profile.push([.164,.125,clay],[.17,.139,lip]);
    profile.push([.206,.139,preview?clay:0xcf7047],[.206,.119,lip],
      [soil,.115,oak],[soil,0,0x4f3029]);
    const wall=knot?2:3;
    turned(x,y,z,profile.map(([t,r,c])=>[t*size,r*size,c]),preview?6:16,
      [['clay',wall,wall+1],['crust',wall+1,wall+4],['crust',wall+5,wall+6,true]]);
    if(knot)for(let j=0;j<3;j++){
      const a=j*tau/3;
      const lug=r=>[x+size*r*Math.cos(a),y+.186*size,z+size*r*Math.sin(a)];
      wire(lug(.128),lug(.16),.013*size,brass);
      wire(lug(.16),knot,.007*size,cream);
    }
    // Leave a channel for each cord between the outer leaves. Shorten
    // only the upright shoots beneath the knot, never the planter.
    for(let i=0;i<9;i++){
      const outer=i<6,a=outer?(i+(knot?.5:0))*tau/6:(i+.5)*tau/3;
      const dx=Math.cos(a),dz=Math.sin(a);
      const at=(r,t)=>[x+dx*r*size,y+t*size,z+dz*r*size];
      const h=outer?.298+.024*(i%3):(poinsettia?.416:knot?.445:.55)-.037*(i%3);
      leaf(at(outer?.042:.016,soil),at(outer?.126:.067,outer?h+.056:h-.108),
        at(outer?.2:.111,h),dx,dz,(outer?.056:.038)*size,.022*size,
        outer?(i%2?pine:0x3a7546):0x78a54e);
    }
    if(poinsettia){
      // A whorl of red bracts grows from one node just below the tiny
      // yellow flowers. Keep the red silhouette at pavement distance.
      const node=[x,y+.473*size,z];
      wire([x,y+soil*size,z],node,.011*size,pine);
      for(let i=0;i<7;i++){
        const a=i*tau/7+.23,dx=Math.cos(a),dz=Math.sin(a);
        const at=(r,t)=>[x+dx*r*size,y+t*size,z+dz*r*size];
        const short=i%2;
        leaf(node,at(.079,short?.527:.493),at(short?.128:.169,short?.499:.424),
          dx,dz,.044*size,.018*size,short?0xdc3545:0xb81f38);
      }
      turned(...node,[[0,.013*size],[.036*size,.027*size,green],
        [.049*size,.027*size,0xffc537],[.057*size,0,cream]],preview?4:7);
    }
  }
  function bouquet(x,y,z,low=false){
    const glaze=low?0x32756c:0x477988;
    const profile=preview?[[0,.089],[.104,.139,glaze],[.225,.071,glaze]]:
      [[0,.089],[.013,.094,brass],[.032,.094,glaze],[.071,.13,glaze],
        [.105,.139,0x6aa49a],[.12,.138,wax],[.135,.134,glaze],
        [.188,.091,glaze],[.21,.071,glaze],[.225,.071,brass]];
    // Roll the lip back into the vase. The water lies below the rim and
    // the stems fan out through the opening, clear of its narrowest part.
    profile.push([.25,.082,brass],[.25,.067,wax],[.23,.063,glaze],[.23,0,0x214948]);
    turned(x,y,z,profile,preview?6:24,[['metal',0,1],['plum',1,9],
      ['metal',9,10],['glaze',10,12],['glaze',12,13,true]]);
    for(let i=0;i<=6;i++){
      const a=i*tau/6+(low?.18:.54),c=Math.cos(a),s=Math.sin(a);
      const r=i?.136:0,h=(low?.403:.531)-(i?.041+.019*(i%3):0);
      const at=(u,t,v=0)=>[x+c*u+s*v,y+t,z+s*u-c*v];
      const stem=f=>at(r*(.09+.91*f),.224+(h-.224)*f);
      const head=stem(1);
      wire(stem(0),head,.0065,pine);
      if(i){
        const b=a+(i%2?.48:-.48),dx=Math.cos(b),dz=Math.sin(b);
        const root=stem(.42),p=(d,t)=>[root[0]+dx*d,root[1]+t,root[2]+dz*d];
        leaf(root,p(.083,.044),p(.151,.027),dx,dz,.041,.016,i%2?pine:0x518143);
      }
      // Tilt each outer flower towards the viewer on its side of the vase.
      // A lower arrangement leaves a seated sightline across the table.
      const tilt=i?.58:0,co=Math.cos(tilt),si=Math.sin(tilt);
      const flower=(b,d,t)=>at(r+co*d*Math.cos(b)+si*t,h+co*t-si*d*Math.cos(b),d*Math.sin(b));
      const color=i%3===1?wax:low?0xffbc74:0xec8199;
      for(let j=0;j<5;j++){
        const b=j*tau/5+.31*i;
        const left=flower(b-tau/10,.046,.017),right=flower(b+tau/10,.046,.017);
        const tip=flower(b,.073,.039);
        if(preview)g.face(head,left,tip,right,color);
        else{
          g.face(head,left,right,null,tone(color,.78));
          g.face(left,tip,right,null,j%2?color:tone(color,1.09));
          const edge=d=>flower(b+d*tau/10,.022,.019);
          g.face(head,edge(-1),edge(1),null,oak);
          g.face(edge(-1),edge(1),flower(0,0,.032),null,0xffca53);
        }
      }
    }
  }
  // Folded paper, florist's pails and winter stems. Keep the mass of the
  // flowers in the street mesh even when the individual petals drop out.
  function flowerPail(x,y,z,n,scale=1){
    const tulip=n%3===0,leafy=n%3===2;
    const petals=[0xc52f4b,0xffe8cc,0xe4a642,0xec8588,0xe9b9d6][n%5];
    const p=(u,t,v)=>[x+u*scale,y+t*scale,z+v*scale];
    const metal=n%2?0x568786:0x476167;
    rod(p(0,0,0),p(0,.31,0),.119*scale,metal,10,.163*scale);
    rod(p(0,.29,0),p(0,.323,0),.172*scale,brass,10);
    rod(p(0,.323,0),p(0,.324,0),.161*scale,green,10,0);
    if(preview){
      rod(p(0,.3,0),p(0,.486,0),.121*scale,pine,6,.221*scale);
      rod(p(0,.486,0),p(0,.588,0),.224*scale,petals,6,.169*scale);
      rod(p(0,.588,0),p(0,.668,0),.169*scale,petals,6,0);
      return;
    }
    // Riveted bail folded down over the front of the tapered bucket.
    for(const s of [-1,1]){
      rod(p(s*.144,.268,0),p(s*.177,.268,0),.024*scale,brass,7,.011*scale);
      rod(p(s*.155,.268,0),p(s*.178,.267,0),.007*scale,iron,5);
    }
    const bail=i=>p(.173*Math.cos(i*Math.PI/10),.268-.139*Math.sin(i*Math.PI/10),.158*Math.sin(i*Math.PI/10));
    for(let i=0;i<10;i++)rod(bail(i),bail(i+1),(i===4||i===5?.014:.006)*scale,i===4||i===5?oak:brass,4);
    rod(p(0,.023,0),p(0,.041,0),.132*scale,0x86978c,10);
    for(let i=0;i<9;i++){
      const a=i*2.4+n,dx=Math.cos(a),dz=Math.sin(a);
      const r=.056*Math.sqrt(i),h=.46+.2*(1-r/.19)+.088*Math.cos(i*4+n)+(leafy?.075:0);
      const at=(r,t,b=0)=>p(dx*r+dz*b,t,dz*r-dx*b);
      const tip=at(r,h);
      rod(at(r*.49,.315),tip,.008*scale,green,4);
      for(const s of [-1,1]){
        const b=at(.164,.43,s*.056),v=at(.268,.46+.087*Math.sin(i*7)),m=at(.174,.489);
        g.face(at(.067,.31),b,v,m,s>0?0x457749:0x234d39,0,[dx*.48,.74,dz*.48]);
      }
      if(leafy&&i%2){
        for(let j=0;j<4;j++){
          const t=h-.045*j;
          rod(at(r,t-.052),at(r+.055,t,j%2?.043:-.043),.027*scale,0x799358,5,.003);
        }
        continue;
      }
      const color=i%4===1?0xffdfad:petals;
      for(let j=0;j<5;j++){
        const b=j*tau/5,point=(u,t)=>p(dx*r+Math.cos(b+u)*.061,h+t,dz*r+Math.sin(b+u)*.061);
        g.face(tip,point(-.61,.042),point(0,tulip?.102:.063),point(.61,.042),
          j%2?color:tone(color,.84),0,[.56*Math.cos(b),.78,.56*Math.sin(b)]);
      }
      rod(tip,at(r,h+.056),.026*scale,tulip?color:brass,6,.009);
    }
  }
  function ribbonRoll(x,y,z,color){
    round(x,y,z,.096,.019,walnut);
    round(x,y+.019,z,.083,.119,color);
    round(x,y+.138,z,.096,.016,oak);
    round(x,y+.154,z,.029,.007,dark,8);
  }
  // Paperwhites in a glazed bowl. Strap leaves bend out from the bulbs
  // while the white petals and gold centres face up towards the window.
  function paperwhites(x,y,z,size=1){
    const p=(u,t,v)=>[x+u*size,y+t*size,z+v*size];
    rod(p(0,0,0),p(0,.153,0),.106*size,wax,12,.181*size);
    rod(p(0,.127,0),p(0,.16,0),.185*size,trim,12);
    rod(p(0,.15,0),p(0,.151,0),.176*size,walnut,12,0);
    for(let j=0;j<9;j++){
      const a=j*2.4,c=Math.cos(a),s=Math.sin(a);
      const at=(r,t,u=0)=>p(c*r+s*u,t,s*r-c*u);
      const root=at(.077,.149),tip=at(.216,.293+.09*(j%3));
      g.face(root,at(.12,.36,-.027),tip,at(.12,.344,.027),j%2?pine:0x588342,0,[c,.53,s]);
      if(j>4)continue;
      const height=.496+.067*(j%3);
      const head=at(.112,height);
      wire(at(.062,.141),head,.008*size,green);
      for(let k=0;k<6;k++){
        const b=a+k*tau/6;
        const petal=(r,t,u)=>[head[0]+(r*Math.cos(b)+u*Math.sin(b))*size,head[1]+t*size,
          head[2]+(r*Math.sin(b)-u*Math.cos(b))*size];
        g.face(head,petal(.045,.011,-.027),petal(.079,.034,0),petal(.045,.011,.027),
          k%2?wax:0xfff9ed,0,[c*.38,.88,s*.38]);
      }
      if(!preview)rod(head,at(.112,height+.038),.014*size,brass,7,.026*size);
    }
  }
  // A blown-glass ornament hangs inside a brass hoop on a turned foot.
  function ornamentStand(x,y,z,color){
    round(x,y,z,.147,.044,walnut);
    round(x,y+.044,z,.11,.021,brass);
    const hoop=i=>[x+.211*Math.sin(i*tau/20),y+.272+.211*Math.cos(i*tau/20),z];
    for(let i=0;i<20;i++)wire(hoop(i),hoop(i+1),.012,brass);
    wire(hoop(0),[x,y+.43,z],.009,brass);
    bauble(g,x,y+.268,z,.143,color);
    if(!preview)for(const t of [-1,1]){
      rod([x,y+.268+t*.031,z],[x,y+.268+t*.041,z],.138,brass,12,.133);
    }
  }
  // A carved hull, a painted waterline, a projecting boom and two sails.
  // The same boat fits a shelf cradle or hangs by its bow and stern.
  function sailboat(x,y,z,w,{suspended=false,vane=false}={}){
    const p=(u,t,v=0)=>[x+u*w,y+t*w,z+v*w];
    if(!suspended)box(...p(0,.04),.4*w,.08*w,.225*w,walnut);
    for(const s of [-1,1]){
      const keel=p(s*.287,.08),bow=p(s*.5,.263);
      const flank=(end,t)=>p(end*(.287-.011*t),.08+.183*t,s*t*.134);
      const bands=preview?[[0,1,trim]]:[[0,.5,red],[.5,.605,cream],[.605,1,trim]];
      for(const [a,b,c] of bands)g.face(flank(-1,a),flank(1,a),flank(1,b),flank(-1,b),c,0,[0,-.59,s*.81]);
      const rim=t=>p(s*.276,.263,t*.134);
      g.face(keel,rim(1),bow,rim(-1),red,0,[s*.65,-.76,0]);
      g.face(rim(1),rim(-1),bow,null,oak,0,[0,1,0]);
      for(const t of [-1,1])wire(rim(t),bow,.012*w,cream);
      wire(flank(-1,1),flank(1,1),.012*w,cream);
      if(!preview){
        for(const u of [-.183,0,.183]){
          const disk=(v)=>p(u,.227,s*v);
          rod(disk(.09),disk(.126),.026*w,brass,8,.021*w);
          rod(disk(.126),disk(.128),.018*w,iron,8,0);
        }
        if(!suspended)for(const t of [-1,1])
          wire(p(s*.144,.052,t*.081),p(s*.144,.182,t*.073),.018*w,oak);
      }
    }
    g.face(p(-.276,.263,-.134),p(-.276,.263,.134),p(.276,.263,.134),p(.276,.263,-.134),oak);
    const mast=p(.053,.936);
    wire(p(.053,.26),mast,.014*w,brass);
    wire(p(-.409,.318),p(.073,.318),.011*w,walnut);
    // The luff follows the mast or forestay. Give each panel a little
    // camber so the profile remains visible from along the aisle.
    for(const s of [-1,1]){
      const main=s<0,base=main?.322:.352,head=main?.862:.789;
      const edge=main?.041:.067,span=main?-.447:.347;
      const sail=(t,u)=>p(edge+span*(1-t)*u,base+(head-base)*t,.064*(1-t)*Math.sin(u*Math.PI));
      const panels=preview?2:5;
      for(let j=0;j<panels;j++){
        const a=j/panels,b=(j+1)/panels;
        const n=[-s*.43*Math.cos((a+b)*Math.PI/2),.12,.93];
        if(!preview){
          for(const [l,r,c] of [[0,.115,main?wax:0xe8ae61],[.115,.187,main?trim:red]])
            g.face(sail(l,a),sail(l,b),sail(r,b),sail(r,a),c,0,n);
        }
        const t=preview?0:.187;
        g.face(sail(t,a),sail(t,b),sail(1,0),null,main?wax:0xe8ae61,0,n);
      }
    }
    if(vane){
      // A brass socket takes the moving vane in place of the fixed pennant.
      wire(p(.053,.894),mast,.029*w,brass);
      inspect('sail',...mast);
    }else g.face(p(.054,.927),p(-.168,.873),p(.054,.832),null,red,0,[0,0,1]);
    wire(p(.067,.789),p(.484,.263),.005*w,cream);
    if(!preview)wire(p(-.395,.318),p(-.419,.263),.005*w,cream);
  }
  function wrappingKit(x,y,z,side){
    const u=x-side*.34;
    for(const s of [-1,1])box(u,y+.229,z+s*.45,.058,.456,.053,walnut);
    for(let j=0;j<2;j++){
      const t=y+.152+j*.218;
      rod([u,t,z-.483],[u,t,z+.483],.023,brass);
      rod([u,t,z-.397],[u,t,z+.397],.092,j?0xb83d51:0xe2b580,14);
      if(j)for(let k=-5;k<=5;k++)rod([u,t,z+k*.071],[u,t,z+k*.071+.009],.093,cream,12);
    }
    box(x+side*.093,y+.004,z,.65,.008,.77,0xe9c08e);
    box(x+side*.028,y+.012,z,.46,.007,.65,wax);
    for(let j=0;j<3;j++)ribbonRoll(x+side*(j*.212-.15),y,z-.615,[red,green,brass][j]);
    // Open scissors with brass bows and a rivet.
    const v=z+.224,a=x+side*.15;
    for(const s of [-1,1]){
      rod([a-side*.179,y+.031,v+s*.057],[a+side*.127,y+.031,v-s*.036],.006,slate,5,.015);
      for(let j=0;j<9;j++){
        const at=i=>[a+side*(.156+.054*Math.cos(i*tau/9)),y+.031,v+s*.046+.038*Math.sin(i*tau/9)];
        rod(at(j),at(j+1),.009,brass,4);
      }
    }
    round(a,y+.043,v,.014,.006,brass,6);
  }
  function cottage(x,y,z,w,color){
    const top=y+w*.7;
    box(x,(y+top)/2,z,w,top-y,w*.75,color);
    for(const s of [-1,1]){
      const a=[x,top+w*.43,z+s*w*.44];
      g.face(a,[x-w*.54,top,z+s*w*.44],[x+w*.54,top,z+s*w*.44],null,color,0,[0,0,s]);
      g.face([x,top+w*.43,z-w*.46],[x,top+w*.43,z+w*.46],
        [x+s*w*.61,top-.037*w,z+w*.46],[x+s*w*.61,top-.037*w,z-w*.46],wax,0,[s*.61,.79,0]);
      for(const b of [-1,1])box(x+s*w*.503,y+.39*w,z+b*w*.17,.012,w*.223,w*.147,0xffc367,1);
      box(x,y+.244*w,z+s*w*.38,w*.215,w*.488,.017,walnut);
    }
    box(x+w*.26,top+w*.32,z-w*.17,w*.14,w*.396,w*.14,walnut);
  }
  // A pair of straight rails returns in two half circles. Wheel axes sit
  // directly above the gauge. The train and village share a single table.
  function trainSet(x,y,z,loop){
    const gauge=.079,r=.451;
    for(const s of [-1,1]){
      if(loop){
        for(let i=0;i<16;i++){
          const a=i*Math.PI/16;
          const at=(t,d)=>[x+Math.cos(t)*d,y+.024,z+s*(.535+Math.sin(t)*d)];
          for(const d of [r-gauge,r+gauge]){
            const b=a+Math.PI/16;
            if(preview)g.face(at(a,d-.015),at(b,d-.015),at(b,d+.015),at(a,d+.015),brass,0,[0,1,0]);
            else rod(at(a,d),at(b,d),.014,brass,4);
          }
          if(!preview)rod(at(a,.321),at(a,.581),.024,walnut,4);
        }
      }
      const u=x+(loop?s*r:0);
      for(const dir of [-1,1])box(u+dir*gauge,y+.024,z,.024,.027,loop?1.084:1.54,brass);
      for(let j=-5;j<=5;j++)box(u,y+.009,z+j*(loop?.095:.142),.266,.018,.047,walnut);
      for(let j=-1;j<=1;j++){
        const v=z+s*j*(loop?.346:.44),body=j===-1?red:j===0?0x23665c:0x31527c;
        const length=loop?.313:.402;
        box(u,y+.134,v,.208,.061,length,body);
        for(const d of [-1,1])for(const k of [-1,1]){
          const w=v+k*length*.323;
          if(preview){
            const wheel=t=>[u+d*.106,y+.086+.05*Math.cos(t*tau/6),w+.05*Math.sin(t*tau/6)];
            for(let n=1;n<=4;n++)g.face(wheel(0),wheel(n),wheel(n+1),null,iron,0,[d,0,0]);
            continue;
          }
          rod([u+d*.06,y+.085,w],[u+d*.101,y+.085,w],.05,iron,9);
          rod([u+d*.101,y+.085,w],[u+d*.112,y+.085,w],.045,brass,9,.021);
          rod([u+d*.112,y+.085,w],[u+d*.119,y+.085,w],.022,red,8,0);
          rod([u+d*.111,y+.065,w],[u+d*.124,y+.065,w],.009,brass,6);
        }
        if(!preview)for(const d of [-1,1]){
          box(u+d*.121,y+.065,v,.008,.013,length*.668,0xd4c49d);
          if(j!==-1)for(const k of [-1,1])box(u+d*.095,y+.261,v+k*.042,.014,.083,.015,brass);
        }
        if(j===-1){
          rod([u,y+.228,v-s*length*.5],[u,y+.228,v],.072,iron,10);
          rod([u,y+.228,v-s*length*.5],[u,y+.228,v-s*(length*.5+.013)],.071,brass,10,0);
          rod([u,y+.281,v-s*.088],[u,y+.378,v-s*.088],.027,dark,8,.045);
          round(u,y+.378,v-s*.088,.052,.018,brass,8);
          const head=v-s*(length*.5+.011);
          rod([u,y+.228,head],[u,y+.228,head-s*.025],.031,wax,8,.011,1);
          if(!preview){
            for(const t of [.077,.409]){
              const a=v-s*length*t;
              rod([u,y+.228,a],[u,y+.228,a-s*.013],.076,brass,10);
            }
            round(u,y+.291,v-s*.032,.022,.038,brass,8);
            // A red buffer beam and a slatted pilot below the headlamp.
            box(u,y+.141,head,.235,.044,.031,red);
            for(let k=-2;k<=2;k++)wire([u+k*.043,y+.136,head],
              [u+k*.051,y+.063,head-s*(.072-.012*Math.abs(k))],.007,brass);
          }
        }
        const b=v+(j===-1?s*.077:0),l=j===-1?.143:length-.048;
        box(u,y+.244,b,.173,.164,l,body);
        box(u,y+.34,b,.231,.031,l+.041,walnut);
        for(const d of [-1,1])box(u+d*.087,y+.259,b,.01,.078,l*.71,cream);
        if(!preview){
          if(j<1)box(u,y+.131,v+s*(loop?.173:.22),.036,.022,.059,iron);
          for(const d of [-1,1]){
            box(u+d*.09,y+.2,b,.013,.014,l,brass);
            box(u+d*.104,y+.337,b,.026,.019,l+.046,red);
            if(j!==-1)for(const k of [-1,0,1])
              box(u+d*.094,y+.266,b+k*l*.232,.006,.049,l*.168,0x477384);
          }
          // The clerestory and its cap stay inside the car ends.
          box(u,y+.369,b,.118,.027,l*.76,j===-1?red:0xb0814b);
          const cap=y+.387;
          box(u,cap,b,.149,.013,l*.843,body);
          if(!loop&&j===-1&&id===8){
            // The engine cab is offset from both the track and the boiler.
            const roof=cap+.013/2;
            round(u,roof,b,.031,.012,brass,8);
            inspect('train',u,roof+.014,b);
          }
        }
      }
      if(!loop)return;
      cottage(x,y,z+s*.451,.367,s<0?0x33716a:0x9c4737);
    }
    for(let i=0;i<3;i++)rod([x,y+.17*i,z],[x,y+.41+i*.17,z],.223-.046*i,i%2?pine:green,9,.007);
    star(g,x,y+.77,z,.077);
  }
  function retailIsland(x,z,index){
    const flower=kind==='flowers',gift=kind==='gifts';
    const w=1.38,d=2.46,y=flower?.59:gift?.78:.69;
    const color=index%2?trim:walnut;
    box(x,.093,z,1.09,.186,2.11,dark);
    box(x,y*.5+.044,z,1.22,y-.245,2.27,color);
    box(x,y-.044,z,w,.088,d,finish.wood);
    g.block(x,z,w,d,y+.94);
    for(const s of [-1,1]){
      box(x+s*.612,y*.5+.044,z,.025,y-.318,2.167,oak);
      box(x+s*.619,y-.123,z,.035,.023,2.24,brass);
      for(const v of [-.534,.534])box(x+s*.643,y-.21,z+v,.046,.042,.268,brass);
    }
    if(flower){
      box(x,y+.118,z,.53,.236,2.31,trim);
      for(let j=-1;j<=1;j++){
        const v=z+j*.749;
        if(collection==='bulbs')paperwhites(x,y+.236,v,1.06-j*.084);
        else flowerPail(x,y+.236,v,index+2,1.05+j*.094);
        for(const s of [-1,1]){
          if((j+index)%2)pot(x+s*.454,y,v,1.05);
          else flowerPail(x+s*.454,y,v,index,.81);
        }
      }
    }else if(gift){
      box(x,y+.012,z,1.166,.024,2.36,fabric);
      box(x,y+.163,z,.922,.278,.835,walnut);
      if(collection==='ornaments')ornamentStand(x,y+.302,z,index%2?trim:red);
      else if(index%2)parcel(x,z,.632,green,y+.302);
      else cottage(x,y+.302,z,.641,red);
      for(const s of [-1,1])for(const t of [-1,1]){
        const w=s===t?.491:.382;
        box(x+s*.291,y+.036,z+t*.804,.534,.024,.622,trim);
        parcel(x+s*.291,z+t*.804,w,s===t?cream:index%2?red:green,y+.048);
      }
    }else if(collection==='harbour'&&index%2===0){
      box(x,y+.012,z,1.31,.024,2.364,0x32697a);
      sailboat(x,y+.024,z,.922);
      for(const s of [-1,1]){
        sailboat(x+s*.145,y+.024,z+s*.716,.59);
        // Short piers reach in from the opposite corners of the harbour.
        for(let i=0;i<6;i++)box(x-s*.45,y+.054,z+s*(.486+i*.115),.307,.06,.106,oak);
        for(const u of [-.109,.109])for(const v of [.48,1.05])
          round(x-s*.45+u,y+.084,z+s*v,.033,.082,walnut,6);
      }
    }else if(index%2===0){
      box(x,y+.012,z,1.31,.024,2.364,green);
      trainSet(x,y+.024,z,true);
    }else{
      // Painted building blocks, with the tallest assembly on the spine.
      for(let k=-1;k<=1;k++){
        const v=z+.75*k;
        for(const s of [-1,1]){
          const u=x+s*.473;
          box(u,y+.139,v,.32,.278,.326,s===1?red:green);
          rod([u,y+.278,v],[u,y+.566,v],.189,brass,8,0);
          box(u+s*.162,y+.153,v,.012,.117,.147,cream);
        }
        cottage(x,y,v,k===0?.438:.398,k===0?0x43729a:oak);
      }
    }
  }
  function bread(x,y,z,type){
    if(type===0){
      // Three lobes baked together in a pullman tin.
      box(x,y+.064,z,.193,.128,.315,0xb95e2f);
      for(let i=-1;i<=1;i++){
        const v=z+i*.103;
        if(preview)turned(x,y+.128,v,[[0,.069],[.051,.05,0xe69d51],[.06,0,cream]],6);
        else g.drift(x,y+.126,v,.102,.061,.072,0xe69d51,7);
      }
      if(!preview)for(const s of [-1,1]){
        // A folded paper belly band with a small, two-tone seal.
        box(x+s*.098,y+.07,z,.006,.111,.081,wax);
        box(x+s*.103,y+.074,z,.005,.05,.054,trim);
        box(x+s*.106,y+.073,z,.003,.029,.008,brass);
      }
    }else if(type===1){
      // Split the crust along three diagonals that follow the loaf's dome.
      g.drift(x,y,z,.116,.143,.165,0xc77836,12);
      if(!preview)for(const t of [-1,0,1]){
        const cut=(i,s)=>{
          const u=i*.033,v=t*.067+u*.51+s*(.013-.0028*i*i);
          return [x+u,y+.146*Math.sqrt(1-(u/.116)**2-(v/.165)**2),z+v];
        };
        for(let i=-2;i<2;i++)g.face(cut(i,-1),cut(i,1),cut(i+1,1),cut(i+1,-1),0xffda8b,0,[0,1,0]);
      }
    }else{
      for(const s of [-1,1]){
        const v=z+s*.084;
        turned(x,y,v,preview?[[0,.065],[.066,.073,0xa8542c],[.088,0,0xe69544]]:
          [[0,.061],[.034,.078,0x9b4929],[.069,.072,0xc76c36],[.088,.045,0xf2a14c],
           [.076,.029,cream],[.079,0,0xa52935]],preview?6:14,
          [['crust',0,3],['glaze',3,4],['glaze',4,5,true]]);
      }
    }
  }
  function shelves(x,z,side,index){
    const books=kind==='books'||kind==='home',h=books?2.36:2.04;
    if(!books||!place('book',x,0,z,side*Math.PI/2,h/2.06)){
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
        }else{
          box(u,y+.031,p,.266,.014,.39,0xe8c18d);
          bread(u,y+.038,p,(j+index+k)%3);
        }
      }
    }
  }
  // Five miniature jackets share the unused strip between the bookshop
  // sign and the light map. Draw once per shop, reuse on both sides.
  const cloth=[0x84304a,0x23584e,0x204067,0x994629,0x593659];
  function bookCovers(){
    const c=g.art.getContext('2d');
    const gold='#edbd72',paper='#ffedc9',ink='#142941',snow='#c5e4de';
    for(const [i,title] of ['岬の灯','樅の森','冬の星図','夜汽車','雪ぎつね'].entries()){
      c.save();c.translate(i*204,320);
      const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
      const disc=(x,y,r,color)=>{
        c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
      };
      const triangle=(x,y,w,h,color)=>{
        c.fillStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(x-w,y+h);c.lineTo(x+w,y+h);c.fill();
      };
      const cover='#'+cloth[i].toString(16);
      rect(0,0,204,192,cover);
      c.strokeStyle=gold;c.lineWidth=2;c.strokeRect(15,12,174,168);
      c.fillStyle=paper;c.textAlign='center';c.font='bold 25px serif';c.fillText(title,102,47);
      if(i===0){
        disc(133,88,28,gold);
        triangle(99,64,23,76,paper);
        rect(87,89,24,42,paper);rect(86,103,26,10,cover);
        rect(82,78,34,11,ink);rect(89,80,20,7,gold);
        triangle(99,61,24,17,ink);triangle(87,122,49,21,ink);
        for(let j=0;j<5;j++)rect(38+j*25,146+j%2*4,19,3,snow);
      }else if(i===1){
        disc(81,92,36,paper);
        for(let j=0;j<5;j++){
          const x=47+27*j,t=65+Math.abs(j-2)*16;
          for(let k=0;k<3;k++)triangle(x,t+k*15,12+k*5,36,j%2?gold:ink);
        }
        rect(38,144,128,5,snow);
      }else if(i===2){
        disc(102,105,48,gold);disc(102,105,45,cover);
        for(let j=0;j<20;j++)disc(43+j*31%118,64+j*47%83,j%3?1.4:2.6,paper);
        for(const s of [-1,1])triangle(102,105+40*s,9,-40*s,paper);
        triangle(102,95,36,10,gold);triangle(102,115,36,-10,gold);
      }else if(i===3){
        for(let j=0;j<5;j++)disc(71+17*j,92-6*j,7+j,snow);
        rect(42,112,119,19,ink);rect(62,97,15,23,ink);
        rect(97,98,31,23,ink);rect(104,103,16,10,gold);
        rect(135,104,27,23,ink);disc(46,117,6,gold);
        for(let j=0;j<4;j++){disc(62+27*j,133,10,ink);disc(62+27*j,133,5,gold)}
        rect(34,145,136,3,paper);
      }else{
        for(const s of [-1,1]){
          triangle(102+s*39,61,19,48,0xe39853);
          triangle(102+s*39,72,11,29,ink);
        }
        triangle(102,151,60,-55,0xe39853);
        triangle(102,151,30,-31,paper);
        for(const s of [-1,1])disc(102+s*22,111,4,ink);
        disc(102,141,6,ink);
      }
      c.fillStyle=gold;c.font='bold 11px Georgia';c.fillText('H O K U S E I',102,169);
      c.restore();
    }
  }
  function uprightBook(x,z,side,index){
    // The heel stands on the deck. The top leans against the divider.
    const base=.884,h=.45,lean=.046,cover=cloth[index];
    const p=(u,t,v)=>[x+side*(.043+lean*(1-t)+u),base+h*t,z+v];
    const slab=(a,b,width,color)=>{
      for(const s of [-1,1]){
        const v=width*s;
        g.face(p(a,0,v),p(b,0,v),p(b,1,v),p(a,1,v),color,0,[0,0,s]);
      }
      g.face(p(a,1,-width),p(b,1,-width),p(b,1,width),p(a,1,width),color,0,[0,1,0]);
    };
    if(preview)slab(0,.069,.18,cover);
    else{
      slab(0,.009,.181,cover);
      slab(.009,.06,.175,wax);
      slab(.06,.069,.181,cover);
      const v=side*.177;
      g.face(p(0,0,v),p(.069,0,v),p(.069,1,v),p(0,1,v),cover,0,[0,0,side]);
    }
    g.face(p(0,0,-.181),p(0,0,.181),p(0,1,.181),p(0,1,-.181),cover,0,[-side,-.1,0]);
    const [u,t]=p(.069,.5,0);
    print(u,t,z,.362,h,side,index*204+5,323,194,186,lean);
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
    for(const s of [-1,1]){
      box(x+s*.62,.911,z,.041,.06,2.33,brass);
      for(let j=-2;j<=2;j++){
        const v=z+j*.438,title=(id+index+j+4+s)%5,color=cloth[title];
        uprightBook(x,v,s,title);
        for(let k=0;k<2+(j+2)%2;k++){
          const y=.884+k*.068;
          box(x+s*.37,y+.034,v,.4,.068,.317,color);
          box(x+s*.383,y+.034,v,.38,.045,.31,wax);
        }
        if(j%2===0)for(let k=0;k<5;k++)box(x+s*.329,.295+k*.076,v,.375,.076,.282,cloth[(k+index)%5]);
      }
    }
  }
  function bookshop(side){
    bookCovers();
    for(const sign of [-1,1]){
      const wall=sign<0?left:right,span=Math.abs(wall);
      // Leave the sign and its frame unobstructed on the cashier's side.
      const last=sign===side?2.63:-3.06;
      const count=Math.min(7,1+Math.floor((last-rear-4.65)/1.92));
      for(let j=0;j<count;j++){
        const z=count>1?last-j*(last-rear-4.65)/(count-1):last;
        shelves(wall-sign*.59,z,-sign,j);
        pool(wall-sign*1.08,z,1.48);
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
          newBooks(x,z,j+k);hangingLamp(x,2.45,z);
        }
        if(j||sign===side){
          newBooks(x,.12,j);
          hangingLamp(x,2.45,.12);
        }
      }
    }
  }
  const bakeryPrices=[[480,520,460],[260,320,280]],cocoaPrice=500;
  function register(x,y,z,face){
    // Local +u points into the customer aisle, +v to the reader's right.
    const p=(u,t,v)=>[x+face*u,y+t,z-face*v];
    const part=(u,t,v,w,h,d,c)=>box(...p(u,t,v),w,h,d,c);
    const enamel=cafe?trim:kind==='bakery'?0x82372f:green;
    part(0,.039,0,.44,.078,.49,iron);
    part(.091,.14,0,.21,.124,.452,enamel);
    const deck=u=>.202+(u+.014)*.46;
    const key=(u,v,t=0)=>p(u,deck(u)+t,v);
    g.face(key(-.204,-.226),key(-.014,-.226),key(-.014,.226),key(-.204,.226),slate);
    g.face(p(-.204,.078,-.226),key(-.204,-.226),key(-.204,.226),p(-.204,.078,.226),enamel);
    for(const s of [-1,1]){
      const v=s*.226;
      g.face(p(-.204,.078,v),key(-.204,v),key(-.014,v),p(-.014,.078,v),enamel,0,[0,0,-face*s]);
    }
    // The support stays in the street mesh even below the small-box cutoff.
    turned(...p(.069,.202,0),[[0,.055],[.094,.055,brass]],preview?5:10);
    part(.069,.39,0,.108,.188,.424,enamel);
    const glass=0x102f37;
    for(const s of [-1,1]){
      part(.069+s*.055,.39,0,.006,.139,.376,brass);
      part(.069+s*.059,.39,0,.006,.122,.358,glass);
    }
    if(preview)return;
    part(.069,.483,0,.085,.012,.385,brass);
    part(0,.073,0,.443,.01,.493,brass);
    part(-.221,.039,0,.008,.044,.41,enamel);
    part(-.232,.04,0,.018,.016,.127,brass);
    // Flared key skirts and flat ivory caps follow the same inclined deck.
    for(let i=0;i<3;i++)for(let j=-2;j<=2;j++){
      const u=-.167+i*.056,v=j*.078;
      const corner=(a,b,t)=>key(u+a*(t?.018:.023),v+b*(t?.027:.032),t);
      for(const s of [-1,1]){
        g.face(corner(s,-1,0),corner(s,1,0),corner(s,1,.022),corner(s,-1,.022),oak,0,[face*s,0,0]);
        g.face(corner(-1,s,0),corner(1,s,0),corner(1,s,.022),corner(-1,s,.022),oak,0,[0,0,-face*s]);
      }
      g.face(corner(-1,-1,.022),corner(1,-1,.022),corner(1,1,.022),corner(-1,1,.022),
        j===-2?(i===2?red:brass):wax);
    }
    // A strip of printed paper curls over the slot, clear of the keys.
    part(.018,.206,-.137,.035,.008,.134,iron);
    const slip=(t,v)=>p(.01-.118*t+.064*t*t,.21+.12*t-.013*t*t,-.137+v);
    const ink=(t,v)=>{
      const [u,h,w]=slip(t,v);
      return [u-face*.001,h-.001,w];
    };
    for(let i=0;i<5;i++){
      const a=i/5,b=(i+1)/5;
      g.face(slip(a,-.053),slip(b,-.053),slip(b,.053),slip(a,.053),wax);
      const end=i===4?.041:i%2?.012:.026;
      g.face(ink(a+.07,-.041),ink(a+.12,-.041),ink(a+.12,end),ink(a+.07,end),walnut,0,[-face,0,0]);
    }
    // Both sides read left to right, including the mirrored bakery.
    const amount=String(cafe?cocoaPrice:kind==='bakery'?bakeryPrices[1][1]:0);
    for(const s of [-1,1]){
      const pixel=(v,t)=>p(.069+s*.064,.39+t,s*v);
      const yen=(v,t)=>pixel(v-.117,t);
      for(const d of [-1,1]){
        g.face(yen(0,0),yen(d*.018,.032),yen(d*.026,.032),yen(d*.008,0),brass,0,[face*s,0,0]);
        const t=-.01+d*.008;
        g.face(yen(-.019,t),yen(.019,t),yen(.019,t+.006),yen(-.019,t+.006),brass,0,[face*s,0,0]);
      }
      g.face(yen(-.004,0),yen(.004,0),yen(.004,-.033),yen(-.004,-.033),brass,0,[face*s,0,0]);
      for(const [i,digit] of [...amount].entries())drawDigit(digit,(a,b)=>{
        const v=.093+(i+1-amount.length)*.067+a*.018,t=b*.017;
        const w=a?.004:.016,h=a?.014:.004;
        g.face(pixel(v-w,t-h),pixel(v+w,t-h),pixel(v+w,t+h),pixel(v-w,t+h),0xffd784,1);
      });
    }
  }
  function tray(x,y,z,stack=1){
    // Each tray sits on the preceding lip. Skip the hidden interiors
    // of the stack, keeping the same 24 mm deck under every place setting.
    const tea=kind==='tea',edge=tea?red:walnut;
    let last;
    function ring(t,w,d,c){
      const k=.024;
      const corners=preview?[[-w,-d],[w,-d],[w,d],[-w,d]]:
        [[k-w,-d],[w-k,-d],[w,k-d],[w,d-k],[w-k,d],[k-w,d],[-w,d-k],[-w,k-d]];
      const row=corners.map(([u,v])=>[x+u,y+t,z+v]);
      if(last)for(let i=0;i<row.length;i++){
        const j=(i+1)%row.length;
        g.face(last[i],row[i],row[j],last[j],c);
      }
      last=row;
    }
    ring(0,.238,.31);
    for(let j=0;j<stack;j++){
      const t=j*.04;
      if(!preview)ring(t+.033,.245,.317,edge);
      ring(t+.04,.245,.317,preview?edge:tea?brass:0xd09960);
      ring(t+.04,.238,.31,tea?brass:oak);
    }
    const top=(stack-1)*.04+.024;
    ring(top,.228,.3,edge);
    for(let i=1;i<last.length-1;i++)g.face(last[0],last[i+1],last[i],null,tea?0x572431:0xb77948);
    return y+top;
  }
  function tongs(x,y,z){
    // Bend one strip round the return spring. The wooden grips widen
    // above the tray, with the spring and both scalloped jaws resting on it.
    for(const s of [-1,1]){
      let last;
      const steel=0xb5c9c6;
      function strip(u,v,r,lo,hi,color,angle=0){
        const at=(d,t)=>[x+s*(u+d*r*Math.cos(angle)),y+t,z+v+d*r*Math.sin(angle)];
        const row=[at(1,lo),at(1,hi),at(-1,hi),at(-1,lo)];
        if(s<0)row.reverse();
        if(last)for(let i=0;i<4;i++){
          const j=(i+1)%4;
          g.face(last[i],row[i],row[j],last[j],i===1?color: tone(color,i===3?.53:.81));
        }
        last=row;
      }
      const steps=preview?2:5;
      for(let j=steps;j>=0;j--){
        const a=j*Math.PI/(2*steps);
        strip(.029*Math.cos(a),.151+.029*Math.sin(a),.005,0,.031,steel,a);
      }
      if(!preview){
        strip(.034,.112,.005,.006,.032,steel);
        strip(.035,.103,.013,.003,.038,brass);
        strip(.053,-.047,.013,.003,.038,walnut);
        strip(.054,-.056,.005,.006,.032,brass);
        for(const t of [.14,.86]){
          turned(x+s*(.035+.018*t),y+.038,z+.103-.15*t,[[0,.006],[.002,0,brass]],6);
        }
      }
      strip(.061,-.101,.006,.005,.032,steel);
      strip(.068,-.124,.014,0,.044,steel);
      if(!preview)for(let j=0;j<3;j++){
        const v=-.132-j*.018;
        strip(.065,v,.017,0,.05,steel);
        strip(.068,v-.009,.014,0,.045,steel);
      }
      strip(.064,-.189,.013,0,.041,steel);
      strip(.063,-.198,.007,.006,.03,steel);
      g.face(...last.reverse(),steel);
    }
  }
  function drawDigit(digit,segment){
    const mask=[63,6,91,79,102,109,125,7,127,111][digit];
    [[0,2],[1,1],[1,-1],[0,-2],[-1,-1],[-1,1],[0,0]].forEach(([a,b],i)=>{
      if(mask&(1<<i))segment(a,b);
    });
  }
  function priceCard(x,y,z,face,amount){
    // Ink on one face of a card. Mirror the reading direction together
    // with the counter, and keep the brass clip on the actual tray.
    box(x,y+.008,z,.038,.016,.105,brass);
    box(x,y+.052,z,.012,.082,.138,wax);
    const p=(u,t)=>[x+face*.007,y+t*.77,z-face*u*.77];
    for(const [i,digit] of [...String(amount)].entries()){
      drawDigit(digit,(a,b)=>{
        const u=(i-1)*.05+a*.016,t=.072+b*.015,w=a?.003:.016,h=a?.015:.003;
        g.face(p(u-w,t-h),p(u+w,t-h),p(u+w,t+h),p(u-w,t+h),walnut,0,[face,0,0]);
      });
    }
  }
  function croissant(x,y,z,face){
    // Cross sections follow a crescent in the tray plane. Each fold
    // swells before the next one tucks under it. Flatten the baked base.
    let previous,previousNormals;
    const count=preview?6:30,steps=preview?5:12;
    for(let i=0;i<=count;i++){
      const t=2*i/count-1,a=t*1.42;
      const r=(.081-.071*t*t)*(preview?1:[.83,.99,1,.98,.94][i%5]);
      const row=[],normals=[];
      for(let j=0;j<steps;j++){
        const b=j*tau/steps-(preview?0:tau/4),span=.155+r*Math.cos(b);
        row.push([x+face*(.088-span*Math.cos(a)),y+r*Math.max(0,.61+.84*Math.sin(b)),z+span*Math.sin(a)]);
        if(!preview){
          const slope=.142*t/(1.42*span),c=Math.cos(b);
          const n=[face*(slope*Math.sin(a)-c*Math.cos(a)),Math.sin(b)/.84,c*Math.sin(a)+slope*Math.cos(a)];
          const len=Math.hypot(...n);
          normals.push(n.map(axis=>axis/len));
        }
      }
      if(previous)for(let j=0;j<steps;j++){
        const k=(j+1)%steps,crust=j<steps/2?0xe39a42:0xad5426;
        if(preview)g.face(previous[j],row[j],row[k],previous[k],i%3===1?0xf7bc63:crust,0,
          [-face*Math.cos(a)*Math.cos(j*tau/steps),Math.sin(j*tau/steps),Math.sin(a)*Math.cos(j*tau/steps)]);
        else{
          const put=(q,next)=>propVertex(g,'croissant',(next?row:previous)[q%steps],
            (next?normals:previousNormals)[q%steps],0xda8a3a,(i-1+next)/count,q/steps);
          put(j,0);put(j,1);put(j+1,1);put(j,0);put(j+1,1);put(j+1,0);
        }
      }
      if(!i||i===count)for(let j=1;j<steps-1;j++)g.face(row[0],row[j],row[j+1],null,0xa24a24);
      previous=row;previousNormals=normals;
    }
  }
  function bakeryTray(x,y,z,face,index){
    if(index===1){croissant(x,y,z,face);return}
    if(index===2){
      // Bake the sugar spiral into the crown, avoiding intersecting rods.
      for(const s of [-1,1]){
        const v=z+s*.143;
        turned(x,y,v,preview?[[0,.105],[.084,.116,0xbb632c],[.11,.095,0xe99f4c],[.119,0,0xf3b35a]]:
          [[0,.105],[.013,.114,0xac5021],[.077,.116,0xc9792b],[.101,.108,0xe99f4c],
            [.11,.095,0xeea551],[.117,.036,0xf3b35a],[.119,0,0xf3b35a]],preview?7:24,
          [['crust',0,4],['cinnamon',4,6,true]]);
      }
      return;
    }
    for(const s of [-1,1]){
      const u=x+s*.094;
      g.drift(u,y,z,.084,.128,.25,0xd98a3d,10);
      if(!preview)for(let k=-1;k<=1;k++){
        const t=k?.105:.117;
        rod([u-.035,y+t-.009,z+k*.104-.023],[u+.035,y+t,z+k*.104+.023],.016,cream,6);
      }
    }
  }
  function breadBasket(x,y,z,face){
    // The basket is open above the bottom board. Weave both pairs of
    // sides around the corner uprights so the baguettes can lean out.
    box(x,y+.027,z,.448,.054,.41,walnut);
    for(const s of [-1,1]){
      box(x+s*.222,y+.159,z,.019,.262,.416,oak);
      box(x,y+.159,z+s*.203,.446,.262,.019,oak);
      box(x+s*.222,y+.292,z,.036,.037,.446,0xe3a45e);
      box(x,y+.292,z+s*.203,.452,.037,.036,0xe3a45e);
      if(preview)continue;
      for(const end of [false,true]){
        const p=(u,t,d)=>end?[x+u*.215,y+t,z+s*(.215+d)]:[x+s*(.234+d),y+t,z+u*.2];
        for(let j=-3;j<=3;j++)box(...p(j/3,.153,0),.014,.27,.014,walnut);
        for(let i=0;i<7;i++)for(let j=-3;j<3;j++){
          const at=(k,t)=>p(k/3,.026+i*.036+t,(k+i)%2?.009:-.009);
          g.face(at(j,0),at(j+1,0),at(j+1,.03),at(j,.03),i%2?0xdca464:0xc98647,0,end?[0,0,s]:[s,0,0]);
        }
      }
    }
    for(const side of [-1,1])for(const row of [-1,0,1]){
      const height=.728+.065*Math.cos(row*3+side);
      const p=t=>[x+side*(.079+t*.052),y+.054+height*t,z+row*(.122+t*.044)];
      const stem=(a,b,r,c,d)=>World.prototype.rod.call(g,p(a),p(b),r,c,preview?6:10,d);
      stem(0,.91,.051,0xd78736,.061);
      stem(.91,.985,.061,0xedac58,.04);
      stem(.985,1,.04,0xf7bf6b,0);
      if(!preview)for(const t of [.45,.59,.73,.87]){
        const [a,b,c]=p(t);
        rod([a+face*.046,b-.023,c-.03],[a+face*.046,b+.023,c+.03],.011,cream,5);
      }
    }
  }
  function paperBag(x,y,z,face){
    for(const s of [-1,1]){
      box(x+s*.129,y+.213,z,.009,.426,.3,0xd69e65);
      const p=(u,t)=>[x+u,y+t,z+s*(u?.15:.113)];
      for(const dir of [-1,1])g.face(p(0,0),p(dir*.13,0),p(dir*.13,.426),p(0,.426),
        dir===s?0xaa6b3b:0xb87a48,0,[-dir*.27,0,s*.96]);
      const handle=i=>[x+s*.126,y+.396+.124*Math.sin(i*Math.PI/8),z+.083*Math.cos(i*Math.PI/8)];
      for(let i=0;i<8;i++)wire(handle(i),handle(i+1),.009,walnut);
    }
    box(x,y+.005,z,.253,.01,.269,oak);
    box(x+face*.135,y+.206,z,.009,.158,.154,green);
    if(preview)return;
    const p=(t,v)=>[x+face*.142,y+.206+t,z+v];
    wire(p(-.061,0),p(.062,0),.004,cream);
    for(const s of [-1,1])for(let i=0;i<3;i++){
      const t=i*.03-.039;
      g.face(p(t,0),p(t+.023,.012*s),p(t+.032,.043*s),p(t+.009,.03*s),cream,0,[face,0,0]);
    }
  }
  // Short crosswise service wings step into the back of selected counters.
  // Staff circulate behind them and the front of the till stays accessible.
  function serviceWing(face,center,end,height){
    if(!door?.depth||depth<14||plan.variant===2)return;
    const w=cafe?1.93:1.51,d=.61,z=end-d/2;
    const x=center+face*(cafe?.32:.17);
    box(x,(height-.08)/2,z,w-.083,height-.08,d-.064,trim);
    box(x,height-.04,z,w,.08,d,finish.wood);
    box(x,height-.141,z-d*.46,w-.112,.039,.028,brass);
    g.block(x,z,w,d,height);
    const at=x+face*.32;
    if(cafe){
      mug(at,height,z);mug(at-face*.45,height,z);
    }else{
      for(const i of [-1,0,1])bread(x+face*.39*i,height,z,i+1);
    }
  }
  function bakeryCounter(face){
    const x=-face*2.39;
    box(x,.49,0,1.04,.98,5.38,walnut);
    box(x,1.014,0,1.16,.068,5.5,oak);
    g.block(x,0,1.16,5.5,1.63);
    serviceWing(face,x,-2.75,1.048);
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
        else bakeryTray(u,top,v,face,j);
        if(!preview)priceCard(u+face*.206,top,v+.208,face,bakeryPrices[row][j]);
      }
    }
    breadBasket(x+face*.247,y,-1.513,face);
    register(x,y,-.842,face);
    tray(x+face*.23,y,-2.03);
    for(const v of [-2.29,-1.841])paperBag(x-face*.251,y,v,face);
  }
  function kettle(x,y,z){
    const glaze=id%3===1?0x265650:0x394052;
    const p=(u,t,v=0)=>[x+u,y+t,z+v];
    turned(x,y,z,preview?[[0,.093],[.109,.153,glaze],[.203,.093,glaze],[.24,0,brass]]:[
      [0,.089],[.026,.096,iron],[.039,.124,glaze],[.085,.151,glaze],[.118,.154,glaze],
      [.124,.154,brass],[.158,.146,glaze],[.195,.114,glaze],[.202,.087,iron],
      [.212,.104,brass],[.234,.067,glaze],[.237,.018,glaze],[.252,.015,brass],
      [.267,.031,walnut],[.282,.022,walnut],[.282,0,brass]],preview?8:24,
      [['metal',0,1],['ironware',1,7],['metal',4,5],['metal',7,9],['glaze',9,11],
        ['metal',11,12],['wood',12,14],['metal',14,15,true]]);
    // Sweep the spout up to a hollow, gold-edged mouth. The last two
    // sections return down the bore so the opening reads from a seat.
    const sections=[[.103,.084,.061],[.171,.121,.045],[.196,.179,.029],
      [.223,.217,.034],[.226,.224,.037],[.226,.224,.026],[.206,.188,.019]];
    let last;
    const n=preview?5:16,tilt=35*Math.PI/180;
    const cos=preview?.819:Math.cos(tilt),sin=preview?.574:Math.sin(tilt);
    for(const [i,[u,t,r]] of sections.entries()){
      const row=[];
      for(let j=0;j<n;j++){
        const a=j*tau/n,d=r*Math.cos(a);
        row.push(p(u+d*cos,t-d*sin,r*Math.sin(a)));
      }
      if(i)for(let j=0;j<n;j++){
        const k=(j+1)%n;
        if(preview||i>=4)g.face(last[j],row[j],row[k],last[k],i<4?glaze:i===6?iron:brass);
        else{
          const side=(q,next)=>{
            const a=tau*q/n,c=Math.cos(a),s=Math.sin(a);
            propVertex(g,'glaze',(next?row:last)[q%n],[c*cos,-c*sin,s],glaze,q/n,(i-1+next)/3);
          };
          side(j,0);side(j,1);side(j+1,1);side(j,0);side(j+1,1);side(j+1,0);
        }
        if(i===6)g.face(row[j],p(u,t),row[k],null,dark);
      }
      last=row;
    }
    for(const s of [-1,1]){
      wire(p(0,.138,s*.127),p(0,.186,s*.152),.026,brass);
      if(!preview)rod(p(0,.179,s*.139),p(0,.179,s*.171),.018,iron,8,.012);
    }
    if(!preview){
      // One swept bail with continuous normals. Terminate the wooden grip
      // in brass collars instead of overlapping the ends of short rods.
      const rail=[];
      for(let i=0;i<=24;i++){
        const grip=i>=8&&i<=16;
        if(i===8)rail.push([i-.36,.012,iron],[i-.24,.021,brass],[i-.04,.022,brass]);
        rail.push([i,grip?.022:.012,grip?0xb27039:iron]);
        if(i===16)rail.push([i+.04,.022,brass],[i+.24,.021,brass],[i+.36,.012,brass]);
      }
      function bail(i,j,color){
        const [t,r]=rail[i],a=t*Math.PI/24,b=j*tau/8;
        const c=Math.cos(a),s=Math.sin(a),length=Math.hypot(.153*s,.235*c);
        const normal=[Math.cos(b),Math.sin(b)*.153*s/length,Math.sin(b)*.235*c/length];
        const v=p(r*normal[0],.174+.235*s+r*normal[1],.153*c+r*normal[2]);
        propVertex(g,color===iron||color===brass?'metal':'wood',v,normal,color,t/24,j/8);
      }
      for(let i=1;i<rail.length;i++)for(let j=0;j<8;j++){
        const color=rail[i][2];
        bail(i-1,j,color);bail(i,j,color);bail(i,j+1,color);
        bail(i-1,j,color);bail(i,j+1,color);bail(i-1,j+1,color);
      }
      return;
    }
    const handle=i=>p(0,.174+.235*Math.sin(i*Math.PI/16),.153*Math.cos(i*Math.PI/16));
    for(let i=0;i<16;i++){
      const grip=i>=5&&i<=10;
      wire(handle(i),handle(i+1),grip?.022:.012,grip?(i%2?oak:0xc7864a):iron);
    }
  }
  function teaCup(x,y,z,side,plum){
    // A low foot ring, celadon band and dipped rim around the amber tea.
    const tea=.118;
    turned(x,y,z,preview?[[0,.058],[.132,.085,wax],[.132,0,0x995529]]:[
      [0,.086],[.015,.114,green],[.021,.112,brass],[.016,.048,trim],[.029,.048,cream],
      [.053,.073,wax],[.089,.079,0x78a699],[.097,.08,trim],[.131,.085,wax],
      [.135,.085,brass],[.135,.076,cream],[tea,.074,wax],[tea,0,0x9a5627]],preview?6:18,
      [['glaze',0,1],['metal',1,2],['saucer',2,3,true],['glaze',3,4],['plum',4,8],
        ['metal',8,9],['glaze',9,11],['tea',11,12,true]]);
    const u=x+side*.226;
    turned(u,y,z,[[0,.061],[.018,.088,trim],[.021,.083,brass],[.018,0,wax]],preview?6:10);
    const c=plum?0xe58689:0x99ab53;
    if(preview||!plum)turned(u,y+.018,z,[[0,.049],[.031,.063,c],[.057,.046,c],[.067,0,c]],8);
    if(preview)return;
    hotDrink(x,y+tea,z);
    if(plum){
      // Press five grooves into one piece of rice dough. The folds meet
      // at the gold centre without internal faces between petals.
      const point=(i,t,r)=>{
        const a=i*tau/15,k=i%3?1:.73;
        return [u+r*k*Math.cos(a),y+t,z+r*k*Math.sin(a)];
      };
      for(let i=0;i<15;i++){
        const strip=(a,b,t,r,color)=>g.face(point(i,a,b),point(i,t,r),point(i+1,t,r),point(i+1,a,b),color);
        strip(.018,.048,.043,.068,c);
        strip(.043,.068,.068,.047,i%3?0xf39b9a:c);
        strip(.068,.047,.06,.014,0xf79f9c);
        g.face(point(i,.06,.014),[u,y+.073,z],point(i+1,.06,.014),null,brass);
      }
    }else{
      // A folded leaf and the vein along its centre.
      const a=[u-.062,y+.049,z],b=[u,y+.09,z],d=[u+.062,y+.049,z];
      for(const s of [-1,1])g.face(a,b,d,[u,y+.078,z+s*.043],s<0?pine:0x547537,0,[0,.87,s*.48]);
      for(const end of [a,d])rod(end,b,.002,0x9eac68,4);
    }
    box(u+side*.118,y+.006,z,.013,.012,.172,0xe5ad65);
    rod([u+side*.118,y+.006,z-.086],[u+side*.118,y+.006,z-.114],.008,oak,4,0);
  }
  function teaSetting(x,z,windowSeat=false){
    // A lacquer tray and a handled pot in the middle leave both edges
    // free for cups. The seats use the same height as the seated pose.
    box(x,.589,z,1.87,.092,.99,walnut);
    box(x,.639,z,1.78,.011,.91,oak);
    for(const s of [-1,1])for(const t of [-1,1])box(x+s*.773,.277,z+t*.348,.083,.554,.083,walnut);
    g.block(x,z,1.87,.99,.645);
    kettle(x,tray(x,.645,z),z);
    inspect('pot',x,.85,z);
    for(const s of [-1,1])for(const t of windowSeat?[1]:[-1,1]){
      teaCup(x+s*.523,.645,z+t*.269,s,s!==t);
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
    for(let j=-2;j<=2;j++)box(x,1.25+.254*j,z,3.09,.026,.126,oak);
    // Offset diamonds on both faces of the paper transom. The silhouette
    // of the screen and its footprint remain the same from the aisle.
    if(!preview)for(let j=-5;j<5;j++){
      const u=x+(j+.5)*.285;
      for(const s of [-1,1])for(const t of [-1,1]){
        const a=[u+s*.139,1.631,z],b=[u,1.631+t*.127,z];
        const edge=(p,k)=>[p[0],p[1],p[2]+k*.056];
        g.face(edge(a,-1),edge(a,1),edge(b,1),edge(b,-1),walnut);
        for(const k of [-1,1]){
          const l=edge(a,k),r=edge(b,k);
          g.face(l,r,[r[0],r[1]-.014*t,r[2]],[l[0]-.015*s,l[1],l[2]],walnut,0,[0,0,k]);
        }
      }
    }
    for(const s of [-1,1])box(x+s*1.35,.043,z,.14,.086,.64,walnut);
    g.block(x,z,3.19,.18,2);
  }
  function luggageRack(x,z,color){
    const deck=.5275,rail=deck-.015,belt=.008,cy=deck+belt+.225;
    const leather=0x9a532e,hide=0x67372a,face=-Math.sign(x);
    const at=(u,t,v)=>[x+u,t,z+v];
    const part=(u,t,v,w,h,d,c)=>box(...at(u,t,v),w,h,d,c);
    // Offset the two folding legs along the axle so they pass each other.
    // The shoes meet the floor and the long rails carry the webbing.
    for(const s of [-1,1]){
      part(s*.235,rail-.032,0,.096,.064,1.034,walnut);
      for(const t of [-1,1]){
        const v=s*.404+t*.034;
        turned(x+t*.235,0,z+v,[[0,.043],[.044,.04,iron],[.044,0,dark]],preview?3:8);
        wire(at(t*.235,.034,v),at(-t*.235,rail-.038,v),.029,oak);
      }
      const pivot=(.034+rail-.038)/2;
      wire(at(0,pivot,s*.359),at(0,pivot,s*.449),.018,brass);
      if(!preview)part(0,pivot,s*.464,.054,.054,.016,brass);
    }
    for(const v of preview?[-.26,.26]:[-.26,0,.26]){
      part(0,deck-.0075,v,.574,.015,.096,hide);
      if(!preview)for(const s of [-1,1]){
        part(s*.285,rail-.023,v,.008,.046,.096,hide);
        part(s*.29,rail-.028,v,.005,.012,.051,brass);
      }
    }
    // Sweep the two halves of a leather case along X. Round the ends in
    // the YZ plane, then bevel the broad panels and bind the centre seam.
    const steps=preview?1:4;
    let last;
    function shell(u,r,c){
      const row=[];
      for(let i=0;i<4;i++)for(let j=0;j<=steps;j++){
        const a=(i+j/steps)*tau/4;
        row.push(at(u,cy+(i===0||i===3?.175:-.175)+r*Math.cos(a),
          (i<2?.335:-.335)+r*Math.sin(a)));
      }
      if(last)for(let i=0;i<row.length;i++){
        const j=(i+1)%row.length;
        const guard=!preview&&(u===-.165||u===.185)&&i%(steps+1)<steps;
        if(!preview&&c===color){
          // Continuously round the panel normals across the four corners.
          // Crop the unstitched hide for the short spans beside the lock.
          const corner=i%(steps+1)<steps,side=Math.floor(i/(steps+1));
          const span=corner?.06:side%2?.86:.48;
          const put=(pts,k,t)=>{
            const angle=(Math.floor(k/(steps+1))+k%(steps+1)/steps)*tau/4;
            const n=[0,Math.cos(angle),Math.sin(angle)];
            propVertex(g,'leather',pts[k],n,tone(color,1.13),.07+span*(k===j),.18+.64*t);
          };
          put(last,i,0);put(last,j,0);put(row,j,1);
          put(last,i,0);put(row,j,1);put(row,i,1);
        }else g.face(last[i],last[j],row[j],row[i],guard?leather:c);
      }
      if(Math.abs(u)===.185)for(let i=1;i<row.length-1;i++){
        const sign=Math.sign(u),normal=[sign,0,0];
        if(preview)g.face(row[0],row[i],row[i+1],null,color,0,normal);
        else for(const p of [row[0],row[i],row[i+1]]){
          propVertex(g,'leather',p,normal,tone(color,1.15),.5-sign*(p[2]-z)/.73,.5-(p[1]-cy)/.41);
        }
      }
      last=row;
    }
    if(preview){
      shell(-.185,.05);
      shell(.185,.05,color);
    }else{
      shell(-.185,.03);
      shell(-.165,.05,hide);
      shell(-.011,.05,color);
      shell(-.008,.052,brass);
      shell(.008,.052,hide);
      shell(.011,.05,brass);
      shell(.165,.05,color);
      shell(.185,.03,hide);
    }
    // Only the two leather bands touch the webbing. Follow the bevel
    // around all four edges instead of running a box through the rack.
    for(const s of [-1,1]){
      const v=s*.26;
      if(preview){
        part(0,cy,v,.37+2*belt,.45+2*belt,.054,leather);
        continue;
      }
      function strap(t,pad){
        const w=.185+pad,h=.225+pad,k=.02+pad*.5;
        return [[w,h-k],[w-k,h],[k-w,h],[-w,h-k],[-w,k-h],[k-w,-h],[w-k,-h],[w,k-h]]
          .map(([u,y])=>at(u,cy+y,v+t*.027));
      }
      const a=strap(-1,belt),b=strap(1,belt);
      const p=strap(-1,0),q=strap(1,0);
      for(let i=0;i<8;i++){
        const j=(i+1)%8;
        const dx=a[j][0]-a[i][0],dy=a[j][1]-a[i][1],length=Math.hypot(dx,dy);
        const normal=[dy/length,-dx/length,0];
        const put=(pt,u,t)=>propVertex(g,'strap',pt,normal,leather,u,t);
        put(a[i],0,0);put(a[j],0,1);put(b[j],1,1);
        put(a[i],0,0);put(b[j],1,1);put(b[i],1,0);
        g.face(p[i],p[j],a[j],a[i],hide);
        g.face(q[i],b[i],b[j],q[j],hide);
      }
      for(const t of [-1,1]){
        part(face*.199,.801+t*.039,v,.013,.011,.078,brass);
        part(face*.199,.801,v+t*.034,.013,.071,.011,brass);
      }
      part(face*.201,.817,v,.011,.047,.009,brass);
      for(let j=0;j<3;j++)part(face*.194,.742-j*.023,v,.004,.008,.008,dark);
    }
    // Sweep one continuous grip around both bends. At the ends the
    // section turns vertical and disappears into the brass mount.
    if(!preview)for(const s of [-1,1])part(0,cy+.234,s*.126,.078,.014,.069,brass);
    let grip,gripNormal;
    function handle(v,t,angle,r,c){
      const n=preview?4:10,row=[],normals=[];
      for(let i=0;i<n;i++){
        const a=i*tau/n,b=r*Math.sin(a);
        row.push(at(r*Math.cos(a),t+b*Math.cos(angle),v+b*Math.sin(angle)));
        if(!preview)normals.push([Math.cos(a),b*Math.cos(angle)/r,b*Math.sin(angle)/r]);
      }
      if(grip)for(let i=0;i<n;i++){
        const j=(i+1)%n;
        if(preview)g.face(grip[i],grip[j],row[j],row[i],c);
        else{
          const put=(k,next)=>propVertex(g,c===brass?'metal':'strap',(next?row:grip)[k%n],
            (next?normals:gripNormal)[k%n],c,k/n,next);
          put(i,0);put(i+1,0);put(i+1,1);put(i,0);put(i+1,1);put(i,1);
        }
      }
      grip=row;gripNormal=normals;
    }
    handle(-.126,cy+.225,-tau/4,.015);
    if(preview){
      handle(-.092,1.054,0,.024,brass);
      handle(.092,1.054,0,.024,dark);
    }else{
      handle(-.126,1.02,-tau/4,.015,brass);
      handle(-.116,1.044,-tau/8,.017,hide);
      handle(-.092,1.054,0,.018,hide);
      handle(-.082,1.054,0,.024,brass);
      handle(.082,1.054,0,.024,dark);
      handle(.092,1.054,0,.018,brass);
      handle(.116,1.044,tau/8,.017,hide);
      handle(.126,1.02,tau/4,.015,hide);
    }
    handle(.126,cy+.225,tau/4,.015,brass);
    if(!preview){
      // An enamel luggage badge on the aisle side, under the handle.
      part(face*.188,cy,0,.009,.131,.19,brass);
      part(face*.194,cy,0,.006,.111,.17,0x254859);
      const mark=(v,t,offset)=>at(face*(.198+offset),cy+t,face*v);
      for(const s of [-1,1]){
        const v=s*.027,h=s<0?.032:.012,layer=s<0?0:.001;
        const point=(u,t)=>mark(v+u,t,layer);
        const snow=.052*.021/(h+.043);
        g.face(point(-.052,-.043),point(-snow,h-.021),point(snow,h-.021),point(.052,-.043),
          s<0?0x769b97:0x419181,0,[face,0,0]);
        g.face(point(-snow,h-.021),point(0,h),point(snow,h-.021),null,wax,0,[face,0,0]);
      }
    }
    g.block(x,z,.59,1.034,1.08);
  }
  function workshopWall(side){
    const flowers=kind==='flowers';
    const wall=-side*4.704;
    const at=(u,y,z)=>[wall+side*u,y,z];
    const part=(u,y,z,w,t,d,color,m)=>box(...at(u,y,z),w,t,d,color,m);
    // The back is finished too. In wider shops you can pass behind it.
    part(0,1.61,0,.123,3.22,6.662,trim);
    part(.326,.326,0,.649,.652,6.61,walnut);
    part(.377,.682,0,.812,.066,6.69,finish.wood);
    part(.26,3.252,0,.83,.074,6.81,walnut);
    part(.66,3.251,0,.037,.036,6.8,brass);
    g.block(wall+side*.318,0,.937,6.81,3.29);
    for(const z of [-3.29,-1.916,1.916,3.29])part(.333,1.954,z,.611,2.513,.095,walnut);
    for(let i=-4;i<=4;i++){
      const v=i*.719;
      part(.657,.353,v,.043,.501,.682,finish.wood);
      part(.697,.489,v,.059,.037,.197,brass);
    }
    for(const s of [-1,1]){
      if(Math.abs(side>0?left:right)>6){
        // Finish the reverse as a panelled divider with a brass wall light.
        const v=s*1.46;
        for(const t of [-1,1]){
          part(-.077,1.784,v+t*1.12,.034,2.24,.044,brass);
          part(-.077,1.784+t*1.12,v,.034,.044,2.27,brass);
        }
        part(-.116,2.004,v,.115,.65,.209,walnut);
        part(-.203,2.004,v,.141,.448,.176,0xffdc95,1);
        g.glow(...at(-.31,1.983,v),0xffb574,1.74,.186);
        pool(wall-side*.34,v,1.76);
      }
      const v=s*2.595;
      const shelves=[1.525,2.343,3.131];
      for(const y of shelves){
        part(.381,y,v,.658,.068,1.334,finish.wood);
        part(.707,y,v,.031,.033,1.337,brass);
        part(.56,y-.042,v,.051,.017,1.194,0xffdea9,1);
      }
      for(let j=0;j<3;j++){
        const y=j?shelves[j-1]+.034:.715;
        if(flowers){
          // Allow for the strip light under the board and the tallest
          // winter stem (0.886 m including the petals at full size).
          const scale=(shelves[j]-.07-y)/.886;
          flowerPail(wall+side*.401,y,v-.305,id+j,scale);
          pot(wall+side*.394,y,v+.289,1.16);
        }else if(kind==='gifts'){
          for(const t of [-1,1])parcel(wall+side*.407,v+t*.317,t===s?.458:.376,j===1?green:t===1?cream:red,y);
        }else{
          if(collection==='harbour')sailboat(wall+side*.396,y,v-.287,.541);
          else cottage(wall+side*.396,y,v-.287,.456,j%2?red:green);
          for(let k=0;k<=j+2;k++)part(.38,y+.053+k*.106,v+.29,.301,.105,.452-k*.041,[red,cream,green,brass,slate][k]);
        }
      }
      pool(wall+side*.65,v,1.42);
    }
    // Birch cubbies below the sign. Only light the lip of the upper shelf.
    for(const y of [1.256,1.793])part(.345,y,0,.62,.051,3.78,oak);
    part(.579,1.759,0,.05,.015,3.71,0xffdea9,1);
    for(const s of [-1,0,1]){
      const v=s*1.243;
      if(s)part(.338,1.254,s*.621,.603,1.074,.047,walnut);
      if(flowers){
        for(let k=-1;k<=1;k++){
          const a=v+k*.346;
          pot(wall+side*.4,.715,a,.825,{poinsettia:k===0});
          // Upright rolls of tissue for wrapping stems.
          round(wall+side*.35,1.282,a,.121,.318+.067*(k+1),[cream,0xcb9572,0x80a996][k+1]);
        }
      }else if(kind==='toys'){
        for(let j=0;j<2;j++)for(let k=-1;k<=1;k++){
          const y=j?1.282:.716,a=v+k*.36;
          part(.382,y+.064,a,.271,.128,.271,walnut);
          const color=[green,0xb84130,0x41689a][(s+j+k+3)%3];
          if(j)rod(at(.382,y+.128,a),at(.382,y+.4,a),.163,color,9,.011);
          else part(.382,y+.236,a,.218,.216,.218,color);
        }
      }else for(let j=0;j<2;j++){
        const y=j?1.282:.716;
        for(let k=0;k<4;k++){
          const t=y+.051+k*.101;
          part(.364,t,v,.406,.096,.89-k*.05,[red,green,cream,0xc7965f][(s+j+k+3)%4]);
          part(.576,t,v,.015,.094,.102,brass);
        }
      }
    }
  }
  // Hang the feature over the display footprint, never over a walking route.
  function windowDisplay({x,y,z,w,s}){
    // Shallow plinth on a recessed toe kick. Read from both the street and
    // the aisle, with no opaque back between the display and the glass.
    box(x,.079,z,w-.242,.158,.459,walnut);
    box(x,(y+.082)/2,z,w-.091,y-.234,.548,trim);
    box(x,y-.041,z,w,.082,.635,finish.wood);
    g.block(x,z,w,.635,y+.664);
    for(const t of [-1,1]){
      box(x,y-.135,z+t*.275,w-.132,.022,.017,brass);
      box(x,y-.029,z+t*.311,w-.058,.021,.017,brass);
    }
    const span=Math.min(w*.344,.656);
    if(collection==='bulbs'){
      for(const j of [-1,0,1])paperwhites(x+span*j,y,z,j?.82:1.16);
    }else if(kind==='flowers'){
      for(const j of [-1,0,1])flowerPail(x+span*j,y,z,id+j+2,j?.766:.981);
    }else if(kind==='gifts'){
      if(collection==='ornaments')ornamentStand(x,y,z,red);
      else parcel(x,z,.491,green,y);
      for(const j of [-1,1])parcel(x+span*j,z,j===s?.396:.299,j===s?red:cream,y);
    }else if(collection==='harbour'){
      for(const j of [-1,0,1])sailboat(x+j*span,y,z,span*(j?.72:.95));
    }else{
      for(const j of [-1,0,1])cottage(x+j*span,y,z,j?.324:.441,[red,trim,green][j+1]);
    }
    // A slim rail is hung from two real suspension wires above the sightline.
    for(const t of [-1,1])rod([x+t*w*.42,2.91,z],[x+t*w*.42,h,z],.014,iron,5);
    box(x,2.93,z,w,.067,.085,walnut);
    box(x,2.892,z,w-.11,.017,.05,0xffdc97,1);
    for(let j=-1;j<=1;j++){
      const u=x+j*span,t=2.48+.125*Math.cos(j*2+s);
      wire([u,2.904,z],[u,t+.106,z],.006,brass);
      if(j)star(g,u,t,z,.114);
      else bauble(g,u,t,z,.095,red);
    }
    pool(x,z,1.84);
  }
  // Hang the feature over the display footprint, never over a walking route.
  // The outside pair of downlights leaves the middle free for a silhouette.
  function featureRail(x,z){
    const rail=3.063;
    const at=(u,t,v)=>[x+u,t,z+v];
    const hang=(v,t)=>wire(at(0,rail,v),at(0,t,v),.009,brass);
    box(x,rail,z,.07,.082,2.39,trim);
    for(const s of [-1,1]){
      wire(at(0,rail,s*.962),at(0,h,s*.962),.017,brass);
      const v=s*1.092;
      rod(at(0,rail,v),at(0,2.879,v),.074,brass,10,.143);
      rod(at(0,2.879,v),at(0,2.876,v),.133,cream,10,0,1);
      g.point(...at(0,2.847,v),0xffd195,.107,1.07);
      g.glow(...at(0,2.766,v),0xffbd78,1.43,.134);
      pool(x,z+v,2.31);
    }
    if(collection==='harbour'){
      box(x,rail-.028,z,.946,.048,.076,walnut);
      for(const s of [-1,1])wire(at(s*.443,rail-.03,0),at(s*.443,2.31,0),.009,brass);
      sailboat(x,2.05,z,1,{suspended:true});
    }else if(collection==='bulbs'){
      // Balance a pair of planted bowls on a suspended ash shelf.
      box(x,2.163,z,.548,.049,1.429,finish.wood);
      for(const s of [-1,1]){
        for(const t of [-1,1])wire(at(0,rail,s*.593),at(t*.229,2.147,s*.593),.009,brass);
        paperwhites(x,2.1875,z+s*.351,1.13);
      }
    }else if(collection==='ornaments'){
      for(let i=-2;i<=2;i++){
        const v=i*.386,t=2.269+.168*Math.abs(i);
        hang(v,t+.127);
        if(i%2)bauble(g,x,t,z+v,.116,red);
        else star(g,x,t,z+v,.15);
      }
    }else if(kind==='toys'){
      // Biplane with a pair of fabric wings, bracing, tailplane and propeller.
      for(const v of [-.369,.217])hang(v,v<0?2.556:2.672);
      const body=(u,b,v,w,t,d,c)=>box(...at(u,b,v),w,t,d,c);
      rod(at(0,2.494,-.711),at(0,2.493,.421),.048,red,10,.157);
      rod(at(0,2.493,.418),at(0,2.493,.532),.161,brass,12,.101);
      rod(at(0,2.493,.532),at(0,2.493,.627),.101,walnut,12,.012);
      body(0,2.654,.091,1.292,.046,.304,0x417c96);
      body(0,2.382,.092,1.271,.047,.32,0x417c96);
      body(0,2.515,-.607,.539,.041,.188,cream);
      body(0,2.597,-.62,.038,.209,.142,red);
      for(const s of [-1,1]){
        for(const v of [-.021,.207])wire(at(s*.502,2.38,v),at(s*.542,2.658,v),.018,brass);
        for(const b of [2.382,2.654])body(s*.572,b,.092,.083,.05,.325,cream);
        const prop=(a,w)=>at(s*(.141*a+.91*w),2.493+s*(.309*a-.416*w),.578);
        g.face(prop(0,-.023),prop(.81,-.048),prop(1,0),prop(.83,.049),oak,0,[0,0,1]);
        g.face(prop(0,-.023),prop(.83,.049),prop(0,.023),null,oak,0,[0,0,1]);
        wire(at(s*.119,2.389,.08),at(s*.179,2.214,.093),.021,walnut);
        const hub=u=>at(s*u,2.217,.093);
        if(preview)wire(hub(.145),hub(.205),.066,iron);
        else{
          rod(hub(.145),hub(.205),.066,iron,12);
          rod(hub(.145),hub(.142),.066,walnut,12,0);
          rod(hub(.205),hub(.211),.066,brass,12,.039);
          rod(hub(.211),hub(.214),.039,red,12,0);
          for(const v of [-.021,.207])
            wire(at(s*.195,2.386,v),at(s*.538,2.638,v),.005,cream);
          for(const t of [2.382,2.654])
            wire(at(s*.039,t,.244),at(s*.633,t,.244),.019,brass);
        }
      }
    }else if(kind==='flowers'){
      for(const s of [-1,1]){
        const y=s>0?2.278:2.137,v=s*.496;
        hang(v,2.94);
        const scale=1.222;
        pot(x,y,z+v,scale,{knot:at(0,2.94,v)});
        for(let j=0;j<6;j++){
          const a=(j+.68)*tau/6,dx=Math.cos(a),dz=Math.sin(a);
          const stem=(r,t)=>at(dx*r*scale,y+t*scale,v+dz*r*scale);
          const vine=i=>stem(.159+.027*Math.sin(i*.73),.239-i*.077);
          // Rise out of the soil before curling over the lip.
          wire(stem(.076,.185),stem(.12,.246),.008,green);
          wire(stem(.12,.246),vine(0),.008,green);
          for(let i=0;i<3+j%4;i++){
            const p=vine(i),q=vine(i+1);
            if(!preview)rod(p,q,.012,green,4);
            const t=i%2?1:-1;
            g.face(p,[p[0]+.051*t*dz,p[1]-.036,p[2]-.051*t*dx],
              [q[0]+.117*t*dz,q[1]-.057,q[2]-.117*t*dx],q,i%2?0x59935f:pine,0,[dx,.55,dz]);
          }
        }
      }
    }else{
      hang(0,2.819);
      wreath(x,2.472,z,.346);
      for(const s of [-1,1]){
        hang(s*.694,2.498);
        bauble(g,x,2.353,z+s*.694,.131,s<0?red:brass);
      }
    }
    // Reserve the first print slot for the product card.
    const c=g.art.getContext('2d');
    c.save();c.translate(0,320);
    c.fillStyle='#f3d7a2';c.fillRect(0,0,340,192);
    c.fillStyle=kind==='toys'?'#24476a':kind==='flowers'?'#25554e':'#812d43';
    c.fillRect(7,8,326,176);
    c.lineWidth=2;c.strokeStyle='#d2a661';c.strokeRect(15,17,310,158);
    c.fillStyle='#fbe8c5';c.textAlign='center';c.font='bold 38px Georgia';
    const [title,subtitle]={
      stems:['Winter stems','holly  &  pine'],bulbs:['Paperwhites','winter bulbs'],
      rail:['North Line','express  No. 25'],harbour:['Little harbour','wooden sailboats'],
      parcels:['Gift atelier','paper  &  ribbon'],ornaments:['Tree trimmings','glass  &  brass']
    }[collection];
    c.fillText(title,170,95);
    c.font='italic 22px Georgia';
    c.fillText(subtitle,170,136);
    c.restore();
    box(x,.334,z+1.149,.681,.362,.048,brass);
    print(x,.334,z+1.176,.658,.341,0,4,324,332,184);
  }
  function retailShop(side,bar,offset){
    const {displays,seating,style}=retail;
    const flower=kind==='flowers',toy=kind==='toys';
    workshopWall(side);
    for(let i=-11;i<=11;i++)box(bar+side*.45,.49,offset+i*.17,.046,.89,.084,trim);
    for(const y of [.094,.89])box(bar+side*.477,y,offset,.029,.036,4.062,brass);
    if(collection==='harbour'){
      for(let j=-1;j<=1;j++)sailboat(bar,1.06,offset-.376+j*.918,j===0?.74:.482,{vane:id===20&&j===0});
    }else if(toy){
      trainSet(bar,1.06,offset-.138,false);
      for(const s of [-1,1])cottage(bar+s*.209,1.06,offset-1.486,.337,s<0?red:green);
    }else{
      wrappingKit(bar,1.06,offset,side);
      if(collection==='bulbs')paperwhites(bar,1.06,offset-1.428,1.236);
      else if(collection==='ornaments')ornamentStand(bar,1.06,offset-1.428,red);
      else if(flower)flowerPail(bar,1.06,offset-1.428,id,1.092);
      else parcel(bar,offset-1.428,.528,red,1.06);
    }
    // The bench faces a demonstration instead of an unrelated place setting.
    const x=side*2.66,z=1.38;
    rug(x,z,3.13,3.89,fabric);
    readingSeat(flower?'day':toy?'rock':'settee',x,z+1.398,0,flower?1.16:1.22);
    if(flower){
      readingSeat('chair',x,z-1.294,Math.PI);
      const top=diningTable(x,z,true);
      if(collection==='bulbs')paperwhites(x,top,z,1.28);
      else flowerPail(x,top,z,id+1,1.27);
      for(const t of [-1,1])ribbonRoll(x+t*.366,top,z+t*.174,t<0?red:brass);
    }else{
      const top=coffeeTable(x,z,true);
      if(toy){
        if(collection==='harbour')sailboat(x,top,z,.484);
        else cottage(x,top,z,.433,red);
        for(let j=0;j<6;j++){
          const a=j*tau/6,u=x+.434*Math.cos(a),v=z+.434*Math.sin(a);
          box(u,top+.092,v,.184,.184,.184,[green,trim,brass][j%3]);
          if(j%2)rod([u,top+.184,v],[u,top+.391,v],.153,red,6,.004);
        }
      }else{
        parcel(x,z-.17,.397,green,top);
        for(let j=-1;j<=1;j++)ribbonRoll(x+.238*j,top,z+.299,[red,brass,green][j+1]);
      }
    }
    retailIsland(x,-2.858,toy?0:id);
    // Use the island's protected footprint for the upright ends of the
    // craft bench, railway gantry or greenhouse trellis. Leave the centre
    // clear for the original display and suspended pieces.
    const height=flower?2.68:toy?2.18:2.4;
    const z0=-2.858,base=flower?.59:toy?.69:.78;
    for(const v of [-1,1]){
      const end=z0+v*1.192;
      for(const edge of [-1,1]){
        const p=x+edge*.642;
        box(p,(base+height)/2,end,.067,height-base,.067,trim);
        box(p,height-.098,end,.082,.054,.082,brass);
      }
      box(x,height,end,1.369,.086,.082,trim);
      if(toy){
        for(let j=-2;j<=2;j++){
          const u=x+j*.242;
          g.face([u-.111,height-.04,end],[u+.111,height-.04,end],[u,height-.27,end],
            null,j%2?red:brass,0,[0,0,v]);
        }
      }else if(!flower){
        for(let j=-2;j<=2;j++){
          const u=x+.23*j;
          wire([u,height-.044,end],[u,height-.19,end],.01,brass);
          ribbonRoll(u,height-.24,end,j%2?red:green);
        }
      }
    }
    for(const edge of [-1,1]){
      const u=x+edge*.639;
      box(u,height+.054,z0,.076,.086,2.456,finish.wood);
      if(flower)for(let j=-3;j<=3;j++)box(u,height-.18,z0+j*.34,.041,.421,.052,green);
      else box(u,height-.014,z0,.043,.033,2.277,0xffd392,1);
    }
    if(style===2&&flower)for(let j=-3;j<=3;j++)box(x,height+.102,z0+j*.34,1.34,.047,.063,trim);
    for(const p of displays)retailIsland(p.x,p.z,p.index);
    for(const p of seating)readingSeat(flower?'chair':toy?'rock':'settee',p.x,p.z,p.angle);
    for(const v of [offset-1.344,offset+1.344])hangingLamp(bar,2.51,v);
    hangingLamp(x,2.34,z);
    featureRail(x,-2.858);
    for(const p of displays)hangingLamp(p.x,2.49,p.z);
    for(const p of seating)hangingLamp(p.x,2.57,p.z);
  }

  function deskBell(x,y,z){
    // Leave a narrow gap under the skirt. A central post supports the
    // brass dome and a separate stem carries the thumb button.
    const bronze=0xaa6137;
    turned(x,y,z,preview?[[0,.122],[.039,.13,walnut],[.05,.109,bronze],
      [.09,.103,brass],[.143,.036,brass],[.143,.014,bronze],[.169,.014,iron],
      [.174,.036,brass],[.188,0,brass]]:[
      [0,.122],[.012,.134,dark],[.026,.13,walnut],[.032,.125,brass],
      [.039,.115,walnut],[.039,.045,dark],[.05,.041,iron],[.05,.109,bronze],
      [.057,.114,brass],[.066,.111,bronze],[.09,.103,brass],[.114,.089,brass],
      [.131,.064,brass],[.143,.036,0xffd78a],[.143,.019,bronze],[.15,.014,iron],
      [.169,.014,brass],[.169,.032,bronze],[.178,.036,brass],[.188,.025,brass],
      [.188,0,0xffd78a]],preview?6:32,[['wood',0,2],['metal',2,3],['wood',3,5],
        ['metal',5,9],['chased',9,13],['metal',13,19],['metal',19,20,true]]);
  }
  function keyStand(x,y,z,rows){
    const w=rows===2?.688:.45;
    box(x,y+.022,z,w+.074,.044,.266,walnut);
    box(x,y+.357,z,w,.626,.08,oak);
    box(x,y+.357,z+.046,w-.043,.566,.012,0x493638);
    box(x,y+.685,z,w+.04,.03,.114,walnut);
    for(const t of [.062,.65])box(x,y+t,z+.047,w-.002,.016,.017,brass);
    for(let i=0;i<rows*2;i++){
      const u=x+(i+.5-rows)*(rows===2?.18:.212),peg=y+.487,front=z+.112;
      const radius=.037,wireRadius=.006,pin=.015;
      const centre=peg+pin+wireRadius-radius;
      const p=(a,t,d=0)=>[u+a,centre+t,front+d];
      wire([u,peg,z+.046],[u,peg,z+.14],pin,brass);
      if(!preview){
        rod([u,peg,z+.131],[u,peg,z+.146],.025,brass,8);
        rod([u,peg,z+.146],[u,peg,z+.15],.025,0xaa6137,8,0);
      }
      function ring(a,t,r,w,n){
        const arc=[];
        for(let i=0;i<=n;i++){
          const b=tau*i/n+tau/4;
          arc.push([r*Math.cos(b),r*Math.sin(b),b+tau/4,w]);
        }
        loopGrip(...p(a,t),arc,brass,1,4);
      }
      ring(0,0,radius,wireRadius,preview?6:12);
      // Suspend a chamfered enamel tag and a separate bit key from the ring.
      wire(p(-.026,-.026),p(-.031,-.081),.006,brass);
      const tag=(a,t,d)=>p(a-.031,t-.167,d);
      const corners=[[-.035,-.096],[.035,-.096],[.055,-.072],[.055,.072],
        [.035,.096],[-.035,.096],[-.055,.072],[-.055,-.072]];
      const fob=[green,0x904135,0x41556c,0x794357][i];
      if(preview)World.prototype.box.call(g,...tag(0,0,0),.11,.192,.018,fob);
      else for(let i=0;i<corners.length;i++){
        const [a,t]=corners[i],[b,h]=corners[(i+1)%corners.length];
        const l=tag(a,t,.009),r=tag(b,h,.009);
        g.face(tag(0,0,.009),l,r,null,fob);
        g.face(tag(a,t,-.009),tag(b,h,-.009),r,l,brass);
        g.face(tag(0,0,-.009),tag(b,h,-.009),tag(a,t,-.009),null,fob);
      }
      drawDigit(i+1,(a,b)=>{
        const dx=a*.021-(i===0?.021:0),dy=b*.023,w=a?.004:.021,h=a?.023:.004;
        const ink=(s,t)=>tag(dx+s*w,dy+t*h,.0105);
        g.face(ink(-1,-1),ink(1,-1),ink(1,1),ink(-1,1),wax);
      });
      if(preview){
        wire(p(.026,-.026),p(.052,-.08),.009,brass);
        wire(p(.052,-.08),p(.052,-.219),.009,brass);
        wire(p(.052,-.206),p(.086,-.206),.008,brass);
      }else{
        ring(.052,-.042,.021,.008,8);
        box(...p(.052,-.14),.018,.158,.016,brass);
        box(...p(.071,-.206),.03,.016,.013,brass);
        box(...p(.067,-.181),.02,.016,.013,brass);
      }
    }
  }
  function shop(){
    const side=id%2?1:-1,display=-side,offset=(id%3-1)*.38;
    const theme={books:0x244942,flowers:0x365748,gifts:0x8b2845,toys:0x324668,bakery:0x9b5331,tea:0x324938,inn:0x593648}[kind];
    const name={books:'北 星 書 店',flowers:'冬 青 花 店',gifts:'聖 夜 の 贈 物',toys:'木 の 玩 具',bakery:'冬 の パ ン',tea:'雪 夜 茶 房',inn:'雪 松 旅 館'}[kind];
    const subtitle={books:'HOKUSEI   •   BOOKS',flowers:'HOLLY   &   PINE',gifts:'NOËL   •   GIFTS',toys:'TINSEL   TOYS',bakery:'BOULANGERIE',tea:'WINTER   TEA   HOUSE',inn:'CEDAR   LODGE'}[kind];
    const signWall=retail?display*4.704:display<0?left:right;
    const reception=kind==='inn'&&left<=-8.8&&right>=8.8&&rear<=-14;
    const signZ=retail?0:wallRun(display,0,3.67,1.82);
    // Mount the inn's name behind the desk. The lobby artwork already
    // occupies the end walls. The sign clears the corridor and lamps.
    if(reception)box(3.58,1.99,-2.338,3.67,1.42,.12,brass);
    else if(signZ!=null)box(signWall-display*.14,2.53,signZ,.12,1.42,3.67,brass);
    if(reception||signZ!=null)picture(reception?3.58:signWall-display*.22,reception?1.99:2.53,
      reception?-2.27:signZ,3.56,1.32,reception?0:side,c=>{
      c.fillStyle='#'+theme.toString(16);c.fillRect(0,0,1024,512);
      c.lineWidth=5;c.strokeStyle='#e4bc79';c.strokeRect(22,22,980,468);
      c.textAlign='center';c.fillStyle='#ffeccc';c.font='96px serif';c.fillText(name,512,232);
      c.font='italic 45px Georgia';c.fillText(subtitle,512,353);
    });
    if(kind==='inn'){
      const rows=guestRooms(theme,reception);
      readingSeat('rock',-3.66,1.63,Math.PI/2,1.08);
      readingSeat('arm',-2.01,3.31,0);
      coffeeTable(-2.01,1.63);
      // Reception desk with a brass bell, open register and room keys.
      box(2.62,.49,.85,2.83,.98,.77,walnut);
      const counter=1.016+.095/2;
      box(2.62,1.016,.85,3,.095,.9,oak);
      box(2.62,.94,1.25,2.85,.045,.044,brass);
      for(let j=0;j<13;j++)box(1.39+j*.205,.47,1.25,.174,.81,.04,theme);
      g.block(2.62,.85,3,.9,1.08);
      deskBell(1.65,counter,1);
      openVolume(2.675,counter,.9,true);
      keyStand(3.73,counter,.64,rows);
      return;
    }
    if(kind==='tea'){
      teaRoom();
      return;
    }
    if(kind==='books')bookshop(side);
    if(kind==='bakery'){
      for(let i=0;i<4;i++)shelves(display*4.28,-3.32+i*1.83,side,i);
      bakeryCounter(side);
      for(const v of [-1.82,.04,1.9])hangingLamp(display*2.39,2.48,v);
      for(const z of [-2.69,1.71]){
        hangingLamp(side*2.45,2.28,z);
        diningTable(side*2.45,z);
        for(const s of [-1,1])readingSeat('chair',side*2.45,z+s*1.29,s===1?0:Math.PI);
      }
      return;
    }
    const x=display*2.17,z=offset;
    box(x,.49,z,.88,.98,4.09,kind==='books'?trim:theme);
    box(x,1.01,z,1.06,.1,4.21,kind==='flowers'?cream:oak);
    g.block(x,z,1.06,4.21,1.55);
    register(x,1.06,z+1.542,side);
    if(retail){
      retailShop(side,x,z);
      return;
    }
    // Card catalog drawers have label holders and small brass pulls.
    for(const v of [-1.16,1.16])hangingLamp(x,2.52,z+v);
    const rows=fixture==='library'?3:2,cols=rows===3?7:4;
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const y=.12+(i+.5)*.81/rows,v=z+((j+.5)/cols-.5)*3.94;
      box(x+side*.45,y,v,.037,.81/rows-.02,3.94/cols-.025,rows===3?fabric:oak);
      box(x+side*.476,y+.033,v,.019,.088,.185,brass);
      box(x+side*.487,y+.033,v,.008,.055,.146,wax);
      box(x+side*.495,y-.054,v,.052,.025,.139,brass);
    }
    for(let i=0;i<5;i++){
      const v=z-1.76+i*.64;
      if(i===1){pot(x,1.06,v,1.14);continue}
      for(let j=0;j<2+i%3;j++){
        const u=x+.019*j,y=1.099+j*.078;
        box(u,y,v,.43,.078,.33,[red,green,cream,slate][(i+j)%4]);
        box(u+side*.012,y,v,.427,.05,.31,wax);
      }
    }
  }

  function espressoMachine(x,z){
    // A folded enamel shell around the boiler. The curved cover and the
    // cup warmer face the customer, the groups open onto the staff aisle.
    const p=(u,t,v)=>[x+u,t,z+v];
    const part=(u,t,v,w,h,d,c)=>box(...p(u,t,v),w,h,d,c);
    const metal=fixture==='enamel'?0xc5c6ac:0xd28b5d;
    part(-.094,1.165,0,.916,.07,1.526,iron);
    part(-.151,1.675,0,.706,.194,1.506,iron);
    // The slats and the simplified solid drip tray share a contact plane.
    const plate=preview?.004:.002;
    part(-.323,1.2+plate/2,0,.42,plate,1.46,metal);
    part(.108,1.428,0,.431,.47,1.462,trim);
    const arc=(i,v)=>p(.202+.154*Math.cos(i*Math.PI/12),1.63+.154*Math.sin(i*Math.PI/12),v);
    for(let j=0;j<6;j++){
      g.face(arc(j,-.753),arc(j+1,-.753),arc(j+1,.753),arc(j,.753),trim);
      for(const s of [-1,1])g.face(arc(j,s*.753),p(.202,1.63,s*.753),arc(j+1,s*.753),
        null,metal,0,[0,0,s]);
    }
    part(.336,1.415,0,.039,.431,1.505,trim);
    part(-.141,1.784,0,.72,.024,1.51,metal);
    for(const s of [-1,1]){
      part(.066,1.411,s*.739,.488,.435,.037,metal);
      part(.018,1.815,s*.73,.401,.048,.024,brass);
      part(-.487,1.674,s*.717,.06,.209,.052,metal);
    }
    for(const y of [1.235,1.564])part(.36,y,0,.019,.018,1.49,brass);
    for(let i=-1;i<=1;i++){
      const v=i*.45;
      mug(x-.324,1.204,z+v,'empty',-1);
      mug(x+.034,1.796,z+v,'stored',-1);
      // The lock ring, portafilter and split spouts sit above each cup.
      turned(x-.322,1.429,z+v,[[0,0],[0,.076,iron],[.024,.105,metal],[.071,.107,brass],
        [.082,.091,iron],[.115,.101,slate],[.153,.107,metal]],preview?6:12);
      if(preview)continue;
      for(const s of [-1,1])rod(p(-.322,1.434,v+s*.016),p(-.322,1.386,v+s*.037),.012,metal,6);
      rod(p(-.381,1.479,v+.03),p(-.504,1.457,v+.09),.021,brass,8);
      rod(p(-.481,1.461,v+.079),p(-.616,1.438,v+.157),.028,walnut,8,.036);
      rod(p(-.616,1.438,v+.157),p(-.63,1.436,v+.165),.036,brass,8,0);
      // Each ivory manometer has its own tick marks and pressure needle.
      rod(p(-.5,1.68,v),p(-.537,1.68,v),.081,brass,16,.067);
      rod(p(-.537,1.68,v),p(-.54,1.68,v),.067,wax,16,0);
      const mark=(r,a)=>p(-.542,1.68+r*Math.cos(a),v+r*Math.sin(a));
      for(let k=-3;k<=3;k++)rod(mark(.047,k*.72),mark(.06,k*.72),.003,iron,4);
      rod(mark(0,0),mark(.051,.6+i*.46),.005,red,5,.002);
      for(const s of [-1,1])for(const k of [0,1]){
        const pos=v+s*(.12+.049*k);
        rod(p(-.503,1.68,pos),p(-.523,1.68,pos),.019,metal,8,.015);
        rod(p(-.523,1.68,pos),p(-.525,1.68,pos),.015,k?pine:wax,8,0);
      }
    }
    if(preview)return;
    for(const s of [-1,1]){
      // Swivelling wands stop above the slotted drip tray.
      const stem=[p(-.39,1.58,s*.647),p(-.39,1.52,s*.647),p(-.527,1.391,s*.67),p(-.527,1.255,s*.67)];
      for(let j=0;j<3;j++)rod(stem[j],stem[j+1],.014,metal,8);
      rod(stem[1],stem[2],.023,iron,8);
      rod(stem[3],p(-.527,1.229,s*.67),.017,brass,8,.023);
      for(let j=0;j<9;j++)part(.358,1.399,s*(.218+j*.056),.016,.224,.023,walnut);
    }
    for(let j=-15;j<=15;j++)part(-.323,1.203,j*.046,.407,.002,.022,iron);
    rod(p(.35,1.396,0),p(.379,1.396,0),.142,brass,20,.13);
    rod(p(.379,1.396,0),p(.384,1.396,0),.13,trim,20,0);
    // Split coffee bean in relief on the customer side.
    for(const s of [-1,1]){
      const edge=(i,r)=>{
        const a=i*Math.PI/8,t=.092*Math.cos(a),b=.011*Math.sin(2*a)+s*(.007+r*Math.sin(a));
        return p(.387+r*.077,1.396+t*.87-b*.5,b*.87+t*.5);
      };
      for(let j=0;j<8;j++)g.face(edge(j,0),edge(j,.048),edge(j+1,.048),edge(j+1,0),brass,0,[1,0,0]);
    }
  }
  function frenchPress(x,y,z){
    const steel=0xb3bfc1,coffee=0x532d20,n=preview?8:24;
    const p=(u,t,v=0)=>[x+u,y+t,z+v];
    // Two steel bands carry both ends of the handle. Stop the coffee at
    // the meniscus and leave the upper part of the beaker clear of it.
    turned(x,y,z,preview?[[0,.103],[.064,.105,iron],[.19,.097,coffee],[.23,.097,steel]]:[
      [0,.103],[.009,.111,iron],[.02,.111,steel],[.025,.105,iron],
      [.064,.105,slate],[.069,.097,brass],[.18,.097,coffee],[.19,.097,0x955027],
      [.195,.097,0xedbb85],[.23,.097,0x929fa1]],n,[['metal',0,5],['beaker',5,9]]);
    if(!preview)for(const s of [-1,1])for(const t of [-1,1]){
      const brace=h=>p(s*.071,h,t*.071);
      rod(brace(.047),brace(.245),.006,steel,5);
    }
    // Pull one sector of the rolled rim out into a pouring lip. Return
    // down the inside of the spout to the dark well beneath the lid.
    let last;
    for(const [t,r,out,lift,c] of [[.23,.097,0,0],[.235,.105,0,0,brass],
      [.269,.105,.053,.023,iron],[.269,.095,.053,.023,steel],
      [.255,.09,.03,.013,slate],[.255,.085,0,0,dark]]){
      const row=[];
      for(let i=0;i<n;i++){
        const a=tau*i/n,d=Math.abs(i-n/2),tip=d===0?1:!preview&&d===1?.29:0;
        row.push(p(r*Math.cos(a)-tip*out,t+tip*lift,r*Math.sin(a)));
      }
      if(last)for(let i=0;i<n;i++){
        const j=(i+1)%n;
        g.face(last[i],row[i],row[j],last[j],c);
      }
      last=row;
    }
    turned(x,y,z,preview?[[.255,.085],[.304,.012,iron],[.374,.012,brass],
      [.399,.038,walnut],[.415,0,oak]]:[
      [.255,.085],[.277,.089,iron],[.287,.07,steel],[.294,.029,iron],
      [.304,.024,brass],[.304,.012,iron],[.374,.012,steel],[.38,.025,brass],
      [.39,.037,walnut],[.405,.038,oak],[.415,.027,walnut],[.415,0,oak]],n,
      [['metal',0,7],['wood',7,10],['wood',10,11,true]]);
    loopGrip(x,y,z,preview?[[.091,.05,0,.016],[.185,.064,.94,.018],
      [.185,.221,2.19,.018],[.091,.25,Math.PI,.016]]:[
      [.091,.05,0,.014],[.148,.05,0,.014,steel],[.176,.063,.74,.015,brass],
      [.189,.09,1.57,.019],[.189,.193,1.57,.021],[.178,.224,2.32,.019],
      [.148,.25,2.87,.014,brass],[.091,.25,Math.PI,.014,steel]],walnut,1,10,'wood');
  }
  function coffeeTin(x,y,z,color,rearShelf=false){
    const r=rearShelf?.103:.095,h=rearShelf?.257:.29,top=h+(rearShelf?.026:.043);
    // The body and rolled lid share one section, with no hidden discs
    // inside the can. The inset lid catches the light above eye level.
    turned(x,y,z,preview?[[0,r],[h,r,color],[top,r+.009,brass],[top,0,brass]]:[
      [0,r-.004],[.009,r,brass],[h-.005,r,color],[h,r+.009,brass],
      [top-.006,r+.009,0xb4733c],[top,r+.004,brass],[top-.005,0,brass]],preview?5:20,
      [['metal',0,1],['glaze',1,2],['metal',2,5],['metal',5,6,true]]);
    if(preview)return;
    // Bend the printed stock over six actual facets. The aisle changes
    // direction on the back wall, but the paper always reads left to right.
    const height=y+h*.52;
    function paper(i,v){
      const angle=i*tau/20,c=Math.cos(angle),s=Math.sin(angle);
      const n=rearShelf?[s,0,c]:[c,0,-s];
      propVertex(g,'label',[x+(r+.001)*n[0],height+(.5-v)*.16,z+(r+.001)*n[2]],n,wax,.5+i/6,v);
    }
    for(let i=-3;i<3;i++){
      paper(i,0);paper(i,1);paper(i+1,1);
      paper(i,0);paper(i+1,1);paper(i+1,0);
    }
  }
  function lounge(){
    // Coffee bar, two shelves of cakes and a chalkboard painted at load.
    const bar=-2.72;
    for(const z of [-2.57,0,2.57])hangingLamp(bar,2.59,z);
    box(bar,.53,0,1.13,1.06,7.4,walnut);
    for(let j=-17;j<=17;j++)box(bar+.576,.54,j*.21,.04,.96,.184,j%2?oak:0xb37b49);
    for(const y of [.13,.92])box(bar+.61,y,0,.08,.042,7.4,brass);
    box(bar,1.08,0,1.31,.1,7.54,cream);
    g.block(bar,0,1.31,7.54,1.96);
    serviceWing(1,bar,-3.77,1.13);
    register(bar,1.13,.05,1);
    tongs(bar-.36,tray(bar-.36,1.13,1.16),1.16);
    tray(bar-.36,1.13,2.29,4);
    for(const z of [-3.21,-2.43]){
      const top=tray(bar+.227,1.13,z);
      mug(bar+.23,top,z+.163);pastry(bar+.23,top,z-.12,1);
    }
    for(const y of [1.14,1.48,1.83]){
      box(bar+.294,y,1.93,.62,.043,2.85,dark);
      box(bar+.615,y,1.93,.035,.034,2.89,brass);
      if(y>1.2)box(bar+.51,y-.031,1.93,.033,.016,2.72,0xffd38b,1);
      if(y<1.8)for(let k=0;k<7;k++){
        const type=(k+(y>1.3?1:0))%3,v=.78+k*.38;
        pastry(bar+.32,y+.0215,v,type);
        if(!preview)priceCard(bar+.58,y+.0215,v+.132,1,[620,580,550][type]);
      }
    }
    for(const z of [.515,1.79,3.346])for(const x of [bar,bar+.58])box(x,1.5,z,.035,.73,.035,brass);
    espressoMachine(bar,-1.18);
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
        for(let i=-3;i<=3;i++)coffeeTin(-4.63,y+.057/2,z+i*.29,i%2?green:red);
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
        c.textAlign='right';c.font='italic 35px Georgia';c.fillText('¥ '+[cocoaPrice,480,400,620,580,550][i],x+394,y);
      }
    });
    g.panel(bar+.651,.58,2.04,2.05,.54,4,1,.94);
    if(!door?.sideWindows?.some(([a,b,,,u])=>u>0&&a< -5.42*door.length&&b> -6.54*door.length))
      g.panel(right-.17,2.02,.03,1.11,1.59,15,-1);
    for(const z of [-3.68,-.56,2.56]){
      hangingLamp(3,2.32,z);
      if(z===-.56){
        for(const s of [-1,1])readingSeat('chair',3+s*1.29,z,-s*Math.PI/2);
        diningTable(3,z);
        continue;
      }
      readingSeat('settee',3,z+1.29,0,1.21);
      const surface=.76+.11/2,runner=.016;
      box(3,.76,z,1.83,.11,1.1,oak);
      box(3,.38,z,.37,.72,.43,dark);
      g.block(3,z,1.83,1.1,.82);
      box(3,surface+runner/2,z,.35,runner,1.12,fabric);
      for(const s of [-1,1]){
        mug(3+s*.527,surface,z-.15);
        pastry(3+s*.527,surface,z+.204,s+1);
      }
      if(z<0)pot(3,surface+runner,z-.22,.84,{poinsettia:true});
      else frenchPress(3,surface+runner,z-.128);
      box(3,.055,z,.82,.11,.81,walnut);
    }
  }

  function sideboard(x,z){
    const side=Math.sign(x),wall=side<0?left:right;
    if(Math.abs(wall-x)<1){
      const v=wallRun(side,z,2.32,0);
      // Do not push the cabinet into the next seating group when the
      // window has no nearby free section of wall.
      if(v==null||Math.abs(v-z)>2.5)return;
      z=v;
    }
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
    if(variant===0)bouquet(x,.916,z-.661);
    else if(kind==='bakery'||kind==='cafe'){
      const y=tray(x,.916,z-.63,variant+1);
      if(kind==='bakery')tongs(x,y,z-.63);
      else for(const v of [-.76,-.5])mug(x,y,z+v,'empty',face);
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
  // Four continuous strips leave an actual recess through the counter.
  // The liner meets the lower cabinet and the waste sits inside the bowl.
  function sink(x,z,w,d,cx,cz,bw,bd,top,finish,liner){
    const l=cx-bw/2,r=cx+bw/2,a=cz-bd/2,b=cz+bd/2;
    const strip=(x0,x1,z0,z1)=>{
      const u=(x0+x1)/2,v=(z0+z1)/2;
      box(u,top-.119,v,x1-x0,.11,z1-z0,walnut);
      box(u,top-.032,v,x1-x0,.064,z1-z0,finish);
    };
    strip(x-w/2,l,z-d/2,z+d/2);strip(r,x+w/2,z-d/2,z+d/2);
    strip(l,r,z-d/2,a);strip(l,r,b,z+d/2);
    box(cx,top-.163,cz,bw,.022,bd,liner);
    for(const s of [-1,1]){
      box(cx+s*(bw/2-.012),top-.074,cz,.024,.156,bd,liner);
      box(cx,top-.074,cz+s*(bd/2-.012),bw-.048,.156,.024,liner);
    }
    round(cx,top-.152,cz,.047,.007,iron);
    round(cx,top-.143,cz,.033,.005,slate);
  }
  function vanity(x,z,w,d){
    box(x,.373,z,w-.07,.746,d-.061,walnut);
    for(const s of [-1,1]){
      box(x+s*(w/4-.02),.395,z+d/2-.019,w/2-.064,.673,.036,green);
      box(x+s*.081,.575,z+d/2+.019,.034,.191,.046,brass);
    }
    sink(x,z,w,d,x,z+.071,w*.551,d*.541,.92,cream,wax);
    const v=z-d/2+.112;
    round(x,.92,v,.054,.043,brass);
    wire([x,.956,v],[x,1.171,v],.026,brass);
    wire([x,1.17,v],[x,1.17,z+.046],.026,brass);
    wire([x,1.17,z+.046],[x,1.105,z+.046],.026,brass);
    for(const s of [-1,1])round(x+s*.141,.92,v,.039,.074,brass);
  }
  function slidingDoor(doors,x,z,side,finish,ceiling){
    const strip=(u,y,v,w,h,d,color)=>box(x+(side?v:u),y,z+(side?u:v),side?d:w,h,side?w:d,color);
    for(const n of [-1,1]){
      if(finish){
        // A split jamb leaves a 13 cm pocket for the 11.5 cm pull.
        for(const face of [-1,1])strip(n*.885,1.09,face*.095,.094,2.18,.06,walnut);
      }else strip(n*.885,1.09,0,.094,2.18,.25,walnut);
    }
    strip(0,(2.24+ceiling)/2,0,1.8,ceiling-2.24,.16,0xd4b491);
    strip(0,2.23,0,1.94,.11,.26,oak);
    if(!finish)return;
    // Two leaves retract inside the wall. The signed second texture
    // coordinate selects the door and direction on untextured timber.
    const slot=doors.push({x,z,side});
    strip(0,.012,0,1.676,.024,.19,brass);
    strip(0,2.16,0,1.8,.038,.096,iron);
    for(const dir of [-1,1]){
      const start=g.data.n,u=dir*.43;
      strip(u,1.083,0,.86,2.11,.052,walnut);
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
        // Half steps fit all eight leaves below the packed upper bound of 8.
        g.data.data[j]=dir*(2+(slot-1)*(levels?1:.5));
      }
    }
  }
  // Public circulation runs to the back. Private rooms run
  // all the way to the exterior walls. All coordinates are entrance-local.
  function guestRooms(theme,suites){
    const rows=suites?2:1,hall=suites?1.36:.83,start=suites?-2.48:-1.09;
    const pitch=(start-rear)/rows;
    const doors=g.roomDoors=[];
    function partition(x,z,w,d,pocket=false,color=0xcda17e){
      const side=w<d;
      for(const sign of [-1,1]){
        // Leave the centre hollow for the door and its recessed pull.
        const skin=(y,height,t,c)=>box(x+(side?sign*(.066+t/2):0),y,z+(side?0:sign*(.066+t/2)),
          side?t:w,height,side?d:t,c);
        skin(h*.5,h,.014,color);
        skin(.51,1.02,.026,walnut);
        for(const y of [.11,1.02,h-.13])skin(y,.065,.045,oak);
        skin(1.07,.022,.038,brass);
      }
      if(!pocket)box(x,h/2,z,side?.132:w,h,side?d:.132,walnut);
      g.block(x,z,w,d,h);
    }
    const cross=(s,z,lo,hi,pocket)=>partition(s*(lo+hi)/2,z,hi-lo,.16,pocket);
    const along=(s,x,lo,hi,pocket)=>partition(s*x,(lo+hi)/2,.16,hi-lo,pocket);
    if(suites){
      // No through traffic in the sleeping area. The runner ends at
      // the rear window, or a landscape print on the blank elevation.
      rug(0,(start+rear)/2,1.64,start-rear-.9,theme);
      if(!door.rearWindows?.length)framedView(0,1.83,rear+.14,1.7,0,1);
      for(const s of [-1,1]){
        const wall=s<0?-left:right,center=s*(wall*.5+1.76);
        rug(center,1.52,3.77,4.71,s<0?green:theme);
        coffeeTable(center,1.52);
        readingSeat('arm',center,3.18);
        readingSeat('arm',center,-.14,Math.PI);
        pendant(center,1.52,h);
        sideboard(s*(wall-.83),-.48);
        framedView(s*(wall-.08),2.06,-.48,1.58,-s,2);
      }
      for(const x of [-2.01,2.62])hangingLamp(x,2.53,x<0?1.63:.85);
      for(const z of [-1.25,3.64])hangingLamp(0,2.64,z);
    }
    for(let row=0;row<rows;row++){
      const near=start-row*pitch,far=near-pitch,entry=near-1.94;
      pendant(0,entry,h);
      if(suites)pendant(0,far+1.8,h);
      for(const s of [-1,1]){
        const span=s<0?-left:right,number=2*row+(s<0?1:2);
        const accent=[green,0x904135,0x41556c,0x794357][number-1];
        cross(s,near,hall-.08,span);
        if(suites&&!row){
          // Latticed, frosted borrowed lights above the desk bring
          // lobby light into the front pair without exposing the beds.
          const u=s*(span-2.12);
          for(const face of [-1,1]){
            box(u,2.704,near+face*.089,2.46,.819,.038,walnut);
            box(u,2.704,near+face*.112,2.31,.669,.017,0xffe2b0,1);
            for(let i=-2;i<=2;i++)box(u+i*.389,2.704,near+face*.131,.033,.672,.027,oak);
            box(u,2.811,near+face*.132,2.31,.035,.028,oak);
          }
        }
        along(s,hall,far+.08,entry-.9,true);
        along(s,hall,entry+.9,near-.08,true);
        slidingDoor(doors,s*hall,entry,true,accent,h);
        // A brass numeral on the corridor side, matched to the fob.
        const sign=s*(hall-.134),v=entry+1.24;
        box(sign,1.6,v,.065,.354,.294,walnut);
        drawDigit(number,(a,b)=>box(sign-s*.036,1.6+b*.043,v+s*(a-(number===1?1:0))*.053,
          .014,a?.079:.018,a?.018:.092,brass));
        if(suites){
          // Wardrobe as an entry screen. A full-height return hides the
          // pillows from the corridor at both open and closed doors.
          const closet=near-1.56;
          box(s*4.28,1.23,closet,.65,2.46,2.75,walnut);
          g.block(s*4.28,closet,.65,2.75,2.46);
          // The case stands below a coat rail, beside the two operable
          // cabinet leaves. Keep the full return for the privacy screen.
          for(const k of [-1,1]){
            box(s*3.938,1.25,closet-.678+k*.332,.046,2.28,.642,oak);
            box(s*3.89,1.29,closet-.678+k*.074,.052,.41,.038,brass);
          }
          box(s*3.849,2.186,near-.82,.218,.069,1.24,oak);
          for(const k of [-1,0,1]){
            const v=near-.82+k*.419;
            wire([s*3.952,1.84,v],[s*3.831,1.878,v],.024,brass);
            round(s*3.831,1.869,v,.035,.043,brass);
          }
          box(s*4.617,1.42,closet,.036,1.68,.94,brass);
          box(s*4.641,1.42,closet,.016,1.59,.856,0x91acb7);
          luggageRack(s*3.54,near-.82,accent);
          pendant(s*2.57,entry,h);
          // Adjacent service walls put all four bathrooms along the
          // corridor. Keep plumbing out of the window and sleeping bays.
          const bath=far+3.15;
          along(s,4.96,far+.08,bath-.08);
          cross(s,bath,1.44,2.26,true);
          cross(s,bath,4.06,5.04,true);
          slidingDoor(doors,s*3.16,bath,false,0x547274,h);
          box(s*3.16,.01,far+1.62,3.43,.02,2.89,0x8b9a97);
          box(s*2.12,.069,far+1.04,1.24,.098,1.29,cream);
          round(s*2.12,.118,far+1.04,.079,.008,iron);
          box(s*2.77,1.12,far+1.04,.056,2.2,1.29,0x7d999c);
          for(const t of [.397,1.68])box(s*2.77,1.12,far+t,.074,2.2,.043,brass);
          wire([s*1.43,2.19,far+1.04],[s*1.95,2.19,far+1.04],.027,brass);
          round(s*1.95,2.12,far+1.04,.136,.071,brass);
          box(s*1.46,1.05,far+1.04,.086,.15,.281,brass);
          g.block(s*2.14,far+1.04,1.32,1.33,2.24);
          box(s*1.65,.51,far+2.38,.38,.98,.642,wax);
          box(s*1.65,1.012,far+2.38,.41,.053,.69,cream);
          rod([s*2.035,.02,far+2.38],[s*2.035,.42,far+2.38],.2,wax,14,.318);
          round(s*2.035,.42,far+2.38,.333,.059,cream,14);
          g.block(s*1.93,far+2.38,.96,.69,1.04);
          vanity(s*3.94,far+.763,1.49,.84);
          g.block(s*3.94,far+.763,1.49,.84,1.22);
          box(s*3.94,1.62,far+.174,1.24,.83,.135,oak);
          box(s*3.94,1.62,far+.247,1.15,.744,.018,0x8da7ac);
          box(s*3.94,2.069,far+.213,1.244,.068,.226,brass);
          box(s*3.94,2.05,far+.326,1.143,.041,.023,wax,1);
          pendant(s*3.45,far+1.85,h);
          // Small writing table against the inside cross wall.
          const desk=s*(span-2.12);
          box(desk,.775,near-.61,2.15,.09,.92,oak);
          for(const u of [-.951,.951])for(const v of [-.36,.36])box(desk+u,.365,near-.61+v,.081,.73,.081,walnut);
          g.block(desk,near-.61,2.15,.92,.82);
          deskLight(desk+s*.735,near-.44);
          box(desk,.841,near-.738,.426,.042,.264,accent);
          mug(desk-s*.723,.82,near-.688);
          readingSeat('arm',desk,near-1.91,Math.PI);
          framedView(s*(span-.08),1.86,near-1.41,1.55,-s,number%3);
          if(span>10.55){
            sideboard(s*(span-.83),far+pitch*.48);
            readingSeat('rock',s*5.68,near-1.14,s*.55);
          }
        }
        const x=s*(suites?(span+4.96)/2:2.58),base=far+(suites?.49:.61),z=base+1.44;
        const stand=x+s*1.325;
        box(x,1.11,base,2.34,1.94,.168,walnut);
        for(let i=-4;i<=4;i++)box(x+i*.24,1.352,base+.098,.223,1.35,.033,accent);
        for(const y of [.71,2.047])box(x,y,base+.113,2.27,.033,.031,brass);
        if(!place('bed',x,0,z,0,1.17))box(x,.28,z,1.76,.56,2.4,walnut);
        g.block(x,z,1.77,2.42,1.3);
        g.beds.push({x,z:z-.62,yaw:Math.PI,roomSide:s,number});
        box(x,.612,z-.01,1.62,.246,2.185,wax);
        box(x,.726,z+.255,1.64,.04,1.56,cream);
        for(const v of [-.378,.378])g.drift(x+v,.734,z-.749,.366,.101,.244,wax,14);
        box(x,.764,z+.68,1.646,.038,.51,accent);
        for(const v of [-.177,.177])box(x,.785,z+.68+v,1.648,.006,.029,brass);
        box(stand,.34,z-.51,.66,.68,.67,oak);
        candle(stand,.68,z-.51,1.28);
        g.block(stand,z-.51,.66,.67,1);
        if(suites){
          const v=z+2.04;
          rug(x,v,3.31,1.24,accent);
          pendant(x,v,h);
          // Fill the gap behind the headboard right down to the baseboard.
          box(x,.865,far+.278,2.32,.451,.284,walnut);
          box(x,1.6,far+.278,2.32,.999,.284,accent);
          for(const u of [-.88,.88]){
            wire([x+u,1.65,base+.11],[x+u,1.65,base+.39],.019,brass);
            rod([x+u,1.488,base+.39],[x+u,1.692,base+.39],.128,cream,12,.087,1);
            pool(x+u,base+.48,1.45);
          }
        }else{
          luggageRack(s*4.199,z+.93,accent);
          pendant(x,z+1.4,h);
        }
      }
    }
    return rows;
  }
  function teaRoom(){
    if(right>=8.6){
      // The till faces the entrance aisle. A server can pass from the
      // tea tins to the hot water and leave at either end of the bar.
      const x=5.71,z=2.669;
      box(x,.489,z,.837,.978,3.014,walnut);
      box(x,1.016,z,.962,.076,3.12,oak);
      g.block(x,z,.962,3.12,1.55);
      for(let j=-7;j<=7;j++)box(x-.426,.488,z+j*.194,.043,.838,.151,trim);
      register(x,1.054,z+.993,-1);
      kettle(x,tray(x,1.054,z+.033),z+.033);
      for(let j=-1;j<=1;j++){
        const v=z-.942+j*.327;
        round(x,1.054,v,.134,.224,j===0?red:green);
        round(x,1.278,v,.141,.032,brass);
        box(x-.134,1.17,v,.011,.135,.089,wax);
      }
      hangingLamp(x,2.37,z);
    }
    const rows=Math.min(3,Math.max(1,Math.floor((depth-5.25)/5.4)));
    for(const s of [-1,1]){
      const wall=s<0?left:right;
      for(let i=0;i<rows;i++){
        const z=.42-i*5.46;
        teaBooth(s*2.86,z);
        hangingLamp(s*2.86,2.21,z);
        // Alternate open reed dividers and paper screens on the same
        // protected footprint, between booths and clear of the seats.
        if((i+plan.variant+(s>0?1:0))%3)teaScreen(s*2.86,z-2.64);
        else{
          const x=s*2.86,v=z-2.64;
          for(const y of [.14,2.19])box(x,y,v,3.19,.14,.16,trim);
          for(let k=-7;k<=7;k++){
            const u=x+k*.214;
            box(u,1.12,v,k%7?.038:.091,2.24,.091,walnut);
          }
          g.block(x,v,3.19,.18,2.26);
        }
        if(Math.abs(wall)>7.8)sideboard(wall-s*.84,z);
      }
      if(Math.abs(wall)>7.8){
        const x=s*5.81,z=rear+2.23;
        teaSetting(x,z,true);
        for(const dir of [-1,1])readingSeat('arm',x+dir*.567,z+1.29);
        hangingLamp(x,2.21,z);
      }
    }
  }
  function diningPair(x,z){
    rug(x,z,2.63,3.71,fabric);
    hangingLamp(x,2.32,z);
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
        if(kind==='bakery'&&k%2===0){
          for(const v of [z-.94,z+.94])shelves(x,v,-s,k);
          hangingLamp(x-s*.93,2.51,z);
        }else if(g.seats.length<=28)diningPair(x,z);
        else {sideboard(x,z);hangingLamp(x,2.51,z)}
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
      for(let j=0;j<3;j++)candle(-4.05,1.56,z+sign*(.68+j*.22),.76+j*.27);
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
  function openVolume(x,y,z,ledger=false){
    if(!ledger)inspect('book',x,y+.064,z);
    // Each page rises from the gutter and settles onto the fore edge.
    // The print follows those same folds, including the outside slopes.
    box(x,y+.009,z,.572,.018,.392,trim);
    const folds=[[0,.041],[.053,.066],[.131,.073],[.218,.058],[.273,.043]];
    for(const s of [-1,1]){
      const p=(u,t,v)=>[x+s*u,y+t,z+v];
      for(let j=1;j<folds.length;j++){
        const [a,h]=folds[j-1],[b,k]=folds[j];
        const page=(u,v,off=0)=>p(u,h+(k-h)*(u-a)/(b-a)+off,v);
        g.face(page(a,-.182),page(a,.182),page(b,.182),page(b,-.182),wax,0,[(h-k)*s/(b-a),1,0]);
        for(const t of [-1,1]){
          const v=t*.182;
          g.face(p(a,.018,v),p(b,.018,v),page(b,v),page(a,v),0xdcbf92,0,[0,0,t]);
        }
        if(preview)continue;
        if(ledger){
          // The ruled lines and the two narrow columns turn with the paper.
          const ink=(l,r,v,w,c,d=.001)=>g.face(page(l,v,d),page(l,v+w,d),
            page(r,v+w,d),page(r,v,d),c,0,[(h-k)*s/(b-a),1,0]);
          const l=Math.max(a,.021),r=Math.min(b,.253);
          for(let i=0;i<9;i++)ink(l,r,-.119+i*.032,i?.002:.006,i?0xa78c71:red);
          for(const u of [.086,.196])if(u>a&&u<b)ink(u,u+.003,-.132,.282,0x9a6047,.0015);
          continue;
        }
        for(let i=0;i<11;i++){
          const v=-.133+.025*i;
          const l=Math.max(a,i?.033:.065),r=Math.min(b,i?.229+.015*Math.cos(4*i+s):.201);
          if(l>=r)continue;
          const line=(u,d)=>page(u,v+d,.0015);
          g.face(line(l,0),line(r,0),line(r,i?.004:.009),line(l,i?.004:.009),i?walnut:red,0,[0,1,0]);
        }
      }
      const [u,t]=folds.at(-1);
      g.face(p(u,.018,-.182),p(u,.018,.182),p(u,t,.182),p(u,t,-.182),cream,0,[s,0,0]);
    }
    if(preview)return;
    if(!ledger){
      box(x,y+.044,z+.037,.017,.005,.431,red);
      box(x,y+.048,z+.232,.019,.005,.015,brass);
    }
    const a=[x+.348,y+.009,z-.142],b=[x+.411,y+.009,z+.113];
    // An even quarter turn puts an edge of the pencil on the desk.
    rod(a,b,.009,0xb94632,8);
    rod(b,[x+.419,y+.009,z+.144],.009,cream,8,.002);
    rod(a,[x+.344,y+.009,z-.16],.009,brass,8);
  }
  function deskLight(x,z){
    const p=(u,t,v=0)=>[x+u,.82+t,z+v];
    turned(x,.82,z,[[0,.131],[.022,.136,walnut],[.044,.109,brass],[.064,.038,brass],
      [.087,.019,walnut],[.389,.019,brass],[.418,.034,walnut],[.441,0,brass]],preview?6:12);
    const rim=(u,j)=>{
      const a=j*Math.PI/10;
      return p(u,.405+.154*Math.sin(a),.043+.135*Math.cos(a));
    };
    for(const s of [-1,1]){
      wire(p(0,.392),p(s*.241,.392),.013,brass);
      wire(p(s*.241,.392),p(s*.241,.463,.043),.013,brass);
      wire(p(s*.241,.463,.043),p(s*.199,.463,.043),.028,brass);
    }
    const shade=id%2?0x1b5a45:0x25475e;
    for(let j=0;j<10;j++){
      g.face(rim(-.217,j),rim(.217,j),rim(.217,j+1),rim(-.217,j+1),shade);
      for(const s of [-1,1])g.face(p(s*.217,.405,.043),rim(s*.217,j),rim(s*.217,j+1),
        null,shade,0,[s,0,0]);
    }
    box(x,1.223,z+.043,.44,.019,.282,brass);
    box(x,1.213,z+.043,.413,.009,.255,cream,1);
    if(!preview){
      wire(p(.176,.402,.105),p(.176,.208,.105),.004,brass);
      turned(x+.176,1.002,z+.105,[[0,0],[.014,.015,walnut],[.032,0,brass]],7);
    }
    g.point(x,1.18,z+.056,0xffcb78,.104,1.14);
    pool(x,z,1.5);
  }
  function writingDesk(x,z){
    box(x,.77,z,2.12,.1,.89,walnut);
    g.block(x,z,2.12,.89,.82);
    for(const s of [-1,1])for(const t of [-1,1])box(x+s*.93,.36,z+t*.33,.085,.72,.085,oak);
    openVolume(x,.82,z+.11);
    deskLight(x-.74,z-.16);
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
    const counter=1.08+.085/2;
    bouquet(4.78,counter,-.31);
    pendant(3.58,-.48,h);
    openVolume(3.22,counter,-.29,true);
    deskBell(2.21,counter,-.22);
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
      bouquet(right-.69,.82,z,true);
    }
    // Face the two seats towards the shared reading table, away from
    // the solid rear wall. There is a clear approach from the lobby.
    const u=-1.615,v=rear+2.07;
    for(const s of [-1,1])readingSeat('arm',u+s*1.785,v,-s*Math.PI/2);
    const top=coffeeTable(u,v,true);
    openVolume(u,top,v);
    mug(u+.43,top,v+.07);
    pendant(u,v,h);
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
    bouquet(x,.83,z,true);pendant(x,z,ceiling);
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
      wire([x,.39,-4.12],[x,1.3,-4.12],.064,brass);
      for(let i=-2;i<=2;i++){
        const y=1.63-.153*Math.abs(i),u=x+i*.246;
        wire([x,1.08,-4.12],[u,y-.09,-4.12],.032,brass);
        wire([u,y-.1,-4.12],[u,y,-4.12],.043,brass);
        candle(u,y,-4.12,1.17);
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
          rod(low(Math.PI-a),low(Math.PI-b),.096,brass);
          // Centre each arcade bay between its two columns.
          if(i<7){
            const rib=t=>[x,5.31+1.76*Math.sin(t),z-2+2*Math.cos(t)];
            rod(rib(a),rib(b),.144,oak);
            rod(rib(Math.PI-a),rib(Math.PI-b),.144,oak);
          }
        }
        box(x,7.21,z,.54,.57,4,walnut);
        box(x,7.02,z,.58,.085,4,brass);
        // Hammer beams and braces carry the barrel vault above the aisle.
        box(x-s*.814,6.64,z,1.998,.219,.264,walnut);
        box(x-s*1.69,6.65,z,.16,.314,.32,brass);
        rod([x,5.21,z],[x-s*1.54,6.58,z],.104,oak,6);
        rod([x-s*1.54,6.64,z],[x-s*1.54,9.27,z],.09,walnut,6);
        rod([x-s*1.54,7.14,z],[x-s*2.83,10.24,z],.082,oak,6);
        for(const y of [6.97,8.94])round(x-s*1.54,y,z,.129,.104,brass,8);
        box(s*8.818,3.83,z,.079,4.48,.077,walnut);
        for(const y of [3.04,4.91])box(s*8.822,y,z,.089,.061,2.15,walnut);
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
      place('arm',3.72*s,.305,-23.6,-s*.65,1.1);
      for(let i=0;i<6;i++)candle(s*(1.85+i*.31),.305,-22.26,1.22+Math.abs(i-2.5)*.65);
    }
    for(const z of [2,-6,-14,-22]){
      rod([0,11.08,z],[0,4.95,z],.043,brass);
      turned(0,5.039,z,[[0,0],[.13,.14,brass],[.36,.068,walnut],[.49,.187,brass],
        [.54,.184,brass],[.68,.067,oak],[1.26,.066,walnut],[1.34,.133,brass],[1.43,0,brass]],12);
      for(let i=0;i<12;i++){
        const p=(j,r=1.37,y=5.3)=>[r*Math.cos(j*tau/12),y,z+r*Math.sin(j*tau/12)];
        wire(p(i),p(i+1),.057,brass);
        wire(p(i,1.31,5.135),p(i+1,1.31,5.135),.029,brass);
        wire(p(i,1.31,5.135),p(i),.032,walnut);
        if(i%3===0){
          wire([0,6.37,z],p(i),.026,brass);
          wire([0,5.24,z],p(i,1.31,5.135),.048,walnut);
        }
        const [x,y,v]=p(i);
        turned(x,5.03,v,[[0,0],[.076,.056,brass],[.197,.039,oak],[.292,.124,brass],[.327,.124,brass],[.327,0,brass]],8);
        candle(x,y+.057,v,.95,true);
      }
      star(g,0,4.94,z,.43);
      g.glow(0,5.22,z,0xffbc64,6,.27);
    }
    box(0,5.6,-26.14,18.3,11.2,.28,0x814b40);
    g.panel(0,8.24,-25.84,4.48,4.48,10,0,1.36);
    if(!preview)g.roseFrame(0,8.24,-25.84,2.24,walnut,brass,0x493030);
    box(0,.15,-23.67,10.37,.31,4.55,oak);
    box(0,.79,-22.94,3.02,1.04,1.14,walnut);
    box(0,1.34,-22.94,3.26,.11,1.33,cream);
    for(const x of [-1.26,-.98,.98,1.26])candle(x,1.395,-22.54,1.12);
    box(0,3.42,-25.47,.17,4.83,.2,brass,1);
    box(0,4.31,-25.47,2.33,.17,.2,brass,1);
    g.block(0,-23.67,10.37,4.55,1.42);
  }

  // Shallow, wall-mounted stock. The sill projects farther than the
  // brackets, so no additional walking clearance is needed below them.
  function backStock(){
    if(kind==='home'||kind==='inn')return;
    const v=rear+.263,flower=kind==='flowers',toy=kind==='toys',gift=kind==='gifts';
    if(flower){
      // Bunches of dried stems, heads down, tied to a rail by the stalks.
      const z=rear+.234;
      rod([-1.98,2.62,z],[1.98,2.62,z],.027,brass,8);
      for(const x of [-1.88,1.88])box(x,2.62,rear+.172,.099,.174,.132,walnut);
      for(let j=-3;j<=3;j++){
        const x=j*.53,h=1.67+.163*Math.sin(2*j+id);
        rod([x,2.61,z],[x,2.37,z],.014,cream,5);
        for(let i=-2;i<=2;i++){
          const a=x+.085*i,b=h+.073*Math.cos(i+j),w=z+.048*Math.sin(i*2);
          rod([x-i*.021,2.464,z],[a,b,w],.012,green,4);
          for(const t of [-1,1])rod([a,b+.118,w],[a+t*.065,b-.085,w],.031,pine,5,.003);
          const c=[0xc85853,0xe7af61,0xb698ba,0xedc79d][(j+id+3)%4];
          rod([a,b+.09,w],[a,b-.086,w],.019,c,6,.059);
          rod([a,b-.086,w],[a,b-.139,w],.059,c,6,.005);
        }
        round(x,2.328,z,.056,.075,0xce945b,7);
      }
      return;
    }
    if(gift){
      // Spools hang in a gradient, each with a loose end.
      for(const x of [-2.72,2.72]){
        for(const s of [-1,1])box(x+s*.862,1.58,v,.057,1.191,.229,walnut);
        for(let j=0;j<2;j++){
          const t=1.394+j*.558;
          rod([x-.929,t,v],[x+.929,t,v],.025,brass,7);
          for(let k=-3;k<=3;k++){
            const u=x+k*.226,c=[red,0xb36456,brass,wax,0x569071,green,0x345279][j?3-k:k+3];
            rod([u-.081,t,v],[u+.081,t,v],.094,c,10);
            for(const s of [-1,1])rod([u+.081*s,t,v],[u+.092*s,t,v],.112,oak,10);
            box(u,t-.117,v+.093,.145,.227+.07*Math.sin(k*3+j),.011,c);
          }
        }
      }
      return;
    }
    if(kind==='tea'){
      // A vertical timber screen with a round moon and open reed silhouettes.
      for(let j=-12;j<=12;j++)box(j*.159,1.82,rear+.164,.071,1.94,.063,walnut);
      rod([0,1.847,rear+.211],[0,1.847,rear+.217],.708,0xffdeb0,32,0,1);
      for(let j=-3;j<=3;j++){
        const x=j*.28;
        rod([x,.93,v],[x*.67,1.827+.357*Math.cos(j*5),v],.023,trim,5,.009);
      }
      return;
    }
    if(cafe){
      // Keep the outer handles clear of the two shelf uprights.
      for(const x of [-1.09,1.09])box(x,1.655,rear+.15,.054,1.41,.08,walnut);
      for(const t of [1.23,1.72,2.21]){
        box(0,t-.029,v,2.64,.058,.29,oak);
        for(let i=-3;i<=3;i++){
          if(t<1.8)mug(i*.329,t,v+.012,'stored',i>0?-1:1);
          else coffeeTin(i*.329,t,v,i%2?trim:walnut,true);
        }
      }
      pool(0,rear+.43,1.65);
      return;
    }
    if(kind==='bakery'){
      // A peg rail for paddles, with the peel blades hanging below.
      box(0,2.476,rear+.166,3.192,.125,.095,walnut);
      for(let i=-2;i<=2;i++){
        const x=i*.609,t=1.47+.26*(i%2),c=i%2?oak:0xb16a3c;
        rod([x,2.48,rear+.199],[x,2.48,rear+.306],.034,brass,8);
        box(x,(2.548+t)/2,v,.083,2.548-t,.044,c);
        box(x,t,v,.448,.541,.059,c);
        for(const s of [-1,1])box(x+s*.137,t,v+.033,.009,.521,.007,walnut);
      }
      return;
    }
    // Books are divided by end stops, while toys have a stepped skyline.
    for(const x of toy?[-2.741,2.741]:[-1.376,1.376]){
      const w=toy?1.968:2.644;
      for(const s of [-1,1])box(x+s*w*.5,1.516,v,.068,1.36,.261,walnut);
      for(let k=0;k<3;k++){
        const t=.948+.448*k;
        box(x,t-.031,v,w,.062,.301,finish.wood);
        if(toy){
          for(let j=-2;j<=2;j++)cottage(x+j*.367,t,v,.247+.055*Math.cos(k+j),
            [red,trim,green,oak][(k+j+id+2)%4]);
        }else for(let j=-9;j<=9;j++){
          const u=x+j*.132,a=.244+.105*Math.abs(Math.sin(j*7+id+k));
          box(u,t+a*.5,v,.117,a,.232,[trim,green,red,cream,slate][(j+10+k+id)%5]);
          if(!preview)box(u,t+.07,v+.119,.082,.018,.008,brass);
        }
      }
    }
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
  }else for(const side of [-1,1]){
    const bay=windowBay(door,left,right,front,side);
    if(retail){
      if(bay)windowDisplay(bay);
      continue;
    }
    const x=bay?.x??side*3.13,w=bay?.w??2.14,y=Math.max(.684,bay?.y??0),z=front-.33;
    box(x,y-.044,z,w,.088,.41,oak);
    for(const sign of [-1,1]){
      box(x+sign*(w*.5-.14),(y-.088)/2,z,.083,y-.088,.33,walnut);
      const u=x+sign*w*.326;
      if(cafe)pot(u,y,z,.836,{poinsettia:sign===-side});
      else if(kind==='bakery')bread(u,y,z,sign>0?1:0);
      else candle(u,y,z,.86);
    }
    if(kind==='books'){
      for(let j=0;j<3;j++){
        box(x+.018*j,y+.042+j*.084,z,.436,.084,.342,[red,trim,green][j]);
        box(x+.018*j,y+.042+j*.084,z,.421,.052,.349,wax);
      }
      // A pair of hardbacks stand back to back. One jacket faces the
      // pavement, the other faces the reader looking out of the window.
      for(const s of [-1,1]){
        const title=(id+side+s+5)%5,t=y+.477;
        box(x,t,z+s*.035,.362,.45,.07,cloth[title]);
        box(x,t+.225,z+s*.035,.344,.004,.05,wax);
        print(x,t,z+s*.072,.362*s,.45,0,title*204+5,323,194,186);
      }
    }else if(cafe||kind==='bakery'){
      turned(x,y,z,preview?[[0,.109],[.127,.058,trim],[.154,.181,brass],[.154,0,wax]]:
        [[0,.115],[.019,.114,trim],[.043,.046,brass],[.113,.034,trim],[.136,.151,trim],
          [.141,.178,brass],[.154,.18,cream],[.154,0,wax]],preview?7:16);
      pastry(x,y+.154,z,side+1);
    }else if(kind==='tea'){
      box(x,y+.013,z,.614,.026,.361,trim);
      kettle(x,y+.026,z);
    }else parcel(x,z,.37,side>0?red:green,y);
    g.block(x,z,w,.41,y);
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
    for(const sign of [-1,1])place('arm',2.49*sign,.255,-4.74,sign*-.61,1.14);
    if(kind==='clock')g.panel(0,5.61,-5.73,1.81,1.81,8,0,1.14);
    box(0,.13,-4.88,6.54,.25,2.1,oak);
    box(0,.74,-4.32,2.8,.96,.71,0xc69257);
    box(0,1.24,-4.32,3,.09,.9,brass);
    g.block(0,-4.89,6.54,2.16,1.35);
    box(0,2.98,-5.56,.14,3.62,.13,brass,1);
    box(0,3.64,-5.56,1.89,.13,.13,brass,1);
    for(const x of [-1.21,-.88,.88,1.21])candle(x,1.285,-4.27,1.45);
  }else{
    if(retail)rug(0,front-1.47,1.916,2.12,fabric);
    else if(kind==='inn')rug(0,2.15,1.62,5.91,fabric);
    else if(!levels&&!['tea','bakery'].includes(kind))rug(0,0,5.42,6.2,fabric);
    if(cafe)lounge();
    else if(kind==='home')apartment();
    else shop();
    // Keep the central aisle clear between the counter and the rear lounge.
    if(cafe||kind==='bakery')diningRoom();
    for(const sign of [-1,1]){
      const wall=sign<0?left:right;
      if(['tea','flowers','cafe','bakery','inn'].includes(kind))continue;
      for(let j=0;j<9;j++){
        const u=wall-sign*(.09+j*.116);
        rod([u,.08,rear+.28],[u,3.3,rear+.28],.084,j%2?fabric:tone(fabric,.7),7,.078);
      }
      box(wall-sign*.55,1.38,rear+.39,1.14,.109,.052,brass);
    }
    backStock();
    if(cafe||kind==='flowers'){
      // Keep even the outer leaves between the panelling and the aisle.
      // The saucer sits behind the raised brass strip on the deeper ledge.
      for(let i=1;i<width/2-1;i++){
        const u=left+.85+i*1.91;
        if((!cafe||Math.abs(u)>1.58)&&(i%2===0||kind==='flowers'))pot(u,ledgeTop,rear+.264,.68);
      }
    }else if(!['books','tea','bakery','inn'].includes(kind)){
      greenery(t=>[mid+(t-.5)*(width-.75),3.19-.38*Math.abs(Math.sin(t*3*Math.PI)),rear+.36],87);
    }
    if(['toys','gifts'].includes(kind))for(const u of [-3,-1.53,0,1.53,3]){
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
    parcel(x+dir*.84,z+.886,.49,red);
    parcel(x+dir*1.43,z+.56,.51,green);
    parcel(x+dir*.33,z+(retail?1.185:1.12),.31,cream);
  }
  if(levels)buildTower();
  function buildTower(){
    const {left:a,right:b,split:m,start:s,turn:t,end:e}=stairs;
    const ceilingHeight=2.89,top=levels.at(-1)+ceilingHeight+.06;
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
    // The circulation, window seats and wet rooms line up on every floor.
    // Keep the alternating 16 / 15 seat counts for existing room IDs.
    const homes=[
      {name:'gallery',color:0x315e54,guest:red,wood:0xad7853,tint:0xddf4db,bed:-9.45,spare:-18.22},
      {name:'vinyl',color:0x384f76,guest:green,wood:0x815741,tint:0xb0cafa,bed:-9.92,spare:-17.53},
      {name:'garden',color:0x914736,guest:0x456d5f,wood:0xc59871,tint:0xffc79d,bed:-9.04,spare:-17.28},
      {name:'harbour',color:0x236571,guest:0x92563e,wood:0x956848,tint:0xb2edf0,bed:-9.68,spare:-17.99}
    ];
    tower.byLevel=levels.map((_,i)=>i?(i-1)%homes.length:null);
    function number(x,y,z,value){
      const text=String(value);
      box(x,y,z,1.04,.73,.063,walnut);
      for(let i=0;i<text.length;i++){
        const u=x+(i-(text.length-1)/2)*.33;
        drawDigit(text[i],(dx,dy)=>box(u+dx*.119,y+dy*.111,z+.037,dx?.033:.23,dx?.204:.034,.018,0xffce78,1));
      }
    }
    for(let i=0;i<levels.length;i++){
      const base=levels[i],next=levels[i+1],home=homes[tower.byLevel[i]],accent=home?.color||green;
      const ceiling=next||top,h=ceiling-base;
      if(i){
        slab(i===1?3.55:levels[i-1]+ceilingHeight,base,home.wood);
        if(i===1)tower.lobbyEnd=g.data.n/12;
        const paint=[wallColor,0xb4beb6,0xb3afbb,0xe2bf9c,0x87a5a2,0xba9d84,0x8c9da6,0xc5c199,0xc0b49d,0x93a693][i]||wallColor;
        // Terminate walls inside the ceiling, below the next finished floor.
        const wallH=ceilingHeight+.03;
        box(right,base+wallH/2,halfway,.17,wallH,inside,paint);
        const corner=door.upperSide?6+door.upperSide[0]/door.length:front;
        box(left,base+wallH/2,(rear+corner)/2,.17,wallH,corner-rear,paint);
        if(corner<front){
          const depth=front-corner,center=(front+corner)*.5;
          box(left,base+.31,center,.17,.62,depth,walnut);
          box(left,base+.62,center,.29,.065,depth,oak);
          box(left,base+wallH-.14,center,.17,.28,depth,cream);
          box(left,base+2.12,center,.15,.045,depth,brass);
          for(let j=0;j<=4;j++)box(left,base+wallH/2,corner+j*depth/4,.17,wallH,.135,iron);
        }
        box(mid,base+wallH/2,rear+.1,width,wallH,.2,accent);
        box(mid,base+.31,front-.07,width,.62,.14,walnut);
        box(mid,base+.62,front-.12,width,.065,.23,oak);
        box(mid,base+wallH-.14,front-.08,width,.28,.18,cream);
        // The frame lines follow the ten exterior bays, including the
        // masonry returns at the two ends of the room.
        const bay=(width+.64)/10;
        for(let j=0;j<=10;j++){
          const x=Math.max(left,Math.min(right,left-.32+j*bay));
          box(x,base+wallH/2,front-.07,.135,wallH,.16,iron);
        }
        box(mid,base+2.12,front-.08,width,.045,.12,brass);
        // Shift the drawn curtains between visits to the same plan.
        const bayIndex=1+(i*3)%8,edge=left-.32+bayIndex*bay;
        for(const sign of [-1,1]){
          const u=edge+sign*bay*.5;
          box(u,base+2.647,front-.179,bay,.103,.098,walnut);
          for(let j=0;j<5;j++){
            const px=edge+sign*(.09+j*.105);
            rod([px,base+.67,front-.124],[px,base+2.637,front-.124],.064,j%2?accent:paint,7,.059);
          }
          box(edge+sign*.303,base+1.23,front-.189,.549,.081,.034,brass);
        }
        // Give each storey a small lived-in sill vignette. The bay and the
        // object rotate independently of the apartment plan, so a repeated
        // home is recognisable from the window side without another heavy
        // furniture layout or a new collision footprint.
        const sillBay=(i*3+2)%10,sillX=left-.32+(sillBay+.5)*bay,sillZ=front-.34;
        box(sillX,base+.628,sillZ,bay*.72,.078,.31,home.wood);
        box(sillX,base+.674,sillZ-.018,bay*.61,.022,.246,cream);
        switch((i-1)%4){
          case 0: pot(sillX,base+.681,sillZ-.037,.56);break;
          case 1: bouquet(sillX,base+.681,sillZ-.037,true);break;
          case 2:
            for(let k=0;k<3;k++)box(sillX-.17+k*.17,base+.735,sillZ-.032,.135,.11,.17,
              [red,green,slate][(i+k)%3]);
            break;
          default: mug(sillX,base+.682,sillZ-.037,'empty',(i%2)?-1:1);
        }
        // Fit blinds between the jambs. An evening shade drops to different
        // heights in each home, clear of the opening sash and the curtains.
        const shadeBay=[6,2,7,4,1,5,3,8,2][i-1];
        const shade=[0xb9afa1,0x8a9598,0xbfb39a,0x9a897c][(i-1)%4];
        for(const j of [shadeBay,shadeBay+1]){
          if(j===sillBay||j===bayIndex||j===bayIndex-1)continue;
          const x=left-.32+(j+.5)*bay,z=front-.216;
          const drop=[.43,1.69,.84,1.16,1.88][(i*3+j)%5];
          box(x,base+2.63,z,bay-.161,.098,.112,walnut);
          box(x,base+2.6-drop/2,z,bay-.208,drop,.025,shade);
          box(x,base+2.6-drop,z,bay-.198,.044,.061,home.wood);
          const pull=x+.5*bay-.105;
          wire([pull,base+2.59,z],[pull,base+1.53,z],.007,walnut);
          box(pull,base+1.51,z,.024,.095,.026,walnut);
        }
        // Only a few owners keep a lamp on the sill. The reading lights
        // beside the two real armchairs already illuminate the lounge.
        const lampBay=[6,-1,5,2,-1,4,-1,6,1][i-1];
        if(lampBay>=0&&lampBay!==sillBay){
          const u=left-.32+(lampBay+.5)*bay,x=u+(i%2?.46:-.46),y=base+.681,z=front-.354;
          box(u,base+.628,z,bay*.72,.078,.47,home.wood);
          box(u,base+.674,z,bay*.68,.018,.44,oak);
          const h=y+.45+.057*(i%3);
          round(x,y,z,.125,.045,walnut,8);
          wire([x,y+.042,z],[x,h,z],.018,brass);
          rod([x,h-.082,z],[x,h+.151,z],.184,0xffe3b2,12,.135,1);
          round(x,h+.142,z,.139,.022,home.wood,10);
          g.glow(x,h,z+.10,0xffcd8a,1.31,.21);
        }
        // Timber reveals run into the room. From below, they break up the
        // underside of the slab and show the distance to the landing lights.
        for(let j=1;j<10;j+=2){
          const x=left-.32+j*bay;
          box(x,base+2.832,front-1.43,.114,.13,2.58,home.wood);
        }
        // Hang the print on the solid pier beyond the corner glazing.
        const frame=[0x9d6b49,0x587d78,0x8c5d77,0x7d7592,0xb07a4e][(i-1)%5];
        const artZ=door.upperSide?corner-1.16:1.48;
        box(left+.078,base+1.86,artZ,.028,.82,.74,frame);
        framedView(left+.094,base+1.86,artZ,.57,1,(i+1)%3);
        // Each landing has its own runner and a lit floor number.
        box(1.4,base+.011,1.99,18.95,.021,1.16,accent);
        for(const v of [1.5,2.48])box(1.4,base+.024,v,18.95,.005,.027,brass);
        for(const x of [-10.1,-3.3,3.45,8.46]){
          box(x,base+2.83,2.29,.86,.12,.51,brass);
          box(x,base+2.744,2.29,.76,.052,.46,cream,1);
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
          if(preview)continue;
          box(x,surface+.006,z,1.62,.012,run,accent);
          box(x,surface+.007,z-side*run*.44,2.35,.014,.036,brass);
          if(j%3===1)g.point(m+side*.12,surface+.21,z,0xffc279,.09,1);
        }
        for(const u of [m+side*.16,m+side*2.24]){
          rod([u,y(0)+.92,t],[u,y(1)+.92,s],.042,brass,8);
          if(preview)continue;
          for(let k=0;k<=6;k++)box(u,y(k/6)+.44,t+(s-t)*k/6,.041,.96,.041,walnut);
        }
      }
    }
    // Build the shared rooms once, then append just the furniture that varies.
    // Each range has its own seats and collision bounds, in local coordinates.
    const saved={seats:g.seats,obstacles:g.obstacles,beds:g.beds,props:g.props};
    function section(build,common){
      const range={mesh:g.data.n/12,light:g.lights.n/8,steam:steam.length/5};
      const shared=lamps;
      if(common)lightPlans.push(lamps=shared.slice());
      for(const key of Object.keys(saved))g[key]=range[key]=common?common[key].slice():[];
      build();
      lamps=shared;
      range.meshEnd=g.data.n/12;range.lightEnd=g.lights.n/8;range.steamEnd=steam.length/5;
      return range;
    }
    function wall(x,z,w,d,color=0xd4b491,pocket=false){
      // Run the moulding across the faces only. Extending the ends as
      // well would double up the trim where two wall segments meet.
      const side=w<d;
      if(pocket){
        // Two 14 mm skins, including the baseboards. The 132 mm cavity
        // continues from the split jamb past the full travel of the pull.
        for(const s of [-1,1]){
          const skin=(y,h,t,c)=>box(x+(side?s*(.066+t/2):0),y,z+(side?0:s*(.066+t/2)),
            side?t:w,h,side?d:t,c);
          skin(1.545,2.75,.014,color);
          skin(.085,.17,.031,walnut);
        }
      }else{
        box(x,1.46,z,w,2.92,d,color);
        box(x,.085,z,w+(side?.034:0),.17,d+(side?0:.034),walnut);
      }
      box(x,2.83,z,w+(side?.044:0),.126,d+(side?0:.044),oak);
      g.block(x,z,w,d,2.92);
    }
    const along=(x,lo,hi,c,pocket)=>wall(x,(lo+hi)/2,.16,hi-lo,c,pocket);
    const across=(z,lo,hi,c,pocket)=>wall((lo+hi)/2,z,hi-lo,.16,c,pocket);
    const doorway=(x,z,side,finish)=>slidingDoor(tower.doors,x,z,side,finish,2.92);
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
    function houseLamp(x,z,name){
      if(name==='gallery'){pendant(x,z);return}
      if(name==='vinyl'){
        // A linear light with a recessed diffuser, over the listening seats.
        for(const s of [-1,1])wire([x+s*.59,ceilingHeight,z],[x+s*.59,2.44,z],.015,brass);
        box(x,2.425,z,1.64,.17,.39,iron);
        box(x,2.356,z,1.67,.036,.42,brass);
        box(x,2.331,z,1.51,.024,.31,cream,1);
      }else if(name==='garden'){
        // Slatted shade. The light source is set back from the open rim.
        wire([x,ceilingHeight,z],[x,2.61,z],.019,walnut);
        rod([x,2.26,z],[x,2.595,z],.27,0xffd593,16,.204,1);
        for(let j=0;j<16;j++){
          const p=(r,y)=>[x+r*Math.cos(j*tau/16),y,z+r*Math.sin(j*tau/16)];
          wire(p(.435,2.207),p(.243,2.605),.018,oak);
        }
        for(const [y,r] of [[2.18,.451],[2.58,.251]])rod([x,y,z],[x,y+.04,z],r,walnut,16);
        round(x,2.25,z,.27,.01,cream,16);
      }else{
        for(const s of [-1,1]){
          const u=x+s*.414,y=2.27+s*.09;
          wire([u,ceilingHeight,z],[u,y+.268,z],.016,iron);
          turned(u,y,z,[[0,0],[0,.266,wax,1],[.032,.27,brass],[.162,.189,0x236571],
            [.223,.067,0x236571],[.298,.064,brass],[.31,0,iron]],14);
        }
      }
      g.point(x,2.17,z,0xffd395,.125,1.05);
      g.glow(x,2.14,z,0xffbd75,2.28,.21);
      pool(x,z);
    }
    function bedroom(z,accent,guest,desk,name){
      const x=left+1.42;
      rug(x+1.52,z,5.28,4.14,accent);
      // Headboard against the outside wall, a clear approach at the foot.
      box(x-1.22,.676,z,.17,1.35,2.38,walnut);
      if(name==='vinyl'){
        for(let j=-6;j<=6;j++)box(x-1.097,1.084,z+j*.167,.083,1.06,.157,accent);
        for(const s of [-1,1])framedView(left+.085,2.16,z+s*.649,.957,1,guest?1+s:1);
      }else if(name==='garden'){
        // Freestanding canopy, gathered fabric and a pair of brass ties.
        for(const s of [-1,1]){
          const edge=z+s*1.102;
          for(const u of [x-1.127,x+1.135]){
            box(u,1.194,edge,.082,2.388,.082,walnut);
            round(u,2.388,edge,.064,.082,brass,8);
          }
          box(x,2.32,edge,2.23,.086,.061,oak);
          box(x+s*1.13,2.32,z,.06,.086,2.14,oak);
          for(let k=0;k<5;k++){
            const a=[x-1.03+k*.094,2.33,edge],b=[x-1.03+k*.044,1.02,edge+.011*s];
            rod(a,b,.062,k%2?cream:wax,6,.041);
            rod(b,[a[0],.18,edge],.041,k%2?cream:wax,6,.061);
          }
          box(x-.937,1.02,edge,.29,.078,.145,brass);
        }
        framedView(left+.085,1.846,z,1.29,1,guest?1:2);
      }else{
        box(x-1.117,.871,z,.064,.74,2.07,accent);
        framedView(left+.085,2.05,z,1.77,1,guest?(desk?0:1):(desk?2:1));
        if(name==='harbour')for(const s of [-1,1])for(let j=0;j<7;j++){
          box(left+.138,1.411,z+s*(1.23+j*.168),.084,2.77,.097,oak);
        }
      }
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
        if(name==='vinyl'||name==='harbour'){
          wire([x-1.36,1.59,v],[x-.84,1.59,v],.022,brass);
          wire([x-.84,1.59,v],[x-.84,1.38,v],.018,brass);
          rod([x-.84,1.2,v],[x-.84,1.42,v],.179,accent,12,.072);
          round(x-.84,1.163,v,.121,.041,cream,12);
          for(let j=0;j<3;j++)box(x-.81,.67+j*.062,v,.26,.058,.365,[accent,cream,oak][j]);
        }else{
          round(x-.84,.64,v,.111,.043,brass);
          round(x-.84,.68,v,.018,.34,brass);
          rod([x-.84,.94,v],[x-.84,1.19,v],.191,cream,12,.126,1);
        }
        g.glow(x-.81,.936,v,0xffac55,1.26,.24);
        pool(x-.81,v,1.64);
      }
      g.block(x,z,2.43,2.14,.83);
      g.beds.push({x:x-.68,z,yaw:Math.PI/2});
      const back=guest?rear+.625:-13.32;
      if(name==='harbour'){
        // A low chest under the ship instead of a second full-height wardrobe.
        cabinet(-8.37,back,3.21,.81,.76,accent);
        sailboat(-8.37,.86,back,1.32);
        readingCorner(-9.49,guest?-15.55:-7.44,.28);
      }else if(desk){
        writingDesk(-8.31,back+.11);
        cabinet(-11.28,back,2.27,2.38,.76,accent);
      }else{
        cabinet(-8.34,back,3.42,2.38,.76,accent);
        readingCorner(-10.19,guest?-15.54:-7.28,-.37);
      }
      houseLamp(-10.22,z,name);
    }
    function kitchen(){
      // One worktop, with a sink, backsplash and hob under the extractor.
      const x=right-.61;
      box(x,.394,-10,.93,.788,7.21,walnut);
      sink(x,-10,1.06,7.29,x-.041,-8.4,.631,1.054,.962,wax,slate);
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
      rod([x+.364,.96,-8.4],[x+.364,1.35,-8.4],.029,brass);
      rod([x+.364,1.35,-8.4],[x+.04,1.35,-8.4],.029,brass);
      rod([x+.04,1.35,-8.4],[x+.04,1.27,-8.4],.03,brass);
      box(x,.975,-11.59,.804,.028,1.13,iron);
      for(const v of [-11.85,-11.33])round(x,.99,v,.204,.017,slate);
      box(x+.14,1.95,-11.59,.86,.139,.82,slate);
      box(x+.31,2.44,-11.59,.42,.92,.598,iron);
      box(x,.984,-9.87,.584,.042,.84,oak);
      // Keep the rail below the wall cabinets, off the cutting surface.
      rod([x+.333,1.629,-10.66],[x+.333,1.629,-9.21],.021,brass);
      for(const s of [-1,1])rod([x+.333,1.629,-9.93+s*.667],[x+.492,1.629,-9.93+s*.667],.02,brass);
      for(const s of [-1,0,1]){
        const z=-9.93+s*.217;
        rod([x+.326,1.644,z],[x+.293,1.275,z],.019,walnut);
        rod([x+.291,1.213,z],[x+.322,1.214,z],.075,s?brass:slate,10,0);
        rod([x+.291,1.213,z],[x+.273,1.213,z],.075,s?brass:slate,10,0);
      }
      for(const v of [-12.83,-12.49]){
        round(x,.962,v,.124,.24,green);
        round(x,1.202,v,.13,.042,brass);
        round(x,1.244,v,.033,.041,walnut);
      }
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
      across(-15.8,-3.4,.42,undefined,true);across(-15.8,2.22,3.5,undefined,true);
      doorway(1.32,-15.8,false,0x527c79);
      along(3.5,rear,-15.8);along(-3.4,rear,-15.8);
      across(-17.82,-.66,3.5);
      box(.05,.008,-18.72,6.69,.016,5.61,0xb6c9c4);
      const z=rear+1.08;
      // Leave a recessed water line and a continuous rim beneath the mixer.
      box(-1.36,.241,z,2.95,.454,1.45,cream);
      box(-1.36,.473,z,2.633,.012,1.168,0x75a5ac);
      for(const n of [-1,1]){
        box(-1.36,.583,z+n*.648,2.96,.23,.154,wax);
        box(-1.36+n*1.394,.583,z,.172,.23,1.142,wax);
        round(.032,.698,z+n*.163,.047,.096,brass);
      }
      round(.032,.698,z,.056,.063,brass);
      wire([.032,.755,z],[.032,.914,z],.03,brass);
      wire([.032,.914,z],[-.299,.914,z],.03,brass);
      wire([-.299,.914,z],[-.299,.818,z],.03,brass);
      g.block(-1.36,z,2.97,1.45,.71);
      vanity(2.11,rear+.71,1.94,.98);
      g.block(2.11,rear+.71,1.94,.98,1.17);
      box(2.11,1.69,rear+.24,1.53,1.17,.08,brass);
      box(2.11,1.69,rear+.29,1.41,1.06,.046,0x819eaa);
      box(2.11,2.344,rear+.306,1.244,.064,.156,brass);
      box(2.11,2.308,rear+.331,1.162,.026,.108,wax,1);
      pool(2.11,rear+.63,1.47);
      // A folded bath sheet hangs over the rail on the return wall.
      for(const v of [-19.71,-18.47])rod([-3.32,1.34,v],[-3.154,1.34,v],.027,brass);
      rod([-3.154,1.34,-19.71],[-3.154,1.34,-18.47],.027,brass);
      for(const [x,y,h] of [[-3.194,.973,.766],[-3.114,1.068,.576]]){
        box(x,y,-19.09,.034,h,.83,wax);
        box(x+.02,y-h/2+.061,-19.09,.018,.041,.836,green);
      }
      box(-3.154,1.367,-19.09,.114,.033,.83,wax);
      for(const s of [-1,1])round(-2.29+s*.135,.699,z-.642,.059,.174,s<0?green:oak,10);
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
      for(const [lo,hi] of [[-8.5,-5.9],[-16.8,-10.3],[rear,-18.6]])along(-6,lo,hi,undefined,true);
      doorway(-6,-9.4,true,green);doorway(-6,-17.7,true,0x894b44);
      across(-5.9,left,-5.92);across(-14,left,-6);
      along(-3.4,-14,-5.9);
      across(-14,-3.4,3.5);
      for(const z of [-9.4,-14.88,-18.77])pendant(-4.7,z);
      if(!preview){kitchen();washroom()}
      // Coats and wet boots stay by the landing.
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
        // A brass reading light sits behind the cup on the same end table.
        // Its shade and reflection are visible from either side of the window.
        const u=x+1.054,v=4.081;
        round(u,.687,v,.115,.045,walnut);
        wire([u,.721,v],[u,1.237,v],.023,brass);
        rod([u,1.074,v],[u,1.348,v],.174,0xffda94,12,.105,1);
        round(u,1.34,v,.108,.022,brass);
        g.glow(u,1.17,v,0xffb95b,1.54,.23);
        pool(u,v,1.63);
      }
      if(!preview)for(const z of [-10.18,-12.33])shelves(-2.85,z,1,2);
    });
    function slattedScreen(x,start,end,color){
      const z=(start+end)/2,d=end-start,n=Math.ceil(d/.178);
      for(const y of [.155,2.814])box(x,y,z,.19,y<1?.31:.16,d,walnut);
      for(let i=0;i<n;i++)box(x,1.503,start+(i+.5)*d/n,.138,2.472,.081,color);
      g.block(x,z,.19,d,ceilingHeight);
    }
    function studyWalls(name,color){
      if(name==='gallery'||name==='vinyl'){
        across(-5.9,-3.4,-.9,color);across(-5.9,.9,3.5,color);doorway(0,-5.9,false);
        if(name==='gallery'){
          along(3.5,-14,-5.9);
          shelves(-2.85,-8.03,1,2);
        }else{
          // A second opening connects the listening room to the kitchen.
          along(3.5,-14,-10.7);slattedScreen(3.5,-8.6,-5.9,oak);
          box(3.5,2.672,-9.65,.18,.452,2.1,walnut);
        }
        cabinet(2.51,-5.46,1.71,.82,.65,color);
        bouquet(2.84,.87,-5.44);
        framedView(2.36,1.89,-5.82,1.48,0,name==='vinyl'?2:1);
      }else if(name==='garden'){
        // Open front, half-height plant rail and a glazed clerestory.
        along(3.5,-14,-5.9);
        for(const sign of [-1,1]){
          const x=sign*2.45;
          cabinet(x,-5.9,1.85,.71,.57,green);
          for(const k of [-1,1])pot(x+k*.418,.76,-5.9,1.29+k*.28);
          for(const k of [-1,0,1])box(x+k*.869,1.794,-5.9,.065,2.214,.072,walnut);
          for(const y of [2.18,2.82])box(x,y,-5.9,1.815,.074,.096,oak);
          for(const k of [-1,1])box(x+k*.435,2.5,-5.9,.795,.563,.029,0x8cae9f);
        }
      }else{
        // An L-shaped maker's loft with a sheltered model-building bench.
        along(3.5,-14,-10.66,color);
        slattedScreen(-1.25,-8.66,-5.9,oak);
        across(-5.9,-3.4,-1.25,color);
        cabinet(2.61,-7.11,2.01,.83,.89,iron);
        sailboat(2.61,.88,-7.11,1.38);
        houseLamp(2.61,-7.11,name);
      }
    }
    function listeningCabinet(){
        inspect('record',-11.87,.946,-5.4);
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
    }
    tower.layouts=homes.map(({name,color,guest,tint,bed,spare})=>section(()=>{
      studyWalls(name,color);
      if(name==='gallery'||name==='vinyl'){
        for(const x of [-12.8,-10.68])cabinet(x,-5.42,2.06,.75,.68,color);
        pot(-13.52,.8,-5.33,1.71);
      }
      if(name==='vinyl')listeningCabinet();
      if(name==='gallery'){
        framedView(-12.43,1.906,-5.82,1.835,0,2);
        framedView(-10.646,2.31,-5.82,1.043,0,0);
        framedView(-10.646,1.486,-5.82,1.043,0,1);
        for(let j=0;j<5;j++)box(-11.72+j*.019,.839+j*.078,-5.38,.58,.074,.361,[green,red,oak][j%3]);
        pot(-10.19,.8,-5.36,1.3);
      }
      // Bedrooms are behind the solid cross wall and the pocket doors.
      // The street model reuses the actual lounge furniture and light plans.
      if(!preview){
        bedroom(bed,color,false,name==='gallery'||name==='garden',name);
        bedroom(spare,guest,true,name==='vinyl',name);
      }
      // Bedrooms always precede the lounge seats and study in the ID list.
      if(name==='vinyl'){
        rug(-9.75,-1.48,5.6,5.48,color);
        readingSeat('sofa',-9.8,-3.35,Math.PI,1.31,tint);
        coffeeTable(-9.8,-1.51);
        readingSeat('arm',-7.72,-1.51,-Math.PI/2);
        writingDesk(1.46,-12.91);
        readingSeat('arm',1.79,-8.38,-Math.PI/2);
        coffeeTable(.11,-8.38);
      }else if(name==='gallery'){
        rug(-10,-1.39,6.26,4.71,color);
        readingSeat('sofa',-12.06,-1.51,Math.PI/2,1.3,tint);
        coffeeTable(-10.19,-1.51);
        for(const z of [-2.48,-.54])readingSeat('arm',-8.36,z,-Math.PI/2+Math.sign(z+1.51)*.29);
        writingDesk(.36,-12.91);
        shelves(2.97,-11.62,-1,3);
        readingCorner(1.96,-8.95,-.35);
      }else if(name==='garden'){
        // An orangery in the west bay, with staggered heights on a plant stand.
        cabinet(-11.1,-5.4,5.1,.59,.66,oak);
        for(const [i,size] of [1.72,1.06,1.39,.89,1.65].entries())pot(-13.13+i*1.018,.64,-5.38,size);
        for(let k=-2;k<=2;k++)box(-11.1+k*.98,1.748,-5.73,.088,2.226,.084,walnut);
        for(const y of [1.81,2.6])box(-11.1,y,-5.631,4.89,.07,.212,oak);
        for(const x of [-12.58,-10.61,-9.63])pot(x,1.845,-5.6,.89);
        slattedScreen(-6.67,-5.71,-2.92,oak);
        rug(-10.55,-1.92,5.9,4.86,color);
        readingSeat('sofa',-10.55,-.21,0,1.3,tint);
        coffeeTable(-10.55,-2.04);
        for(const side of [-1,1])readingSeat('arm',-10.55+side*2.06,-2.45,-side*1.77,1,0xffe0b3);
        writingDesk(.03,-10.93);
        readingCorner(2.29,-8.24,-.46);
        framedView(.52,1.77,-13.92,2.48,0,2);
      }else{
        cabinet(-10.81,-5.36,4.59,.79,.72,color);
        sailboat(-10.84,.84,-5.38,1.84);
        for(const s of [-1,1])framedView(-10.84+s*1.86,1.76,-5.82,1.18,0,s>0?1:0);
        rug(-10.41,-1.64,6.18,4.86,color);
        readingSeat('sofa',-8.33,-1.88,-Math.PI/2,1.32,tint);
        coffeeTable(-10.29,-1.88);
        readingSeat('arm',-12.44,-1.41,1.26);
        writingDesk(1.74,-12.86);
        readingSeat('arm',.56,-8.21,0,1,tint);
        coffeeTable(.56,-9.91);
        framedView(1.72,1.81,-13.92,1.94,0,1);
      }
      houseLamp(-10.22,-1.88,name);
      houseLamp(.15,-10.25,name);
      houseLamp(3.38,-1.74,name);
      if(name==='gallery'||name==='vinyl'){
        cabinet(-2.19,-5.42,2.02,.55,.68,color);
        box(-2.19,1.51,-5.76,1.93,1.11,.08,iron);
        box(-2.19,1.51,-5.708,1.81,.992,.031,0x243846);
        readingSeat('sofa',-2.21,name==='vinyl'?-.65:-1.33,0,1.29,tint);
        rug(-2.21,-2.88,3.52,4.02,color);
        coffeeTable(-2.21,name==='vinyl'?-2.58:-3.05);
      }else{
        // Leave an uninterrupted path down the centre to the workroom.
        const garden=name==='garden';
        rug(-2.28,-2.35,3.84,3.79,garden?green:0x974b3a);
        readingSeat('sofa',garden?-3.49:-1.06,-2.31,garden?Math.PI/2:-Math.PI/2,1.26,tint);
        const x=garden?-1.58:-2.94;
        const top=coffeeTable(x,-2.31,true);
        openVolume(x,top,-2.31);
        mug(x-.39,top,-2.25);
      }
      houseLamp(-2.21,-2.39,name);
    },tower.common));
    Object.assign(g,saved);
  }
  if(steam.length)g.steam=new Float32Array(steam);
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
  // Share the existing picture atlas across the lobby and all apartment
  // layouts. Clip each column so long partitions cannot stain the next one.
  const plans=g.tower?[g,...g.tower.layouts]:[g],column=size/plans.length;
  for(const [i,plan] of plans.entries()){
    shade.save();
    shade.beginPath();shade.rect(i*column,size/2,column,size/2);shade.clip();
    if(cathedral)shade.setTransform(size/18,0,0,size/64,size/2,size*(.75+10/64));
    else shade.setTransform(column/width,0,0,size/(depth*2),column*(i-left/width),size*(.75-center/(depth*2)));
    for(const bounds of plan.obstacles){
      const [l,k,r,f]=bounds;
      shade.save();
      shade.translate((l+r)/2,(k+f)/2);
      // Ground the straight edges of cabinets and islands. A single ellipse
      // leaves their corners bright and spills far into the staff aisle.
      if(g.type===4&&!bounds.round&&Math.max(r-l,f-k)>1.54){
        const w=(r-l)*.5-walkPadding,d=(f-k)*.5-walkPadding;
        shade.fillStyle='#27000024';
        for(const pad of [.16,.094,.045]){
          shade.fillRect(-w-pad,-d-pad,2*(w+pad),2*(d+pad));
        }
      }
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
