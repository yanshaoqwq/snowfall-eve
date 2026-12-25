'use strict';

// A retired tram serves as a coffee counter on the pedestrianised avenue.
function coffeeTram(g,x,z){
  const paint=0x982c34,cream=0xf5d99d,brass=0xba8546;
  const box=(u,y,v,w,h,d,c,m)=>g.box(x+u,y,z+v,w,h,d,c,m);
  const rod=(a,b,r,c)=>g.rod([x+a[0],a[1],z+a[2]],[x+b[0],b[1],z+b[2]],r,c,8);
  g.block(x,z,3.08,11.46,3.57,.09);
  for(const side of [-1,1]){
    g.block(x,z+side*5.79,3,.42,.9,.055);
    for(const door of [-1,1])g.block(x+side*1.58,z+door*3.624,.59,1.3,.56);
  }
  g.pool(x+1.7,z,5.6,8,'#ffca71',.8);
  g.shadow(x,z,3.3,8.98);
  for(const side of [-1,1]){
    box(side*.76,.034,0,.1,.07,14.2,slate);
    for(const v of [-4.35,-3,3,4.35]){
      rod([side*.7,.44,v],[side*1.28,.44,v],.419,iron);
      rod([side*1.29,.44,v],[side*1.31,.44,v],.32,slate);
      box(side*1.3,.44,v,.092,.35,.35,iron);
    }
  }
  box(0,.79,0,2.76,.48,11.4,iron);
  box(0,1.32,0,2.95,1.14,11.35,paint);
  box(0,2.41,0,2.93,1.58,11.29,cream);
  for(const y of [.88,1.52,1.61,3.03])box(0,y,0,2.987,.051,11.42,brass);
  box(0,3.26,0,3.15,.2,11.84,iron);
  box(0,3.412,0,3.13,.13,11.79,ice);
  g.drift(x,3.46,z,1.56,.28,5.85);
  for(const side of [-1,1]){
    for(let j=-4;j<=4;j++){
      const v=j*1.208;
      box(side*1.48,2.34,v,.09,1.29,1.1,iron);
      g.panel(x+side*1.535,2.34,z+v,1.02,1.17,Math.abs(j)===4?1:3,side,1.28);
      box(side*1.55,2.69,v,.06,.042,1.08,brass);
      if(Math.abs(j)!==3)box(side*1.537,1.69,v,.16,.068,1.14,ice);
      if(Math.abs(j)===3){
        box(side*1.56,1.76,v,.073,2.41,1.16,paint);
        g.panel(x+side*1.605,1.76,z+v,1.02,2.26,11,side,1.24);
        box(side*1.57,.51,v,.61,.105,1.3,slate);
      }
    }
    g.panel(x+side*1.505,1.18,z,2.32,.48,4,side);
    box(0,1.46,side*5.73,2.37,.32,.22,paint);
    box(0,.72,side*5.77,3,.23,.4,iron);
    box(0,.858,side*5.84,2.94,.075,.37,ice);
    for(let i=-1;i<=1;i++){
      box(i*.901,2.33,side*5.667,.834,1.24,.09,iron);
      g.panel(x+i*.901,2.33,z+side*5.72,.74,1.12,i?1:2,0,1.13);
      box(i*.901,2.65,side*5.74,.81,.049,.05,paint);
    }
    box(0,3.16,side*5.87,2.23,.55,.27,iron);
    g.panel(x,3.16,z+side*6.017,2.13,.48,4,0,1.31);
    box(0,3.48,side*5.91,2.35,.12,.4,ice);
    for(const u of [-1.06,1.06]){
      rod([u,1.25,side*5.68],[u,1.25,side*5.91],.201,brass);
      box(u,1.25,side*5.915,.26,.25,.035,white,1);
      g.point(x+u,1.25,z+side*5.969,0xffd584,.26,1.2);
      g.pool(x+u,z+side*7.25,1.77,3.46,'#ffdc97',.72);
    }
    for(let i=0;i<40;i++){
      const t=tau*i/40,u=.5*Math.sin(t),v=1.63+.5*Math.cos(t);
      box(u,v,side*5.95,.173,.164,.137,i%2?0x245c42:0x376344);
      if(i%3===0)g.point(x+u,v,z+side*6.05,white,.055,1);
    }
    for(let j=0;j<54;j++){
      const v=j*.21-5.57,y=3.16-.21*Math.abs(Math.sin(j*tau/27));
      g.point(x+1.62*side,y,z+v,j%5?white:0xff5536,.063,1.18);
    }
    for(const u of [-.58,.58]){
      rod([u,3.58,0],[u,4.27,side*1.22],.046,iron);
      rod([u,4.27,side*1.22],[u,4.99,0],.048,iron);
    }
    g.drift(x+.64,0,z+side*5.85,.9,.43,.62);
  }
  box(0,4.98,0,1.85,.078,.36,slate);
  box(0,5.05,0,1.88,.085,.38,ice);
  box(1.77,1.21,0,.68,.13,5.83,0x935733);
  g.block(x+1.77,z,.68,5.83,1.28);
  for(let j=-3;j<=3;j++){
    const v=j*.68+Math.sin(j*12.7)*.26;
    if(j%2===0){
      rod([1.799,1.28,v],[1.799,1.305,v],.127,brass);
      rod([1.799,1.305,v],[1.799,1.453,v],.072,j?cream:paint);
      g.rod([x+1.799,1.453,z+v],[x+1.799,1.46,z+v],.074,0x3d251c,12,0);
      for(let i=0;i<8;i++){
        const at=t=>[1.799,1.38+.046*Math.cos(t),v+.069+.046*Math.sin(t)];
        rod(at(i*tau/16),at((i+1)*tau/16),.012,cream);
      }
    }else{
      box(1.81,1.304,v,.26,.058,.39,0x513428);
      for(let k=-1;k<=1;k++)g.drift(x+1.8,1.334,z+v+k*.124,.098,.069,.051,0xc38943,8);
    }
    g.point(x+1.73,2.78,z+j*.75,0xffc06e,.123,1.12);
  }
  for(const v of [-2.88,-1.3,1.3,2.88]){
    rod([1.55,.79,v],[2.03,1.16,v],.038,iron);
    rod([1.55,3.21,v],[2.47,2.82,v],.027,brass);
  }
  for(let j=0;j<26;j++){
    const v=(j-12.5)*.234;
    g.face([x+1.58,3.22,z+v-.117],[x+1.58,3.22,z+v+.117],
      [x+2.49,2.84,z+v+.117],[x+2.49,2.84,z+v-.117],ice,0,[.39,.92,0]);
    box(2.49,2.76,v,.046,.158,.234,j%2?paint:cream);
    g.point(x+2.48,2.66,z+v,white,.046,.86);
  }
}

