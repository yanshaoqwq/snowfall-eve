'use strict';
const tau=Math.PI*2;
const walkPadding=.27;
const shades=new Map();
function rgb(hex) {
  if(typeof hex!=='number')return hex;
  if(!shades.has(hex))shades.set(hex,[(hex>>16)/255,(hex>>8&255)/255,(hex&255)/255]);
  return shades.get(hex);
}
function tone(c,t){return rgb(c).map(v=>v*t)}
const ice=0xc4d7eb, iron=0x233246, slate=0x3f4e62, white=0xffe1ab;
// Opaque wall finishes stay in the solid material range [0, .5). These
// fractions also survive the packed vertex format on touch devices.
const wallFinish={cedar:.125,brick:.25,stone:.375};
const colors=[0xff9651,0xff4454,0xffd27c,0x52e3a2,0x73bfff,0xffcf77,0xff5270];
// The street generator and both room builders share this address-based plan.
// It consumes no town RNG, so layout changes cannot move later addresses.
function roomPlan(kind,id){
  const variant=(id+Math.floor(id/4)+kind.charCodeAt(0))%3;
  const side=id%2?1:-1;
  // Return glazing is measured from the exterior bays after door selection.
  const count={cafe:3,flowers:2,toys:2,bakery:variant===1?0:1,
    gifts:variant===2?1:0,tea:variant===0?1:0}[kind]||0;
  const spacing={books:3,tea:2,inn:3,gifts:4,toys:5,bakery:4}[kind]||0;
  return {variant,side,count,spacing};
}
function solidBay(plan,i,entry){
  return plan?.spacing&&Math.abs(i-entry)>1&&(i+plan.variant)%plan.spacing===0;
}

// Each upper storey of the walkable apartment is one home. These are the
// evening light levels in its corner lounge, dining area and stair hall.
// Use the same values on the distant façade and inside the real windows.
const apartmentLights=[
  [.81,.58,.31],[.09,.12,.25],[.14,.67,.3],[.63,.12,.22],[.07,.08,.19],
  [.88,.52,.37],[.11,.09,.24],[.21,.78,.38],[.66,.16,.24]
];
// Measured from the lobby door. The two boundaries are mullions after
// bays four and seven on the ten-bay elevation, not the centre of a pane.
const apartmentDividers=[-4.05,4.05];
function apartmentZone(u){
  return u<apartmentDividers[0]?0:u<apartmentDividers[1]?1:2;
}
// Back wall and furniture are a single choice. A bed belongs at a
// headboard, a table in the kitchen and workstations in the offices.
const homeFurnishings=[[0,0],[0,1],[1,3],[2,0],[2,4],[3,2],[4,1],[4,4],[4,5],[5,0],[5,2],[5,5],[0,4],[2,1],[0,5],[2,5],[6,7],[2,7],[0,7],[4,2],[6,4],[6,1],[6,0],[5,4],[5,1],[0,2],[2,2],[4,0],[6,5],[5,7]];
const officeFurnishings=[[0,7],[0,6],[2,2],[2,7],[2,6],[7,2],[6,2],[6,6],[6,7],[7,6],[7,7]];
// Group openings by vertical stacks. A three-bay end room absorbs the
// extra opening of an odd elevation, including its very last pane.
// This stream is independent of the town generator and the camera.
function upperRoom(x,z,floor,i,count,pitch,office=false){
  const end=count%2&&count>=3?count-3:count;
  const start=Math.min(2*Math.floor(i/2),end);
  const bays=count-start===3?3:Math.min(2,count-start);
  const row=Math.round(x*113)+Math.round(z*391)*31+floor*7919;
  const key=row+start*1223;
  // Scramble before starting the linear generator so whole rows don't
  // share the same lighting decision when their addresses are evenly spaced.
  const random=randomSource(Math.floor(Math.sin(key)*1e9));
  // Each of the three planes has its own drawing. The two spare bits
  // mirror the arrangement and change the depth of the room.
  const options=office?officeFurnishings:homeFurnishings;
  const [back,middle]=options[Math.floor(random()*options.length)];
  // Step through the nearest silhouettes without duplicating neighbours.
  const offset=Math.floor(4*(1+Math.sin(row*1.687)));
  const pattern=(offset+3*Math.floor(start/2))%8;
  const ledge=office?[1,4,6,7][pattern%4]:pattern;
  const seed=back+middle*8+64*Math.floor(random()*4);
  // Shared working hours, with the odd late desk. Residential rooms
  // keep a warmer, less regular rhythm and a few low reading lamps.
  const late=Math.sin(row*1.553)>.58;
  const lit=random()<(office?(late?.53:.12):.39);
  // Negative values select cool white lamps. Low values are moonlit rooms.
  const light=lit?(office&&random()<.84?-1:1)*(.58+.34*random()):.052+.129*random();
  return {span:bays*pitch,offset:(i-start+.5-bays*.5)*pitch,seed,ledge,light};
}

