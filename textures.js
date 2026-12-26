'use strict';
function randomSource(seed) {
  let state=seed;
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
}

function surface(size){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  return canvas.getContext('2d');
}

function noiseTexture(){
  const rng=randomSource(4481), image=new ImageData(512,512);
  for(let i=0;i<image.data.length;i+=4){
    image.data[i]=rng()*255;
  }
  // Periodic noise at two scales, plus a fine independent channel.
  for(const [ch,size] of [[1,16],[2,64]]){
    const field=Float32Array.from({length:size*size},rng);
    const sample=(x,y)=>field[(y%size)*size+x%size];
    const mix=(a,b,f)=>a+(b-a)*f*f*(3-2*f);
    for(let i=0;i<512*512;i++){
      const x=(i%512)*size/512,y=Math.floor(i/512)*size/512;
      const a=Math.floor(x),b=Math.floor(y);
      const row=j=>mix(sample(a,j),sample(a+1,j),x-a);
      image.data[4*i+ch]=mix(row(b),row(b+1),y-b)*255;
    }
  }
  // Alpha holds a seamless running bond. The upper bevel catches light
  // and the joint under each course stays in shadow. Keep RGB independent
  // by uploading the ImageData directly, without canvas premultiplication.
  const tones=Float32Array.from({length:8*16},()=>rng()*42-21);
  for(let y=0;y<512;y++){
    const row=y>>5,v=y%32;
    for(let x=0;x<512;x++){
      const u=(x+(row%2)*32)%512,i=(y*512+x)*4;
      const stock=tones[row*8+(u>>6)];
      const edge=Math.min(u%64,63-u%64,v,31-v);
      const bevel=edge===0?-59:edge===1?-23:v===29?27:v===2?-15:0;
      image.data[i+3]=134+stock+bevel+(image.data[i+2]-128)*.09;
    }
  }
  return image;
}

