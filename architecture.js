'use strict';
// Street façades use a local horizontal axis and outward depth. The same
// treatment wraps around the intersection instead of leaving blank side walls.
function facade(g,x,z,side,width,floors,type,sign,shop,venue) {
  const block=(u,out,w,d,h)=>g.block(x+(side?out*side:u),z+(side?-side*u:out),side?d:w,side?w:d,h);
  const box=(u,y,out,w,h,d,c,m=0)=>g.box(x+(side?out*side:u),y,z+(side?-side*u:out),side?d:w,h,side?w:d,c,m);
  const pane=(u,y,out,w,h,t,b)=>g.panel(x+(side?out*side:u),y,z+(side?-side*u:out),w,h,t,side,b);
  const cols=Math.round(width/(type===1?2.72:3.23)), bay=width/cols;
  const wall=type===1?0x61778a:0x8995a2;
  const tower=type===1 && floors>=9 && g.s.id===1;
  const height=4.05+floors*3.12;
  let entrance;
  block(0,.06,width,.12,3.3);
  for(let i=0;i<cols;i++){
    const u=(i+.5)*bay-width/2;
    const kind=tower?(i%4===2?14:i%3===0?3:1):shop?(sign===6?14:sign===5?2:i%3===2?1:3):g.r()>.53?2:0;
    const entry=i===Math.trunc(cols/2);
    box(u,1.7,.035,bay-.12,3.27,.12,iron);
    pane(u,1.65,.108,bay-.24,2.82,kind,tower?1.17:kind?.87:.72);
    if(entry){
      const door=bay*.69;
      const dx=x+(side?side*.66:u),dz=z+(side?-side*u:.66);
      const entryDoor=venue&&threshold(venue,dx,dz,side,side?0:1,door);
      if(entryDoor)Object.assign(entryDoor,{glass:true,recess:.449,top:2.61});
      function drawEntry(active){
        if(!active){
          box(u,.23,.26,bay,.23,.39,slate);
          box(u,.37,.26,bay,.10,.42,ice);
          return;
        }
        block(u,.106,door,.212,2.6);
        block(u,.265,.26,.13,1.4);
        for(const dir of [-1,1]){
          const start=g.data.n;
          // A single two-sided pane and its metal rails, with no opaque core.
          for(const y of [.075,2.56])box(u+dir*door/4,y,.148,door/2,.116,.11,iron);
          box(u+dir*(door*.5-.029),1.32,.148,.058,2.58,.11,iron);
          g.panel(x+(side?side*.211:u),1.32,z+(side?-side*u:.211),door-.12,2.38,kind===3?14:2,side,.92,dir);
          box(u+dir*.018,1.32,.24,.036,2.48,.091,iron);
          box(u+dir*.11,1.14,.306,.037,.52,.048,0x9f8865);
          entryDoor?.leaves.push({start,end:g.data.n,dir});
        }
        box(u,.049,.33,door+.18,.1,.63,slate);
        if(tower&&side!==-1){
          box(u,3.26,1.63,3*bay,.22,3.29,iron);
          box(u,3.41,1.67,3*bay+.08,.13,3.34,ice);
          box(u,3.21,3.292,3*bay,.084,.025,0xffdaa4,1);
          for(const dir of [-1,1]){
            const p=u+dir*bay*1.42;
            const anchor=(y,v)=>[x+(side?side*v:p),y,z+(side?-side*p:v)];
            g.rod(anchor(5.36,.21),anchor(3.39,3.01),.045,slate,6);
            g.point(...anchor(3.12,3.18),white,.19,.86);
          }
        }
      }
      if(entryDoor){entrance=entryDoor;entryDoor.draw=drawEntry}
      else drawEntry(true);
    }
    if(tower||kind===3||kind===2) {
      g.pool(x+(side?side*1.2:u),z+(side?-side*u:1.25),side?4.5:2.9,side?2.9:4.5,shop?'#ffb969':'#ffffdf',.50);
    }
    box(u,1.65,.122,.058,2.91,.06,iron);
    box(u,2.57,.125,bay,.074,.07,iron);
    box(u-bay*.5,1.72,.16,.15,3.33,.38,wall);
    if(tower)block(u-bay*.5,.315,.32,.63,4);
    else block(u-bay*.5,.175,.15,.35,3.38);
    if(!entry){
      box(u,.23,.26,bay,.23,.39,slate);
      box(u,.37,.26,bay,.10,.42,ice);
    }
    if(tower){
      // Recessed curtain wall between projecting fins and a lit cornice.
      const axis=u-.5*bay;
      box(axis,height*.5+2,.41,.22,height-3.85,.54,0xb6b9b5);
      box(axis+.026,height*.5+2,.689,.054,height-3.85,.023,0xe8e6d8);
      box(axis,2,.29,.32,4,.68,0xc5bba5);
      box(u,3.02,.86,bay-.07,.069,.155,0xffd595,1);
      box(u,height-.27,.46,bay,.135,.108,0xffedcd,1);
      for(const y of [3.97,height-.29])g.point(x+(side?side*.69:axis),y,z+(side?-side*axis:.69),white,.147,.57);
    }
    for(let f=0;f<floors;f++){
      const y=5.51+f*3.12;
      const w=type===1?bay-.09:type===0?bay*.71:bay*.59;
      const h=type===1?2.75:type===0?1.94:1.66;
      const random=g.r();
      const tile=tower?(random<.28?1:random>.68?2:random<.35?14:0):
        random<(type===1?.48:.31)?(g.r()>.40?1:14):random>.87?2:0;
      box(u,y,.04,w+.15,h+.19,.15,iron);
      pane(u,y,.13,w,h,tile,.61+g.r()*.48);
      box(u+w*.13,y,.154,.062,h,.058,iron);
      if(type===1||f%2===0)box(u,y+h*.24,.154,w,.06,.054,iron);
      box(u,y-h*.5-.07,.19,w+.18,.13,.42,slate);
      box(u,y-h*.5+.012,.22,w+.18,.06,.41,ice);
      if(type===0) {
        box(u,y-1.26,.52,bay,.2,1.06,slate);
        box(u,y-.91,.985,bay,.58,.089,0x56677a);
        box(u,y-.39,.985,bay,.055,.06,iron);
        box(u,y-.34,.985,bay,.065,.088,ice);
        for(let j=0;j<6;j++)box(u-bay/2+j*bay/6,y-.75,.985,.029,.52,.028,iron);
        if(i%3===0)box(u-bay/2,y,.48,.10,2.97,.96,wall);
      }
    }
  }
  box(0,3.61,.19,width,.89,.39,iron);
  if(shop){
    const signboard=()=>{
      pane(0,3.62,.398,4.53,.81,sign,1);
      if(side&&!(tower&&side<0)){
        box(width*.37,3.16,1.17,.13,2.1,.84,iron);
        g.panel(x+side*1.17,3.16,z-side*width*.37+.075,.81,2.05,15);
      }
      for(let j=0;j<width*3;j++){
        const u=j/3-width/2;
        g.point(x+(side?.85*side:u),3.01+.07*Math.cos(u*3),z+(side?-side*u:.85),white,.028,.77);
      }
    };
    if(entrance)entrance.signboard=signboard;
    else signboard();
  }
  box(0,3.16,.51,width+.22,.16,1.05,slate);
  box(0,3.28,.79,width+.27,.13,.54,ice);
  for(let f=1;f<floors;f++){
    box(0,3.92+f*3.12,.03,width,.14,.28,slate);
  }
  box(0,height,.17,width+.34,.32,.44,iron);
  box(0,height+.24,.18,width+.36,.21,.50,ice);
  for(let u of [-1,1])box((width/2-.12)*u,height/2,.18,.14,height,.2,wall);
}