function snowLantern(g,x,z,h){
  g.shadow(x,z,.58,.57);
  g.drift(x,-.03,z,.39,h*.73,.39);
  g.rod([x,.11,z],[x,h,z],.254,ice,12,.214);
  g.rod([x,h*.61,z],[x,h+.018,z],.262,0xfaa347,12,.219);
  g.drift(x,h,z,.249,.073,.255);
  for(let i=0;i<6;i++){
    const a=tau*i/6;
    g.point(x+.253*Math.sin(a),h*.8,z+.253*Math.cos(a),0xff9941,.086,.51);
  }
  g.glow(x,h,z,0xff9434,1.52,.20);
  g.pool(x,z,1.81,2.15,'#ffb04e',.82);
  g.post(x,z,.255,h+.075);
}

function bench(g,x,z,side){
  const pair=g.seats.length;
  for(const offset of [-.5,.5]){
    g.seats.push({id:g.seats.length,x:x-side*.12,z:z+offset,yaw:-side*Math.PI/2,
      bed:{x:x-side*.035,z:z+offset*1.2,yaw:offset<0?Math.PI:0,support:.534,other:pair+(offset<0?1:0)}});
  }
  g.block(x+side*.052,z,.9,2.72,1.215,.065);
  g.shadow(x,z,1.18,2.3);
  for(const v of [-1.22,1.22]){
    for(const u of [-.27,.27])g.rod([x+u,0,z+v],[x+u,.53,z+v],.053,iron);
    g.rod([x+side*.27,.12,z+v],[x+side*.48,1.16,z+v],.048,iron);
    g.box(x,.684,z+v,.78,.063,.085,iron);
    g.box(x,.724,z+v,.79,.034,.09,ice);
    g.drift(x,.0,z+v,.58,.213,.32);
  }
  for(let i=0;i<5;i++){
    g.box(x-.3+i*.15,.493,z,.139,.081,2.68,0xa76b42);
    if(i<3)g.box(x+side*(.34+i*.037),.739+i*.169,z,.094,.147,2.66,0xa6673c);
  }
  g.box(x+side*.43,1.175,z,.145,.08,2.72,ice);
  g.drift(x+side*.29,.531,z-.39,.078,.051,.96);
  g.drift(x+side*.23,.535,z+.99,.128,.047,.36);
}

