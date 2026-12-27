'use strict';

// A moving ball touches a triangle on its face, an edge or a vertex.
// Preserve only positions after uploading the town to WebGL. Fit the entire
// mesh, including scenery outside the walking limits, in signed 16 bits.
function streetSurfaces(stream){
  const vertices=stream.array();
  let extent=1;
  for(let i=0;i<vertices.length;i+=12){
    if(vertices[i+11]===-1)continue;
    extent=Math.max(extent,Math.abs(vertices[i]),Math.abs(vertices[i+1]),Math.abs(vertices[i+2]));
  }
  const scale=Math.min(120,32767/extent),size=3*scale,grid=new Map();
  const count=stream.indices?.n??stream.n/12;
  const points=new Int16Array(count*3);
  const cell=v=>Math.floor(v/size);
  const key=(x,y,z)=>(x*256+y)*1024+z;
  const lo=(a,b,c)=>Math.min(a,b,c),hi=(a,b,c)=>Math.max(a,b,c);
  function build(data,indices){
    // Follow the original triangle order even when a quad shares vertices.
    // Pine cutouts use the opposite side of the same six-corner sequence.
    const offset=i=>(indices?indices[i]:i)*12;
    let k=0,start=0;
    for(let i=0;i<count;i+=3){
      const mode=data[offset(i)+11];
      // The road is an infinite plane in the flight simulation. Pine boughs
      // are transparent cutouts, so only the solid cores catch a snowball.
      if(mode===-1)continue;
      if(mode===4&&!data[offset(i+1)+10])start=i;
      for(let v=i;v<i+3;v++){
        const j=offset(v);
        let x=data[j],y=data[j+1],z=data[j+2];
        if(mode===4){
          const other=offset(start+(data[j+10]?(data[j+9]?5:2):(data[j+9]?0:1)));
          const f=.33+.12*data[j+10];
          x+=(data[other]-x)*f;y+=(data[other+1]-y)*f;z+=(data[other+2]-z)*f;
        }
        points[k++]=Math.round(x*scale);
        points[k++]=Math.round(y*scale);
        points[k++]=Math.round(z*scale);
      }
      const a=k-9;
      const left=cell(lo(points[a],points[a+3],points[a+6])),right=cell(hi(points[a],points[a+3],points[a+6]));
      const bottom=cell(lo(points[a+1],points[a+4],points[a+7])),top=cell(hi(points[a+1],points[a+4],points[a+7]));
      const back=cell(lo(points[a+2],points[a+5],points[a+8])),front=cell(hi(points[a+2],points[a+5],points[a+8]));
      for(let x=left;x<=right;x++)for(let y=bottom;y<=top;y++)for(let z=back;z<=front;z++){
        const index=key(x,y,z);
        let list=grid.get(index);
        if(!list)grid.set(index,list=[]);
        list.push(a);
      }
    }
  }
  build(vertices,stream.indices?.array());
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const add=(a,b,t)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const d=Math.sqrt(dot(a,a));return d>1e-9?[a[0]/d,a[1]/d,a[2]/d]:null};
  const vertex=i=>[points[i]/scale,points[i+1]/scale,points[i+2]/scale];
  function nearby(p,v,r,visit){
    const min=p.map((x,i)=>(x+Math.min(0,v[i])-r)*scale);
    const max=p.map((x,i)=>(x+Math.max(0,v[i])+r)*scale);
    const seen=new Set();
    for(let x=cell(min[0]);x<=cell(max[0]);x++)for(let y=cell(min[1]);y<=cell(max[1]);y++)
      for(let z=cell(min[2]);z<=cell(max[2]);z++){
        const list=grid.get(key(x,y,z));
        if(!list)continue;
        triangle:for(const i of list){
          for(let j=i;j<i+3;j++){
            if(lo(points[j],points[j+3],points[j+6])>max[j-i]||
               hi(points[j],points[j+3],points[j+6])<min[j-i])continue triangle;
          }
          if(seen.has(i))continue;
          seen.add(i);
          visit(vertex(i),vertex(i+3),vertex(i+6));
        }
      }
  }
  function sweep(p,v,r,limit){
    let time=limit,normal;
    function edgeHit(offset,velocity,from,speed){
      const a=dot(velocity,velocity),b=dot(offset,velocity),c=dot(offset,offset)-r*r;
      const disc=b*b-a*c;
      if(b>=0||a<1e-14||disc<0)return;
      const t=Math.max(0,(-b-Math.sqrt(disc))/a);
      if(t>1||t>=time||from+t*speed<0||from+t*speed>1)return;
      const n=unit(add(offset,velocity,t));
      if(n){normal=n;time=t}
    }
    function edge(a,b){
      const d=sub(b,a),q=sub(p,a),length2=dot(d,d);
      edgeHit(q,v,0,0);
      if(!length2)return;
      const f=dot(q,d)/length2,s=dot(v,d)/length2;
      edgeHit(add(q,d,-f),add(v,d,-s),f,s);
    }
    nearby(p,v,r,(a,b,c)=>{
      const ab=sub(b,a),ac=sub(c,a);
      const n=unit(cross(ab,ac));
      if(!n)return;
      const h=dot(sub(p,a),n),speed=dot(v,n);
      if(h*speed<0){
        const t=Math.max(0,(Math.sign(h)*r-h)/speed);
        if(t>1||t>=time)return;
        const q=add(p,v,t);
        if(dot(n,cross(ab,sub(q,a)))>=-1e-9&&dot(n,cross(sub(c,b),sub(q,b)))>=-1e-9&&
           dot(n,cross(sub(a,c),sub(q,c)))>=-1e-9){
          time=t;normal=n.map(x=>Math.sign(h)*x);return;
        }
      }
      edge(a,b);edge(b,c);edge(c,a);
    });
    if(normal)return {time,normal};
  }
  // Clip a small snow patch to the touched surface. It wraps around a hat or
  // a pole and ends at the edge of a railing instead of spanning empty air.
  function imprint(center,normal){
    const u=unit(cross(normal,Math.abs(normal[1])<.9?[0,1,0]:[1,0,0])),v=cross(u,normal);
    const planes=[[normal,.058],[normal.map(x=>-x),.071]];
    for(const axis of [u,v])planes.push([axis,.21],[axis.map(x=>-x),.21]);
    const faces=[];
    nearby(center,[0,0,0],.22,(a,b,c)=>{
      let poly=[a,b,c];
      const n=unit(cross(sub(b,a),sub(c,a)));
      if(!n||Math.abs(dot(n,normal))<.21)return;
      for(const [axis,width] of planes){
        let last=poly.at(-1),d=dot(sub(last,center),axis)-width;
        const out=[];
        for(const p of poly){
          const e=dot(sub(p,center),axis)-width;
          if((d>0)!==(e>0))out.push(add(last,sub(p,last),d/(d-e)));
          if(e<=0)out.push(p);
          last=p;d=e;
        }
        if(out.length<3)return;
        poly=out;
      }
      const outward=dot(n,normal)>0?n:n.map(x=>-x);
      poly=poly.map(p=>{
        const rel=sub(p,center);
        return [add(p,normal,.011),outward,dot(rel,u)/.16,dot(rel,v)/.16];
      });
      for(let i=2;i<poly.length;i++)faces.push(poly[0],poly[i-1],poly[i]);
    });
    return faces;
  }
  return {sweep,imprint};
}

