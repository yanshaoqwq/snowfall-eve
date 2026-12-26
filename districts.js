'use strict';

// Street centre lines in metres. The map, curb furniture and GPU markings
// interpolate the same points, including at offset junctions.
const streets={
  west:[[-156,-119],[-121,-125],[-78,-116],[-55,-116],[-23,-123],[12,-126],[82,-114],[147,-118],[180,-126],[208,-124]],
  south:[[30,0],[56,6],[75,4],[103,-7],[128,-6],[168,4],[190,0]],
  east:[[-204,123],[-147,114],[-109,115],[-80,124],[-51,125],[-12,119],[15,119],[49,114],[107,123],[140,124],[169,116],[206,119]],
  chapel:[[-208,-109],[-151,-100],[-130,-100],[-81,-111],[-57,-111],[-23,-104],[21,-104],[72,-99],[144,-110],[167,-108],[203,-99]],
  crossing:[[-206,8],[-171,7],[-126,-6],[-99,-6],[-44,0],[42,0],[77,-6],[125,1],[169,3],[197,9],[225,7]],
  quay:[[-213,102],[-150,115],[-105,113],[-78,104],[-48,102],[-9,114],[24,115],[87,100],[132,110],[191,112],[225,107]]
};
// Round the corners of sloping streets without zeroing the tangent at each
// waypoint. Each bend changes the slope over its own approach distance.
function streetBends(points){
  let slope=0;
  return points.map(([t,u],i)=>{
    const before=i?t-points[i-1][0]:40,after=points[i+1]?points[i+1][0]-t:40;
    const next=points[i+1]?(points[i+1][1]-u)/after:0;
    const bend=[t,Math.min(18,before*.44,after*.44),next-slope];
    slope=next;
    return bend;
  });
}
const bends=Object.fromEntries(Object.entries(streets).map(([name,p])=>[name,streetBends(p)]));
function followBends(offset,turns,t){
  for(const [k,w,delta] of turns){
    const x=t-k;
    if(x<=-w)break;
    offset+=delta*(x>=w?x:(x+w)*(x+w)/(4*w));
  }
  return offset;
}
function streetLine(name,t){
  return followBends(streets[name][0][1],bends[name],t);
}
function streetShader(){
  const num=v=>v.toFixed(8);
  const curve='float bend(float x,float w){float r=clamp(x+w,0.,2.*w);return max(0.,x-w)+r*r/(4.*w);}';
  return curve+Object.entries(bends).map(([name,points])=>{
    let expr=num(streets[name][0][1]);
    for(const [t,w,delta] of points)expr+=' + ('+num(delta)+')*bend(t-('+num(t)+'),'+num(w)+')';
    return 'float lane_'+name+'(float t){return '+expr+';}';
  }).join('\n');
}