// One texture for shopfronts, lit rooms and the church. UVs are inset to keep
// neighbouring panels out of the visible area when viewed obliquely.
function winterAtlas(){
  const g=surface(2048);
  const rng=randomSource(107);
  const pi=Math.PI;
  function rect(x,y,w,h,fill) {g.fillStyle=fill;g.fillRect(x,y,w,h)}
  function circle(x,y,r,fill) {
    g.fillStyle=fill; g.beginPath();g.arc(x,y,r,0,2*pi);g.fill();
  }
  function letters(text,x,y,size,fill,font='Georgia, "Yu Gothic", Meiryo, sans-serif'){
    g.font=size+'px '+font;g.textAlign='center';g.fillStyle=fill;g.fillText(text,x,y,485);
  }
  function gradient(colors){
    const p=g.createLinearGradient(0,0,0,512);
    colors.forEach((c,i)=>p.addColorStop(i/(colors.length-1),c));return p;
  }
  function pane(i){
    const hot=i===1||i===3||i===14;
    const a=hot?['#995536','#ffd99d','#ffd089','#703e31']:i===0?
      ['#122234','#26394b','#3c4d60','#101d30']:['#546172','#e9ead5','#d4c3ac','#535065'];
    rect(0,0,512,512,gradient(a));
    if(i===3){
      // A bakery interior with pendant lights and a display counter.
      rect(0,0,512,512,gradient(['#241e22','#996343','#efad6e','#89482b','#342627']));
      for(let j=0;j<3;j++){
        rect(0,175+58*j,512,10,'#513526');
        for(let k=0;k<16;k++) rect(32*k,141+j*58+rng()*15,18,29,rng()>.5?'#66442d':'#b58350');
      }
      rect(0,270,512,215,'#583728');rect(0,291,512,107,'#ab734c');rect(0,287,512,6,'#ffdf91');
      for(let j=0;j<18;j++) circle(j*29,323+Math.floor(rng()*2)*32,13,'#f4bb7b');
      for(const x of [78,256,434]) {
        const shade=g.createRadialGradient(x,126,0,x,126,116);
        shade.addColorStop(0,'#ffdf9d'); shade.addColorStop(1,'#ffa64e00');rect(x-116,10,232,232,shade);
        rect(x,0,2,91,'#392829');circle(x,103,15,'#fffee6');circle(x,91,31,'#3b2923');rect(x-28,102,56,14,'#fff3bd');
      }
    } else {
      rect(0,0,512,43,'#100f2557');
      rect(48,66,365,6,'#06091232');
      if(i===1||i===2) rect(104,97,262,7,'#fffae5');
      if(i===14) {
        rect(239,0,3,123,'#482d27');circle(239,129,28,'#fff4d1');
        rect(110,353,290,156,'#412b23');
        for(let k=0;k<12;k++) circle(158+rng()*26,340-rng()*75,8,'#4a3523');
      }
      for(let x=0;x<512;x+=3){
        if(i===14&&x>110&&x<377)continue;
        rect(x,0,3,512,'rgba(22,24,41,'+(.07+.06*Math.sin(x*.2)+.09*rng())+')');
      }
      if(i===2||i===0) for(let j=0;j<52;j++) rect(0,j*10,512,3,'#12172a42');
      if(i===1)rect(340,0,26,512,'#562c1d82');
    }
    for(const x of [0,512]){
      const shadow=g.createLinearGradient(x,0,x+(x?-1:1)*78,0);
      shadow.addColorStop(0,'#11152577');shadow.addColorStop(1,'#10152900');
      rect(x?434:0,0,78,512,shadow);
    }
  }
  function clock(){
    circle(256,256,255,'#192237');circle(256,256,239,'#a48255');
    circle(256,256,230,'#3a3532');circle(256,256,217,'#ffdf99');circle(256,256,190,'#ffefc7');
    g.translate(256,256);
    for(let j=0;j<60;j++){
      rect(-3,-212,6,j%5===0?21:10,'#573b2f');g.rotate(pi/30);
    }
    for(const [j,v] of ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'].entries()){
      letters(v,160*Math.sin(j*pi/6),-160*Math.cos(j*pi/6)+18,48,'#332728');
    }
  }
  function tracery(round){
    const palette=['#7abcdd','#ea9073','#fad292','#ffe6aa','#fcf2ca','#c16b6c'];
    if(round){
      g.translate(256,256);circle(0,0,255,'#1d2734');
      for(let i=0;i<16;i++){
        g.rotate(pi/8);
        for(let j=0;j<3;j++)circle(0,-80-j*64,14+j*10,palette[(i%2)*2+j]);
        rect(-10,-173,20,96,'#ffd19c');
      }
      circle(0,0,51,'#fff3b1');
    } else {
      g.beginPath();g.moveTo(0,512);g.lineTo(0,174);
      g.quadraticCurveTo(15,60,256,0);g.quadraticCurveTo(495,60,512,174);
      g.lineTo(512,512);g.clip();
      rect(0,0,512,512,'#141e2c');
      for(let j=0;j<14;j++)for(let k=0;k<8;k++){
        rect(14+k*61,6+j*37,55,33,palette[Math.floor(rng()*6)]);
      }
      for(const x of [0,160,320,480]) rect(x,73,26,450,'#302832');
      for(const y of [118,301,477]) rect(0,y,512,9,'#342d31');
      circle(255,84,64,'#25222a');circle(255,84,47,'#ffd49e');
    }
  }
  for(let i=0;i<16;i++){
    g.save();g.translate(512*(i%4),512*Math.floor(i/4));
    g.beginPath();g.rect(0,0,512,512);g.clip();
    if(i<4||i===14) pane(i);
    if(i>=4&&i<8) {
      const j=i-4;
      rect(0,0,512,512,['#3c2b25','#272f36','#17403f','#42262a'][j]);
      for(const y of [35,469]) rect(13,y,486,5,'#dbb57a');
      g.scale(1,3.0);letters(['雪灯り珈琲','北 星 堂','もみの木','冬 の パ ン'][j],87+169,92,63,'#ffe9b9');
      letters(['Y U K I A K A R I   C A F É','H O K U S E I   B O O K S','F L O W E R S','B O U L A N G E R I E'][j],256,132,21,'#e7c28e');
    }
    if(i===8) clock();
    if(i===9||i===10) tracery(i===10);
    if(i===11){
      rect(0,0,512,512,'#201d22');
      for(let j=0;j<14;j++)rect(36*j+7,0,33,512,j%2?'#57352a':'#4b2e28');
      for(let x of [12,262]){
        rect(x,10,236,248,'#201f26');rect(x+12,20,211,221,'#ffbe71');
        for(let j=1;j<4;j++)rect(x+j*58,20,7,215,'#332825');
        for(let j=1;j<4;j++)rect(x,j*59,236,6,'#332825');
      }
      // Keep the upper openings aligned with leafGlass. The recessed lower
      // panels sit behind the moving metal pulls, one on each leaf.
      for(const x of [12,262]){
        rect(x,255,236,252,'#79432e');
        rect(x+10,265,216,229,'#3e2424');
        rect(x+14,269,208,220,'#c08249');
        rect(x+17,272,202,214,'#613526');
        for(let i=0;i<5;i++){
          const u=x+22+i*39;
          rect(u,279,36,198,i%2?'#85482c':'#77402c');
          rect(u+2,279,2,198,'#a86138');
          for(let j=0;j<8;j++)rect(u+6+(j*17+i*7)%26,285+j*21,1,17,'#653224');
        }
        rect(x+20,478,196,5,'#e0a963');
        rect(x+6,495,224,8,'#ad774e');
        for(const dx of [19,217])circle(x+dx,499,3,'#ffe4a0');
        const pull=x===12?221:291;
        rect(pull-13,290,26,84,'#422529');
        rect(pull-10,293,20,78,'#a56636');
        for(const y of [298,365]){
          circle(pull,y,8,'#efbd69');circle(pull,y,5,'#70462f');
        }
      }
      rect(252,0,10,512,'#241e20');
    }
    if(i===12){
      rect(0,0,512,512,'#b2b9b8');rect(17,18,478,274,'#e3f3f8');
      for(let j=0;j<3;j++){
        for(let k=0;k<11;k++){
          const x=28+k*42,y=37+j*88;
          rect(x,y,28,43,['#a33338','#4288af','#439084','#ecb659'][Math.floor(rng()*4)]);
          rect(x,y+8,28,6,'#e4e1cf');rect(x+5,y-4,18,5,'#6a7782');rect(x+3,y+53,23,6,'#3b647b');
        }
        rect(21,105+j*88,470,5,'#375568');
      }
      rect(291,309,180,49,'#182834');rect(22,316,226,30,'#b3413c');
      rect(36,405,440,60,'#314457');rect(49,412,408,42,'#132134');
    }
    if(i===13){
      // Give each board a bleed on both sides of the atlas strip.
      const boards=[['教 会 通 り','KYOKAI-DORI','#214b73'],['星 の 鐘','SEVEN BELLS','#20395b'],
        ['贈 り 物','RIBBONS & GIFTS','#265542'],['冬 の パ ン','WINTER BAKERY','#803631'],
        ['雪 灯 り 珈 琲','COCOA & COFFEE','#532d33'],['も み の 木','FOREST ORNAMENTS','#204849'],
        ['雪 夜 茶 房','WINTER TEA HOUSE','#31483a'],['雪 松 旅 館','CEDAR LODGE','#61343b'],
        ['木 の 玩 具','TINSEL TOYS','#294c6a'],['営 業 中','O P E N','#704026'],
        ['Hot cocoa','★   Coffee   ·   Cocoa   ·   Tea   ★','#243634'],['Fresh bread','★   Baked here daily   ★','#40332e']];
      g.scale(1,512/(85*boardRows));
      boards.forEach(([name,sub,color],j)=>{
        const y=j*85,ink=j?'#ffe6ad':'#e7f6ff';
        rect(0,y,512,86,color);
        rect(18,y+6,476,1.6,ink);rect(18,y+77,476,1.6,ink);
        g.save();g.scale(1.55,1);
        if(j>=10){
          g.font='italic bold 40px Georgia, cursive';g.textAlign='center';g.fillStyle=ink;
          g.fillText(name,165,y+46,280);
        }else letters(name,165,y+46,39,ink);
        letters(sub,165,y+69,17,ink);
        g.restore();
        for(const x of [35,477]){
          rect(x-1,y+31,2,22,ink);rect(x-9,y+41,18,2,ink);circle(x,y+42,4,ink);
        }
      });
      const digits=(boardRows-1)*85;
      rect(0,digits,512,85,'#173344');
      for(let j=0;j<10;j++)letters(String(j),(j+.5)*51.2,digits+65,65,'#ffecb4','Georgia, serif');
    }
    if(i===15){
      rect(0,0,512,512,'#802d39');
      for(let j=0;j<55;j++)circle(rng()*512,rng()*512,rng()*3,'#efc6a0');
      g.scale(1,.52);
      letters('Merry',256,204,102,'#fff4d1');letters('Christmas',256,329,103,'#fff4d1');
      letters('12 . 24',256,902,62,'#fff4d1');
      g.translate(256,602);
      for(let j=0;j<6;j++){
        rect(-6,0,12,164,'#ffe9c8');
        for(let k of [-1,1]) {g.save();g.translate(0,79);g.rotate(.76*k);rect(-4,0,8,74,'#ffe9c8');g.restore()}
        g.rotate(pi/3);
      }
    }
    g.restore();
  }
  return g.canvas;
}