function building(g,sign,x,z,w,d,floors,type,front,shop) {
  if(type===4){
    residentialRow(g,x,z,w,d);
    return;
  }
  let venue;
  if(g.s.id===1){
    const home=x<0&&Math.abs(z+35.5)<.01,cafe=x<0&&Math.abs(z+61.9)<.01;
    if(cafe)sign=4;
    const kind=home?'home':cafe?'cafe':shop?shopTypes[sign-4]:['gifts','tea','toys','inn'][g.buildings.length%4];
    venue=address(g,x,z,kind,w,d);
    if(home){shop=false;venue.levels=[0,...Array.from({length:floors},(_,i)=>4.05+i*3.12)]}
  }
  const h=4.05+floors*3.12;
  const color=[0x56687e,0x34475a,0x635b5d,0x83909b,0,0x4a3338][type];
  g.box(x,h*.5,z,w,h,d,color);
  g.box(x,h+.19,z,w+.38,.42,d+.38,ice);
  g.box(x+w*.13,h+.88,z,w*.28,1.45,d*.38,slate);
  g.box(x+w*.13,h+1.67,z,w*.28+.14,.15,d*.38+.15,ice);
  if(floors>=3){
    g.rod([x,h,z],[x,h+4,z],.038,iron);
    for(let j=0;j<4;j++)g.box(x,h+3+j*.25,z,1.34-j*.18,.035,.04,iron);
  }
  facade(g,x-Math.sign(x)*w/2,z,-Math.sign(x),d,floors,type,sign,shop,venue);
  if(front)facade(g,x,z+d*.5,0,w,floors,type,sign,shop,venue);
  else {
    for(let j=0;j<3;j++)for(let k=0;k<floors+1;k++){
      g.panel(x+(j-1)*w*.27,1.9+3.12*k,z+d/2+.02,w*.13,1.95,g.r()>.8?1:0,0,.74);
    }
  }
  if(type===5) {
    const sx=x-Math.sign(x)*w/2;
    const inner=Math.sign(x);
    for(let i=0;i<4;i++){
      const p=z+((i+.5)/4-.5)*d;
      g.box(sx-inner*1.32,1.72,p,.11,3.42,.13,0x72393e);
      g.block(sx-inner*1.32,p,.11,.13,3.43);
      g.box(sx-inner*.7,3.54,p,1.44,.24,d/4,0x9b3943);
      g.box(sx-inner*.70,3.72,p,1.47,.13,d/4+.08,ice);
      g.box(sx-inner*1.41,3.40,p,.08,.16,d/4,0xffb56b,1);
      g.panel(sx-inner*.23,5.67,p,1.06,2.18,15,-inner);
    }
  }
  if(z>0){
    const far=z-d/2;
    if(venue){
      timberDoor(g,venue,x,far-.66,0,-1,.42,1.38,1.86,2.76);
    }
    for(let j=-1;j<=1;j++){
      const sx=x+j*w*.31;
      g.box(sx,1.59,far-.051,w*.29,2.82,.14,iron);
      g.block(sx,far-.065,w*.29,.13,3);
      g.panel(sx,1.6,far-.13,w*.29-.22,2.55,shop?3:j===0?2:0,0,.83);
      g.box(sx,1.6,far-.18,.095,2.68,.11,iron);
      for(let k=0;k<floors;k++){
        g.panel(sx,5.46+3.12*k,far-.03,w*.16,1.75,(k+j)%3===0?1:0,0,.8);
        g.box(sx,4.59+3.12*k,far-.17,w*.18,.16,.38,ice);
      }
    }
    g.box(x,3.61,far-.27,w,1,.62,slate);
    g.box(x,4.13,far-.47,w+.14,.14,.64,ice);
    g.box(x,3.1,far-.56,w,.11,.09,0xffdda8,1);
  }
  g.block(x,z,w,d,h);
}