function snowFriend(g,x,z,angle){
  g.shadow(x,z,1.25,1.17);
  g.post(x,z,.68,2.55);
  const at=(u,y,v)=>[x+Math.cos(angle)*u+Math.sin(angle)*v,y,z+Math.cos(angle)*v-Math.sin(angle)*u];
  const scarf=0xb32239;
  for(const [y,r] of [[.51,.68],[1.22,.51],[1.92,.39]]){
    for(let j=0;j<12;j++){
      const point=(i,t)=>{
        const a=tau*(i-6)/24;
        const n=[Math.sin(t)*Math.cos(a),Math.sin(a),Math.cos(t)*Math.cos(a)];
        const p=n.map((v,k)=>[x,y,z][k]+v*r*(1+.026*Math.cos(3*t+a)*Math.cos(a)));
        return [p,n,ice,0,0,-2];
      };
      for(let i=0;i<24;i++){
        const a=tau*i/24,b=tau*(i+1)/24;
        const p=point(j,a),q=point(j,b),s=point(j+1,b),t=point(j+1,a);
        for(const v of [p,q,s,p,s,t])g.vertex(...v);
      }
    }
  }
  for(const side of [-1,1]){
    g.rod(at(side*.11,1.975,.337),at(side*.11,1.975,.396),.041,iron,9,.019);
    g.rod(at(side*.36,1.28,0),at(side*.95,1.6,.14),.033,0x513325,7,.016);
    g.rod(at(side*.76,1.49,.093),at(side*.77,1.66,.13),.018,0x513325,5,.008);
  }
  for(let j=-2;j<=2;j++)g.box(...at(j*.057,1.776+j*j*.015,.366),.035,.036,.035,iron);
  for(let j=0;j<3;j++)g.box(...at(0,1.37-j*.17,.497),.076,.074,.076,iron);
  g.rod(at(0,1.89,.36),at(.041,1.91,.671),.06,0xff7c28,10,.004);
  g.rod([x,1.53,z],[x,1.71,z],.424,scarf,16,.384);
  g.rod(at(.19,1.63,.31),at(.25,1.12,.475),.095,scarf,7);
  g.rod([x,2.12,z],[x,2.205,z],.438,iron,18);
  g.rod([x,2.196,z],[x,2.48,z],.28,iron,16,.269);
  g.rod([x,2.21,z],[x,2.284,z],.285,scarf,16);
  g.drift(x,2.474,z,.285,.074,.289);
}


function hearth(g,x,z){
  g.post(x,z,1.07,.95);
  g.shadow(x,z,2.15,2.38);
  g.pool(x,z,6,5.7,'#ff8d36',.95);
  g.shadow(x,z,1.67,1.6);
  g.rod([x,.02,z],[x,.42,z],.62,iron,18,1.05);
  g.rod([x,.39,z],[x,.47,z],1.07,slate,18);
  for(let j=0;j<8;j++){
    const a=j*tau/8;
    const at=(r,h)=>[x+r*Math.cos(a),h,z+r*Math.sin(a)];
    g.rod(at(.88,.36),at(-.15,.74),.118,0x6e3722,7);
    g.rod(at(.92,.46),at(.92,.94),.023,iron,5);
    g.rod(at(.92,.94),[x+.92*Math.cos(a+tau/8),.94,z+.92*Math.sin(a+tau/8)],.027,iron,5);
    g.point(...at(.51,.62),0xff6919,.28,.85);
  }
  // Negative light powers mark animated flame and ember particles.
  for(let j=0;j<38;j++){
    const a=j*2.4,r=.65*Math.sqrt(g.r());
    g.lights.push(x+r*Math.cos(a),.54+g.r()*.26,z+r*Math.sin(a),1,.39+.21*g.r(),.088,.32+g.r()*.31,-1-g.r());
    if(j%2===0)g.lights.push(x+r*Math.cos(a),.86,z+r*Math.sin(a),1,.66,.21,.018,-3);
  }
  g.glow(x,.94,z,0xff681c,5.6,.46);
  for(const dir of [-1,1])bench(g,x+dir*2.63,z,dir);
}

