'use strict';
// Atmosphere is independent of the district layout. A district can use any look.
const looks = [
  {sky:[.046,.089,.175], haze:[.648,.725,.803], snow:'#d1dfed', fog:.0079, mist:.76,
    horizon:[.016,.009,.002], tint:[.9,.98,1.07], ambient:1.02, wind:[.30,.92], count:28600},
  {sky:[.018,.038,.105], haze:[.505,.629,.79], snow:'#cfdded', fog:.0063, mist:.64,
    horizon:[.06,.026,.009], tint:[.87,.95,1.09], ambient:.99, wind:[.24,.78], count:36800},
  {sky:[.083,.059,.132], haze:[.464,.454,.565], snow:'#c6ccde', fog:.006, mist:.37,
    horizon:[.072,.029,.015], tint:[1.08,.94,.98], ambient:.98, wind:[-.62,1.38], count:38900},
];
const districts=[
  {
    id:0,name:'雾中钟塔',seed:3874,
    edge:13,sidewalk:11,cross:13,setback:20,maxX:81,front:77,far:-178,start:[-7.3,29,.041,.085],widths:[17,22],
    left:[[4,2,20,0],[0,3,24,.5],[4,2,22,0],[0,2,24,.25]],
    right:[[4,2,19,0],[0,3,22,.35],[4,2,20,-.2],[0,3,23,.2]]
  },
  {
    id:1,name:'玻璃街区',seed:19125,
    edge:15,sidewalk:12,cross:14,setback:22,maxX:206,front:192,far:-272,start:[-8,3,.227,.19],widths:[21,27],
    views:{post:[-10.45,-3.25,.26,-.18],tree:[11.9,-18,0,.06],north:[0,-201,0,.13],promenade:[-57,-221,1.39,.05],clock:[-119,-134,0,.21],crossing:[119,21,0,.18],
      shopfronts:[-19,-74,-Math.PI/2,0],bookshops:[-19,69.1,-Math.PI/2,0],
      apartment:[-25.1,-36.85,-1.57,0],windows:[-3,-48,-2.053,.416],
      lanterns:[-14,-62,-Math.PI/2,.37],balconies:[14,-59,1.53,.48],lofts:[74,101,0,.50],
      lounge:[-25.2,-63.2125,-1.57,0],nave:[-.9,-147,0,.08],
      glass:[0,-32,0,.27],harbour:[2,191.35,3.435,.166],chapel:[34,-139.2,-.918,.327],stalls:[20.6,-42.5,2.56,.055],
      spire:[-119,-186,0,0],books:[-24.6,59.6667,-Math.PI/2,0],flowers:[-93.8,79,-Math.PI/2,0],bakery:[41.85,-19.62,0,0],
      gifts:[25,-58.733,Math.PI/2,0],inn:[-25.4,-125.5,-Math.PI/2,0],tea:[24,-82.3,Math.PI/2,0],
      toys:[-24.6,-83.3,-Math.PI/2,0],sailboat:[24.6,-123.5,Math.PI/2,0],
      market:[20.32,-22,.53,-.083],marketClock:[3.2,-33.6,1.56,.124],church:[0,-99,0,.204],cafe:[-5,-17,-.37,.02],fire:[-5,-58,-.49,-.07],
      bench:[-6.25,-62.5,Math.PI/2,-.48],
      bells:[18.46,-25.6,Math.PI/2,.115],cocoa:[-5.82,-32.7,-1.62,-.08],
      park:[-78,-55,0,.08],arcade:[123,98.4,Math.PI/2,.135],cottages:[0,131,Math.PI-.3,.073]},
    left:[[1,9,27,0],[1,11,21,.5],[0,8,17,0],[1,8,19,.7,116]],
    right:[[1,10,26,0],[0,7,20,.4],[1,12,19,-.6],[0,7,18,0,116]]
  },
  {
    id:2,name:'彩灯交叉口',seed:1372,
    edge:18,sidewalk:12,cross:17,setback:26,maxX:99,front:79,far:-202,start:[8.4,35,-.195,.09],widths:[23,25],
    left:[[5,3,25,0],[2,4,27,.5],[5,3,28,.2],[2,4,24,-.3]],
    right:[[5,3,24,0],[2,2,26,-.4],[5,4,25,.3],[2,3,25,0]]
  }
];
const scenes=districts.map((district,i)=>({...district,...looks[i]}));

function star(g,x,y,z,r){
  for(let i=0;i<10;i++){
    const a=tau*i/10, b=a+tau/10;
    const point=(f,d)=>[x+Math.sin(f)*d,y+Math.cos(f)*d,z];
    const p=point(a,i%2?r*.43:r),q=point(b,i%2?r:r*.43);
    for(const side of [-1,1])g.face([x,y,z+side*.32*r],p,q,null,i%2?0xffcd69:0xffeca3,1);
  }
  for(const side of [-1,1])g.point(x,y,z+side*r*.33,0xffb444,r*.38,1.29);
}

// Each tier is a loose ring of drooping evergreen branches, with separate
// snowy tips. The light strand follows the varying radius up the tree.
function fir(g,x,z,h,decor=0){
  const radius=h*.248;
  g.shadow(x,z,radius*1.5,radius*1.35);
  g.post(x,z,radius*.59,h);
  g.rod([x,0,z],[x,h*1.03,z],h*.029,0x302b2a,9,.012);
  g.drift(x,-.02,z,radius*.77,.46,radius*.72);
  const tiers=Math.round(h+6);
  for(let k=0;k<tiers;k++){
    const f=k/tiers;
    const y=h*(.079+.90*f),r=radius*(1-.97*f);
    const n=9+Math.floor((1-f)*6);
    const start=g.r()*tau;
    for(let i=0;i<n;i++){
      const t=start+tau*i/n,dx=Math.sin(t),dz=Math.cos(t);
      const len=r*(.84+g.r()*.36),sag=h*(.024+.07*(1-f));
      const dt=g.r()*sag*.5;
      const at=(a,b,c)=>[x+dx*a+dz*b,y+c+dt,z+dz*a-dx*b];
      const shade=(.61+.51*g.r())*(1-.15*f);
      function leaf(u,v,angle){
        const width=(u-.5)*len*.89;
        const atHeight=(1-v)*sag*1.34+width*Math.sin(angle);
        const p=at(v*len,width*Math.cos(angle),atHeight);
        const c=shade*(.66+.41*v);
        g.vertex(p,[0,1,0],[c,c,c],u,v,4);
      }
      const tilt=g.r()*.5-.25;
      for(const angle of [tilt,tilt+1.22]){
        leaf(0,0,angle);leaf(1,0,angle);leaf(1,1,angle);
        if(!g.indexQuad()){leaf(0,0,angle);leaf(1,1,angle)}
        leaf(0,1,angle);
      }
    }
  }
  if(!decor)return;
  const multi=decor===2, festival=decor===3;
  const count=Math.floor(h*(festival?138:38));
  for(let j=0;j<count;j++){
    const f=j/count,t=f*tau*(h+.3),y=h*(.085+.887*f)+g.r()*.15;
    const r=radius*(1-.947*f)*(.9+.16*g.r());
    const c=festival?[0xffefa4,0xe0faff,0xffbf68,0x9ddaff,0xfff6cc,0xff5371,0x9affeb][j%7]:
      multi?colors[j%7]:g.r()<.7?0xffb650:0xffe6b2;
    const px=x+r*Math.sin(t),pz=z+r*Math.cos(t);
    g.point(px,y,pz,c,.040+g.r()*.026,.73+g.r()*.31);
    if(festival){
      const a=g.r()*tau, rr=(.64+.48*g.r())*radius*(1-f);
      g.point(x+Math.cos(a)*rr,y+g.r()*.39,z+Math.sin(a)*rr,c,.055,.87-.31*f);
      if(j%17===0)bauble(g,px,y,pz,.108+g.r()*.088,j%3?0xc53c43:0xffca6e);
    }
  }
  star(g,x,h*1.03,z,h*.063);
  g.pool(x,z,5,5,multi?'#ff9659':'#ffbc64',.66);
  g.shadow(x,z,radius*1.49,radius*1.37);
  if(multi)for(let j=0;j<6;j++){
    g.pool(x+Math.sin(tau*j/6)*radius,z+Math.cos(tau*j/6)*radius,2.8,4.2,'#'+colors[j].toString(16),.58);
  }
}

