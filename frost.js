'use strict';

// Attach powder to the same joints used to draw the moving outfit.
function paintFrost(g,p,dist,at,lift,walk,{limbs,head,chest,hem,back,coat}){
  if(dist>45)return;
  const close=dist<13;
  if(close){
    if((p.look??p.id%4)===3)g.drift(...head(-.073,1.911,-.05),.041,.011,.034,ice,8);
    else{
      g.drift(...head(.123,1.964,-.085),.033,.014,.035,ice,7);
      g.drift(...head(-.043,1.903,-.041),.05,.019,.045,ice,7);
    }
    for(const side of [-1,1]){
      const cape=(p.look??p.id%4)===0;
      g.drift(...chest(side*.189,cape?1.387:1.382,-.013),.029,.011,.028,ice,7);
      g.drift(...head(side*.122,1.82-.005*side,.156),.026,.011,.023,ice,7);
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
      if(hat){
        const a=angle+u/.21,beret=(p.look??p.id%4)===3;
        const x=((beret?.205:.213)+depth)*Math.sin(a),z=((beret?.207:.216)+depth)*Math.cos(a);
        return head(x,Math.max(1.76,Math.min(1.805,h))+.06*z-(beret?.12:.041)*x,z);
      }
      if(sleeve&&limb.sleeve){
        // Material coordinate 0 is the armhole, 1 the elbow and 2 the
        // cuff. Keep the snow on that same triangle when the arm lifts.
        const t=1+(1.088-h)/(h>1.088?.241:.211);
        return limb.sleeve(Math.max(.07,Math.min(2,t)),angle+u/.073,depth);
      }
      if(leg||sleeve){
        const upper=leg?h>.487:h>1.088;
        const a=leg?(upper?limb.knee:limb.ankle):(upper?limb.elbow:limb.hand);
        const b=leg?(upper?limb.hip:limb.knee):(upper?limb.shoulder:limb.elbow);
        const f=leg?(upper?(h-.487)/.367:(h-.186)/.301):(upper?(h-1.088)/.241:(h-.877)/.211);
        const r=(leg?(upper?.055+.028*f:.062):upper?.074:.068)+depth;
        const theta=angle+u/r;
        return at(a[0]+(b[0]-a[0])*f+Math.sin(theta)*r,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f+Math.cos(theta)*r);
      }
      const flare=Math.max(0,Math.min(1,(1-h)/(1-hem-.073)));
      const bust=Math.min(1,Math.max(0,(h-1.076)/.173));
      const r=scarf?.194:.179+flare*.087+bust*.034;
      const d=scarf?.184:.133+flare*.059+bust*.026;
      const theta=angle+u/r;
      if(coat&&!scarf)return coat(theta,h,depth);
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

// A narrow canvas follows the lower edge. Redraw only on resize, keeping
// each crystal circular even on ultrawide and portrait displays.
function drawSnowEdge(canvas){
  const ctx=canvas.getContext('2d');
  function paint(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const d=Math.min(devicePixelRatio,2),scale=Math.max(.57,Math.min(1.48,w/1260,h/312));
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    ctx.scale(d,d);
    let seed=87341;
    const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    // The rightmost third rises more sharply, like the lip of a snowdrift.
    const button=document.getElementById('enterButton').getBoundingClientRect();
    const base=t=>h*(.986+.013*Math.sin(t*14)-.31*t*t-.49*t**9);
    const start=Math.max(.16,(button.left+6)/w);
    const lift=Math.max(0,base(start)-(button.top-canvas.getBoundingClientRect().top)+16);
    const edge=t=>base(t)-lift*Math.sin(Math.PI*.5*Math.min(1,t/start))**3*(t>start?(1-t)/(1-start):1);
    function line(x,y,a,b,width,color){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    function crystal(x,y,r,angle,detail){
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(r,r);
      ctx.lineCap='round';ctx.lineJoin='round';
      ctx.beginPath();
      for(let k=0;k<6;k++){
        ctx.rotate(Math.PI/3);
        ctx.moveTo(0,0);ctx.lineTo(0,-1);
        for(const s of [-1,1]){
          ctx.moveTo(0,-.53);ctx.lineTo(s*.21,-.75);
          if(detail){
            ctx.moveTo(0,-.25);ctx.lineTo(s*.22,-.38);ctx.lineTo(s*.22,-.54);
            ctx.moveTo(0,-.72);ctx.lineTo(s*.14,-.86);
            ctx.moveTo(0,-.94);ctx.lineTo(s*.046,-1);ctx.lineTo(0,-1.07);
          }
        }
      }
      ctx.lineWidth=Math.max(.023,scale*.95/r);ctx.strokeStyle='#e9fbff';ctx.stroke();
      ctx.restore();
    }
    function shine(x,y,r){
      ctx.save();ctx.translate(x,y);
      const aura=ctx.createRadialGradient(0,0,0,0,0,r*2.7);
      aura.addColorStop(0,'#f6ffffdc');aura.addColorStop(.28,'#99edff68');aura.addColorStop(1,'#6fdcff00');
      ctx.fillStyle=aura;ctx.fillRect(-3*r,-3*r,r*6,r*6);
      ctx.fillStyle='#fff';ctx.beginPath();
      for(let k=0;k<4;k++){
        ctx.rotate(Math.PI/2);ctx.lineTo(0,r);ctx.lineTo(.13*r,.13*r);
      }
      ctx.fill();ctx.restore();
    }
    const rim=new Path2D();
    rim.moveTo(-2,edge(0));
    for(let i=0;i<=300;i++)rim.lineTo(w*i/300,edge(i/300));
    const fill=new Path2D(rim);
    fill.lineTo(w,h);fill.lineTo(0,h);fill.closePath();
    const drift=ctx.createLinearGradient(w*.77,h*.58,w*.88,h*1.06);
    drift.addColorStop(0,'#e8fdffcd');drift.addColorStop(.28,'#d5f2ffe0');
    drift.addColorStop(.7,'#f3fcfffa');drift.addColorStop(1,'#d8edfffa');
    ctx.fillStyle=drift;ctx.fill(fill);
    for(const [weight,color] of [[13,'#74dcff22'],[5,'#95e7ff8c'],[1.6,'#fcffff']]){
      ctx.strokeStyle=color;ctx.lineWidth=weight*scale;ctx.stroke(rim);
    }
    ctx.lineCap='round';
    for(let x=0;x<w;x+=scale*(2+rnd()*5)){
      const t=x/w,y=edge(t),slope=Math.atan2(edge(t+.001)-y,w*.001);
      const len=scale*(2+rnd()**3*(8+31*t**5));
      const a=slope-(.48+rnd()*.91);
      const dx=len*Math.cos(a),dy=len*Math.sin(a);
      line(x,y,x+dx,y+dy,scale*(.55+rnd()),rnd()>.5?'#bbedffdc':'#f8ffffba');
      if(len>8)for(const f of [.36,.68])for(const side of [-1,1]){
        const p=x+dx*f,q=y+dy*f;
        line(p,q,p+len*.23*Math.cos(a+side*.94),q+len*.23*Math.sin(a+side*.94),.85*scale,'#e0fbff');
      }
    }
    for(let j=0;j<w*.58/scale;j++){
      const t=rnd(),x=w*t,y=edge(t)+(rnd()-.72)*(5+96*rnd()**3)*scale;
      ctx.fillStyle=j%2?'#f9ffffbc':'#9edcffbe';
      ctx.beginPath();ctx.arc(x,y,(.32+1.37*rnd()**3)*scale,0,Math.PI*2);ctx.fill();
    }
    for(const [t,r,offset] of [[.035,24,5],[.088,12,17],[.192,16,2],[.344,9,9],[.476,20,3],[.563,11,11],[.667,28,3],[.737,14,20],[.804,11,2],[.862,25,4],[.916,15,18],[.961,34,7],[.992,14,20]]){
      const x=w*t,y=edge(t)-offset*scale;
      crystal(x,y,r*scale,rnd(),r>=15);shine(x,y,r*.46*scale);
    }
    for(let i=0;i<28;i++){
      const t=rnd();shine(w*t,edge(t)-scale*rnd()*16,scale*(2+rnd()*5));
    }
  }
  new ResizeObserver(paint).observe(canvas);
  paint();
}
