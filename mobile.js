'use strict';

function mobileControls({canvas,look,press,release,settings}){
  const axes={x:0,y:0},api={axes:()=>axes,update(){}};
  if(!matchMedia('(pointer: coarse)').matches &&
     !(navigator.maxTouchPoints && !matchMedia('(pointer: fine)').matches))return api;
  const app=document.getElementById('app');
  app.classList.add('touch-layout');
  const pad=document.createElement('div');
  pad.id='touchPad';
  pad.hidden=true;
  const button=(code,name,path='')=>'<button type="button" data-input="'+code+'">'+
    (path?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>':'')+
    '<span>'+name+'</span></button>';
  pad.innerHTML=
    button('settings','设置','M3 7h5m4 0h9M3 17h10m4 0h4M8 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0')+
    button('KeyH','招手')+button('KeyZ','躺下')+
    button('Tab','地图','M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15')+
    '<div class="touch-move">'+
    button('ShiftLeft','奔跑','M5 12l7-7 7 7M5 19l7-7 7 7')+
    '<div data-input="move" aria-label="移动摇杆"><i></i></div></div>'+
    '<div class="touch-actions">'+
    button('KeyF','互动','M3 4h18v13h-9l-5 4v-4H3ZM8 10h.2m3.8 0h.2m3.8 0h.2')+
    button('KeyG','重听','M4 4v6h6M4 10a8 8 0 1 1 1 6')+
    button('Space','跳跃','M12 17V3m-6 6 6-6 6 6M5 20h14')+
    button('KeyE','捧雪','M12 2v12M7 5l10 6M7 11l10-6M3 14l5 6h8l5-6')+
    button('KeyQ','抛雪','M3 17a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 10q6-10 16-4m-5 3 6-3-3-5')+
    '</div><div class="touch-orders">'+button('KeyQ','‹ 上一单')+button('KeyE','下一单 ›')+
    button('KeyF','离开')+'</div><div class="touch-brew">'+button('ArrowUp','↑ 选料')+
    button('ArrowDown','↓ 选料')+button('Space','制作 / 交杯')+'</div>';
  app.append(pad);
  const stick=pad.querySelector('[data-input="move"]'),knob=stick.firstElementChild;
  const run=pad.querySelector('[data-input="ShiftLeft"]'),map=pad.querySelector('[data-input="Tab"]');
  const action=pad.querySelector('.touch-actions [data-input="KeyF"] span');
  const seat=app.querySelector('#seatHint'),prompts=app.getElementsByClassName('activity-card');
  const legend=app.querySelector('#mapCard p');
  if(legend)legend.textContent=legend.textContent.replace('松开 Tab 收起','松开收起');
  const sensitivity=app.querySelector('label[for="sensitivity"]');
  if(sensitivity)sensitivity.firstChild.nodeValue='环视灵敏度 ';
  const guide=app.querySelector('.settings-columns section:last-child');
  const voiceOptions=document.getElementById('voiceOptions');
  const note=app.querySelector('#meetOptions small');
  if(note)note.textContent='同区域可见 · 点招手打招呼 · 地图上看约见点';
  if(guide)guide.innerHTML='<h3>触控操作</h3><dl>'+
    '<div><dt>公共聊天</dt><dd>点聊天输入，发送后收起</dd></div>'+
    '<div><dt>圣诞邮局</dt><dd>点邮局查看回信，走近红邮筒寄信</dd></div>'+
    '<div><dt>移动 / 环视</dt><dd>左侧摇杆 / 滑动画面</dd></div>'+
    '<div><dt>慢步 / 奔跑</dt><dd>轻推摇杆 / 点奔跑切换</dd></div>'+
    '<div><dt>室内</dt><dd>点开门，再用摇杆走进去</dd></div><div><dt>长椅</dt><dd>走近点坐下，推动摇杆起身</dd></div>'+
    '<div><dt>躺下</dt><dd>在座位、床边或空地点躺下，推摇杆起身</dd></div>'+
    '<div><dt>捧雪</dt><dd>按住直到揉成雪球</dd></div>'+
    '<div><dt>抛雪</dt><dd>按住蓄力，滑动瞄准，松开抛出</dd></div>'+
    '<div><dt>玻璃街区地图</dt><dd>按住地图查看</dd></div></dl>'+
    '<dl><div><dt>纪念册</dt><dd>点纪念册选取景点、重拍或保存</dd></div></dl>'+
    '<h3>街区小游戏</h3>'+
    '<dl><div><dt>加入 / 离开</dt><dd>靠近摊位点加入</dd></div>'+
    '<div><dt>铜铃</dt><dd>按顺序抛雪敲铃，点重听再听一遍</dd></div>'+
    '<div><dt>热可可</dt><dd>左侧换单，右侧选料，光点进金区制作</dd></div>'+
    '<div><dt>再来一局</dt><dd>点重听或制作</dd></div></dl>';

  if(guide&&voiceOptions)guide.prepend(voiceOptions);
  // One pointer owns each control until it lifts, even if it slides off the button.
  const fingers=new Map();
  let running=false,mode='',seated=false,rising=false;
  function sprint(on){
    if(running!==on)(on?press:release)('ShiftLeft');
    running=on;
    run.setAttribute('aria-pressed',String(on));
  }
  function steer(p,e){
    const dx=e.clientX-p.x,dy=e.clientY-p.y,d=Math.hypot(dx,dy);
    const travel=Math.min(1,p.radius/(d||1));
    knob.style.transform='translate('+dx*travel+'px,'+dy*travel+'px)';
    const strength=Math.max(0,Math.min(1,(d/p.radius-.12)/.88));
    axes.x=dx*strength/(d||1);
    axes.y=-dy*strength/(d||1);
    if(strength&&seated&&!rising){press('KeyF');release('KeyF');rising=true}
  }
  function finish(id){
    const p=fingers.get(id);
    if(!p)return;
    fingers.delete(id);
    p.node.classList.remove('pressed');
    if(p.code==='move'){
      axes.x=axes.y=0;
      knob.style.transform='';
    }else if(p.code!=='look')release(p.code);
  }
  function clear(){
    for(const id of fingers.keys())finish(id);
    sprint(false);
  }
  function down(e){
    if(pad.hidden||e.pointerType==='mouse')return;
    const node=e.target===canvas?canvas:e.target.closest('[data-input]');
    if(!node)return;
    e.preventDefault();
    const code=node.dataset.input||'look';
    if(code==='settings'){settings();clear();return}
    if(code==='ShiftLeft'){sprint(!running);return}
    for(const p of fingers.values())if(p.code===code)return;
    const p={node,code,x:e.clientX,y:e.clientY};
    fingers.set(e.pointerId,p);
    node.setPointerCapture(e.pointerId);
    node.classList.add('pressed');
    if(code==='move'){
      const box=node.getBoundingClientRect();
      p.x=box.left+box.width/2;p.y=box.top+box.height/2;p.radius=box.width*.34;
      steer(p,e);
    }else if(code!=='look')press(code);
  }
  function drag(e){
    const p=fingers.get(e.pointerId);
    if(!p)return;
    if(p.code==='move')steer(p,e);
    else if(p.code==='look'||(p.code==='KeyQ'&&pad.dataset.game!=='cocoa')){
      look(e.clientX-p.x,e.clientY-p.y);
      p.x=e.clientX;p.y=e.clientY;
    }
  }
  for(const node of [pad,canvas]){
    node.addEventListener('pointerdown',down);
    node.addEventListener('pointermove',drag);
    for(const event of ['pointerup','pointercancel','lostpointercapture'])
      node.addEventListener(event,e=>finish(e.pointerId));
    node.addEventListener('contextmenu',e=>e.preventDefault());
  }
  window.addEventListener('blur',clear);
  window.addEventListener('pagehide',clear);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
  api.update=state=>{
    const {walking,menu,game,scene,indoors}=state;
    const next=walking&&!menu?scene+'-'+indoors+'-'+game:'';
    if(next!==mode||seated!==!!state.seated){
      // Keep the stick down while standing up, so movement carries on.
      if(!next||!mode||state.seated||game||pad.dataset.game)clear();
      mode=next;
      pad.hidden=!next;
      seated=!!state.seated;
      rising=false;
      map.hidden=scene!==1||!!game;
      pad.dataset.game=game;
      pad.classList.toggle('indoors',indoors);
      pad.classList.toggle('seated',seated);
      app.dataset.touchGame=game;
    }
    if(!next)return;
    pad.classList.toggle('lying',!!state.lying);
    const label=seated?'起身':game?'离开':seat&&!seat.hidden?(seat.dataset.action?.split(' · ')[0]||'坐下'):
      Array.prototype.some.call(prompts,el=>!el.hidden)?'加入':'互动';
    if(action.textContent!==label)action.textContent=label;
    if(action.parentNode.disabled!==(label==='互动'))action.parentNode.disabled=label==='互动';
  };
  return api;
}
