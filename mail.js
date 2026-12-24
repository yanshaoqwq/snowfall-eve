'use strict';

function christmasPost(camera,company,pause,resume,flash){
  const get=id=>document.getElementById(id);
  const dialog=get('postOffice'),button=get('mailButton'),input=get('mailInput');
  const write=get('mailWrite'),read=get('mailRead'),mine=get('mailMine');
  const submit=get('mailSend'),remove=get('mailRemove'),next=get('mailNext');
  const status=get('mailStatus'),counter=get('mailCounter');
  const notices={sent:'明信片已盖章，正在等一位旅人。',replied:'回信已送达，这张明信片已从邮筒取下。',
    removed:'已移除这张明信片。',slow:'等邮戳晾干，再过几秒寄吧。',full:'这里的信太多了，稍后再来吧。',
    changed:'这张明信片已被取走。',far:'请走近红邮筒。',invalid:'请写下 1 到 80 个字。',
    limit:'最多保留六张，请先在「我的信」移除一张。',received:'有旅人回信了！'};
  let key=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
  let stored=false;
  try{
    const old=localStorage.getItem('eve.mail');
    if(/^[a-f0-9]{32}$/.test(old))key=old;
    else localStorage.setItem('eve.mail',key);
    stored=true;
  }catch{}
  let state,tab,box,selected,pending,confirm=false;
  const drafts=new Map();
  const dist=b=>Math.hypot(camera.x-b.x,camera.z-b.z);
  const near=()=>camera.inside?-1:postboxes.findIndex(b=>dist(b)<3.4);
  const cards=()=>tab==='mine'?state.own:tab==='read'&&state.box===box?state.street:[];
  const draftId=()=>tab==='write'?'box'+box:selected;
  function count(){
    counter.textContent=input.hidden?'':input.value.length+' / 80';
    submit.disabled=!!pending||!input.value.trim()||state?.box!==box;
    input.readOnly=!!pending;
    for(const node of [remove,next,write,read,mine])node.disabled=!!pending;
  }
  input.oninput=()=>{drafts.set(draftId(),input.value);count()};
  function render(){
    if(!state||!dialog.open)return;
    const site=postboxes[box],rows=cards();
    const card=rows.find(c=>c.id===selected)||rows[0];
    const id=card?.id;
    if(selected!==id)confirm=false;
    selected=id;
    write.hidden=read.hidden=!site;
    read.textContent='拾信 · '+(state.counts[box]||0);
    mine.textContent='我的信 · '+state.own.length;
    for(const [node,name] of [[write,'write'],[read,'read'],[mine,'mine']])node.setAttribute('aria-pressed',String(tab===name));
    get('mailStamp').dataset.box=card?.box??box;
    const label=card?postboxes[card.box].name+'　'+(rows.indexOf(card)+1)+' / '+rows.length:
      tab==='write'?site.name+'　·　致下一位旅人':tab==='read'?site.name:'我的信箱';
    get('mailFrom').textContent=label;
    const empty=state.box!==box?'正在打开邮筒……':'雪还在下，暂时没有新信。写一张留给后来的人吧。';
    get('mailText').textContent=card?.text??(tab==='write'?'':tab==='read'?empty:'寄出的明信片和收到的回信都会放在这里。');
    get('mailReply').textContent=tab==='mine'&&card?(card.reply?'回信　'+card.reply:'还在等一位旅人……'):'';
    next.hidden=rows.length<2;
    remove.hidden=tab!=='mine'||!card;
    remove.textContent=confirm?'确定移除？':'移除';
    input.hidden=submit.hidden=tab==='mine'||tab==='read'&&!card;
    input.placeholder=tab==='write'?'愿读到这张卡片的你……':'写给寄信人的回信……';
    submit.textContent=tab==='write'?'盖章寄出':'寄出回信';
    const draft=drafts.get(draftId())||'';
    if(input.value!==draft)input.value=draft;
    let note='匿名投递，路过的人都能读。首封回信只送给寄信人。请勿留下联系方式。';
    if(tab==='mine'){
      note='寄信或回信后保留 7 天。移除后无法恢复。';
      if(!site){
        const closest=postboxes.reduce((a,b)=>dist(a)<dist(b)?a:b);
        note='走近红邮筒可以寄信、拾信。最近的在'+closest.name+'，约 '+Math.round(dist(closest))+' 米。按住地图查看。'+note;
      }
    }
    get('mailNote').textContent=note+(stored?' 请用同一浏览器查收。':' 本次无法保存信箱，刷新将无法收信。');
    count();
  }
  function switchTo(name){
    tab=name;selected=undefined;confirm=false;status.textContent='';render();
  }
  function open(){
    if(!state||dialog.open||!pause())return;
    box=near();
    dialog.showModal();
    switchTo(box<0?'mine':state.counts[box]?'read':'write');
    if(!company.mail({action:'open',box}))status.textContent='网络繁忙，请重新打开邮局。';
  }
  function close(){
    if(!dialog.open)return;
    dialog.close();resume();
  }
  function sync(msg){
    if(msg?.event==='ready'){company.mail({action:'hello',key});return}
    state=msg;button.hidden=!state;
    if(!state){
      pending=null;drafts.clear();close();return;
    }
    const replies=state.own.filter(c=>c.reply).length;
    button.firstChild.textContent=replies?'回信 '+replies+' ':'邮局 ';
    button.classList.toggle('has-reply',!!replies);
    const event=msg.event;
    if(event==='received'&&!dialog.open)flash('有旅人回信了，打开邮局查看');
    if(event&&event!=='received'){
      const sent=pending;
      pending=null;
      if(event==='sent'||event==='replied'){
        drafts.delete(sent?.draft);
        switchTo(event==='sent'?'mine':'read');
        if(event==='sent')selected=state.own.at(-1)?.id;
      }
    }
    if(notices[event])status.textContent=notices[event];
    render();
  }
  function act(action){
    if(pending)return;
    if(company.mail({action,box,id:selected,text:input.value}))pending={draft:draftId()};
    status.textContent=pending?'投递中……':'网络繁忙，请再试一次。';
    count();
  }
  button.onclick=open;
  get('mailClose').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close()};
  // The touch action opens on pointerdown. Its trailing click may already
  // land on the backdrop, so only dismiss on a fresh press outside.
  dialog.onpointerdown=e=>{if(e.target===dialog){e.preventDefault();close()}};
  write.onclick=()=>switchTo('write');read.onclick=()=>switchTo('read');mine.onclick=()=>switchTo('mine');
  next.onclick=()=>{
    const rows=cards();
    selected=rows[(rows.findIndex(c=>c.id===selected)+1)%rows.length].id;
    confirm=false;status.textContent='';render();
  };
  remove.onclick=()=>{if(confirm)act('remove');else{confirm=true;render()}};
  submit.onclick=()=>act(tab==='write'?'send':'reply');
  return {sync,open,isOpen:()=>dialog.open,near:()=>!!state&&near()>=0,
    drawMap(pen){
      for(const [i,{x,z}] of postboxes.entries()){
        pen.fillStyle=state?.counts[i]?'#dc3651':'#99243c';pen.strokeStyle='#fff4df';pen.lineWidth=1;
        pen.fillRect(x-5,z-3.5,10,7);pen.strokeRect(x-5,z-3.5,10,7);
        pen.beginPath();pen.moveTo(x-5,z-3.5);pen.lineTo(x,z+.7);pen.lineTo(x+5,z-3.5);pen.stroke();
      }
    }};
}
