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
const colors=[0xff9651,0xff4454,0xffd27c,0x52e3a2,0x73bfff,0xffcf77,0xff5270];
class World {
  static movingObjects(){
    return Object.assign(Object.create(World.prototype),{data:new Stream(),lights:new Stream()});
  }
  constructor(style){
    this.s=style;this.r=randomSource(style.seed);
    this.data=new Stream();this.lights=new Stream();this.flakes=new Stream();
    this.obstacles=[];
    this.windows=[];this.buildings=[];this.entrances=[];
    this.seats=[];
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
  vertex(p,n,c,u=0,v=0,mode=0){
    // Write directly into the interleaved buffer without per-vertex rest arrays.
    const i=this.data.reserve(12),a=this.data.data,color=rgb(c);
    a[i]=p[0];a[i+1]=p[1];a[i+2]=p[2];
    a[i+3]=n[0];a[i+4]=n[1];a[i+5]=n[2];
    a[i+6]=color[0];a[i+7]=color[1];a[i+8]=color[2];
    a[i+9]=u;a[i+10]=v;a[i+11]=mode;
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
      this.vertex(a,normal,color,0,0,mode);this.vertex(c,normal,color,0,0,mode);this.vertex(d,normal,color,0,0,mode);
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
  panel(x,y,z,width,height,index,side=0,brightness=1,leaf=0,strip=0) {
    const u=(index%4)*.25,v=Math.floor(index/4)*.25;
    const mode=[0,1,2,3,14].includes(index)?3:2;
    if(mode===3&&this.windows)this.windows.push({x,y,z,width:Math.abs(width),height,leaf,alongX:!!side,area:Math.abs(width*height)});
    const tint=[brightness,brightness,brightness];
    const dx=side?0:width,dz=-side*width;
    const corner=(a,b)=>{
      const t=leaf?(a+(leaf>0?1:0))*.5:a;
      const row=index===13?(strip*73+3+67*b)/2048:.002+.246*b;
      this.vertex([x+dx*(t-.5),y+height*(.5-b),z+dz*(t-.5)],[side,0,side?0:1],tint,u+.002+.246*t,v+row,mode);
    };
    corner(0,0);corner(0,1);corner(1,1);corner(0,0);corner(1,1);corner(1,0);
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
      if(last)for(let k=0;k<4;k++){
        for(const item of [last[k],row[k],row[k+1],last[k],row[k+1],last[k+1]])this.vertex(...item);
      }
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
    if(previous) for(let j=1;j<row.length;j++){
      for(const point of [previous[j-1],row[j-1],row[j],previous[j-1],row[j],previous[j]])g.vertex(...point);
    }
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
