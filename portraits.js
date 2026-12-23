'use strict';

// Each column is a different face. Eyelids, lashes and brows share the UVs
// of the cheeks, so a blink follows the same curved surface in every view.
const winterStyles=[
  {name:'莓果红',coat:0xb52e49,trim:0xffecd1,scarf:0xffddad,mitt:0xb73844,hair:0x743841,shine:0xeb9b76,iris:['#48213f','#b34530','#ffbd53']},
  {name:'松针绿',coat:0x196965,trim:0xffefce,scarf:0xe86747,mitt:0xce513d,hair:0x303056,shine:0x9999dc,iris:['#16274a','#1b849a','#8effd2']},
  {name:'月光蓝',coat:0x40519a,trim:0xf5f2ff,scarf:0xd9edff,mitt:0x5967a7,hair:0xc6c1dc,shine:0xfffbec,iris:['#242359','#4466ba','#98efff']},
  {name:'奶油白',coat:0xeee0ce,trim:0xfff7ec,scarf:0xa93557,mitt:0xa93557,hair:0xd88853,shine:0xffe69f,iris:['#482345','#a3519e','#ffcdec']}
];
function portraitAtlas(){
  const canvas=document.createElement('canvas');
  canvas.width=2048;canvas.height=1024;
  const g=canvas.getContext('2d');
  function path(d,fill,stroke,w){
    const p=new Path2D(d);
    if(fill){g.fillStyle=fill;g.fill(p)}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke(p)}
  }
  function oval(x,y,w,h,color){
    g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();
  }
  function fade(x,y,r,c){
    const f=g.createRadialGradient(x,y,0,x,y,r);
    f.addColorStop(0,c);f.addColorStop(1,c.slice(0,7)+'00');
    oval(x,y,r,r,f);
  }
  g.lineCap='round';
  for(let k=0;k<4;k++)for(let shut=0;shut<2;shut++){
    g.save();g.translate(k*512,shut*512);
    const base=g.createLinearGradient(0,100,0,500);
    for(const [p,c] of [[0,'#d78783'],[.32,'#ffdfcd'],[.75,'#ffecdb'],[1,'#ffd6c0']])base.addColorStop(p,c);
    g.fillStyle=base;g.fillRect(0,0,512,512);
    for(const side of [-1,1]){
      g.save();g.translate(256,0);g.scale(side,1);
      g.save();g.translate(0,342);g.scale(1,.56);
      fade(137,0,88,'#ff726c91');
      g.restore();
      for(let i=0;i<4;i++)path('M'+(105+i*12)+' 334l-5 10',null,'#d55d624e',2.6);
      path('M51 214 Q106 176 161 205 Q118 187 51 221Z','#80464d');
      if(shut){
        path('M42 286 Q94 221 164 272 L185 258 L165 282 Q109 239 42 286Z','#4c273c');
        path('M54 286 Q93 250 155 275',null,'#552038',5);
      }else{
        const outline='M46 284 C59 225 132 215 164 246 Q166 305 113 313 Q61 322 46 284Z';
        path(outline,'#fffafa');
        g.save();g.clip(new Path2D(outline));
        const iris=g.createLinearGradient(0,232,0,314);
        const [dark,mid,light]=winterStyles[k].iris;
        for(const [p,c] of [[0,dark],[.35,dark],[.71,mid],[1,light]])iris.addColorStop(p,c);
        oval(99,267,43,52,'#392239');oval(99,267,39,48,iris);
        oval(99,260,19,31,dark);
        path('M69 280 Q93 315 130 280 Q118 320 89 311 Q69 306 69 280Z',light);
        oval(100,280,11,6,mid);oval(115,295,7,5,'#fff7c0');
        path('M41 280 Q80 246 166 262 L179 208 L45 208Z','#34204b43');
        g.restore();
        path('M41 286 Q63 216 149 228 L174 215 L166 233 L188 228 L161 251 Q95 214 41 286Z','#3b2336');
        path('M94 234 Q150 216 165 249 Q166 268 155 276 Q165 244 94 234Z','#3b2336');
        path('M142 232 L153 215 L150 232Z','#4c2439');
        path('M62 303 Q94 326 136 307',null,'#a85557',2.3);
        oval(79,252,12,10,'#fffefa');oval(72,266,4,4,'white');
        oval(126,280,4,4,'white');
      }
      g.restore();
    }
    path('M253 339l-4 10 9 2',null,'#db8683',3.5);
    oval(257,340,4,3,'#fff9ef');
    path('M225 394 Q254 410 286 391',null,'#a14e59',4);
    path('M242 408 Q255 413 265 407',null,'#ffb7aa',3);
    g.restore();
  }
  return canvas;
}

// One lighting model for the wardrobe, street and glass. The face has painted
// shading, while wool and hair get different bands of light and a cool edge.
const winterMaterial=`
  uniform sampler2D portraits;
  vec3 costume(vec3 albedo,vec3 tile,vec3 normal,vec3 toEye){
    vec3 n=normalize(normal),v=normalize(toEye);
    float rim=1.-smoothstep(.04,.36,abs(dot(n,v)));
    float key=dot(n,normalize(vec3(-.49,.82,.38)));
    if(tile.z>5.5&&tile.z<6.5){
      return texture2D(portraits,tile.xy).rgb*(.965+.05*key);
    }
    float diffuse=smoothstep(-.29,-.18,key);
    float silk=smoothstep(.45,.57,key);
    vec3 shade=mix(vec3(.58,.56,.71),vec3(.91,.90,.99),diffuse);
    shade+=vec3(.14,.12,.06)*silk;
    vec3 c=albedo*shade;
    if(tile.z>6.5)c+=vec3(.079,.055,.069)*smoothstep(.87,.95,dot(n,normalize(v+vec3(-.15,.69,.04))));
    return c+vec3(.15,.19,.235)*rim;
  }
`;