// One sheet for all the upper windows. Draw at 480 x 224 in each cell,
// leaving an eight-texel gutter at the edges for the oblique mip levels.
// Rows are paired: rear walls, furniture, sill decorations, then the
// ceiling and returns. The two middle pairs have real alpha cutouts.
function upperAtlas(){
  const g=surface(1024),rand=randomSource(344912);
  const ink='#231e2a',walnut='#562e29',brass='#d29651',cream='#fff3b8',pine='#183f38';
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  function oval(x,y,w,h,c,a=0){
    g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,a,0,Math.PI*2);g.fill();
  }
  function shape(c,...p){
    g.fillStyle=c;g.beginPath();
    for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
    g.fill();
  }
  function fade(y,h,...colors){
    const fill=g.createLinearGradient(0,y,0,y+h);
    colors.forEach((c,i)=>fill.addColorStop(i/(colors.length-1),c));
    return fill;
  }
  function halo(x,y,r,color='#ffbd5b'){
    const fill=g.createRadialGradient(x,y,0,x,y,r);
    fill.addColorStop(0,color+'d0');fill.addColorStop(.4,color+'62');fill.addColorStop(1,color+'00');
    rect(x-r,y-r,r*2,r*2,fill);
  }
  function local(x,y,scale,draw){
    g.save();g.translate(x,y);g.scale(scale,scale);draw();g.restore();
  }
  function star(x,y,r){
    const p=[];
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5,d=i%2?r*.46:r;
      p.push(x+d*Math.sin(a),y-d*Math.cos(a));
    }
    halo(x,y,2.4*r);shape(cream,...p);
    for(let i=0;i<20;i+=4)shape('#ffbf51',x,y,...p.slice(i,i+4));
    oval(x,y,r*.2,r*.2,'#ffffed');
  }
  function books(x,y,w,h){
    const spines=['#a24d37','#bd763d','#517068','#e4ac66','#58303b','#39505c','#87634b'];
    for(let u=x;u<x+w-9;){
      const d=5+rand()*9,t=h*(.6+rand()*.38);
      rect(u,y-t,d,t,spines[Math.floor(rand()*spines.length)]);
      rect(u,y-t+4,d-1,2,'#f8e6a889');rect(u,y-8,d-1,2,'#2b172c70');
      u+=d+1;
    }
  }
  function plant(x,y,size){
    local(x,y,size,()=>{
      for(let i=0;i<18;i++){
        const a=i*2.4,u=34*Math.sin(a),v=-30-65*rand();
        shape('#494429',0,-15,3,-15,u,v);
        oval(u,v,8,18,i%3===0?'#73824b':i%2?pine:'#2a5445',Math.sin(a)*1.2);
      }
      shape(walnut,-22,-28,22,-28,16,0,-15,0);rect(-24,-31,48,7,'#ba653b');
      rect(-13,-24,6,19,'#955034');
    });
  }
  function bow(x,y,s){
    local(x,y,s,()=>{
      shape('#922331',-18,-10,18,10,18,-10,-18,10);
      for(const side of [-1,1]){
        oval(10*side,-2,10,7,'#bb3431',-.44*side);
        shape('#a8202c',0,0,7*side,2,15*side,27,6*side,22);
      }
      oval(0,1,5,6,'#ea6041');
    });
  }
  function wreath(x,y,r){
    for(let i=0;i<42;i++){
      const a=i*2.4,u=x+Math.sin(a)*r,v=y+Math.cos(a)*r;
      oval(u,v,r*.24,r*.43,i%2?pine:'#306049',-a+.8);
      if(!(i%3))oval(u,v,r*.118,r*.118,i%2?'#fbc056':'#e04d34');
    }
    bow(x,y+r,r/35);
  }
  function parcel(x,y,w,h,c){
    rect(x,y-h,w,h,c);rect(x-2,y-h,w+4,6,'#fddca34a');
    rect(x+w*.4,y-h,w*.15,h,brass);bow(x+w*.48,y-h,.65);
  }
  function tree(x,y,scale){
    local(x,y,scale,()=>{
      halo(0,-109,119);
      rect(-13,-39,26,39,walnut);
      for(let i=5;i>=0;i--){
        const v=-170+i*22,w=19+i*9;
        for(let j=-4;j<=4;j++){
          const u=j*w/4,h=v+46-Math.abs(j)*2+rand()*7;
          shape(j%2?'#153532':'#21513b',0,v-15,u-8,h-8,u,h+2,u+7,h-7);
        }
        for(let j=-3;j<=3;j++){
          const u=w*(j+.35*(i%2))/4,h=v+36-u*u*8/(w*w);
          if((j+i)%3===0)oval(u,h,5,6,i%2?'#c83e25':'#ce9345');
          else{halo(u,h,11);oval(u,h,2.8,2.8,cream)}
        }
      }
      star(0,-184,19);
      parcel(-53,0,47,29,'#992b2b');parcel(-16,0,57,36,'#376668');parcel(29,0,32,21,'#bd6643');
    });
  }
  function lamp(x,y,r,style=0,top=0){
    if(top<y){
      rect(x-2,top,4,y-top,ink);rect(x-10,top,20,5,walnut);
    }
    halo(x,y+6,r*2.9,'#ffcb74');
    if(style===1){
      oval(x,y,r,r,cream);oval(x-r*.23,y-r*.2,r*.64,r*.62,'#fffee0');
      for(let i=-2;i<=2;i++)rect(x-r*.87,y+i*r*.3,r*1.74,2,'#d69e5944');
    }else if(style===2)star(x,y,r);
    else{
      shape(fade(y-r,r,'#96502f','#ffc572','#ffecab'),x-r*.52,y-r*.81,x+r*.52,y-r*.81,x+r,y,x-r,y);
      oval(x,y,r,r*.19,'#ffffdf');rect(x-6,y-r*.93,12,r*.17,brass);
    }
  }
  function painting(x,y,w,h){
    rect(x-7,y-7,w+14,h+17,walnut);rect(x-4,y-4,w+8,h+8,brass);
    rect(x,y,w,h,fade(y,h,'#1e3d57','#94b2bd','#f9dfa2'));
    oval(x+.72*w,y+h*.32,h*.13,h*.13,cream);
    shape('#527589',x,y+h*.77,x+w*.37,y+h*.35,x+w,y+h*.86,x+w,y+h,x,y+h);
    shape('#d0e3db',x,y+h,x+w*.69,y+h*.63,x+w,y+h*.78,x+w,y+h);
    for(let j=0;j<4;j++){
      const u=x+w*(.16+j*.17);
      shape('#234450',u-w*.09,y+h,u,y+h*(.63-.22*rand()),u+w*.09,y+h);
    }
  }
  function bookcase(x,w){
    rect(x,19,w,207,walnut);rect(x+6,25,w-12,190,'#392029');
    for(let i=0;i<4;i++){
      const y=67+i*45;
      books(x+9,y,w-24,38);
      rect(x+2,y,w-4,5,'#9c5636');rect(x+2,y,w-4,2,brass);
    }
  }
  function rear(i){
    const paint=['#f7c586','#bb6844','#ffe4ad','#ffcb88','#c27952','#ecc27f','#d1bca2','#a57a60'][i];
    rect(-16,-16,512,256,fade(0,224,'#955334',paint,paint,'#784333'));
    rect(0,144,480,80,walnut);rect(0,144,480,7,'#985334');
    for(let x=6;x<480;x+=37)rect(x,152,3,72,'#381f29');
    if(i===0){
      for(const x of [7,115,342])bookcase(x,104);
      painting(243,53,76,85);
    }else if(i===1){
      // Plaster chimney breast, brass rail and stocking hooks.
      rect(144,0,192,224,'#9c4939');rect(152,0,176,224,'#c16540');
      for(let j=0;j<13;j++)rect(154,16*j,172,2,'#84433480');
      rect(157,125,166,99,'#66332a');rect(177,140,126,84,ink);
      for(let j=0;j<11;j++){
        const u=182+j*10;
        shape('#ffab36',u,212,u+3,171+22*rand(),u+16,212);
      }
      halo(240,194,58);rect(130,115,220,13,walnut);rect(128,114,224,3,brass);
      wreath(240,61,29);
      for(const x of [154,296]){
        rect(x,126,18,30,'#9e222e');rect(x,149,27,12,'#9e222e');rect(x,125,18,7,cream);
      }
      painting(28,53,78,63);plant(414,191,1);
    }else if(i===2){
      for(let j=0;j<3;j++)painting(70+j*125,j===1?24:45,100,j===1?106:74);
      rect(50,153,376,71,'#6e3930');rect(45,148,386,8,brass);
      plant(40,148,.58);books(347,149,72,25);
    }else if(i===3){
      for(let x=16;x<449;x+=76){
        rect(x,12,73,67,'#26524b');rect(x+7,18,59,54,'#396759');rect(x+31,64,15,3,brass);
      }
      rect(15,79,452,4,cream);
      rect(35,94,165,4,walnut);
      for(let j=0;j<4;j++){
        const x=54+j*41;
        rect(x-2,97,4,23,ink);oval(x,120,13,14,'#92452f');oval(x+2,117,9,10,'#ce6d32');
      }
      for(let j=0;j<6;j++)rect(274+j*25,113+7*(j%3),21,41,j%2?'#a54b33':'#ede3c0');
      rect(3,143,474,12,'#44242a');plant(443,143,.53);
    }else if(i===4){
      oval(143,96,85,78,walnut);rect(58,96,170,128,walnut);
      oval(143,98,76,70,'#623b32');rect(67,98,152,126,'#623b32');
      rect(74,91,139,132,fade(91,135,'#ffc37c','#ffeba9','#ad5134'));
      rect(73,91,139,7,walnut);rect(171,94,23,130,'#c7794d');
      lamp(126,144,16,1,98);painting(281,37,134,79);
      rect(280,142,139,82,'#2d5249');plant(366,142,.64);
    }else if(i===5){
      for(let x=0;x<480;x+=24)rect(x,0,4,144,'#ad67384c');
      for(const y of [86,148]){
        rect(26,y,237,8,walnut);
        for(let j=0;j<4;j++)plant(59+j*57,y,.35+rand()*.22);
      }
      oval(360,68,41,41,walnut);oval(360,68,36,36,cream);
      for(let j=0;j<12;j++)oval(360+30*Math.sin(j*Math.PI/6),68+30*Math.cos(j*Math.PI/6),2,2,walnut);
      shape(ink,357,70,361,41,364,66,380,79,377,82);
    }else if(i===6){
      rect(15,24,287,122,'#794430');rect(21,30,275,110,'#f1deb9');
      for(let j=0;j<4;j++){
        const x=29+j*65,y=45+j%2*27;
        rect(x,y,53,54,j%2?'#88adac':'#d6a069');
        for(let t=0;t<4;t++)rect(x+7,y+12+t*9,18+rand()*28,3,'#263f55a8');
      }
      bookcase(319,141);
    }else{
      rect(24,24,432,125,fade(22,126,'#233750','#809eae'));
      for(let j=0;j<21;j++){
        const y=62+rand()*74,x=27+j*20;
        rect(x,y,21,148-y,'#30394d');
        for(let t=y+9;t<143;t+=13)if(rand()<.62)rect(x+6,t,8,5,brass);
      }
      for(const x of [23,135,240,345,446])rect(x,24,11,126,ink);
      rect(24,52,432,6,ink);plant(72,164,.7);
    }
    rect(0,0,480,10,walnut);rect(0,10,480,3,brass);
    halo(i%2?95:334,58,147,'#ffdc8e');
    rect(0,0,480,224,fade(0,224,'#2b151e60','#46213600','#33182708','#23162284'));
    for(const x of [0,480]){
      const v=x?-1:1,edge=g.createLinearGradient(x,0,x+v*46,0);
      edge.addColorStop(0,'#160f2189');edge.addColorStop(1,'#44213100');
      rect(x,0,v*46,224,edge);
    }
  }
  function sofa(x,y,w,c){
    rect(x+6,y+33,w-12,45,ink);
    rect(x,y+15,w,39,c);rect(x+15,y,w-30,22,c);
    for(const u of [x+16,x+w-16])oval(u,y+15,16,15,c);
    rect(x+15,y,w-30,3,'#ffce8550');
    for(let j=1;j<4;j++)oval(x+j*w/4,y+21,3,3,'#25192777');
    for(const d of [-1,1]){
      const u=x+w*.5+d*(w*.5-17);
      rect(u-16,y+31,32,34,'#412331');oval(u,y+31,16,8,c);
      local(u-d*32,y+33,.92,()=>{
        g.rotate(.36*d);rect(-16,-16,32,32,d===1?'#c97a47':'#d5aa72');
        rect(-13,-15,4,31,'#f9d684');
      });
    }
    rect(x+31,y+46,w-62,13,'#34232b');
  }
  function furniture(i){
    // Keep the light sources high enough to see from the pavement.
    if(i===0){
      lamp(336,68,38);sofa(117,146,265,'#803638');plant(62,223,1.27);
    }else if(i===1){
      lamp(125,53,27,1);sofa(62,150,150,'#245050');
      rect(383,83,7,140,ink);rect(357,215,59,9,ink);
      lamp(387,101,39,0,101);books(236,178,76,28);rect(230,178,89,46,walnut);
    }else if(i===2){
      lamp(167,71,26,1);lamp(307,48,32,1);
      rect(74,157,330,13,walnut);rect(73,155,332,4,brass);
      for(const x of [91,367])rect(x,169,13,55,ink);
      for(const x of [127,293]){
        rect(x,131,66,93,'#35202a');rect(x+9,145,48,12,walnut);
      }
      oval(241,148,22,8,pine);plant(242,155,.5);
    }else if(i===3){
      lamp(123,75,35,2);tree(346,224,1);sofa(21,163,146,'#884437');
    }else if(i===4){
      tree(96,224,.88);lamp(369,56,29);
      rect(224,161,234,64,'#442127');rect(219,157,243,7,'#916244');
      books(246,157,111,42);plant(407,157,.7);
    }else if(i===5){
      lamp(288,74,32,1);lamp(355,43,19,1);
      plant(75,223,1.54);plant(155,223,.95);sofa(215,151,230,'#36534c');
    }else{
      for(const x of [110,373])rect(x,0,3,i===6?53:29,ink);
      const h=i===6?50:27;
      rect(80,h,327,11,ink);rect(85,h+8,317,6,cream);
      for(const x of [122,238,353])halo(x,h+14,53,'#ffd38a');
      rect(25,153,425,10,walnut);
      for(const x of [39,429])rect(x,162,11,63,ink);
      for(const x of i===6?[125,352]:[193]){
        rect(x-42,91,84,54,ink);rect(x-6,143,12,11,ink);
        rect(x-36,96,72,42,i===6?'#5995b0':'#294056');
        rect(x-30,103,23,28,'#c4e5ea');rect(x+1,103,29,4,'#e3c09c');
        oval(x+40,172,38,39,ink);rect(x+2,170,76,54,ink);
      }
      if(i===7){plant(367,153,.79);books(39,153,78,31)}
    }
  }
  function sill(i){
    if(i===0||i===3){
      // A scalloped strand hangs above the glass, with a few paper stars.
      const height=x=>10+34*Math.abs(Math.sin(x*Math.PI/240));
      for(let x=0;x<=480;x+=3){
        const h=height(x);
        oval(x,h,3,2,i?pine:walnut);
        if(i)oval(x,h+3,5,11,x%2?pine:'#37644b',x%2?.76:-.71);
        if(!(x%24)){halo(x,h+5,18);oval(x,h+5,4,4,cream)}
      }
      if(i){
        bow(240,18,1.37);parcel(65,222,58,42,pine);parcel(104,222,47,31,'#9e3331');
      }else for(const x of [76,389])lamp(x,height(x)+39,19,2);
    }else if(i===1){
      plant(398,218,.81);books(303,218,60,38);
    }else if(i===2){
      // Cathedral roofs and lit casements on the ledge.
      for(let j=0;j<4;j++){
        const x=53+j*52,y=187-j%3*12;
        rect(x,y,39,34+j%3*12,j%2?'#7e4231':'#27504c');
        shape('#502625',x-6,y+1,x+19,y-22,x+44,y+1);
        rect(x+29,y-19,6,16,walnut);
        for(let t=0;t<2;t++)rect(x+7+t*17,y+6,9,14,cream);
        halo(x+15,y+11,24);
      }
      tree(305,218,.52);
    }else if(i===4){
      rect(91,0,5,57,walnut);wreath(93,84,32);plant(351,217,.63);
    }else if(i===5){
      // Curled tail, back and pointed ears of a cat watching the street.
      g.beginPath();g.moveTo(182,207);g.bezierCurveTo(113,213,103,171,125,164);
      g.strokeStyle=ink;g.lineWidth=11;g.lineCap='round';g.stroke();
      oval(198,194,42,25,ink);oval(220,170,20,33,ink);
      oval(219,141,21,17,ink);
      shape(ink,200,142,199,120,216,133,237,119,236,143);
      rect(202,155,34,5,'#bf382d');
      for(const x of [211,227])oval(x,141,2.5,3,brass);
      lamp(393,94,24,2);
    }else if(i===6){
      for(let j=-2;j<=2;j++){
        const x=124+j*24,y=142+Math.abs(j)*19;
        rect(x-4,y,9,221-y,walnut);rect(x-4,y,9,11,brass);
        halo(x,y-6,21);oval(x,y-6,4,8,cream);
      }
      rect(63,211,122,12,walnut);
    }else{
      for(let j=0;j<2;j++){
        const x=385+j*33;
        rect(x,0,2,35+j*27,walnut);oval(x,40+j*27,10,11,j?brass:'#ae3934');
        oval(x-3,36+j*27,3,3,cream);
      }
    }
    rect(0,218,480,18,ink);rect(0,217,480,3,brass);
  }
  function finish(i){
    if(i<4){
      // Views from underneath: cedar beams, a brass ceiling rose,
      // recessed linear lights or a pair of softly lit wooden coffers.
      const shade=['#bd8056','#ffd69c','#e5c8ac','#e59c56'][i];
      rect(-16,-16,512,256,fade(0,224,'#352331',shade,shade,'#85523e'));
      if(i===0||i===2){
        for(let j=0;j<480;j+=i?120:52)rect(j,0,i?3:2,224,'#3d212964');
        for(const y of [40,126,201]){
          rect(0,y,480,i?5:12,i?'#68463b':walnut);
          rect(0,y+1,480,2,'#ce945b');
        }
        for(const x of [77,252,411]){
          halo(x,74,98,'#ffcd80');
          if(i){
            rect(x-49,68,98,16,walnut);rect(x-43,70,86,11,cream);
          }else{
            oval(x,74,18,23,'#642f28');oval(x,74,14,19,brass);oval(x,74,10,14,cream);
          }
        }
      }else if(i===1){
        oval(240,101,98,85,'#98553e');oval(240,101,91,79,brass);
        oval(240,101,86,74,walnut);
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6;
          oval(240+64*Math.cos(a),101+54*Math.sin(a),14,7,cream,a);
        }
        star(240,101,51);
        for(const x of [71,408])halo(x,90,103,'#ffe09c');
      }else{
        for(const x of [12,247]){
          rect(x,36,221,154,walnut);rect(x+6,42,209,142,brass);
          rect(x+10,46,201,134,fade(46,134,'#834132','#edb372','#9e5440'));
          for(const u of [x+49,x+171]){
            halo(u,98,67);oval(u,98,10,13,cream);
          }
        }
      }
      rect(0,16,480,5,'#ffdc99');
    }else if(i===7){
      rect(-16,-16,512,256,fade(0,224,'#46222b','#98603b','#542c2c'));
      for(let x=0;x<480;x+=37)rect(x,0,2,224,'#2b202b55');
      rect(96,36,288,163,'#883331');rect(105,44,270,145,brass);rect(111,49,258,135,'#76352b');
    }else{
      rect(-16,-16,512,256,fade(0,224,'#874e34','#ffcf90','#864634'));
      rect(0,0,480,12,walnut);rect(0,13,480,3,brass);rect(0,163,480,62,walnut);
      if(i===4)for(const x of [23,163,303])bookcase(x,135);
      if(i===5){painting(73,38,136,90);painting(259,38,136,90)}
      if(i===6)for(const x of [20,152,284]){
        rect(x,27,116,192,'#533737');rect(x+7,33,102,186,'#bc7c50');
        rect(x+15,49,86,71,'#764234');oval(x+89,143,5,5,brass);
      }
      halo(203,28,152);
    }
  }
  for(const [row,draw] of [rear,furniture,sill,finish].entries()){
    for(let i=0;i<8;i++){
      g.save();g.translate(i%4*256,(row*2+Math.floor(i/4))*128);
      g.beginPath();g.rect(0,0,256,128);g.clip();
      g.translate(8,8);g.scale(.5,.5);draw(i);g.restore();
    }
  }
  return g.canvas;
}

