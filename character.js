'use strict';

// Metres in the visitor's local frame. +Z faces forwards. Coat, sleeves, legs
// and head each carry their own snow contact points as the pose changes.
function guestPose(p){
  const base=p.base||0;
  if(base)p={...p,y:p.y-base};
  const lying=Number.isFinite(p.lieYaw),bench=lying&&Number.isInteger(p.other);
  const support=lying&&Number.isInteger(p.seat)?p.support??.735:0;
  const seated=!lying&&Number.isInteger(p.seat),yaw=p.lieYaw??p.seatYaw??p.yaw;
  const start=bench?1.33:1.62,lean=seated?p.lean||0:0;
  const recline=lying?Math.max(0,Math.min(1,(start-p.y)/(start-.24-support))):0;
  const upright=1-recline,flat=Math.sqrt(1-upright*upright);
  const sin=Math.sin(yaw),cos=Math.cos(yaw),t=p.time||0;
  const crouch=lying?(bench?.29*upright:0):Math.max(0,1.62-p.y-.083*lean),jump=Math.max(0,p.y-1.62);
  const sit=bench?upright:seated?Math.min(1,crouch/.29):0;
  const walk=seated||lying?0:p.walk*Math.sin(p.phase);
  // Chest and head rise together, heels stay planted. Fade on takeoff.
  const cycle=t*1.14;
  const breath=.012*Math.sin(cycle+.22*(1-Math.cos(cycle)))*(1-p.walk)*Math.max(0,1-jump*12);
  const lift=.027*Math.abs(walk)-crouch+jump+breath*.35;
  const wind=Math.sin(t*1.93+p.id)*.013+walk*.022;
  // Rotate head, joints, surface normals and snow contacts in the same frame.
  const world=(x,y,z)=>[p.x+x*cos+z*sin,y+base,p.z+x*sin-z*cos];
  const at=(x,y,z)=>{
    // Rest the back against the surface. Compress the lining at contact
    // without lowering the head or the soles through the seat.
    if(flat){
      const drop=.114*Math.max(0,1-Math.abs(y-.86)/.72);
      z-=flat*Math.min(drop,Math.max(0,z+.234));
    }
    if(p.firstPerson){
      // Lean over the front of the coat. The feet stay under the eyes and
      // the shoulders stay behind them when turning the head in a chair.
      z-=(1-flat)*Math.min(.255,Math.max(0,(y-.17)*.23));
    }
    if(lean){
      const h=Math.max(0,y-.55),a=.46*lean;
      return world(x,y+h*(Math.cos(a)-1)+z*Math.sin(a)*Math.min(1,3*h),
        z+.22*lean+.12*lean*Math.min(1,h*6)-h*Math.sin(a));
    }
    return world(x,y*upright+flat*z+recline*(support+.24),z*upright+(1.62-crouch-y)*flat);
  };
  const ground=(x,z)=>world(x,.009+support*recline,z+.61*flat);
  const local=(x,y,z)=>at(x,y+lift,z);
  const dir=(x,y,z)=>{
    const c=lean?Math.cos(.46*lean):upright,s=lean?Math.sin(.46*lean):flat;
    const v=z*c-y*s;
    return [x*cos+v*sin,y*c+z*s,x*sin-v*cos];
  };
  const angle=seated||lying?Math.max(-.94,Math.min(.94,Math.atan2(Math.sin(p.yaw-yaw),Math.cos(p.yaw-yaw)))):0;
  const headYaw=angle+.026*Math.sin(t*.88),hc=Math.cos(headYaw),hs=Math.sin(headYaw);
  const bow=(sit?0:crouch*.61)-Math.min(.32,Math.max(-.32,((p.pitch||0)-1.32*flat-.46*lean)*.56))+.018*Math.sin(t*1.17);
  const bc=Math.cos(bow),bs=Math.sin(bow);
  function head(x,y,z){
    const height=y-1.58,v=z*bc+height*bs;
    return local(x*hc+v*hs,1.58+height*bc-z*bs+breath,v*hc-x*hs+.035+crouch*(seated?0:.33));
  }
  const headNormal=(x,y,z)=>dir(x*hc+(z*bc+y*bs)*hs,y*bc-z*bs,(z*bc+y*bs)*hc-x*hs);
  // Wrists and fruit share a single moving cradle. In first person, bring
  // it into the lower part of the lens without changing the reflected pose.
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  const carry=p.carry||0,grip=smooth(carry/.64),raiseFruit=smooth((carry-.46)/.54);
  const close=p.firstPerson?(1-flat)*(1-lean):0;
  const throwFree=smooth((p.throwTime||0)/.18);
  const scoopFree=seated||lying?0:smooth(crouch/.42);
  const rightFree=Math.max(throwFree,scoopFree);
  // A snowball takes priority over waving. Keep a supporting palm under the
  // fruit even if both inputs overlap, including the return from a throw.
  const waveFree=smooth(Math.min(p.wave||0,1.7-(p.wave||0))/.25)*(1-smooth(rightFree*2)*grip);
  const handoff=smooth((1-carry)/.32)*smooth(carry/.5);
  const basket=p.appleMotion==='left'||p.appleMotion==='taken';
  const offer=basket?0:!p.held||p.appleMotion==='received'?handoff:0;
  const lower=basket&&p.atBasket?handoff:0;
  const apple=carry?{
    x:.013*walk+.086*(waveFree-rightFree),
    y:1.025+lift+breath+.012*Math.abs(walk)+(.235+.215*close)*raiseFruit+.096*sit+.13*offer-(.106+.13*close)*lower,
    z:.463+.295*close+.058*(1-raiseFruit)+.012*Math.sin(t*1.9)+.104*offer+.115*lower,
    size:smooth((carry-.48)/.22)
  }:null;
  const limbs=[];
  for(const side of [-1,1]){
    const u=.104*side,s=side*walk;
    const leap=Math.min(1,jump*3),toe=Math.max(0,s)*.118+jump+leap*(side>0?.11:.025);
    const forward=-.132*flat+s*.29+sit*.47+.16*lean-.13*leap;
    const hip=[u,.838+lift,0];
    const knee=[u,.49+jump-crouch*.42+sit*.18+leap*.09,.047+flat*.068+s*.15+crouch*.44+sit*.25+leap*.15+.045*lean];
    const ankle=[u,.186+toe,forward];
    const reach=side>0?Math.min(1,(p.throwTime||0)/.32):0;
    const scoop=sit?0:crouch/.54;
    const arm=side*(.215+(bench?-.023:.06)*flat+.019*Math.abs(s));
    const shoulder=[side*.179,1.331+lift+breath,0];
    const elbow=[arm*1.18,1.103+lift+.233*reach+.03*scoop,-s*.14+reach*.147+.21*scoop];
    const hand=[arm*(1.12-.4*sit-.65*scoop),.902+lift+.66*reach+.16*sit-.185*scoop,
      .085-.12*flat-s*.24+.38*reach+.27*sit+.35*scoop];
    if(side<0&&p.wave>0&&!scoop){
      const amount=Math.min(1,p.wave*4,(1.7-p.wave)*4);
      const swing=Math.sin(p.wave*11)*.108;
      const raise=(point,target)=>target.forEach((v,k)=>point[k]+=(v-point[k])*amount);
      raise(elbow,[-.41,1.286+lift,.125]);
      raise(hand,[-.443+swing,1.587+lift,.171]);
    }
    const cup=grip*(1-(side<0?waveFree:rightFree));
    if(cup){
      const blend=(joint,pivot)=>pivot.forEach((v,i)=>joint[i]+=(v-joint[i])*cup);
      blend(elbow,[side*(.25+.037*close),apple.y-.202-.061*raiseFruit+.126*lower,.18+.158*close+.11*(offer+lower)]);
      const single=side<0?rightFree:waveFree;
      blend(hand,[apple.x+side*(.122-.052*single),apple.y-.15-.013*single,apple.z-.097]);
    }
    limbs.push({side,u,toe,forward,reach,hip,knee,ankle,shoulder,elbow,hand,cup});
  }
  return {t,lift,sit,walk,breath,wind,at,local,dir,head,headNormal,limbs,flat,ground,apple};
}

