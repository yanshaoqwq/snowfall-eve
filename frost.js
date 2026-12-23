'use strict';

// Attach powder to the same joints used to draw the moving outfit.
function paintFrost(g,p,dist,at,lift,walk,{limbs,head,chest,hem,back}){
  if(dist>45)return;
  const close=dist<13;
  if(close){
    g.drift(...head(.075,2.022,-.05),.042,.016,.044,ice,7);
    g.drift(...head(-.054,1.905,-.041),.065,.028,.058,ice,7);
    for(const side of [-1,1]){
      g.drift(...chest(side*.205,1.408,-.013),.071,.029,.064,ice,7);
      g.drift(...chest(side*.257,1.385,.014),.027,.016,.04,ice,6);
      g.drift(...head(side*.127,1.815,.153),.035,.016,.03,ice,7);
    }
  }
  for(const {angle,y,age} of p.marks||[]){
    if(age>=12)continue;
    const limb=limbs[Math.sin(angle)<0?0:1];
    const leg=y<hem,hat=y>1.54,scarf=y>=1.35&&!hat;
    const sleeve=!leg&&y>.89&&y<1.36&&Math.abs(Math.sin(angle))>.77;
    const center=hat?1.784:scarf?1.403:leg?Math.max(.18,y):Math.min(1.316,Math.max(hem+.06,y));
    const scale=(leg||sleeve?.051:hat?.039:scarf?.057:.082)*Math.min(1,(12-age)/4);
    function surface(u,v,depth){
      const h=center+v;
      if(hat)return head((.22+depth)*Math.sin(angle+u/.22),Math.max(1.754,Math.min(1.81,h)),(.222+depth)*Math.cos(angle+u/.22));
      if(leg||sleeve){
        const upper=leg?h>.49:h>1.103;
        const a=leg?(upper?limb.knee:limb.ankle):(upper?limb.elbow:limb.hand);
        const b=leg?(upper?limb.hip:limb.knee):(upper?limb.shoulder:limb.elbow);
        const f=leg?(upper?(h-.49)/.348:(h-.186)/.304):(upper?(h-1.103)/.228:(h-.902)/.201);
        const r=(leg?(upper?.082:.067):.101)+depth;
        const theta=angle+u/r;
        return at(a[0]+(b[0]-a[0])*f+Math.sin(theta)*r,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f+Math.cos(theta)*r);
      }
      const flare=Math.max(0,Math.min(1,(1-h)/(1-hem-.073)));
      const bust=Math.min(1,Math.max(0,(h-1.076)/.173));
      const r=scarf?.226:.179+flare*.087+bust*.034;
      const d=scarf?.188:.133+flare*.059+bust*.026;
      const theta=angle+u/r;
      return chest((r+depth)*Math.sin(theta),h,(d+depth)*Math.cos(theta)+(scarf?.009:flare*back+bust*.011));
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
