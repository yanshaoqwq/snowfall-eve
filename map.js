'use strict';
const meetingPlaces={
  tree:['平安树',11.9,-25],fire:['围炉',-7.68,-63],church:['教堂',-.9,-151],
  bells:['市集敲铃',22,-25.6],cocoa:['电车热可可',-9,-32],harbour:['港湾圣诞树',0,190],
  park:['雪灯广场',-78,-75]
};
function streetMap(camera,company,relay,buddies,mail,album){
  const card=document.querySelector('#mapCard'),map=document.querySelector('#atlas');
  const pen=map.getContext('2d');
  const city=document.createElement('canvas');
  city.width=city.height=920;
  const g=city.getContext('2d');
  const legend=card.querySelector('p'),places=[];
  let local=false;
  function zoom(on){
    if(card.hidden||local===on)return;
    local=on;
    describe();
  }
  function describe(){
    const controls=camera.touch?(local?'上滑看全城 · 松手收起':'下滑看附近 · 松手收起'):
      (local?'滚轮向下看全城 · 松开 Tab 收起':'滚轮向上看附近 · 松开 Tab 收起');
    legend.textContent=(local?'红邮筒 · 蓝点朋友':'A–I 取景点 · 金线指路')+' · '+controls;
  }
  function setup(t){t.setTransform(1.88,0,0,1.88,460,535)}
  function dot(ctx,x,z,r,color){
    ctx.beginPath();ctx.arc(x,z,r,0,tau);ctx.fillStyle=color;ctx.fill();
  }
  function label(x,z,name,dx=0,dz=-11,detail=false){
    places.push({x,z,name,dx,dz,detail});
  }
  function load(world){
    card.hidden=true;
    places.length=0;
    if(world.s.id!==1)return;
    setup(g);
    g.fillStyle='#263e56';
    g.fillRect(-250,-288,500,500);
    g.fillStyle='#50677a';
    for(const [l,k,r,f] of world.obstacles){
      if(Math.min(r-l,f-k)>4)g.fillRect(l,k,r-l,f-k);
    }
    g.lineWidth=8;g.strokeStyle='#849eb1';
    for(const name of ['west','south','east','chapel','crossing','quay']){
      const alongZ=['west','south','east'].includes(name);
      g.beginPath();
      for(let t=alongZ?(name==='south'?-134:-272):-206;t<=(alongZ?192:206);t+=2){
        const u=streetLine(name,t);
        g.lineTo(alongZ?u:t,alongZ?t:u);
      }
      g.stroke();
    }
    for(const d of world.entrances)dot(g,d.x,d.z,1.22,['home','inn'].includes(d.kind)?'#94dcff':'#ffca78');
    g.beginPath();g.lineWidth=6;g.strokeStyle='#98b5c8';
    for(let x=-202;x<=202;x+=2)g.lineTo(x,northLane(x));
    g.stroke();
    // End the street at the promenade, with the same shoreline as the 3D view.
    g.fillStyle='#9eb9c8';g.fillRect(-54,191.8,108,1.2);
    g.fillStyle='#205478';g.fillRect(-54,193,108,43);
    g.fillStyle='#50677a';
    g.fillRect(harbourLayout.west-14,199,14,36);
    g.fillRect(harbourLayout.east,199,14,36);
    g.fillStyle='#b68b67';
    marketSetbacks.forEach((dx,i)=>g.fillRect(22.9+dx,-28.2-6.15*i,3.28,5.2));
    label(0,-222,'星桥广场');
    label(-153,-239,'松针巷');
    label(146,-242,'北坡街');
    label(-.9,-151,'教堂');
    label(-119,-188,'雾中钟塔');
    label(119,0,'彩灯交叉口');
    label(-27,-36.85,'公寓',-18,3,true);
    label(-27,-63.21,'咖啡馆',-18,-8,true);
    label(-27,59.67,'北星书店',-18);
    label(42,-21,'面包房',20,2,true);
    label(27,-59,'礼品店',19,-6,true);
    label(-78,-75,'雪灯广场');
    label(-9,-32,'电车热可可',-31,13,true);
    label(22,-25.6,'市集敲铃',36,-9);
    label(-7.68,-63,'围炉',9,-12,true);
    label(0,190,'南岸港湾',-51,-2);
    label(11.9,-25,'平安树',7,11,true);
    label(146,98.4,'星光廊',12);
    label(streetLine('south',146),146,'木屋街',-48,6);
    for(const seat of world.seats){
      if(!seat.seaward||seat.id>seat.bed.other)continue;
      const x=(seat.x+world.seats[seat.bed.other].x)/2;
      g.fillStyle='#ffce7a';g.fillRect(x-1.4,seat.z-.62,2.8,1.24);
      label(x,seat.z,'观景椅',Math.sign(x)*11,9,true);
    }
    for(const d of world.entrances){
      if(d.nz===1&&d.z>130&&Math.abs(d.x)<23)
        label(d.x,d.z,d.kind==='cafe'?'咖啡馆':'礼品店',Math.sign(d.x)*17,-2,true);
    }
    label(-72,streetLine('quay',-72),'雪松弯');
    label(164,-40,'东街');
    label(-148,45,'旅馆街');
  }
  function draw(){
    if(card.hidden)return;
    // Keep the whole map available. The close view follows the walker
    // without scrolling the edges of the map off the screen.
    const scale=local?3.2:1;
    const offset=v=>Math.max(920*(1-scale),Math.min(0,460-v*scale));
    const left=offset(460+1.88*camera.x),top=offset(535+1.88*camera.z);
    pen.setTransform(scale,0,0,scale,left,top);
    pen.textAlign='start';
    pen.drawImage(city,0,0);
    pen.translate(460,535);pen.scale(1.88,1.88);
    if(local){
      const {x,z}=marketClock;
      dot(pen,x,z,3.4,'#173c46');dot(pen,x,z,2.7,'#ffebbb');
      pen.strokeStyle='#173c46';pen.lineWidth=.62;
      pen.beginPath();pen.moveTo(x,z-2);pen.lineTo(x,z);pen.lineTo(x+1.4,z+.8);pen.stroke();
    }
    pen.save();
    pen.font='bold '+(local?6.8:13)+'px "Microsoft YaHei", sans-serif';
    pen.textAlign='center';pen.lineWidth=local?1.82:3.5;pen.strokeStyle='#11243a';pen.lineJoin='round';
    for(const {x,z,name,dx,dz,detail} of places){
      if(detail&&!local)continue;
      const tx=x+dx,tz=z+dz;
      if(local){
        const px=left+(460+1.88*tx)*scale,py=top+(535+1.88*tz)*scale;
        const margin=21*name.length;
        if(px<margin||px>920-margin||py<43||py>914)continue;
      }
      dot(pen,x,z,local?1.8:3.25,'#fff1cb');
      pen.strokeText(name,tx,tz);pen.fillText(name,tx,tz);
    }
    pen.restore();
    pen.font=local?'bold 6px system-ui':'bold 10px system-ui';
    pen.lineWidth=local?1.65:2.6;pen.lineJoin='round';
    pen.strokeStyle='#15263b';pen.fillStyle='#f8fcff';
    function meeting(p){
      const place=meetingPlaces[p.meeting];
      if(!place)return;
      const [,x,z]=place;
      pen.save();pen.strokeStyle='#ffbd78';pen.lineWidth=1.4;
      pen.beginPath();pen.arc(x,z,7.6,0,tau);pen.stroke();
      pen.setLineDash([3,3]);pen.beginPath();pen.moveTo(p.x,p.z);pen.lineTo(x,z);pen.stroke();
      pen.restore();
    }
    relay.drawMap(pen);
    album?.drawMap(pen,local);
    buddies?.drawMap(pen,local);
    pen.save();mail?.drawMap(pen);pen.restore();
    meeting(camera);
    for(const p of company.people()){
      meeting(p);
      const name=(p.nickname||'旅人'+p.id)+(p.wave>0?' · 招手':'');
      dot(pen,p.x,p.z,p.wave>0?6:3.7,'#75e6ff');
      const x=Math.min(208-pen.measureText(name).width,p.x+5);
      pen.strokeText(name,x,p.z-4);pen.fillStyle='#fff';pen.fillText(name,x,p.z-4);
    }
    pen.translate(camera.x,camera.z);pen.rotate(camera.yaw);
    if(local)pen.scale(.59,.59);
    pen.beginPath();pen.moveTo(0,-11);pen.lineTo(6.9,7.2);pen.lineTo(0,4);
    pen.lineTo(-6.9,7.2);pen.closePath();
    pen.strokeStyle='#1a2c41';pen.lineWidth=2.3;pen.stroke();
    pen.fillStyle='#ffc563';pen.fill();
    pen.setTransform(1,0,0,1,0,0);
    pen.font='bold 27px Georgia';pen.textAlign='center';
    pen.fillStyle='#d5e9ef';pen.fillText('↑ N',861,48);
    const metres=local?20:50,w=metres*1.88*scale;
    pen.fillRect(30,886,w,3);pen.fillText(metres+' m',30+w/2,876);
  }
  return {load,draw,zoom,show(on){card.hidden=!on;local=false;if(on)describe()}};
}