// The outer blocks can be approached from every side. The four elevations
// share the room material and keep the extra geometry on the shop fronts.
function snowBlock(g,x,z,w,d,levels,shop,roof=false){
  const kind=shop?shopTypes[shop-4]:['gifts','inn','tea','toys'][g.buildings.length%4];
  const venue=address(g,x,z,kind,w,d),plan=roomPlan(kind,venue.id);
  const h=3.7+3.11*levels;
  const shade=Math.floor(g.r()*5);
  const awning=[0x396d62,0x984335,0x5b3a39,0x2c4a62][shop%4];
  // Painted boards along the north walk and quay, warmer brick in the
  // east lanes and large dressed stone blocks on the west side hotels.
  const timbered=roof&&(z< -195||z>120||w<=13||x<0);
  const finish=timbered?wallFinish.cedar:levels>=6&&x<0?wallFinish.stone:wallFinish.brick;
  const wall=timbered?[0x8a6552,0x526e77,0x884c40,0x405e5e,0x92806a][shade]:
    finish===wallFinish.brick?[0x835748,0x75635d,0x804640,0x634f4d,0x907264][shade]:
    [0x776b65,0x607389,0x716761,0x425666,0x847e72][shade];
  const frameMaterial=timbered?(shop?0x754331:0x4d413b):0x344657;
  const stone=timbered?0x59636b:0x455667;
  const brick=shop?[0x8a4e3c,0x6e4a3e,0x865543][(Math.abs(Math.round(x+z))+shop)%3]:0x526272;
  const windowTrim=timbered?0xc08b61:0x71899b;
  g.block(x,z,w+.27,d+.28,h);
  g.buildingShell(x,z,w,h,d,wall,finish);
  g.box(x,.17,z,w+.27,.34,d+.28,slate);
  g.box(x,h,z,w+.46,.27,d+.49,iron);
  // The full attic window, including its head and the sloping bargeboards,
  // must fit under the ridge even on the narrow 9 m cedar houses.
  const rise=Math.max(2.46,Math.min(5,w*.19));
  if(roof){
    const peak=h+rise;
    for(const side of [-1,1]){
      const a=x+side*(w*.5+.58),b=z+d*.5+.66,c=z-d*.5-.66;
      const slope=rise/(w*.5+.58),norm=Math.hypot(1,slope);
      g.face([a,h,b],[x,peak,b],[x,peak,c],[a,h,c],ice,0,[side*slope/norm,1/norm,0]);
      g.box(a,h-.08,z,.19,.27,d+1.38,iron);
      const end=z+side*d*.5;
      g.face([x-w*.5-.58,h,end],[x+w*.5+.58,h,end],[x,peak,end],null,wall,finish,[0,0,side]);
      g.panel(x,h+1.07,end+side*.04,1.18,1.16,1,0,.73);
      g.windowFrame(x,h+1.07,end,0,side,1.18,1.16,frameMaterial);
      const out=end+side*.093;
      g.box(x,h+.18,out,w+.25,.15,.19,frameMaterial);
      g.box(x,h+.275,out+side*.03,w+.3,.06,.25,ice);
      // A short king post lands on the lintel instead of crossing the glass.
      g.box(x,h+(rise+1.65)*.5,out,.156,rise-1.91,.185,frameMaterial);
      for(const edge of [-1,1]){
        const u=w*.5+.58-.32/slope;
        g.rod([x+edge*u,h+.18,out],[x,peak-.14,out],.079,frameMaterial,5);
        if(timbered&&w>12){
          const span=w*.227,top=rise-slope*span-.14;
          g.box(x+edge*span,h+(top+.2)*.5,out,.125,top-.2,.18,frameMaterial);
        }
      }
      if(shop!==0){
        for(let j=0;j<28;j++){
          const t=j/28;
          for(const edge of [-1,1])g.point(x+t*edge*(w*.5+.58),peak-(peak-h)*t,z+side*(d*.5+.71),white,.069,.89);
        }
      }
    }
    g.box(x+w*.19,peak-1,z-d*.22,.86,3.52,1.06,0x67483d);
    g.box(x+w*.19,peak+.82,z-d*.22,1.05,.19,1.28,ice);
    if((venue.id+1)%3===0||w===9){
      g.box(x+w*.19,peak+.941,z-d*.22,.56,.077,.7,iron);
      g.chimneys.push([x+w*.19,peak+.98,z-d*.22]);
    }
  }else{
    g.box(x,h+.225,z,w+.49,.22,d+.54,ice);
    g.box(x-w*.22,h+1.29,z+d*.14,w*.21,2.13,d*.34,slate);
    g.box(x-w*.22,h+2.45,z+d*.14,w*.23,.24,d*.36,ice);
    if(levels>=6){
      g.box(x,h+1.9,z,.12,3.82,.12,iron);
      g.point(x,h+3.9,z,0xff412e,.18,1.28);
    }
    for(let j=1;j<=levels;j++){
      const y=j*3.11+.62;
      g.box(x,y,z,w+.28,.23,d+.3,brick);
      g.box(x,y+.15,z,w+.32,.09,d+.36,ice);
    }
  }
  for(let face=0;face<4;face++){
    const side=[0,1,0,-1][face],dir=face<2?1:-1;
    const length=side?d:w,depth=(side?w:d)/2;
    const at=(u,y,o)=>[x+(side?side*(depth+o):u),y,z+(side?-side*u:dir*(depth+o))];
    const box=(u,y,o,W,H,D,c,m=0)=>g.box(...at(u,y,o),side?D:W,H,side?W:D,c,m);
    // A negative span flips lettering on north-facing panels.
    const panel=(u,y,o,W,H,i,b,strip=0,room)=>g.panel(...at(u,y,o),face===2?-W:W,H,i,side,b,0,strip,room);
    // Only the six street-facing cedar fronts along the road to the quay.
    const cedar=roof&&w===9&&z>120;
    const cottage=cedar&&side===-Math.sign(x);
    const timber=shop?0x814636:0x3d5554;
    if(cottage){
      for(const edge of [-1,1])box(edge*(length/2-.12),h/2,.074,.24,h,.18,timber);
      box(0,3.77,.093,length,.28,.25,timber);
      box(0,3.94,.142,length,.065,.31,ice);
      box(0,h-.27,.27,length+.87,.22,.51,timber);
      for(let j=-7;j<=7;j++){
        box(j,h-.47,.25,.117,.19,.44,timber);
        for(const du of [-.24,.24]){
          const drop=.18+.09*Math.cos(4*j+du*11);
          g.rod(at(j+du,h-.09,.64),at(j+du,h-.09-drop,.64),.054,ice,5,.005);
          g.point(...at(j+du,h-.35,.59),0xffc685,.055,1);
        }
      }
    }
    const cols=Math.max(3,Math.round(length/3.64)),bay=length/cols;
    const entry=Math.floor(cols/2),center=bay*(entry+.5)-length/2;
    if(roof&&!cottage)for(let j=0;j<levels;j++)
      box(0,3.91+j*3.11,.115,length,.095,.18,frameMaterial);
    if(!cottage)for(const edge of [-1,1]){
      if(timbered)box(edge*(length/2-.11),h*.5,.13,.2,h-.78,.2,frameMaterial);
      else for(let j=0;j<levels;j++)
        box(edge*(length/2-.11),4.74+j*3.11,.13,.24,1.76,.2,stone);
    }
    const [dx,,dz]=at(center,0,.44);
    const door=timberDoor(g,venue,dx,dz,side,side?0:dir,.397,1.42,1.65,2.82);
    if(shop||cedar)delete door.signboard;
    const drawLeaves=door.draw;
    // Keep the seeded lighting order independent of the selected entrance.
    const narrow=(face+venue.id)%3===1;
    for(let i=0;i<cols;i++){
      const u=bay*(i+.5)-length/2;
      for(let j=0;j<levels;j++){
        const bright=g.r(),lum=.62+.38*g.r();
        const width=bay*(narrow?.43:levels>=5?.85:.57);
        const panelHeight=levels>=5?2.33:1.74;
        const room=levels>=4?upperRoom(dx,dz,j,face===2?cols-1-i:i,cols,bay):null;
        panel(u,5.33+j*3.11,.048,width,panelHeight,
          bright<.43?0:bright<.69?14:bright<.84?2:1,lum,0,room);
        if(!cottage){
          const wy=5.33+j*3.11;
          g.windowFrame(...at(u,wy,0),side,side?0:dir,width,panelHeight,windowTrim);
          if(timbered&&((i*3+j+face+Math.abs(Math.round(x+z)))%4===0)){
            // A few timber window boxes give the low houses a lived-in scale.
            box(u,wy-panelHeight*.5-.24,.19,width*.72,.18,.35,timber);
            box(u,wy-panelHeight*.5-.14,.23,width*.79,.07,.42,ice);
          }
        }
        if(cottage){
          for(const edge of [-1,1]){
            box(u+edge*(width/2+.14),5.33,.082,.28,1.81,.14,timber);
            box(u,5.33+edge*.916,.105,width+.62,.12,.22,timber);
          }
          box(u,5.33,.085,.065,1.74,.074,0xdeba8a);
          box(u,4.49,.18,width+.54,.073,.29,ice);
        }
      }
      if(!roof&&!narrow)box(u-bay*.48,h*.5,.085,.16,h,.23,slate);
    }
    door.draw=(active,rear)=>{
      drawLeaves(active);
      const display=active&&shop!==0;
      const service=!cottage&&!active&&!rear&&(side||dir)<0;
      // Display glazing starts at .415 m. Step the stone down below it
      // and leave the same clearance on both sides of off-centre doors.
      const top=display?.395:rear?.748:.835;
      const pieces=active?[[-length/2,center-1.06],[center+1.06,length/2]]:[[-length/2,length/2]];
      for(const [a,b] of pieces){
        box((a+b)/2,(top-.07)/2,.115,b-a,top-.07,.24,stone,wallFinish.stone);
        box((a+b)/2,top-.035,.16,b-a,.07,.31,ice);
      }
      if(cottage){
        // All six doors face the quay. Point down the pavement in world
        // +Z on both sides of the road, even though the signs face opposite ways.
        const u=-side*5.85;
        box(u,3.16,.124,3.36,.84,.22,timber);
        panel(u+side*.34,3.16,.244,2.49,.68,shop||13,1.04,2);
        const arrow=(a,b)=>at(u-side*(1.22+a),3.16+b,.258);
        box(u-side*1.14,3.16,.25,.42,.074,.02,white,1);
        g.face(arrow(.05,-.19),arrow(.32,0),arrow(.05,.19),null,white,1);
        box(u,3.61,.163,3.49,.102,.39,ice);
        for(const n of [-1,1]){
          const v=n*7.66;
          box(v,1.96,.103,.13,3.58,.16,timber);
          box(v,2.58,.286,.094,.097,.47,iron);
          box(v,2.26,.417,.21,.46,.21,0xffda8e,1);
          for(const y of [2.01,2.51])box(v,y,.417,.32,.069,.32,iron);
          g.glow(...at(v,2.24,.54),0xffac4d,2.57,.33);
          const [px,,pz]=at(v,0,.62);
          g.pool(px,pz,3.9,3.12,'#ffb66e',.69);
          const [sx,,sz]=at(n*5.33,0,.19);
          g.drift(sx,-.077,sz,.57,.416,2.4,ice,9);
        }
      }
      for(let i=0;i<cols;i++){
        const u=bay*(i+.5)-length/2;
        if(active&&i===entry)continue;
        if(service&&i%3===1||active&&solidBay(plan,i,entry))continue;
        const shopWidth={flowers:.91,bakery:.81,books:.69,cafe:.9}[kind];
        const accent=active&&Math.abs(i-entry)>1&&(i+plan.variant)%2;
        const width=bay*(display?shopWidth-(accent?.12:0):service?.38:rear?.73:
          active&&kind==='tea'?.43:active&&kind==='toys'?.76:.59);
        const height=display?(accent?2.18:2.61):service?1.02:rear?1.82:
          active&&kind==='tea'?1.32:1.56;
        const y=service?2.12:1.72;
        const pane=cottage?[(shop?3:14),1,14,(shop?14:2)][i]:
          display?(i%2===0?3:14):service?0:(i+face)%3?1:14;
        panel(u,y,.043,width,height,pane,display?.91:cottage?.94:.76);
        if(cottage){
          for(const edge of [-1,1])box(u+edge*width*.44,y,.107,.094,height,.118,timber);
          box(u,y+height*.21,.11,width,.081,.12,timber);
          box(u,y,.103,.063,height,.095,timber);
          // A window box under the sill, with a small gap for the drip edge.
          if((i+venue.id)%2===0){
            box(u,.695,.151,width-.12,.244,.314,timber);
            box(u,.805,.174,width-.055,.058,.332,0xbf844c);
            for(const v of [-.63,0,.63]){
              const [px,,pz]=at(u+v,.823,.22);
              g.drift(px,.821,pz,.436,.177,.161,0x204d42,7);
              g.drift(px,.926,pz,.315,.074,.137,ice,6);
            }
          }
          if(!display){
            box(u,y+height*.5+.055,.17,width+.42,.13,.35,timber);
            box(u,y+height*.5+.151,.17,width+.48,.07,.39,ice);
          }
        }
        if(display){
          box(u,y,.069,.063,height+.035,.091,iron);
          box(u,y+height*.29,.069,width+.058,.066,.093,iron);
          if(accent)box(u,y-height*.5-.064,.127,width+.19,.123,.32,ice);
        }else{
          box(u,y-height/2-.07,.085,width+.21,.16,.24,slate);
          box(u,y-height/2+.027,.115,width+.24,.058,.28,ice);
          if(!rear&&!service)for(const edge of [-1,1])
            box(u+edge*(width*.5+.15),y,.065,.24,height,.11,awning);
        }
      }
      if(!active)return;
      box(center,.09,.37,2.04,.18,.87,slate);
      if(cedar){
        // Keep the reveal clear of the two door leaves and their travel.
        const frame=shop?0x763926:0x245145;
        for(const s of [-1,1]){
          box(center+s*.907,1.49,.107,.154,2.88,.196,frame);
          box(center+s*.907,.349,.146,.214,.44,.234,slate);
          g.rod(at(center+s*1.205,2.57,.13),at(center+s*1.205,2.93,.775),.061,frame,5);
          box(center+s*1.21,3.051,.42,.113,.197,.93,frame);
          const [px,,pz]=at(center+s*2.83,0,.19);
          g.drift(px,-.042,pz,1.35,.315,.63,ice,8);
        }
        box(center,3.031,.42,2.75,.102,1.075,frame);
        box(center,3.137,.412,2.866,.116,1.143,ice);
        box(center,2.907,.888,2.644,.122,.091,frame);
        box(center,2.822,.805,.47,.064,.19,white,1);
        box(center,.186,.48,1.58,.015,.579,0x502c28);
        for(let k=-3;k<=3;k++)box(center+k*.21,.195,.48,.037,.007,.515,0xab7655);
        if(!shop){
          for(const s of [-1,1])box(center+s*1.24,3.707,.485,.139,.123,.97,frame);
          box(center,3.651,.913,3.22,.792,.196,frame);
          panel(center,3.651,1.023,3.07,.672,13,1,2);
          box(center,4.091,.926,3.31,.103,.306,ice);
        }
        for(const edge of [-1,1]){
          const e=length/2-.191;
          box(edge*e,h*.5,.101,.27,h,.187,frame);
          g.rod(at(0,h+rise,.676),at(edge*(e+.78),h-.015,.676),.097,frame,6);
        }
      }
      box(center,2.93,.43,2.34,.13,.93,iron);
      g.point(...at(center,2.84,.81),0xffcc86,.163,1.09);
      const [px,,pz]=at(center,0,1.16);
      g.pool(px,pz,side?5:3.8,side?3.8:5,display?'#ffb159':'#ffe4b5',.68);
      if(!display)return;
      const fascia=cedar?3.66:3.41;
      box(0,fascia,.25,length+.23,.78,.56,awning);
      box(0,fascia+.46,.46,length+.34,.17,1.13,ice);
      if(cedar)box(0,fascia,.722,3.76,.781,.491,awning);
      panel(0,fascia-.01,cedar?.977:.54,3.63,.72,shop,1.09);
      for(let j=0;j<length*1.72;j++)g.point(...at(j/1.72-length*.5,fascia-.38,.58),white,.044,.81);
    };
  }
}