// A house row has a separate exterior shell and individual thresholds.
function residentialRow(g,x,z,w,d){
  const side=Math.sign(x),front=x-side*w/2;
  const homes=Math.max(2,Math.floor(d/6.2));
  for(let i=0;i<homes;i++){
    const span=d/homes;
    const zz=z-d/2+(i+.5)*span;
    const width=8.9+g.r()*3.8, depth=span-.7;
    const h=5.2+g.r()*1.3;
    const color=[0x777162,0x5a6873,0x797d7e,0x615856][i%4];
    const cx=front+side*(width*.5+.52+g.r()*1.3);
    const facadeX=cx-side*width*.5;
    g.box(cx,h*.5,zz,width,h,depth,color);
    const a=cx-width*.5-.35,b=cx+width*.5+.35,t=zz-depth*.5-.4,f=zz+depth*.5+.4;
    const spine=h+2.06;
    g.face([a,h,t],[b,h,t],[b,spine,zz],[a,spine,zz],ice,0,[0,.88,-.47]);
    g.face([a,spine,zz],[b,spine,zz],[b,h,f],[a,h,f],ice,0,[0,.88,.47]);
    for(const xx of [cx-width*.5,cx+width*.5]){
      g.face([xx,h,t],[xx,h,f],[xx,spine,zz],null,color);
    }
    g.box(cx,h-.12,t,width+.73,.19,.15,iron);
    g.box(cx,h-.12,f,width+.73,.19,.15,iron);
    for(const dir of [-1,1]){
      const end=zz+dir*(depth*.5+.036);
      for(let j=-1;j<=1;j++){
        const windowX=cx+j*width*.27;
        g.box(windowX,4.13,end,1.08,1.35,.11,iron);
        g.panel(windowX,4.13,end+dir*.08,.91,1.17,(i+j+4)%3===0?1:0,0,.74);
        g.box(windowX,3.515,end+dir*.08,1.17,.095,.24,ice);
      }
      g.box(cx,2.8,end,width+.04,.10,.14,slate);
      g.panel(cx+width*.22,1.52,end+dir*.032,1.47,1.65,14,0,.72);
    }
    const door=zz-depth*.23,lower=zz+depth*.16;
    g.panel(facadeX-side*.024,1.18,door,1.04,2.3,11,-side,.79);
    g.panel(facadeX-side*.041,1.76,lower,1.73,1.62,i%3===0?2:14,-side,.79);
    g.panel(facadeX-side*.041,4.26,zz,1.64,1.32,i%3===2?0:1,-side,.75);
    for(const y of [2.97,5.24]){
      g.box(facadeX-side*.057,y,zz,.19,.14,depth,slate);
      g.box(facadeX-side*.074,y+.11,zz,.205,.09,depth,ice);
    }
    g.box(facadeX-side*.49,.125,door,1.07,.25,1.54,slate);
    g.box(facadeX-side*.52,.255,door,1.12,.07,1.58,ice);
    g.box(facadeX-side*.46,2.79,door,1.14,.16,1.69,iron);
    g.box(facadeX-side*.49,2.93,door,1.18,.16,1.73,ice);
    g.point(facadeX-side*.9,2.48,door-.62,0xffbc8a,.15,1);
    g.pool(facadeX-side*1.3,lower,3.13,2.3,'#ffc689',.48);
    g.block(cx,zz,width+.088,depth+.13,h+1.2);
    g.shadow(facadeX,zz,2.8,depth*.62);
  }
}