function lamp(g,x,z,side,flag=false){
  const h=5.86, u=x+side*.96;
  g.lamps.push([u,h-.45,z]);
  g.post(x,z,.16,h+.43);
  g.shadow(x,z,1.12,1.08);
  g.rod([x,0,z],[x,h+.43,z],.109,iron,9,.066);
  g.rod([x,0,z],[x,1,z],.17,iron,9,.12);
  for(const y of [.33,.92,4.67,h,h+.4])g.rod([x,y,z],[x,y+.09,z],.139,slate,9);
  g.rod([x,h+.25,z],[u,h+.25,z],.057,iron);
  g.rod([x,h-.47,z],[u,h+.23,z],.037,iron);
  g.rod([u,h+.26,z],[u,h-.19,z],.046,iron);
  g.rod([u,h-.21,z],[u,h-.06,z],.34,iron,10,.06);
  g.drift(u,h-.147,z,.31,.17,.31);
  g.box(u,h-.45,z,.319,.45,.319,0xffdc97,1);
  g.box(u,h-.73,z,.46,.12,.46,iron);
  for(const i of [-1,1])for(const j of [-1,1])g.box(u+i*.18,h-.46,z+j*.18,.042,.51,.042,iron);
  g.point(u,h-.455,z+.164,0xffbf72,.34,1.25);
  g.point(u,h-.455,z-.169,0xffce7a,.32,1);
  g.glow(u,h-.455,z+.22,0xffc57c,5.8,.127);
  g.pool(u,z,4.6,5.2,'#ffdda5',.84);
  g.pool(u,z+2.95,1.54,6.5,'#ffd298',.31);
  if(flag) {
    g.box(x-side*.5,4.26,z,1.06,.053,.07,iron);
    g.panel(x-side*.56,3.24,z+.05,.87,1.96,15);
    g.box(x-side*.56,3.24,z,.87,1.97,.05,0x752d3d);
  }
  g.drift(x,-.04,z,.5,.4,.56);
}

function cable(g,from,to,sag,count=0,phase=0,gold=false,icicles=false) {
  const n=count||14;
  let prev;
  for(let j=0;j<=n;j++){
    const t=j/n;
    const [x,y,z]=from.map((v,k)=>v+(to[k]-v)*t-(k===1?4*sag*t*(1-t):0));
    const p=[x,y,z];
    if(j)g.rod(prev,p,count?.021:.013,0x1a2530,4);
    prev=p;
    if(!count)continue;
    const c=gold?white:colors[(j+phase)%7];
    const len=icicles?(j%3===0?.55:.22)+g.r()*.35:.137;
    g.rod(p,[x,y-len,z],.011,iron,4);
    g.point(x,y-len,z,c,icicles?.056:.082,1.23);
    if(icicles){
      for(let k=.087;k<len-.06;k+=.12)g.point(x,y-k,z,white,.029,.79);
    } else {
      g.box(x,y-len+.039,z,.052,.056,.056,iron);
    }
    if(j%6===1)g.pool(x,z,2.84,4.75,'#'+rgb(c).map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join(''),.36);
  }
}

function festiveArch(g,z,h,sag,count,phase,icicles=false,gold=false){
  const span=g.s.edge+.79;
  for(const sign of [-1,1]){
    const x=sign*span;
    g.rod([x,0,z],[x,h+.16,z],.094,iron,7,.067);
    g.post(x,z,.094,h+.16);
    g.drift(x,0,z,.39,.29,.44);
  }
  cable(g,[-span,h,z],[span,h,z],sag,count,phase,gold,icicles);
}

function crossingSignal(g,x,z,dir){
  g.post(x,z,.109,6.31);
  g.rod([x,0,z],[x,6.31,z],.109,slate,10);
  g.rod([x,5.25,z],[x+dir*3.37,5.25,z],.075,slate);
  const sx=x+2.62*dir;
  g.box(sx,5.22,z+.15,1.51,.55,.36,iron);
  g.drift(sx,5.45,z+.16,.89,.16,.28);
  for(let i=0;i<3;i++){
    const px=sx-.49+.49*i;
    g.rod([px,5.2,z+.32],[px,5.2,z+.52],.193,iron,12);
    g.box(px,5.2,z+.337,.298,.299,.04,0x101922);
    if(i===(dir>0?2:0))g.point(px,5.2,z+.475,dir>0?0xff3023:0x47ffd5,.36,1.17);
  }
  g.box(x+dir*1.16,5.88,z,2.25,.75,.08,slate);
  g.panel(x+dir*1.16,5.88,z+.051,2.24,.733,13);
  g.box(x+dir*1.16,6.31,z,2.26,.13,.19,ice);
  g.box(x,2.3,z+.13,.34,.65,.33,iron);
  g.point(x,2.45,z+.31,0xff5146,.16,.8);
  g.drift(x,0,z,.51,.54,.52);
}

function rail(g,x,z,length){
  g.block(x,z,.122,length+.12,1.1,.061);
  g.shadow(x,z,.48,length*.71);
  for(let i=0;i<=length;i+=2){
    g.rod([x,0,z-length/2+i],[x,1.04,z-length/2+i],.061,iron);
    g.drift(x,1.04,z-length/2+i,.104,.096,.11,ice,7);
  }
  for(let y of [.47,.93])g.rod([x,y,z-length/2],[x,y,z+length/2],.037,iron);
  g.box(x,.974,z,.078,.036,length,ice);
}

function poles(g,x,start=10){
  for(let z of [start,start-21,start-42,start-63]){
    g.rod([x,0,z],[x,10.49,z],.16,slate,8,.109);
    g.post(x,z,.16,10.49);
    for(let y of [8.08,9.67,10.14]){
      g.box(x,y,z,2.1,.079,.105,iron);
      for(let i of [-1,0,1]){
        const a=x+i*.84;
        g.box(a,y+.09,z,.083,.2,.092,slate);
        cable(g,[a,y+.15,z],[a,y+.15,z-21],.85+g.r()*.3);
      }
    }
    g.rod([x+.34,6.1,z],[x+.34,7.16,z],.29,slate,9);
    g.drift(x+.34,7.16,z,.3,.12,.3);
    g.box(x,2.35,z,.31,1,.31,iron);
  }
}

function kiosk(g,x,z) {
  g.box(x,1,z,1.26,2.00,.83,0x8d3036);
  g.panel(x,1.02,z+.43,1.18,1.85,12);
  g.drift(x,1.98,z,.76,.18,.58);
  g.block(x,z,1.28,.86,2.1);
  g.pool(x,z+.87,1.05,1.8,'#f4fcff',.61);
}

function marketStand(g,x,z,side,variant){
  const front=x-side*1.22;
  const awning=[0x98483c,0x47675c,0xa57546][variant%3];
  g.box(x,1.19,z,2.62,2.38,3.98,0x56444a);
  g.box(front-side*.14,.58,z,.41,1.16,4.06,0x6d5153);
  g.panel(front-side*.11,1.69,z,3.64,1.14,3,-side,.87);
  g.box(front-side*.22,1.17,z,.72,.12,4.14,0x634346);
  for(let j=0;j<10;j++){
    g.box(front-side*.83,2.26,z-1.8+j*.4,1.11,.14,.402,j%2?awning:0xe3c59c);
  }
  g.box(x,2.52,z,2.92,.19,4.3,ice);
  g.box(front,2.64,z,1.12,.11,4.43,ice);
  g.panel(front-side*.071,.63,z,1.74,.44,4+variant%4,-side,.93);
  for(let j=0;j<15;j++)g.point(front-side*1.38,2.16,z-1.86+j*.265,colors[(j+variant)%colors.length],.046,.88);
  g.pool(front-side*1.22,z,2.65,2.74,'#ffaf79',.64);
  g.block(x,z,2.62,3.98,2.38);
  g.block(front-side*.22,z,.72,4.14,1.23);
}

