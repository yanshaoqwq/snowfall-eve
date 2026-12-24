'use strict';

function createSettings({music,flash,resume,leave}){
  const dialog=document.querySelector('#settings');
  const find=q=>dialog.querySelector(q);
  const full=find('#full'),back=find('#backToTitle'),done=find('#resume');
  const toggle=find('#musicToggle'),volume=find('#volume'),look=find('#sensitivity');
  const visibility=find('#visibility');
  const walkSpeed=find('#walkSpeed'),motion=find('#headMotion');
  const presets=[...dialog.querySelectorAll('input[name="quality"]')];
  let quality=1;
  try{
    const saved=presets.find(p=>p.value===localStorage.getItem('eve.quality'));
    if(saved){saved.checked=true;quality=Number(saved.value)}
    const gain=Number(localStorage.getItem('eve.sensitivity'));
    if(gain>=.5&&gain<=2)look.value=String(gain);
    const distance=Number(localStorage.getItem('eve.visibility'));
    if(distance>=50&&distance<=200)visibility.value=String(distance);
    for(const option of [walkSpeed,motion]){
      const value=localStorage.getItem('eve.'+option.id);
      if(value!==null)option.value=value;
    }
  }catch{}
  function remember(name,value){
    try{localStorage.setItem('eve.'+name,String(value))}catch{}
  }
  for(const preset of presets){
    preset.onchange=()=>{
      if(!preset.checked)return;
      quality=Number(preset.value);
      remember('quality',quality);
    };
  }
  function labels(){
    find('#lookValue').value=Number(look.value).toFixed(2)+'×';
    find('#visibilityValue').value=visibility.value+' 米';
    find('#walkValue').value=Number(walkSpeed.value).toFixed(1)+' m/s';
    find('#motionValue').value=motion.value+'%';
    find('#volumeValue').value=volume.value+'%';
    find('#nowPlaying').textContent=toggle.getAttribute('aria-pressed')==='true'
      ?toggle.title.split(' · M')[0]:'已暂停';
  }
  for(const slider of [look,visibility,walkSpeed,motion])slider.oninput=()=>{
    remember(slider.id,slider.value);
    labels();
  };
  volume.addEventListener('input',labels);
  find('#nextTrack').onclick=()=>music.key({code:'KeyN'});
  // Also follow automatic track changes and volume changes from shortcuts.
  new MutationObserver(labels).observe(toggle,{attributes:true,attributeFilter:['title','aria-pressed']});
  function display(){
    const active=!!document.fullscreenElement;
    full.disabled=!document.fullscreenEnabled&&!active;
    full.querySelector('span').textContent=active?'退出全屏':full.disabled?'不支持全屏':'进入全屏';
    full.setAttribute('aria-pressed',String(active));
  }
  const app=document.querySelector('#app');
  const invite=find('#invitation'),spot=find('#inviteSpot'),share=find('#shareInvite');
  const result=find('#inviteResult'),link=find('#inviteUrl');
  const inviteUrl=()=>'https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view='+spot.value;
  document.querySelector('#inviteFriends').onclick=()=>{
    open(false);
    if(find('#changeLook').getAttribute('aria-expanded')==='true')find('#changeLook').click();
    invite.open=true;
    spot.focus();
  };
  spot.onchange=()=>{link.hidden=true;result.textContent=''};
  find('#copyInvite').onclick=async()=>{
    const url=inviteUrl();
    try{
      await navigator.clipboard.writeText(url);
      result.textContent='已复制公共街区链接';
    }catch{
      link.value=url;link.hidden=false;link.select();
      result.textContent='请手动复制公共街区链接';
    }
  };
  share.hidden=!navigator.share;
  share.onclick=async()=>{
    try{
      await navigator.share({title:'雪落之夜',text:'来雪镇吧，我们在'+spot.selectedOptions[0].text+'见。',url:inviteUrl()});
    }catch(error){if(error.name!=='AbortError')result.textContent='分享未完成，可以复制链接。'}
  };
  const group=find('#qqGroup'),number=group.querySelector('strong'),copy=group.querySelector('span');
  let copyTimer;
  group.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(number.textContent);
      copy.textContent='已复制';
    }catch{
      const selection=window.getSelection();
      selection.selectAllChildren(number);
      copy.textContent='请手动复制';
    }
    clearTimeout(copyTimer);
    copyTimer=setTimeout(()=>copy.textContent='复制',2400);
  };
  // Lock the non-modifier keys used by browser shortcuts. Keep Alt and Tab
  // out of this list so the OS can always switch to another application.
  const reservedKeys=[
    ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',letter=>'Key'+letter),
    ...Array.from('0123456789',digit=>'Digit'+digit),
    ...Array.from({length:12},(_,i)=>'F'+(i+1)),
    'Escape','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End',
    'PageUp','PageDown','Backspace','Space','Minus','Equal','Slash','Enter',
    'NumpadAdd','NumpadSubtract','BrowserBack','BrowserForward','BrowserRefresh'
  ];
  document.addEventListener('fullscreenchange',async()=>{
    display();
    if(!navigator.keyboard?.lock)return;
    if(document.fullscreenElement!==app){navigator.keyboard.unlock();return}
    try{
      await navigator.keyboard.lock(reservedKeys);
    }catch{
      if(document.fullscreenElement===app)flash('浏览器可能保留 Esc，可按 P 打开设置');
    }
  });
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else{
        await app.requestFullscreen();
        // The fullscreen element occupies the top layer above an existing modal.
        if(dialog.open){
          dialog.close();
          dialog.showModal();
          full.focus();
        }
      }
      display();
    }catch{
      full.querySelector('span').textContent='全屏切换失败';
      flash('当前浏览器无法切换全屏');
    }
  };
  function open(walking){
    if(dialog.open)return;
    back.hidden=!walking;
    done.textContent=walking?'继续漫步':'完成';
    display();
    labels();
    dialog.showModal();
    find('.settings-body').scrollTop=0;
  }
  function close(){
    if(!dialog.open)return;
    dialog.close();
    resume();
  }
  dialog.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(event.isComposing)return;
    const editing=event.target.matches('input[type=text],input:not([type]),select');
    if(event.code==='Escape'||(!editing&&event.code==='KeyP')){
      event.preventDefault();
      if(!event.repeat)close();
    }else if(!editing&&music.key(event)){
      event.preventDefault();
      labels();
    }
  });
  dialog.oncancel=event=>{event.preventDefault();close()};
  dialog.onclick=event=>{if(event.target===dialog)close()};
  find('.close').onclick=done.onclick=close;
  back.onclick=()=>{dialog.close();leave()};
  return {open,close,isOpen:()=>dialog.open,quality:()=>quality,
    walkSpeed:()=>Number(walkSpeed.value),motion:()=>Number(motion.value)/100,
    sensitivity:()=>Number(look.value),visibility:()=>Number(visibility.value)};
}