// Sample the same moving joints as the artwork, including the seated legs,
// the scooping hand, and the head leaning forward to gather snow.
function guestTargets(p,id,targets){
  const {head,local,at,sit,limbs}=guestPose(p);
  const ball=([x,y,z],r)=>targets.push({x,y,z,r,id});
  const segment=(a,b,r)=>{
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/.12);
    for(let j=0;j<n;j++)ball(at(...a.map((v,i)=>v+(b[i]-v)*j/n)),r);
  };
  ball(head(0,1.62,0),.176);
  ball(head(0,1.773,0),.205);
  ball(head(.027,1.866,-.02),.128);
  ball(head(.071,1.965,-.05),.066);
  ball(local(0,1.39,.01),.173);
  ball(local(0,1.206,.01),.163);
  ball(local(0,1.018,0),.144);
  for(const side of [-1,1])ball(local(.105*side,.794+sit*.16,-.02),.153);
  for(const {hip,knee,ankle,shoulder,elbow,hand,reach,u,toe,forward,cup,side} of limbs){
    segment(shoulder,elbow,.098);
    segment(elbow,hand,.086);
    ball(at(hand[0]-side*.047*cup,hand[1]-.048+reach*.048+.076*cup,hand[2]+.043+.049*cup),.084);
    segment(hip,knee,.082);
    segment(knee,ankle,.067);
    ball(at(...ankle),.079);
    ball(at(u,toe+.085,forward+.075),.093);
  }
}

// Monotone cubic interpolation keeps a narrow cuff or hem from overshooting
// its lining. The optional last column is the material of the incoming band.
function clothProfile(rows,columns,steps){
  if(steps<2)return rows;
  const smooth=[rows[0]];
  const tangent=(a,b)=>a*b>0?2*a*b/(a+b):0;
  for(let j=1;j<rows.length;j++){
    const a=rows[j-1],b=rows[j],before=rows[j-2]||a,after=rows[j+1]||b;
    const count=Math.abs(b[0]-a[0])<.012?1:steps;
    for(let k=1;k<count;k++){
      const t=k/count,s=t*t*(3-2*t),row=[a[0]*(1-t)+b[0]*t];
      for(let i=1;i<columns;i++){
        const x=a[i]||0,y=b[i]||0;
        row.push(x+(y-x)*s+t*(1-t)*((1-t)*tangent(x-(before[i]||0),y-x)-t*tangent(y-x,(after[i]||0)-y)));
      }
      row[columns]=b[columns];
      smooth.push(row);
    }
    smooth.push(b);
  }
  return smooth;
}