// A snow-capped compact car. Its longitudinal axis follows the curb.
function parkedCar(g,x,z,across,body){
  const at=(u,y,v)=>[x+(across?v:u),y,z+(across?-u:v)];
  const box=(u,y,v,w,h,d,c,m=0)=>g.box(...at(u,y,v),across?d:w,h,across?w:d,c,m);
  g.block(x,z,across?4.34:1.94,across?1.94:4.34,1.72,.16);
  for(const side of [-1,1]){
    const [mx,,mz]=at(side*.996,1,1.07);
    g.block(mx,mz,across?.16:.24,across?.24:.16,1.13,.07);
  }
  g.shadow(x,z,across?3.3:1.66,across?1.66:3.3);
  box(0,.62,0,1.83,.59,4.2,body);
  box(0,.39,-.03,1.86,.13,4.28,iron);
  box(0,.78,0,1.92,.073,4.12,0x94999f);
  box(0,1.524,-.24,1.64,.094,2.19,body);
  g.drift(...at(0,1.562,-.24),across?1.35:.99,.166,across?.99:1.35);
  g.drift(...at(0,.911,1.71),across?.51:1.04,.12,across?1.04:.51);
  for(const side of [-1,1]){
    const lower=side*1.69-.22,upper=side*1.063-.24;
    g.face(at(-.9,.91,lower),at(.9,.91,lower),at(.8,1.5,upper),at(-.8,1.5,upper),0x354953,0,[0,.57,.53]);
    g.face(at(side*.909,.91,-1.91),at(side*.909,.91,1.47),at(side*.803,1.5,.823),at(side*.803,1.5,-1.303),0x263b51);
    g.rod(at(side*.914,.91,-.19),at(side*.805,1.5,-.19),.041,body,4);
    box(side*.996,1.013,1.07,.24,.119,.16,body);
    box(side*.996,1.097,1.07,.25,.06,.18,ice);
    for(const dir of [-1,1]){
      g.rod(at(.907*dir,.91,lower),at(.8*dir,1.5,upper),.064,body,5);
      g.rod(at(.76*dir,.347,side*1.343),at(.97*dir,.347,side*1.343),.341,0x131824,12);
      g.rod(at(.973*dir,.347,side*1.343),at(.979*dir,.347,side*1.343),.337,0x191c26,12,.001);
      g.rod(at(.981*dir,.347,side*1.343),at(.985*dir,.347,side*1.343),.194,0xa2abb0,8,.001);
      box(.641*dir,.697,side*2.129,.449,.17,.092,side>0?0xb8c5d1:0xb82432,side<0?1:0);
      box(.926*dir,.824,side*.623,.055,.057,.221,0xb4b6b7);
    }
    box(0,.56,side*2.117,.45,.219,.056,white);
    box(0,.744,side*2.12,.756,.107,.054,iron);
    g.drift(...at(.59*side,.01,2.073*side),.63,.228,.563,ice,7);
  }
}

function illuminationWalk(g){
  // A walk-through vault lit in ice blue above warm shop lights.
  const center=98.4;
  for(let i=0;i<10;i++){
    const x=132+i*3.36;
    const arch=t=>[x,2.71+3.09*Math.sin(t),center+3.16*Math.cos(t)];
    for(const side of [-1,1]){
      const z=center+side*3.16;
      const portal=i%3===0;
      g.block(x,z-(portal?side*.04:0),.58,portal?.67:.58,3.05);
      g.box(x,1.386,z,.17,2.772,.17,iron);
      g.box(x,.36,z,.52,.72,.52,slate);
      g.box(x,.764,z,.58,.1,.58,ice);
      for(const y of [.104,.63,2.58])g.box(x,y,z,y>1?.31:.55,.068,y>1?.31:.55,0xb99461);
      // A second, inset rib and brass ties make the portals read as
      // trusses even from the side. Keep the intervening bays open.
      if(portal){
        g.box(x,1.7,z-side*.32,.098,2.054,.106,iron);
        for(const y of [1.04,1.98,2.52])g.box(x,y,z-side*.16,.122,.069,.42,0xc59860);
        g.box(x,1.53,z-side*.15,.141,.71,.26,0xffcf82,1);
        g.glow(x,1.53,z-side*.26,0xffb46a,1.74,.27);
      }
      g.point(x,.965,z,white,.144,1.1);
      g.pool(x,z,2.83,3.53,i%2?'#70cfff':'#ffd280',.63);
      for(let j=0;j<11;j++)g.point(x-.1,.846+.183*j,z,0xb3e4ff,.05,.94);
    }
    for(let j=0;j<24;j++)g.rod(arch(j*tau/48),arch((j+1)*tau/48),.047,slate,4);
    for(let j=0;j<=56;j++){
      const [px,py,pz]=arch(j*tau/112);
      g.point(px-.061,py,pz,i%3?0x6ecbff:white,.077,.94);
      if(i===9||j%7!==0)continue;
      g.rod([px,py,pz],[px+3.36,py,pz],.021,iron,4);
      for(let k=1;k<13;k++)g.point(px+3.36*k/13,py-.038,pz,white,.046,.87);
    }
    if(i%3===0){
      const rib=t=>[x,2.71+2.77*Math.sin(t),center+2.84*Math.cos(t)];
      for(let j=0;j<24;j++){
        const a=j*tau/48,b=(j+1)*tau/48;
        g.rod(rib(a),rib(b),.043,iron,5);
        g.rod(arch(j%2?a:b),rib(j%2?b:a),.025,0xd7af72,4);
      }
      g.rod(rib(Math.PI/2),[x,5.31,center],.019,iron,5);
      snowflake(g,x,4.61,center,.73,true);
    }
  }
}

function lanternSquare(g){
  // The path winds between the two rings of lanterns. Leave four entrances.
  const x=-78,z=-75;
  // Low candle niches carved into the banks along the southern approach.
  // Leave the centre clear all the way to the fountain.
  for(const side of [-1,1])for(let j=0;j<12;j++){
    const pz=z+19.1-j*1.23,px=x+side*(2.54+.44*Math.sin(j*.51)+.32*Math.cos(j+side));
    const h=.45+.15*Math.cos(j*2.6+side),y=h+.08;
    g.drift(px+side*.41,-.12,pz,.99,h+.39,1.16,ice,10);
    g.drift(px,-.06,pz,.67,h+.09,.74,ice,9);
    const cx=px-side*.37;
    g.rod([cx,y-.23,pz],[cx,y,pz],.136,0xff9337,10,.16,1);
    g.rod([cx,y,pz],[cx,y+.015,pz],.16,0xffc569,10,0,1);
    g.rod([cx,y,pz],[cx,y+.116,pz],.041,0xfff8bf,6,0,1);
    g.point(cx,y+.064,pz,0xffbc60,.11,1.12);
    g.glow(cx-side*.12,y+.096,pz,0xff7825,1.66,.55);
    g.pool(cx-side*.36,pz,1.22,1.12,'#ff8f39',.52);
    g.post(px+side*.22,pz,.53,y);
  }
  for(let i=0;i<32;i++){
    const t=tau*i/32,s=Math.sin(t),c=Math.cos(t);
    if(i%8===0)continue;
    snowLantern(g,x+15*s,z+15*c,.48+.38*g.r());
    g.drift(x+16*s,-.08,z+16*c,1.94,.384+.51*g.r(),1.96,ice,9);
    if(i%4===2)fir(g,x+17*s,z+17*c,5.12+g.r()*2.46,i%3?1:0);
  }
  for(const r of [3.06,1.92,.79]){
    const y=(3.1-r)*1.33+.58;
    g.rod([x,0,z],[x,y,z],r*.68,0x557a84,20,r*.76);
    g.rod([x,y-.29,z],[x,y,z],r*.74,slate,20,r);
    g.rod([x,y,z],[x,y+.067,z],r,ice,20,.001);
    for(let j=0;j<36;j++){
      const a=tau*j/36;
      for(let k=0;k<9;k++){
        const u=k/9,rad=r+.94*u;
        g.point(x+rad*Math.sin(a),y+.067+u*(1-2.5*u),z+rad*Math.cos(a),k%2?0xff9035:0xffde92,.049,.76);
      }
    }
  }
  g.pool(x,z,8,8,'#ff9945',.85);
  g.post(x,z,3.06,4.1);
  star(g,x,4.48,z,.71);
  for(const side of [-1,1]){
    bench(g,x+side*9,z-4,side);
    bench(g,x+side*9,z+4,side);
  }
}

// Secondary roads use a shorter lantern on a tapered post.
function laneLight(g,x,z,blue=false){
  g.lamps.push([x,4,z]);
  g.block(x,z,.29,.29,4.45);
  g.box(x,2,z,.135,4,.135,iron);
  g.box(x,.33,z,.29,.66,.29,slate);
  g.box(x,3.62,z,.51,.106,.51,iron);
  g.box(x,3.97,z,.38,.61,.38,blue?0xc0ebff:white,1);
  g.box(x,4.32,z,.62,.112,.62,iron);
  g.drift(x,4.37,z,.397,.185,.397,ice,7);
  g.glow(x,4,z,blue?0x73bfff:0xffb361,6,.32);
  for(const dir of [-1,1])g.point(x,4,z+dir*.21,blue?0x95c9ff:0xffc376,.33,1.31);
  g.pool(x,z,5.53,5.53,blue?'#66bdff':'#ffca81',.7);
  g.drift(x,-.04,z,.59,.33,.52,ice,7);
}

