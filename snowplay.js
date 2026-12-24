'use strict';

// One snowball in hand, no inventory or combat state. Simulation units are m, s.
function createSnowplay({canvas,camera,flash,onThrow,onImpact,targets}){
  const radius=.094,gravity=9.81,turn=2*Math.PI;
  let hand,handLook,surfaces;
  const balls=[],splashes=[];
  let cover=[],phase='empty',timer=0,charging=false,charge=0,repeat=false;
  let eyeHeight=camera.y;

  function clear(){
    if(phase==='scoop')camera.y=eyeHeight;
    phase='empty';
    charging=repeat=false;
    timer=charge=0;
    balls.length=splashes.length=0;
    hand?.hide();
  }
  function reset(world){
    clear();
    cover=[];surfaces=null;
    if(world.data){
      surfaces=streetSurfaces(world.data);
      return;
    }
    // Walk bounds include .27 m of player clearance. Only inflate by the
    // snowball radius here so a ball can pass through a narrow opening.
    const pad=.27-radius;
    cover=world.obstacles.map(([l,k,r,f,height])=>{
      const w=r-l-.54,d=f-k-.54;
      const high=Math.max(w,d),low=Math.min(w,d);
      const h=height??(high>14?28:low<.23&&high>3?1.08:
        low<.26?7:high<.58?.76:low<1&&high>2?1.12:high<2.2?2.06:high<6?3.16:8);
      return [l+pad,k+pad,r-pad,f-pad,h+radius];
    });
  }
  function scoop(){
    eyeHeight=camera.y;
    phase='scoop';timer=0;
  }
  function launch(){
    const speed=14+13*charge;
    // Compensate the drop at four metres, without snapping to any target.
    const a=camera.pitch+Math.cos(camera.pitch)*(.022+gravity*2/(speed*speed));
    const horizontal=speed*Math.cos(a);
    return {x:camera.x,y:camera.y-.088,z:camera.z,
      vx:Math.sin(camera.yaw)*horizontal,vy:speed*Math.sin(a),vz:-Math.cos(camera.yaw)*horizontal};
  }
  function input(action,down){
    if(action==='gather'){
      repeat=down;
      if(down&&phase==='empty')scoop();
    }else if(action==='throw'){
      if(down&&phase==='ready'&&!charging){
        charging=true;
        charge=0;
      }else if(!down&&charging){
        charging=false;
        phase='release';timer=0;
        const shot=launch();
        balls.push({...shot,age:0,local:true});
        onThrow(shot);
      }else if(down&&phase==='empty'){
        flash(canvas?.closest?.('.touch-layout')?'按住捧雪，揉好雪球再抛出':'按 E 或鼠标右键捧雪');
      }
    }
  }
  function receive(shot,owner){
    if(!shot||balls.length>=32)return;
    const {x,y,z,vx,vy,vz}=shot;
    if(![x,y,z,vx,vy,vz].every(Number.isFinite)||
       Math.abs(x)>320||Math.abs(z)>320||y<radius||y>4||Math.hypot(vx,vy,vz)>28)return;
    balls.push({x,y,z,vx,vy,vz,age:0,local:false,owner});
  }

  // Find first contact on the whole flight segment, including thin signposts.
  function advance(b,dt,objects){
    const dx=b.vx*dt,dy=(b.vy-gravity*dt/2)*dt,dz=b.vz*dt;
    let t=dy<0&&b.y+dy<=radius?(radius-b.y)/dy:Infinity;
    let nx=0,ny=1,nz=0,id;
    const contact=surfaces?.sweep([b.x,b.y,b.z],[dx,dy,dz],radius,t);
    if(contact){
      t=contact.time;
      [nx,ny,nz]=contact.normal;
    }
    for(const box of cover){
      const l=box[0],k=box[1],r=box[2],f=box[3],h=box[4];
      if(Math.min(b.y,b.y+dy)>h||Math.min(b.x,b.x+dx)>r||Math.max(b.x,b.x+dx)<l||
          Math.min(b.z,b.z+dz)>f||Math.max(b.z,b.z+dz)<k)continue;
      const tx=dx?((dx>0?l:r)-b.x)/dx:-Infinity;
      const tz=dz?((dz>0?k:f)-b.z)/dz:-Infinity;
      const ty=dy<0?(h-b.y)/dy:-Infinity;
      const near=Math.max(tx,ty,tz,0);
      if(near>=t||near>1||b.x+near*dx<l-1e-6||b.x+near*dx>r+1e-6||
         b.z+near*dz<k-1e-6||b.z+near*dz>f+1e-6||b.y+near*dy>h+1e-6)continue;
      t=near;
      nx=near===tx?-Math.sign(dx):0;
      nz=!nx&&near===tz?-Math.sign(dz):0;
      ny=nx||nz?0:1;
    }
    const length2=dx*dx+dy*dy+dz*dz;
    for(const o of objects){
      if(o.id===(b.local?'self':b.owner))continue;
      const x=b.x-o.x,y=b.y-o.y,z=b.z-o.z;
      const dot=x*dx+y*dy+z*dz,offset=x*x+y*y+z*z-(o.r+radius)**2;
      const disc=dot*dot-length2*offset;
      if(disc<0||dot>0||length2===0)continue;
      const near=Math.max(0,(-dot-Math.sqrt(disc))/length2);
      if(near>1||near>=t)continue;
      t=near;id=o.id;
      const distance=Math.hypot(x+dx*t,y+dy*t,z+dz*t)||1;
      nx=(x+dx*t)/distance;ny=(y+dy*t)/distance;nz=(z+dz*t)/distance;
    }
    const step=Math.min(1,t);
    b.x+=dx*step;b.y+=dy*step;b.z+=dz*step;
    b.vy-=gravity*dt*step;b.age+=dt*step;
    if(t<=1){
      const hit={x:b.x,y:b.y,z:b.z,nx,ny,nz,id,age:0};
      if(id!==undefined||contact){
        hit.x-=radius*nx;hit.y-=radius*ny;hit.z-=radius*nz;
        hit.surface=id===undefined;
      }
      return hit;
    }
  }

  // Smooth, slightly hand-packed ball shared by all in-flight projectiles.
  const triangles=[];
  function normal(i,j){
    const a=i*turn/10,p=(j-3)*turn/12;
    return [Math.cos(a)*Math.cos(p),Math.sin(p),Math.sin(a)*Math.cos(p)];
  }
  for(let i=0;i<10;i++)for(let j=0;j<6;j++){
    const a=normal(i,j),b=normal(i+1,j),c=normal(i+1,j+1),d=normal(i,j+1);
    if(j)triangles.push(a,b,c);
    if(j<5)triangles.push(a,c,d);
  }
  function ball(mesh,b){
    if(b.age<.035&&b.local)return;
    for(const n of triangles){
      const r=radius*(1+.034*n[1]*n[2]);
      mesh.vertex([b.x+r*n[0],b.y+r*n[1],b.z+r*n[2]],n,0xffffff,0,0,-2);
    }
  }
  function powder(mesh,hit){
    const {x,y,z,nx,ny,nz,age}=hit;
    const grounded=ny===1&&hit.id===undefined;
    const flakes=age<.52?22:0;
    const flecks=hit.id===undefined&&!hit.surface?9:0;
    if(hit.surface){
      const shrink=1/Math.max(.01,Math.min(1,8-age));
      for(const [p,n,u,v] of hit.patch)mesh.vertex(p,n,0xeaf6ff,u*shrink,v*shrink,-3);
    }
    const horizontal=Math.hypot(nx,nz),ux=horizontal?nz/horizontal:1,uz=horizontal?-nx/horizontal:0;
    for(let i=0;i<flakes+flecks;i++){
      const a=i*2.4,dx=Math.sin(a),dz=Math.cos(a);
      const spread=i<flecks?.245*Math.sqrt(i/9):age*(.78+1.82*(i%7)/6);
      const lift=i<flecks?-.078:age*(.56+.37*(i%6));
      const px=x+nx*lift+spread*(ux*dx+ny*uz*dz);
      const pz=z+nz*lift+spread*(uz*dx-ny*ux*dz);
      const py=y+ny*lift+spread*horizontal*dz-(i<flecks?0:age*age*4.905);
      if(py<.002)continue;
      const r=i<flecks?(.076+.013*(i%4))*Math.min(1,8-age):
        (.024+.009*(i%4))*(1-age/.52);
      const color=i%3?0xecf5ff:0xc7dbf5;
      if(i<flecks){
        const at=t=>[px+(nx?0:r*Math.cos(t)),py+(grounded?0:r*Math.sin(t)),
                     pz+(nz?0:r*(nx?Math.cos(t):Math.sin(t)))];
        for(let j=0;j<5;j++)mesh.face([px,py,pz],at(a+j*turn/5),at(a+(j+1)*turn/5),null,color,1);
      }else{
        const p=[px,py+r,pz],q=[px,py-r,pz];
        mesh.face(p,[px+r,py,pz],q,[px-r,py,pz],color,1);
        mesh.face(p,[px,py,pz+r],q,[px,py,pz-r],color,1);
      }
    }
  }
  function update(dt,mesh){
    timer+=dt;
    if(phase==='scoop'){
      const f=Math.min(1,timer/.68);
      camera.y=eyeHeight-.54*Math.sin(Math.PI*f)**2;
      if(f>=1){phase='ready';timer=0;camera.y=eyeHeight}
    }else if(phase==='release'&&timer>.28){
      phase='empty';charge=0;
      if(repeat)scoop();
    }
    if(charging)charge=Math.min(1,charge+dt/.82);
    if(phase==='empty')hand?.hide();
    else if(canvas?.ownerDocument){
      if(!hand||handLook!==camera.look){
        hand?.remove();
        handLook=camera.look;
        hand=snowMittens(canvas.ownerDocument,winterStyles[handLook??0]);
      }
      hand.draw(phase,timer,charge,charging);
    }
    if(!balls.length&&!splashes.length&&!charging)return;
    const objects=balls.length||charging?targets():[];
    if(charge>.2&&charging){
      const arc={...launch(),age:0,local:true};
      for(let i=0;i<13;i++){
        if(advance(arc,.05,objects))break;
        mesh.point(arc.x,arc.y,arc.z,0xdff7ff,.006+i*.0014,.65-i*.033);
      }
    }
    for(let i=balls.length-1;i>=0;i--){
      const b=balls[i];
      let hit;
      // Small analytic arcs limit the sag relative to each swept chord.
      for(let left=dt;left>0&&!hit;left-=1/30){
        hit=advance(b,Math.min(left,1/30),objects);
      }
      if(hit||b.age>6){
        balls.splice(i,1);
        if(hit){
          if(hit.surface)hit.patch=surfaces.imprint([hit.x,hit.y,hit.z],[hit.nx,hit.ny,hit.nz]);
          if(splashes.length>=20)splashes.shift();
          splashes.push(hit);
          if(hit.id!==undefined&&(b.local||hit.id==='self'))onImpact(hit.id,hit);
        }
      }else ball(mesh,b);
    }
    for(let i=splashes.length-1;i>=0;i--){
      const hit=splashes[i];
      powder(mesh,hit);
      hit.age+=dt;
      if(hit.age>=(hit.id===undefined?8:.52))splashes.splice(i,1);
    }
  }
  function releaseControls(){
    repeat=charging=false;
    charge=0;
  }
  return {reset,input,update,receive,clear,releaseControls,scooping:()=>phase==='scoop',ready:()=>phase==='ready'};
}

