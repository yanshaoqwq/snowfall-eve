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
    limbs.push({side,u,toe,forward,reach,hip,knee,ankle,shoulder,elbow,hand});
  }
  return {t,lift,sit,walk,breath,wind,at,local,dir,head,headNormal,limbs,flat,ground};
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
  for(const {hip,knee,ankle,shoulder,elbow,hand,reach,u,toe,forward} of limbs){
    segment(shoulder,elbow,.098);
    segment(elbow,hand,.086);
    ball(at(hand[0],hand[1]-.048+reach*.048,hand[2]+.043),.084);
    segment(hip,knee,.082);
    segment(knee,ankle,.067);
    ball(at(...ankle),.079);
    ball(at(u,toe+.085,forward+.075),.093);
  }
}

function paintGuest(g,p,dist,firstPerson=false){
  const look=p.look??p.id%4,style=winterStyles[look],haircut=p.hair??look;
  const {coat,trim,scarf,mitt}=style;
  const {hair,shine}=winterStyles[haircut];
  const ink=0x302339,gold=look===2?0xb2e4ff:0xf6be60,shoe=[0x652c37,0x693928,0x313553,0x904555][look];
  const near=dist<10,mid=dist<23,n=near?20:mid?12:7;
  const {t,lift,sit,walk,breath,wind,at,local,dir,head,headNormal,limbs,flat,ground}=guestPose(p);
  // A profile row contains height, horizontal radius, depth and optional
  // offsets. Shared normals keep the round silhouettes smooth in cel light.
  function shape(place,rows,color,segments=n,mode=5){
    let last;
    for(let j=0;j<rows.length;j++){
      const [y,w,d,x=0,z=0]=rows[j],row=[];
      const lower=rows[Math.max(0,j-1)],upper=rows[Math.min(j+1,rows.length-1)];
      const slope=(lower[1]-upper[1])/Math.max(.0001,upper[0]-lower[0]);
      for(let i=0;i<segments;i++){
        const a=tau*i/segments,u=Math.sin(a),v=Math.cos(a);
        const pt=place(x+w*u,y,z+d*v),normal=dir(u,slope,v*w/Math.max(.0001,d));
        row.push([pt,normal,color,0,0,mode]);
      }
      if(last)for(let i=0;i<segments;i++){
        const k=(i+1)%segments;
        for(const vertex of [last[i],last[k],row[k],last[i],row[k],row[i]])g.vertex(...vertex);
      }
      last=row;
    }
  }
  function oval(place,x,y,z,w,h,d,color,segments=near?10:6){
    shape(place,[[y-h,.001,.001,x,z],[y-h*.64,w*.8,d*.8,x,z],[y,w,d,x,z],
      [y+h*.64,w*.8,d*.8,x,z],[y+h,.001,.001,x,z]],color,segments);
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
  function strip(a,b,color){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      for(const v of [a[i],a[j],b[j],a[i],b[j],b[i]])g.vertex(v[0],v[1],color,0,0,5);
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
    const rows=look===3&&near?[[-.36,.014],[-.25,.073],[.02,.115],[.27,.118],[.39,.092],
      [.45,.105],[.65,.116],[.84,.106],[.9,.083],[1.02,.105],[1.21,.11],[1.33,.084],
      [1.47,.104],[1.64,.098],[1.77,.074],[1.8,.078,scarf],[1.99,.072,scarf],[2,.048,trim]]:
      near?[[-.38,.009],[-.31,.059],[-.16,.091],[.08,.104],[.32,.1],[.61,.091],
      [.81,.094],[.92,.088],[1.04,.097],[1.19,.087],[1.39,.093],[1.57,.084],[1.68,.074],
      [1.73,.078,gold],[1.77,.087,trim],[1.94,.085,trim],[2.01,.075,trim],[2.03,.048,trim]]:
      [[-.36,.018],[-.06,.1],[.5,.095],[1,.094],[1.42,.088],[1.71,.077],[1.8,.087,trim],[2,.077,trim],[2.02,.042,trim]];
    let last,axis=Math.abs(unit(upper)[2])<.8?[0,0,1]:[1,0,0];
    const count=near?14:9;
    for(let j=0;j<rows.length;j++){
      const [t,r,color=coat]=rows[j],center=along(t),ring=[];
      const tangent=unit(delta(along(t+.04),along(t-.04)));
      const v=unit(cross(tangent,axis));axis=cross(v,tangent);
      const [l,lr]=rows[Math.max(0,j-1)],[h,hr]=rows[Math.min(rows.length-1,j+1)];
      const slope=(lr-hr)/Math.max(.015,Math.hypot(...delta(along(h),along(l))));
      for(let i=0;i<count;i++){
        const angle=i*tau/count,co=Math.cos(angle),si=Math.sin(angle);
        const normal=axis.map((x,k)=>x*co+v[k]*si);
        const radius=r*(1+(t>.6&&t<1.7?.045*Math.sin(3*angle+t*4):0));
        ring.push([at(...center.map((x,k)=>x+radius*normal[k])),dir(...normal.map((x,k)=>x+tangent[k]*slope))]);
      }
      if(last)strip(last,ring,color);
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
  for(const {side,u,toe,forward,reach,hip,knee,ankle,shoulder,elbow,hand} of limbs){
    g.rod(at(...hip),at(...knee),.09,ink,mid?10:6,.068,5);
    g.rod(at(...knee),at(...ankle),.069,ink,mid?10:6,.047,5);
    if(mid)oval(at,...knee,.069,.073,.067,ink,8);
    const boot=(x,y,z)=>at(x+u,toe+y,z+forward);
    shape(boot,[[.018,.078,.138,0,.04],[.076,.081,.142,0,.04],[.124,.075,.12,0,.026],
      [.167,.067,.072],[.277,.075,.078],[.29,.056,.06]],shoe,mid?10:6);
    if(mid){
      shape(boot,[[.012,.077,.139,0,.04],[.044,.083,.146,0,.04]],ink,10);
      if(look%2)shape(boot,[[.247,.078,.082],[.255,.082,.085],[.302,.081,.086],[.31,.06,.06]],trim,10);
      if(near)for(const y of [.155,.19,.225]){
        for(const s of [-1,1])line(boot,[[s*.037,y,.065],[0,y+.014,.084],[-s*.037,y+.027,.067]],.0047,look===2?gold:0xe0b082);
      }
      if(look===2||look===0){
        const shaft=(x,y,z)=>at(x+u,ankle[1]+y*(knee[1]-ankle[1]),z+forward+y*(knee[2]-forward));
        shape(shaft,[[0,.072,.076],[.32,.074,.078],[.63,.08,.082],[.74,.081,.083]],shoe,10);
        shape(shaft,[[.65,.081,.084],[.675,.086,.089],[.756,.086,.088],[.77,.064,.065]],trim,10);
        shape(shaft,[[.24,.078,.081],[.29,.079,.082]],tone(shoe,.71),10);
      }
    }
    if(mid)sleeve(shoulder,elbow,hand);
    else{
      g.rod(at(...shoulder),at(...elbow),.101,coat,6,.086,5);
      g.rod(at(...elbow),at(...hand),.086,coat,6,.077,5);
    }
    const [hx,hy,hz]=hand;
    oval(at,hx,hy-.066+reach*.064,hz+.027+reach*.05,.067,.096,.067,mitt);
    if(near)oval(at,hx-side*.044,hy-.049,hz+.074,.033,.051,.031,mitt,7);
  }
  // A soft fitted waist, an asymmetric fall over the hips and a lined hem.
  // The front rests over the thighs when seated, the back stays on the seat.
  const hem=[.647,.726,.518,.754][look]+sit*[.113,.084,.205,.058][look],back=-.022-walk*.01;
  const flare=[.304,.235,.323,.232][look],waist=[.158,.197,.152,.216][look];
  const chest=(x,y,z)=>local(x,y+breath*Math.max(0,(y-1)*2.4),z);
  const skirt=(x,y,z)=>{
    const fall=Math.max(0,Math.min(1,(1.044-y)/(1.044-hem)));
    const front=Math.max(0,Math.min(1,(z+.022)/.176));
    const lap=fall*front*sit;
    return chest(x+wind*.53*fall,y+lap*.197+fall*(.009*Math.sin(x*29+t*1.16)+walk*x*.074),
      z+lap*.136+Math.abs(walk)*front*fall*.051+(look===2?walk*x*fall*.46:0));
  };
  const edge=flare-.003,midY=(hem+.99)*.5;
  const belt=look===0?0x6a182f:look===2?0x253970:tone(coat,.68);
  const rows=mid&&look===3?[[hem,.17,.145],[hem+.02,.226,.169],[hem+.051,.228,.171,0,0xd1bdba]]:mid?[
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
    const base=hem+.051,span=(1.35-base)/5;
    for(let i=0;i<5;i++){
      const y=base+i*span,w=[.234,.222,.211,.22,.23][i],d=[.18,.172,.16,.177,.18][i];
      rows.push([y+span*.18,w+.01,d+.009],[y+span*.51,w+.014,d+.014],
        [y+span*.86,w+.006,d+.008],[y+span,w-.01,d-.008,0,0xe4d5cd]);
    }
    rows.push([1.391,.19,.14],[1.43,.105,.094]);
  }
  if(mid&&look===1){
    rows.splice(0,15,[hem,.155,.135],[hem+.01,.228,.174],[hem+.035,.235,.179],
      [.904,.216,.161],[1.067,.196,.147],[1.158,.199,.152,.006]);
  }
  let previous;
  const count=near?36:mid?18:8;
  for(let j=0;j<rows.length;j++){
    const [y,w,d,z=0,color=coat]=rows[j],row=[];
    const fall=Math.max(0,Math.min(1,(1.04-y)/(1.04-hem)));
    const low=rows[Math.max(0,j-1)],high=rows[Math.min(j+1,rows.length-1)];
    const dy=Math.max(.002,high[0]-low[0]);
    for(let i=0;i<count;i++){
      const a=tau*i/count,u=Math.sin(a),v=Math.cos(a);
      const fold=6*a+.58*Math.sin(a*3+wind*9)+.3*fall;
      const amp=mid?(look%2?.003:.012)*fall:0,r=amp*Math.sin(fold),dr=amp*6*Math.cos(fold);
      const h=y+fall*(.012*v-.006*Math.sin(4*a+.16)+.005*Math.cos(fold));
      const slope=((low[1]-high[1])*u*u+(low[2]-high[2])*v*v)/dy;
      row.push([skirt((w+r)*u,h,z+(d+r)*v),dir(u-dr*v/w,slope,(v+dr*u/w)*w/d)]);
    }
    if(previous)strip(previous,row,color);
    previous=row;
  }
  if(mid){
    const seam=rows.slice(1).filter(([y])=>y>=hem+.03&&y<1.36).map(([y,w,d,z=0])=>[0,y,d+z+.004]);
    line(skirt,seam,look===3?.009:.005,look===3?0xb69e99:belt);
    if(look===1){
      for(const [y,z] of [[1.247,.168],[1.135,.158],[1.024,.154],[.916,.164]]){
        for(const s of [-1,1]){
          oval(skirt,s*.085,y,z-.016,.034,.021,.012,0x563125,7);
          line(skirt,[[s*.084,y,z-.004],[.002,y-.012,z+.012],[s*.084,y+.009,z-.004]],.005,0xe0b67a);
        }
        line(skirt,[[-.013,y-.029,z+.015],[.014,y+.031,z+.019]],.013,0xf1c686,.008);
      }
      for(const s of [-1,1]){
        const pocket=(x,y,z)=>skirt(s*x,y,z);
        ribbon(pocket,[[.132,.963,.128,.052,-.031],[.134,.894,.14,.053,-.032],
          [.134,hem+.077,.151,.047,-.03],[.134,hem+.061,.159,.026,-.024]],tone(coat,.84));
        ribbon(pocket,[[.132,.961,.135,.056,-.032],[.132,.913,.148,.053,-.03]],tone(coat,1.22));
      }
    }else if(look===3){
      line(skirt,[[0,1.316,.19],[0,1.251,.204]],.009,0x904052);
      oval(skirt,0,1.25,.206,.015,.022,.007,gold);
      for(const s of [-1,1])line(skirt,[[s*.09,hem+.085,.182],[s*.153,hem+.19,.142]],.012,0xc8afae);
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
        // Wrap the embroidery around the flared hem, including the back.
        const stitch=(a,h)=>{
          const f=(h-.071)/(midY+.02-hem-.071),fall=(1.04-hem-h)/(1.04-hem);
          const fold=6*a+.58*Math.sin(a*3+wind*9)+.3*fall;
          const r=.012*fall*Math.sin(fold)+.007;
          return [Math.sin(a)*(.308-.068*f+r),hem+h+fall*(.012*Math.cos(a)-.006*Math.sin(4*a+.16)+.005*Math.cos(fold)),
            Math.cos(a)*(.191-.021*f+r)+back-(back+.008)*f];
        };
        for(let i=0;i<18;i++){
          const a=i*tau/18;
          line(skirt,[stitch(a-.17,.084),stitch(a,.137),stitch(a+.17,.084)],.005,0xa3caff);
          if(near)line(skirt,[stitch(a,.095),stitch(a,.157)],.005,trim);
        }
      }
    }
  }
  if(look===0){
    // A split cape, raised by the waving arm. Roll the lining under the edge.
    const segments=near?48:mid?24:12;
    let last;
    for(const [h,w,d,color] of [[1.445,.142,.117,coat],[1.396,.255,.173,0xc12b46],
      [1.311,.327,.209,0xc12b46],[1.189,.381,.233,0xc12b46],[1.178,.383,.235,gold],
      [1.162,.391,.241,trim],[1.128,.392,.243,trim],[1.117,.373,.226,trim],[1.136,.341,.205,belt]]){
      const row=[],fall=Math.min(1,(1.445-h)/.315);
      for(let i=0;i<=segments;i++){
        const gap=.55*fall*fall,a=gap+i*(tau-2*gap)/segments,u=Math.sin(a),v=Math.cos(a);
        const raise=Math.max(0,limbs[u<0?0:1].elbow[1]-1.105-lift)*Math.abs(u)**3;
        const r=.015*fall*Math.cos(8*a);
        const y=h+fall*(.074*v+.012*Math.sin(6*a)+raise);
        row.push([chest((w+r)*u,y,(d+r)*v),dir(u,.59,v*1.35)]);
        if(last&&i)for(const e of [last[i-1],last[i],row[i],last[i-1],row[i],row[i-1]])
          g.vertex(e[0],e[1],color,0,0,5);
      }
      if(last)for(const i of [0,segments])g.rod(last[i][0],row[i][0],.013,trim,5,.013,5);
      last=row;
    }
  }
  if(firstPerson)return;
  const wrap=(x,y,z)=>chest(x,y+x*(look%2?.16:-.12)-.032*Math.max(0,z/.2),z);
  shape(wrap,[[1.359,.158,.145,0,.02],[1.396,.225,.185,0,.012],
    [1.428,.225,.186],[1.455,.204,.17],[1.493,.179,.144],[1.501,.085,.094]],scarf);
  shape((x,y,z)=>chest(x,y-x*(look%2?.12:-.15),z),
    [[1.394,.19,.146],[1.429,.217,.189],[1.472,.207,.17],[1.49,.126,.117]],look===0?trim:tone(scarf,1.09));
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
  }else if(mid&&look===3){
    for(const s of [-1,1]){
      const x=s*.077;
      const place=(u,y,z)=>chest(x+u+wind*(1.4-y)*3,y,z+.198-.03*(1.4-y));
      shape(place,[[1.046+s*.067,.053,.011],[1.105+s*.067,.069,.026],
        [1.22,.063,.023],[1.31,.066,.024],[1.418,.06,.031]],tone(scarf,s>0?.86:1));
      for(const y of [1.074,1.101])shape(place,[[y+s*.067,.07,.028],[y+s*.067+.009,.07,.028]],trim,12);
      for(let i=-3;i<=3;i++)line(place,[[i*.016,1.05+s*.067,0],[i*.017,1.006+s*.067,.005]],.006,scarf);
    }
  }else if(mid){
    const tail=[[-.11,1.408,.176,.044,.018],[-.14,1.343,.19,.055,.009],[-.151,1.266,.18,.053,-.012],[-.149+wind*.5,1.205,.174,.055,-.01],
      [-.165+wind*.86,1.142,.17,.057],[-.177+wind,1.077,.166,.057],[-.18+wind,1.055,.168,.057]];
    ribbon(chest,tail,scarf);
    for(const h of [1.09,1.124])ribbon(chest,[[-.177+wind,h+.013,.177,.056],[-.177+wind,h,.177,.056]],coat);
    if(near)for(let i=-3;i<=3;i++){
      const x=-.18+wind+i*.016;
      line(chest,[[x,1.06,.17],[x+wind*.24,1.015,.166]],.006,scarf);
    }
    for(const y of [1.093,1.124])for(const x of [-.215,-.174,-.133])
      line(chest,[[x+wind,y,.185],[x+wind,y+.027,.185]],.004,trim);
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
  // Soft wool hat, turned cuff, gold piping and a pom-pom.
  shape(head,[[1.748,.19,.185],[1.816,.2,.199],[1.905,.16,.161,.018,-.017],
    [1.956,.093,.09,.052,-.041],[1.96,.003,.005,.073,-.051]],coat);
  shape(head,[[1.742,.198,.201],[1.759,.217,.219],[1.81,.215,.218],
    [1.826,.192,.197]],trim);
  oval(head,.071,1.965,-.05,.068,.065,.068,look===3?scarf:trim);
  if(mid){
    shape(head,[[1.83,.201,.2],[1.84,.196,.196]],gold);
    if(look===0||look===2)pin(head,-.143,1.784,.18,.048);
    if(near)for(let i=0;i<32;i++){
      const a=i*tau/32,x=Math.sin(a),z=Math.cos(a);
      line(head,[[x*.216,1.766,z*.218],[x*.215,1.805,z*.218]],.0039,tone(trim,.91));
    }
  }
  paintFrost(g,p,dist,at,lift,walk,{limbs,head,chest,hem,back});
}