function streetside(g){
  const paint=[0x9a3740,0x395675,0xbac4ca,0x415451,0x6e7479,0x844a4a];
  // Alternating parking bays and light pools leave sight lines through the
  // intersections and several ways to approach a snowbank.
  for(const side of [-1,1]){
    for(const [i,z] of [-174,-145,-84,-63,-31,29,52,84,132,161,181].entries()){
      const verge=t=>streetLine(side<0?'west':'east',t);
      const x=verge(z);
      laneLight(g,x+side*9.4,z,i%4===0);
      laneLight(g,verge(z+5)-side*8.9,z+5);
      if(i%4===1)kiosk(g,verge(z+2.41)+side*10.1,z+2.41);
      if(i%3!==1)parkedCar(g,verge(z-4)+side*(i%2?7.4:-7.4),z-4,false,paint[(i+side+2)%6]);
      else bench(g,x-side*9.95,z-.94,-side);
      const sign=i%2?1:-1;
      g.drift(x+sign*6.5,-.085,z+2.5,1.04,.41+g.r()*.34,3.52,ice,9);
    }
    for(const [row,name] of ['chapel','crossing','quay'].entries()){
      const lane=x=>streetLine(name,x);
      for(const [i,u] of [28,53,78,98,141,166,188].entries()){
        if(row===1&&u<98)continue;
        const x=side*u,z=lane(x);
        if(row!==2||side<0||u<126||u>166){
          const northGap=row===0&&(x===-53||x===-188)?7.25:9.84;
          laneLight(g,x,z-northGap,row===0);
          g.drift(x+2.92,-.09,lane(x+2.92)-7.38,3.98,.393+.42*g.r(),.864,ice,8);
        }
        laneLight(g,x-4,lane(x-4)+(row===0&&x===53?7.2:9.54));
        if(i%2===0)parkedCar(g,x+2.08,lane(x+2.08)+7.68,true,paint[(i+row+1)%6]);
        if(i%3===2)g.drift(x,0,z+9.91,2.04,.82,.91,ice,8);
      }
    }
    for(let j=0;j<6;j++){
      const z=82+j*19.7;
      if(Math.abs(z-108)<10)continue;
      const x=streetLine('south',z)+side*10.4;
      laneLight(g,x,z);
      if(j%2===0){
        const bay=z-3,x=streetLine('south',bay)+side*8;
        if(Math.abs(bay-streetLine('quay',x))>7)parkedCar(g,x,bay,false,paint[j]);
      }
      else fir(g,streetLine('south',z-4)+side*9.5,z-4,5.3+g.r()*1.9,1);
    }
    for(const u of [64,72,86])parkedCar(g,u*side,streetLine('crossing',u*side)+8.01,true,paint[(u+side)%6]);
    for(const z of [-56,-89])parkedCar(g,side*22.94,z,false,paint[(side-z)%6]);
  }
}

// The glass centre gives way to hotel blocks, a lantern garden, a covered
// arcade, and small houses. Space between parcels forms walkable alleys.
function neighbourhoods(g){
  for(const side of [-1,1]){
    const lot=(u,z,w,d,levels,shop=0,roof=false)=>{
      const outer=streetLine(side<0?'west':'east',z)-119*side;
      let x=u*side;
      if(u>=140){
        x+=outer*(u>170?.51:.93);
        z+=3.8*Math.sin(x*.11+z*.065);
        if(u===145&&side<0&&z>124&&z<145)z=137;
        if(u===145&&side>0){
          if(z>70&&z<88)z=76;
          if(z>124&&z<145)z=140;
          if(z< -70&&z> -85)z=-74;
        }
      }else if(z>120){
        if(u===36&&z<150){x=side*40;w=23}
        else x+=u<55?streetLine('south',z)*.86:outer*.62;
        z+=u===18?0:z<150?(streetLine('quay',x)-108)*.78:4.4*Math.cos(x*.081);
      }else if(u>=98&&z!==79)x+=outer*.57;
      snowBlock(g,x,z,w,d,levels,shop,roof);
    };
    lot(100,36,13,24,4,7);
    lot(73,74,31,30,side<0?5:9,side<0?4:5);
    lot(101,79,11,25,2,6,true);
    if(side>0){
      lot(69,-74,19,28,6,5);
      lot(94,-79,22,24,3,7,true);
      lot(103,-36,9,23,3,6);
    }else{
      lot(103,-36,9,22,3,4);
      lot(103,-73,9,31,2,5,true);
    }
    // Leave a gap between the chapel grounds and the steeper north roofs.
    for(let j=0;j<3;j++){
      const x=36+j*30;
      if(j>0)lot(x,-132,19,21,j+1,4+j,true);
      lot(x,-174+g.r()*5,19+g.r()*5,24,1+j,0,true);
      lot(x,136+g.r()*3,25,21,1+j%2,5+j,true);
      lot(x,174,21,18,1+Math.floor(g.r()*3),0,true);
    }
    for(const z of [134,154,175]){
      lot(18,z,9,16,1,z===154?0:4,true);
      g.drift(streetLine('south',z)*.86+side*12.9,0,z-5,.86,.45,2.2,ice,9);
    }
    // Low cedar houses to the east, taller glass-and-brick hotels west.
    for(const [i,z] of [-176,-133,-77,-35,35,78,136,175].entries()){
      const low=side>0||i===0||i===7;
      const roof=low&&i!==5;
      const floors=low?1+Math.floor(g.r()*3):4+Math.floor(g.r()*6);
      const shop=i===0||i===7?0:4+(i+1)%4;
      lot(145,z,23,26+g.r()*4,floors,shop,roof);
      lot(184+g.r()*2,z-1,23+g.r()*5,21+g.r()*9,low?1+i%2:3+i%4,shop&&4+i%4,low);
      const lx=side*(162+g.r()*6)+(streetLine(side<0?'west':'east',z)-119*side)*.7;
      laneLight(g,lx,z+3.6,side<0);
      if(i%2===0){
        g.drift(lx,-.16,z-4,1.76,.9,2.43,ice,10);
        fir(g,lx,z-4,6.37+g.r()*2.36,i===4?1:0);
      }else if(i!==5){
        bench(g,lx,z-2.39,side);
      }
    }
  }
  // A narrow string-lit lane runs behind the south shop fronts.
  for(let j=0;j<7;j++){
    const x=-92+j*31;
    if(Math.abs(x)<10)continue;
    const path=u=>156.5+2.2*Math.sin(u*.066);
    laneLight(g,x,path(x));
    if(j!==2&&j<6)cable(g,[x,4.31,path(x)],[x+31,4.31,path(x+31)],.66,51,j,true);
  }
}

// Staggered rooftops and birch silhouettes across the snow beyond the last
// playable block. Street axes carry on into the mist through gaps in the row.
function outskirts(g){
  for(let edge=0;edge<4;edge++){
    const across=edge%2===0,sign=edge<2?-1:1;
    const at=(u,y,v)=>across?[u,y,(v+(edge===0?70:0))*sign]:[v*sign,y,u];
    const box=(u,y,v,w,h,d,c)=>g.box(...at(u,y,v),across?w:d,h,across?d:w,c);
    for(let j=-11;j<=11;j++){
      const u=j*20+g.r()*3,near=214+g.r()*7;
      const axis=across?119:sign>0?108:104;
      if(across&&sign>0&&Math.abs(u)<61)continue;
      if(Math.abs(u)<11||Math.abs(Math.abs(u)-axis)<13)continue;
      const h=7+g.r()*18;
      box(u,h*.5,near+7,17,h,14,slate,wallFinish.stone);
      box(u,h+.11,near+7,17.56,.28,14.61,ice);
      // Set the bands in the masonry between the rows of lit windows.
      for(let f=0;f<Math.floor(h/3.14);f++)
        box(u,3.14+f*3.14,near-.084,17.2,.095,.19,f%2?0x536b80:0x445a70);
      for(const edge of [-1,1])
        box(u+edge*8.18,h*.5,near-.09,.2,h-.62,.2,0x34495f);
      box(u,.55,near-.11,17.38,.72,.25,0x536878);
      box(u,.93,near-.14,17.52,.08,.31,ice);
      for(let i=-2;i<=2;i++){
        for(let f=0;f<(h-2.3)/3.14;f++){
          const [x,y,z]=at(u+i*3.23,1.9+3.14*f,near-.061);
          const dir=across?-sign:sign;
          const room=f&&h>=14?upperRoom(across?u:x,across?z:u,f,2+dir*i,5,3.23):null;
          g.panel(x,y,z,across?dir*2.18:2.18,1.71,g.r()<.55?1:0,across?0:-sign,.77,0,0,room);
        }
      }
      const [x,,z]=at(u,0,near-3);
      g.drift(x,-.16,z,across?8:2.4,.95+g.r()*.52,across?2.4:8,ice,8);
    }
    // Let the roads continue past the walking limit, with receding
    // streetlights, staggered stands of firs and low wooded ridges.
    for(const axis of (across?[-119,0,119]:[-104,0,108])){
      if(across&&axis===0)continue;
      for(let i=0;i<8;i++)for(const dir of [-1,1]){
        const v=204+i*13.4,u=axis+dir*6.65;
        box(u,2.44,v,.105,4.88,.105,slate);
        g.point(...at(u,4.8,v),i%3?white:0x84baff,.45,1.16);
        g.glow(...at(u,4.8,v),0xffb15c,6,.18);
      }
    }
    for(let row=0;row<2;row++){
      const v=259+row*30;
      let last;
      for(let j=-282;j<=282;j++){
        const u=j*1.11;
        const y=3+row*6+2.2*Math.cos(u*.069+edge)+1.4*Math.sin(u*.13)+g.r()*.7;
        const top=at(u,y,v);
        if(last)g.face(last,top,at(u,-1,v),at(u-1.11,-1,v),0x435b76);
        last=top;
        const h=1.5+g.r()*4.9;
        for(let k=0;k<4;k++){
          const r=h*(.255-.039*k),b=y-.59+k*h*.187;
          g.face(at(u-r,b,v),at(u+r,b,v),at(u,b+h*.51,v),null,0x2f445c);
        }
      }
    }
  }
}

const promenade=[[-208,-235],[-162,-222],[-112,-220],[-83,-227],[-47,-224],
  [-12,-226],[14,-226],[66,-217],[88,-218],[159,-236],[207,-230]];
const promenadeBends=streetBends(promenade);
function northLane(x){
  return followBends(promenade[0][1],promenadeBends,x);
}

