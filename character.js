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
  // Keep the eyes at camera height. Long locks follow the skull at their
  // roots but hang over the coat even when the visitor looks down or away.
  function head(x,y,z,drape=0){
    x*=.88;z*=.906;
    const height=.046+(y-1.62)*.918,v=z*bc+height*bs;
    const turn=x*hc+v*hs,depth=v*hc-x*hs;
    const chin=crouch*(seated?0:.33);
    const back=depth+.035+chin+drape*(z-depth-chin);
    return local(turn+(x-turn)*drape,1.58+height*bc-z*bs+breath+drape*(height*(1-bc)+z*bs),
      back+flat*Math.max(0,-.232-back));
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
  // A slight weight shift in the standing pose settles onto the planted
  // foot. It fades out before a stride, lift, crouch or seat transition.
  const rest=(1-p.walk)*(1-sit)*(1-flat)*(1-smooth(crouch/.21))*(1-smooth(jump/.15));
  const limbs=[];
  for(const side of [-1,1]){
    const s=side*walk;
    const swing=lying||seated?0:Math.max(0,side*p.walk*Math.cos(p.phase));
    const u=side*(.09-.013*swing+.014*sit);
    const leap=Math.min(1,jump*3),toe=swing*.083+jump+leap*(side>0?.11:.025);
    const forward=-.132*flat+s*.278+sit*.47+.16*lean-.13*leap+.019*side*(1-p.walk)*(1-sit)*(1-flat);
    const hip=[side*.089-.014*rest,.854+lift-.008*side*rest,.021*s+.012*side*rest];
    const knee=[side*(.081+.016*sit)-.008*rest,.487+jump-crouch*.42+sit*.18+leap*.09+.049*swing,
      .023+.019*side*rest+flat*.068+s*.148+.108*swing+crouch*.44+sit*.25+leap*.15+.045*lean];
    const ankle=[u,.186+toe,forward];
    const reach=side>0?Math.min(1,(p.throwTime||0)/.32):0;
    const scoop=sit?0:crouch/.54;
    const arm=side*(.219+(bench?-.028:.06)*flat+.011*Math.abs(s));
    const shoulder=[side*.174,1.329+lift+breath+.007*side*rest,-.029*s-.01*side*rest];
    const elbow=[arm*1.119+.006*rest,1.088+lift+.233*reach+.03*scoop,-.038-.012*side*rest-s*.134+reach*.174+.21*scoop];
    const hand=[arm*(1.19-.49*sit-.74*scoop),.877+lift+.685*reach+.185*sit-.16*scoop+.056*s*s,
      .066+.019*side*rest-.12*flat-s*.225+.374*reach+.264*sit+.344*scoop];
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
    // Interior actions use a believable two-stage reach. The dominant hand
    // rises toward the face for a drink or bite, while the other hand steadies
    // a pot or an open book. This is only applied to the player's first-person
    // mesh, so remote visitors keep the existing network pose contract.
    const propType=p.propAction?.prop?.type;
    const use=smooth(p.propAction?.progress||0);
    if(p.firstPerson&&use&&['coffee','tea','pot','cake','book'].includes(propType)){
      const support=propType==='book'||propType==='pot';
      if(side>0){
        const targetX=propType==='book'?.12:.17;
        hand[0]+=(targetX-hand[0])*.74*use;
        hand[1]+=(1.12-hand[1])*.74*use;
        hand[2]+=(.265-hand[2])*.74*use;
        elbow[0]+=(side*.24-elbow[0])*.48*use;
        elbow[1]+=(1.18-elbow[1])*.48*use;
        elbow[2]+=(.19-elbow[2])*.48*use;
      }else if(support){
        hand[0]+=( -.12-hand[0])*.58*use;
        hand[1]+=(1.03-hand[1])*.58*use;
        hand[2]+=(.24-hand[2])*.58*use;
        elbow[0]+=( -.23-elbow[0])*.38*use;
        elbow[1]+=(1.12-elbow[1])*.38*use;
        elbow[2]+=(.15-elbow[2])*.38*use;
      }
    }
    limbs.push({side,u,toe,forward,swing,reach,hip,knee,ankle,shoulder,elbow,hand,cup});
  }
  return {t,lift,sit,walk,breath,wind,at,local,dir,head,headNormal,limbs,flat,ground,apple,rest};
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
  ball(head(0,1.62,0),.156);
  ball(head(0,1.779,0),.18);
  ball(head(.023,1.85,-.022),.115);
  if((p.look??p.id%4)!==3)ball(head(.123,1.918,-.085),.055);
  ball(local(0,1.39,.01),.173);
  ball(local(0,1.206,.01),.163);
  ball(local(0,1.018,0),.144);
  for(const side of [-1,1])ball(local(.105*side,.794+sit*.16,-.02),.153);
  for(const {hip,knee,ankle,shoulder,elbow,hand,reach,u,toe,forward,cup,side} of limbs){
    segment(shoulder,elbow,.08);
    segment(elbow,hand,.07);
    ball(at(hand[0]-side*.047*cup,hand[1]-.048+reach*.048+.076*cup,hand[2]+.043+.049*cup),.074);
    segment(hip,knee,.073);
    segment(knee,ankle,.059);
    ball(at(...ankle),.067);
    ball(at(u,toe+.074,forward+.075),.083);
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

// Sweep flattened, tapered locks over the skull. Keep the cross sections
// and normals in head space so all visitors can share the same four cuts.
const winterHair=new Map();
function hairSections(cut,level){
  const key=cut*4+level;
  if(winterHair.has(key))return winterHair.get(key);
  const locks=[],long=cut===0||cut===2;
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  const mix=(a,b,t)=>a+(b-a)*t;
  const arc=(a,b,c,t)=>mix(mix(a,b,t),mix(b,c,t),t);
  // Each section defines the centre, half-width, thickness and turn of
  // the lock. Take the longitudinal slope from adjacent section centres.
  function lock(sections,shade,swing,seed){
    // Round each lock before it tapers. The previous four-sided base made
    // every lock read as a long flat card in the wardrobe view.
    const sides=[5,7,9,11][level],rows=[];
    for(let j=0;j<sections.length;j++){
      const [x,y,z,w,d,a]=sections[j],row=[];
      const lo=sections[Math.max(0,j-1)],hi=sections[Math.min(sections.length-1,j+1)];
      const co=Math.cos(a),si=Math.sin(a),q=j/(sections.length-1);
      const drape=smooth((1.617-y)/.202);
      for(let i=0;i<sides;i++){
        const u=Math.sin(i*tau/sides),v=Math.cos(i*tau/sides);
        const nx=co*u*d/w-si*v,nz=si*u*d/w+co*v;
        const ny=(nx*(hi[0]-lo[0])+nz*(hi[2]-lo[2])+
          (hi[3]-lo[3])*u*u*d/w+(hi[4]-lo[4])*v*v)/Math.max(.004,lo[1]-hi[1]);
        const edge=.76+.24*Math.abs(v);
        const px=x+co*w*u-si*d*v,pz=z+si*w*u+co*d*v;
        // Tuck the roots inside both the rolled brim and the tilted beret.
        const tuck=mix(1,Math.min(1,.177/Math.hypot(px,pz)),smooth((y-1.69)/.06));
        row.push({x:px*tuck,y,z:pz*tuck,nx,ny,nz,
          u:.5+seed+.042*u,v:y-.95,drape,sway:swing*q*q,
          tint:tone(winterStyles[cut].hair,shade*edge*(.87+.18*smooth(q*3)+.08*q**4))});
      }
      rows.push(row);
    }
    locks.push(rows);
  }
  // The back is a fan, round at the nape and progressively flatter where
  // it rests on the shoulders. The two short cuts curl in opposite ways.
  const fans=[7,10,14,18][level],steps=[5,8,11,15][level];
  for(let i=0;i<fans;i++){
    const s=2*i/(fans-1)-1,a=1.647*s,u=Math.sin(a),v=Math.cos(a);
    const wave=Math.sin(9*s+cut),edge=Math.abs(s);
    // Keep the long cuts on the shoulders instead of letting a single strip
    // pull all the way down the back. The silver centre still clears the
    // collar while its side locks stay shorter.
    const end=[1.062,1.451,1.005,1.391][cut]+(long?.139:.048)*edge+.024*wave;
    const sections=[];
    for(let j=0;j<=steps;j++){
      const q=j/steps,y=mix(1.8,end,q);
      const neck=smooth((1.693-y-.082*edge*edge)/.241);
      const curl=q*q*(.032*Math.sin(q*6.2+s*4)+.018*wave);
      const tip=long?curl:cut===1?-.03*q**3:.057*q**4;
      const width=long?(cut===2?.284:.245):.186;
      const x=mix(.178,.197,smooth(q*5))*u+tip*u+
        neck*(width*Math.sin(s*1.31)-.19*u)+.012*q*Math.sin(s*7);
      const laid=long?-.329+.133*edge*edge:-.262+.163*edge*edge;
      const z=mix(-.188*v-.014,laid,neck)-tip*v+.011*wave*q;
      const taper=.014+.986*(1-q**(long?4:6));
      const w=taper*(.47/(fans-1))*(1+.17*neck);
      const thickness=.042*taper*(1+.32*neck);
      sections.push([x,y,z,w,thickness,a*(1-.71*neck)]);
    }
    lock(sections,.98+.074*wave,long?1.09+.39*wave:.32,.33*s);
  }
  // A short crown layer breaks up the single fan silhouette. These locks sit
  // behind the part and overlap the roots of the longer strands, giving the
  // hair a cap of volume before it falls toward the collar.
  for(const i of [-2,-1,0,1,2]){
    const s=i/2,side=i===0?0:Math.sign(i),spread=.052+Math.abs(s)*.024;
    const sections=[
      [s*.031,1.858,-.018-.012*s*s,.032,.024,-s*.28],
      [s*.061,1.804,-.074-.018*s*s,.041,.031,-s*.46],
      [s*.075,1.738,-.143-.028*s*s,.038,.029,-s*.62],
      [s*(.092+spread*.12),1.676,-.208-.041*s*s,.025,.019,-s*.74]
    ];
    lock(sections,.94+.035*side,long?.82:.42,s*.18);
  }
  for(const s of [-1,1]){
    // The temple arcs leave the cheekbone clear in profile. The outer
    // curls continue across the scarf, the fine inner lock ends at the jaw.
    const end=[1.287,1.49,1.221,1.423][cut]+.018*s;
    const sweep=[.203,.128,.238,.219][cut];
    const side=([x,y,z,w,d])=>[s*x,y,z,w,d,-s*1.05];
    lock([[.147,1.79,.071,.042,.018],[.164,1.703,.054,.054,.027],
      [.17,1.609,.026,.047,.026],[.174,1.537,.028,.046,.024],
      [long?.204:.174,end+(long?.116:.026),long?.141:.062,.032,.016],
      [sweep,end,long?.193:.095,.001,.001]].map(side),.96,.58,s*.21);
    if(level){
      lock([[.118,1.765,.119,.026,.013],[.138,1.69,.105,.028,.017],
        [.149,1.617,.073,.02,.012],[.146,1.557,.067,.017,.009],
        [.14,1.508,.081,.009,.005],[.129,1.48+s*.01,.099,.0007,.0007]].map(side),1.09,.22,s*.114);
      if(long)lock([[.166,1.633,.024,.029,.01],[.183,1.495,.039,.033,.017],
        [.23,1.427,.099,.025,.014],[.235,1.365,.146,.012,.008],
        [.18,end+.013,.202,.001,.001]].map(side),1.035,.83,s*.27);
    }
  }
  // Sweep the fringe from an off-centre part. The varying lengths leave
  // small wedges of forehead between the tips instead of a straight line.
  const part=[.032,-.055,.004,.061][cut];
  const lengths=[
    [1.614,1.686,1.664,1.642,1.691,1.662,1.632],
    [1.631,1.665,1.694,1.663,1.676,1.686,1.605],
    [1.603,1.664,1.685,1.637,1.679,1.667,1.616],
    [1.638,1.681,1.672,1.657,1.681,1.695,1.622]
  ][cut];
  for(const [i,tip] of [-.145,-.104,-.06,-.015,.046,.095,.148].entries()){
    const x0=part+tip*.71,x1=tip+(i===3?part*.29:0);
    const sections=[],n=[3,5,8,10][level];
    for(let j=0;j<=n;j++){
      const q=j/n,x=arc(x0,mix(part,x1,.63),x1,q);
      const y=mix(1.795,lengths[i],q);
      const z=.173-2.86*x*x+.012*Math.sin(q*3.24)-.013*(1-q)**3+.004*Math.cos(i*4);
      const taper=.02+.98*(1-q**2.25);
      sections.push([x,y,z,(i===3?.048:.039)*taper,.014*taper,Math.atan(-5.98*x)]);
    }
    lock(sections,1.04+.062*Math.cos(i*4),.132,tip);
  }
  winterHair.set(key,locks);
  return locks;
}

function paintGuest(g,p,dist,firstPerson=false){
  const look=p.look??p.id%4,style=winterStyles[look],haircut=p.hair??look;
  const {coat,trim,scarf,mitt}=style;
  const {hair}=winterStyles[haircut];
  const ink=look===3?0x493344:0x302339,gold=look===2?0xb2e4ff:0xf6be60,shoe=[0x652c37,0x693928,0x313553,0x592738][look];
  const detail=dist<3.25,near=dist<10,mid=dist<23,n=detail?40:near?26:mid?14:7;
  const fine=detail&&!firstPerson;
  const {t,lift,sit,walk,breath,wind,at,local,dir,head,headNormal,limbs,flat,ground,apple,rest}=guestPose(p);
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
        else if(band)row.push([pt,normal,i/segments,(y-1.79)/.033]);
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
  // Surface normals come from the dressed, posed mesh. World space reverses
  // local Z. Use opposite windings for front and back panels and for mirrors.
  function normals(grid,sign,closed=true){
    for(let j=0;j<grid.length;j++){
      const row=grid[j],lo=grid[j-1]||row,hi=grid[j+1]||row,n=row.length;
      for(let i=0;i<n;i++){
        const l=row[i?i-1:closed?n-1:0][0],r=row[i+1<n?i+1:closed?0:i][0];
        const b=lo[i][0],a=hi[i][0];
        const x=r[0]-l[0],y=r[1]-l[1],z=r[2]-l[2];
        const u=a[0]-b[0],v=a[1]-b[1],w=a[2]-b[2];
        const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
        const length=Math.sqrt(nx*nx+ny*ny+nz*nz);
        const s=length?sign/length:0;
        row[i][1]=length?[nx*s,ny*s,nz*s]:[0,1,0];
      }
    }
  }
  function join(a,b){
    const u=a[1],v=b[1],x=u[0]+v[0],y=u[1]+v[1],z=u[2]+v[2];
    const l=Math.sqrt(x*x+y*y+z*z)||1;
    a[1]=b[1]=[x/l,y/l,z/l];
  }
  // Follow the triangles of a garment for fasteners and snow. Interpolate
  // in material coordinates so the fittings turn with the underlying cloth.
  function sample(grid,j,i,rise=0,n=grid[0].length){
    j=Math.max(0,Math.min(grid.length-1,j));
    i=(i%n+n)%n;
    const y=Math.min(grid.length-2,Math.floor(j)),x=Math.floor(i);
    const v=j-y,u=i-x,next=(x+1)%n;
    const a=grid[y][x],b=grid[y+1][next],c=v>u?grid[y+1][x]:grid[y][next];
    const s=1-Math.max(u,v),t=Math.min(u,v),q=Math.abs(u-v);
    const coord=k=>s*(a[0][k]+rise*a[1][k])+t*(b[0][k]+rise*b[1][k])+q*(c[0][k]+rise*c[1][k]);
    return [coord(0),coord(1),coord(2)];
  }
  function indexAt(rows,value){
    let j=0;
    while(j<rows.length-2&&value>rows[j+1][0])j++;
    return j+Math.max(0,Math.min(1,(value-rows[j][0])/(rows[j+1][0]-rows[j][0])));
  }
  const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
  const bump=x=>Math.exp(-x*x);
  const mix=(a,b,t)=>a+(b-a)*t;
  const bend=Math.max(sit,ease((-lift-.055)/.47));
  const contacts={};
  function sleeve(limb,opening){
    const {shoulder:a,elbow:b,hand:c,side}=limb;
    const delta=(x,y)=>[x[0]-y[0],x[1]-y[1],x[2]-y[2]];
    const unit=v=>{const s=1/(Math.hypot(...v)||1);return [v[0]*s,v[1]*s,v[2]*s]};
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const upper=delta(b,a),lower=delta(c,b),flex=1-dot(unit(upper),unit(lower));
    const up=unit(upper),down=unit(lower);
    const count=opening.length,grid=[],cut=look===3?.009:look===1?.005:0;
    const rows=near?[[.52,.074,.081],[.67,.067,.073],[.765,.061,.069],
      [.81,.066,.074],[.905,.068,.071],[.97,.061,.067],[1.035,.068,.071],
      [1.14,.069,.073],[1.275,.065,.07],[1.45,.06,.066],[1.56,.064,.069],
      [1.645,.059,.062],[1.714,.049,.053],[1.742,.053,.058,gold],
      [1.77,.062,.066,trim],[1.81,.064,.068,trim],[1.948,.062,.064,trim],
      [1.99,.059,.062,trim],[2.016,.041,.043,trim]]:
      [[.52,.075,.08],[.78,.062,.067],[1,.068,.072],[1.31,.065,.07],
        [1.71,.053,.057],[1.8,.064,.068,trim],[2,.061,.063,trim],[2.016,.041,.043,trim]];
    if(fine){
      rows.splice(9,0,[1.37,.061,.065]);
      rows.splice(13,0,[1.69,.052,.055]);
    }
    // Transport the underside of the sleeve around the elbow. A projected
    // fixed axis flips when the forearm points straight at the viewer.
    let last=[0,-1,0],across=[1,0,0];
    const radius=.34+Math.min(.12,flex*.13);
    for(const [t,w,d,color=coat] of rows){
      const turn=Math.max(0,Math.min(1,(t-1+radius)/(2*radius)));
      const q=t>1+radius?t-1:radius*turn*turn;
      const center=a.map((x,k)=>x+upper[k]*(t-q)+lower[k]*q);
      const tangent=unit(upper.map((v,k)=>mix(v,lower[k],turn)));
      const f=dot(across,tangent)/(1+dot(last,tangent));
      across=unit(across.map((x,k)=>x-f*(last[k]+tangent[k])));
      const front=cross(tangent,across);
      last=tangent;
      const ring=[],elbow=bump((t-1)*4),wrist=bump((t-1.58)*9);
      const fullness=cut*(1-ease((t-1.53)*6));
      for(let i=0;i<count;i++){
        const angle=tau*i/count,u=-Math.cos(angle),v=Math.sin(angle);
        const out=side*u;
        const axis=across.map((x,k)=>x*out+front[k]*v);
        const inside=Math.max(0,dot(axis,down)-dot(axis,up));
        // Tension lines spiral towards the inner elbow and die out at the
        // outer seam. Leave the rolled, embroidered cuff undistorted.
        const fold=.53*u-.55*v+.38*u*v;
        const compression=elbow*(.44+.56*inside);
        const pleat=(.006*compression+.003*wrist)*Math.sin(t*29+3.6*fold);
        const r=fullness+pleat-.013*inside*elbow;
        const shift=(.015*elbow+.011*wrist)*fold;
        const vertex=at(...center.map((x,k)=>x+across[k]*out*(w+r)+front[k]*v*(d+r)+tangent[k]*shift));
        const shade=1-.16*compression-.16*bump((t-1.706)*26)+pleat*12
          -.19*Math.max(0,-u)*(1-ease(Math.abs(center[2])*3))-.07*bump((t-.515)*5);
        ring.push([vertex,null,i/count,t,tone(color,shade)]);
      }
      grid.push(ring);
    }
    // The sleeve head starts on the actual armhole, front to back. The
    // long outer arc covers the deltoid while the short inner edge gathers
    // in the armpit. Match the slope of the upper arm at the far end.
    const cap=[],steps=fine?7:near?5:3;
    for(let j=0;j<steps;j++){
      const row=[],t=j/steps,s=1-t;
      for(let i=0;i<count;i++){
        const a=opening[i][0],b=grid[0][i][0],c=grid[1][i][0];
        const angle=i*tau/count,v=Math.sin(angle),top=(1-Math.cos(angle))*.5;
        const start=dir(side*(.009+.059*top),-.009-.013*top,.014*v);
        const point=a.map((x,k)=>mix(x,b[k],ease(t))+3*t*s*(s*start[k]+t*(b[k]-c[k])*(.36+1.66*top)));
        const shade=.99-.22*(1-top)**3-.13*bump(t*7)+.045*Math.sin(6*angle+t*3)*s;
        row.push([point,null,i/count,.52*t,tone(coat,shade)]);
      }
      cap.push(row);
    }
    grid.unshift(...cap);
    normals(grid,side);
    for(let i=0;i<count;i++)join(opening[i],grid[0][i]);
    limb.sleeve=(t,theta,rise)=>sample(grid,t<.52?steps*t/.52:steps+indexAt(rows,t),
      count*(.25+theta*side/tau),rise,count);
    for(let j=0;j<grid.length;j++){
      const row=grid[j],t=row[0][3];
      row.push([row[0][0],row[0][1],1,t,row[0][4]]);
      if(j)strip(grid[j-1],row,coat,near&&t>1.742?5.18+look*.001:5.06,false);
    }
  }
  function mitten({side,elbow,hand,cup,reach}){
    const [hx,hy,hz]=hand;
    const wave=side<0&&p.wave?Math.min(1,p.wave*4,(1.7-p.wave)*4):0;
    const pitch=Math.atan2(hz-elbow[2],elbow[1]-hy);
    const angle=mix(pitch-.215*(1-wave)*(1-reach),1.77,cup);
    const roll=side*mix(1.12-.96*wave-.61*reach,2.82,cup);
    const skew=mix(Math.atan2(hx-elbow[0],Math.hypot(hy-elbow[1],hz-elbow[2]))*.68,-.51*side,cup);
    const c=Math.cos(angle),s=Math.sin(angle),r=Math.cos(roll),q=Math.sin(roll);
    const l=Math.cos(skew),k=Math.sin(skew);
    // The thumb is on the inner edge of the back of the hand. Supination
    // turns it outwards as the palm comes under the apple.
    function glove(x,t,z){
      const along=Math.max(0,t-.053);
      z-=(1.85+2.04*cup)*along*along;
      const a=x*r+z*q,b=z*r-x*q,v=t*l-a*k;
      return at(hx+t*k+a*l,hy-v*c+b*s,hz+v*s+b*c);
    }
    const steps=fine?18:near?12:8;
    const palm=[[-.019,.035,.031],[.004,.041,.033],[.018,.043,.035],[.026,.041,.031],
      [.04,.044,.032],[.065,.051,.034],[.088,.052,.033],[.111,.048,.028],
      [.132,.038,.021],[.143,.023,.014],[.149,.002,.002]];
    const thumb=[[.027,.015,.012,.016],[.044,.023,.02,.03],[.066,.021,.02,.046],
      [.086,.018,.017,.056],[.099,.013,.012,.057],[.105,.002,.001,.054]];
    for(const digit of [false,true]){
      const grid=[],count=digit?(fine?12:8):steps;
      for(const [t,w,d,offset=0] of digit?thumb:palm){
        const row=[];
        for(let i=0;i<count;i++){
          const a=i*tau/count,u=Math.sin(a),v=Math.cos(a);
          const seam=.0018*bump(v*7),knuckle=ease((t-.038)*12);
          const x=u*(w-seam)*(1+.16*v*v)-side*(offset+.004*knuckle);
          const y=t-(digit?0:side*u*knuckle*.009);
          const z=v*(d-seam)*(1+.16*u*u)-(digit?.013+.016*ease((t-.035)*15):0);
          const shade=.99-.22*bump((t-.004)*49)-.12*bump(v*7)-.12*(digit?1:0);
          row.push([glove(x,y,z),null,i/count,t,tone(mitt,shade)]);
        }
        grid.push(row);
      }
      normals(grid,1);
      for(let j=0;j<grid.length;j++){
        const row=grid[j],v=row[0];
        row.push([v[0],v[1],1,v[3],v[4]]);
        if(j)strip(grid[j-1],row,mitt,digit?5:5.07,false);
      }
    }
  }
  const blink=(t+p.id*.53)%4.6;
  const shut=p.marks?.some(m=>m.age<.3)?1:Math.min(1,Math.max(0,(.126-Math.abs(blink-4.46))/.083));
  // Oval footprint and articulated boots.
  if(!firstPerson)for(let i=0;i<n;i++){
    const edge=a=>ground(.34*Math.cos(a),(.23+.76*flat)*Math.sin(a));
    g.face(ground(0,0),edge(i*tau/n),edge((i+1)*tau/n),null,0x51586a,0,[0,1,0]);
  }
  for(const {side,u,toe,forward,swing,reach,hip,knee,ankle,shoulder,elbow,hand,cup} of limbs){
    const dx=knee[0]-u,dy=knee[1]-ankle[1],dz=knee[2]-forward;
    const length=Math.hypot(dy,dz),c=dy/length,s=dz/length;
    // Use distance along the shin for the stocking and the leather shaft.
    // They bend together, including when the shin is almost horizontal.
    const shin=(x,h,z)=>at(u+x+dx*h/length,ankle[1]+c*h-s*z,forward+s*h+c*z);
    const shinNormal=(x,y,z)=>dir(x,c*y-s*z,s*y+c*z);
    if(mid){
      // A continuous stocking from ankle to hip. Turn each section through
      // the knee bend, with a fuller calf behind and the kneecap in front.
      const baseAngle=Math.atan2(dz,dy);
      const bend=Math.atan2(hip[2]-knee[2],hip[1]-knee[1])-baseAngle;
      const profile=[[0,.041,.043,0],[.25,.048,.051,-.003],[.52,.057,.061,-.008],
        [.69,.055,.059,-.006],[.83,.051,.054,-.002],[.93,.053,.056,.002],
        [1,.055,.059,.004],[1.07,.055,.058,.002],[1.18,.059,.063,0],
        [1.39,.069,.073,-.003],[1.65,.078,.084,-.004],[2,.083,.089,0]];
      const shoeTop=[.65,.29,.7,.826][look];
      const visible=profile.filter(([q])=>q<=(firstPerson&&!sit?1.65:2)&&q>shoeTop-.24);
      const rings=clothProfile(visible,4,fine?2:1),steps=fine?18:near?(firstPerson?10:14):8;
      const stocking=[];
      for(let j=0;j<rings.length;j++){
        const [q,w,d,shift]=rings[j],ring=[];
        const start=q<1?ankle:knee,end=q<1?knee:hip,t=q<1?q:q-1;
        const centre=start.map((v,i)=>v+(end[i]-v)*t);
        const a=baseAngle+bend*Math.max(0,Math.min(1,(q-.76)/.48));
        const ca=Math.cos(a),sa=Math.sin(a);
        for(let k=0;k<steps;k++){
          const u=Math.sin(k*tau/steps),v=Math.cos(k*tau/steps);
          const cap=bump((q-1)*12)*Math.max(0,v);
          const calf=bump((q-.585)*6);
          const z=d*v+shift+.006*cap-.004*calf;
          const x=w*u*(1-.036*side*u*calf)+side*(.004*calf-.005*bump((q-1.19)*7));
          const shade=1-.24*ease((q-1.25)*2.8)-.21*bump((q-shoeTop)*14)+.065*cap;
          ring.push([at(centre[0]+x,centre[1]-sa*z,centre[2]+ca*z),null,w*u,q*.32,tone(ink,shade)]);
        }
        stocking.push(ring);
      }
      normals(stocking,-1);
      for(let j=1;j<stocking.length;j++)strip(stocking[j-1],stocking[j],ink,5.03);
    }else{
      g.rod(at(...hip),at(...knee),.084,ink,6,.058,5);
      g.rod(at(...knee),at(...ankle),.058,ink,6,.047,5);
    }
    // Light outward turn, a lifted heel on the recovery step, and a
    // separate sole that narrows into the arch behind the ball of the foot.
    const turn=side*(.148-.084*Math.abs(walk)-.047*sit);
    function boot(x,y,z){
      // Rotate about the ball on toe-off and keep a little spring in the
      // toe even with the heel on the ground.
      const roll=ease((z-.102)/.094);
      return at(u+x+z*turn,toe+y-.21*swing*z+.012*roll,forward+z-x*turn);
    }
    if(!mid){
      shape(boot,[[.008,.065,.126,0,.046],[.081,.063,.122,0,.044],[.144,.053,.069],[.241,.055,.058]],shoe,6);
    }else{
      const count=fine?26:near?(firstPerson&&!detail?10:18):10;
      const welt=tone(shoe,1.58);
      // The last is wider under the big toe. Scoop out the instep, lift the
      // arch off the snow and rotate the top of the quarters with the shin.
      const last=[[.005,.065,.135,.05,ink],[.015,.069,.137,.05,ink],[.035,.069,.137,.05,ink],
        [.042,.067,.136,.05,welt],[.047,.063,.131,.049],[.068,.062,.127,.049],
        [.082,.061,.121,.046],[.097,.059,.099,.03],[.118,.057,.078,.016],
        [.147,.053,.062,.003],[.172,.052,.057,0],[.19,.051,.056,0]];
      const grid=[];
      for(const [y,w,d,pivot] of last){
        const row=[],top=ease((y-.115)/.075);
        for(let i=0;i<count;i++){
          const a=i*tau/count,v=Math.cos(a),t=Math.sin(a),z=pivot+v*d;
          const arch=bump((z-.014)*24)*(1-top);
          const ball=bump((z-.11)*16)*(1-top);
          const x=w*t*(1+.36*v*v*(1-top)+.13*ball-.14*arch-.057*side*t*arch)-.006*side*ball;
          const height=y+.019*arch*(1-ease((y-.009)/.048))+.006*ball*ease((y-.05)/.036);
          const point=boot(x,height,z),end=shin(x,y-.186,z);
          const shade=.96+.094*ball-.27*bump((y-.047)*105)-.18*arch;
          row.push([point.map((p,k)=>mix(p,end[k],top)),null,i/count,y,shade]);
        }
        grid.push(row);
      }
      normals(grid,-1);
      let previous,leather;
      for(let j=1;j<grid.length;j++){
        const color=last[j][4]||shoe;
        const paint=v=>[v[0],v[1],v[2],v[3],tone(color,v[4])];
        const ring=grid[j].map(paint);
        strip(color===leather?previous:grid[j-1].map(paint),ring,color,5.08);
        previous=ring;leather=color;
      }
      const h=length*[.694,.331,.745,.866][look],edge=Math.min(.042,h*.39);
      const shaft=near?[[.004,.051,.056],[.05*(h-edge)+.006,.058,.062],[.175*(h-edge),.055,.06],
        [.29*(h-edge),.051,.055],[.43*(h-edge),.053,.056],[.62*(h-edge),.059,.065],[.84*(h-edge),.064,.071],[h-edge,.065,.07],
        [h-edge+.006,.072,.076],[h-.006,.072,.078],[h+.003,.069,.074],[h+.006,.052,.054]]:
        [[.004,.051,.056],[.25*h,.052,.055],[h-edge,.064,.07],[h-.003,.072,.078],[h+.006,.052,.054]];
      const tube=[],binding=look===3?0x893347:trim;
      for(const [y,w,d] of shaft){
        const q=y/h,row=[];
        for(let i=0;i<count;i++){
          const a=i*tau/count,u=Math.sin(a),v=Math.cos(a);
          const pleat=.004*bump((q-.194)*7)*Math.sin(35*q+1.8*v+side*u);
          const rim=ease((q-.52)*2.5);
          const z=(d+pleat)*v-.009*rim+.003*bump(u*6)*v;
          const x=(w+pleat)*u;
          const shade=1-.19*bump((y-h+edge)*135)+pleat*24-.15*bump((v+.18)*10);
          const color=y>h-edge+.0001?binding:shoe;
          row.push([shin(x,y+rim*(.008*v+.004*side*u),z),null,i/count,q,tone(color,shade)]);
        }
        tube.push(row);
      }
      normals(tube,-1);
      for(let j=0;j<tube.length;j++){
        const row=tube[j],v=row[0];
        row.push([v[0],v[1],1,v[3],v[4]]);
        if(j)strip(tube[j-1],row,shoe,shaft[j][0]>h-edge+.0001?5.2:5.09,false);
      }
      if(near){
        if(look!==3){
          const cord=look===2?gold:0xe1af88;
          const lace=(x,y,z)=>sample(grid,indexAt(last,y),x*count,z);
          for(const sign of [-1,1]){
            line(lace,[[sign*.073,.099,.004],[0,.11,.006],[-sign*.073,.123,.004],
              [0,.135,.006],[sign*.073,.148,.004],[0,.16,.006],[-sign*.073,.17,.004]],.0031,cord);
          }
        }else{
          const strap=(u,h,z)=>sample(tube,indexAt(shaft,h),u*count,z,count);
          let prev;
          for(let k=0;k<=count;k++){
            const u=k/count,y=.092+.008*Math.sin(u*tau*2);
            const edge=[strap(u,y,.005),strap(u,y+.024,.005)];
            if(prev)g.face(prev[0],prev[1],edge[1],edge[0],0x763444,5,shinNormal(Math.sin(tau*u),0,Math.cos(tau*u)));
            prev=edge;
          }
          oval((x,y,z)=>strap(side*.164+x*2.4,.104+y,z+.008),0,0,0,.012,.014,.006,gold,7);
        }
      }
    }
    if(!mid){
      g.rod(at(...shoulder),at(...elbow),.083,coat,6,.071,5);
      g.rod(at(...elbow),at(...hand),.071,coat,6,.059,5);
    }
    const [hx,hy,hz]=hand;
    if(near||mid&&cup)mitten({side,elbow,hand,cup,reach});
    else oval(at,hx-side*.052*cup,hy-.064+reach*.064+.089*cup,hz+.023+reach*.05+.058*cup,.052,.076,.055,mitt,5);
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
      const ring=[],count=near?16:mid?10:4,len=Math.hypot(y1-y0,r0-r1);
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
  // Interior props use the same first-person mesh as the articulated hands.
  // The table copy remains in the cached room while this copy travels to the
  // palm, which makes the pickup and use readable without changing collision.
  if(firstPerson&&p.propAction?.prop){
    const action=p.propAction,prop=action.prop,type=prop.type;
    const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    const add=(a,b,s=1)=>a.map((v,i)=>v+b[i]*s);
    const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
    const t=ease(action.progress||0),time=action.time||0;
    const primary=limbs.find(l=>l.side>0)||limbs[limbs.length-1];
    const right=dir(1,0,0),forward=dir(0,0,1);
    const hand=at(primary.hand[0],primary.hand[1]+.055,primary.hand[2]+.075);
    const table=[prop.x,prop.y,prop.z];
    const held=['coffee','tea','pot','cake','book'].includes(type);
    const centre=held?blend(table,hand,t):table;
    const disk=(c,r,color)=>{
      const points=[];
      for(let i=0;i<12;i++){
        const a=i*tau/12;
        points.push(add(add(c,right,Math.cos(a)*r),forward,Math.sin(a)*r));
      }
      for(let i=0;i<points.length;i++)g.face(c,points[i],points[(i+1)%points.length],null,color,5,[0,1,0]);
    };
    const cup=(c,color,scale=1)=>{
      g.rod(add(c,[0,-.045*scale,0]),add(c,[0,.045*scale,0]),.039*scale,color,10,.032*scale,5);
      disk(add(c,[0,-.048*scale,0]),.053*scale,0xffdfad);
      const start=add(c,right,.044*scale),end=add(c,right,.103*scale);
      g.rod(start,add(start,[0,.028*scale,0]),.009*scale,0xffdfad,6);
      g.rod(add(start,[0,.028*scale,0]),add(end,[0,.028*scale,0]),.009*scale,0xffdfad,6);
      g.rod(add(end,[0,.028*scale,0]),end,.009*scale,0xffdfad,6);
      for(let i=0;i<2;i++){
        const a=time*1.3+i*2.8;
        g.rod(add(c,[0,.048*scale,0]),add(add(c,[0,.16*scale,0]),right,.016*Math.sin(a)*scale),.0035*scale,0xfff0c7,5,0);
      }
    };
    if(type==='coffee'||type==='tea')cup(centre,type==='coffee'?0x9b4b3d:0x3c6d6a);
    else if(type==='pot'){
      cup(centre,0x486678,1.35);
      g.rod(add(centre,right,-.105),add(centre,right,-.22),.018,0x9d633b,8,.012,5);
      g.rod(add(centre,right,.09),add(centre,right,.16),.012,0xe7af60,7,.009,5);
    }else if(type==='cake'){
      const c=add(centre,[0,.01,0]);
      g.box(c[0],c[1],c[2],.14,.075,.12,0xe7a55e);
      g.box(c[0],c[1]+.044,c[2],.132,.018,.112,0xffe5ae);
      g.point(...add(c,forward,.02),0xe9475a,.035,.4);
    }else if(type==='book'){
      const pageY=centre[1]+.008,half=.17;
      const left=add(centre,right,-half),mid=centre;
      const a=add(left,forward,-.11),b=add(mid,forward,-.11),c=add(mid,forward,.11),d=add(left,forward,.11);
      g.face(a,b,c,d,0xfff0cf,5,[0,1,0]);
      const e=add(mid,right,half),f=add(e,forward,-.11),h=add(e,forward,.11);
      g.face(b,f,h,c,0xfff7d7,5,[0,1,0]);
      g.rod(add(centre,forward,-.12),add(centre,forward,.12),.008,0x7c4a3d,6,.005,5);
      for(let i=-2;i<=2;i++)g.rod(add(add(centre,right,i*.052),forward,-.075),add(add(centre,right,i*.052),forward,-.01),.002,0xa9846e,4,0,5);
      // Lift the outer page while the opening gesture is in progress.
      if(t<1){
        const lift=.055*Math.sin(t*Math.PI);
        g.rod(add(b,[0,.006,0]),add(add(b,right,.13),[0,lift,0]),.003,0xfff0cf,5,0,5);
      }
    }else if(type==='candle'){
      const flame=.12+.025*Math.sin(time*8);
      g.point(prop.x,prop.y+.16,prop.z,0xffb24a,-.34,.28+.55*t);
      g.rod([prop.x,prop.y-.04,prop.z],[prop.x,prop.y+.09,prop.z],.017,0xffe7ac,8,.009,5);
      g.rod([prop.x,prop.y+.082,prop.z],[prop.x,prop.y+.082+flame,prop.z],.024,0xffa33f,7,0,5);
    }else if(type==='record'){
      const spin=time*3.4,r=.19,c=[prop.x,prop.y+.008,prop.z];
      disk(c,r,0x29263b);
      const a=spin,b=spin+.12;
      g.rod(add(c,right,Math.cos(a)*r*.78),add(c,right,Math.cos(b)*r*.78),.006,0xffd37b,5,.003,5);
      g.rod(add(add(c,right,-.024),forward,0),add(add(c,right,.024),forward,0),.008,0xffd37b,6,.006,5);
    }
  }
  // A soft fitted waist, an asymmetric fall over the hips and a lined hem.
  // The front rests over the thighs when seated, the back stays on the seat.
  const hem=[.689,.748,.54,.895][look],back=-.018-walk*.01;
  const chest=(x,y,z)=>{
    const twist=walk*Math.max(-.076,Math.min(.144,(y-1)*.48));
    const hip=bump((y-.87)*5),shoulder=ease((y-1.13)*4);
    return local(x+twist*z-.014*rest*hip,y+breath*Math.max(0,(y-1)*2.4)
      +rest*x*(.038*shoulder-.054*hip),z-twist*x+rest*x*(.097*hip-.053*shoulder));
  };
  // A separate lined skirt. The pleats fan out below the waist, then
  // flatten across the thighs and turn down at the knees when seated.
  const dressHem=.595;
  if(look===3){
    const folds=20,segments=fine?60:near?80:mid?56:16;
    const rings=fine?[0,.16,.33,.48,.63,.76,.845,.877,.891,.934,.95,.988,1,1.015]:
      near?[0,.33,.63,.845,.877,.891,.934,.95,1,1.015]:[0,.46,.78,.89,.93,1];
    const skirt=[];
    for(const q of rings){
      const row=[],lined=q>1;
      const border=near?(q===.891||q===.95):q===.93;
      for(let i=0;i<segments;i++){
        const a=i*tau/segments,u=Math.sin(a),v=Math.cos(a),front=Math.max(0,v);
        const phase=folds*a+.32*Math.sin(a*4)+q*(wind*20+.26*Math.sin(3*a));
        const flute=Math.cos(phase)-.24*Math.cos(phase*2);
        const radius=q*(.014*flute+.009*Math.sin(5*a+wind*12))-(lined?.013:0);
        const slope=q*.78*(Math.sin(phase)-.48*Math.sin(2*phase));
        const width=.149+.127*q+.019*q*q+radius,depth=.117+.105*q+radius;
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
      if(skirt.length)strip(skirt.at(-1),row,scarf,near&&q<=.845?5.48:5,false);
      skirt.push(row);
    }
    const pleats=rings.map(q=>[q]);
    contacts.skirt=(a,h,d)=>sample(skirt,indexAt(pleats,Math.min(1,(.999-h)/(.999-dressHem))),a*segments/tau,d,segments);
  }
  // Tailor two panels from the turned hem to the collar. Each row gives
  // height, half width, front depth, back depth, armhole angle, shoulder drop.
  const belt=look===0?0x6a182f:look===2?0x253970:look===3?0x8d1f44:tone(coat,.68);
  const panelSteps=fine?32:near?(firstPerson&&!detail?10:18):mid?10:4;
  const loose=look===1,short=look===3;
  const width=loose?.166:short?.14:.139;
  const apron=look===2?.309:loose?.224:short?.212:.276;
  const depth=look===2?.219:loose?.15:short?.162:.187;
  let lower=loose?[
    [hem,.208,.142,.158],[hem+.009,.222,.152,.172],[hem+.028,.224,.154,.176],
    [.835,.217,.152,.177],[.91,.201,.144,.17],[.979,.176,.134,.144],
    [1.036,width,.129,.125],[1.102,.171,.136,.124]]:
    [[hem,apron-.017,depth-.018,depth+.002],[hem+.004,apron-.003,depth,depth+.021,0,0,trim],
      [hem+.013,apron+.003,depth+.004,depth+.024,0,0,trim],
      [hem+(short?.028:.046),apron-.001,depth,depth+.018,0,0,trim],
      [hem+(short?.038:.056),apron-.01,depth-.009,depth+.01,0,0,trim],
      [hem+(short?.046:.064),apron-.014,depth-.015,depth+.006],
      ...short?[]:[[hem+.07,apron-.016,depth-.016,depth+.005,0,0,gold],
      ...look===2?[[.719,.248,.17,.198]]:[],[.833,.211,.158,.187],[.912,.185,.144,.161]],
      [.971,.159,.131,.13],[1.001,width+.004,.122,.113],[1.009,width+.009,.129,.121,0,0,belt],
      [1.044,width+.008,.128,.12,0,0,belt],[1.052,width,.119,.11],
      [1.077,width+.006,.123,.111],[1.117,.154,.132,.114]];
  lower.push([1.154,loose?.177:.164,.148,.121],[1.191,loose?.181:.171,.166,.131]);
  if(fine)lower=clothProfile(lower,6,2);
  const upper=[
    [1.21,.182,.174,.136,.34,.004],[1.242,.189,.181,.144,.53,.009],
    [1.283,.194,.176,.151,.62,.012],[1.32,.194,.161,.148,.63,.01],
    [1.357,.19,.143,.137,.58,.008],[1.388,.185,.121,.126,.49,.014],
    [1.415,.17,.096,.105,.32,.024],[1.433,.157,.076,.078,0,.034]];
  if(fine)upper.splice(6,0,[1.402,.179,.11,.117,.42,.019]);
  const rows=!mid?[[hem,apron,depth,depth],[hem+.05,apron-.01,depth,depth,0,0,trim],
    [1.04,width,.133,.123],[1.255,.193,.174,.144],[1.349,.197,.138,.13],[1.425,.091,.081,.08]]:
    lower.concat(near?upper:upper.filter((_,i)=>i%2===1));
  const pit=lower.length-1;
  function panel(front){
    const grid=[],sign=front?1:-1;
    for(const [y,w,f,b,cut=0,drop=0] of rows){
      const ring=[],fall=ease((1.04-y)/(1.04-hem)),tail=Math.max(0,(1.025-y)/(1.025-hem));
      const chestHeight=bump((y-1.26)*11),blades=bump((y-1.30)*13);
      const waist=bump((y-1.044)*14),hips=bump((y-.84)*10);
      const lap=bend*(short?.28:1),opening=ease((y-1.15)/.22);
      const dart=.52+.19*opening-.093*tail;
      for(let i=0;i<=panelSteps;i++){
        const s=i*2/panelSteps-1,side=s<0?-1:1,a=s*(Math.PI/2-cut);
        const u=Math.sin(a),v=Math.cos(a),edge=Math.abs(s),across=Math.abs(u);
        const limb=limbs[s<0?0:1],reach=limb.elbow[2]-.05;
        const raise=Math.max(0,limb.elbow[1]-1.1-lift);
        // A flatter yoke over the shoulder blades, then soft convex fronts
        // and a hollow at the small of the back. The darts take up the
        // extra cloth below each arm and release it over the hip.
        const dartLine=bump((across-dart)*15);
        const sideFold=(y-1.105)*65+side*walk*1.3-5.7*across;
        const tension=waist*across*across*(loose?.38:1);
        const gather=opening*edge**3*(.024*side*walk+.16*raise);
        const around=front?a:Math.PI-a;
        const fold=8*around+.44*Math.sin(around*5+side*.3)+.61*tail+.54*walk*u;
        const groove=Math.cos(fold)+.26*Math.cos(fold*2);
        const flow=tail**1.4*(loose?.006:short?.008:.014)*(1-.48*lap);
        const scoop=.005*tension*Math.sin(sideFold)+flow*groove;
        const seam=.0032*dartLine*(1-.75*fall);
        const depth=front?f:b;
        const flatness=front?.13+.155*chestHeight:.17+.21*blades;
        let x=(w+scoop-seam)*u*(1+.073*v*v);
        let z=sign*v*(depth*(1+flatness*u*u)+scoop-seam);
        if(front){
          z+=v*(.008*chestHeight*bump((across-.45)*5)+.004*bump(s*19));
        }else{
          z+=v*(.011*blades*bump(s*6)-.012*blades*bump((across-.61)*5)
            +.005*waist-.008*hips*bump((across-.46)*5));
        }
        z-=.009*ease((y-1.16)/.18);
        z+=opening*edge**3*(.19*reach-.014*side*walk);
        let h=y-drop*s*s+gather;
        // Transfer weight from one hip to the other. The hem lags behind
        // the pelvis. On a seat the front bridges the knees, the back stays
        // low, and the edge turns down again clear of the toes.
        const leading=front?Math.min(1,1.52*v):0;
        x+=.93*wind*fall*fall+.011*walk*hips+.011*lap*u*fall;
        z+=tail*(.061*Math.abs(walk)*leading+walk*u*(look===2?.143:short?.02:.071));
        h+=tail*tail*((look===2?.041:.015)*v*sign+.009*groove
          +.012*Math.sin(3*a+wind*9)+.025*walk*u+(short&&front?.039*bump(s*7):0));
        if(tail&&lap){
          const spread=look===2?1:loose?.62:.83;
          const seat=1.025-.226*tail+leading*(.13*tail+.03*Math.sin(tail*Math.PI)-.103*spread*tail**6);
          h=mix(h,seat+.28*(h-y),lap);
          z+=lap*tail*(.086+leading*(.102+.151*sit)*spread);
        }
        const shade=1-.21*edge**4*bump((y-1.18)*6)-.12*dartLine-.085*tension*(1-Math.sin(sideFold))
          -.16*waist*(loose?.22:1)-.24*bump((y-(look===0?1.226:1.37))*11)
          -.09*tail*(1-groove)-.1*bump(s*18)-.06*blades*(!front?1:0);
        ring.push([chest(x,h,z),null,front?s*.25:.5-s*.25,y-hem,shade]);
      }
      grid.push(ring);
    }
    normals(grid,-sign,false);
    return grid;
  }
  const front=panel(true),rear=panel(false);
  for(const limb of limbs){
    const i=limb.side<0?0:panelSteps;
    for(let j=0;j<=Math.min(pit,rows.length-1);j++)join(front[j][i],rear[j][i]);
    if(mid){
      const opening=front.slice(pit).map(row=>row[i]).concat(rear.slice(pit+1,-1).reverse().map(row=>row[i]));
      sleeve(limb,opening);
    }
  }
  // Trim, lining and belt have crisp material boundaries but share the
  // same surface and bend normals as the wool immediately beside them.
  for(const grid of [front,rear]){
    if(firstPerson&&grid===rear)continue;
    let lastColor,previous;
    for(let j=1;j<rows.length;j++){
      const [y,,,,,,color=coat]=rows[j];
      const material=color===trim?5.2:color!==coat||!mid?5:short?5.43:look===2?5.44:loose?5.47:5.46;
      const paint=v=>[v[0],v[1],v[2],v[3],tone(color,v[4])];
      const band=grid[j].map(paint);
      strip(color===lastColor?previous:grid[j-1].map(paint),band,coat,material,false);
      previous=band;lastColor=color;
    }
  }
  function clothAt(x,y,z=0){
    const j=indexAt(rows,y),lo=Math.floor(j),hi=Math.min(lo+1,rows.length-1);
    const w=mix(rows[lo][1],rows[hi][1],j-lo);
    const cut=mix(rows[lo][4]||0,rows[hi][4]||0,j-lo);
    const ratio=Math.max(-.99,Math.min(.99,x/w));
    const angle=Math.asin(ratio/(1+.073*(1-ratio*ratio)));
    const i=.5*panelSteps*(1+Math.min(1,Math.max(-1,angle/(Math.PI/2-cut))));
    return sample(front,j,i,z);
  }
  contacts.coat=(angle,h,d)=>{
    if(short&&h<hem)return contacts.skirt(angle,h,d);
    const a=Math.atan2(Math.sin(angle),Math.cos(angle));
    const frontSide=Math.abs(a)<=Math.PI/2;
    const u=frontSide?a:Math.sign(a)*Math.PI-a;
    // Offset out from the fabric, keeping the hit at its original height
    // along the coat instead of sliding up a sloping lapel.
    const grid=frontSide?front:rear,j=indexAt(rows,h),i=panelSteps*(.5+u/Math.PI);
    const point=sample(grid,j,i,d);
    if(!flat&&!p.lean)point[1]=sample(grid,j,i)[1];
    return point;
  };
  if(mid){
    // A raised overlapping facing, turned under at the edge. The buttons
    // and loops use the same garment coordinates even when sitting down.
    let last;
    for(const [y] of rows){
      if(y<hem+.029||y>1.358)continue;
      // The belt wraps over the fastening. Only the duffle has a full
      // centre placket. Carry the double-breasted edge past its buttons.
      if(!loose&&y>1.001&&y<1.052){last=null;continue}
      const edge=short?.077:0;
      const row=[[-.013,.002],[.004,.009],[.01,.002]].map(([x,z])=>clothAt(edge+x,y,z));
      if(last)for(let i=0;i<2;i++)g.face(last[i],row[i],row[i+1],last[i+1],i?belt:tone(coat,1.06),5,dir(i?.55:-.12,0,1));
      last=row;
    }
    if(look===1){
      for(const y of [1.25,1.14,1.024]){
        for(const s of [-1,1]){
          const tab=(x,h,v)=>clothAt(s*(.09+x),y+h,.005+v);
          oval(tab,0,0,0,.037,.022,.009,0x69392c,8);
          for(const edge of [-1,1])
            line(clothAt,[[s*.088,y+edge*.009,.013],[s*.047,y+edge*.011,.011],
              [s*.012,y+edge*.008,.019],[0,y,.02]],.0037,0xe3b17c);
          if(near)oval(tab,.014,0,.009,.006,.006,.004,gold,7);
        }
        const horn=(x,h,v)=>clothAt(x+h*.38,y+h,.023+v+.004*Math.cos(h*66));
        shape(horn,[[-.039,.002,.002],[-.036,.009,.009],[-.029,.012,.012],[-.009,.009,.009],
          [.006,.009,.009],[.025,.012,.012],[.034,.01,.01],[.038,.002,.002]],0xe8ab6e,8,5.03);
        shape(horn,[[-.007,.011,.011],[.007,.011,.011]],0x814833,8);
      }
      for(const s of [-1,1]){
        const pocket=(x,h,d)=>clothAt(s*(x+.117),h-.17*x,d);
        for(const flap of [false,true]){
          const grid=[];
          for(const [y,w,d] of flap?[[.884,.045,.019],[.893,.057,.029],[.908,.061,.03],[.947,.06,.017],[.953,.055,.003]]:
            [[.797,.041,.002],[.805,.054,.01],[.827,.058,.018],[.892,.056,.019],[.935,.056,.011]]){
            const row=[];
            for(let k=-4;k<=4;k++){
              const u=k/4;
              row.push([pocket(w*u,y+.007*u*u,d*(1-.86*u**4)),null,w*u,y]);
            }
            grid.push(row);
          }
          normals(grid,-s,false);
          for(let j=1;j<grid.length;j++)strip(grid[j-1],grid[j],tone(coat,flap?1.11:.83),5,false);
        }
        oval(pocket,0,.914,.03,.009,.009,.006,0xc39661,8);
      }
    }else if(look===3){
      for(const s of [-1,1]){
        for(const y of [1.247,1.169,1.093]){
          oval(clothAt,s*.05,y,.005,.013,.013,.008,0xc1865c,8);
          oval(clothAt,s*.05,y+.002,.01,.01,.01,.007,0xffeaaf,8);
        }
        // Pin both loops to the woven band. Below the coat the tails
        // follow the pleats, including the fabric resting on bent knees.
        const bow=(x,y,z)=>clothAt(s*x,y,z);
        const tail=(x,y,z)=>{
          if(y>=.922)return bow(x,y,z);
          const q=(.999-y)/(.999-dressHem);
          const angle=Math.asin(s*x/(.149+.127*q+.019*q*q));
          return contacts.skirt(angle,y,z);
        };
        ribbon(tail,[[.012,1.029,.022,.012],[.046,.99,.023,.023,-.008],
          [.056+wind*.22,.933,.024,.024,-.009],[.068+wind*.27,.922,.026,.023,-.009],
          [.075+wind*.3,.856,.019,.022,-.007],[.079+wind*.31,.832,.014,.008]],belt);
        let last;
        const steps=near?12:5;
        for(let k=0;k<=steps;k++){
          const q=k/steps,ring=[],h=.012+.032*Math.sin(2.15*q);
          const r=.014+.019*Math.sin(Math.PI*q);
          for(let j=0;j<steps;j++){
            const a=tau*j/steps,u=Math.sin(a),v=Math.cos(a);
            const x=.007+.103*q+.007*u-.012*q**5;
            const y=1.031+.012*q+h*u;
            const z=.037+r*v+.004*Math.cos(u*5+q);
            ring.push([bow(x,y,z),dir(s*(q-.4),u,v),x,y,tone(scarf,.81+.21*q+.12*v)]);
          }
          if(last)strip(last,ring,scarf);
          last=ring;
        }
      }
      oval(clothAt,0,1.029,.038,.024,.026,.021,belt);
      pin(clothAt,0,1.03,.059,.017);
    }else{
      for(const y of [.93,1.125,1.22])oval(clothAt,0,y,.011,.015,.015,.011,gold,7);
      line(clothAt,[[-.036,1.011,.011],[.036,1.011,.011],[.036,1.044,.011],[-.036,1.044,.011],[-.036,1.011,.011]],.006,gold);
      if(look===2){
        for(const s of [-1,1]){
          ribbon((x,y,z)=>clothAt(s*x,y,z),[[.104,1.385,.014,.036],[.101,1.305,.023,.04,-.014],
            [.078,1.261,.027,.038,-.011],[.054,1.191,.023,.027,-.009],[0,1.104,.009,.004]],0x698bd0);
          line(clothAt,[[s*.112,1.323,.03],[s*.084,1.269,.033],[s*.053,1.201,.032],[0,1.109,.016]],.005,trim);
        }
      }
    }
  }
  if(look===0){
    // A split cape, raised by the waving arm. Roll the lining under the edge.
    const segments=fine?72:near?48:mid?24:12;
    let last;
    for(const [h,w,d,color] of clothProfile([[1.425,.127,.104,coat],[1.377,.222,.149,0xb42644],
      [1.309,.271,.183,0xb42644],[1.189,.326,.205,0xb42644],[1.178,.329,.208,gold],
      [1.162,.337,.212,trim],[1.146,.341,.216,trim],[1.13,.338,.213,trim],
      [1.123,.326,.205,trim],[1.136,.31,.193,belt]],3,fine?3:1)){
      const row=[],fall=Math.min(1,(1.445-h)/.315);
      const gap=.573*fall*fall;
      for(let i=0;i<=segments;i++){
        const a=gap+i*(tau-2*gap)/segments,u=Math.sin(a),v=Math.cos(a);
        const raise=Math.max(0,limbs[u<0?0:1].elbow[1]-1.105-lift)*Math.abs(u)**3;
        const r=.012*fall*Math.cos(8*a+.44*fall),curl=.34*fall*Math.sin(8*a+.44*fall);
        const y=h+fall*(.067*v+.009*Math.sin(6*a)+raise);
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
    const count=detail?64:near?40:18,cross=detail?16:near?10:6;
    let previous;
    for(let j=0;j<=cross;j++){
      const phi=tau*j/cross,h=Math.sin(phi),r=Math.cos(phi),row=[];
      for(let i=0;i<count;i++){
        const a=tau*i/count,u=Math.sin(a),v=Math.cos(a);
        const sag=top?.017:.034;
        const slope=(look%2?1:-1)*(top?-.018:.022);
        const y=(top?1.433:1.388)+slope*u-sag*v+h*(top?.038:.046)+.006*Math.sin(a*3);
        const pleat=.0032*Math.sin(phi*3+a*2)+.0016*Math.sin(12*a+phi);
        const radius=r*(top?.031:.043)+pleat;
        const x=((top?.14:.159)+radius)*u,z=((top?.132:.148)+radius)*v+.009;
        const shade=(top?.945:.88)+.09*h-.18*Math.max(0,-r)-.08*Math.cos(3*phi+2*a);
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
      ribbon((x,y,z)=>chest(x*s,y,z),[[.017,1.344,.207,.018],[.043,1.282,.208,.02],
        [.058+wind,1.216,.194,.02],[.059+wind,1.194,.186,.01]],0x65203b);
      oval(chest,.044*s,1.351,.188,.045,.031,.022,0x7d193b);
    }
    pin(chest,0,1.347,.214,.034);
    if(near)for(const s of [-1,1]){
      oval(chest,.059*s,1.195,.19,.019,.019,.017,gold);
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
    const count=detail?32:16;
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
  shape(chest,[[1.373,.073,.069],[1.463,.059,.064,0,.016],[1.554,.068,.067,0,.025]],0xe0a78e,near?16:8,5.03);
  if(mid&&faceMesh)drawFace(g,head,headNormal,haircut,shut);
  else oval(head,0,1.628,.025,.149,.153,.152,0xffdfca,n);
  // A dark continuous underlayer keeps the nape closed between the locks.
  shape(head,[[1.457,.064,.052,0,-.074],[1.506,.145,.094,0,-.066],
    [1.618,.177,.119,0,-.054],[1.68,.173,.141,0,-.026],[1.72,.17,.168],[1.792,.159,.163]],
    tone(hair,.73),near?20:n,7);
  if(mid){
      // Keep the near-world strand spacing readable without letting the
      // layered crown overwhelm the coat mesh at walking distance.
      for(const sections of hairSections(haircut,fine?2:near?1:0)){
      let last;
      for(const section of sections){
        const row=section.map(p=>[
          head(p.x+wind*p.sway,p.y,p.z,p.drape),
          headNormal(p.nx,p.ny,p.nz),p.u,p.v,p.tint
        ]);
        if(last)strip(last,row,hair,7);
        last=row;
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
  // The front edge lifts over the parting. Let the bulk of the crown
  // settle behind the ear, leaving the face and the brow in the light.
  const hat=(x,y,z)=>head(x,y+.064*z-.041*x,z);
  if(look===3){
    const tilt=(x,y,z)=>head(x,y-.12*x+.053*z,z);
    shape(tilt,[[1.759,.19,.195],[1.784,.212,.21],[1.812,.239,.229,.013],
      [1.838,.244,.232,.021,-.006],[1.874,.215,.211,.025,-.015],
      [1.907,.132,.145,.028,-.024],[1.916,.002,.003,.025,-.031]],scarf,n,5,headNormal);
    shape(tilt,[[1.747,.188,.19],[1.754,.201,.204],[1.785,.205,.206],[1.792,.198,.198]],0x751b37,n,5,headNormal);
    oval(tilt,.025,1.919,-.031,.018,.013,.018,scarf);
    if(near)cockade(tilt,true);
    else if(mid)pin(tilt,-.146,1.81,.179,.034);
  }else{
    shape(hat,[[1.776,.185,.18],[1.82,.198,.196],[1.853,.191,.185,.009,-.012],
      [1.887,.168,.164,.025,-.03],[1.91,.136,.139,.046,-.052],
      [1.931,.083,.087,.069,-.072],[1.935,.002,.003,.092,-.084]],coat,n,5,headNormal);
    shape(hat,near?[[1.75,.183,.19],[1.758,.202,.208],[1.767,.21,.215],
      [1.789,.213,.216],[1.811,.21,.213],[1.821,.203,.204],[1.825,.19,.196]]:
      [[1.75,.183,.19],[1.766,.211,.215],[1.81,.21,.213],[1.825,.19,.196]],trim,n,near?5.16:5,headNormal);
    oval(head,.123,1.918,-.085,.058,.056,.058,trim);
    if(near)cockade(hat,false);
    else if(mid)pin(hat,-.131,1.785,.18,.039);
  }
  paintFrost(g,p,dist,at,lift,walk,{limbs,head,chest,hem:look===3?dressHem:hem,back,...contacts});
}