const boardRows=13; // Last row holds the ten enamel address digits.
class World {
  static movingObjects(){
    return Object.assign(Object.create(World.prototype),{data:new Stream(),lights:new Stream()});
  }
  constructor(style,indexed=false){
    this.s=style;this.r=randomSource(style.seed);
    this.data=new Stream();this.lights=new Stream();this.flakes=new Stream();
    if(indexed)this.data.indices=new Stream(Uint32Array);
    this.obstacles=[];
    this.windows=[];this.buildings=[];this.entrances=[];this.shells=[];
    this.seats=[];this.dials=[];this.chimneys=[];
    this.lamps=[];
    this.ground=surface(2048);
    const g=this.ground;
    const size=g.canvas.width;
    const span=style.id===1?576:320;
    g.scale(size/span,size/span);g.translate(span*.5,style.id===1?288:320*.69);
    g.fillStyle=style.snow;
    g.fillRect(-288,-288,576,576);
    const weatherRandom=randomSource(style.seed+10883);
    for(let i=0;i<style.count;i++) {
      this.flakes.push(weatherRandom()*30,weatherRandom()*18,weatherRandom()*30,weatherRandom(),weatherRandom());
    }
  }
  block(x,z,w,d,height,round=0) {
    const bounds=[x-w*.5-walkPadding,z-d*.5-walkPadding,x+w*.5+walkPadding,z+d*.5+walkPadding];
    if(height!==undefined)bounds.push(height);
    if(round)bounds.round=Math.min(round,w*.5,d*.5);
    this.obstacles.push(bounds);
  }
  post(x,z,r,height){
    this.block(x,z,r*2,r*2,height,r);
  }
  pool(x,z,w,d,c,alpha=.5,rotation=0) {
    const g=this.ground;
    g.save();g.translate(x,z);g.rotate(rotation);g.scale(w,d);
    const grad=g.createRadialGradient(0,0,0,0,0,1);
    grad.addColorStop(0,c);grad.addColorStop(.55,c+'65');grad.addColorStop(1,c+'00');
    g.globalAlpha=alpha;g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
  }
  shadow(x,z,w,d){
    this.pool(x,z,w,d,'#16243d',.69);
  }
  point(x,y,z,c,size=.055,power=1){
    this.lights.push(x,y,z,...rgb(c),size,power);
  }
  // A negative size marks scattered light with no bright bulb at its centre.
  glow(x,y,z,c,diameter,power){
    this.point(x,y,z,c,-diameter,power);
  }
  vertex(p,n,c,u=0,v=0,mode=0,index=true){
    // Write directly into the interleaved buffer without per-vertex rest arrays.
    const i=this.data.reserve(12),a=this.data.data,color=rgb(c);
    const indices=this.data.indices;
    if(indices&&index){
      const j=indices.reserve(1);
      indices.data[j]=i/12;
    }
    a[i]=p[0];a[i+1]=p[1];a[i+2]=p[2];
    a[i+3]=n[0];a[i+4]=n[1];a[i+5]=n[2];
    a[i+6]=color[0];a[i+7]=color[1];a[i+8]=color[2];
    a[i+9]=u;a[i+10]=v;a[i+11]=mode;
  }
  // After emitting A B C, reuse A C for the second triangle A C D.
  // Never share across faces, where normals, door tags or UVs can differ.
  indexQuad(){
    const indices=this.data.indices;
    if(!indices)return false;
    const end=this.data.n/12;
    const i=indices.reserve(2);
    indices.data[i]=end-3;indices.data[i+1]=end-1;
    return true;
  }
  face(a,b,c,d,color,mode=0,normal){
    if(!normal){
      const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
      const u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
      const cross=[y*w-z*v,z*u-x*w,x*v-y*u];
      const len=Math.hypot(...cross)||1;
      normal=cross.map(val=>val/len);
    }
    this.vertex(a,normal,color,0,0,mode);this.vertex(b,normal,color,0,0,mode);this.vertex(c,normal,color,0,0,mode);
    if(d){
      if(!this.indexQuad()){
        this.vertex(a,normal,color,0,0,mode);this.vertex(c,normal,color,0,0,mode);
      }
      this.vertex(d,normal,color,0,0,mode);
    }
  }
  box(x,y,z,w,h,d,c,mode=0){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2;
    const a=[l,b,f],a1=[l,t,f],e=[r,b,f],e1=[r,t,f],q=[l,b,k],q1=[l,t,k],p=[r,b,k],p1=[r,t,k];
    this.face(a,e,e1,a1,c,mode,[0,0,1]);this.face(p,q,q1,p1,c,mode,[0,0,-1]);
    this.face(q,a,a1,q1,c,mode,[-1,0,0]);this.face(e,p,p1,e1,c,mode,[1,0,0]);
    this.face(a1,e1,p1,q1,c,mode,[0,1,0]);
    if(b>.01) this.face(q,p,e,a,c,mode,[0,-1,0]);
  }
  // Only the solid rectangular core can hide another block. Collision
  // margins, awnings, pitched roofs and decorative panels do not qualify.
  buildingShell(x,z,w,h,d,color,finish=0){
    this.box(x,h/2,z,w,h,d,color,finish);
    this.shells.push({x,y:h/2,z,w:w/2,h:h/2,d:d/2});
  }
  // A continuous mitred surround. Only the bevel, front and reveal are
  // exposed, so four joined rails take half the faces of four closed boxes.
  windowFrame(x,y,z,nx,nz,w,h,trim){
    const loop=(margin,depth,sill)=>{
      const u=w/2+margin,v=h/2+margin;
      const p=(a,b,d)=>[x+nz*a+nx*d,y+b,z-nx*a+nz*d];
      return [p(-u,-v,sill),p(u,-v,sill),p(u,v,depth),p(-u,v,depth)];
    };
    const foot=loop(.14,0,0),rim=loop(.108,.157,.235);
    const lip=loop(.008,.157,.235),back=loop(.008,0,0);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      this.face(foot[i],foot[j],rim[j],rim[i],i===2?ice:trim);
      this.face(rim[i],rim[j],lip[j],lip[i],trim);
      this.face(lip[i],lip[j],back[j],back[i],i===0?ice:slate);
    }
  }
  panel(x,y,z,width,height,index,side=0,brightness=1,leaf=0,strip=0,room=null) {
    const u=(index%4)*.25,v=Math.floor(index/4)*.25;
    const glass=[0,1,2,3,14].includes(index);
    // Room UVs span the entire wall, including the gaps between windows.
    // The mode and tint also fit the signed 1/4096 mobile vertex format.
    const mode=!glass?2:room?3.0625+room.seed/1024:3;
    if(glass&&this.windows)this.windows.push({x,y,z,width:Math.abs(width),height,leaf,alongX:!!side,area:Math.abs(width*height)});
    const ceiling=Math.max(2.89,height);
    // Store the vertical inset in the fractional part. The wall spans
    // floor to ceiling, but a blind or sill fits the actual opening.
    const tint=room?[room.light,room.span/ceiling,room.ledge+.5*(1-height/ceiling)]:[brightness,brightness,brightness];
    const dx=side?0:width,dz=-side*width;
    const corner=(a,b)=>{
      const t=leaf?(a+(leaf>0?1:0))*.5:a;
      const row=index===13?(strip+.04+.92*b)/boardRows*.25:.002+.246*b;
      const s=room?.5+(room.offset+Math.abs(width)*(t-.5))/room.span:u+.002+.246*t;
      const r=room?.5+height*(b-.5)/ceiling:v+row;
      this.vertex([x+dx*(t-.5),y+height*(.5-b),z+dz*(t-.5)],[side,0,side?0:Math.sign(width)],tint,s,r,mode);
    };
    corner(0,0);corner(0,1);corner(1,1);
    if(!this.indexQuad()){corner(0,0);corner(1,1)}
    corner(1,0);
  }
  // Recessed tracery in front of the circular glass. Use the same eight
  // lobes inside and out, with a different reveal for wood and for stone.
  roseFrame(x,y,z,r,frame,edge,lead){
    const p=(a,d,v)=>[x+r*d*Math.cos(a),y+r*d*Math.sin(a),z+r*v];
    const section=[[.922,.006],[.922,.064,lead],[.945,.094,edge],
      [1.01,.094,frame],[1.038,.065,edge],[1.038,-.085,frame]];
    for(let i=0;i<48;i++){
      const a=tau*i/48,b=tau*(i+1)/48;
      for(let j=1;j<section.length;j++){
        const [d,v]=section[j-1],[u,w,c]=section[j];
        this.face(p(a,d,v),p(a,u,w),p(b,u,w),p(b,d,v),c);
      }
      const ray=(t,d)=>p(t,d,.041);
      this.face(ray(a,.176),ray(a,.211),ray(b,.211),ray(b,.176),edge,0,[0,0,1]);
      if(i%6)continue;
      for(const side of [-1,1]){
        const lobe=[[.193,0],[.57,.225],[.743,.238],[.916,.112],[.926,0]];
        for(let k=1;k<lobe.length;k++){
          const [d,v]=lobe[k-1],[u,w]=lobe[k];
          this.rod(ray(a+side*v,d),ray(a+side*w,u),.016*r,lead,5);
        }
      }
    }
  }
  rod(a,b,r,c,segments=6,end=r,mode=0){
    const dir=b.map((v,i)=>v-a[i]);
    const len=Math.hypot(...dir);
    if(len<.00001)return;
    const [x,y,z]=dir.map(v=>v/len);
    const proj=Math.hypot(x,z);
    const u=proj>0?[z/proj,0,-x/proj]:[1,0,0];
    const v=[y*u[2],z*u[0]-x*u[2],-y*u[0]];
    let lastA,lastB;
    for(let i=0;i<=segments;i++){
      const t=tau*i/segments;
      const co=Math.cos(t),si=Math.sin(t);
      const nx=u[0]*co+v[0]*si,ny=v[1]*si,nz=u[2]*co+v[2]*si;
      const aa=[a[0]+r*nx,a[1]+r*ny,a[2]+r*nz],bb=[b[0]+end*nx,b[1]+end*ny,b[2]+end*nz];
      if(i)this.face(lastA,aa,bb,lastB,c,mode,mode===5?[nx,ny,nz]:undefined);
      lastA=aa;lastB=bb;
    }
  }
  // Smooth snow shares both positions and normals between adjacent quads.
  // Two consecutive rows form a strip. The non-indexed path expands it in
  // exactly the same order for WebGL 1 and for snowball contacts.
  snowRow(previous,row){
    const indices=this.data.indices;
    if(indices){
      const start=this.data.n/12;
      for(const v of row)this.vertex(...v,false);
      if(previous)for(let k=1;k<row.length;k++){
        const b=start+k,a=b-row.length;
        indices.push(a-1,b-1,b,a-1,b,a);
      }
    }else if(previous)for(let k=1;k<row.length;k++){
      this.vertex(...previous[k-1]);this.vertex(...row[k-1]);this.vertex(...row[k]);
      this.vertex(...previous[k-1]);this.vertex(...row[k]);this.vertex(...previous[k]);
    }
  }
  // Rounded snow banks and powder gathered on ledges.
  drift(x,y,z,w,h,d,c=ice,steps=12){
    let last;
    for(let i=0;i<=steps;i++){
      const t=tau*(i%steps)/steps;
      const r=1+Math.sin(t*4+z*3)*.046+Math.sin(t*3+x)*.053;
      const row=[];
      for(let k=0;k<=4;k++){
        const angle=k*tau/16;
        const a=Math.cos(t)*Math.cos(angle),b=Math.sin(t)*Math.cos(angle);
        const p=[x+w*r*a,y+h*(Math.sin(angle)+.04*Math.sin(3*t)*Math.cos(angle)),z+d*r*b];
        const normal=[a*h/w,Math.sin(angle),b*h/d];
        const length=Math.hypot(...normal);
        row.push([p,normal.map(v=>v/length),c,0,0,c===ice?-2:0]);
      }
      this.snowRow(last,row);
      last=row;
    }
  }
}

