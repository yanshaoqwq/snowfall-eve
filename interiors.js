const furniture={
  home:['sofa','arm','table','book'],cafe:['chair','dining','settee'],church:['arm'],clock:['arm'],
  books:['book','arm','table','rock'],flowers:['dining','chair','day'],bakery:['dining','chair','book'],
  gifts:['book','table','settee'],tea:['table','day','arm'],inn:['bed','arm','table','rock'],toys:['book','table','rock']
};

export async function loadDecor(kind,signal){
  const atlas=document.createElement('canvas'),items={};
  atlas.width=atlas.height=1024;
  const paint=atlas.getContext('2d');
  await Promise.all(furniture[kind].map(async (name,slot)=>{
    async function get(ext){
      const response=await fetch('decor/'+name+'.'+ext,{signal});
      if(!response.ok)throw Error(name+' '+response.status);
      return response;
    }
    try{
      const [data,blob]=await Promise.all([get('bin').then(r=>r.arrayBuffer()),get('jpg').then(r=>r.blob())]);
      const image=new Image(),url=URL.createObjectURL(blob);
      try{
        image.src=url;
        await image.decode();
        if(signal.aborted)return;
        paint.drawImage(image,512*(slot%2),512*(slot>>1));
        items[name]={slot,data};
      }finally{URL.revokeObjectURL(url)}
    }catch(e){if(!signal.aborted)console.warn('Using simple furniture',name,e)}
  }));
  return {atlas,items};
}

// Each asset has a vertex count, 14-byte vertices (position, normal,
// padding, UV), then a triangle list of 16-bit indices.
function addFurniture(g,item,x,y,z,angle,scale,tint){
  const {data,slot}=item,view=new DataView(data),count=view.getUint32(0,true);
  const indices=new Uint16Array(data,4+count*14);
  const c=Math.cos(angle),s=Math.sin(angle),verts=new Float32Array(count*12);
  for(let i=0;i<count;i++){
    const a=4+14*i,u=view.getInt16(a,true)*.0001*scale,v=view.getInt16(a+4,true)*.0001*scale;
    const nx=view.getInt8(a+6)/127,nz=view.getInt8(a+8)/127;
    const uv=k=>.002+.496*Math.min(1,Math.max(0,view.getInt16(a+k,true)/8192));
    verts.set([x+c*u+s*v,y+view.getInt16(a+2,true)*.0001*scale,z-s*u+c*v,
      c*nx+s*nz,view.getInt8(a+7)/127,c*nz-s*nx,...rgb(tint),uv(10)+.5*(slot%2),uv(12)+.5*(slot>>1),-7],12*i);
  }
  for(const index of indices){
    const off=g.data.reserve(12);
    g.data.data.set(verts.subarray(index*12,index*12+12),off);
  }
}