function northernWalk(g){
  // Both rows follow the bend, with a break for each through road.
  for(const [i,x] of [-185,-158,-137,-98,-72,-45,-22,23,49,75,98,139,164,188].entries()){
    const z=northLane(x),width=15+(i%3)*1.65;
    snowBlock(g,x,z-20-i%3,width,16,1+i%3,4+i%4,true);
    if(Math.abs(x)>32&&Math.abs(x+119)>25)
      snowBlock(g,x+2,z+19,width-2,14,1+i%2,4+(i+1)%4,true);
    const side=i%2?1:-1;
    bench(g,x-5,z+side*7,side);
  }
  const ctx=g.ground;
  for(let x=-202;x<=202;x+=1.5){
    const z=northLane(x);
    ctx.save();ctx.translate(x,z);ctx.rotate(Math.atan(northLane(x+.5)-northLane(x-.5)));
    ctx.fillStyle='#8499b5';ctx.fillRect(-1.12,-4.86,2.24,9.72);
    ctx.fillStyle='#adbdd0';ctx.fillRect(-1.12,-4.44,2.24,8.88);
    ctx.fillStyle='#c9d6e4';ctx.fillRect(-1.12,-3.17,2.24,6.34);
    ctx.restore();
  }
  for(let i=-16;i<=16;i++){
    const x=i*12,z=northLane(x);
    if(Math.abs(Math.abs(x)-119)<8||Math.abs(x)<14)continue;
    for(const s of [-1,1]){
      laneLight(g,x,z+s*5.6,i%3===0);
      snowLantern(g,x+3,northLane(x+3)+s*5.33,.53);
      if((i+s)%3===0)fir(g,x+6,northLane(x+6)+s*8.2,5.4,1);
    }
    if(i%2===0){
      cable(g,[x,4.42,z-5.6],[x,4.42,z+5.6],.76,29,i,true,true);
      star(g,x,3.28,z,.36);
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<9;j++){
      const x=s*(15+2.45*Math.sin(j*.66)),z=-152-j*7.8;
      if(j%2)laneLight(g,x,z);
      else snowLantern(g,x,z,.78);
      g.pool(x-s*2,z,3.2,6,'#95a8c9',.48);
    }
    for(let j=0;j<7;j++){
      const x=s*(5.3+2.01*j),z=-127-j*2.49;
      snowLantern(g,x,z,.48+j*.045);
      g.pool(x,z,1.6,2.3,'#ffc583',.58);
    }
    for(let i=0;i<7;i++){
      const a=i*Math.PI/6,x=s*(10+3*Math.sin(a)),z=-226-15*Math.cos(a);
      if(i===3)continue;
      if(i%2)bench(g,x,z,s);
      else fir(g,x,z,7.4+i*.53,1);
    }
    for(let j=0;j<6;j++)laneLight(g,s*6.7,-242-5.6*j,j%2);
  }
  fir(g,0,-251,17.4,3);
  for(let i=0;i<18;i++){
    const a=i*tau/18;
    snowLantern(g,6.7*Math.cos(a),-251+6.7*Math.sin(a),.62);
  }
  // Hang the stars on either side of the sightline to the tree. Each
  // chain starts on the same parabola as the wire carrying the lights.
  const z=-211,span=6.6;
  cable(g,[-span,6.5,z],[span,6.5,z],1.28,55,4,true,true);
  for(const side of [-1,1]){
    const x=side*span,brass=0xc39559;
    g.block(x,z,.93,.93,6.73);
    g.box(x,3.31,z,.31,6.62,.31,iron);
    g.box(x,.57,z,.84,1.14,.84,slate);
    for(const y of [.14,1.05])g.box(x,y,z,.93,.115,.93,iron);
    g.box(x,1.16,z,.96,.11,.96,ice);
    for(const y of [1.36,4.93,6.5])g.box(x,y,z,.43,.14,.43,brass);
    g.rod([x,4.91,z],[x-side*1.19,6.08,z],.058,brass,6);
    for(const y of [2.17,3.09])g.box(x,y,z,.69,.12,.69,iron);
    g.box(x,2.63,z,.49,.82,.49,0xffdd96,1);
    for(const a of [-.25,.25])for(const b of [-.25,.25])g.box(x+a,2.63,z+b,.052,.85,.052,brass);
    g.box(x,3.19,z,.73,.091,.73,ice);
    g.glow(x,2.58,z+.36,0xffad55,4,.34);
    g.pool(x,z,4.3,5.4,'#ffc47b',.78);
    g.drift(x,0,z,.89,.38,.93,ice,9);
    for(const [u,r,y] of [[2.36,.53,4.16],[4.48,.32,4.82]]){
      g.rod([side*u,5.22+1.28*(u/span)**2,z],[side*u,y+r,z],.018,brass,5);
      star(g,side*u,y,z,r);
    }
  }
}

function outerDistricts(g){
  illuminationWalk(g);
  lanternSquare(g);
  neighbourhoods(g);
  streetside(g);
  outskirts(g);
  northernWalk(Object.assign(Object.create(g),{r:randomSource(790)}));
  harbour(Object.assign(Object.create(g),{r:randomSource(429)}));
}

// South quay. Keep the line of sight from the end of the main street open.
// Water reflections and the solid quay use the same anchors in metres.
const harbourLayout={treeX:12,treeZ:232,pierZ:226,west:-21,east:37,wharfZ:235};
function quayBench(g,x,z){
  const bronze=0xba8949,wood=0xa05c35,pair=g.seats.length;
  // The long axis is parallel to the railing. Each end can be the
  // pillow, with the other half reserved only when someone lies down.
  for(const s of [-1,1])g.seats.push({
    id:g.seats.length,x:x+s*.5,z:z+.12,yaw:Math.PI,seaward:true,
    bed:{x:x+s*.6,z:z+.035,yaw:-s*Math.PI/2,support:.534,other:pair+(s<0?1:0)}
  });
  g.block(x,z-.046,2.72,.92,1.16,.065);
  g.shadow(x,z,2.47,1.09);
  for(const s of [-1,1]){
    const u=x+1.226*s;
    for(const v of [-.255,.255]){
      g.box(u,.048,z+v,.195,.096,.202,slate);
      g.rod([u,.065,z+v],[u,.469,z+v*.78],.066,iron,7,.049);
    }
    g.box(u,.419,z,.114,.077,.721,iron);
    g.rod([u,.43,z-.27],[u,1.136,z-.47],.055,iron,6);
    const arc=t=>[u,.469+.266*Math.sin(t),z+.331*Math.cos(t)];
    for(let i=0;i<10;i++)g.rod(arc(i*Math.PI/10),arc((i+1)*Math.PI/10),.038,iron,6);
    g.box(u,.75,z,.131,.064,.476,wood);
    g.drift(u,.777,z,.078,.044,.244,ice,7);
    g.drift(u,.003,z-.107,.323,.173,.514,ice,8);
  }
  for(let j=0;j<5;j++){
    g.box(x,.493,z+.30-j*.15,2.67,.082,.137,j%2?wood:0x884429);
    if(j>=3)continue;
    const y=.694+j*.168,v=z-.292-j*.049;
    g.box(x,y,v,2.69,.146,.101,j===1?0x884429:wood);
    for(const s of [-1,1])g.box(x+s*1.225,y,v+.053,.037,.037,.012,bronze);
  }
  g.box(x,1.132,z-.418,2.714,.074,.149,ice);
  g.drift(x-.31,.53,z-.275,.927,.047,.088,ice,9);
  g.drift(x+.81,.53,z-.234,.457,.071,.121,ice,7);
}

