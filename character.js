'use strict';

// Metres in the visitor's local frame. +Z faces forwards. Coat, sleeves, legs
// and head each carry their own snow contact points as the pose changes.
function guestPose(p){
  const seated=Number.isInteger(p.seat),yaw=seated?p.seatYaw:p.yaw;
  const sin=Math.sin(yaw),cos=Math.cos(yaw),t=p.time||0;
  const crouch=Math.max(0,1.62-p.y),jump=Math.max(0,p.y-1.62);
  const sit=seated?Math.min(1,crouch/.29):0;
  const walk=seated?0:p.walk*Math.sin(p.phase);
  const lift=.027*Math.abs(walk)-crouch+jump;
  const breath=.008*Math.sin(t*1.14)*(1-p.walk);
  const wind=Math.sin(t*1.93+p.id)*.013+walk*.022;
  const at=(x,y,z)=>[p.x+x*cos+z*sin,y,p.z+x*sin-z*cos];
  const local=(x,y,z)=>at(x,y+lift,z);
  const dir=(x,y,z)=>[x*cos+z*sin,y,x*sin-z*cos];
  const angle=seated?Math.max(-.94,Math.min(.94,Math.atan2(Math.sin(p.yaw-yaw),Math.cos(p.yaw-yaw)))):0;
  const headYaw=angle+.026*Math.sin(t*.88),hc=Math.cos(headYaw),hs=Math.sin(headYaw);
  const bow=(seated?0:crouch*.61)-Math.min(.32,Math.max(-.32,(p.pitch||0)*.56))+.018*Math.sin(t*1.17);
  const bc=Math.cos(bow),bs=Math.sin(bow);
  function head(x,y,z){
    const height=y-1.58,v=z*bc+height*bs;
    return local(x*hc+v*hs,1.58+height*bc-z*bs+breath,v*hc-x*hs+.035+crouch*(seated?0:.33));
  }
  const limbs=[];
  for(const side of [-1,1]){
    const u=.104*side,s=side*walk;
    const leap=Math.min(1,jump*3),toe=Math.max(0,s)*.118+jump+leap*(side>0?.11:.025);
    const forward=s*.29+sit*.47-.13*leap;
    const hip=[u,.838+lift,0];
    const knee=[u,.49+jump-crouch*.42+sit*.18+leap*.09,.047+s*.15+crouch*.44+sit*.25+leap*.15];
    const ankle=[u,.186+toe,forward];
    const reach=side>0?Math.min(1,(p.throwTime||0)/.32):0;
    const scoop=seated?0:crouch/.54;
    const arm=side*(.215+.019*Math.abs(s));
    const shoulder=[side*.179,1.331+lift+breath,0];
    const elbow=[arm*1.18,1.103+lift+.233*reach+.03*scoop,-s*.14+reach*.147+.21*scoop];
    const hand=[arm*(1.12-.4*sit-.65*scoop),.902+lift+.66*reach+.16*sit-.185*scoop,
      .085-s*.24+.38*reach+.27*sit+.35*scoop];
    limbs.push({side,u,toe,forward,reach,hip,knee,ankle,shoulder,elbow,hand});
  }
  return {t,lift,sit,walk,breath,wind,at,local,dir,head,limbs};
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

function paintGuest(g,p,dist){
  const look=p.look??p.id%4,style=winterStyles[look],haircut=p.hair??look;
  const {coat,trim,scarf,mitt}=style;
  const {hair,shine}=winterStyles[haircut];
  const ink=0x302339,gold=0xf6be60,shoe=0x542f34;
  const near=dist<10,mid=dist<23,n=near?20:mid?12:7;
  const {t,lift,sit,walk,breath,wind,at,local,dir,head,limbs}=guestPose(p);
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
        const vertex=[pt,normal,color,0,0,mode];
        if(mode===6){
          vertex[3]=(haircut+.5+(x+w*u)/.352)/4;
          vertex[4]=((shut?1:0)+Math.max(.011,Math.min(.989,(1.806-y)/.344)))/2;
        }
        row.push(vertex);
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
  const blink=(t+p.id*.53)%4.6;
  const shut=blink>4.45||p.marks?.some(m=>m.age<.3);
  // Oval footprint and articulated boots.
  for(let i=0;i<n;i++){
    const edge=a=>at(.34*Math.cos(a),.009,.23*Math.sin(a));
    g.face(at(0,.009,0),edge(i*tau/n),edge((i+1)*tau/n),null,0x51586a,0,[0,1,0]);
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
      shape(boot,[[.247,.078,.082],[.255,.082,.085],[.302,.081,.086],[.31,.06,.06]],trim,10);
      if(near)for(const y of [.156,.189,.222])line(boot,[[-.042,y,.067],[.042,y-.015,.074]],.006,0xc3936b);
    }
    const left=at(...shoulder),middle=at(...elbow),right=at(...hand);
    g.rod(left,middle,.101,coat,mid?12:6,.084,5);
    g.rod(middle,right,.085,coat,mid?12:6,.079,5);
    if(mid){
      oval(at,...shoulder,.105,.092,.104,coat);
      oval(at,...elbow,.094,.097,.096,coat);
      const wrist=f=>middle.map((a,i)=>a+(right[i]-a)*f);
      g.rod(wrist(.76),wrist(1.025),.091,trim,10,.088,5);
      g.rod(wrist(.70),wrist(.76),.09,gold,10,.09,5);
      g.rod(wrist(1.025),wrist(1.045),.088,trim,10,.001,5);
    }
    const [hx,hy,hz]=hand;
    oval(at,hx,hy-.066+reach*.064,hz+.027+reach*.05,.067,.096,.067,mitt);
    if(near)oval(at,hx-side*.044,hy-.049,hz+.074,.033,.051,.031,mitt,7);
  }
  // Tailored flared coat with a high waist and a lined, snow-white hem.
  const hem=.678+sit*.159,back=-.027-walk*.01;
  const chest=(x,y,z)=>local(x,y+breath*Math.max(0,(y-1)*2.4),z);
  shape(chest,[[hem,.265,.186,0,back],[hem+.073,.257,.185,0,back],[.998,.175,.126],
    [1.076,.169,.126],[1.249,.202,.154,0,.012],[1.34,.214,.143],[1.397,.155,.118],[1.438,.087,.073]],coat);
  shape(chest,[[hem-.011,.015,.012,0,back],[hem-.009,.266,.191,0,back],[hem+.04,.265,.193,0,back]],trim);
  if(mid){
    shape(chest,[[hem+.057,.262,.192,0,back],[hem+.067,.262,.192,0,back]],gold);
    shape(chest,[[1.005,.18,.133],[1.054,.177,.132]],tone(coat,.69));
    for(const side of [-1,1]){
      const u=.068*side;
      for(const [y,z] of [[1.242,.16],[1.146,.139],[1.038,.125],[.939,.14]]){
        oval(chest,u,y,z,.018,.018,.011,gold,7);
      }
      if(near){
        line(chest,[[side*.106,.832,.141],[side*.187,.92,.075]],.016,tone(coat,.72));
        line(chest,[[side*.105,.844,.146],[side*.181,.923,.085]],.007,gold);
      }
    }
    line(chest,[[0,1.36,.153],[0,1.247,.168],[0,1.065,.132],[0,.997,.13],[0,hem+.049,.189+back]],.005,tone(coat,.59));
  }
  // Wrapped scarf, hanging end and knitted stripes.
  shape(chest,[[1.332,.158,.145,0,.02],[1.376,.222,.179,0,.012],
    [1.443,.214,.17],[1.493,.179,.144],[1.501,.085,.094]],scarf);
  if(mid){
    shape(chest,[[1.388,.223,.182,0,.01],[1.405,.223,.183,0,.01]],tone(scarf,.79));
    const tail=[[-.139,1.408,.173,.058],[-.152,1.315,.184,.054],[-.151+wind*.5,1.205,.183,.055],
      [-.177+wind,1.077,.166,.057],[-.18+wind,1.055,.168,.057]];
    ribbon(chest,tail,scarf);
    for(const h of [1.09,1.124])ribbon(chest,[[-.177+wind,h+.013,.177,.056],[-.177+wind,h,.177,.056]],coat);
    if(near)for(let i=-3;i<=3;i++){
      const x=-.18+wind+i*.016;
      line(chest,[[x,1.06,.17],[x+wind*.24,1.015,.166]],.006,scarf);
    }
    pin(chest,.112,1.396,.182,.043);
  }
  // Face and jaw. Only the exposed front is textured, the back is covered
  // by a second, larger shell and overlapping tapered locks.
  shape(head,[[1.465,.014,.03,0,.073],[1.49,.073,.096,0,.034],[1.53,.126,.128,0,.022],
    [1.596,.154,.153,0,.012],[1.656,.161,.153,0,.009],[1.741,.15,.145],
    [1.783,.08,.083]],0xffdfca,near?32:n,6);
  shape(head,[[1.453,.125,.085,0,-.069],[1.501,.175,.126,0,-.067],
    [1.628,.184,.151,0,-.054],[1.73,.182,.183,0,-.015],[1.816,.118,.13]],hair,n,7);
  if(mid){
    const long=haircut===0||haircut===2;
    for(const side of [-1,1]){
      // Tapered locks with volume and unequal lengths around the nape.
      const width=haircut===2?.215:.153;
      for(let i=0;i<3;i++){
        const x=side*(.028+.051*i),root=-.148+.028*i;
        const bottom=long?(haircut===2?1.035+i*.09:1.245-i*.047):1.43+i*.022;
        const tip=long?side*(.034+width*i*.47)+wind*(i+1):x+side*(haircut===3?.09:.004);
        shape(head,[[bottom,.001,.001,tip,-.211],
          [bottom+.068,.044,.039,tip*.74+x*.26,-.205],
          [1.555,.072,.08,x,-.136+.017*i],[1.675,.061,.069,x,root+.036],
          [1.763,.018,.015,x*.67,root+.025]],i===1?tone(hair,.87):hair,near?9:6,7);
      }
      // The side pieces curve out past the cheeks, then taper back in.
      const end=long?1.317:1.467;
      const tip=side*(long?.188:.131)+wind*.65;
      shape(head,[[end,.001,.002,tip,.12],[end+.042,.024,.039,side*.163,.089],
        [1.555,.036,.072,side*.162,.055],[1.675,.041,.082,side*.155,.051],
        [1.776,.033,.061,side*.142,.044]],hair,near?10:6,7);
      ribbon(head,[[side*.15,1.73,.111,.012],[side*.152,1.646,.112,.013],
        [side*.143,1.49,.137,.006],[tip,end,.123,.001]],tone(hair,1.19),7);
      if(near){
        ribbon(head,[[side*.149,1.657,.126,.012],[side*.151,1.639,.127,.009],
          [side*.15,1.602,.13,.001]],shine,7);
        line(head,[[side*.124,1.671,.142],[side*.122,1.556,.144],[tip,end,.13]],.0024,tone(hair,.48),.0004);
      }
    }
    const part=haircut===1?-.036:haircut===3?.028:.004;
    for(let j=-3;j<=3;j++){
      const i=Math.abs(j),sign=Math.sign(j),x=.047*j;
      const y=[1.65,1.69,1.676,1.607][i]+.008*Math.sin(j*12.3+haircut);
      const offset=x*.85+part*.4,front=.187-.007*i*i;
      const tip=x+sign*.007+part*.45;
      const rows=[[part+x*.68,1.802,front-.038,.047,-j*.007],
        [offset,1.744,front,.041,-j*.008],[x+part*.32,y+.027,front+.004,.023,-j*.006],
        [tip,y,front-.005,.001]];
      ribbon(head,rows,j%2?hair:tone(hair,1.09),7);
      if(near){
        ribbon(head,[[offset-.008,1.73,front+.009,.009],[offset-.011,1.72,front+.014,.011],
          [offset-.018,1.714,front+.012,.001]],tone(shine,.79),7);
        line(head,[[x+part*.32-.022,y+.027,front+.008+j*.006],[tip,y,front-.003]],
          .0017,tone(hair,.56),.0004);
      }
    }
  }
  // Soft wool hat, turned cuff, gold piping and a pom-pom.
  shape(head,[[1.748,.19,.185],[1.816,.2,.199],[1.905,.16,.161,.018,-.017],
    [1.956,.093,.09,.052,-.041],[1.96,.003,.005,.073,-.051]],coat);
  shape(head,[[1.742,.198,.201],[1.759,.217,.219],[1.81,.215,.218],
    [1.826,.192,.197]],trim);
  oval(head,.071,1.965,-.05,.068,.065,.068,trim);
  if(mid){
    shape(head,[[1.83,.201,.2],[1.84,.196,.196]],gold);
    pin(head,-.143,1.784,.18,.048);
    if(near)for(let i=0;i<32;i++){
      const a=i*tau/32,x=Math.sin(a),z=Math.cos(a);
      line(head,[[x*.216,1.766,z*.218],[x*.215,1.805,z*.218]],.0039,tone(trim,.91));
    }
  }
  paintFrost(g,p,dist,at,lift,walk,{limbs,head,chest,hem,back});
}