function bellStreet(g){
  church(g,-.9,-127,30.8);
  fir(g,-15.3,18.9,8.25,1);
  fir(g,16.5,-17.7,7.6,0);
  fir(g,-17.1,-33,6.2,0);
  fir(g,-7.8,-103,9.3,1);
  fir(g,7.9,-109,8.6,1);
  festiveArch(g,5.7,9.38,1.72,39,0);
  festiveArch(g,-44,9.2,1.8,32,3,false,true);
  crossingSignal(g,-13.5,-14.2,1);
  winterTree(g,16.8,22.7,7.55,true);
  winterTree(g,-19,-19.2,7.56,false);
  winterTree(g,19,-40.2,7.12,false);
  winterTree(g,-18.9,-62,7.38,false);
  poles(g,22.1,19);
  kiosk(g,22.1,-23.3);
  for(const side of [-1,1]){
    for(let i=0;i<5;i++) fir(g,side*(12+i*2.96),-118-i*2.5,7+g.r()*5);
  }
}

// Open counter facing the avenue. The nearest row sits in front of the
// shelves so the display has parallax as the viewer walks past.
// Counter coordinates run along the frontage, up, and into the stall.
function marketGoods(g,variant,at,box,cloth){
  const brass=0xe7ad59,oak=0x93512e,dark=0x502e26,cream=0xffdfac;
  const rod=(a,b,r,c,n=6,end=r)=>g.rod(at(...a),at(...b),r,c,n,end);
  function profile(u,y,v,rows,n=12){
    for(let i=1;i<rows.length;i++){
      const [a,r]=rows[i-1],[b,s,c]=rows[i];
      rod([u,y+a,v],[u,y+b,v],r,c,n,s);
    }
  }
  function arc(u,y,v,rx,ry,from,to,r,c,n=8){
    const point=i=>{const a=from+(to-from)*i/n;return [u+rx*Math.cos(a),y+ry*Math.sin(a),v]};
    for(let i=0;i<n;i++)rod(point(i),point(i+1),r,c,5);
  }
  // A curled ribbon with a contrasting underside and a brass centre bead.
  function parcel(u,y,v,w,h,c){
    const top=y+h,d=w*.82;
    box(u,y+h*.5,v,w,h,d,c);
    box(u,top-.034,v,w+.022,.067,d+.022,tone(c,1.2));
    box(u,y+h*.5,v,.044,h+.011,d+.03,cream);
    box(u,y+h*.5,v,w+.03,h+.014,.039,cream);
    for(const s of [-1,1]){
      arc(u+s*w*.155,top+.047,v,s*w*.15,.035,-2.78,2.78,.012,cream,7);
      rod([u,top+.046,v],[u+s*w*.23,top+.012,v-.07],.014,brass,4,.019);
    }
    rod([u,top,v],[u,top+.055,v],.031,brass,7,.02);
  }
  if(variant===2){
    // Two stepped pastry trays per bay. Rolled crust, scored brioche and iced buns.
    for(let j=-2;j<=2;j++)for(let row=0;row<2;row++){
      const u=j*.922,v=-1.666+row*.436,y=1.081+row*.228;
      box(u,y-.025,v,.895,.05,.407,oak);
      box(u,y+.002,v,.834,.012,.368,cream);
      for(const s of [-1,1]){
        box(u+s*.433,y+.027,v,.034,.099,.413,0xb8753c);
        box(u+s*.37,(1.011+y-.05)/2,v,.058,y-.05-1.011,.337,dark);
        box(u,y+.023,v+s*.19,.86,.063,.026,0xad5f32);
      }
      for(let k=-1;k<=1;k++){
        const a=u+k*.263,round=(j+row+2)%2===0;
        const base=y+.067,depth=round?.119:.164;
        profile(a,y+.009,v,[[0,.079],[.023,.108,0x9d491d],[.06,.116,0xc9792b]],9);
        g.drift(...at(a,base,v),depth,.104,.12,round?0xf1a641:0xdf8c37,10);
        if(round){
          for(let t=-1;t<=1;t++){
            const cut=i=>[a+i*.033,base+.104*Math.sqrt(1-(t*.051/.119)**2-(i*.033/.12)**2),v+t*.051];
            for(let i=-2;i<2;i++)rod(cut(i),cut(i+1),.009,0xffdfa0,5);
          }
        }else{
          g.drift(...at(a,base+.083,v),.077,.047,.088,0xfff0cb,7);
          g.drift(...at(a,base+.117,v),.034,.044,.036,0xd82830,7);
        }
      }
      if(!row){
        box(u,y+.015,v-.214,.224,.113,.028,dark);
        box(u,y+.015,v-.23,.203,.094,.01,cream);
        box(u,y+.071,v-.234,.045,.035,.019,brass);
        // Small inked price cards, drawn with flat strokes instead of extra textures.
        const digits=String(240+j*20),masks=[63,6,91,79,102,109,125,7,127,111];
        for(let i=0;i<3;i++){
          const a=u+(i-1)*.051;
          for(const [bit,dx,dy] of [[1,0,1],[2,1,.5],[4,1,-.5],[8,0,-1],[16,-1,-.5],[32,-1,.5],[64,0,0]]){
            if(!(masks[digits[i]]&bit))continue;
            const b=a+dx*.016,h=y+.013+dy*.03,w=dx?.0035:.017,t=dx?.016:.0035;
            const p=(l,m)=>at(b+l*w,h+m*t,v-.237);
            g.face(p(-1,-1),p(1,-1),p(1,1),p(-1,1),dark,0,[-1,0,0]);
          }
        }
      }
    }
    return;
  }
  if(variant===3){
    // Twin enamel coffee pots, separate spouts, curved handles and turned lids.
    for(const side of [-1,1]){
      const u=side*1.36,v=-1.31,c=side<0?0x226561:0xaf3333;
      profile(u,1.012,v,[[0,.176],[.05,.212,dark],[.076,.209,brass],[.116,.223,c],
        [.39,.18,c],[.445,.147,c],[.462,.156,brass],[.498,.105,cream],[.504,0,brass]],16);
      g.drift(...at(u,1.516,v),.052,.066,.053,dark,9);
      arc(u+side*.168,1.267,v,side*.197,.156,-1.58,1.58,.028,dark,12);
      rod([u-side*.153,1.19,v],[u-side*.308,1.313,v],.08,c,9,.044);
      rod([u-side*.308,1.313,v],[u-side*.388,1.475,v],.045,c,9,.032);
      rod([u-side*.388,1.475,v],[u-side*.428,1.49,v],.031,brass,9,.044);
      box(side*2.08,1.424,-1.32,.064,.829,.071,dark);
      box(side*1.99,1.828,-1.32,.51,.056,.072,brass);
      for(const k of [-1,1]){
        const a=side*1.99+k*.124;
        rod([a,1.82,-1.32],[a,1.582,-1.32],.012,brass);
        g.drift(...at(a,1.539,-1.32),.046,.077,.022,brass,6);
      }
    }
    for(let j=-5;j<=5;j++){
      const u=j*.405,v=-1.738,c=[0x247162,0xf2c589,0xb73731][(j+6)%3];
      profile(u,1.012,v,[[0,.121],[.018,.136,cream],[.021,.079,cream],[.186,.096,c],
        [.202,.101,cream],[.203,.085,cream],[.192,.084,c],[.193,0,0x542e1c]],12);
      arc(u+.086,1.126,v,.062,.054,-1.66,1.67,.012,c);
      for(let s=-1;s<=1;s++)box(u+s*.037,1.218,v+.021*Math.cos(j+s*3),.032,.034,.033,0xffefce);
      rod([u+.025,1.189,v+.028],[u+.097,1.306,v+.013],.009,0xc57434);
    }
    return;
  }
  if(variant===1){
    for(const s of [-1,1]){
      const a=s*1.655;
      for(let i=-1;i<=1;i++)box(a+i*.543,1.471,-1.251,.043,.92,.452,oak);
      for(let i=0;i<3;i++)box(a,1.033+i*.444,-1.251,1.12,.044,.478,oak);
      for(let i=0;i<4;i++)parcel(a+(i%2-.5)*.543,1.055+Math.floor(i/2)*.444,-1.277,.354,.263,i%3?0x377561:0x9f3542);
    }
    for(let i=-2;i<=2;i++){
      const a=i*.39;
      parcel(a,1.011,-1.578,.324,.245+.074*Math.cos(i*2),i%2?0xa72639:0x326f67);
      arc(a,1.979,-1.54,.047,.072,-2.2,2.97,.008,brass);
      rod([a-.047,1.979,-1.54],[a-.047,2.53,-1.54],.007,brass);
      rod([a,1.91,-1.54],[a,1.793,-1.54],.006,cream);
      bauble(g,...at(a,1.69,-1.54),.098,i%2?0xffbd41:0xdb4249);
    }
    return;
  }
  for(let i=-4;i<=4;i++){
    const a=i*.511,v=-1.401;
    if(variant===4){
      const h=.62+.18*Math.cos(i*2.3);
      profile(a,1.011,v,[[0,.119],[.17,.148,0x944331],[.205,.156,brass],[.207,0,dark]],8);
      for(let j=0;j<4;j++){
        const y=1.201+h*j*.174;
        rod([a,y,v],[a,y+h*.452,v],.235-j*.042,j%2?0x21614c:0x286e4c,9,.008);
        const r=.218-j*.042;
        for(let k=-1;k<=1;k++){
          const t=k*.91+.21*Math.sin(i*4+j*2);
          const p=at(a+Math.sin(t)*r,y+.035,v-Math.cos(t)*r);
          if((j+k+i)%3===0)g.drift(...p,.026,.049,.026,0xc22631,6);
          else g.point(...p,0xffba5d,.026,.92);
        }
      }
      g.point(...at(a,1.201+h,v),0xffdc92,.048,1.2);
    }else{
      // Keep the miniature instruments well behind the seven playable bells.
      box(a,1.081,v,.412,.14,.37,dark);
      profile(a,1.151,v,[[0,.139],[.031,.146,brass],[.103,.09,0xc77a2a],[.208,.068,brass],[.245,0,cream]],10);
      arc(a,1.398,v,.039,.044,0,Math.PI,.009,brass);
    }
  }
}