function paintGuest(g,p,dist,firstPerson=false){
  const look=p.look??p.id%4,style=winterStyles[look],haircut=p.hair??look;
  const {coat,trim,scarf,mitt}=style;
  const {hair,shine}=winterStyles[haircut];
  const ink=look===3?0x493344:0x302339,gold=look===2?0xb2e4ff:0xf6be60,shoe=[0x652c37,0x693928,0x313553,0x592738][look];
  const detail=dist<3.25,near=dist<10,mid=dist<23,n=detail?32:near?22:mid?12:7;
  const fine=detail&&!firstPerson;
  const {t,lift,sit,walk,breath,wind,at,local,dir,head,headNormal,limbs,flat,ground,apple}=guestPose(p);
  // A profile row contains height, horizontal radius, depth and optional
  // offsets. Shared normals keep the round silhouettes smooth in cel light.
  function shape(place,rows,color,segments=n,mode=5,orient=place===head?headNormal:dir){
    const band=mode===5.16;
    if(fine&&(mode===5||band)&&segments>=10){
      segments=Math.max(segments,16);
      rows=clothProfile(rows,5,2);
    }
    let last;
    for(let j=0;j<rows.length;j++){
      const [y,w,d,x=0,z=0]=rows[j],row=[];
      const lower=rows[Math.max(0,j-1)],upper=rows[Math.min(j+1,rows.length-1)];
      const dy=Math.max(.0001,upper[0]-lower[0]);
      for(let i=0;i<segments;i++){
        const a=tau*i/segments,u=Math.sin(a),v=Math.cos(a);
        const nz=v*w/Math.max(.0001,d);
        const slope=(u*((lower[1]-upper[1])*u+(lower[3]||0)-(upper[3]||0))+
          nz*((lower[2]-upper[2])*v+(lower[4]||0)-(upper[4]||0)))/dy;
        const pt=place(x+w*u,y,z+d*v),normal=orient(u,slope,nz);
        if(mode===7)row.push([pt,normal,.5+x+w*u,y-.95]);
        else if(band)row.push([pt,normal,i/segments,(y-1.784)/.042]);
        else row.push([pt,normal,w*u,y]);
      }
      if(band)row.push([row[0][0],row[0][1],1,row[0][3]]);
      if(last)strip(last,row,color,band?mode+look*.001:mode,!band);
      last=row;
    }
  }
  function oval(place,x,y,z,w,h,d,color,segments=near?10:6){
    if(fine&&w>.022){
      const profile=[];
      const steps=w>.049?10:7;
      for(let i=0;i<=steps;i++){
        const a=Math.PI*(i/steps-.5),r=Math.max(.001,Math.cos(a));
        profile.push([y+h*Math.sin(a),w*r,d*r,x,z]);
      }
      return shape(place,profile,color,w>.049?16:12,5.03);
    }
    shape(place,[[y-h,.001,.001,x,z],[y-h*.64,w*.8,d*.8,x,z],[y,w,d,x,z],
      [y+h*.64,w*.8,d*.8,x,z],[y+h,.001,.001,x,z]],color,segments,w<=.022?5.03:5);
  }
  function line(place,points,r,color,end=r){
    for(let i=1;i<points.length;i++)
      g.rod(place(...points[i-1]),place(...points[i]),r,color,near?6:4,i===points.length-1?end:r,5);
  }
  function ribbon(place,rows,color,mode=5){
    let last;
    for(const [x,y,z,w,depth=0] of rows){
      const row=[place(x-w,y,z-depth),place(x,y,z+.005),place(x+w,y,z+depth)];
      if(last)for(let k=0;k<2;k++)g.face(last[k],row[k],row[k+1],last[k+1],color,mode,dir(k? .43:-.43,.1,1));
      last=row;
    }
  }
  function pin(place,x,y,z,r){
    const pt=i=>place(x+Math.sin(i*Math.PI/5)*r*(i%2?.46:1),y+Math.cos(i*Math.PI/5)*r*(i%2?.46:1),z);
    for(let i=0;i<10;i++)g.face(place(x,y,z+.012),pt(i),pt(i+1),null,i%2?0xffda86:0xfff1bb,1);
  }
  // Connect neighbouring sections with shared vertex normals. The sleeve's
  // local frame follows the elbow so there is no seam between two cylinders.
  function emit(v,color,material){
    g.vertex(v[0],v[1],v[4]||color,v[2]||0,v[3]||0,material);
  }
  function strip(a,b,color,material=5,closed=true){
    for(let i=0;i<a.length-(closed?0:1);i++){
      const j=(i+1)%a.length;
      emit(a[i],color,material);emit(a[j],color,material);emit(b[j],color,material);
      emit(a[i],color,material);emit(b[j],color,material);emit(b[i],color,material);
    }
  }
  function sleeve(a,b,c){
    const delta=(x,y)=>x.map((v,k)=>v-y[k]);
    const unit=v=>{const len=Math.hypot(...v)||1;return v.map(x=>x/len)};
    const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
    const upper=delta(b,a),lower=delta(c,b);
    const along=t=>{
      // Blend the two tangents through a rounded elbow.
      const bend=Math.max(0,Math.min(1,(t-.62)/.76));
      const q=t>1.38?t-1:.38*bend*bend;
      return a.map((x,k)=>x+upper[k]*(t-q)+lower[k]*q);
    };
    const rows=clothProfile(near?[[-.38,.008],[-.345,.043],[-.25,.071],[-.095,.091],[.076,.097],
      [.32,.093],[.63,.082],[.84,.085],[1.03,.089],[1.3,.085],[1.54,.087],[1.64,.084],[1.72,.07],
      [1.742,.073,gold],[1.764,.086,trim],[1.789,.088,trim],[1.828,.085,trim],[1.895,.088,trim],
      [1.955,.085,trim],[1.982,.088,trim],[2,.074,trim],[2.02,.049,trim]]:
      [[-.36,.018],[-.06,.1],[.5,.095],[1,.094],[1.42,.088],[1.71,.077],[1.8,.087,trim],[2,.077,trim],[2.02,.042,trim]],2,detail?2:1);
    let last,axis=Math.abs(unit(upper)[2])<.8?[0,0,1]:[1,0,0];
    const count=fine?22:near?14:9;
    const forearm=unit(lower);
    const bend=Math.max(0,1-unit(upper).reduce((sum,v,i)=>sum+v*forearm[i],0));
    for(let j=0;j<rows.length;j++){
      const [t,r,color=coat]=rows[j],center=along(t),ring=[];
      const tangent=unit(delta(along(t+.04),along(t-.04)));
      const v=unit(cross(tangent,axis));axis=cross(v,tangent);
      const [l,lr]=rows[Math.max(0,j-1)],[h,hr]=rows[Math.min(rows.length-1,j+1)];
      const slope=(lr-hr)/Math.max(.015,Math.hypot(...delta(along(h),along(l))));
      const fullness=look===3?.009*Math.sin(Math.PI*Math.max(0,Math.min(1,(t+.25)/1.94))):0;
      const cuffShade=.18*Math.exp(-((t-1.716)**2)*280);
      for(let i=0;i<count;i++){
        const angle=i*tau/count,co=Math.cos(angle),si=Math.sin(angle);
        const nx=axis[0]*co+v[0]*si,ny=axis[1]*co+v[1]*si,nz=axis[2]*co+v[2]*si;
        const fold=t+.089*Math.sin(2*angle+t*3)+.061*co;
        const elbow=Math.exp(-((fold-1)**2)*13),wrist=Math.exp(-((fold-1.52)**2)*64);
        const phase=fold*23+1.5*co;
        const depth=(.0038+.002*bend)*elbow+.003*wrist;
        const radius=r+fullness+depth*Math.sin(phase);
        const shade=1-.11*elbow*(.5-.5*Math.sin(phase))-cuffShade;
        const tilted=slope-depth*98*Math.cos(phase);
        ring.push([at(center[0]+radius*nx,center[1]+radius*ny,center[2]+radius*nz),
          dir(nx+tangent[0]*tilted,ny+tangent[1]*tilted,nz+tangent[2]*tilted),
          i/count,t,shade<.992?tone(color,shade):null]);
      }
      // Unwrap once at the back of the wrist. The patterned band keeps its
      // circumference through an elbow bend, including the apple pose.
      ring.push([ring[0][0],ring[0][1],1,t,ring[0][4]]);
      if(last)strip(last,ring,color,near&&t>1.742?5.18+look*.001:5,false);
      last=ring;
    }
  }
  const blink=(t+p.id*.53)%4.6;
  const shut=p.marks?.some(m=>m.age<.3)?1:Math.min(1,Math.max(0,(.126-Math.abs(blink-4.46))/.083));
  // Oval footprint and articulated boots.
  if(!firstPerson)for(let i=0;i<n;i++){
    const edge=a=>ground(.34*Math.cos(a),(.23+.76*flat)*Math.sin(a));
    g.face(ground(0,0),edge(i*tau/n),edge((i+1)*tau/n),null,0x51586a,0,[0,1,0]);
  }
  for(const {side,u,toe,forward,reach,hip,knee,ankle,shoulder,elbow,hand,cup} of limbs){
    if(detail&&hip[1]>knee[1]+.09&&knee[1]>ankle[1]+.1){
      const leg=(x,y,z)=>{
        const a=y<knee[1]?ankle:knee,b=y<knee[1]?knee:hip;
        const q=(y-a[1])/Math.max(.001,b[1]-a[1]);
        return at(x+u,y,z+a[2]+(b[2]-a[2])*q);
      };
      const h=knee[1]-ankle[1];
      shape(leg,[[ankle[1],.05,.05],[ankle[1]+.53*h,.066,.069],[ankle[1]+.78*h,.065,.068],
        [knee[1],.068,.072],[knee[1]+(hip[1]-knee[1])*.65,.088,.093],[hip[1],.091,.092]],ink,14);
    }else{
      g.rod(at(...hip),at(...knee),.09,ink,mid?10:6,.068,5);
      g.rod(at(...knee),at(...ankle),.069,ink,mid?10:6,.047,5);
      if(mid)oval(at,...knee,.069,.073,.067,ink,8);
    }
    const boot=(x,y,z)=>at(x+u,toe+y,z+forward+
      Math.max(0,y-.17)*(knee[2]-forward)/Math.max(.16,knee[1]-ankle[1]));
    shape(boot,[[.018,.078,.138,0,.04],[.058,.081,.144,0,.041],[.083,.08,.139,0,.039],
      [.103,.078,.126,0,.032],[.133,.072,.09,0,.011],[.167,.067,.072],[.218,.07,.076],
      [.277,.075,.078],[.29,.056,.06]],shoe,mid?12:6);
    if(mid){
      shape(boot,[[.007,.078,.14,0,.04],[.016,.083,.146,0,.04],[.04,.083,.146,0,.04],
        [.048,.08,.143,0,.04]],ink,12);
      if(look===1)shape(boot,[[.247,.078,.082],[.255,.082,.085],[.302,.081,.086],[.31,.06,.06]],trim,10);
      if(near&&look!==3)for(const y of [.148,.181,.214]){
        for(const s of [-1,1])line(boot,[[s*.037,y,.065],[0,y+.014,.084],[-s*.037,y+.027,.067]],.0047,look===2?gold:0xe0b082);
      }
      if(look!==1){
        const shaft=(x,y,z)=>at(x+u,ankle[1]+y*(knee[1]-ankle[1]),z+forward+y*(knee[2]-forward));
        shape(shaft,[[0,.072,.076],[.23,.076,.08],[.31,.073,.077],[.52,.08,.082],[.74,.081,.083]],shoe,12);
        if(look===3){
          shape(shaft,[[.69,.082,.084],[.8,.08,.082],[.91,.078,.081],[.927,.064,.064]],shoe,14);
          shape(shaft,[[.74,.082,.085],[.76,.084,.086],[.827,.084,.086],[.84,.079,.082]],0x8e4050,14);
          shape(shaft,[[.91,.079,.081],[.921,.08,.082],[.938,.068,.073]],0xe1a079,14);
          if(near){
            oval(shaft,side*.052,.789,.069,.013,.043,.008,gold,9);
            line(shaft,[[side*.054,.31,.054],[side*.059,.54,.057],[side*.06,.74,.057]],.0025,0x925260);
          }
        }else shape(shaft,[[.65,.081,.084],[.675,.086,.089],[.756,.086,.088],[.77,.064,.065]],trim,10);
        shape(shaft,[[.24,.081,.085],[.29,.081,.085]],tone(shoe,.71),10);
      }
    }
    if(mid)sleeve(shoulder,elbow,hand);
    else{
      g.rod(at(...shoulder),at(...elbow),.101,coat,6,.086,5);
      g.rod(at(...elbow),at(...hand),.086,coat,6,.077,5);
    }
    const [hx,hy,hz]=hand;
    if(near||cup){
      // Roll the existing mitten palm up, then curl the fingers inward.
      // Wrist, embroidery and thumb follow the same continuous transform.
      const pitch=Math.atan2(hz-elbow[2],elbow[1]-hy);
      const angle=pitch+cup*Math.atan2(Math.sin(1.69-pitch),Math.cos(1.69-pitch));
      const c=Math.cos(angle),s=Math.sin(angle);
      const glove=(x,y,z)=>{
        const curl=Math.max(0,-y)*cup;
        return at(hx+x-side*curl*.53,hy+y*c+z*s+curl*curl*1.31,hz-y*s+z*c+curl*.096);
      };
      const palm=(x,y,z)=>dir(x,y*c+z*s,z*c-y*s);
      shape(glove,[[-.149,.004,.004],[-.143,.031,.029],[-.125,.052,.045],
        [-.093,.063,.053],[-.061,.063,.054],[-.029,.058,.051],[.019,.053,.05],[.04,.052,.048]],mitt,13,5,palm);
      shape(glove,[[-.038,.059,.053],[-.031,.061,.055],[-.006,.058,.053],[.013,.055,.051]],tone(mitt,.8),14,5,palm);
      oval(glove,side*(-.047+cup*.083),-.068,.033+cup*.048,.028,.045,.026,mitt);
      if(near){
        const v=(x,y,z)=>glove(x*side,y,z);
        for(const y of [-.093,-.075]){
          const wool=look===2?0xb6d8ff:0xf5c296;
          line(v,[[-.025,y,.051],[0,y+.02,.056],[.025,y,.051]],.0034,wool);
        }
      }
    }else oval(at,hx,hy-.066+reach*.064,hz+.027+reach*.05,.067,.096,.067,mitt);
  }
  if(apple?.size>0){
    const {x,y,z,size}=apple,golden=p.fruit==='gold';
    const fruit=(u,v,w)=>at(x+size*u,y+size*v,z+size*w);
    const skin=golden?0xffb622:0xef213e;
    // Rolled shoulders around a recessed stem, with a folded two-tone leaf.
    const profile=[[-.081,.001],[-.091,.038],[-.078,.063],[-.045,.084],[.002,.098],
      [.04,.097],[.069,.085],[.084,.065],[.088,.044],[.083,.027],[.064,.001]];
    let last;
    for(const [j,[h,r]] of profile.entries()){
      const [y0,r0]=profile[Math.max(0,j-1)],[y1,r1]=profile[Math.min(j+1,profile.length-1)];
      const ring=[],count=near?30:10,len=Math.hypot(y1-y0,r0-r1);
      for(let i=0;i<count;i++){
        const a=i*tau/count,u=Math.sin(a),v=Math.cos(a),radius=r*(1+.026*Math.cos(5*a));
        ring.push([fruit(radius*u,h,.96*radius*v),dir(u*(y1-y0)/len,(r0-r1)/len,v*(y1-y0)/len)]);
      }
      if(last)strip(last,ring,skin,5.03);
      last=ring;
    }
    if(mid){
      line(fruit,[[0,.061,0],[.005,.101,.002],[.022,.134,.009]],.008,0x60331e,.005);
      const a=fruit(.009,.108,0),b=fruit(-.043,.133,.003),c=fruit(-.101,.148,.015);
      for(const side of [-1,1])g.face(a,fruit(-.054,.116,.036*side),c,b,side>0?0x49993a:0x83c750,5.03,dir(0,1,side*.55));
      if(near){
        line(fruit,[[.009,.109,0],[-.043,.134,.003],[-.101,.149,.015]],.002,0xb6d965,.001);
        for(const s of [-1,1]){
          oval(fruit,-.047,.047,s*.078,.012,.016,.005,golden?0xfff8cb:0xffb7a3);
          oval(fruit,-.027,.06,s*.079,.005,.006,.003,0xffedcd);
        }
      }
    }
  }
  // A soft fitted waist, an asymmetric fall over the hips and a lined hem.
  // The front rests over the thighs when seated, the back stays on the seat.
  const hem=[.647,.726,.518,.883][look]+sit*[.113,.084,.205,.029][look],back=-.022-walk*.01;
  const flare=[.304,.235,.323,.236][look],waist=[.158,.187,.152,.157][look];
  const chest=(x,y,z)=>local(x,y+breath*Math.max(0,(y-1)*2.4),z);
  const skirt=(x,y,z)=>{
    const fall=Math.max(0,Math.min(1,(1.044-y)/(1.044-hem)));
    const front=Math.max(0,Math.min(1,(z+.022)/.176));
    const lap=fall*front*sit*(look===3?.26:1);
    return chest(x+wind*.53*fall,y+lap*.197+fall*(.009*Math.sin(x*29+t*1.16)+walk*x*.074),
      z+lap*.136+Math.abs(walk)*front*fall*.051+(look===2?walk*x*fall*.46:0));
  };
  // A separate lined skirt. The pleats fan out below the waist, then
  // flatten across the thighs and turn down at the knees when seated.
  const dressHem=.565;
  if(look===3){
    const bend=Math.min(1,Math.max(sit,(-lift-.06)/.43));
    const folds=16,segments=fine?112:near?80:mid?48:16;
    const rings=near?[0,.16,.33,.48,.63,.76,.845,.877,.891,.934,.95,.988,1,1.015]:[0,.46,.78,.89,.93,1];
    let last;
    for(const q of rings){
      const row=[],lined=q>1;
      const border=near?(q===.891||q===.95):q===.93;
      for(let i=0;i<segments;i++){
        const a=i*tau/segments,u=Math.sin(a),v=Math.cos(a),front=Math.max(0,v);
        const phase=folds*a+.32*Math.sin(a*4)+q*(wind*20+.26*Math.sin(3*a));
        const flute=Math.cos(phase)-.24*Math.cos(phase*2);
        const radius=q*(.014*flute+.009*Math.sin(5*a+wind*12))-(lined?.013:0);
        const slope=q*.78*(Math.sin(phase)-.48*Math.sin(2*phase));
        const width=.149+.162*q+radius,depth=.117+.105*q+radius;
        const x=width*u+q*q*wind;
        const standing=.999-(.999-dressHem)*q+q*q*(.012*Math.cos(5*a)+.005*flute+.018*walk*u);
        const liftFront=Math.min(1,front*1.55);
        const seated=.999-.254*q+liftFront*(.208*q+.04*Math.sin(q*Math.PI)-.114*q**9);
        const y=standing+(seated-standing)*bend+(lined?.012:0);
        const z=depth*v-.016*q+q*(walk*u*.159+Math.abs(walk)*front*.066)
          +bend*q*(.076+liftFront*(.158+.124*sit));
        const shade=(.89+.105*flute-.21*Math.max(0,1-q*3))*(lined?.58:1);
        const tint=border?0xffbe9f:0xa3264c;
        row.push([chest(x,y,z),dir(u+slope*v,.34+bend*liftFront,v*1.27-slope*u),i/segments,.43*q,tone(tint,shade)]);
      }
      row.push([row[0][0],row[0][1],1,row[0][3],row[0][4]]);
      if(last)strip(last,row,scarf,near&&q>.63&&q<=.845?5.48:5,false);
      last=row;
    }
  }
  const edge=flare-.003,midY=(hem+.99)*.5;
  const belt=look===0?0x6a182f:look===2?0x253970:look===3?0x8d1f44:tone(coat,.68);
  let rows=mid&&look===3?[[hem,.204,.156],[hem+.004,.235,.171,0,trim],
    [hem+.016,.239,.177,0,trim],[hem+.034,.227,.174,0,trim],[hem+.043,.218,.166]]:mid?[
    [hem-.006,.016,.013,back],[hem-.008,edge-.006,.183,back,trim],
    [hem+.005,edge+.006,.201,back,trim],[hem+.04,edge+.005,.2,back,trim],
    [hem+.052,edge-.002,.195,back,trim],[hem+.063,edge-.009,.192,back],
    [hem+.071,edge-.012,.191,back,gold],[midY+.02,waist+(flare-waist)*.5,.17,-.008],
    [.957,waist+.015,.14],[1.006,waist+.004,.131],[1.017,waist+.007,.135,0,belt],
    [1.045,waist+.006,.135,0,belt],[1.054,waist,.128,0,belt],
    [1.093,waist+.008,.131],[1.158,.188,.146,.006],[1.23,.2,.155,.009],
    [1.301,.211,.152,.006],[1.351,.211,.14],[1.394,.166,.115],[1.437,.084,.075]]:
    [[hem,flare,.193,back],[hem+.056,edge,.19,back,trim],[1.04,waist,.13],[1.26,.206,.157],[1.35,.207,.136],[1.43,.09,.08]];
  if(mid&&look===3){
    rows.push([.973,.187,.149],[1.006,.164,.136],[1.014,.167,.14,0,belt],
      [1.048,.166,.14,0,belt],[1.054,.158,.131,0,belt],[1.134,.182,.145,.006],[1.245,.203,.16,.009],
      [1.325,.217,.151],[1.38,.194,.132],[1.437,.104,.09]);
  }
  if(mid&&look===1){
    rows.splice(0,15,[hem,.155,.135],[hem+.01,.228,.174],[hem+.035,.235,.179],
      [.904,.216,.161],[1.067,.196,.147],[1.158,.199,.152,.006]);
  }
  if(fine)rows=clothProfile(rows,4,2);
  let previous;
  const count=fine?48:near?32:mid?18:8;
  const stitched=mid&&look!==3;
  for(let j=0;j<rows.length;j++){
    const [y,w,d,z=0,color=coat]=rows[j],row=[];
    const fall=Math.max(0,Math.min(1,(1.04-y)/(1.04-hem)));
    const low=rows[Math.max(0,j-1)],high=rows[Math.min(j+1,rows.length-1)];
    const dy=Math.max(.002,high[0]-low[0]);
    for(let i=0;i<count+(stitched?1:0);i++){
      const a=tau*i/count,u=Math.sin(a),v=Math.cos(a);
      const fold=6*a+.58*Math.sin(a*3+wind*9)+.3*fall;
      const amp=mid?(look===1?.005:.012)*fall:0;
      const tension=Math.exp(-((y-1.063)**2)*95);
      const crease=53*y+2.5*Math.sin(3*a)+1.7*Math.sin(a+walk*.42);
      const depth=.0045*tension*u*u;
      const r=amp*Math.sin(fold)+depth*Math.sin(crease),dr=amp*6*Math.cos(fold);
      const h=y+fall*(.012*v-.006*Math.sin(4*a+.16)+.005*Math.cos(fold)
        +(look===3?.044*Math.exp(-u*u*22)*Math.max(0,v):0));
      const slope=((low[1]-high[1])*u*u+(low[2]-high[2])*v*v)/dy-53*depth*Math.cos(crease);
      const facing=Math.max(0,v);
      const shade=1-.29*Math.exp(-((y-(look===0?1.21:1.357))**2)*105)
        -.21*u**4*Math.exp(-((y-1.19)**2)*17)-.085*fall*(1-Math.sin(fold))
        -.105*tension*u*u*(.5-.5*Math.sin(crease))-.13*facing*Math.exp(-u*u*200);
      const tint=color===gold||color===belt?coat:color;
      row.push([skirt((w+r)*u,h,z+(d+r)*v),dir(u-dr*v/w,slope,(v+dr*u/w)*w/d),
        stitched?i/count:.228*u,stitched?y-hem:h,tone(tint,shade)]);
    }
    if(previous){
      if(color===gold||color===belt){
        const plain=v=>[v[0],v[1],v[2],v[3]];
        strip(previous.map(plain),row.map(plain),color,5,!stitched);
      }else{
        const material=y<hem+.057?5.2:!stitched?5:look===2?5.44:look===1?5.47:5.46;
        strip(previous,row,color,material,!stitched);
      }
    }
    previous=row;
  }
  if(mid){
    const seam=rows.slice(1).filter(([y])=>y>=hem+.03&&y<1.36).map(([y,w,d,z=0])=>[0,y,d+z+.004]);
    if(look!==3)line(skirt,seam,.004,belt);
    if(look===1){
      for(const [y,z] of [[1.251,.168],[1.137,.158],[1.025,.154]]){
        for(const s of [-1,1]){
          const tab=(x,h,v)=>skirt(s*(.088+x),y+h,z-.014+v-x*.41);
          oval(tab,0,0,0,.038,.023,.013,0x69392c,9);
          for(const edge of [-1,1])
            line(skirt,[[s*.088,y+edge*.009,z-.002],[s*.047,y+edge*.011,z+.009],
              [s*.012,y+edge*.008,z+.015],[0,y,z+.016]],.0042,0xe3b17c);
          if(near)oval(tab,.014,0,.012,.006,.006,.004,gold,7);
        }
        const horn=(x,h,v)=>skirt(x+h*.38,y+h,z+.022+v+.006*Math.cos(h*66));
        shape(horn,[[-.039,.002,.002],[-.036,.009,.009],[-.029,.012,.012],[-.009,.009,.009],
          [.006,.009,.009],[.025,.012,.012],[.034,.01,.01],[.038,.002,.002]],0xe8ab6e,9);
        shape(horn,[[-.007,.011,.011],[.007,.011,.011]],0x814833,9);
      }
      for(const s of [-1,1]){
        const pocket=(x,y,z)=>skirt(s*(x+.124),y,z+.141-x*.5+( .91-y)*.093);
        shape(pocket,[[hem+.04,.011,.002],[hem+.046,.047,.01],[hem+.071,.063,.018],
          [.913,.063,.016],[.95,.063,.011]],tone(coat,.87),12);
        shape(pocket,[[.891,.012,.009],[.901,.052,.019],[.918,.068,.023],[.949,.069,.023],
          [.958,.066,.015],[.961,.054,.008]],tone(coat,1.09),12);
        oval(pocket,0,.922,.022,.009,.009,.006,0xc39661,8);
      }
    }else if(look===3){
      const placket=seam.filter(([,y])=>y>1.054);
      line(chest,placket,.005,0xd5b6a9);
      for(const s of [-1,1]){
        for(const [y,z] of [[1.247,.165],[1.169,.155],[1.093,.136]]){
          oval(chest,s*.05,y,z,.013,.013,.008,0xc1865c,8);
          oval(chest,s*.05,y+.002,z+.004,.01,.01,.007,0xffeaaf,8);
        }
        // Gathered velvet loops and loose folded ends, tied over the belt.
        const bow=(x,y,z)=>chest(s*x,y,z);
        ribbon(bow,[[.012,1.029,.159,.012],[.046,.99,.178,.023,-.008],
          [.056+wind*.22,.941,.209,.024,-.009],[.075+wind*.3,.886,.215,.022,-.009],
          [.079+wind*.31,.876,.21,.008]],belt);
        let last;
        const steps=near?12:5;
        for(let k=0;k<=steps;k++){
          const q=k/steps,ring=[],h=.012+.032*Math.sin(2.15*q);
          const r=.014+.019*Math.sin(Math.PI*q);
          for(let j=0;j<steps;j++){
            const a=tau*j/steps,u=Math.sin(a),v=Math.cos(a);
            const x=.007+.103*q+.007*u-.012*q**5;
            const y=1.031+.012*q+h*u;
            const z=.167+r*v+.006*Math.cos(u*5+q)-.021*q*q;
            ring.push([bow(x,y,z),dir(s*(q-.4),u,v),x,y,tone(scarf,.81+.21*q+.12*v)]);
          }
          if(last)strip(last,ring,scarf);
          last=ring;
        }
      }
      oval(chest,0,1.029,.182,.024,.026,.021,belt);
      pin(chest,0,1.03,.204,.017);
    }else{
      for(const [y,z] of [[.93,.15],[1.125,.148],[1.22,.166]])
        oval(skirt,0,y,z,.015,.015,.011,gold,7);
      line(skirt,[[-.036,1.006,.14],[.036,1.006,.14],[.036,1.05,.14],[-.036,1.05,.14],[-.036,1.006,.14]],.006,gold);
      if(look===2){
        for(const s of [-1,1]){
          ribbon((x,y,z)=>chest(s*x,y,z),[[.126,1.385,.124,.05,-.033],[.111,1.289,.153,.044,-.024],
            [.053,1.17,.162,.026,-.01],[0,1.104,.148,.004]],0x698bd0);
          line(chest,[[s*.11,1.323,.158],[s*.053,1.201,.172],[0,1.109,.152]],.007,trim);
        }
      }
    }
  }
  if(look===0){
    // A split cape, raised by the waving arm. Roll the lining under the edge.
    const segments=detail?80:near?48:mid?24:12;
    let last;
    for(const [h,w,d,color] of clothProfile([[1.445,.142,.117,coat],[1.396,.255,.173,0xc12b46],
      [1.311,.327,.209,0xc12b46],[1.189,.381,.233,0xc12b46],[1.178,.383,.235,gold],
      [1.162,.391,.241,trim],[1.146,.396,.245,trim],[1.128,.392,.243,trim],
      [1.117,.373,.226,trim],[1.136,.341,.205,belt]],3,detail?4:1)){
      const row=[],fall=Math.min(1,(1.445-h)/.315);
      const gap=fall<1?.55*fall*fall:Math.asin(.207/w);
      for(let i=0;i<=segments;i++){
        const a=gap+i*(tau-2*gap)/segments,u=Math.sin(a),v=Math.cos(a);
        const raise=Math.max(0,limbs[u<0?0:1].elbow[1]-1.105-lift)*Math.abs(u)**3;
        const r=.019*fall*Math.cos(8*a+.44*fall),curl=.54*fall*Math.sin(8*a+.44*fall);
        const y=h+fall*(.074*v+.012*Math.sin(6*a)+raise);
        const liftNormal=h>1.18?.28+.84*(1-fall)**2:(h-1.15)*29;
        const occlusion=.96-.19*(1-fall)**2+.075*Math.cos(8*a+.44*fall);
        // The two open edges meet at the centre back. Use a whole number
        // of repeats on each side so the motifs taper with the cape.
        const binding=Math.min(i,segments-i)*2/segments;
        row.push([chest((w+r)*u,y,(d+r)*v),dir(u+curl*v,liftNormal,v*1.35-curl*u),
          binding,h,tone(color,occlusion)]);
      }
      if(last)strip(last,row,color,5.38,false);
      last=row;
    }
  }
  if(firstPerson)return;
  // Two loops of knit. Sample the complete tube so the silhouette rolls
  // back into the neck instead of terminating in a straight, open edge.
  function collar(top){
    const count=detail?48:near?32:18,cross=detail?12:near?9:6;
    let previous;
    for(let j=0;j<=cross;j++){
      const phi=tau*j/cross,h=Math.sin(phi),r=Math.cos(phi),row=[];
      for(let i=0;i<count;i++){
        const a=tau*i/count,u=Math.sin(a),v=Math.cos(a);
        const sag=top?.018:.037;
        const slope=(look%2?1:-1)*(top?-.021:.024);
        const y=(top?1.451:1.4)+slope*u-sag*v+h*(top?.044:.052)+.006*Math.sin(a*3);
        const pleat=.0032*Math.sin(phi*3+a*2)+.0017*Math.sin(32*a+phi);
        const radius=r*(top?.033:.045)+pleat;
        const x=((top?.181:.184)+radius)*u,z=((top?.151:.156)+radius)*v+.005;
        const shade=(top?1:.9)+.1*h-.14*Math.max(0,-r)-.1*Math.cos(3*phi+2*a);
        row.push([chest(x,y,z),dir(u*r-slope*h*4,h,v*r+sag*h*4),
          x+.08*z,.047*phi,tone(look===0&&top?trim:scarf,shade)]);
      }
      if(previous)strip(previous,row,scarf,5.32);
      previous=row;
    }
  }
  collar(false);collar(true);
  if(mid&&look===0){
    for(const s of [-1,1]){
      ribbon((x,y,z)=>chest(x*s,y,z),[[.017,1.344,.228,.021],[.048,1.282,.234,.021],
        [.067+wind,1.216,.218,.022],[.068+wind,1.194,.21,.011]],0x752344);
      oval(chest,.052*s,1.351,.213,.053,.037,.026,0x882043);
    }
    pin(chest,0,1.347,.247,.043);
    if(near)for(const s of [-1,1]){
      oval(chest,.069*s,1.195,.218,.026,.026,.024,gold);
    }
  }else if(mid&&look===2){
    pin(chest,0,1.367,.211,.054);
    for(const s of [-1,1]){
      line(chest,[[0,1.35,.202],[.042*s,1.308,.187],[.11*s,1.335,.165]],.005,gold);
      oval(chest,.107*s,1.333,.163,.012,.018,.009,trim,7);
    }
  }else if(mid){
    const length=look===3?.271:.338;
    const end=(q,u,v)=>{
      const twist=.35*q-.47*Math.sin(q*4+.5);
      const x=-.079-.064*Math.sin(q*2.45)+wind*q+.062*u;
      const y=1.405-q*length+.022*u*Math.cos(q*4.7);
      const z=.19-.073*Math.exp(-q*16)+.022*Math.sin(q*6)-.012*q+.05*twist*u+.009*Math.cos(5*u+q*2)+.014*v;
      return chest(x,y,z);
    };
    const count=detail?24:14;
    let prev;
    for(let j=0;j<=count;j++){
      const q=j/count,row=[];
      for(let k=0;k<count;k++){
        const a=tau*k/count,u=Math.sin(a),v=Math.cos(a);
        const ridge=Math.sin(5*u+q*2);
        const stripe=detail&&(j===19||j===21);
        const tint=stripe?(look===3?0xf9bfaf:0x245a50):scarf;
        row.push([end(q,u,v),dir(.22*u+.65*v*ridge,.13*Math.cos(q*5),v),
          u*.062,q*length,tone(tint,.94+.074*Math.cos(5*u+q*2))]);
      }
      if(prev)strip(prev,row,scarf,5.32);
      prev=row;
    }
    if(near)for(let i=-5;i<=5;i++){
      const u=i*.183;
      g.rod(end(.982,u,0),end(1.112+.014*Math.cos(i*5),u,.3),.0047,scarf,6,.0035,5);
    }
    if(look===3){
      // A gathered hood and a small enamel clasp at the scarf crossing.
      shape(chest,[[1.145,.012,.016,0,-.184],[1.197,.119,.062,0,-.15],
        [1.296,.219,.107,0,-.136],[1.376,.221,.14,0,-.106],[1.425,.166,.116,0,-.078]],trim);
      oval(chest,.104,1.389,.178,.033,.033,.012,0xd89d55);
      pin(chest,.104,1.389,.194,.026);
    }
  }
  if(mid&&faceMesh)drawFace(g,head,headNormal,haircut,shut,wind);
  else oval(head,0,1.628,.025,.153,.16,.153,0xffdfca,n);
  shape(head,[[1.453,.125,.085,0,-.069],[1.501,.175,.126,0,-.067],
    [1.628,.184,.114,0,-.074],[1.73,.182,.135,0,-.036],[1.816,.118,.13]],hair,n,7);
  if(mid){
    const long=haircut===0||haircut===2;
    for(const side of [-1,1]){
      // Tapered locks with volume and unequal lengths around the nape.
      const width=haircut===2?.238:haircut===0?.19:.166;
      for(let i=0;i<3;i++){
        const x=side*(.028+.051*i),root=-.148+.028*i;
        const bottom=long?(haircut===2?1.005+i*.065:1.145+i*.035):1.43+i*.022;
        const tip=long?side*(.034+width*i*.47)+wind*(i+1):x+side*(haircut===3?.09:.004);
        shape(head,[[bottom,.001,.001,tip,-.211],
          [bottom+.068,.044,.039,tip*.74+x*.26,-.205],
          [1.555,.072,.08,x,-.136+.017*i],[1.675,.061,.069,x,root+.036],
          [1.763,.018,.015,x*.67,root+.025]],i===1?tone(hair,.87):hair,near?9:6,7);
      }
      // The side pieces curve out past the cheeks, then taper back in.
      const end=long?1.317:1.467;
      const tip=side*(long?(haircut===0?.168:.19):.145)+wind*.65;
      shape(head,[[end,.001,.002,tip,.12],[end+.042,.024,.039,side*.163,.089],
        [1.555,.036,.072,side*.162,.055],[1.675,.041,.082,side*.155,.051],
        [1.776,.033,.061,side*(haircut===3?.17:.142),.044]],hair,near?10:6,7);
      ribbon(head,[[side*.15,1.73,.111,.012],[side*.152,1.646,.112,.013],
        [side*.143,1.49,.137,.006],[tip,end,.123,.001]],tone(hair,1.19),7);
      if(near){
        ribbon(head,[[side*.149,1.657,.126,.012],[side*.151,1.639,.127,.009],
          [side*.15,1.602,.13,.001]],shine,7);

      }
    }
  }
  // Folded holly leaves and faceted berries stitched through the hat band.
  // Arc length follows the turned brim, including the tilted beret.
  function cockade(place,beret){
    const brooch=(x,y,z)=>{
      const a=-.625+x/.22;
      const r=(beret?.244:.221)+z;
      return place(r*Math.sin(a)+(beret?.012:0),(beret?1.824:1.785)+y,r*Math.cos(a));
    };
    for(const side of [-1,1]){
      const leaf=(u,v,d)=>brooch(side*(u*.82-v*.55),v*.82+u*.55,d);
      const spine=[leaf(0,0,.008),leaf(.049,0,.025),leaf(.105,0,.011)];
      for(const s of [-1,1]){
        const a=leaf(.029,.026*s,.009),b=leaf(.054,.018*s,.014),c=leaf(.076,.021*s,.009);
        const green=s>0?0x418565:0x20564b;
        g.face(spine[0],a,b,spine[1],green,5,headNormal(-.55,s*.65,.78));
        g.face(spine[1],b,c,spine[2],s>0?0x69a66c:0x34735c,5,headNormal(-.41,s*.5,.87));
      }
      g.rod(spine[0],spine[1],.0026,0xe3c271,4,.002,5);
      g.rod(spine[1],spine[2],.002,0xe3c271,4,.0007,5);
      const berry=brooch(side*.035,-.014,.018);
      let previous;
      for(let i=0;i<=7;i++){
        const a=tau*i/7,p=brooch(side*.035+.016*Math.cos(a),-.014+.016*Math.sin(a),.007);
        if(previous)g.face(previous,p,berry,null,i<4?0xff5261:0xa51d39,1);
        previous=p;
      }
    }
    pin(brooch,0,0,.029,.038);
  }
  // Soft wool hat, turned cuff, gold piping and a pom-pom.
  if(look===3){
    const tilt=(x,y,z)=>head(x,y-.135*x,z);
    shape(tilt,[[1.754,.195,.19],[1.785,.205,.207],[1.822,.239,.234,.012],
      [1.857,.242,.238,.019],[1.896,.205,.205,.023],[1.929,.123,.133,.019],
      [1.94,.016,.023,.016]],scarf,n,5,headNormal);
    shape(tilt,[[1.746,.202,.209],[1.753,.21,.214],[1.786,.214,.211],[1.791,.204,.208]],0x81203e,n,5,headNormal);
    oval(tilt,.014,1.942,0,.022,.014,.022,scarf);
    if(near)cockade(tilt,true);
    else if(mid)pin(tilt,-.146,1.81,.179,.034);
  }else{
  shape(head,[[1.748,.19,.185],[1.816,.2,.199],[1.905,.16,.161,.018,-.017],
    [1.956,.093,.09,.052,-.041],[1.96,.003,.005,.073,-.051]],coat);
  shape(head,near?[[1.742,.198,.201],[1.75,.216,.217],[1.759,.217,.219],[1.784,.214,.216],
    [1.81,.215,.218],[1.818,.215,.216],[1.826,.192,.197]]:
    [[1.742,.198,.201],[1.759,.217,.219],[1.81,.215,.218],[1.826,.192,.197]],trim,n,near?5.16:5);
  oval(head,.071,1.965,-.05,.068,.065,.068,trim);
  if(mid){
    shape(head,[[1.83,.201,.2],[1.84,.196,.196]],gold);
    if(near)cockade(head,false);
    else if(look===0||look===2)pin(head,-.143,1.784,.18,.048);
  }
  }
  paintFrost(g,p,dist,at,lift,walk,{limbs,head,chest,hem:look===3?dressHem:hem,back});
}