function quayRail(g){
  const bronze=0xd39b56;
  g.box(0,.16,192.4,108,.32,1.2,iron);
  g.box(0,.35,192.4,108,.13,1.24,ice);
  g.block(0,192.26,108,.46,1.12);
  for(let i=-13;i<=13;i++){
    const x=i*4;
    g.box(x,.73,192.1,.212,.72,.212,iron);
    g.box(x,.469,192.1,.317,.127,.317,slate);
    for(const y of [.557,1.057])g.box(x,y,192.1,.25,.046,.25,bronze);
    g.box(x,1.105,192.1,.277,.058,.277,iron);
    g.box(x,1.159,192.1,.301,.055,.301,ice);
    if(i%3===0){
      g.box(x,.855,191.984,.158,.262,.07,white,1);
      g.box(x,.858,191.941,.018,.282,.019,iron);
      g.point(x,.92,191.87,0xffbd69,.114,.89);
      g.pool(x,191,2,3,'#ffc486',.61);
    }
    if(i%2===0)g.drift(x,.005,191.79,.83,.244,.44,ice,8);
    if(i===13)continue;
    const u=x+2;
    g.box(u,.986,192.1,3.84,.088,.103,0x7a472d);
    g.box(u,1.049,192.1,3.83,.038,.114,ice);
    g.rod([x,.568,192.1],[x+4,.568,192.1],.033,iron,6);
    for(const j of [-1,0,1])g.box(u+j,.687,192.1,.052,.555,.052,iron);
    if(Math.abs(u)<20){
      for(const s of [-1,1]){
        g.rod([u+s*.98,.578,192.1],[u+s*1.92,.953,192.1],.019,slate,4);
        g.rod([u+s*.98,.953,192.1],[u+s*1.92,.578,192.1],.019,slate,4);
      }
    }
    if(![14,38].includes(Math.abs(u)))continue;
    // Lifebuoy with four reflective bands, mounting hooks and grab line.
    const ring=(a,r,z)=>[u+Math.sin(a)*r,.881+Math.cos(a)*r,z];
    for(const s of [-1,1])g.box(u+.21*s,1.037,192.006,.045,.197,.221,bronze);
    for(let j=0;j<32;j++){
      const a=j*tau/32,b=a+tau/32;
      g.rod(ring(a,.313,191.923),ring(b,.313,191.923),.079,j%8<2?0xffefbf:0xeb4721,8);
      const line=k=>ring(k*tau/32,.39+.051*Math.sin((k%8)*Math.PI/8),191.92);
      g.rod(line(j),line(j+1),.012,0xf0c485,4);
    }
  }
}
// The loading fronts face either across the channel (±X) or back towards
// the promenade (−Z). Keep the joinery in metres along each wall.
function quayGable(g,x,z,nx,half,h,rise,paint,vertical){
  const normal=[nx,0,nx?0:-1];
  const at=(u,y,d)=>[x+(nx?nx*d:u),y,z+(nx?u:-d)];
  const trim=(u,y,d,w,t,b,c)=>g.box(...at(u,y,d),nx?b:w,t,nx?w:b,c);
  // Thin boards and glazing bars are backed by the wall or glass.
  // Reserve solid profiles for parts that project beyond their edges.
  const facing=(u,y,d,w,t,c)=>{
    const l=u-w/2,r=u+w/2,b=y-t/2,a=y+t/2;
    g.face(at(l,b,d),at(r,b,d),at(r,a,d),at(l,a,d),c,0,normal);
  };
  const rng=randomSource(Math.round((x+60)*97+z*331));
  const beam=vertical?0x59332c:0x493033;
  // One face per board. The darker shell shows in the rebates. Cut the
  // boards to the roof pitch so the grain continues past the tie beam.
  g.face(at(-half,h,0),at(half,h,0),at(0,h+rise,0),null,beam,0,normal);
  const board=(a,b,c,d)=>g.face(a,b,c,d,tone(paint,.87+.24*rng()),0,normal);
  const base=nx?1.14:1.29;
  if(vertical){
    const step=half/12;
    const top=u=>h+rise*(1-Math.abs(u)/half);
    for(let i=-12;i<12;i++){
      const l=i*step+.012,r=(i+1)*step-.012;
      board(at(l,base,.039),at(r,base,.039),at(r,top(r),.039),at(l,top(l),.039));
    }
  }else{
    const rows=Math.round((h-base)/.32);
    for(let i=-rows;i<9;i++){
      const step=i<0?(h-base)/rows:rise/9,y=h+i*step;
      const a=half*(1-Math.max(i,0)/9),b=half*(1-Math.max(i+1,0)/9);
      board(at(-a,y,.047),at(a,y,.047),at(b,y+step-.024,.023),i===8?null:at(-b,y+step-.024,.023));
    }
  }
  // A low, salt-darkened stone course either side of the loading door.
  const gap=nx?1.12:1.39;
  for(const s of [-1,1]){
    const span=half-gap;
    facing(s*(gap+span/2),base+.2,.137,span,.4,slate);
    for(let i=0;i<4;i++){
      const u=s*(gap+span*(i+.5)/4);
      const block=(a,y)=>at(u+a*(span/8-.019),base+y,.16);
      g.face(block(-1,.02),block(1,.02),block(1,.388),block(-1,.388),
        tone(0x92827a,.79+.29*rng()),0,normal);
    }
    // Close the light leak between the sloping roof and the end boards.
    g.face(at(0,h+rise-.08,.019),at(s*half,h-.09,.019),at(s*half,h+.23,.019),
      at(0,h+rise+.1,.019),beam,0,normal);
    // The exposed diagonal struts meet the tie beam under the eaves.
    g.rod(at(s*(half-.94),h-.04,.125),at(s*1.09,h+rise*(1-1.09/half)-.1,.125),.109,beam,4);
  }
  return {trim,facing};
}

// Only the two end warehouses expose their long brick elevation to the
// promenade. The other bays stand less than half a metre apart.
function quayBrickWall(g,x,z,h,side){
  const rng=randomSource(side<0?491:631);
  const box=(u,y,d,w,t,b,c,m)=>g.box(x+u,y,z-d,w,t,b,c,m);
  const pt=(u,y,d)=>[x+u,y,z-d];
  const normal=[0,0,-1],cap=0xc89a76,lintel=0x87483a;
  const tile=(l,r,y,t,d,color,mode=0)=>g.face(pt(l,y,d),pt(r,y,d),pt(r,t,d),pt(l,t,d),color,mode,normal);
  // Running bond with a recessed mortar bed. The plinth has much larger
  // blocks and a slightly proud coping to catch the snow.
  function courses(base,rows,width,height,d,color){
    for(let row=0;row<rows;row++){
      const y=base+row*height;
      for(let i=-6.4-(row%2)*width/2;i<6.39;i+=width){
        const l=Math.max(-6.4,i)+.012,r=Math.min(6.4,i+width)-.012;
        tile(l,r,y,y+height-.021,d,tone(color,.83+.31*rng()));
      }
    }
  }
  box(0,1.53,.048,12.8,.82,.15,slate);
  courses(1.17,2,1.28,.39,.141,0x938989);
  courses(1.95,24,.64,.25,.032,side<0?0xaf5b43:0x995648);
  for(const y of [4.42,h-.23]){
    box(0,y,.094,12.99,.23,.29,lintel);
    box(0,y+.138,.133,13.07,.078,.32,cap);
  }
  box(0,h+.006,.168,13.28,.161,.4,iron);
  box(0,h+.12,.193,13.39,.108,.441,ice);
  for(let i=-2;i<=2;i++){
    const u=i*3.105;
    box(u,(h+1.12)/2,.081,.355,h-1.1,.27,lintel);
    for(const y of [1.55,4.41,h-.27])box(u,y,.144,.47,y<2?.81:.24,.286,y<2?slate:cap);
  }
  for(let i=0;i<4;i++){
    const u=(i-1.5)*3.105;
    const door=i===(side<0?1:2);
    if(!door){
      box(u,1.94,.146,2.84,.092,.187,cap);
      box(u,2.011,.166,2.79,.064,.21,ice);
    }
    for(const upper of [false,true]){
      if(!upper&&door)continue;
      const bottom=upper?5.07:2.37,top=upper?6.68:3.89;
      const y=(bottom+top)/2;
      const lit=(i+(upper?1:0)+(side<0?0:1))%3===0;
      // Inset iron casements. Opaque panes across the water don't take
      // over the planar reflection used by walkable shop windows.
      tile(u-.825,u+.825,bottom-.06,top+.06,.108,iron);
      for(let k=-1;k<=1;k++){
        for(let j=0;j<2;j++){
          const glow=lit?(j?0xe7ac6a:0xab623d):j?0x425366:0x2a394c;
          const center=u+k*.488;
          tile(center-.216,center+.216,(j?y:bottom)+.032,(j?top:y)-.032,.126,tone(glow,.84+.15*rng()),1);
        }
      }
      for(const s of [-1,1])box(u+s*.824,y,.128,.159,top-bottom+.08,.205,lintel);
      box(u,bottom-.107,.151,1.98,.188,.32,cap);
      box(u,bottom+.015,.196,1.99,.068,.339,ice);
      if(upper){
        const curve=(k,r,d)=>pt(u+Math.cos(k*Math.PI/11)*r,top+Math.sin(k*Math.PI/11)*r,d);
        for(let k=0;k<11;k++){
          const radius=k===5?1.06:.965;
          g.face(curve(k,.76,.118),curve(k+1,.76,.118),pt(u,top,.118),null,
            lit?0xb87346:0x34475c,1,normal);
          g.face(curve(k,.76,.23),curve(k+1,.76,.23),curve(k+1,radius,.23),curve(k,radius,.23),
            k===5?cap:k%2?0xa55741:0xbd7050,0,normal);
          g.face(curve(k,.76,.23),curve(k+1,.76,.23),curve(k+1,.76,.087),curve(k,.76,.087),iron);
          g.face(curve(k,radius,.23),curve(k+1,radius,.23),curve(k+1,radius,.02),curve(k,radius,.02),lintel);
        }
        for(let k=1;k<6;k++){
          const a=11*k/6;
          g.face(pt(u-.029,top,.143),curve(a+.131,.762,.143),curve(a-.131,.762,.143),pt(u+.029,top,.143),iron,0,normal);
        }
        box(u,top,.143,1.54,.076,.062,iron);
      }else box(u,top+.13,.124,1.96,.245,.256,cap);
    }
    if(!door)continue;
    const wood=side<0?0x336263:0x764032;
    box(u,2.655,.098,2.48,2.99,.205,iron);
    for(let j=0;j<12;j++){
      const center=u+(j-5.5)*.18;
      tile(center-.083,center+.083,1.204,4.084,.246,tone(wood,.86+.27*rng()));
    }
    for(const s of [-1,1]){
      box(u+s*1.17,2.64,.234,.18,2.97,.315,cap);
      for(const y of [1.51,3.74])box(u+s*.55,y,.29,1.09,.126,.1,wood);
      g.rod(pt(u+s*.12,1.52,.289),pt(u+s*1.03,3.74,.289),.08,wood,4);
      box(u+s*.131,2.45,.332,.046,.347,.073,0xe4b678);
      g.rod(pt(u+s*1.16,3.66,.28),pt(u+s*1.16,4.14,.75),.061,iron,5);
    }
    box(u,4.14,.427,3.01,.185,.853,iron);
    box(u,4.29,.446,3.08,.134,.894,ice);
    box(u,4.01,.564,1.32,.066,.186,white,1);
    g.glow(x+u,3.89,z-.69,0xff974f,3.21,.31);
  }
}

