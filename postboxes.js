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
    g.drift(x,1.84,z,.42,.15,.44,ice,18);
    for(const side of [-1,1]){
      const face=z+side*.34;
      g.box(x,1.345,face+side*.012,.61,.16,.055,trim);
      g.box(x,1.34,face+side*.044,.52,.088,.018,0x30142a);
      g.box(x,.9,z+side*.31,.49,.31,.035,0xffedc7,1);
      for(const sign of [-1,1])g.rod([x+sign*.24,1.045,face],[x,.855,face],.014,red);
      g.point(x,1.695,face+side*.03,0xffce75,.105,1.65);
    }
    g.glow(x,2,z,0xffba62,1.9,.48);
    g.pool(x,z,2.1,2.3,'#ff9854',.53);
  }
}