function snowflake(g,x,y,z,size,across=false){
  const at=(angle,r,s=0)=>{
    const u=size*(Math.sin(angle)*r+Math.cos(angle)*s);
    return [x+(across?0:u),y+size*(Math.cos(angle)*r-Math.sin(angle)*s),z+(across?u:0)];
  };
  for(let j=0;j<6;j++){
    const a=j*tau/6;
    g.rod(at(a,0),at(a,1),.018,ice,4);
    for(let k=0;k<=7;k++)g.point(...at(a,k/7),0xddfaff,.056,.89);
    for(const side of [-1,1]){
      for(const r of [.35,.64]){
        g.rod(at(a,r),at(a,r+.16,.19*side),.012,ice,4);
        for(let i=1;i<=2;i++)g.point(...at(a,r+.08*i,.095*side*i),0x98ceff,.047,.88);
      }
    }
  }
  g.glow(x,y,z,0x86caff,4,.19);
}

// Snow collects in clumps on evergreen beds. Leave openings at each crossing.
function winterBed(g,x,z,length){
  const timber=0x65413a;
  g.block(x,z,1.01,length+.053,1,.04);
  g.shadow(x,z,1.28,length*.79);
  g.box(x,.21,z,.94,.42,length,timber);
  for(const y of [.12,.39])g.box(x,y,z,.99,.053,length+.053,iron);
  for(const dir of [-1,1]){
    g.box(x+dir*.44,.464,z,.132,.072,length+.053,ice);
    g.drift(x,-.025,z+dir*length*.49,.71,.32,.68);
  }
  for(let i=0;i<length/.55;i++){
    const v=z-length/2+.23+i*.55;
    const y=.68+g.r()*.17;
    g.drift(x,.41,v,.57,y-.37,.54,0x214739,8);
    g.drift(x+.12*g.r()-.06,y-.125,v,.55,.178+g.r()*.124,.49);
    for(const dir of [-1,1]){
      g.point(x+dir*.534,y-.15,v,white,.047,.84);
      if(i%2)bauble(g,x+dir*.518,y-.203,v+.14,.063,0xac2835);
    }
  }
}

function cafeBoard(g,x,z){
  g.block(x,z+.15,1.14,.22,1.55);
  for(const side of [-1,1])g.block(x+side*.53,z,.088,.77,1.55,.044);
  g.shadow(x,z,1.13,.87);
  for(const u of [-.53,.53]){
    for(const dir of [-1,1])g.rod([x+u,.03,z+dir*.39],[x+u,1.53,z],.044,0xb58a62,5);
  }
  g.box(x,.88,z+.13,1.14,1.24,.106,0x8f5b36);
  g.box(x,.88,z+.191,1.029,1.13,.039,0x172c32);
  g.panel(x,1.194,z+.228,.954,.28,4);
  g.box(x,.797,z+.245,.282,.224,.031,white,1);
  g.box(x,.634,z+.255,.48,.033,.027,white,1);
  for(let i=0;i<13;i++){
    const a=tau*i/12;
    g.point(x+.163+Math.sin(a)*.067,.793+Math.cos(a)*.075,z+.266,white,.018,.84);
  }
  g.drift(x,1.514,z+.081,.63,.108,.224);
  g.drift(x,0,z+.27,.7,.216,.428);
  g.point(x,1.431,z+.25,white,.07,.87);
  g.pool(x,z+.25,1.15,1.45,'#ffc67c',.54);
}