// Walking uses the solid footprint. A small disc slides along walls and
// around posts. Keep the player's clearance out of the snowball geometry.
function walkingSurface(area,obstacles){
  const grid=new Map(),cell=v=>Math.floor(v/6),key=(x,z)=>x*1024+z;
  for(const bounds of obstacles){
    const [l,k,r,f]=bounds,round=bounds.round||0;
    const inset=walkPadding+round;
    const shape=[l+inset,k+inset,r-inset,f-inset,.235+round];
    for(let x=cell(l);x<=cell(r);x++)for(let z=cell(k);z<=cell(f);z++){
      const index=key(x,z);
      if(!grid.has(index))grid.set(index,[]);
      grid.get(index).push(shape);
    }
  }
  const clamp=(v,l,r)=>Math.max(l,Math.min(r,v));
  const cross=area.cross+area.sidewalk,edge=area.edge+area.sidewalk+1.8;
  return (camera,dx,dz)=>{
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.1));
    for(let i=0;i<steps;i++){
      let x=camera.x+dx/steps,z=camera.z+dz/steps;
      for(let pass=0;pass<5;pass++){
        x=clamp(x,area.minX??-area.maxX,area.maxX);z=clamp(z,area.far,area.front);
        if(area.id!==1&&Math.abs(x)>edge&&Math.abs(z)>cross){
          if(Math.abs(camera.x)<=edge)x=clamp(x,-edge,edge);
          else z=clamp(z,-cross,cross);
        }
        const list=grid.get(key(cell(x),cell(z)));
        if(!list)break;
        let changed=false;
        for(const [l,k,r,f,radius] of list){
          const u=x-clamp(x,l,r),v=z-clamp(z,k,f),d=u*u+v*v;
          if(d>=radius*radius-1e-9)continue;
          if(d<1e-12||pass===4)return;
          const push=radius/Math.sqrt(d)-1;
          x+=u*push;z+=v*push;
          changed=true;
        }
        if(!changed)break;
      }
      camera.x=x;camera.z=z;
    }
  };
}