// Geometry is built only for the nearest entrance. Room coordinates are
// metres from the centre. The panoramic window faces local -Z.
export function furnishRoom(id,kind=id===5?'church':id===4?'cafe':'home',assets){
  const g=World.movingObjects(),church=kind==='church'||kind==='clock',cafe=kind==='cafe';
  g.type=church?5:kind==='home'?3:4;
  g.decor=assets?.atlas;
  function place(name,x,y,z,angle=0,scale=1,tint=0xffffff){
    const item=assets?.items[name];
    if(!item)return false;
    addFurniture(g,item,x,y,z,angle,scale,tint);
    return true;
  }
  g.obstacles=[];g.seats=[];
  const box=(...args)=>g.box(...args),oak=0x935c3b,brass=0xe7af60,dark=0x402b31;
  const cream=0xffe0af,green=0x244942,red=0x9e3543;
  const pine=0x1b5144,walnut=0x613b2e,wax=0xfff0cc;
  const h=church?7:3.55;
  for(let i=-10;i<=10;i++){
    box(i*.49,-.064,0,.491,.128,12,i%2?0x915637:0xa66642);
    for(let j=-1;j<=1;j++)box(i*.49,.001,3.6*j+i%2,.483,.003,.012,dark);
  }
  box(0,h+.1,0,10.4,.2,12.4,cream);
  const back=church?0xdbc4b1:green;
  for(const sign of [-1,1])box(sign*3.06,h/2,6.1,4.28,h,.2,back);
  box(0,(h+2.6)/2,6.1,1.84,h-2.6,.2,back);
  for(const side of [-1,1]){
    box(side*5.15,h/2,0,.3,h,12,church?0xf1dfc5:0x955743);
    for(let i=-5;i<=5;i++){
      box(side*4.96,.54,i,.11,1.08,.96,oak);
      box(side*4.89,.56,i,.06,.83,.75,dark);
    }
    box(side*4.92,1.14,0,.17,.12,12,brass);
    for(const z of [-4.5,-1.5,1.5,4.5]){
      if(church||side>0)box(side*4.87,h/2,z,.25,h,.25,dark);
      if(side===1)box(0,h-.08,z,10,.18,.21,oak);
      const x=side*(church?3.35:2.84),y=church?4.32:2.56;
      g.rod([x,y,z],[x,h,z],.016,brass);
      g.rod([x,y,z],[x,y+.25,z],.29,brass,14,.073);
      box(x,y-.05,z,.28,.12,.28,cream,1);
      g.point(x,y-.14,z,0xffbb65,.24,1.12);
      g.glow(x,y-.18,z,0xffa442,2.75,.19);
      if(church){
        box(side*4.94,3.41,z+1.42,.08,3.54,1.91,iron);
        g.panel(side*4.86,3.42,z+1.42,1.72,3.31,9,-side,1.28);

      }
    }
  }
  // Deep window returns shield the rear of a solid city block.
  for(const side of [-1,1])box(4.96*side,h/2,-10,.14,h,8,walnut);
  box(0,h+.06,-10,10,.12,8,cream);
  for(let i=-3;i<=3;i++)box(i*1.66,h/2,-5.96,.087,h,.105,dark);
  for(const y of [.12,h-.14,h-.72])box(0,y,-5.96,10,.1,.12,oak);
  function rug(x,z,w,d){
    box(x,.009,z,w,.012,d,red);
    box(x,.017,z,w-.14,.007,d-.14,brass);
    box(x,.024,z,w-.21,.007,d-.21,0x762c39);
    for(const side of [-1,1]){
      const u=x+side*(w*.5-.187);
      box(u,.029,z,.016,.003,d-.31,brass);
      for(let i=0;i<d-.5;i++){
        const v=z-d*.5+.43+i;
        g.face([u,.032,v-.104],[u+.055,.032,v],[u,.032,v+.104],[u-.055,.032,v],brass,0,[0,1,0]);
      }
    }
  }
  function mug(x,y,z){
    g.rod([x,y,z],[x,y+.15,z],.071,cream,12,.087);
    g.rod([x,y+.148,z],[x,y+.152,z],.078,dark,12,0);
    rod([x,y+.134,z],[x,y+.142,z],.088,brass,12);
    for(let j=0;j<6;j++){
      const p=i=>[x+.074+.054*Math.sin(i*Math.PI/6),y+.078+.05*Math.cos(i*Math.PI/6),z];
      g.rod(p(j),p(j+1),.012,cream,5);
    }
  }
  function benchSeat(x,z,w,color){
    box(x,.36,z,w,.16,.66,church?walnut:color);
    box(x,.469,z,w-.04,.08,.64,church?red:color);
    box(x,1.059,z+.31,w+.03,.051,.202,church?walnut:color);
    box(x,1.02,z+.402,w,.019,.016,brass);
    box(x,.575,z+.402,w,.025,.016,walnut);
    for(let k=-2;k<=2;k++){
      const u=x+k*w*.18;
      if(church)box(u,.806,z+.411,.035,.436,.027,walnut);
      else for(const side of [-1,1])box(u,.78,z+.31+.089*side,.029,.028,.021,brass);
    }
    box(x,.72,z+.31,w,.67,.17,color);
    g.block(x,z,w,.83,1.08);
    for(const side of [-1,1]){
      box(x+side*(w/2-.11),.16,z,.13,.32,.57,dark);
      g.seats.push({id:g.seats.length,x:x+side*w*.22,z:z-.05,yaw:0});
    }
  }

  const rod=(...args)=>g.rod(...args);
  function round(x,y,z,r,height,color,n=12){
    rod([x,y,z],[x,y+height,z],r,color,n);
    rod([x,y+height,z],[x,y+height+.002,z],r,color,n,0);
  }
  function candle(x,y,z,size=1){
    round(x,y,z,.097*size,.04*size,brass);
    round(x,y+.04*size,z,.045*size,.29*size,wax);
    rod([x,y+.334*size,z],[x+.01,y+.44*size,z],.032*size,0xffbc54,7,0,1);
    g.point(x,y+.37*size,z,0xffbe60,.078*size,1.35);
    g.glow(x,y+.37*size,z,0xff9b43,.89*size,.26);
  }
  function greenery(at,length){
    let prev=at(0);
    for(let j=1;j<=length;j++){
      const p=at(j/length);
      rod(prev,p,.061,pine,5);
      for(const sign of [-1,1]){
        rod(p,[p[0]+sign*.116,p[1]+.095*Math.sin(j*6.8),p[2]+.083],.038,j%2?pine:0x3f7650,5,.002);
      }
      if(j%4===1)g.drift(p[0],p[1]-.045,p[2]+.057,.061,.085,.061,red,6);
      g.point(p[0],p[1],p[2]+.09,j%5?0xffd98a:0xff6e54,.033,1.17);
      prev=p;
    }
  }
  function wreath(x,y,z,r){
    greenery(t=>[x+Math.cos(t*tau)*r,y+Math.sin(t*tau)*r,z],32);
    for(const side of [-1,1]){
      rod([x,y+r,z-.07],[x+side*.19,y+r+.044,z-.075],.046,red,5,.115);
      rod([x,y+r,z-.061],[x+side*.13,y+r-.24,z-.1],.054,red,4,.068);
    }
  }
  function parcel(x,z,w,color){
    box(x,w*.34,z,w,w*.68,w*.84,color);
    box(x,w*.7,z,w*1.05,w*.12,w*.88,color);
    box(x,w*.39,z,w*.14,w*.78,w*.89,brass);
    box(x,w*.39,z,w*1.06,w*.78,w*.14,brass);
    for(const s of [-1,1])rod([x,w*.8,z],[x+s*.18*w,w*.92,z],w*.04,brass,6,w*.105);
    g.block(x,z,w,w*.88,w*.92);
  }
  function pastry(x,y,z,type){
    round(x,y,z,.153,.018,cream);
    const icing=[0xffedcc,0x753327,0xfad085][type];
    for(let j=0;j<3;j++)round(x,y+.02+j*.039,z,.105,.038,j===1?cream:0xb36732);
    round(x,y+.137,z,.108,.018,icing);
    for(let j=-1;j<=1;j++)g.drift(x+.047*j,y+.152,z,.031,.039,.035,wax,6);
    g.drift(x,y+.179,z,.033,.05,.033,type===1?dark:0xc3283a,7);
  }
  function picture(x,y,z,w,d,side,draw){
    const canvas=document.createElement('canvas');
    canvas.width=1024;canvas.height=1024;
    draw(canvas.getContext('2d'));
    g.art=canvas;
    const n=[side,0,side?0:1];
    const v=(a,b)=>g.vertex([x+(side?0:w*(a-.5)),y+d*(.5-b),z-side*w*(a-.5)],n,white,a,b*.499,-5);
    v(0,0);v(0,1);v(1,1);v(0,0);v(1,1);v(1,0);
  }
  function readingSeat(name,x,z,angle=0,size=1){
    const wide=name==='sofa'||name==='settee'||name==='day';
    const w=(wide?(name==='settee'?1.58:name==='day'?2:1.8):.82)*size;
    if(!place(name,x,0,z,Math.PI-angle,size)){
      box(x,.36,z,w,.27,.73,green);
      box(x,.68,z+.31,w,.66,.14,green);
    }
    const c=Math.cos(angle),s=Math.sin(angle);
    g.block(x,z,Math.abs(c)*w+Math.abs(s)*.8,Math.abs(s)*w+Math.abs(c)*.8,1);
    for(const u of wide?[-w*.23,w*.23]:[0]){
      g.seats.push({id:g.seats.length,x:x+c*u+s*.08,z:z+s*u-c*.08,yaw:angle});
    }
  }
  function coffeeTable(x,z){
    if(!place('table',x,0,z,0,1.07)){
      round(x,.44,z,.69,.08,oak,24);
      round(x,0,z,.12,.44,dark);
    }
    g.post(x,z,.69,.53);
    candle(x-.31,.53,z,.72);
    mug(x+.31,.53,z+.14);
    pastry(x+.06,.53,z-.26,0);
  }
  function diningTable(x,z){
    if(!place('dining',x,0,z,0,.83)){
      round(x,.76,z,.59,.07,oak,24);
      round(x,0,z,.13,.76,walnut);
    }
    g.post(x,z,.59,.84);
    candle(x,.835,z,.67);
    for(const s of [-1,1]){
      mug(x+s*.27,.835,z+.14);
      pastry(x+s*.27,.835,z-.19,s+1);
    }
  }
  function bouquet(x,y,z,n){
    const color=[red,0xffcf95,0xec91a6,cream][n%4];
    rod([x,y,z],[x,y+.24,z],.104,0x548580,12,.145);
    round(x,y+.224,z,.155,.026,brass);
    for(let j=0;j<7;j++){
      const a=j*2.4,u=x+.14*Math.sin(a),v=z+.14*Math.cos(a),h=y+.47+.093*Math.sin(3*j+n);
      rod([x,y+.2,z],[u,h,v],.012,pine,4);
      rod([u,h-.12,v],[u+.09*Math.cos(a),h-.05,v+.08],.043,green,5,.005);
      for(let i=0;i<5;i++){
        const b=i*tau/5;
        rod([u,h,v],[u+.067*Math.sin(b),h+.048,v+.067*Math.cos(b)],.024,color,5,.043);
      }
      round(u,h+.018,v,.034,.038,brass,6);
    }
  }
  function shelves(x,z,side,index){
    const books=kind==='books',h=books?2.36:2.04;
    if(!place('book',x,0,z,side*Math.PI/2,h/2.06)){
      box(x-side*.22,h*.5,z,.08,h,1.42,walnut);
      for(const s of [-1,1])box(x,h*.5,z+s*.69,.54,h,.08,oak);
    }
    g.block(x,z,.72,1.61,h);
    for(let j=0;j<4;j++){
      const y=.22+j*h*.22;
      box(x+side*.16,y,z,.58,.048,1.43,walnut);
      box(x+side*.455,y,z,.022,.034,1.44,brass);
      for(let k=0;k<(books?10:3);k++){
        const p=z+(books?(k-4.5)*.134:(k-1)*.441),u=x+side*.31;
        const n=(index*7+j*3+k+id)%6,color=[red,cream,green,0x40658c,0x8e503c,brass][n];
        if(books){
          const height=.31+.019*n;
          box(u,y+.025+height*.5,p,.25,height,.121,color);
          for(const t of [.084,.117,height-.025])box(u+side*.127,y+t,p,.012,.013,.102,brass);
        }else if(kind==='bakery'){
          rod([u,y+.122,p-.129],[u,y+.122,p+.129],.087,0xce7d42,10,.104);
          for(let m=-1;m<=1;m++)box(u+side*.083,y+.141,p+m*.083,.016,.059,.018,cream);
        }else if(kind==='toys'){
          // Painted wooden locomotives.
          box(u,y+.138,p,.158,.124,.326,color);
          box(u,y+.238,p-.081,.15,.14,.149,green);
          box(u,y+.312,p-.081,.19,.023,.184,red);
          for(const v of [-.104,.104])rod([u,y+.092,p+v],[u+side*.103,y+.092,p+v],.061,brass,9);
        }else{
          box(u,y+.174,p,.28,.3,.32,color);
          box(u,y+.174,p,.287,.303,.043,brass);
          box(u,y+.174,p,.289,.045,.326,brass);
        }
      }
    }
  }
  function shop(){
    const side=id%2?1:-1,display=-side,offset=(id%3-1)*.38;
    const theme={books:0x244942,flowers:0x365748,gifts:0x8b2845,toys:0x324668,bakery:0x9b5331,tea:0x324938,inn:0x593648}[kind];
    const name={books:'北 星 書 店',flowers:'冬 青 花 店',gifts:'聖 夜 の 贈 物',toys:'木 の 玩 具',bakery:'冬 の パ ン',tea:'雪 夜 茶 房',inn:'雪 松 旅 館'}[kind];
    const subtitle={books:'HOKUSEI   •   BOOKS',flowers:'HOLLY   &   PINE',gifts:'NOËL   •   GIFTS',toys:'TINSEL   TOYS',bakery:'BOULANGERIE',tea:'WINTER   TEA   HOUSE',inn:'CEDAR   LODGE'}[kind];
    box(display*4.86,2.53,0,.12,1.42,3.67,brass);
    picture(display*4.78,2.53,0,3.56,1.32,side,c=>{
      c.fillStyle='#'+theme.toString(16);c.fillRect(0,0,1024,512);
      c.lineWidth=5;c.strokeStyle='#e4bc79';c.strokeRect(22,22,980,468);
      c.textAlign='center';c.fillStyle='#ffeccc';c.font='96px serif';c.fillText(name,512,232);
      c.font='italic 45px Georgia';c.fillText(subtitle,512,353);
    });
    if(kind==='inn'){
      for(const s of [-1,1]){
        const x=2.58*s;
        if(!place('bed',x,0,-3.64,0,1.17))box(x,.34,-3.64,1.76,.68,2.4,walnut);
        g.block(x,-3.64,1.77,2.42,1.3);
        box(x,.72,-2.96,1.57,.093,.51,theme);
        box(x,.77,-2.91,1.58,.012,.042,brass);
        box(x+s*1.31,.34,-4.15,.66,.68,.67,oak);
        candle(x+s*1.31,.68,-4.15,1.28);
        g.block(x+s*1.31,-4.15,.66,.67,1);
      }
      readingSeat('rock',-2.28,2.03,.62,1.08);
      readingSeat('arm',-2.57,.27,1.92);
      coffeeTable(-1.32,1.01);
      for(let i=0;i<3;i++)parcel(3.4,1+i*.7,.65,theme);
      return;
    }
    if(kind==='tea'){
      for(const s of [-1,1]){
        readingSeat('day',2.6*s,1.83,0,1.24);
        coffeeTable(2.6*s,.36);
        readingSeat('arm',2.6*s,-1.02,Math.PI);
        bouquet(2.6*s,.53,.24,id);
      }
      readingSeat('day',0,-4.73,Math.PI,1.3);
      coffeeTable(0,-3.16);
      return;
    }
    if(kind==='flowers'){
      for(let i=0;i<3;i++){
        const z=-3.87+i*2.79;
        for(let j=0;j<2;j++){
          const x=display*(4.31-j*.64),y=.96-j*.43;
          box(x,y/2,z,.62,y,2.53,j?walnut:oak);
          for(let k=0;k<4;k++)bouquet(x,y,z-.9+.6*k,i+j+k);
        }
        g.block(display*4,z,1.38,2.55,1.51);
      }
      readingSeat('day',side*2.4,2.61,0,1.16);
      diningTable(side*2.4,1.26);
      readingSeat('chair',side*2.4,.19,Math.PI);
      for(let j=0;j<3;j++){
        const x=side*(1.31+j),z=-3.97+.34*Math.sin(j);
        round(x,0,z,.3,.53,oak);bouquet(x,.53,z,j);g.post(x,z,.3,1.13);
      }
    }else{
      for(let i=0;i<4;i++)shelves(display*4.28,-3.32+i*1.83,side,i);
      if(kind==='books'){
        for(let j=0;j<2;j++)shelves(side*4.32,-3.42+j*1.87,display,j+4);
        readingSeat('arm',side*2.28,2.49,-.42*side);
        readingSeat('rock',side*3.36,.73,-1.85*side);
        coffeeTable(side*1.88,.91);
      }else if(kind==='bakery'){
        for(const z of [-2.41,1.23]){
          diningTable(side*2.45,z);
          for(const s of [-1,1])readingSeat('chair',side*2.45,z+s*.98,s===1?0:Math.PI);
        }
      }else{
        readingSeat(kind==='toys'?'rock':'settee',side*2.62,2.66,-.24*side,1.22);
        coffeeTable(side*2.25,1.24);
        for(let i=0;i<3;i++){
          const x=side*(1.51+i*.87),z=-2.2+offset+i*.38;
          parcel(x,z,.76,i%2?green:red);
          g.block(x,z,.76,.76,.85);
        }
      }
    }
    // A low sales counter with a ribbed front, a till and a lit display.
    const x=display*2.17,z=offset;
    box(x,.49,z,.88,.98,4.09,theme);box(x,1.01,z,1.06,.1,4.21,oak);
    g.block(x,z,1.06,4.21,1.4);
    for(let i=-11;i<=11;i++)box(x+side*.45,.49,z+i*.17,.046,.89,.018,brass);
    box(x,1.14,z+1.53,.44,.16,.53,dark);box(x,1.31,z+1.56,.17,.22,.43,brass);
    for(let i=0;i<5;i++){
      const v=z-1.76+i*.64;
      if(kind==='flowers')bouquet(x,1.06,v,i);
      else if(kind==='bakery')pastry(x,1.06,v,i%3);
      else if(kind==='books'){
        for(let j=0;j<3;j++)box(x,1.105+j*.083,v,.43,.077,.33,[red,green,cream][j]);
      }else candle(x,1.06,v,.71+.22*(i%3));
    }
  }

  function lounge(){
    // Coffee bar, two shelves of cakes and a chalkboard painted at load.
    box(-3.32,.53,0,1.13,1.06,7.4,walnut);
    for(let j=-17;j<=17;j++)box(-2.744,.54,j*.21,.04,.96,.184,j%2?oak:0xb37b49);
    for(const y of [.13,.92])box(-2.71,y,0,.08,.042,7.4,brass);
    box(-3.32,1.08,0,1.31,.1,7.54,cream);
    g.block(-3.32,0,1.31,7.54,1.96);
    for(let j=0;j<4;j++)mug(-3.23,1.13,-3.28+j*.36);
    for(const y of [1.14,1.48,1.83]){
      box(-3.11,y,1.93,.77,.043,2.85,dark);
      box(-2.713,y,1.93,.035,.034,2.89,brass);
      if(y>1.2)box(-2.82,y-.031,1.93,.033,.016,2.72,0xffd38b,1);
      if(y<1.8)for(let k=0;k<7;k++)pastry(-2.99,y+.025,.78+k*.38,(k+(y>1.3?1:0))%3);
    }
    for(const z of [.515,1.93,3.346])for(const x of [-3.47,-2.742])box(x,1.5,z,.035,.73,.035,brass);
    box(-3.48,1.49,1.93,.04,.68,2.8,walnut);
    box(-3.42,1.46,-.85,.65,.66,1.47,red);
    box(-3.22,1.68,-.85,.77,.19,1.53,iron);
    box(-3.15,1.17,-.85,.73,.056,1.5,slate);
    for(let i=-1;i<=1;i++){
      const z=-.85+i*.45;
      rod([-2.85,1.68,z],[-2.78,1.68,z],.073,brass,12,.048);
      rod([-2.78,1.68,z],[-2.77,1.68,z],.048,cream,12,0,1);
      box(-2.977,1.54,z,.068,.16,.06,brass);
      rod([-2.98,1.51,z],[-2.78,1.5,z+.11],.029,dark);
      mug(-2.99,1.2,z);mug(-3.36,1.79,z);
    }
    for(const z of [-3.24,3.24]){
      for(let j=0;j<2;j++){
        const y=1.42+j*.48;
        box(-4.72,y,z,.51,.057,2.25,walnut);
        for(let i=-3;i<=3;i++){
          const p=z+i*.29;
          round(-4.63,y+.03,p,.095,.29,i%2?green:red);
          round(-4.63,y+.32,p,.104,.043,brass);
          box(-4.53,y+.18,p,.016,.11,.128,cream);
        }
      }
    }
    box(-4.86,2.57,0,.12,1.54,3.95,brass);
    picture(-4.792,2.57,0,3.83,1.44,1,c=>{
      c.fillStyle='#143436';c.fillRect(0,0,1024,512);
      c.strokeStyle='#dcba80';c.lineWidth=3;c.strokeRect(14,14,996,484);
      c.fillStyle='#ffdda0';c.font='italic 63px Georgia';c.textAlign='center';
      c.fillText('Yukiakari   •   Café',512,103);
      c.font='24px Georgia';c.fillText('D E C E M B E R    /    W I N T E R   M E N U',512,154);
      for(const [i,item] of ['ホットココア','カフェラテ','ブレンド','いちごケーキ','チョコケーキ','チーズケーキ'].entries()){
        const x=i<3?67:551,y=229+i%3*77;
        c.textAlign='left';c.font='36px serif';c.fillStyle='#fff1d3';c.fillText(item,x,y);
        c.textAlign='right';c.font='italic 35px Georgia';c.fillText('¥ '+[500,480,400,620,580,550][i],x+394,y);
      }
    });
    g.panel(-2.68,.58,2.04,2.05,.54,4,1,.94);
    g.panel(4.83,2.02,.03,1.11,1.59,15,-1);
    for(const z of [-3.6,-.56,2.47]){
      if(z===-.56){
        for(const u of [2.53,3.47])readingSeat('chair',u,z+1);
        diningTable(3,z);
        continue;
      }
      readingSeat('settee',3,z+1,0,1.21);
      box(3,.76,z,1.83,.11,1.1,oak);
      box(3,.38,z,.37,.72,.43,dark);
      g.block(3,z,1.83,1.1,.82);
      box(3,.824,z,.35,.014,1.12,red);
      mug(2.47,.82,z);mug(3.47,.82,z);pastry(3.47,.82,z+.31,1);
      candle(3,.835,z-.22,.74);
      for(const x of [2.2,3.8])box(x,.07,z,.14,.14,.97,walnut);
    }
  }

  function apartment(){
    // Recessed firebox and a stone hearth against the west wall.
    const z=-1.9;
    box(-4.72,1.76,z,.56,3.5,2.42,0x8b5141);
    for(let row=0;row<14;row++){
      const y=.13+row*.25;
      for(let j=-2;j<=2;j++){
        const u=j*.47+(row%2?.081:-.081);
        box(-4.402,y,z+u,.085,.222,.454,[0xac6a52,0x985344,0x8d4e3d][(j+row+3)%3]);
      }
    }
    g.block(-4.49,z,1.13,2.87,1.5);
    box(-4.4,.09,z,1.22,.18,2.85,slate);
    box(-4.33,.67,z,.13,1.08,1.95,0x20151e);
    for(const sign of [-1,1]){
      box(-4.21,.71,z+sign*1.09,.35,1.35,.37,0xb89e88);
      box(-4.21,1.23,z+sign*1.09,.41,.11,.49,brass);
      box(-4.21,.23,z+sign*1.09,.44,.31,.49,walnut);
    }
    box(-4.23,1.39,z,.86,.19,2.97,walnut);
    box(-4.23,1.52,z,.92,.08,3.04,oak);
    for(let j=-2;j<=2;j++){
      rod([-4.15,.24,z+j*.31-.17],[-3.99,.33,z+j*.31+.27],.115,walnut,9);
      rod([-3.984,.27,z+j*.31-.17],[-4.111,.36,z+j*.31+.22],.078,0x412027,7);
      g.point(-4.02,.31,z+j*.31,0xff6619,.12,.86);
      for(let k=0;k<3;k++)g.point(-4.09+k*.046,.26,z+j*.31+k*.04,0xff912e,.26,-.45-j*.08-k*.18);
    }
    // Flame material on a recessed plane, with the logs in front.
    g.face([-4.198,.28,z-.94],[-4.198,1.17,z-.94],[-4.198,1.17,z+.94],[-4.198,.28,z+.94],white,-6);
    g.glow(-3.91,.56,z,0xff8839,3.26,.38);
    greenery(t=>[-4.25,2.46+.49*Math.sin(t*tau),z+.49*Math.cos(t*tau)],35);
    for(const sign of [-1,1])rod([-4.22,2.01,z],[-4.22,1.84,z+.13*sign],.073,red,5,.096);
    for(const sign of [-1,1]){
      for(let j=0;j<3;j++)candle(-4.05,1.57,z+sign*(.68+j*.22),.76+j*.27);
    }
    // A little lamp, a notebook and a seat facing the falling snow.
    box(-1.96,.78,-4.89,2.53,.115,.84,walnut);
    g.block(-1.96,-4.89,2.53,.84,.85);
    for(const x of [-3.03,-.89])for(const v of [-5.24,-4.58])box(x,.38,v,.077,.77,.077,brass);
    for(const u of [-2.43,-1.47])readingSeat('arm',u,-3.62,0,.96);
    round(-2.87,.84,-4.86,.18,.04,brass);
    round(-2.87,.87,-4.86,.026,.59,brass);
    rod([-2.87,1.29,-4.86],[-2.87,1.64,-4.86],.26,0xffce82,16,.136,1);
    g.point(-2.87,1.29,-4.86,0xffbd69,.153,1.27);
    mug(-1.14,.84,-4.86);
    for(const s of [-1,1]){
      box(-1.98+s*.168,.856,-4.79,.321,.03,.409,wax);
      for(let j=-3;j<=3;j++)box(-1.98+s*.168,.875,-4.79+j*.04,.19+.027*Math.cos(j*4),.003,.008,walnut);
    }
    // Framed winter landscape over the reading chair.
    box(-4.875,2.11,-4.37,.093,1.08,2.06,brass);
    picture(-4.82,2.11,-4.37,1.96,.98,1,c=>{
      const sky=c.createLinearGradient(0,0,0,512);
      sky.addColorStop(0,'#172345');sky.addColorStop(1,'#7faed1');
      c.fillStyle=sky;c.fillRect(0,0,1024,512);
      c.fillStyle='#ffdf99';c.beginPath();c.arc(714,133,63,0,tau);c.fill();
      for(let j=0;j<3;j++){
        for(let i=0;i<1024;i+=3){
          const top=289+72*j+48*Math.cos(.009*i+j*3)+25*Math.sin(i*.016+j);
          c.fillStyle=['#526790','#355578','#d8efff'][j];c.fillRect(i,top,3,512);
          if(j===2&&i%27===0){
            c.fillStyle='#192f48';const height=38+113*Math.abs(Math.cos(18*i));
            c.beginPath();c.moveTo(i-21,top);c.lineTo(i,top-height);c.lineTo(i+21,top);c.fill();
          }
        }
      }
      c.fillStyle='#fff';for(let i=0;i<230;i++)c.fillRect(i*449%1024,i*173%409,3,3);
    });
    readingSeat('sofa',-1.35,1.55,0,1.32);
    coffeeTable(-1.35,-.06);
    for(const z of [-1.72,.15,2.02]){
      if(!place('book',4.44,0,z,-Math.PI/2,1.22))box(4.53,1.34,z,.83,2.68,1.8,dark);
    }
    // The shelf contents sit in front of the carved frames.
    // Remove the continuous backing when an imported shelf is present.
    if(!assets?.items.book)box(4.53,1.34,.15,.83,2.68,4.45,dark);
    g.block(4.53,.15,.85,4.5,2.7);
    for(let i=0;i<5;i++){
      const y=.17+.51*i;
      box(4.47,y,.15,.93,.066,4.39,oak);
      for(let j=0;j<28;j++){
        const p=j*.15-1.88,height=.366+.07*Math.sin(j*4+i);
        box(4.17,y+.034+height/2,p,.37,height,.14,[green,red,cream,oak,slate][(j+i*3)%5]);
        if(j%3)box(3.977,y+.12,p,.015,.034,.12,brass);
      }
    }
  }
  function sanctuary(){
    for(const z of [-4.5,-1.5,1.5,4.5]){
      // Ribbed timber vaults, gold keystones and column capitals.
      for(const side of [-1,1]){
        const arch=t=>[side*4.75*Math.cos(t),3.75+3.09*Math.sin(t),z];
        box(side*4.75,1.89,z,.29,3.78,.37,walnut);
        for(const y of [.41,3.56,3.75])box(side*4.75,y,z,.45,.127,.47,brass);
        for(let j=0;j<16;j++){
          const a=arch(j*Math.PI/32),b=arch((j+1)*Math.PI/32);
          rod(a,b,.15,walnut,8);
          rod([a[0],a[1]-.1,z+.105],[b[0],b[1]-.1,z+.105],.032,brass);
        }
      }
      box(0,6.74,z,.36,.42,.48,brass);
    }
    g.panel(0,5.61,-5.82,1.85,1.85,10,0,1.25);
    for(let j=0;j<32;j++){
      const ring=i=>[.96*Math.sin(i*tau/32),5.61+.96*Math.cos(i*tau/32),-5.79];
      rod(ring(j),ring(j+1),.052,brass);
    }
    for(const side of [-1,1]){
      const x=side*2.26;
      box(x,.18,-4.61,1.59,.23,2.28,walnut);
      round(x,.3,-4.12,.32,.09,brass);
      round(x,.39,-4.12,.064,.91,brass);
      for(let i=-2;i<=2;i++){
        const y=1.63-.153*Math.abs(i),u=x+i*.246;
        rod([x,1.08,-4.12],[u,y-.09,-4.12],.032,brass,7);
        round(u,y-.1,-4.12,.043,.1,brass);candle(u,y,-4.12,1.17);
      }
      greenery(t=>[side*(1.49+2.83*t),2.89-.49*Math.sin(Math.PI*t),-5.72],25);
      for(let i=0;i<4;i++){
        const z=-1.55+i*1.63;
        benchSeat(side*2.7,z,2.86,oak);
        for(const end of [-1,1]){
          const u=side*2.7+end*1.41;
          box(u,.44,z,.095,.84,.81,walnut);
          box(u,.86,z,.124,.044,.83,brass);
        }
        box(side*2.7,.63,z+.46,2.62,.06,.21,walnut);
        for(let j=-1;j<=1;j++){
          const p=side*2.7+j*.61;
          box(p,.75,z+.45,.26,.19,.06,j===0?green:red);
          box(p,.75,z+.487,.026,.115,.014,brass);
          box(p,.768,z+.487,.086,.023,.014,brass);
        }
      }
    }
    for(let j=-2;j<=2;j++){
      box(j*.5,.77,-3.827,.41,.72,.055,walnut);
      box(j*.5,.77,-3.79,.34,.62,.024,0xca904b);
    }
    box(0,.76,-3.765,.083,.51,.036,wax,1);
    box(0,.842,-3.765,.307,.075,.039,wax,1);
  }

  // Furnish the entry wall as well as the view from the threshold.
  wreath(0,church?3.02:3.07,5.7,.29);
  if(church){
    g.panel(0,4.69,5.85,2.58,2.58,10,0,1.09);
    for(const side of [-1,1]){
      for(let j=0;j<12;j++){
        const u=side*(1.68+.23*j),top=5.81-1.77*Math.sin(j*.241);
        rod([u,1.63,5.74],[u,top,5.74],.097,brass,10);
        box(u,top-.18,5.64,.135,.054,.015,walnut);
        box(u,1.96,5.64,.11,.24,.017,walnut);
      }
      box(side*2.98,1.37,5.76,2.98,.61,.46,walnut);
      box(side*2.98,1.68,5.71,3.04,.079,.61,brass);
      g.block(side*2.98,5.78,3,.62,1.68);
    }
  }else{
    // A coat rail, scarves, boot shelf and a warm entry lamp.
    box(-2.84,1.92,5.86,2.77,.18,.16,walnut);
    box(-2.84,.47,5.64,2.72,.086,.56,oak);
    g.block(-2.84,5.64,2.72,.56,.51);
    for(let i=0;i<4;i++){
      const x=-3.86+i*.68;
      box(x,1.91,5.71,.06,.082,.18,brass);
      if(i!==2){
        const cloth=[green,red,cream,slate][i];
        box(x,1.39,5.66,.283,.97,.098,cloth);
        for(let k=0;k<3;k++)box(x,1.02+.073*k,5.602,.285,.033,.024,cream);
        box(x+.079,1.52,5.54,.147,.73,.1,cloth);
      }
      for(const side of [-1,1]){
        const u=x+side*.109;
        box(u,.128,5.58,.186,.197,.38,walnut);
        box(u,.276,5.67,.18,.27,.19,dark);
        box(u,.39,5.67,.186,.056,.203,cream);
      }
    }
    for(const x of [-4, -1.67])box(x,.234,5.66,.086,.47,.48,dark);
    box(2.91,1.05,5.87,2.12,.12,.23,walnut);
    g.panel(2.91,1.97,5.84,-1.01,1.52,15,0,.94);
    for(const x of [2.1,3.74])candle(x,1.12,5.78,.85);
  }
  for(const side of [-1,1]){
    box(side*.99,1.37,5.84,.14,2.74,.22,walnut);
    box(side*2.96,1.1,5.89,3.82,.071,.14,brass);
    box(side*2.96,.53,5.95,3.82,1.06,.09,walnut);
  }
  box(0,2.67,5.84,2.26,.17,.27,walnut);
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
    sanctuary();
    for(const sign of [-1,1])place('arm',3.46*sign,0,-3.69,sign*-.61,1.14);
    if(kind==='clock')g.panel(0,5.61,-5.73,1.81,1.81,8,0,1.14);
    box(0,.13,-4.88,6.54,.25,2.1,oak);
    box(0,.74,-4.32,2.8,.96,.71,0xc69257);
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
    if(cafe)lounge();
    else if(kind==='home')apartment();
    else shop();
    for(const sign of [-1,1]){
      for(let j=0;j<9;j++){
        const u=sign*(4.91-j*.116);
        rod([u,.08,-5.72],[u,3.3,-5.72],.084,j%2?red:0x782d40,7,.078);
      }
      box(sign*4.45,1.38,-5.61,1.14,.109,.052,brass);
    }
    greenery(t=>[(t-.5)*9.25,3.19-.38*Math.abs(Math.sin(t*3*Math.PI)),-5.64],87);
    for(const u of [-3,-1.53,0,1.53,3]){
      const y=2.36+.18*Math.cos(3*u);
      box(u,(y+3.21)/2,-5.57,.011,3.21-y,.011,brass);
      star(g,u,y,-5.57,.166);
    }
    const x=cafe?-4:kind==='home'?3.61:kind==='inn'?3.59:kind==='tea'?3.64:0,z=kind==='inn'?3.22:-4.51;
    g.post(x,z,.86,2.96);
    box(x,.33,z,.33,.66,.33,oak);
    for(let i=0;i<6;i++)g.rod([x,.42+i*.36,z],[x,1.51+i*.31,z],.95-i*.125,green,16,.03);
    for(let j=0;j<106;j++){
      const r=.91-j*.0077;
      g.point(x+r*Math.sin(j*.49),.56+j*.022,z+r*Math.cos(j*.49),j%4?0xffcd79:0xff5859,.052,1.17);
    }
    star(g,x,3.04,z,.22);
    for(let j=0;j<32;j++){
      const a=j*2.4,y=.66+j*.062,r=.91-j*.021;
      bauble(g,x+Math.cos(a)*r,y,z+Math.sin(a)*r,.073,[red,brass,cream][j%3]);
    }
    const dir=cafe?1:-1;
    parcel(x+dir*.75,z+.77,.49,red);
    parcel(x+dir*1.29,z+.56,.51,green);
    parcel(x+dir*.53,z+1.12,.31,cream);
  }
  // The lower half of the room texture stores soft contact shadows.
  if(!g.art){
    g.art=document.createElement('canvas');
    g.art.width=g.art.height=512;
  }
  const shade=g.art.getContext('2d'),size=g.art.width;
  shade.save();
  shade.fillStyle='#fff';
  shade.fillRect(0,size/2,size,size/2);
  shade.beginPath();shade.rect(0,size/2,size,size/2);shade.clip();
  shade.setTransform(size/10,0,0,size/24,size/2,size*.75);
  for(const [l,k,r,f] of g.obstacles){
    shade.save();
    shade.translate((l+r)/2,(k+f)/2);
    shade.scale((r-l)*.72,(f-k)*.7);
    const shadow=shade.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'#160c18b0');shadow.addColorStop(.48,'#1c0d1c77');shadow.addColorStop(1,'#22142500');
    shade.fillStyle=shadow;shade.fillRect(-1,-1,2,2);
    shade.restore();
  }
  shade.restore();
  return g;
}