function street(g){
  const s=g.s;
  for(let side of [-1,1]){
    let end=-s.setback;
    const plan=side===-1?s.left:s.right;
    for(const [i,[type,floors,len,offset,at]] of plan.entries()){
      if(at!==undefined)end=-at;
      const w=s.widths[type===1?1:0];
      const cx=side*(s.edge+s.sidewalk+w/2+offset),cz=end-len*.5;
      building(g,(i+(side<0?0:2)+s.id)%4+4,cx,cz,w,len,floors,type,true,i===0||type===2||type===5);
      end-=len+2.4;
    }
    for(const dir of [-1,1]){
      for(let j=0;j<(s.id===1?3:4);j++){
        const type=s.id===0?(dir>0?4:0):s.id===1?(j%2?0:1):5;
        const floor=s.id===1?4+j%3:2+j%2;
        const w=j===0?18:20, d=25;
        const gap=dir<0&&s.id===1?6.8:0;
        const xx=side*(s.edge+s.sidewalk+w*.5+j*21.8+dir*.32+gap);
        const zz=dir*(s.setback+d*.5+1.8+(j===2?3.1:0));
        if(dir>0||j>0)building(g,4+j,xx,zz,w,d,floor,type,dir<0,s.id===2||j<2);
      }
      if(dir>0)for(let j=0;j<2;j++){
        const type=s.id===0?4:s.id===1?1:2;
        building(g,5,side*(s.edge+s.sidewalk+10),61+j*18,20,16,s.id===1?6-j:2,type,true,s.id!==0);
      }
    }
    // The glass district connects to actual side streets behind the shops.
    if(s.id===1)continue;
    // Rooftops and warm apartment lights beyond the playable blocks.
    for(let j=0;j<28;j++){
      const x=side*(s.edge+s.sidewalk+19+g.r()*58),z=j<9?-104-g.r()*51:58+g.r()*24;
      const h=g.r()*17+(s.id===1?19:9);
      g.box(x,h/2,z,10,h,8,slate);
      for(let k=0;k<24;k++){
        const y=2+Math.floor(g.r()*(h-3)/2.9)*2.9;
        g.box(x+Math.floor(g.r()*5)*1.8-3.8,y,z+(j<9?4.07:-4.07),1.28,.98,.09,0xd7b698,1);
      }
    }
  }
}

// A fluted copper cupola above a lantern with a window on each facet.
function cupola(g,x,y,z,r){
  const ring=(height,radius,i)=>{
    const a=tau*(i+.5)/16;
    return [x+Math.sin(a)*r*radius,y+r*height,z+Math.cos(a)*r*radius];
  };
  const profile=[
    [0,1.12,ice],[.17,.92,0xe3e9ee],[.42,.76,0xa2b5c2],[1.56,.76,0xb5bcc4],
    [1.7,.98,ice],[1.84,.91,0x375461],[2.12,1,0x325463],[2.52,.91,0x2b4455],
    [2.9,.53,0x456572],[3.24,.15,0x344d58],[3.47,.07,0xb49868]
  ];
  for(let i=0;i<16;i++){
    for(let j=1;j<profile.length;j++){
      const [h1,r1]=profile[j-1],[h2,r2,color]=profile[j];
      const a=ring(h1,r1,i),b=ring(h2,r2,i);
      g.face(a,ring(h1,r1,i+1),ring(h2,r2,i+1),b,color);
      if(j>5&&i%2===0)g.rod(a,b,.035,0x95a5ad,4);
    }
    if(i%2) {
      const window=(t,s)=>ring(t,.765,i+s);
      g.face(window(.6,.12),window(.6,.88),window(1.4,.88),window(1.4,.12),0xffe7b9,1);
      g.rod(ring(.4,.77,i),ring(1.57,.77,i),.09,ice,6);
    }
  }
  g.box(x,y+r*3.79,z,.081,r*1.04,.081,white,1);
  g.box(x,y+r*3.91,z,r*.57,.071,.077,white,1);
}