// Dimensional shop signs perpendicular to the counters, readable from
// either end of the lane. The bracket bolts into the gable, above the lamps.
function marketEmblem(g,x,z,kind){
  const gold=0xe4a451,cream=0xffe3a5,red=0xa53036,green=0x116453;
  const y=3.03,scale=.66,at=(u,v,d=0)=>[x+u*scale,y+v*scale,z+d*scale];
  const box=(u,v,w,h,c,d=.15)=>g.box(...at(u,v),w*scale,h*scale,d*scale,c);
  const bar=(a,b,r,c)=>g.rod(at(...a),at(...b),r*scale,c,7);
  const curve=(ox,oy,w,h,lo,hi,r,c)=>{
    const p=t=>[ox+w*Math.cos(t),oy+h*Math.sin(t)];
    for(let i=0;i<12;i++)bar(p(lo+(hi-lo)*i/12),p(lo+(hi-lo)*(i+1)/12),r,c);
  };
  box(.992,.155,.113,.487,iron,.144);
  box(.255,.49,1.584,.075,iron,.088);
  box(.255,.547,1.61,.047,ice,.096);
  bar([.479,.483],[.99,.054],.031,gold);
  box(-.485,.49,.096,.15,gold,.104);
  const hook=kind===0||kind===4?0:.162;
  for(const s of hook?[-1,1]:[1])bar([s*hook,.475],[s*hook,hook?.115:.31],.016,iron);
  if(kind===0){
    const base=v=>at(0,v);
    g.rod(base(.3),base(.16),.04*scale,gold,16,.188*scale);
    g.rod(base(.16),base(-.081),.188*scale,gold,16,.24*scale);
    g.rod(base(-.081),base(-.175),.24*scale,cream,16,.315*scale);
    g.rod(base(-.175),base(-.176),.315*scale,iron,16,0);
    g.rod(base(-.17),base(-.254),.054*scale,gold,8,.074*scale);
    box(0,.302,.128,.078,red);
  }else if(kind===1){
    box(0,-.032,.502,.418,red);
    box(0,.147,.563,.107,green,.173);
    box(0,-.023,.072,.469,cream,.184);
    box(0,-.025,.514,.053,cream,.164);
    for(const s of [-1,1])curve(.092*s,.26,.098,.071,0,tau,.025,gold);
  }else if(kind===2){
    // Folded pretzel with a twisted centre.
    for(const s of [-1,1]){
      curve(.157*s,.021,.184*s,.211,-Math.PI/2,2.49,.055,0xd9822c);
      bar([0,.151],[-.204*s,-.179,s*.021],.053,0xf8af43);
    }
    bar([-.18,-.187],[.18,-.187],.052,0xe89a3c);
  }else if(kind===3){
    curve(.19,-.025,.143,.112,-1.57,1.57,.037,cream);
    box(-.041,-.059,.414,.314,red);
    box(-.041,.109,.447,.055,cream,.172);
    box(-.041,-.212,.527,.054,cream,.177);
    for(const u of [-.102,.025]){
      bar([u,.134],[u-.044,.213],.018,cream);
      bar([u-.044,.213],[u+.012,.308],.018,cream);
    }
  }else{
    box(0,-.226,.111,.183,0x995322);
    for(let j=0;j<3;j++){
      g.rod(at(0,-.191+j*.136),at(0,.143+j*.094),(.296-j*.062)*scale,j===1?0x368357:green,9,0);
    }
    star(g,...at(0,.31),.093*scale);
  }
  for(const s of [-1,1])g.point(...at(0,.405,s*.08),0xffb245,.046,.64);
}

const marketSetbacks=[0,.23,-.24,.14,-.16];
// Inset into the bakery gable, above its fascia. All dimensions are in metres.
const bakeryDial={x:25+marketSetbacks[2]-2.74,y:3.66,z:-25.6-2*6.15};
function dialPoint(depth,r=0,turn=0){
  const {x,y,z}=bakeryDial;
  return [x-depth,y+Math.cos(turn*tau)*r,z+Math.sin(turn*tau)*r];
}
function bakeryClock(g){
  const at=dialPoint,brass=0xcc9146;
  g.rod(at(-.073),at(.012),.317,iron,32,.312);
  g.rod(at(.012),at(.033),.312,brass,32,.285);
  g.rod(at(.033),at(.034),.285,0xffda99,32,0,1);
  for(let i=0;i<12;i++){
    g.rod(at(.039,.259,i/12),at(.039,i%3?.225:.193,i/12),i%3?.007:.012,iron,5);
    g.rod(at(.038,.275,(i+.5)/12),at(.038,.27,(i+.5)/12),.006,brass,4);
  }
}
function clockHands(g,camera,dials,time=new Date()){
  const minute=(time.getMinutes()+time.getSeconds()/60)/60;
  const hour=(time.getHours()%12+minute)/12;
  if(!camera.inside&&camera.x<bakeryDial.x&&Math.hypot(camera.x-bakeryDial.x,camera.z-bakeryDial.z)<45){
    g.rod(dialPoint(.05,-.04,hour),dialPoint(.05,.16,hour),.019,iron,6,.009);
    g.rod(dialPoint(.071,-.05,minute),dialPoint(.071,.226,minute),.013,0x85261c,6,.006);
    g.rod(dialPoint(.081),dialPoint(.095),.026,iron,10,0);
  }
  function hands({x,y,z,nx,nz},size){
    const at=(out,r=0,turn=0)=>{
      const u=size*r*Math.sin(turn*tau);
      return [x+nz*u+nx*out,y+size*r*Math.cos(turn*tau),z-nx*u+nz*out];
    };
    g.rod(at(.073,-.17,hour),at(.073,.81,hour),size*.079,0x201e29,6,size*.039);
    g.rod(at(.132,-.22,minute),at(.132,1.16,minute),size*.048,0x4d2322,6,size*.022);
    g.rod(at(.143),at(.194),size*.107,iron,10,size*.086);
    g.rod(at(.194),at(.21),size*.052,0xf5b959,8,0,1);
  }
  for(const dial of dials)if(Math.hypot(camera.x-dial.x,camera.z-dial.z)<160)hands(dial,1);
  const d=camera.inside;
  if(d?.kind==='clock')hands({...streetPoint(d,0,-5.73),y:5.61,nx:d.nx,nz:d.nz},1.81/3.17);
}