// A single bough, mapped to crossed planes that fan out from the trunk.
// The branching silhouette stays irregular even at a grazing angle.
function needles(){
  const g=surface(512);
  const rng=randomSource(16491);
  function line(x,y,X,Y,width,color){
    g.strokeStyle=color;g.lineWidth=width;
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();
  }
  g.lineCap='round';
  const dark=['#162337','#132a31','#213940','#17353c','#254749'];
  const dust=['#849fb9','#94b2cb','#c2d5ea','#dde9f5','#b4d0e8'];
  function fan(x,y,angle,len,level,snowy){
    const dx=Math.sin(angle),dy=Math.cos(angle);
    const X=x+dx*len,Y=y+dy*len;
    line(x,y,X,Y,level*4+2,'#253640');
    const n=level===2?23:level===1?11:26;
    for(let j=0;j<n;j++){
      const f=(j+.9)/n, side=j%2?1:-1;
      const px=x+(X-x)*f,py=y+(Y-y)*f;
      const a=angle+(.39+rng()*.66)*side;
      const l=len*(1.08-f*.63)*(.31+rng()*.32);
      if(level>0){
        fan(px,py,a,l,level-1,level>1?rng()>.35:snowy);
      }else{
        line(px,py,px+Math.sin(a)*l,py+Math.cos(a)*l,2+rng()*2,dark[j%5]);
      }
    }
    if(snowy && level===0){
      const amt=4+rng()*4;
      for(let i=0;i<amt;i++){
        const t=rng()*.94;
        const radius=rng()*5+2;
        g.fillStyle=dust[i%5];g.beginPath();
        g.ellipse(x+dx*t*len+rng()*6,y+dy*t*len-6,radius*1.6,radius,-angle,0,Math.PI*2);
        g.fill();
      }
    }
  }
  fan(250,12,.012,411,2,true);
  return g.canvas;
}