// Wind-carved ridge between the compacted roadway and the fresh sidewalk.
// Sample the same height field for the surface and its smooth normals.
function snowBank(g,x,z,dx,dz,length){
  const phase=x*.73+z*2.3;
  function height(t,u){
    const a=t+phase;
    const bend=.12*Math.sin(a*1.9)+.13*Math.cos(a*.63);
    const width=.98+.13*Math.cos(.83*a)+.07*Math.sin(3.1*a);
    const b=(u-bend)/width;
    const crest=.43+.10*Math.sin(a*.71)+.07*Math.cos(a*2.19)+.035*Math.sin(a*4.76+3*u);
    return Math.min(1,t*.82,(length-t)*.82)*crest*Math.max(0,1-b*b)**1.65-.025;
  }
  const steps=Math.ceil(length/.34);
  let previous;
  for(let i=0;i<=steps;i++){
    const t=length*i/steps,row=[];
    for(let j=-6;j<=6;j++){
      const u=j*.25;
      const h=height(t,u);
      const slopeT=(height(t-.08,u)-height(t+.08,u))/.16;
      const slopeU=(height(t,u-.08)-height(t,u+.08))/.16;
      const norm=Math.hypot(1,slopeT,slopeU);
      const normal=[(dx*slopeT+dz*slopeU)/norm,1/norm,(dz*slopeT-dx*slopeU)/norm];
      const a=x+dx*t+dz*u,b=z+dz*t-dx*u;
      const sx=g.s.id===1&&!dx?streetLine('south',b):0;
      const sz=g.s.id===1&&!dz?streetLine('crossing',a):0;
      row.push([[a+sx,h,b+sz],normal,ice,0,0,-2]);
    }
    g.snowRow(previous,row);
    previous=row;
  }
}