// Small, soft puffs reuse the moving light buffer. No per-roof geometry.
function chimneySmoke(g,camera,chimneys,time){
  if(camera.inside)return;
  const range=camera.touch?42:72,fx=Math.sin(camera.yaw),fz=-Math.cos(camera.yaw);
  for(const [x,y,z] of chimneys){
    const dx=x-camera.x,dz=z-camera.z,d=Math.hypot(dx,dz);
    if(d>range||dx*fx+dz*fz< -4)continue;
    const fade=Math.min(1,(range-d)*.08);
    const count=camera.touch?5:8;
    for(let i=0;i<count;i++){
      const f=(time*.169+Math.abs(x*.41+z*.76)+i/count)%1;
      const wind=f*(.24+.35*Math.sin(time*1.18-f*4+x))+1.72*f*f;
      g.glow(x+wind,y+.14+f*3.76,z-f*.48,0xb9d1ec,.54+f*3.65,
        fade*(1-f)*(.114+.022*Math.cos(5*f+x)));
    }
  }
}
function marketRow(g){
  // Preserve the seven bell positions and the unobstructed path along x=20.32.
  marketSetbacks.forEach((dx,j)=>marketChalet(g,25+dx,-25.6-j*6.15,j));
  bakeryClock(g);
}
function cupSteam(g,camera,time){
  const x=25+marketSetbacks[3]-1.738,z=-25.6-3*6.15;
  if(camera.inside||Math.abs(camera.x-x)>12||Math.abs(camera.z-z)>14)return;
  for(let j=-4;j<=4;j+=2)for(let k=0;k<7;k++){
    const t=(time*.52+(j+4)*.214+k/7)%1;
    const curl=Math.sin(9*t+time*1.57+j);
    g.glow(x-t*.09,1.24+t*.47,z+j*.405+curl*t*.099,0xe7f4ff,.17+.297*t,.125*Math.sin(t*Math.PI));
  }
}
function marketChalet(g,x,z,variant){
  const wood=0x8a5031, frame=0x4d2c25;
  const cloth=[0x99293e,0x226052,0x404d63][variant%3];
  const box=(u,y,v,w,h,d,c,m=0)=>g.box(x+v,y,z+u,d,h,w,c,m);
  const at=(u,y,v)=>[x+v,y,z+u];
  g.block(x+.33,z,1.85,5.21,2.56);
  g.block(x-1.37,z,1.05,5.23,1.01);
  g.pool(x-2,z,4.4,4.25,'#ffbc67',.85);
  g.shadow(x,z,2.7,3.48);
  box(0,1.28,1.12,5.1,2.56,.15,frame);
  for(let i=-1;i<=1;i++)g.panel(x+1.03,1.61,z+1.65*i,1.66,1.98,3,-1,.87);
  for(const side of [-1,1]){
    const u=side*2.5;
    box(u,1.22,.31,.13,2.44,1.66,wood);
    for(let i=0;i<10;i++)box(u+side*.075,1.23,-.46+i*.17,.055,2.45,.158,i%2?0x985634:0x884a2b);
    g.panel(x+.3,1.54,z+u+side*.111,side*1.03,1.61,15,0,.92);
    g.drift(x+.38,-.07,z+u,.98,.41,.64);
    for(const v of [-1.65,1.18])box(u,1.31,v,.15,2.62,.15,frame);
    g.rod(at(u,1.87,-1.64),at(u,2.58,-.87),.065,wood,5);
    for(const dir of [-1,1]){
      const ridge=at(u,3.36,-.2),end=at(u,2.46,-.2+dir*2.08);
      g.rod(ridge,end,.096,wood,6);
      g.face(ridge,end,at(u,2.46,-.2),null,wood);
    }
    const v=-.2+side*2.12;
    g.face(at(-2.77,3.46,-.2),at(2.77,3.46,-.2),at(2.77,2.55,v),at(-2.77,2.55,v),ice,0,[side*.39,.92,0]);
    g.face(at(-2.77,3.39,-.2),at(2.77,3.39,-.2),at(2.77,2.48,v),at(-2.77,2.48,v),wood,0,[-side*.39,-.92,0]);
    for(let i=0;i<6;i++){
      const t=(i+.5)/6;
      box(0,3.38-.91*t,-.2+side*t*2.12,5.51,.068,.066,frame);
    }
    box(0,2.47,v,5.56,.17,.13,cloth);
    box(0,2.58,v,5.59,.097,.16,ice);
  }
  // Paper lanterns with pleated sides, brass caps and a glowing wick.
  for(const u of [-2.32,2.32]){
    box(u,2.23,-2.35,.027,.53,.028,iron);
    const rings=[[1.48,.084],[1.57,.16],[1.85,.17],[1.99,.084]];
    for(let i=0;i<3;i++){
      const [a,r]=rings[i],[b,s]=rings[i+1];
      g.rod(at(u,a,-2.35),at(u,b,-2.35),r,0xffad53,12,s,1);
    }
    for(let i=0;i<11;i++){
      const y=1.58+i*.026,r=.164+i*.001;
      g.rod(at(u,y,-2.35),at(u,y+.006,-2.35),r,0xc2672b,12);
    }
    for(const y of [1.46,2])box(u,y,-2.35,.2,.054,.2,frame);
    for(let j=0;j<6;j++){
      const a=j*tau/6;
      for(let k=1;k<rings.length;k++){
        const rib=([y,r])=>at(u+Math.cos(a)*r,y,-2.35+Math.sin(a)*r);
        g.rod(rib(rings[k-1]),rib(rings[k]),.006,0x99522b,4);
      }
    }
    g.rod(at(u,1.431,-2.35),at(u,1.257,-2.35),.019,cloth,6,.043);
    g.glow(...at(u,1.75,-2.55),0xff923c,1.7,.29);
  }
  // Projecting gables face the shoppers. Vary the peak, fascia, merchandise
  // and trim along the row so the stalls have distinct silhouettes.
  const peak=[4.06,3.67,4.31,3.79,4.19][variant],eave=2.59;
  marketEmblem(g,x-3.33,z+(variant===2?1.13:-1.13),variant);
  for(const side of [-1,1]){
    const edge=side*2.74;
    const a=at(0,peak,-2.66),b=at(edge,eave,-2.66);
    g.face(a,b,at(edge,eave,-1.85),at(0,peak,-.05),ice,0,[0,.92,side*.38]);
    g.face(a,b,at(0,eave,-2.66),null,wood,0,[-1,0,0]);
    g.rod(a,b,.106,frame,6);
    g.rod(at(0,peak+.086,-2.68),at(edge,eave+.086,-2.68),.075,ice,6);
    for(let j=1;j<=17;j++){
      const t=j/18,u=edge*t,y=peak+(eave-peak)*t;
      box(u,(eave+y)/2,-2.677,.144,y-eave,.04,j%2?wood:0x70432b);
      g.point(...at(u,y-.046,-2.79),0xffc467,.06,.94);
    }
    box(side*2.51,1.38,-2.29,.19,2.57,.22,frame);
    g.rod(at(side*2.51,1.72,-2.31),at(side*1.78,2.51,-2.31),.092,wood,5);
    g.block(x-2.29,z+side*2.51,.22,.19,2.64);
  }
  box(0,2.58,-2.59,5.55,.22,.35,cloth);
  // Scalloped awning with a welt and a string of exposed pear-shaped bulbs.
  for(let i=-8;i<=8;i++){
    const u=i*.32,col=i%2?cloth:0xffdaac;
    const rim=n=>at(u-.16*Math.cos(n*Math.PI/8),2.49-.115*Math.sin(n*Math.PI/8),-2.78);
    for(let k=0;k<8;k++)g.face(at(u,2.55,-2.78),rim(k),rim(k+1),null,col,0,[-1,0,0]);
    box(u,2.56,-2.78,.32,.142,.018,col);
    if(i%2)continue;
    box(u,2.385,-2.8,.054,.083,.051,iron);
    g.rod(at(u,2.353,-2.8),at(u,2.291,-2.8),.024,0xffefbc,7,.043,1);
    g.rod(at(u,2.291,-2.8),at(u,2.255,-2.8),.043,white,7,.006,1);
    g.point(...at(u,2.3,-2.85),0xffcf78,.079,.84);
  }
  // Wreaths on the timber trusses, tied with a two-tailed ribbon.
  for(const side of [-1,1]){
    const u=side*1.42,ring=(a,r,v)=>at(u+r*Math.cos(a),2.94+r*Math.sin(a),v);
    for(let i=0;i<18;i++){
      const a=tau*i/18;
      g.rod(ring(a,.19,-2.78),ring(a+.43,.19,-2.78),.061,i%2?0x246140:0x184131,6,.046);
      g.rod(ring(a,.165,-2.82),ring(a+.39,.256,-2.82),.038,0x3c7754,5,.005);
      if(i%3===0)g.point(...ring(a,.191,-2.86),0xffb132,.048,1.1);
    }
    for(const dir of [-1,1]){
      g.rod(at(u,2.776,-2.86),at(u+dir*.115,2.801,-2.86),.021,0xd82a36,6,.058);
      g.face(at(u,2.78,-2.873),at(u+dir*.054,2.78,-2.873),at(u+dir*.11,2.625,-2.873),at(u+dir*.045,2.64,-2.873),0xba1931,0,[-1,0,0]);
    }
  }
  box(0,2.962,-2.748,1.89,.52,.12,frame);
  g.panel(x-2.814,2.96,z,1.78,.45,13,-1,1.12,0,variant+1);
  // A lined soffit, with joists tying the projecting gable to the wall plate.
  box(0,2.545,-1.48,5.31,.066,1.98,0x965133);
  for(let j=-4;j<=4;j++)box(j*.615,2.465,-1.53,.072,.122,2.16,frame);
  for(const side of [-1,1]){
    box(side*2.495,2.425,-1.46,.162,.14,2.31,wood);
    g.drift(...at(side*2.46,2.688,-2.675),.134,.101,.37,ice,9);
    g.drift(...at(side*2.19,-.038,-2.03),.43,.22,.59,ice,9);
  }
  for(let j=-8;j<=8;j++){
    const u=j*.32;
    if(!(j%2))g.rod(at(u,2.49,-2.76),at(u,2.405,-2.8),.009,iron,4);
    if(j%3===0)g.rod(at(u,2.665,-2.785),at(u,2.54-.043*Math.cos(j),-2.796),.027,ice,6,.003);
  }
  marketGoods(g,variant,at,box,cloth);
  g.pool(x-4.38,z,1.69,4.1,'#938e91',.44);
  for(let j=0;j<18;j++){
    const u=j*.31-2.66;
    g.pool(x-4.4+.39*Math.sin(j*21),z+u,.14,.27,'#675e61',.19,Math.sin(j)*.36);
  }
  for(let j=-2;j<=2;j++){
    const u=j*1.02,y=2.02+.10*Math.cos(j*3+variant);
    box(u,(y+2.4)/2,-2.21,.009,2.4-y,.009,white);
    const edge=k=>at(u+Math.sin(tau*k/10)*(k%2?.067:.149),y+Math.cos(tau*k/10)*(k%2?.067:.149),-2.21);
    for(let k=0;k<10;k++)g.face(at(u,y,-2.27),edge(k),edge(k+1),null,k%2?0xffeabb:0xe39444,1);
    g.point(...at(u,y,-2.29),0xffbf63,.055,.85);
  }
  box(0,.5,-1.29,5,.96,.68,wood);
  for(let i=0;i<25;i++)box(-2.4+i*.2,.52,-1.641,.19,.86,.04,i%2?0xad7142:0x8d5237);
  box(0,.94,-1.36,5.23,.12,1.05,frame);
  box(0,.995,-1.38,4.98,.032,1.03,cloth);
  // Recessed display cases under the counter, with brass edging and lit shelves.
  for(const side of [-1,1]){
    const u=side*1.79;
    box(u,.491,-1.753,1.23,.642,.073,0x3e1d1c);
    for(const dir of [-1,1])box(u+dir*.61,.49,-1.82,.06,.71,.16,0x95512d);
    for(let j=0;j<2;j++){
      const y=.184+j*.304;
      box(u,y,-1.823,1.22,.047,.209,wood);
      box(u,y+.255,-1.899,1.14,.021,.022,0xffdf96,1);
      for(let k=-2;k<=2;k++){
        const v=u+k*.222,h=.136+.033*((k+j+variant+3)%3);
        box(v,y+.022+h*.5,-1.852,.173,h,.13,[0xc84d32,0x3a8366,0xf7b855][(k+j+variant+3)%3]);
        box(v,y+.022+h*.5,-1.854,.028,h+.012,.141,0xffe3ad,1);
        box(v,y+.017+h,-1.852,.187,.037,.139,0xfad092);
      }
    }
  }
  box(0,.862,-1.845,4.96,.027,.03,white,1);
  g.panel(x-1.696,.485,z,2.14,.53,13,-1,1.06,0,variant+1);
  // Keep the original number of stock samples so changing the displays does
  // not change the random stream used by the rest of the city.
  for(let j=0;j<3;j++){
    const y=1.025+j*.45,v=.45;
    box(0,y-.046,v,4.98,.092,.69,wood);
    box(0,y-.023,.093,4.98,.037,.046,0xe5a459);
    for(const s of [-1,1]){
      box(s*2.421,y-.117,.812,.078,.232,.52,frame);
      g.rod(at(s*2.421,y-.319,.997),at(s*2.421,y-.09,.25),.041,frame,5);
    }
    for(let k=-7;k<=7;k++){
      const u=k*.31,h=.18+g.r()*.14,index=Math.floor(g.r()*5);
      const c=[0xe19a54,0xbb413b,0xf8deab,0x337560,0x663e37][index];
      if(variant===2&&(j+k+9)%3){
        // Tall loaves in open paper sleeves. Keep the highest crust clear
        // of the shelf above, even on the upper row.
        const top=y+.21+.05*Math.cos(k*4+j);
        box(u,(y+top)/2,v,.235,top-y,.243,index%2?0xb17642:0x9c5434);
        box(u,top-.022,v,.25,.043,.258,0xd69a5a);
        box(u,top-.091,v-.124,.126,.055,.013,0xffdea1);
        g.drift(...at(u,top,v),.119,.105,.114,0xf6b453,8);
        for(const s of [-1,1])g.rod(at(u+s*.037,top+.056,v-.098),at(u+s*.037,top+.105,v),.009,0xffdfa0,5);
      }else if(variant===2){
        box(u,y+.124,v,.244,.248,.23,index%2?0xdda263:0xc98548);
        box(u,y+.26,v,.258,.04,.18,0xf8c482);
        box(u,y+.13,v-.121,.153,.103,.02,cloth);
      }else if(variant===3){
        g.rod(at(u,y,v),at(u,y+h,v),.105,c,9,.105);
        g.rod(at(u,y+h,v),at(u,y+h+.04,v),.112,0xe8b476,9,.112);
        g.rod(at(u,y+h+.04,v),at(u,y+h+.044,v),.112,0xc6945a,9,0);
        box(u,y+.093,v-.1,.124,.08,.018,white);
      }else if(variant===4||variant===0&&k%2){
        g.rod(at(u,y,v),at(u,y+.095,v),.07,frame,6);
        for(let n=0;n<3;n++)g.rod(at(u,y+.061+n*.078,v),at(u,y+.233+n*.078,v),.139-n*.025,0x296447,7,.006);
        g.point(...at(u,y+.39,v),0xffd683,.048,1.1);
      }else{
        box(u,y+h/2,v,.235,h,.224,c);
        box(u,y+h*.84,v,.256,.049,.249,0xf6c087);
        box(u,y+h/2,v,.038,h+.009,.257,white);
      }
    }
  }
  for(let j=-2;j<=2;j++)box(j*1.18,1.21,.782,.066,2.42,.12,frame);
  for(let i=-2;i<=2;i++){
    const u=i*1.03;
    box(u,2.47,-.71,.024,.63,.024,frame);
    g.rod(at(u,2.12,-.71),at(u,2.32,-.71),.196,wood,10,.047);
    box(u,2.102,-.71,.26,.05,.26,white,1);
    g.point(...at(u,2.05,-.71),0xffba62,.099,.84);
    g.glow(...at(u,1.89,-1.42),0xffad53,2.53,.083);
    g.pool(x-2.21,z+u,2.36,.79,'#ffcd82',.59);
    g.shadow(x-1.77,z+u,.48,1.13);
  }
  for(let j=0;j<=42;j++){
    const u=j*.126-2.646,y=2.39-.19*Math.abs(Math.sin(j*tau/21));
    if(j)g.rod(at(u-.126,2.39-.19*Math.abs(Math.sin((j-1)*tau/21)),-2.32),at(u,y,-2.32),.054,0x204832,5);
    g.point(...at(u,y,-2.38),j%4?0xffda9b:0xd5faff,.042,1);
    if(j%3===1){
      const drop=.12+.29*g.r();
      box(u,y-drop*.5,-2.32,.011,drop,.011,white);
      bauble(g,...at(u,y-drop,-2.32),.086,j%2?0xffc562:0xe94437);
    }
  }
}