function church(g,x,z,h,chapels=false){
  const stone=chapels?0xd5e0ea:0x7c8590,trim=chapels?0xf3f6ff:0xbac2c9;
  const box=(u,y,o,w,t,d,c,m)=>g.box(x+u,y,z+o,w,t,d,c,m);
  const rod=(a,b,r,c)=>g.rod([x+a[0],a[1],z+a[2]],[x+b[0],b[1],z+b[2]],r,c);
  const light=(u,y,o,c,size,p)=>g.point(x+u,y,z+o,c,size,p);
  const pane=(u,y,o,w,t,id)=>g.panel(x+u,y,z+o,w,t,id);
  const venue=g.s.id===1&&address(g,x,z,chapels?'church':'clock',chapels?20:14.6,chapels?34:18);
  const nave=chapels?10:7.3,depth=chapels?31.5:15.4;
  box(0,4.33,-depth/2,nave*2,8.66,depth,stone);
  g.block(x,z-depth/2,nave*2,depth,8.66);
  g.block(x,z-.64,5.10,5.47,h*.684);
  g.shadow(x,z,12,5);
  for(const side of [-1,1]){
    const a=side*nave;
    if(chapels){
      const u=side*10.58;
      box(u,4.85,-3.11,3.92,9.7,6.32,stone);
      g.block(x+u,z-3.1,4.24,6.81,9.7);
      cupola(g,x+u,9.77,z-2.01,1.96);
      for(const y of [.6,2.44,7.77,9.49]){
        box(u,y,-3.1,4.12,.32,6.76,slate);
        box(u,y+.21,-3.1,4.24,.14,6.81,ice);
      }
      pane(u,5,.08,1.73,4.19,9);
      for(const dir of [-1,1])box(u+dir*1.1,4.49,.19,.28,3.63,.37,trim);
      for(let i=0;i<14;i++){
        const arc=t=>[u+1.1*Math.cos(t),6.3+1.1*Math.sin(t),.19];
        rod(arc(i*tau/28),arc((i+1)*tau/28),.156,trim);
      }
      g.pool(x+u,z+.78,4.18,5.1,'#ffda96',.72);
      g.drift(x+u,-.03,z+.27,2.53,.68,1.27);
    }
    // Sloped snow-covered roof, buttresses and stained-glass side aisles.
    g.face([x+a,8.6,z],[x,13.5,z],[x,8.6,z],null,stone);
    g.face([x+a*1.05,8.78,z+.48],[x,13.92,z+.48],[x,13.92,z-depth-.4],[x+a*1.05,8.78,z-depth-.4],ice,0,[side*.62,.81,0]);
    rod([a*1.05,8.64,.48],[0,13.78,.48],.21,trim);
    g.face([x+a,8.6,z-depth],[x,13.5,z-depth],[x,8.6,z-depth],null,stone);
    if(chapels){
      for(let j=0;j<3;j++)g.panel(x+side*(1.8+2.8*j),4.58,z-depth-.04,1.94,5.62,9);
      box(side*7.94,4.12,.04,1.8,8.24,.24,slate);
    }
    for(let j=0;j<(chapels?8:4);j++){
      const o=-1.7-3.9*j;
      g.panel(x+a+side*.04,5,z+o,1.72,4.77,9,side);
      box(a,3.65,o-1.66,.75,7.3,.71,slate);
      g.block(x+a,z+o-1.66,.75,.71,7.3);
    }
    for(let u of [3.55,4.95,6.35]){
      box(u*side,2.79,.09,1.23,.24,.3,trim);
      pane(u*side,5.18,.04,1.14,4.65,9);
      light(u*side,5,.12,0xffb469,.41,.37);
      g.pool(x+u*side,z+.48,2.24,4.28,'#ffbb6b',.43);
    }
    for(let i=0;i<2;i++)box(side*(4.25+i*1.4),5,.061,.114,5.18,.14,trim);
    box(side*5.14,2.38,.048,4.59,.15,.20,trim);
    box(side*5.14,.48,.17,4.59,.96,.36,slate);
    box(side*5.14,1.02,.18,4.67,.13,.40,ice);
    g.drift(x+side*5.14,-.02,z+.49,2.78,.42,.79);
    box(a,4.33,.14,.63,8.66,.93,slate);box(a,8.76,.14,.78,.24,1.04,ice);
    box(a,3.3,.69,.46,6.6,.48,stone);
    g.block(x+side*5.14,z+.19,4.67,.38,1.09);
    g.block(x+a,z+.30,.63,1.26,8.66);
  }
  if(chapels){
    const trees=Object.assign(Object.create(g),{r:randomSource(269)});
    cupola(g,x,13.74,z-19,3.78);
    for(const side of [-1,1]){
      // Snow over the arched stone surrounds, above a fan of lit tracery.
      for(const u of [3.55,4.95,6.35]){
        const arc=t=>[side*u+.61*Math.cos(t),7.18+.61*Math.sin(t),.17];
        for(let j=0;j<10;j++){
          rod(arc(j*Math.PI/10),arc((j+1)*Math.PI/10),.082,j>1&&j<8?ice:slate);
          if(j%2)rod([side*u,7.18,.17],arc(j*Math.PI/10),.025,iron);
        }
        box(side*u,5.04,.16,.052,4.3,.075,slate);
        box(side*u,6.39,.16,1.12,.058,.08,slate);
      }
      winterTree(trees,x+side*10.6,z+12,12.7,false);
      for(let j=0;j<5;j++){
        const px=x+side*(3.65+j*.19),pz=z+5+j*3.2;
        g.drift(px,-.08,pz,.7,.51,.65);
        g.point(px,.42,pz,0xffb351,.16,.92);
        g.pool(px,pz,1.78,1.9,'#ffd180',.68);
      }
    }
  }
  const b=h*.684;
  box(0,b*.50,-.68,5.10,b,5.45,chapels?0xafbccb:0x576277);
  for(let v of [4.84,9.25,b-3.85,b-.62,b]){
    box(0,v,-.68,5.56,.32,5.85,slate);
    box(0,v+.22,-.68,5.76,.16,5.94,ice);
  }
  for(const side of [-1,1]){
    const u=2.38*side;
    g.block(x+u,z+2.26,.65,1.06,6.5);
    g.block(x+side*1.67,z+2.23,.2,.34,3.54);
    box(u,b*.5,2.08,.53,b,.69,trim);
    box(u,3.25,2.46,.62,6.5,.46,slate);
    box(u,6.58,2.46,.72,.22,.56,ice);
    box(u,b+.55,2.08,.53,1.11,.58,trim);
    g.rod([x+u,b+1,z+2.08],[x+u,b+2.48,z+2.08],.45,iron,8,.015);
    if(side===1)for(let j=0;j<3;j++)pane((j-1)*1.13,(9.58+b-4.02)*.5,2.072,.92,b-13.6,9);
    for(let v=0;v<9;v++)box(u,.6+v*.65,2.723,.65,.15,.13,trim);
    for(let i=0;i<36;i++){
      const xx=side*i*.207;
      light(xx,13.58-i*.137,.67,colors[i%7],.068,1.12);
    }
    rod([0,4.46,2.98],[side*2.23,3.46,2.98],.15,ice);
    g.face([x,4.46,z+2.98],[x+side*2.23,3.46,z+2.98],[x+side*2.23,3.46,z+2.04],[x,4.46,z+2.04],ice,0,[side*.45,.89,0]);
    box(side*1.67,1.69,2.23,.2,3.38,.34,iron);
    box(side*1.73,1.63,2.49,.27,3.26,.24,slate);
    for(const y of [.15,3.16])box(side*1.73,y,2.49,.38,.22,.35,trim);
    box(side*1.95,2.43,2.89,.255,.53,.22,white,1);
    box(side*1.95,2.76,2.89,.34,.14,.36,iron);
    box(side*1.95,2.12,2.89,.30,.10,.32,iron);
    light(side*1.95,2.46,3.07,0xffb453,.23,1.22);
    for(let j=0;j<5;j++){
      box(side*(2.36+.03*j),3.66+j*.42,2.53,.84,.059,.34,trim);
    }
  }
  if(venue)hallDoor(g,venue,x,z+2.49);
  else pane(0,1.98,2.094,3.15,3.35,11);
  pane(0,7.08,2.09,3.45,3.45,10);
  light(0,7.08,2.19,white,.6,.40);
  for(let j=0;j<32;j++){
    const t=tau*j/32;
    light(Math.sin(t)*1.74,7.08+1.74*Math.cos(t),2.12,white,.05,.84);
  }
  for(let j=0;j<3;j++)box(0,.011+j*.022,2.94-j*.26,4.66-j*.22,.022,1.1,ice);
  for(let j=0;j<=26;j++){
    const f=j/26;
    light(-2.17+f*4.34,4.28-Math.abs(f-.5)*2,3.02,colors[j%7],.078,1.18);
  }
  g.pool(x,z+3.5,5.2,5.75,'#ffb56a',.82);
  // Clock and eight-sided spire with raised metal ribs.
  pane(0,b-2.1,2.08,3.17,3.17,8);
  light(0,b-2.1,2.19,white,.35,.35);
  for(let i=0;i<8;i++){
    const at=t=>[Math.cos(t)*3.05,b+.15,-.68+Math.sin(t)*3.05];
    const p=at(i*tau/8),q=at((i+1)*tau/8);
    const apex=[x,h,z-.68];
    g.face([x+p[0],p[1],z+p[2]],[x+q[0],q[1],z+q[2]],apex,null,i%2?0x243547:0x354758);
    rod(p,[0,h,-.68],.085,i%2?slate:ice);
  }
  box(0,h+.75,-.68,.15,2.13,.14,white,1);
  box(0,h+1.12,-.68,1.25,.13,.14,white,1);
  light(0,h+1.12,-.49,white,.31,1);
}

