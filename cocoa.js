'use strict';

function createCocoa({camera,flash,send}){
  const ingredients=[['黑巧','白巧','榛果巧'],['热牛奶','燕麦奶','豆乳'],['棉花糖','肉桂','薄荷']];
  const stages=['融巧克力','加热奶','加装饰','趁热送出'];
  const hud=document.createElement('canvas');
  hud.className='activity-card cocoa-hud';
  const solo=document.documentElement?.hasAttribute('data-static')&&location.origin!=='https://yanshaoqwq.github.io';
  const w=564,h=284;
  hud.width=w*2;hud.height=h*2;
  hud.hidden=true;
  hud.setAttribute('role','status');
  hud.style.cssText='position:fixed;bottom:12%;left:50%;transform:translateX(-50%);width:min(564px,96vw,116vh);height:auto;pointer-events:none';
  document.querySelector('#app').append(hud);
  const ctx=hud.getContext('2d');
  ctx.scale(2,2);
  let compact=false;
  function sizePanel(small){
    if(small===compact)return;
    compact=small;
    hud.width=2*(small?320:w);
    hud.height=2*(small?224:h);
    ctx.scale(2,2);
  }
  const gold='#ffd898',milk='#fffaf0',dim='#c4d7ed',mint='#91edcb',rose='#ffab99';
  let board=null,slot=0,choice=0,time=0,age=0,waiting=0;
  function nearby(){
    return camera.x>=-8.95&&camera.x< -3.87&&Math.abs(camera.z+33)<4.65;
  }
  function sync(state){
    const was=board?.joined;
    if(state?.joined){
      const player=state.crew.find(p=>p.id===state.me);
      if(!player)return;
      if(!was||board.round!==state.round)slot=player.slot;
      const prev=board?.orders[slot],now=state.orders[slot];
      if(prev?.id!==now?.id||prev?.step!==now?.step)choice=0;
      if(was&&board.left>0&&!state.left)flash('打烊啦，今晚送出了 '+state.cups+' 杯热可可');
      waiting=0;
    }
    board=state;
    age=0;
  }
  function clear(){
    if(board?.joined)send({type:'leave'});
    board=null;
    waiting=0;
    hud.hidden=true;
  }
  function key(code,down){
    if(code==='KeyF'&&(nearby()||board?.joined)){
      if(down){
        if(board?.joined)clear();
        else if(!waiting){
          waiting=2.4;
          send({type:'join'});
        }
      }
      return true;
    }
    if(!board?.joined||!['KeyQ','KeyE','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(code))return false;
    if(!down)return true;
    const {round,left}=board;
    if(!left){
      if(code==='Space')send({type:'again',round});
    }else if(code==='Space'){
      const o=board.orders[slot];
      send({type:'brew',round,slot,ticket:o.id,step:o.step,ingredient:choice});
    }else if(code==='ArrowUp'||code==='ArrowDown'){
      choice=(choice+(code==='ArrowUp'?2:1))%3;
    }else{
      slot=(slot+(['KeyQ','ArrowLeft'].includes(code)?2:1))%3;
      choice=0;
      send({type:'pick',slot,round});
    }
    return true;
  }
  function rect(x,y,width,height,r,color){
    ctx.fillStyle=color;
    ctx.beginPath();ctx.roundRect(x,y,width,height,r);ctx.fill();
  }
  function text(str,x,y,size,color=milk,align='left',weight=500){
    ctx.font=weight+' '+size+'px "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
    ctx.fillText(str,x,y);
  }
  function cup(x,y,progress){
    ctx.save();
    ctx.translate(x,y);
    for(let j=0;j<3;j++){
      const t=(time*.72+j*.33)%1;
      const u=(j-1)*5+2*Math.sin(time*3+t*6);
      rect(u,-14-14*t,2,5,1,'rgba(255,243,204,'+(.58*(1-t))+')');
    }
    ctx.strokeStyle=gold;ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(12,1,6,0,Math.PI*2);ctx.stroke();
    rect(-12,-10,26,23,[2,2,8,8],'#bb493f');
    rect(-13,-11,28,5,2,milk);
    rect(-11,-10,24,3,1,progress<1?'#361f24':progress===1?'#814d35':'#d59761');
    if(progress===3)for(let j=-1;j<=1;j++)rect(j*6-2,-14+Math.abs(j),5,5,2,milk);
    text('❄',1,3,12,milk,'center');
    ctx.restore();
  }
  function ticket(o,i){
    const x=17+179*i,selected=slot===i;
    const people=board.crew.filter(p=>p.slot===i&&p.id!==board.me).length;
    rect(x,50,171,85,12,selected?'#725336':'#d5ecff12');
    if(selected){ctx.strokeStyle=gold;ctx.lineWidth=1.5;ctx.stroke()}
    text('#'+o.id+'  '+stages[o.step],x+10,68,13,selected?gold:milk);
    text(Math.ceil(o.life)+'s',x+160,68,13,o.life<9?rose:dim,'right');
    o.recipe.forEach((item,k)=>{
      const completed=o.step>k;
      text(ingredients[k][item],x+31+k*54,95,13,completed?mint:o.step===k?gold:dim,'center');
      rect(x+9+k*54,108,45,3,2,completed?mint:o.step===k?gold:'#bcd4e743');
    });
    text(people?'同单伙伴 × '+people:o.helpers?'已做 '+o.step+' 步':'待制作',x+10,123,11,people?mint:dim);
    if(selected)text('当前',x+160,123,11,gold,'right');
  }
  // On a phone, keep all three timers visible and expand only the selected recipe.
  function drawCounter(){
    const {left,crew,orders,score,cups,combo,event}=board;
    const me=crew.find(p=>p.id===board.me),o=orders[slot];
    if(!left){
      cup(160,54,3);
      text('今夜打烊  ·  '+score+' 分',160,90,19,gold,'center',650);
      text('送出 '+cups+' 杯    合作 '+board.teamwork+' 杯    超时 '+board.lost+' 单',160,121,14,milk,'center');
      text('最长连单 × '+board.longest+'    你完成了 '+me.steps+' 步',160,148,13,dim,'center');
      text('点「制作 / 交杯」再开一班',160,184,14,gold,'center');
      return;
    }
    text('电车可可铺',15,29,15,gold,'left',650);
    text(cups+' 杯  ·  连单 ×'+combo,153,29,12,dim,'center');
    text(score+' 分',255,29,13,mint,'right');
    text(Math.ceil(left)+'s',304,29,14,left<=12?rose:milk,'right',650);
    orders.forEach((order,i)=>{
      const x=13+100*i,selected=slot===i;
      rect(x,45,94,50,6,selected?'#923447':'#d5ecff16');
      if(selected){ctx.lineWidth=1.5;ctx.strokeStyle=gold;ctx.stroke()}
      text('#'+order.id,x+8,59,12,selected?gold:dim);
      text(Math.ceil(order.life)+'s',x+86,59,12,order.life<9?rose:milk,'right');
      text(stages[order.step],x+47,79,14,selected?milk:dim,'center',selected?650:500);
    });
    o.recipe.forEach((item,i)=>{
      const color=i<o.step?mint:i===o.step?gold:dim;
      text((i<o.step?'✓ ':i===o.step?'▸ ':'')+ingredients[i][item],60+100*i,111,13,color,'center');
    });
    if(o.step===3){
      cup(45,154,3);
      text('点「制作 / 交杯」趁热送出',82,144,15,gold);
      text(solo?'下一份订单马上就来':'和伙伴合做一单，额外 +25',82,166,13,dim);
    }else{
      ingredients[o.step].forEach((label,i)=>{
        const x=13+100*i;
        rect(x,126,94,26,4,i===choice?milk:'#c3d6ec18');
        text(label,x+47,139,13,i===choice?'#4b262d':dim,'center');
      });
      gauge(o,20,169,280);
    }
    const partners=crew.filter(p=>p.id!==board.me&&p.slot===slot).length;
    const hint=o.step===3?'制作完成':o.recipe[o.step]===choice?'光点进金区时点制作':'用右侧选料键切换配料';
    const note=me.note||event||hint;
    text(note,160,192,13,me.note||event?gold:milk,'center');
    if(partners)text('同单伙伴 × '+partners,160,207,11,mint,'center');
  }
  function gauge(o,x,y,width){
    const {phase,center,radius}=o.gauge;
    const mid=x+width*center,half=width*radius,bonus=width*.067;
    rect(x,y-3, width,7,3,'#b4c8e745');
    rect(mid-half,y-6,2*half,13,6,'#c3824a');
    rect(mid-bonus,y-6,2*bonus,13,5,gold);
    const t=(phase+Math.min(age,.12)*(.51+.09*o.step))%2;
    const point=x+width*(1-Math.abs(1-t));
    rect(point-7,y-9,14,19,7,'#302220');
    rect(point-5,y-8,10,16,5,milk);
  }
  function draw(touch){
    const p=board.crew.find(entry=>entry.id===board.me);
    const {left,crew,score,cups,combo,event,orders}=board;
    if(!left){
      rect(76,83,412,191,19,'#0a1d32f5');
      cup(115,129,3);
      text('今夜打烊  ·  全店 '+score+' 分',151,119,19,gold);
      text('送出 '+cups+' 杯'+(solo?'':'    合作 '+board.teamwork+' 杯')+'    超时 '+board.lost+' 单',151,150,14);
      text('最长连单 × '+board.longest+'      你完成了 '+p.steps+' 步',151,178,14,dim);
      rect(98,205,368,1,0,'#e7d7c344');
      text(touch?'点「制作 / 交杯」再开一班，或点「离开」':'空格  再开一班        F  离开',282,238,15,gold,'center');
      return;
    }
    text('电车可可铺',18,28,17,gold,'left',650);
    text(crew.length+' 人  ·  '+cups+' 杯  ·  连单 ×'+combo,124,29,13,dim);
    text(score+' 分',355,28,16,mint,'right');
    text(Math.ceil(left)+' 秒',452,28,16,left<=12?rose:milk,'right',650);
    text(touch?'点「离开」':'F  离开',544,28,13,dim,'right');
    orders.forEach(ticket);
    const o=orders[slot];
    cup(43,177,o.step);
    if(o.step===3){
      text(touch?'完成了！点「制作 / 交杯」送出这一杯':'完成了！按空格送出这一杯',78,161,16,gold);
      text(solo?'送出这杯后会收到下一份订单':'队友也可以帮忙交付，多人完成同一单有额外奖励',78,191,14,dim);
    }else{
      const options=ingredients[o.step];
      text('需要 '+options[o.recipe[o.step]],78,161,15,gold);
      options.forEach((name,i)=>{
        const x=180+i*66,selected=i===choice;
        rect(x,146,61,28,8,selected?milk:'#c3d6ec15');
        text(name,x+30,161,13,selected?'#422e26':dim,'center');
      });
      text(o.recipe[o.step]===choice?'配料正确':'↑ ↓  换配料',543,161,14,o.recipe[o.step]===choice?mint:rose,'right');
      gauge(o,78,193,464);
    }
    const hint=o.step===3?'趁热送出，别让它凉掉':o.recipe[o.step]===choice?
      '光点进金区'+(touch?'点制作':'按空格加工')+'，正中额外 +8':'按 ↑ ↓ 选中订单需要的材料';
    text(p.note||event||hint,282,225,14,p.note||event?gold:milk,'center');
    const controls=touch?'左侧换单    右侧选料、制作与交杯':'Q / E 换单    ↑ ↓ 换料    空格 制作或交付';
    text(controls+(solo?'':'    合作同单 +25'),282,258,13,dim,'center');
  }
  function update(dt,mesh){
    time+=dt;age+=dt;
    const touch=hud.parentElement?.classList.contains('touch-layout');
    if(waiting){
      waiting=Math.max(0,waiting-dt);
      if(!waiting&&!board?.joined)flash(touch?'暂未连上可可铺，点加入重试':'暂未连上可可铺，按 F 重试');
    }
    if(!nearby()){
      if(board?.joined)clear();
      hud.hidden=true;
      return;
    }
    hud.hidden=false;
    const playing=board?.joined?'yes':'no';
    if(hud.getAttribute('data-playing')!==playing)hud.setAttribute('data-playing',playing);
    sizePanel(!!(touch&&board?.joined));
    const current=board?.joined&&board.orders[slot];
    const caption=!current?'电车可可铺 · '+(touch?'点加入':'按 F 加入'):!board.left?'打烊 · '+board.cups+' 杯':
      '第 '+(slot+1)+' 单 · '+stages[current.step]+(current.step<3?' · 需要'+ingredients[current.step][current.recipe[current.step]]+' · 已选'+ingredients[current.step][choice]:'');
    if(hud.getAttribute('aria-label')!==caption)hud.setAttribute('aria-label',caption);
    ctx.clearRect(0,0,w,h);
    if(compact)drawCounter();
    else if(board?.joined)draw(touch);
    else{
      rect(153,235,258,42,21,'#0c1b30ee');
      if(touch)text(waiting?'正在连接…':'电车可可铺　点「加入」',282,256,15,gold,'center');
      else{
        rect(167,244,24,24,6,gold);
        text('F',179,256,14,'#342920','center');
        text(waiting?'正在连接…':'电车咖啡铺 · '+(solo?'做热可可':'合作做热可可'),202,256,14);
      }
    }
    if(board?.orders&&mesh){
      board.orders.forEach((o,i)=>{
        const z=-33+(i-1)*1.36;
        for(let k=0;k<o.step;k++)mesh.point(-8.77,1.49+k*.064,z,0xffc479,.046,.93);
        if(o.step===3)mesh.point(-8.7,1.762,z,0x91ffdf,.097,.87+.12*Math.sin(time*6));
      });
    }
  }
  return {update,key,clear,sync,active:()=>!!board?.joined};
}
