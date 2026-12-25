'use strict';

// Shared by the street mesh, map, interaction prompts and server checks.
const postboxes=[
  {name:'初雪路口',x:-9.8,z:-5.7},
  {name:'教堂广场',x:-5,z:-122},
  {name:'南岸港湾',x:4,z:183}
];
if(typeof module!=='undefined')module.exports=postboxes;

function buildPostboxes(g){
  const red=0xce203c,trim=0xffbf62,dark=0x65152a;
  for(const {x,z} of postboxes){
    g.block(x,z,.84,.64,1.91,.16);
    g.shadow(x,z,1.25,.89);
    g.drift(x,0,z,.66,.2,.53);
    g.box(x,.28,z,.72,.49,.55,dark);
    g.box(x,.129,z,.814,.113,.611,0x3d2831);
    g.box(x,.435,z,.769,.053,.591,0x932239);
    g.box(x,.5,z,.82,.08,.64,trim);
    g.box(x,1,z,.8,1,.6,red);
    g.box(x,1.48,z,.86,.055,.66,trim);
    // Half cylinder, leaving a flat front below the brass rim for the slot.
    for(let i=0;i<16;i++){
      const arc=(j,side)=>[x+.41*Math.cos(j*Math.PI/16),1.51+.41*Math.sin(j*Math.PI/16),z+side*.32];
      g.face(arc(i,-1),arc(i+1,-1),arc(i+1,1),arc(i,1),red);
      g.face([x,1.51,z+.32],arc(i,1),arc(i+1,1),null,red);
      g.face([x,1.51,z-.32],arc(i+1,-1),arc(i,-1),null,red);
    }
    // Keep the snow in contact with the curved cap, even at the sides.
    g.drift(x,1.853,z,.196,.14,.28,ice,18);
    for(const side of [-1,1]){
      const at=(u,y,v)=>[x+side*u,y,z+side*v];
      const box=(u,y,v,w,h,d,c,m=0)=>g.box(...at(u,y,v),w,h,d,c,m);
      const brass=0xd0974c;
      // Rolled brass around the hood, a recessed mail slot and a sloped lip.
      const arc=i=>at(.382*Math.cos(i*Math.PI/20),1.51+.382*Math.sin(i*Math.PI/20),.326);
      for(let i=0;i<20;i++)g.rod(arc(i),arc(i+1),.012,brass,6);
      box(0,1.345,.312,.625,.179,.03,dark);
      box(0,1.345,.329,.538,.105,.01,0x210e18);
      for(const s of [-1,1]){
        box(.29*s,1.345,.344,.048,.156,.061,brass);
        box(0,1.345+s*.062,.342,.545,.03,.06,trim);
        box(.371*s,.996,.309,.023,.89,.02,dark);
        for(const y of [1.31,1.38])box(.29*s,y,.379,.014,.014,.012,0x593022);
      }
      g.face(at(-.316,1.442,.305),at(.316,1.442,.305),at(.316,1.418,.414),at(-.316,1.418,.414),brass);
      box(0,1.411,.411,.641,.019,.022,trim);
      // Flush collection door with two barrel hinges and a key escutcheon.
      box(0,.887,.308,.674,.648,.022,dark);
      box(0,.887,.32,.633,.602,.022,0xb11e33);
      for(const y of [.701,1.092]){
        box(-.319,y,.336,.095,.063,.017,brass);
        g.rod(at(-.321,y-.054,.354),at(-.321,y+.054,.354),.017,trim,8);
      }
      const disc=(u,y,v,r,c)=>g.rod(at(u,y,v),at(u,y,v+.008),r,c,16,0);
      disc(0,.674,.337,.049,trim);
      disc(0,.682,.346,.015,iron);
      box(0,.665,.349,.012,.031,.01,iron);
      box(0,.93,.337,.492,.309,.017,brass);
      box(0,.93,.349,.461,.277,.01,0xffe5b3,1);
      for(const s of [-1,1]){
        g.rod(at(s*.23,1.064,.357),at(0,.901,.357),.01,red);
        g.rod(at(s*.23,.797,.357),at(s*.063,.942,.357),.007,red);
      }
      disc(0,.903,.362,.036,red);
      disc(0,.903,.37,.017,trim);
      disc(0,1.695,.325,.084,dark);
      disc(0,1.695,.336,.068,trim);
      g.point(...at(0,1.695,.36),0xffce75,.079,1.27);
    }
    g.glow(x,2,z,0xffba62,1.9,.48);
    g.pool(x,z,2.1,2.3,'#ff9854',.53);
  }
}