function bauble(g,x,y,z,r,color){
  let a=[x,y-r,z],radius=0;
  for(let i=1;i<=5;i++){
    const angle=i*Math.PI/5;
    const b=[x,y-r*Math.cos(angle),z],next=r*Math.sin(angle);
    g.rod(a,b,radius,color,8,next);
    a=b;radius=next;
  }
  g.rod([x,y+r*.9,z],[x,y+r*1.16,z],r*.21,white,6);
  g.point(x-r*.72,y+r*.47,z+r*.39,0xffedbc,r*.29,.68);
}

const peaceBasket={x:11.9,z:-19.26};
function wickerBasket(g,{x,z}){
  g.post(x,z,.445,1.23);
  g.shadow(x,z,.72,.56);
  g.box(x,.249,z,.693,.498,.576,0x693325);
  for(let i=-2;i<=2;i++)g.box(x+i*.139,.25,z+.291,.133,.459,.031,i%2?0x924d32:0x874529);
  for(const y of [.065,.461])g.box(x,y,z,.736,.061,.646,0xb96d45);
  g.box(x,.505,z,.768,.054,.68,ice);
  const rim=(a,y,r)=>[x+Math.sin(a)*r,y,z+Math.cos(a)*r*.78];
  for(let i=0;i<24;i++){
    const a=tau*i/24,b=tau*(i+1)/24;
    g.face(rim(a,.532,.339),rim(b,.532,.339),rim(b,.903,.445),rim(a,.903,.445),0x8e4b27);
    g.face(rim(a,.773,.41),rim(b,.773,.41),[x,.73,z],null,0x6a292d,0,[0,1,0]);
    g.rod(rim(a,.53,.341),rim(a,.92,.444),.015,0xe8af66,5);
    for(let k=0;k<9;k++){
      const h=.559+k*.042,r=.355+k*.0116,d=(i+k)%2?.014:-.014;
      g.rod(rim(a,h,r+d),rim(b,h,r-d),.022,k===6||k===7?0xad213a:0xc98741,5);
    }
    g.rod(rim(a,.913,.445),rim(b,.913,.445),.029,0xf9c986,6);
  }
  const handle=i=>[x+.431*Math.cos(i*Math.PI/20),.911+.417*Math.sin(i*Math.PI/20),z-.084];
  for(let i=0;i<20;i++)g.rod(handle(i),handle(i+1),.024,0xd89c5c,7);
  for(const s of [-1,1]){
    g.rod([x,.847,z+.366],[x+.138*s,.882,z+.353],.034,0xc2263b,7,.078);
    g.rod([x,.847,z+.361],[x+.101*s,.694,z+.36],.019,0x9d1e38,5,.041);
  }
  g.drift(x,.854,z+.39,.044,.042,.036,0xffc36e,7);
}