function harbour(g){
  const {treeX,treeZ,pierZ,west,east,wharfZ}=harbourLayout;
  g.face([-54,.035,193],[54,.035,193],[54,.035,236],[-54,.035,236],0x172943,-4,[0,1,0]);
  quayRail(g);
  for(const s of [-1,1]){
    quayBench(g,s*9.6,187.7);
    laneLight(g,s*11.74,187.39);
    g.drift(s*12.61,-.066,187.37,1.74,.45,.637,ice,9);
  }
  // Two masonry slips follow the water back towards the far quay. The
  // projecting gables overlap in perspective, leaving an open channel.
  for(const side of [-1,1]){
    const bank=side<0?west:east;
    g.box(bank+side*7,.49,217,14,1,36,0x362a31);
    g.box(bank+side*7,1.06,217,14.2,.21,36,ice);
    for(let j=0;j<4;j++){
      const px=bank+side*7.65,pz=204+j*8.45,h=7.53+.51*Math.cos(j*4.8),w=4.02;
      const wall=px-side*6.4,face=wall-side*.1,roof=h+2.84;
      const paint=[0x9e4936,0x854037,0x995239,0x733835][side<0?j:3-j];
      g.box(px,(h+1)/2,pz,12.8,h-1,2*w,tone(paint,.61));
      const {trim,facing}=quayGable(g,wall,pz,-side,w,h,roof-h,paint,j%2===0);
      if(!j)quayBrickWall(g,px,pz-w,h,side);
      for(const dir of [-1,1]){
        const edge=pz+dir*(w+.18);
        g.face([face,roof+.18,pz],[face,h+.16,edge],[px+side*6.7,h+.16,edge],[px+side*6.7,roof+.18,pz],ice,0,[0,.82,dir*.56]);
        g.rod([face,roof,pz],[face,h,edge],.133,0x4a2620,5);
        trim(dir*3.69,(h+1.15)/2,.1,.38,h-1.11,.42,0x592724);
        for(const y of [1.74,4.52,h-.15])trim(dir*3.69,y,.145,.48,.22,.427,0xb38563);
        for(let i=0;i<22;i++)g.point(face-side*.17,roof-.14-i*.126,pz+dir*i*.19,0xffab44,.067,1.18);
      }
      for(const y of [4.52,h-.11])trim(0,y,.1,8.12,.17,.32,0xb67048);
      for(const dir of [-1,1]){
        trim(dir*2.56,1.76,.1,3,.17,.32,0xb67048);
        trim(dir*2.56,4.655,.218,2.91,.099,.275,ice);
        trim(dir*2.597,1.891,.186,2.84,.096,.21,ice);
      }
      // Recessed round vents with brick voussoirs and a timber king post.
      const vent=(a,r)=>[face-side*.09,h+1.06+Math.sin(a)*r,pz+Math.cos(a)*r];
      for(let i=0;i<18;i++){
        const a=tau*i/18,b=a+tau/18;
        g.face(vent(a,.51),vent(b,.51),vent(a,0),null,0xffbc6c,1);
        g.face(vent(a,.51),vent(b,.51),vent(b,.73),vent(a,.73),i%2?0xe29f65:0xb1744b,0,[-side,0,0]);
      }
      for(let i=-1;i<=1;i++)g.box(face-side*.145,h+1.06+i*.24,pz,.07,.052,i?.88:1.05,iron);
      g.box(face,h+2.21,pz,.38,.93,.28,0x57292b);
      // A short hoist projects from the working lofts. The pulley and
      // brace are visible in profile from the railing.
      if(j%2){
        trim(0,h-.11,.75,.24,.242,1.68,0x49312d);
        trim(0,h+.044,.78,.263,.083,1.64,ice);
        g.rod([wall-side*.22,h-.91,pz],[wall-side*1.08,h-.19,pz],.073,iron,5);
        const tip=wall-side*1.354;
        g.rod([tip,h-.267,pz-.102],[tip,h-.267,pz+.102],.166,0xad7d54,8);
        for(const dir of [-1,1])g.rod([tip,h-.267,pz+dir*.102],[tip,h-.267,pz+dir*.141],.166,iron,8,0);
        g.rod([tip-side*.15,h-.267,pz],[tip-side*.15,h-1.29,pz],.027,iron,4);
        g.box(tip-side*.15,h-1.29,pz,.137,.207,.113,0xb69265);
      }
      for(let k=-1;k<=1;k++)for(const y of [3.28,5.97]){
        const z=pz+k*2.36;
        if(!k&&y<4){
          // Double sliding doors behind a proud stone surround and track.
          g.box(face-side*.033,2.78,z,.08,3.19,2.12,0x251c24);
          for(let n=0;n<10;n++)facing((n-4.5)*.192,2.725,.233,.18,3.03,n%2?0x694033:0x58312a);
          for(const s of [-1,1]){
            g.box(face-side*.16,2.76,z+s*1.055,.47,3.23,.187,0xb37458);
            g.rod([face-side*.182,1.28,z+s*.08],[face-side*.182,4.19,z+s*.91],.065,0x2f2430,4);
            g.box(face-side*.21,2.48,z+s*.118,.067,.39,.056,0xe4b578);
          }
          g.box(face-side*.17,4.39,z,.57,.204,2.84,iron);
          g.box(face-side*.27,4.509,z,.68,.094,2.93,ice);
          g.box(face-side*.4,4.264,z,.059,.048,1.75,white,1);
          continue;
        }
        const shuttered=(j+side+k+(y>4?2:0))%4===0||(!k&&j===1);
        const warm=j%2===0||y<4;
        // The frame sits behind the glass. A separate head and sill
        // project far enough to read in the oblique view down the channel.
        facing(k*2.36,y,.118,1.66,2.02,0x432829);
        trim(k*2.36,y+.993,.166,1.83,.155,.283,j%2?0xc4946d:0x98533b);
        trim(k*2.36,y-1.009,.174,1.81,.185,.331,0x80655c);
        trim(k*2.36,y-.881,.229,1.82,.091,.339,ice);
        g.panel(face-side*.06,y,z,1.43,1.82,shuttered?0:warm?1:2,-side,shuttered?.64:warm?.96:.78);
        facing(k*2.36,y,.191,.073,1.8,iron);
        facing(k*2.36,y+.32,.21,1.44,.068,iron);
        if(shuttered){
          const u=k*2.36+(k||side)*.405;
          trim(u,y,.29,.644,1.63,.091,j%2?0x366060:0x804236);
          for(const t of [-.59,.59])facing(u,y+t,.357,.642,.081,0x292832);
        }
      }
      g.glow(face-side*.5,4,pz,0xff642a,7.6,.37);
      g.box(bank-side*.19,.67,pz,.26,.24,8.48,0x473032);
      for(let n=-3;n<=3;n++)g.box(bank-side*.035,.29,pz+n*1.18,.19,.51,1.14,n%2?0x4b4351:0x625359);
      for(const dir of [-1,1]){
        const z=pz+dir*2.1;
        g.rod([bank-side*.37,0,z],[bank-side*.37,1.81,z],.19,0x403035,8);
        g.drift(bank-side*.37,1.8,z,.25,.127,.25,ice,6);
        g.point(bank-side*.61,1.29,z,0xff922c,.13,.91);
        for(const y of [.43,.77,1.52])g.rod([bank-side*.37,y,z],[bank-side*.37,y+.086,z],.215,iron,8);
        // Tyre fenders are hung from the beam, just above the water.
        const u=bank-side*.42,v=z+dir*.82;
        const tyre=t=>[u,.55+.344*Math.cos(t),v+.344*Math.sin(t)];
        for(let i=0;i<12;i++)g.rod(tyre(i*tau/12),tyre((i+1)*tau/12),.119,0x1d202d,5);
        for(const s of [-1,1])g.rod([u,.82,v+s*.213],[bank-side*.077,1.17,v+s*.32],.027,0xc39c6c,4);
      }
    }
  }
  g.box(0,.58,wharfZ+3,111,1.2,7,0x303346);
  g.box(0,1.23,wharfZ+3,111,.18,7.2,ice);
  g.box(treeX,.64,pierZ+5,14,1.3,10,iron);
  g.box(treeX,1.32,pierZ+5,14.1,.21,10,ice);
  for(let j=-5;j<=5;j++){
    g.box(treeX+j*1.32,.79,pierZ-.12,.24,1.59,.35,0x533424);
    g.box(treeX+j*1.32,1.365,pierZ-.12,.283,.134,.386,0x966945);
    g.box(treeX+j*1.32,1.622,pierZ-.12,.318,.091,.413,ice);
    g.point(treeX+j*1.32,1.56,pierZ-.39,0xffb23e,.16,1.21);
  }
  // Slim ship masts and rigging in the gap between the wharves.
  for(const [x,z,h,tug] of [[-2.4,223,10.4,false],[-10.6,221.7,8.1,true]]){
    // A raked bow, clinker planking, gunwale and a low deck rail.
    const hull=(i,y)=>[x+i*(2.54+.41*y),y,z-1.45*(1-.8*i**4)*(.61+.2*y)];
    for(let j=-5;j<5;j++){
      const u=j/5,v=(j+1)/5;
      for(const s of [-1,1]){
        const pt=(i,y)=>{const a=hull(i,y);a[2]=z+s*(a[2]-z);return a};
        for(let k=0;k<5;k++){
          const y=k*.39;
          g.face(pt(u,y),pt(v,y),pt(v,y+.39),pt(u,y+.39),[0x68212c,0x81312a,0x242438,0x32364c,0xf5d99b][k]);
        }
        g.rod(pt(u,1.96),pt(v,1.96),.065,ice,5);
        const rail=i=>{const p=pt(i,1.96);p[1]+= .47;return p};
        g.rod(pt(u,1.96),rail(u),.026,iron,4);
        g.rod(rail(u),rail(v),.028,ice,4);
      }
      const far=i=>{const a=hull(i,1.95);a[2]=2*z-a[2];return a};
      g.face(hull(u,1.95),hull(v,1.95),far(v),far(u),ice,0,[0,1,0]);
    }
    for(const i of [-1,1]){
      const p=(y,s)=>{const a=hull(i,y);a[2]=z+s*(a[2]-z);return a};
      g.face(p(0,-1),p(0,1),p(1.95,1),p(1.95,-1),0x32364c);
      const a=p(1.96,-1),b=p(1.96,1);
      g.rod(a,b,.062,ice,5);
      for(const pt of [a,b])g.rod(pt,[pt[0],2.43,pt[2]],.026,iron,5);
      g.rod([a[0],2.43,a[2]],[b[0],2.43,b[2]],.028,ice,5);
    }
    const cab=x+(tug?-.61:.47),width=tug?2.17:3.03,top=tug?3.67:3.12;
    g.box(cab,(top+1.95)/2,z,width,top-1.95,1.84,tug?0x983e2d:0x664838);
    g.box(cab,top+.094,z,width+.39,.19,2.17,ice);
    g.panel(cab,top-.505,z-.957,width-.24,.76,1,0,1.39);
    for(let j=-1;j<=1;j++)g.box(cab+j*width*.23,top-.505,z-.99,.071,.86,.09,iron);
    if(tug){
      g.rod([x+1.24,1.94,z],[x+1.24,4.41,z],.34,iron,10,.275);
      g.rod([x+1.24,4.1,z],[x+1.24,4.28,z],.296,0xd45333,10);
      g.rod([x-2.44,2.05,z],[x-2.44,4.24,z],.049,slate,5);
    }
    for(let j=-2;j<=2;j++){
      const a=hull(j*.29,1.241),b=[a[0],a[1],a[2]-.092];
      g.rod(a,b,.159,0xc8995c,10);
      g.rod(b,[b[0],b[1],b[2]-.017],.117,white,10,0,1);
    }
    const end=tug?[west+.37,1.55,204+2*8.45+2.1]:[treeX-6.6,1.47,pierZ-.12];
    const cleat=x+(tug?-3.15:3.15);
    g.rod([cleat,1.93,z],[cleat,2.19,z],.063,iron,7);
    g.rod([cleat,2.16,z-.133],[cleat,2.16,z+.133],.048,slate,6);
    cable(g,[cleat,2.13,z],end,.62);
    g.rod([x-1.42,h*.74,z],[x+1.42,h*.74,z],.049,iron,6);
    g.point(x,h+.045,z,0xff6346,.135,1.16);
    g.rod([x,2.4,z],[x,h,z],.096,iron,7,.046);
    for(const dir of [-1,1]){
      const tip=hull(dir*.8,1.96);
      tip[1]=2.43;
      g.rod([x,h,z],tip,.023,slate,4);
      for(let j=0;j<20;j++)g.point(x+(tip[0]-x)*j/20,h+(tip[1]-h)*j/20,z+(tip[2]-z)*j/20,0xff9c4d,.068,.98);
    }
  }
  fir(g,treeX,treeZ,21,3);
  // Trace the harbour tree with strands of amber lights down to the pier.
  for(let i=0;i<16;i++){
    for(let j=0;j<46;j++){
      const a=tau*i/16+.34*Math.sin(j*.23),r=.16+j*.121;
      g.point(treeX+r*Math.sin(a),20.8-j*.397,treeZ+r*Math.cos(a),i%4?0xffac42:0xff592c,.088,.93);
    }
  }
  for(let j=0;j<5;j++)g.glow(treeX,4+3.6*j,pierZ+j*.79,0xff652e,13-j*1.5,.28);
  for(let i=-5;i<=5;i++){
    const x=10*i;
    if(i===1)continue;
    const h=6+1.3*Math.cos(i*7.73),z=242;
    for(const u of [-3.6,3.6]){
      g.box(x+u,2.76,236.79,.28,5.52,.51,0x682c2a);
      g.box(x+u,5.58,236.74,.39,.15,.62,ice);
    }
    g.box(x,1.52,236.83,8.92,.18,.36,0xac5a36);
    for(let j=0;j<26;j++)g.point(x+j*.33-4.14,1.43,236.57,0xff8b33,.092,.87);
    g.glow(x,3.2,235.6,0xff5126,10,.36);
    const paint=[0x994a36,0x78403c,0x865139,0x774539][(i+5)%4];
    g.box(x,h/2,z,9,h,10,tone(paint,.63));
    const {trim,facing}=quayGable(g,x,z-5,0,4.5,h,2.65,paint,i%3!==0);
    for(const side of [-1,1]){
      const u=x+side*4.88;
      g.face([x,h+2.76,z-5.4],[u,h,z-5.4],[u,h,z+5.4],[x,h+2.76,z+5.4],ice,0,[side*.49,.88,0]);
      g.rod([x,h+2.65,z-5.27],[u,h-.1,z-5.27],.135,0x57312a,5);
      trim(side*4.23,(h+1.28)/2,.094,.28,h-1.23,.31,0x532a29);
      trim(side*2.94,1.772,.127,3.04,.129,.31,0xab7e61);
      for(let k=0;k<18;k++)g.point(x+side*k*.27,h+2.66-k*.153,z-5.48,0xffb75b,.069,.93);
    }
    // A timber loading bay instead of three identical glowing panes.
    const closed=i%3===0;
    g.box(x,h-.16,z-5.12,8.92,.209,.269,0x582b24);
    trim(0,h+2.13,.091,.19,.916,.242,0x512c28);
    g.box(x,h+1.09,z-5.11,1.41,1.22,.239,0x4f2824);
    g.panel(x,h+1.09,z-5.24,1.14,.961,closed?0:2,0,.85);
    facing(0,h+1.09,.287,.091,1.07,iron);
    g.box(x,2.99,z-5.05,2.76,3.29,.159,0x271f27);
    for(const s of [-1,1]){
      const u=x+s*2.56;
      g.box(x+s*.655,2.965,z-5.174,1.262,3.06,.127,closed?0x3e4347:0x704439);
      g.rod([x+s*.125,1.59,z-5.26],[x+s*1.245,4.365,z-5.26],.077,0xb07950,4);
      for(const dir of [-1,1])facing(s*2.56+dir*.842,3.19,.092,.112,2.23,0x462c2c);
      trim(s*2.56,4.346,.121,1.97,.153,.316,0xbf8761);
      g.panel(u,3.19,z-5.06,1.58,2.18,closed&&s<0?0:1,0,closed?.79:.97);
      facing(s*2.56,3.19,.103,.082,2.16,iron);
      facing(s*2.56,3.59,.124,1.58,.085,iron);
      g.box(u,2.065,z-5.16,1.81,.099,.313,ice);
    }
    g.box(x,4.55,z-5.232,3.25,.172,.5,iron);
    g.box(x,4.69,z-5.28,3.34,.109,.58,ice);
    g.point(x,4.377,z-5.49,0xffaf63,.215,1.13);
    g.glow(x,3.7,z-5.51,0xff7742,6.4,.26);
    // A single loading bay with iron pulls, boarded shutters and a deep
    // snow-covered lintel. Vary the roof silhouette behind the tree.
    const stain=[0x883b32,0x255052,0x6c4437][(i+5)%3];
    for(const s of [-1,1]){
      trim(s*.142,2.94,.292,.055,.44,.072,iron);
      for(const edge of [-1,1]){
        const u=s*2.56+edge*1.109;
        trim(u,3.19,.132,.384,2.06,.111,stain);
        for(const y of [2.57,3.81])trim(u,y,.214,.438,.082,.07,iron);
      }
    }
    if(!closed){
      const chimney=x+(i%2?2.49:-2.49);
      g.box(chimney,h+1.53,z-1.18,.56,2.14,.71,0x573533,wallFinish.brick);
      g.box(chimney,h+2.59,z-1.18,.72,.163,.85,iron);
      g.box(chimney,h+2.71,z-1.18,.76,.115,.89,ice);
      if(i%2)g.chimneys.push([chimney,h+2.768,z-1.18]);
    }
  }
  for(let j=-17;j<=17;j++)g.point(j*3,1.11,234.38,0xffb469,.1,.98);
}

