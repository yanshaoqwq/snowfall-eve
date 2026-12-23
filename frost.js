'use strict';

// The coordinates in this routine follow the rings of the coat, scarf and
// knitted hat in paintGuest. Marks rotate with the wearer as they turn.
function paintFrost(g,p,dist,at,lift,walk){
  if(dist>45)return;
  const close=dist<18;
  const powder=(u,y,v,w,h,d)=>g.drift(...at(u,y+lift,v),w,h,d,ice,7);
  if(close){
    powder(0,1.887,0,.086,.032,.087);
    powder(-.004,1.964,.005,.039,.016,.038);
    for(const side of [-1,1]){
      powder(side*.245,1.353,-.024,.087,.029,.072);
      powder(side*.254,1.349,.052,.048,.017,.041);
      powder(side*.126,1.802,.058,.026,.019,.029);
    }
  }
  for(const {angle,y,age} of p.marks||[]){
    if(age>=12)continue;
    const side=Math.sin(angle)<0?-1:1;
    const leg=y<.72,hat=y>1.6,scarf=y>=1.455&&!hat;
    const sleeve=!leg&&y>.89&&y<1.36&&Math.abs(Math.sin(angle))>.77;
    const center=hat?Math.max(1.744,Math.min(1.819,y)):
      scarf?1.502:leg?Math.max(.17,y):Math.min(1.362,Math.max(.8,y));
    const scale=(leg||sleeve?.067:hat||scarf?.062:.108)*Math.min(1,(12-age)/4);
    const r0=leg?.09:sleeve?.11:hat?.165:scarf?.195:.255;
    function surface(u,v,depth){
      let h=center+v,up=h+lift,x=0,z=0,r;
      if(hat){
        h=Math.max(1.69,Math.min(1.865,h));
        up=h+lift;
        r=h<1.758?.18:.174-(h-1.758)*.486;
      }else if(scarf){
        h=Math.max(1.44,Math.min(1.554,h));
        up=h+lift;
        r=.208-(h-1.438)*.279;
      }else if(leg){
        const upper=h>.49;
        const f=upper?(h-.49)/.372:Math.max(0,(h-.155)/.335);
        const step=side*walk;
        const jump=p.jump||0;
        const sit=Number.isInteger(p.seat)?Math.max(0,Math.min(1,-lift/.29)):0;
        const knee=.052+.14*step+(jump-lift)*.42+sit*.24;
        x=.119*side;
        z=upper?knee*(1-f):(step*.28+sit*.47)*(1-f)+knee*f;
        const bend=upper?.42+.58*f:.42*f;
        up=h+jump+(lift-jump)*bend+(!upper?Math.max(0,step)*.098*(1-f):0);
        up+=sit*.18*(upper?1-f:f);
        r=h<.25?.095:upper?.085+.024*f:.064+.021*f;
      }else if(sleeve){
        const reach=side>0?(p.throwTime||0)/.42:0;
        const f=Math.min(1,Math.max(0,(h-1.092)/.259));
        const hand=Math.min(1,Math.max(0,(1.092-h)/.207));
        x=side*(.293-.09*f+.002*hand);
        z=-side*walk*.13*(1-f)+(.115-side*walk*.11+reach*.32)*hand;
        up=Math.min(1.351,Math.max(.885,h))+lift+reach*(.25*(1-f)+.43*hand);
        r=.098+f*.029-.009*hand;
      }else{
        h=Math.max(.73,Math.min(1.438,h));up=h+lift;
        r=h<1.176?.285-(h-.746)*.114:
          h<1.372?.236+(h-1.176)*.158:.267-(h-1.372)*1.318;
      }
      const a=angle+u/r0;
      return at(x+(r+depth)*Math.sin(a),up,z+(r+depth)*Math.cos(a));
    }
    function patch(u,v,size,steps){
      const middle=surface(u,v,.007+.21*size);
      let last;
      for(let i=0;i<=steps;i++){
        const a=2*Math.PI*i/steps;
        const radius=size*(1+.16*Math.sin(5*a+angle)+.08*Math.cos(3*a));
        const edge=surface(u+Math.sin(a)*radius,v+Math.cos(a)*radius*.82,.006);
        if(last)g.face(middle,last,edge,null,ice,-2,[0,.95,.3]);
        last=edge;
      }
    }
    patch(0,0,scale,close?17:9);
    if(close)for(let j=0;j<6;j++){
      const a=j*2.4+angle;
      patch(Math.sin(a)*scale*1.32,Math.cos(a)*scale*1.1,scale*(.1+.05*(j%3)),5);
    }
  }
}

// Paint only the perimeter. Repeated hits replace the previous layer so
// snow cannot build up across the player's sightline.
function frostOnLens(){
  const layer=document.createElement('canvas');
  document.getElementById('lensSnow')?.remove();
  layer.id='lensSnow';
  layer.setAttribute('aria-hidden','true');
  layer.style.cssText='position:fixed;inset:0;pointer-events:none;width:100%;height:100%';
  const ratio=Math.min(1,1600/innerWidth);
  const w=layer.width=Math.round(innerWidth*ratio),h=layer.height=Math.round(innerHeight*ratio);
  const ctx=layer.getContext('2d');
  const unit=Math.min(w,h);
  for(let i=0;i<12;i++){
    const vertical=i%2;
    const pos=(i%4<2?0:1);
    const x=vertical?pos*w:Math.random()*w;
    const y=vertical?Math.random()*h:pos*h;
    const r=unit*(.04+.089*Math.random());
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r*1.74);
    gradient.addColorStop(0,'#f3fbffe6');
    gradient.addColorStop(.52,'#e5f2ff69');
    gradient.addColorStop(1,'#e0f4ff00');
    ctx.fillStyle=gradient;
    ctx.fillRect(x-r*2,y-r*2,r*4,r*4);
    for(let j=0;j<130;j++){
      const a=Math.random()*Math.PI*2,d=Math.pow(Math.random(),2)*1.83;
      const s=r*(.008+Math.random()**3*.12)/(1+d);
      ctx.fillStyle=j%2?'#ffffffcc':'#d8efffd6';
      ctx.beginPath();
      ctx.ellipse(x+r*d*Math.cos(a),y+r*d*Math.sin(a),s,s*.81,a,0,Math.PI*2);
      ctx.fill();
    }
  }
  document.getElementById('app').append(layer);
  const effect=layer.animate([
    {opacity:.91,transform:'scale(1)'},
    {opacity:.8,transform:'scale(1.02)',offset:.2},
    {opacity:0,transform:'scale(1.05)'}
  ],{duration:1030,easing:'ease-out',fill:'forwards'});
  effect.onfinish=()=>layer.remove();
}