// The entrance fixes the room's orientation in the street grid. Furniture,
// seats, feet and other visitors all use the same metre scale and origin.
function streetPoint(d,x,z){
  const depth=(z-6)*d.length;
  return {x:d.x+d.nz*x*d.width+d.nx*depth,z:d.z-d.nx*x*d.width+d.nz*depth};
}
function roomPoint(d,p){
  const x=p.x-d.x,z=p.z-d.z;
  return {x:(x*d.nz-z*d.nx)/d.width,z:6+(x*d.nx+z*d.nz)/d.length};
}
// Keep the sensor narrower than the hall. Walking past a bedroom along
// the centre of the corridor shouldn't expose it. Visitors on both sides
// hold the leaves open, including someone paused on the threshold.
function interiorDoors(d,doors,levels=[0]){
  const floors=levels.map(()=>({slide:new Float32Array(doors.length),hold:new Float32Array(doors.length)}));
  function sense(visitor){
    const base=visitor.base||0;
    const i=levels.length===1?0:Math.round((base-levels[1])/(levels[2]-levels[1]))+1;
    if(!floors[i]||Math.abs(base-levels[i])>.1)return;
    const p=roomPoint(d,visitor);
    for(const [j,{x,z,side}] of doors.entries()){
      const dx=Math.abs(p.x-x),dz=Math.abs(p.z-z);
      if((side?dx:dz)<(side?1.16:.82)&&(side?dz:dx)<1.04)floors[i].hold[j]=.52;
    }
  }
  function update(dt,camera,others){
    sense(camera);
    for(const p of others)sense(p);
    for(const {slide,hold} of floors){
      for(let j=0;j<doors.length;j++){
        slide[j]=Math.max(0,Math.min(.86,slide[j]+dt*(hold[j]>0?3.9:-1.85)));
        hold[j]=Math.max(0,hold[j]-dt);
      }
    }
  }
  // Test the same partial opening for walking, lying down and reaching
  // furniture. Clip the segment at both faces of the door, in local axes.
  function blocked(level,from,to,radius=0,keepClear=false){
    const {slide}=floors[level];
    for(const [j,{x,z,side}] of doors.entries()){
      const gap=keepClear?0:slide[j];
      if(gap>=.8599)continue;
      const a=side?from.x-x:from.z-z,b=side?to.x-x:to.z-z;
      const half=.052+radius;
      if(Math.min(a,b)>half||Math.max(a,b)<-half)continue;
      const u=side?from.z-z:from.x-x,v=side?to.z-z:to.x-x;
      const at=t=>u+(v-u)*Math.min(1,Math.max(0,t));
      const lo=a===b?u:at((-half-a)/(b-a)),hi=a===b?v:at((half-a)/(b-a));
      if(Math.min(lo,hi)>.86+radius||Math.max(lo,hi)<-.86-radius)continue;
      if(Math.max(Math.abs(lo),Math.abs(hi))+radius>=gap)return true;
    }
    return false;
  }
  return {floors,update,blocked};
}
function roomSurface(d,model){
  const walls=model.obstacles.slice();
  const bounds=model.bounds||{maxX:4.64,far:-5.59};
  walls.push([(bounds.minX??-bounds.maxX)-1,5.67,-.67,6.37],[.67,5.67,bounds.maxX+1,6.37]);
  const solve=walkingSurface({id:1,...bounds,front:6.52},walls);
  const base=1024+d.id*32;
  const seats=model.seats.map(({x,z,yaw,id,bed})=>{
    const seat={...streetPoint(d,x,z),yaw:yaw-d.angle,id:base+id};
    if(bed)seat.bed={...streetPoint(d,bed.x,bed.z),yaw:bed.yaw-d.angle,
      support:bed.support,other:base+bed.other};
    return seat;
  });
  // Keep the first two bed IDs stable. The rear pair uses the two slots below them.
  const beds=(model.beds||[]).map((bed,i)=>({...streetPoint(d,bed.x,bed.z),
    yaw:bed.yaw-d.angle,id:base+30+(i%2)-2*Math.floor(i/2),roomSide:bed.roomSide}));
  const objects=(plan,level)=>(plan.props||[]).map(p=>({...streetPoint(d,p.x,p.z),
    y:p.y+(d.levels?.[level]||0),type:p.type,level}));
  const result={door:d,seats,beds,solve,props:[objects(model,0)]};
  if(model.roomDoors)result.doors=interiorDoors(d,model.roomDoors);
  const checkSeats=model.tower||['books','cafe','bakery','inn','tea','flowers','gifts','toys'].includes(d.kind);
  if(checkSeats||model.props?.length){
    // Interaction distance alone can select a chair through a partition or
    // carry the player across a desk. Trace the approach in room coordinates.
    result.canInspect=(camera,target)=>{
      const level=camera.level||0;
      if(level!==(target.level||0)||camera.flight!=null)return false;
      const from=roomPoint(d,camera),to=roomPoint(d,target);
      if(result.doors?.blocked(level,from,to))return false;
      const obstacles=level?model.tower.layouts[model.tower.byLevel[level]].obstacles:model.obstacles;
      const dx=to.x-from.x,dz=to.z-from.z;
      for(const [l,k,r,f] of obstacles){
        const x0=l+walkPadding,x1=r-walkPadding,z0=k+walkPadding,z1=f-walkPadding;
        if(to.x>=x0&&to.x<=x1&&to.z>=z0&&to.z<=z1)continue;
        if(Math.max(from.x,to.x)<=x0||Math.min(from.x,to.x)>=x1||
           Math.max(from.z,to.z)<=z0||Math.min(from.z,to.z)>=z1)continue;
        if(!dx||!dz)return false;
        const a=(x0-from.x)/dx,b=(x1-from.x)/dx,c=(z0-from.z)/dz,e=(z1-from.z)/dz;
        if(Math.max(Math.min(a,b),Math.min(c,e))<Math.min(Math.max(a,b),Math.max(c,e)))return false;
      }
      return true;
    };
    if(checkSeats)result.canReach=result.canInspect;
  }
  if(model.tower){
    const {stairs,levels,layouts,byLevel}=model.tower;
    const upper=layouts.map(plan=>walkingSurface({id:1,...bounds,front:5.02},plan.obstacles));
    const doors=result.doors=interiorDoors(d,model.tower.doors,levels);
    result.tower={stairs,levels,upper,byLevel,doors};
    for(let i=1;i<levels.length;i++){
      const offset=8192+i*32;
      const plan=layouts[byLevel[i]];
      result.props.push(objects(plan,i));
      for(const p of plan.seats){
        const seat={...streetPoint(d,p.x,p.z),level:i,yaw:p.yaw-d.angle,id:offset+p.id};
        if(p.bed)seat.bed={...streetPoint(d,p.bed.x,p.bed.z),yaw:p.bed.yaw-d.angle,
          support:p.bed.support,other:offset+p.bed.other};
        seats.push(seat);
      }
      plan.beds.forEach((p,k)=>beds.push({...streetPoint(d,p.x,p.z),level:i,
        yaw:p.yaw-d.angle,id:offset+30+k}));
    }
  }
  return result;
}