function treeIsland(g,x,z){
  g.pool(x,z,15,13,'#6487c7',.66);
  g.pool(x-2,z+3,11,10,'#ffa881',.71);
  for(let i=0;i<10;i++)g.pool(x-6+i*1.16,z+6,1.08,6+2*Math.sin(i),i%3?'#ffe1ac':'#ff8d7d',.37);
  g.drift(x,-.14,z,6,.56,5.7);
  g.post(x,z,3.6,.42);
  fir(g,x,z,18.7,3);
  for(let i=0;i<12;i++){
    const f=i/12;
    g.glow(x-1.8*(1-f),2+17.8*f,z+4.4*(1-f),i%2?0xffce7b:0xfff5e1,11-f*5,.089);
  }
  for(let i=0;i<30;i++){
    const a=tau*i/30,r=4.5+.38*Math.sin(i*7.5);
    const px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r;
    const w=.39+.5*g.r(),h=.4+.68*g.r();
    const color=[0x993144,0x28665d,0xc59751,0xa74038][i%4];
    g.block(px,pz,w,w,h+.27);
    g.box(px,.24+h/2,pz,w,h,w,color);
    g.box(px,.24+h/2,pz,.09,h+.018,w+.019,white);
    g.box(px,.24+h/2,pz,w+.019,h+.014,.09,white);
    g.drift(px,h+.24,pz,w*.58,.086,w*.54);
    g.point(px,.46,pz,0xffa862,.094,.84);
    g.pool(px,pz,1.8,2.75,i%4?'#ffb377':'#ff677e',.65);
    g.shadow(px,pz,w*1.24,w*1.24);
  }
}

function glassAvenue(g){
  church(g,-.9,-151,28.4,true);
  for(const x of [-6,-.9,4.2])g.glow(x,5,-147.8,0xffbf7f,17,.16);
  // Distant wooded slopes behind the church break up the horizon.
  const woods=randomSource(324);
  for(let row=0;row<3;row++){
    const z=-327+row*19;
    let prev;
    for(let i=-215;i<=215;i++){
      const x=i*.62;
      const y=4+(2-row)*6+4*Math.sin(x*.057+row*3)+2.4*Math.sin(x*.089+row)+woods()*.6;
      const p=[x,y,z];
      if(prev)g.face(prev,[prev[0],-1,z],[x,-1,z],p,0x324363);
      const h=woods()*5.1+.5;
      for(let k=0;k<3;k++){
        const w=h*(.24-k*.046),base=y-.42+h*.22*k;
        g.face([x-w,base,z],[x+w,base,z],[x,base+h*.6,z],null,0x233a50);
      }
      prev=p;
    }
  }
  for(const side of [-1,1]){
    for(let j=0;j<6;j++){
      const z=-146+g.r()*13;
      // Keep the view from the east garden open between the two towers.
      fir(g,side*(11+j*2.67),side<0?z:-131+2.9*Math.sin(j*1.4),6+g.r()*6);
    }
    for(let j=0;j<9;j++){
      const z=-16-j*12.1;
      if(Math.abs(z+104)<9)continue;
      winterTree(g,side*18.7,z,10.4+g.r()*2.4+.68*side*Math.cos(j*1.71),j%3===1?'frost':'blue');
    }
    for(let j=0;j<3;j++)winterTree(g,side*18.7+streetLine('south',17+j*19),17+j*19,10.9,'blue');
    for(let j=0;j<3;j++)winterTree(g,side*(27+j*15),-17,9.9,j%2?'blue':'frost');
  }
  crossingSignal(g,-15.9,-16,1);
  treeIsland(g,11.9,-25);
  wickerBasket(g,peaceBasket);
  kiosk(g,-25,-53);kiosk(g,-23.55,-53);
  marketRow(g);
  festival(g);
  outerDistricts(g);
  winterCrossroads(g);
}

