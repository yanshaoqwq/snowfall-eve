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
      rect(252,0,10,512,'#241e20');
      for(let x of [218,287])rect(x,298,9,68,'#cf9752');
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