// Only select an object near the centre of the view. Use the actual eye
// height and the same partitions and sliding leaves as for seat selection.
function focusedProp(camera,room){
  if(!camera.inside||camera.inside!==room?.door||camera.flight!=null||camera.seat!=null)return;
  const items=room.props?.[camera.level||0];
  if(!items?.length)return;
  const c=Math.cos(camera.pitch),fx=Math.sin(camera.yaw)*c,fy=Math.sin(camera.pitch),fz=-Math.cos(camera.yaw)*c;
  let best,score=.985;
  for(const p of items){
    const x=p.x-camera.x,y=p.y-camera.y,z=p.z-camera.z;
    const d2=x*x+y*y+z*z;
    if(d2>1.84*1.84||d2<.01)continue;
    const facing=(fx*x+fy*y+fz*z)/Math.sqrt(d2);
    if(facing>score&&room.canInspect(camera,p)){best=p;score=facing}
  }
  return best;
}

function stopAtDoor(doors,level,before,p){
  if(doors.blocked(level,before,p,.235)){
    if(!doors.blocked(level,before,{x:before.x,z:p.z},.235))p.x=before.x;
    else if(!doors.blocked(level,before,{x:p.x,z:before.z},.235))p.z=before.z;
    else Object.assign(p,before);
  }
}