function christmasSquare(g) {
  church(g,-13.8,-145,35.6);
  fir(g,9.8,-23.2,14.2,2);
  fir(g,-23,-23.5,8.3,2);
  winterTree(g,24.6,20.4,8.57,true);
  winterTree(g,-27.12,-20.24,8.16,true);
  winterTree(g,-24.84,20.86,8.14,true);
  for(let side of [-1,1]){
    for(let i=0;i<4;i++)fir(g,side*22.8,-36-i*13,4.93+g.r()*4.58,i%2?1:2);
    for(let i=0;i<3;i++){
      const z=-27-i*9,x=side*25.3;
      marketStand(g,x,z,side,i);
    }
    cable(g,[side*18.79,10.3,19],[side*18.79,10.3,-19],2.86,75,1,true,true);
    cable(g,[side*18.79,10.8,19],[0,13.2,0],2.14,53,0);
  }
  festiveArch(g,19,10.8,2.36,85,0,true);
  festiveArch(g,-19,12.3,2.6,87,2,true);
  festiveArch(g,-34,10.95,2.3,81,4);
  festiveArch(g,-54,9.8,2.14,72,0,true);
  crossingSignal(g,-18.82,-18.4,1);
  kiosk(g,-28.1,21.6);
}

function makeTown(s,indexed=false) {
  const g=new World(s,indexed);
  avenue(g);
  street(g);
  [bellStreet,glassAvenue,christmasSquare][s.id](g);
  for(const side of [-1,1]){
    if(s.id!==1)bench(g,side*(s.edge+6),-s.cross-15,side);
    const x=(s.edge+2.7)*side;
    const rows=[s.cross+7,s.cross+31,s.cross+54,-s.cross-7,-s.cross-30,-s.cross-56,-s.cross-80,-s.cross-102];
    for(const z of rows){
      lamp(g,x+(s.id===1?streetLine('south',z):0),z,-side,s.id===2&&Math.abs(z)<65);
    }
    rail(g,x-side*.4,s.cross+7.8,9.5);
    rail(g,x-side*.4,-s.cross-9.9,10);
    for(let i=0;i<4;i++){
      const xx=side*(s.edge+s.sidewalk+7+i*15);
      if(Math.abs(xx)>s.maxX+4)continue;
      const dz=s.id===1?streetLine('crossing',xx):0;
      lamp(g,xx,dz-s.cross-1.4,side,s.id===2);
      lamp(g,xx,dz+s.cross+1.7,-side);
      if(s.id===0||s.id===2)fir(g,xx+side*4.1,s.cross+4.3,4.86+g.r()*2.37,s.id===2?2:0);
    }
    if(s.id===2){
      cable(g,[x,7.12,s.cross+23],[x,7.12,-s.cross-7],2,95,1,false,true);
      for(let j=0;j<3;j++){
        const z=-s.cross-7-j*24;
        cable(g,[x,7.12,z],[x,7.12,z-24],1.65,50,j);
      }
    }else if(s.id===0){
      cable(g,[x,7.25,s.cross+31],[x,7.25,s.cross+7],1,28,1,true);
    }
  }
  if(s.id===1){streetDoors(g);buildPostboxes(g)}
  return g;
}


// Hand-wrapped winter street trees. Branches fork in three dimensions and
// carry a little powder on their upper surfaces.
function winterTree(g,x,z,h,lit){
  const seed=g.r()*tau;
  const cool=lit==='blue'||lit==='frost';
  const avenue=cool&&Math.abs(x)===18.7&&z<0;
  const led=lit==='blue'?[0x2094ff,0x40d3ff,0x2778ff,0xa6eaff]:[0x74caff,0xdcffff,0x69adff,0xa8dfff];
  g.post(x,z,.21,h);
  g.shadow(x,z,1.46,1.83);
  g.drift(x,0,z,.64,.31,.63);
  function branch(a,len,angle,lean,width,depth){
    const reach=len*Math.sin(lean);
    const b=[a[0]+Math.cos(angle)*reach,a[1]+Math.cos(lean)*len,a[2]+Math.sin(angle)*reach];
    const end=width*(depth===0?.12:.66);
    g.rod(a,b,width,0x24202a,depth<2?3:6,end);
    if(lean>.36&&depth>0)g.rod([a[0],a[1]+width,a[2]],[b[0],b[1]+end,b[2]],width*(avenue?.91:.66),ice,4,end*.48);
    if(avenue&&depth===3&&lean>.63){
      // Icicles hang from the underside of outward-facing boughs.
      for(let j=1;j<=3;j++){
        const tip=a.map((v,i)=>v+(b[i]-v)*j/4);
        const drop=[tip[0],tip[1]-.165-.176*Math.abs(Math.sin(angle*5+j)),tip[2]];
        g.rod(tip,drop,.024,0xb7e1fb,4,.003);
        g.point(...drop,0xaee9ff,.059,.96);
      }
    }
    if(lit&&depth>(cool?0:1)){
      const density=cool?5:8;
      for(let j=0;j<len*density;j++){
        const f=j/(len*density),r=width*(1-.24*f)+.016,theta=j*2.26;
        g.point(a[0]+f*(b[0]-a[0])+Math.cos(theta)*r,
                a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2])+Math.sin(theta)*r,
                cool?led[j%4]:j%3===0?0xff9242:0xffcf72,.042+g.r()*.018,cool?.68:.93);
      }
    }
    if(depth===0)return;
    for(let i=0;i<(depth===1?3:2);i++){
      branch(b,len*(.6+g.r()*.26),angle+(i===0?-.64:i===1?.65:1.64)+g.r()*.58,
             Math.max(.08,lean*.7+(i===0?.42:-.09)+g.r()*.36),end*(i?.77:.93),depth-1);
    }
  }
  const trunk=h*(avenue?.405+.045*Math.sin(seed+z):.46);
  g.rod([x,0,z],[x,trunk,z],.134,0x24202a,8,.078);
  for(let j=0;j<10;j++){
    branch([x,trunk*(.71+j*.031),z],h*(.17+g.r()*.061),seed+j*2.34,1.08-.10*j,.062,lit==='amber'?3:4);
  }
  if(cool){
    // Spiral around each trunk, keeping the thin outer branches icy white.
    if(avenue){
      const wrap=i=>[x+Math.cos(i*.6)*(.16-.06*i/102),.42+trunk*i/109,z+Math.sin(i*.6)*(.16-.06*i/102)];
      for(let i=1;i<102;i++)g.rod(wrap(i-1),wrap(i),.007,0x284657,3);
    }
    for(let i=0;i<102;i++){
      const a=i*.6,y=.42+trunk*i/109,r=.16-.06*i/102;
      g.point(x+Math.cos(a)*r,y,z+Math.sin(a)*r,lit==='blue'?0x37aaff:0xbfefff,.033,.94);
    }
    g.glow(x,trunk*.63,z,0x126aff,4.3,.26);
    for(let i=0;i<114;i++)g.point(x+.145*Math.cos(i*1.64),trunk*i/114,z+.145*Math.sin(i*1.64),led[i%4],.045,.78);
    g.pool(x,z,9.1,7.7,'#489bff',.68);
    g.pool(x*.73,z,9.2,6.6,'#73beff',.66);
    g.glow(x,h*.57,z,lit==='frost'?0x9eeaff:0x2289ff,h*1.4,.175);
    g.shadow(x,z,1.39,1.42);
  }else if(lit){
    for(let i=0;i<45;i++)g.point(x+.138*Math.cos(i*1.64),trunk*i/45,z+.138*Math.sin(i*1.64),0xffb25b,.051,1);
    g.pool(x,z,2.75,2.65,'#ffba72',.64);
  }
}
