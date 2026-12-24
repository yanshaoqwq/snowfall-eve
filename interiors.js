
// Geometry is built only for the nearest entrance. Room coordinates are
// metres from the centre. The panoramic window faces local -Z.
export function furnishRoom(id){
  const g=World.movingObjects(),church=id===5,cafe=id===4;
  g.obstacles=[];g.seats=[];
  const box=(...args)=>g.box(...args),oak=0x935c3b,brass=0xe7af60,dark=0x402b31;
  const cream=0xffe0af,green=0x244942,red=0x9e3543;
  const h=church?7:3.55;
  for(let i=-10;i<=10;i++){
    box(i*.49,-.064,0,.491,.128,12,i%2?0x915637:0xa66642);
    for(let j=-1;j<=1;j++)box(i*.49,.001,3.6*j+i%2,.483,.003,.012,dark);
  }
  box(0,h+.1,0,10.4,.2,12.4,cream);
  box(0,h/2,6.1,10.4,h,.2,church?0xdbc4b1:green);
  box(0,1.28,5.94,1.85,2.56,.11,oak);
  for(const x of [-.43,.43]){
    box(x,1.28,5.86,.74,2.34,.05,dark);
    box(x,1.28,5.82,.65,2.22,.04,oak);
    box(x*.27,1.19,5.74,.05,.35,.09,brass,1);
  }
  for(const side of [-1,1]){
    box(side*5.15,h/2,0,.3,h,12,church?0xf1dfc5:0x955743);
    for(let i=-5;i<=5;i++){
      box(side*4.96,.54,i,.11,1.08,.96,oak);
      box(side*4.89,.56,i,.06,.83,.75,dark);
    }
    box(side*4.92,1.14,0,.17,.12,12,brass);
    for(const z of [-4.5,-1.5,1.5,4.5]){
      box(side*4.87,h/2,z,.25,h,.25,dark);
      box(0,h-.08,z,10,.18,.21,oak);
      const x=side*(church?3.35:2.84),y=church?4.32:2.56;
      g.rod([x,y,z],[x,h,z],.016,brass);
      g.rod([x,y,z],[x,y+.25,z],.29,brass,14,.073);
      box(x,y-.05,z,.28,.12,.28,cream,1);
      g.point(x,y-.14,z,0xffbb65,.24,1.12);
      g.glow(x,y-.18,z,0xffa442,2.75,.19);
      if(church){
        box(side*4.94,3.41,z+1.42,.08,3.54,1.91,iron);
        g.panel(side*4.86,3.42,z+1.42,1.72,3.31,9,-side,1.28);
        g.rod([side*4.8,4.56,z],[side*1.8,6.96,z],.13,oak,8);
      }
    }
  }
  for(let i=-3;i<=3;i++)box(i*1.66,h/2,-5.96,.087,h,.105,dark);
  for(const y of [.12,h-.14,h-.72])box(0,y,-5.96,10,.1,.12,oak);
  function rug(x,z,w,d){
    box(x,.009,z,w,.012,d,red);
    box(x,.017,z,w-.14,.007,d-.14,brass);
    box(x,.024,z,w-.21,.007,d-.21,0x762c39);
  }
  function mug(x,y,z){
    g.rod([x,y,z],[x,y+.15,z],.071,cream,12,.087);
    g.rod([x,y+.148,z],[x,y+.152,z],.078,dark,12,0);
    for(let j=0;j<6;j++){
      const p=i=>[x+.074+.054*Math.sin(i*Math.PI/6),y+.078+.05*Math.cos(i*Math.PI/6),z];
      g.rod(p(j),p(j+1),.012,cream,5);
    }
  }
  function benchSeat(x,z,w,color){
    box(x,.28,z,w,.42,.66,color);
    box(x,.72,z+.31,w,.67,.17,color);
    g.block(x,z,w,.83,1.08);
    for(const side of [-1,1]){
      box(x+side*(w/2-.11),.16,z,.13,.32,.57,dark);
      g.seats.push({id:g.seats.length,x:x+side*w*.22,z:z-.05,yaw:0});
    }
  }
  if(church){
    rug(0,0,1.82,11.7);
    for(const side of [-1,1]){
      for(let j=0;j<12;j++){
        const angle=j*Math.PI/24;
        box(side*(4.66-.17*j),5.97+.8*Math.sin(angle),-5.91,.21,2.1-1.6*Math.sin(angle),.27,oak);
      }
      box(side*4.38,2.6,-5.93,1.25,5.2,.24,oak);
      g.panel(side*4.38,2.8,-5.79,1.04,4.42,9,0,1.12);
    }
    for(const side of [-1,1])for(let j=0;j<4;j++)benchSeat(side*2.7,-1.55+1.63*j,2.86,oak);
    box(0,.13,-4.88,6.54,.25,2.1,oak);
    box(0,.74,-4.32,2.8,.96,.71,cream);
    box(0,1.24,-4.32,3,.09,.9,brass);
    g.block(0,-4.89,6.54,2.16,1.35);
    box(0,2.98,-5.56,.14,3.62,.13,brass,1);
    box(0,3.64,-5.56,1.89,.13,.13,brass,1);
    for(const x of [-1.21,-.88,.88,1.21]){
      box(x,1.52,-4.27,.085,.49,.085,cream,1);
      g.point(x,1.82,-4.27,0xffc474,.089,1.5);
    }
  }else{
    rug(0,0,5.42,6.2);
    if(cafe){
      box(-3.32,.53,0,1.13,1.06,7.4,oak);
      box(-3.32,1.08,0,1.31,.1,7.54,cream);
      g.block(-3.32,0,1.31,7.54,1.12);
      for(let j=-6;j<=6;j++)mug(-3.04,1.13,j*.55);
      box(-3.51,1.48,-1,.61,.68,1.32,red);
      for(let j=0;j<3;j++)box(-3.18,1.6,-1.42+j*.39,.08,.095,.12,brass,1);
      for(const z of [-3.6,-.56,2.47]){
        benchSeat(3,z+1,2.02,green);
        box(3,.76,z,1.83,.11,1.1,oak);
        box(3,.38,z,.37,.72,.43,dark);
        g.block(3,z,1.83,1.1,.82);
        mug(2.64,.82,z);mug(3.36,.82,z);
      }
    }else{
      benchSeat(-1.35,1.55,3.58,green);
      for(let j=0;j<3;j++)box(-2.47+1.12*j,.72,1.65,.92,.51,.21,j===1?red:0x4d7867);
      box(-1.35,.48,-.06,2.4,.1,1.1,oak);
      g.block(-1.35,-.06,2.4,1.1,.54);
      for(const x of [-2.4,-.3])box(x,.24,-.06,.11,.48,.87,dark);
      mug(-1.18,.54,-.1);
      box(-1.91,.56,-.06,.59,.056,.39,red);
      box(-1.91,.598,-.06,.55,.026,.35,cream);
      box(4.53,1.34,.15,.83,2.68,4.45,dark);
      g.block(4.53,.15,.85,4.5,2.7);
      for(let i=0;i<5;i++){
        const y=.17+.51*i;
        box(4.47,y,.15,.93,.066,4.39,oak);
        for(let j=0;j<28;j++)box(4.26,y+.218,j*.15-1.88,.37,.37+.078*Math.sin(j*4+i),.14,[green,red,cream,oak][(j+i)%4]);
      }
    }
    const x=cafe?-4:3.61,z=-4.51;
    g.post(x,z,.86,2.96);
    box(x,.33,z,.33,.66,.33,oak);
    for(let i=0;i<6;i++)g.rod([x,.42+i*.36,z],[x,1.51+i*.31,z],.95-i*.125,green,16,.03);
    for(let j=0;j<106;j++){
      const r=.91-j*.0077;
      g.point(x+r*Math.sin(j*.49),.56+j*.022,z+r*Math.cos(j*.49),j%4?0xffcd79:0xff5859,.052,1.17);
    }
    star(g,x,3.04,z,.22);
  }
  return g;
}