// A double-faced street clock on the existing banner post, visible from
// the tram and the market. The bottom of the sign clears the footpath.
const marketClock={x:13.4,y:3.96,z:-34.48};
function clockBracket(g){
  const {x,y,z}=marketClock,brass=0xd79d4e,green=0x194345;
  const post=z-1.32;
  for(const h of [.1,.48,2.92,4.96,5.43]){
    g.rod([x,h-.056,post],[x,h+.056,post],.14,green,10);
    g.rod([x,h+.056,post],[x,h+.085,post],.143,brass,10);
  }
  g.box(x,4.97,z-.16,.16,.14,2.57,green);
  g.box(x,5.065,z-.16,.186,.062,2.62,ice);
  g.rod([x,5.43,post],[x,5.073,z-.45],.044,green);
  g.rod([x,4.995,z],[x,4.56,z],.09,brass,10);
  g.rod([x-.135,y,z],[x+.135,y,z],.742,green,40);
  g.drift(x,y+.687,z,.172,.131,.384,ice,12);
  g.box(x,2.71,z,.137,.691,2.19,green);
  g.box(x,3.069,z,.201,.072,2.26,brass);
  g.box(x,3.128,z,.225,.056,2.29,ice);
  for(const s of [-1,1]){
    g.rod([x,3.096,z+s*.446],[x,3.54,z+s*.446],.027,brass);
    g.panel(x+s*.077,2.71,z,2.09,.604,13,s,1.15,0,6);
    const at=(d,a=0,r=0)=>[x+s*d,y+Math.cos(a)*r,z-s*Math.sin(a)*r];
    g.rod(at(.13),at(.168),.744,brass,40,.689);
    g.rod(at(.168),at(.169),.69,green,40,.637);
    g.rod(at(.17),at(.171),.638,0xffe4ab,40,0,1);
    for(let j=0;j<12;j++){
      const a=j*tau/12;
      g.rod(at(.18,a,.587),at(.18,a,j%3?.517:.446),j%3?.017:.028,iron,5);
    }
    g.glow(...at(.206),0xffbc58,3.62,.18);
  }
  g.pool(x,z,2.55,2.01,'#ffc675',.36);
}

function marketHands(g,camera){
  const {x,y,z}=marketClock;
  if(camera.inside||Math.abs(camera.x-x)>70||Math.abs(camera.z-z)>70)return;
  const time=new Date(),minute=time.getMinutes()/60,hour=(time.getHours()%12+minute)/12;
  for(const s of [-1,1]){
    const at=(a,r,d)=>[x+s*d,y+Math.cos(a*tau)*r,z-s*Math.sin(a*tau)*r];
    g.rod(at(hour,-.097,.207),at(hour,.353,.207),.044,iron,6,.024);
    g.rod(at(minute,-.123,.234),at(minute,.512,.234),.03,0x8d2625,6,.015);
    g.rod(at(0,0,.255),at(0,0,.275),.066,iron,10,0);
  }
}