// A flight index disambiguates the stacked staircases at identical X/Z.
// Change storeys only at the open end, so reversing halfway is continuous.
function climb(camera,room,p,dx,dz){
  const {stairs:q,levels,upper,doors}=room.tower;
  const level=camera.level||0;
  const before={x:p.x,z:p.z};
  (level?upper[room.tower.byLevel[level]]:room.solve)(p,dx,dz);
  if(level)stopAtDoor(doors,level,before,p);
  if(p.x<=q.left||p.x>=q.right||p.z<=q.end)return;
  if(p.z<q.start&&camera.flight==null){
    const flight=level-(p.x<q.split?0:1);
    if(flight<0||flight>=levels.length-1){p.z=q.start;return}
    camera.flight=flight;
  }
  if(camera.flight==null)return;
  const i=camera.flight;
  if(p.z>=q.start){
    camera.level=i+(p.x<q.split?0:1);
    camera.base=levels[camera.level];
    delete camera.flight;
    return;
  }
  const fraction=Math.max(0,(p.z-q.turn)/(q.start-q.turn));
  const progress=.5+(p.x<q.split?-.5:.5)*fraction;
  camera.base=levels[i]+progress*(levels[i+1]-levels[i]);
}
// Trace the head and feet with the same wall and furniture solver as walking.
function canRecline(camera,street,room){
  if(camera.flight!=null)return false;
  for(const length of [-.39,1.63]){
    const p={...camera},dx=length*Math.sin(p.yaw),dz=-length*Math.cos(p.yaw);
    walkThrough(p,dx,dz,street,room,false);
    if(p.flight!=null||Math.hypot(p.x-camera.x-dx,p.z-camera.z-dz)>.01)return false;
    // A door that is open now may close across a reclining player's legs.
    if(room?.doors?.blocked(camera.level||0,roomPoint(room.door,camera),roomPoint(room.door,p),.235,true))return false;
  }
  return true;
}
function walkThrough(camera,dx,dz,street,room,passable){
  if(!room){street(camera,dx,dz);return}
  const d=room.door;
  const stop=6-((d.recess||0)+.27)/d.length;
  const half=Math.min(.65,(d.span*.5-.23)/d.width);
  const steps=Math.ceil(Math.hypot(dx,dz)/.065)||1;
  const u=(dx*d.nz-dz*d.nx)/steps/d.width,v=(dx*d.nx+dz*d.nz)/steps/d.length;
  for(let i=0;i<steps;i++){
    const p=roomPoint(d,camera);
    const throat=passable&&!camera.level&&p.z<=6+.34/d.length&&Math.abs(p.x)<=half&&Math.abs(p.x+u)<=half;
    if(!camera.inside&&!throat){
      street(camera,dx/steps,dz/steps);
      continue;
    }
    if(p.z>=stop&&throat){
      p.x+=u;p.z+=v;
    }else{
      if(room.tower)climb(camera,room,p,u,v);
      else if(room.doors){
        const before={...p};
        room.solve(p,u,v);
        stopAtDoor(room.doors,0,before,p);
      }else room.solve(p,u,v);
      if(p.z>stop&&!throat){
        const prev=roomPoint(d,camera);
        p.z=Math.max(stop,Math.min(prev.z,p.z));
        if(prev.z>stop)p.x=prev.x;
      }
    }
    Object.assign(camera,streetPoint(d,p.x,p.z));
    if(p.z<6)camera.inside=d;
    else delete camera.inside;
  }
}
