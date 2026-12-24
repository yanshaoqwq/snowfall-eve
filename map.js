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
  function setup(t){t.setTransform(1.88,0,0,1.88,460,535)}
  function dot(ctx,x,z,r,color){
    ctx.beginPath();ctx.arc(x,z,r,0,tau);ctx.fillStyle=color;ctx.fill();
  }
  function label(x,z,name,offset=0){
    dot(g,x,z,3.25,'#fff1cb');
    g.font='bold 11px "Microsoft YaHei", sans-serif';
    g.textAlign='center';g.lineWidth=3.4;g.strokeStyle='#11243a';g.lineJoin='round';
    g.strokeText(name,x+offset,z-7);g.fillText(name,x+offset,z-7);
  }
  function load(world){
    card.hidden=true;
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
    g.fillStyle='#d5e9ef';g.font='11px Georgia';g.textAlign='center';
    g.fillText('↑ N',213,-255);
    g.fillRect(-197,190,50,1);g.fillText('50 m',-172,185);
    for(const d of world.entrances)dot(g,d.x,d.z,1.22,['home','inn'].includes(d.kind)?'#94dcff':'#ffca78');
    g.beginPath();g.lineWidth=6;g.strokeStyle='#98b5c8';
    for(let x=-202;x<=202;x+=2)g.lineTo(x,northLane(x));
    g.stroke();
    label(0,-222,'星桥广场');
    label(-153,-239,'松针巷');
    label(146,-242,'北坡街');
    label(-.9,-151,'教堂');
    label(-119,-188,'雾中钟塔');
    label(119,0,'彩灯交叉口');
    label(-27,-36.85,'公寓',-8);
    label(-27,-63.21,'咖啡馆',-12);
    label(-27,59.67,'北星书店',-12);
    label(42,-21,'面包房',17);
    label(27,-59,'礼品店',14);
    label(-78,-75,'雪灯广场');
    label(-9,-32,'电车热可可',-27);
    label(22,-25.6,'市集敲铃',24);
    label(-7.68,-63,'围炉',16);
    label(0,190,'港湾圣诞树');
    label(11.9,-25,'平安树 · 摘苹果',-3);
    label(146,98.4,'星光廊');
    label(streetLine('south',146),146,'木屋街');
    label(-72,streetLine('quay',-72),'雪松弯');
    label(164,-40,'东街');
    label(-148,45,'旅馆街');
  }
  function draw(){
    if(card.hidden)return;
    pen.setTransform(1,0,0,1,0,0);
    pen.drawImage(city,0,0);setup(pen);
    pen.font='bold 10px system-ui';pen.lineWidth=2.6;pen.lineJoin='round';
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
    album?.drawMap(pen);
    buddies?.drawMap(pen);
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
    pen.beginPath();pen.moveTo(0,-11);pen.lineTo(6.9,7.2);pen.lineTo(0,4);
    pen.lineTo(-6.9,7.2);pen.closePath();
    pen.strokeStyle='#1a2c41';pen.lineWidth=2.3;pen.stroke();
    pen.fillStyle='#ffc563';pen.fill();
  }
  return {load,draw,show:on=>{card.hidden=!on}};
}