// One fixed street entrance per building keeps the same furniture layout for all visitors.
const shopTypes=['cafe','books','flowers','bakery'];
const venueNames={home:'高层公寓',cafe:'街角咖啡馆',books:'北星书店',flowers:'冬青花店',bakery:'冬日面包房',
  gifts:'圣诞礼品店',tea:'雪夜茶室',inn:'雪松旅馆',church:'教堂',clock:'钟塔礼堂',toys:'玩具铺'};
function address(g,x,z,kind,w=14.6,depth=18){
  const id=kind==='home'?3:kind==='church'?5:x<0&&Math.abs(z+61.9)<.01&&kind==='cafe'?4:6+g.buildings.length;
  const building={id,x,z,w,depth,kind,name:venueNames[kind],doors:[]};
  g.buildings.push(building);
  return building;
}
function threshold(building,x,z,nx,nz,span){
  const d={x,z,nx,nz,span,leaves:[],angle:Math.atan2(nx,nz),id:building.id,kind:building.kind,name:building.name};
  building.doors.push(d);
  return d;
}
function timberDoor(g,venue,x,z,nx,nz,recess,y,w,h,brightness=.91){
  const door=threshold(venue,x,z,nx,nz,w);
  Object.assign(door,{recess,top:y+h/2,height:h});
  door.draw=active=>{
    if(!active)return;
    for(const dir of [-1,1]){
      const start=g.data.n;
      g.panel(x-nx*recess,y,z-nz*recess,nz<0?-w:w,h,11,nx,brightness,dir);
      door.leaves.push({start,end:g.data.n,dir});
    }
  };
  return door;
}
function hallDoor(g,venue,x,z){
  const d=threshold(venue,x,z,0,1,3.15);
  Object.assign(d,{recess:.25,top:3.18,height:3.12});
  const walnut=0x733f32,oak=0x9c5e40,bronze=0xe1aa5c;
  const box=(u,y,v,w,h,t,color,mode)=>g.box(x+u,y,z+v,w,h,t,color,mode);
  // The fanlight and stone reveal stay above the swept volume of both leaves.
  box(0,3.25,-.025,3.64,.14,.56,slate);
  box(0,3.32,.24,3.62,.035,.052,bronze);
  const arc=(i,r,v)=>[x+1.56*r*Math.cos(i*Math.PI/16),3.345+.64*r*Math.sin(i*Math.PI/16),z+v];
  for(let i=0;i<16;i++){
    g.face(arc(0,0,.02),arc(i,1,.02),arc(i+1,1,.02),null,
      [0xe08450,0xffdb86,0x79a6bb,0xffedbf][i%4],1);
    g.rod(arc(i,1,.045),arc(i+1,1,.045),.054,bronze);
    g.rod(arc(0,0,.04),arc(i,1,.04),.022,iron);
  }
  d.draw=active=>{
    if(!active)return;
    for(const dir of [-1,1]){
      const start=g.data.n;
      box(dir*.786,1.626,-.25,1.567,3.10,.112,walnut);
      for(const face of [-1,1]){
        const v=t=>-.25+face*t;
        for(const u of [.09,.786,1.48])box(dir*u,1.626,v(.069),.125,3.10,.045,oak);
        for(const y of [.2,1.19,3.055])box(dir*.786,y,v(.069),1.55,.16,.052,oak);
        for(const u of [.44,1.132]){
          for(const [y,h] of [[.695,.69],[2.12,1.55]]){
            box(dir*u,y,v(.059),.51,h,.012,0x8b4934);
            for(const s of [-1,1]){
              box(dir*u+s*.26,y,v(.072),.024,h,.028,bronze);
              box(dir*u,y+s*h*.5,v(.072),.54,.024,.028,bronze);
            }
          }
          const diamond=(a,b)=>[x+dir*u+a,2.12+b,z+v(.081)];
          g.face(diamond(-.175,0),diamond(0,.46),diamond(.175,0),diamond(0,-.46),bronze);
          g.face(diamond(-.127,.0),diamond(0,.35),diamond(.127,0),diamond(0,-.35),0x3d5366);
        }
        for(const y of [.39,1.36,2.85]){
          box(dir*1.31,y,v(.098),.498,.078,.027,iron);
          for(const u of [1.12,1.31,1.5])box(dir*u,y,v(.117),.039,.039,.02,bronze);
        }
        box(dir*.177,1.37,v(.143),.046,.52,.045,bronze);
        for(const y of [1.12,1.62])box(dir*.177,y,v(.1),.082,.076,.12,bronze);
      }
      d.leaves.push({start,end:g.data.n,dir});
    }
  };
}
function streetDoors(g){
  const clear=(x,z)=>Math.abs(x)<g.s.maxX&&z>g.s.far&&z<g.s.front&&
    !g.obstacles.some(([l,k,r,f])=>x>l&&x<r&&z>k&&z<f);
  for(const building of g.buildings){
    const prefer=d=>d.nx===-Math.sign(building.x)&&building.w>=11?2:d.nz?1:0;
    building.doors.sort((a,b)=>prefer(b)-prefer(a));
    for(const d of building.doors){
      const {x,z,nx,nz}=d;
      if(![.02,.35,.7,1,1.35].every(v=>clear(x+nx*v,z+nz*v)))continue;
      const span=nx?building.depth:building.w;
      // Local zero is the door centre, which can be a half bay off centre.
      const offset=(building.x-x)*nz-(building.z-z)*nx;
      d.left=offset-span/2+.32;
      d.right=offset+span/2-.32;
      d.width=Math.min(1,-d.left/5,d.right/5);
      d.depth=nx?building.w:building.depth;
      // The threshold is on the pavement, in front of the building footprint.
      d.back=d.depth+Math.abs((x-building.x)*nx+(z-building.z)*nz)-d.depth*.5;
      d.hall=building.kind==='church'||building.kind==='clock';
      d.length=d.hall?1:Math.min(1,d.back/12);
      if(building.levels)d.levels=building.levels;
      // Generate door hardware only after the accessible face is known.
      for(const face of building.doors){
        face.draw(face===d,face.nx===-nx&&face.nz===-nz);
        if(face===d)face.signboard?.();
        delete face.draw;
        delete face.signboard;
      }
      // Mark the two original facade leaves in the unused range of the UV
      // channel. Non-entrance panels remain part of the fixed facade.
      for(const {start,end,dir} of d.leaves){
        for(let j=start+9;j<end;j+=12)g.data.data[j]+=dir*2;
      }
      // Match the original ground-floor panes on this face, in door coordinates.
      // Only the part backed by the furnished room can transmit light.
      d.windows=[];
      for(const pane of g.windows){
        if(pane.leaf||pane.y>2.1||pane.alongX!==!!nx)continue;
        const dx=pane.x-x,dz=pane.z-z,v=dx*nx+dz*nz,u=dx*nz-dz*nx;
        if(v<-.69||v>-.29||Math.abs(u)<.2)continue;
        const l=Math.max(d.left+.05,u-pane.width/2),r=Math.min(d.right-.05,u+pane.width/2);
        if(r-l>.08)d.windows.push([l,r,pane.y-pane.height/2,pane.y+pane.height/2,v]);
      }
      g.entrances.push(d);
      g.block(x-nx*.054,z-nz*.054,nx?.052:1.89,nx?1.89:.052,2.62);
      // Small warm sconces identify usable thresholds at a distance.
      if(!d.hall)for(const side of [-1,1]){
        const offset=d.span*.5+.135;
        const u=x+side*nz*offset,v=z-side*nx*offset;
        g.box(u-nx*.24,2.18,v-nz*.24,.119,.39,.119,0x543e32);
        g.box(u-nx*.177,2.18,v-nz*.177,.112,.27,.112,0xffdf9a,1);
        g.point(u-nx*.08,2.18,v-nz*.08,0xffbd70,.109,.79);
      }
      break;
    }
  }
}