// Cache the wool, sleeve and snow textures independently. The thumb folds over
// the ball during packing, then opens as the wrist follows through.
function snowMittens(doc,style){
  const layer=doc.createElement('div'),view=doc.createElement('canvas');
  layer.style.cssText='position:fixed;inset:0;pointer-events:none;user-select:none';
  layer.setAttribute('aria-hidden','true');
  layer.hidden=true;
  view.width=view.height=640;
  view.style.cssText='position:absolute;bottom:0;right:4vw;width:min(44vh,42vw,460px);height:auto';
  const sight=doc.createElement('div'),hint=doc.createElement('span');
  sight.style.cssText='position:absolute;left:50%;top:50%;width:24px;height:24px;transform:translate(-50%,-50%);border-radius:50%;filter:drop-shadow(0 1px 2px #071a39)';
  hint.style.cssText='position:absolute;bottom:3.5%;right:5%;border-radius:20px;background:#091a32b8;padding:8px 16px;color:#fff9e4;font:13px system-ui;letter-spacing:.08em';
  hint.textContent='左键或 Q 轻抛　长按蓄力';
  layer.append(view,sight,hint);
  // The app itself becomes the fullscreen element.
  (doc.getElementById('app')||doc.body).append(layer);
  const pen=view.getContext('2d');
  pen.scale(2,2);
  let seed=1701;
  function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  function paint(fn){
    const c=doc.createElement('canvas');
    c.width=c.height=640;
    const g=c.getContext('2d');
    g.scale(2,2);
    fn(g);
    return c;
  }
  function wool(g,path,a,b,colors){
    const shade=g.createLinearGradient(...a,...b);
    colors.forEach((c,i)=>shade.addColorStop(i/(colors.length-1),c));
    const shape=new Path2D(path);
    g.fillStyle=shade;g.fill(shape);
    g.save();g.clip(shape);
    g.translate(170,200);g.rotate(-.45);
    g.lineWidth=1.35;
    for(let j=-24;j<30;j++){
      for(let i=-26;i<28;i++){
        const x=i*5.5,y=j*4.5;
        g.strokeStyle=random()>.38?'#ffdae034':'#210d2968';
        g.beginPath();g.moveTo(x-2,y-2);g.lineTo(x,y+1.7);g.lineTo(x+2,y-2);g.stroke();
      }
    }
    g.restore();
    g.strokeStyle='#f0fbff53';g.lineWidth=1;g.stroke(shape);
  }
  const woolShade=(color,f)=>'rgb('+rgb(color).map(c=>Math.round(255*(f<1?c*f:c+(1-c)*(f-1)))).join(',')+')';
  const yarn=[1.52,1.08,.82,.53,.31].map(f=>woolShade(style.mitt,f));
  const glove=paint(g=>{
    wool(g,'M111 239 Q155 199 230 196 L349 347 H143Z',[134,285],[279,206],
      [.47,1.1,.77,.34].map(f=>woolShade(style.coat,f)));
    wool(g,'M122 260 Q91 201 68 180 C28 144 35 85 82 87 Q123 93 189 132 Q222 157 232 208Z',
      [73,109],[153,238],yarn);
    wool(g,'M117 224 Q160 193 232 174 L250 221 Q202 227 137 269Z',
      [119,237],[239,191],[yarn[2],yarn[1],yarn[2],yarn[3]]);
    g.translate(117,224);g.rotate(-.405);
    g.fillStyle='#ffe5be';
    for(const y of [4,39])g.fillRect(1,y,124,2.5);
    for(let j=0;j<5;j++){
      const x=13+j*25;
      g.fillRect(x-1.3,12,2.6,19);g.fillRect(x-10,20,20,3);
      for(const d of [-1,1])for(const e of [-1,1]){
        g.fillRect(x+d*4-1.5,20+e*4,3,3);
        g.fillRect(x+d*7-1.5,20+e*7,3,3);
      }
    }
    for(let i=0;i<55;i++){
      g.fillStyle=i%3?'#d9edfbcc':'#ffffff';
      g.fillRect(random()*118,-random()*26,1.8,1.8);
    }
  });
  const thumb=paint(g=>{
    wool(g,'M229 188 C206 149 182 140 153 144 C124 148 129 178 148 189 Q178 206 220 204Z',
      [177,143],[166,209],yarn);
    for(let i=0;i<60;i++){
      g.fillStyle='#eff9ffe8';
      g.fillRect(144+random()*37,146+random()*6,1.5,1.6);
    }
  });
  const snow=paint(g=>{
    const shade=g.createRadialGradient(118,78,7,143,119,72);
    for(const [p,c] of [[0,'#fffef2'],[.46,'#edf7ff'],[.7,'#ccdeef'],[.93,'#88a6c4'],[1,'#7388ad']])shade.addColorStop(p,c);
    g.beginPath();
    for(let i=0;i<160;i++){
      const a=i*Math.PI/80,r=63+2*Math.sin(7*a)+1.2*Math.sin(17*a)+random()*2;
      g.lineTo(143+r*Math.cos(a),119+r*.97*Math.sin(a));
    }
    g.closePath();
    g.shadowBlur=20;g.shadowColor='#14203980';g.shadowOffsetY=10;
    g.fillStyle=shade;g.fill();
    g.shadowColor='transparent';g.clip();
    for(let i=0;i<10000;i++){
      const r=i<300?2+random()*4:random()*1.23;
      g.fillStyle=random()<.48?'#ffffff54':'#4b678e24';
      if(i<300)g.globalAlpha=.26;
      else g.globalAlpha=1;
      g.beginPath();g.arc(76+random()*134,55+random()*130,r,0,2*Math.PI);g.fill();
    }
  });
  let shown=false;
  function draw(phase,timer,charge,charging){
    layer.hidden=false;
    const ready=phase==='ready';
    const scoop=phase==='scoop';
    const pull=charge*charge*(3-2*charge);
    const t=phase==='release'?Math.min(timer/.28,1):0;
    const raise=scoop?Math.max(0,Math.min(1,(timer-.26)/.42)):1;
    const open=Math.sin(Math.PI*t);
    const sway=ready?2*Math.sin(timer*2.65):0;
    pen.clearRect(0,0,320,320);
    pen.save();
    pen.translate(190+pull*38-open*65,214+sway+pull*31+268*(1-raise)**2+235*t*t-open*93);
    pen.rotate(.105*pull-.31*open-.26*(1-raise));
    pen.translate(-190,-214);
    pen.drawImage(glove,0,0,320,320);
    if(!t&&phase!=='release'){
      pen.save();
      pen.translate(143,119);pen.scale(raise,raise);pen.translate(-143,-119);
      pen.drawImage(snow,0,0,320,320);
      pen.restore();
    }
    pen.translate(219,196);pen.rotate(.19*pull-.52*open-.45*(1-raise));pen.translate(-219,-196);
    pen.drawImage(thumb,0,0,320,320);
    pen.restore();
    if(ready&&(timer>3.4||charging))shown=true;
    hint.hidden=!ready||shown;
    sight.hidden=!ready;
    if(ready){
      const ring=charging?'conic-gradient(#ffdc94 '+charge*360+'deg,#1a2a4033 0)':'none';
      sight.style.background='radial-gradient(circle,#fff9dc 2px,#17314f 2.5px,transparent 4px),'+ring;
      sight.style.maskImage='radial-gradient(circle,#000 4px,transparent 5px 9px,#000 10px)';
    }
  }
  return {draw,hide(){layer.hidden=true},remove(){layer.remove()}};
}