// The west road ends at the clock spire. The east road crosses the
// illuminated shopping street without a loading screen.
function winterCrossroads(g){
  const x=-119,z=-190;
  church(g,x,z,30.8);
  // Taper the rows towards the clock. Use a separate seed to keep the
  // existing street layout and interactable positions deterministic.
  const row=Object.assign(Object.create(g),{r:randomSource(9301)});
  for(const side of [-1,1]){
    let prev;
    for(let j=0;j<7;j++){
      const pz=-139-6.55*j,px=x+side*(7.36-.33*j),h=7.6-.21*j;
      winterTree(row,px,pz,h,'amber');
      g.glow(px,h*.64,pz+.26,0xff8b27,7.86,.31);
      g.pool(px-side*1.4,pz,4.3,5.1,'#ff8f2f',.83);
      const anchor=[px,h*.52,pz];
      if(prev)cable(row,prev,anchor,.66,23,0,true,true);
      prev=anchor;
    }
  }
  for(const side of [-1,1]){
    fir(g,x+side*9.8,z+6,8.6,1);
    fir(g,x+side*10.7,z+14,6.1,0);
    for(let i=0;i<7;i++)snowLantern(g,x+side*5.5,z+4+i*2.8,.55);
  }
  cable(g,[x-9.4,8,-174],[x+9.4,8,-174],1.31,47,0,true,true);
  const center=119;
  for(const side of [-1,1]){
    const u=center+side*10;
    for(const v of [-11,11]){
      g.rod([u,0,v],[u,9.45,v],.12,iron,8,.072);
      g.post(u,v,.12,9.45);
      g.point(u,9.48,v,white,.18,1.1);
      g.box(u,1.1,v,.39,2.2,.39,slate);
      g.pool(u,v,5,5,'#ffbf75',.62);
      cable(g,[u,9.37,v],[center,11,0],1.25,33,2,true,true);
    }
    cable(g,[u,9.2,-11],[u,9.2,11],1.9,51,1,false,true);
    cable(g,[center-10,9.2,side*11],[center+10,9.2,side*11],1.76,55,0,false,true);
    fir(g,center+side*12.4,side*14.5,9.2,2);
    for(let j=0;j<2;j++)marketStand(g,center+side*11.9,-16-j*5.8,side,j);
    snowflake(g,center,6.29,side*11,.99);
    snowflake(g,center+side*10,6.24,0,.97,true);
  }
  star(g,center,10.24,0,.82);
  g.pool(center,0,10,10,'#ffc171',.38);
}