function festival(g){
  coffeeTram(g,-10.9,-33);
  snowFriend(g,-11.86,-18.6,.24);
  snowFriend(g,8.23,-18.2,-.57);
  bench(g,17.95,-32.85,-1);
  for(const side of [-1,1]){
    for(let j=0;j<8;j++){
      const z=-24-j*12.1;
      if(Math.abs(z+104)<9)continue;
      if(side<0||j>2)bench(g,side*22.77,z,side);
      if(j%2===0)fir(g,side*16.3,z-3.5,4.45+g.r()*1.86,1);
    }
    for(let j=0;j<26;j++){
      const x=side*(8.95+.75*Math.cos(j*.47));
      const z=-42-j*3.93;
      if(Math.abs(z+54)>2.4 && Math.abs(z+104)>8 && j%5!==3)snowLantern(g,x,z,.43+g.r()*.41);
    }
    for(let j=0;j<4;j++){
      const x=side*(30+j*16);
      for(const dir of [-1,1]){
        fir(g,x,dir*11.8,5.22+g.r()*2,1);
        snowLantern(g,x-side*1.73,dir*11.1,.65);
        snowLantern(g,x+side*1.73,dir*11.1,.49);
      }
    }
    for(let j=0;j<8;j++){
      const x=side*(9.53+.74*Math.cos(j));
      const z=11+j*6.55;
      snowLantern(g,x,z,.56+g.r()*.19);
      if(j%3===0)fir(g,side*11.76,z,6.46,1);
    }
    for(const z of [-49,-69,-91,-113,-128]){
      const x=side*11.8;
      fir(g,x,z,4.56+g.r()*3.5,z===-69||z===-113?0:1);
      g.drift(x,-.1,z,2.96,.64,2.63);
      if(z!==-113)bench(g,x,z+2.93,side);
    }
    for(let j=0;j<4;j++){
      const x=side*(5.2+j*1.67);
      snowLantern(g,x,-16.2+.5*j,.72-.09*j);
      snowLantern(g,side*5.2,-140.2-j*2.25,.57+.04*j);
    }
  }
  hearth(g,-7.68,-63);
  hearth(g,8.73,-83);
  hearth(g,-8.19,38);
  for(let j=0;j<3;j++)marketChalet(g,40,8.45+j*6.04,j+1);
  hearth(g,-51,-9.3);
  for(const z of [-15,22,52]){
    const h=z===-15?10.56:9.84,axis=streetLine('south',z);
    for(const side of [-1,1]){
      const x=axis+side*16.78;
      g.rod([x,0,z],[x,h+.21,z],.084,slate,8,.058);
      g.post(x,z,.084,h+.21);
      g.drift(x,0,z,.43,.32,.54);
    }
    cable(g,[axis-16.78,h,z],[axis+16.78,h,z],1.32,112,0,true,true);
    for(let j=-2;j<=2;j++){
      const x=axis+j*6.48,y=h-1.32*(1-((x-axis)/16.78)**2),r=j?.61:.87;
      g.rod([x,y,z],[x,y-.92,z],.012,slate,4);
      snowflake(g,x,y-.92-r,z,r);
    }
  }
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const x=side*(22.5+j*18.5),axis=streetLine('crossing',x);
      for(const dir of [-1,1]){
        const z=axis+dir*9.6;
        g.rod([x,0,z],[x,8.93,z],.092,iron,7,.064);
        g.post(x,z,.092,8.93);
        g.drift(x,0,z,.64,.39,.57);
      }
      cable(g,[x,8.88,axis-9.6],[x,8.88,axis+9.6],1.48,59,0,true,true);
    }
    for(let j=0;j<5;j++){
      const x=side*13.4,z=-13.1-j*22.7-(j===4?10:0);
      if(j===0&&side<0){
        cable(g,[-16.78,7.56,-15],[x,7.56,z-22.7],1.36,54,0,true,true);
        continue;
      }
      g.rod([x,0,z],[x,7.6,z],.082,iron,8,.064);
      g.post(x,z,.082,7.6);
      g.box(x+side*.56,5.19,z,1.24,2.84,.074,0x852d3a);
      g.panel(x+side*.56,5.19,z+.05,1.23,2.84,15);
      g.box(x+side*.56,6.65,z,1.48,.091,.116,iron);
      g.drift(x,0,z,.49,.37,.55);
      if(j<4)cable(g,[x,7.56,z],[x,7.56,z-(j===3?32.7:22.7)],1.36,54,0,true,true);
    }
  }
  clockBracket(g);
  cafeBoard(g,-7.48,-25.89);
  for(const side of [-1,1]){
    for(const z of [-43.4,-76.1,-87.35,-122.6,-134.4]){
      winterBed(g,side*11.73,z,z===-122.6?4.52:3.36);
    }
    for(const z of [16.65,31.4,48.2,63.5])winterBed(g,streetLine('south',z)+side*12.2,z,3.75);
    for(let j=0;j<11;j++){
      const z=-22-j*10.55;
      if(side===1&&j<4)continue;
      g.drift(side*26.18,-.06,z,.75,.56+g.r()*.2,1.72);
      g.drift(side*25.91,-.06,z+1.37,.52,.34,1.14);
    }
    for(let j=0;j<23;j++){
      const x=side*(12.7+g.r()*10.61),z=-138-g.r()*14;
      g.drift(x,-.16,z,1.16+g.r()*1.49,.64+g.r()*.73,2.26);
    }
    for(const z of [-133,-143]){
      const x=side*6.32;
      lamp(g,x,z,-side);
      g.drift(x,0,z,.92,.42,.71);
    }
  }
}