function avenue(g){
  const ctx=g.ground;
  const s=g.s;
  const expanded=s.id===1;
  for(let i=0;i<580;i++){
    const x=g.r()*178-89,z=g.r()*174-112;
    g.pool(x,z,2+g.r()*7,.8+g.r()*2,g.r()>.45?'#f4faff':'#445e85',.075,g.r()*.8);
  }
  for(const side of [-1,1]){
    for(const dir of [-1,1]) {
      const x=side*s.edge;
      const corner=s.cross;
      ctx.fillStyle='#f3faff39';
      if(expanded){
        for(let t=corner;t<102;t++){
          ctx.fillRect(x+streetLine('south',dir*t),dir*t,side*s.sidewalk,dir);
          ctx.fillRect(side*t,dir*corner+streetLine('crossing',side*t),side,dir*s.sidewalk);
        }
      }else{
        ctx.fillRect(side>0?s.edge:-s.edge-s.sidewalk,dir>0?corner: -219,s.sidewalk,dir>0?103-corner:219-corner);
        ctx.fillRect(side>0?s.edge:-159,dir>0?corner:-corner-s.sidewalk,159-s.edge,s.sidewalk);
      }
      const count=dir>0?24:62;
      if(expanded){
        const cross=dir===1?streetLine('quay',x):104;
        snowBank(g,x,dir*corner,0,dir,cross-corner-9.5);
        snowBank(g,x,dir*(cross+9.5),0,dir,dir===1?178-cross:21);
      }else snowBank(g,x,dir*corner,0,dir,count*2.67);
      snowBank(g,x,dir*corner,side,0,31*2.67);
      for(let j=0;j<count;j++){
        const z=dir*(corner+.5+2.67*j);
        if(expanded&&(Math.abs(z+104)<10||z< -134))continue;
        const laneX=x+(expanded?streetLine('south',z):0);
        g.pool(laneX,z,1.94,3.5,'#445f81',.47);
        g.drift(laneX+side*g.r()*.79,-.04,z,.38+g.r()*.56,.18+g.r()*.39,1.23);
        g.drift(laneX-side*.81,-.02,z,.26+g.r()*.36,.11+g.r()*.18,1.04,ice,8);
        if(j<31){
          const bx=side*(s.edge+1.4+j*2.67),bz=dir*corner+(expanded?streetLine('crossing',bx):0);
          g.pool(bx,bz,3.5,1.94,'#445f81',.47);
          g.drift(bx,-.04,bz+dir*.55,1.32,.22+g.r()*.31,.63);
        }
      }
    }
    if(expanded)continue;
    ctx.fillStyle='#f5fbff49';
    for(let x=-s.edge+1.7;x<s.edge-1;x+=1.16)
      ctx.fillRect(x,side*(s.cross-2.08)-1.8,.68,3.6);
    for(let z=-s.cross+1.7;z<s.cross-1;z+=1.16)
      ctx.fillRect(side*(s.edge-2.05)-1.8,z,3.6,.68);
  }
  g.face([-384,0,384],[384,0,384],[384,0,-384],[-384,0,-384],ice,-1);
}
