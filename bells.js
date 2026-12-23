'use strict';

function createBells({camera,flash,send}){
  const names=['Do','Re','Mi','Fa','Sol','La','Si'];
  const steps=[0,2,4,5,7,9,11];
  const tints=[0xff9396,0xffb87a,0xffdf82,0x93e3ad,0x85d5fa,0xa9acff,0xe6a4ff];
  const colors=tints.map(c=>'#'+c.toString(16));
  const bells=steps.map((_,k)=>({
    id:'bell:'+k,x:22.1,y:2.04-.068*Math.abs(k-3),z:-25.6+(k-3)*.9,
  }));
  const swing=bells.map(()=>0);
  const chimes=[];
  function gain(){
    try{
      if(localStorage.getItem('eve.music')==='off')return 0;
      const volume=Number(localStorage.getItem('eve.volume')??30);
      return Math.min(100,Math.max(0,volume||0))*.004;
    }catch{
      return document.querySelector('#musicToggle')?.getAttribute('aria-pressed')==='true'
        ? Number(document.querySelector('#volume')?.value??30)*.004 : 0;
    }
  }
  function hush(){for(const sound of chimes)sound?.pause()}
  function ring(index){
    if(typeof Audio==='undefined')return;
    const volume=gain();
    if(!volume)return;
    const sound=chimes[index]??=new Audio('music/bell.mp3');
    sound.preservesPitch=false;
    sound.playbackRate=2**((steps[index]-7)/12);
    sound.currentTime=0;
    sound.volume=volume;
    sound.play().catch(()=>{}); // Visual feedback also works with audio disabled.
  }
  const hud=document.createElement('canvas');
  hud.className='activity-card bells-hud';
  hud.width=824;
  hud.height=236;
  hud.hidden=true;
  hud.setAttribute('role','status');
  hud.style.cssText='position:fixed;bottom:16%;left:50%;transform:translateX(-50%);width:min(412px,94vw);height:auto;pointer-events:none';
  document.querySelector('#app').append(hud);
  const pen=hud.getContext('2d');
  pen.scale(2,2);
  const gold='#ffdda4',milk='#fff9ea',dim='#c9d8e8';
  let game=null,time=0,notice=0,light=-1,litFor=0,finished=0;
  function nearby(){
    const {x,z}=camera;
    return x>=16.1&&x<22.91&&Math.abs(z+25.6)<5.2;
  }
  function reset(){
    game=null;
    notice=finished=litFor=0;
    light=-1;
    hud.hidden=true;
    hush();
    swing.fill(0);
  }
  function clear(){
    if(game)send({type:'leave'});
    reset();
  }
  function key(code,down){
    if(!nearby())return false;
    if(code==='KeyF'){
      if(down){
        if(game)clear();
        else send({type:'join'});
      }
      return true;
    }
    if(game&&code==='KeyG'){
      if(down&&(game.phase==='complete'||(game.phase==='play'&&game.turn===game.me))){
        send({type:'replay',token:game.token});
      }
      return true;
    }
    return false;
  }
  function bellPose({x,y,z},i){
    const elapsed=1.45-swing[i],amp=swing[i]/1.45;
    const phi=.43*amp*amp*Math.sin(14*elapsed)+.032*Math.sin(2*time+i*2);
    return (h,u=0,v=0)=>[x+u,y+.4-(.4-h)*Math.cos(phi)+v*Math.sin(phi),
      z+(.4-h)*Math.sin(phi)+v*Math.cos(phi)];
  }
  function targets(){
    if(Math.hypot(camera.x-22.1,camera.z+25.6)>=36)return [];
    const cores=[],details=[];
    bells.forEach((bell,i)=>{
      const at=bellPose(bell,i);
      const part=([x,y,z],r)=>({id:bell.id,x,y,z,r});
      cores.push(part(at(.03),.227));
      details.push(part(at(.184),.18),part(at(.287),.117),part(at(-.251),.084));
      for(let j=0;j<14;j++){
        const a=j*Math.PI/7;
        details.push(part(at(-.125,.248*Math.cos(a),.248*Math.sin(a)),.09));
      }
    });
    return cores.concat(details);
  }
  function strike(note){
    swing[note]=1.45;
    ring(note);
    light=note;
    litFor=.77;
  }
  function hit(id){
    const note=bells.findIndex(b=>b.id===id);
    if(note<0)return false;
    strike(note);
    if(game?.phase==='play'&&game.me===game.turn&&nearby()){
      send({type:'hit',note,token:game.token});
    }
    return true;
  }
  function sync(state){
    if(!state?.joined){
      if(game)reset();
      return;
    }
    const previous=game;
    game=state;
    const event=game.event;
    if(event&&event.serial!==previous?.event?.serial){
      notice=1.65;
      // The thrower hears the local impact immediately. Other participants
      // hear one authoritative echo even across repeated network snapshots.
      if(event.kind==='cue'||(previous&&event.by!==game.me&&event.note!=null))strike(event.note);
    }
    if(game.phase!==previous?.phase){
      if(game.phase==='complete'){
        finished=3;
        flash('三段合奏完成 · 圣诞快乐');
      }else finished=game.phase==='interlude'?1.6:0;
    }
  }
  function drawBells(g,dt){
    for(let i=0;i<bells.length;i++)swing[i]=Math.max(0,swing[i]-dt);
    if(Math.hypot(camera.x-22.1,camera.z+25.6)>36)return;
    const wood=0x82462b;
    g.box(22.1,2.65,-25.6,.13,.11,6.45,wood);
    g.box(22.1,2.735,-25.6,.156,.065,6.48,0xdcecff);
    for(const z of [-28.56,-22.64]){
      g.rod([22.1,2.65,z],[22.97,2.42,z],.056,wood,5);
      g.point(22.01,2.64,z,0xffd890,.096,1.03);
    }
    bells.forEach(({x,y,z},i)=>{
      const elapsed=1.45-swing[i],amp=swing[i]/1.45;
      const on=game?.hint===i||light===i&&litFor>0||finished>0;
      const at=bellPose(bells[i],i);
      const brass=on?0xffe297:0xe7a348;
      g.rod([x,2.65,z],at(.4),.024,0xad3742,5);
      g.rod(at(.39),at(.23),.049,brass,10,.204);
      g.rod(at(.23),at(.02),.204,brass,12,.224);
      g.rod(at(.02),at(-.144),.224,brass,12,.322);
      g.rod(at(-.144),at(-.193),.33,0xffeb9e,12,.337);
      g.rod(at(-.193),at(-.174),.336,0x58362c,12,0);
      g.rod(at(.17),at(.087),.216,on?0xfffbdd:tints[i],12,.223);
      g.rod(at(-.17),at(-.29),.046,0x8c642e,6,.071);
      for(const d of [-1,1]){
        g.rod([x-.033,y+.414,z],[x-.033,y+.44,z+d*.16],.023,0xc5363e,6,.077);
      }
      const [,midY,midZ]=at(.115);
      const tint=tints[i];
      g.point(x-.236,midY,midZ,on?tint:0xffefc8,on?.31:.062,1.04);
      if(game&&!on)g.point(x-.24,y-.12,midZ,0xffcd68,.16,.5+.36*Math.cos(4*time+i));
      if(amp>0||finished>0){
        const f=amp>0?elapsed:time%1;
        for(let j=0;j<10;j++){
          const a=j*Math.PI/5,r=.28+f*.48;
          g.point(x-.25,y+r*Math.sin(a)+.43*f,z+r*Math.cos(a),0xffdd88,.042,amp||.5);
        }
      }
    });
  }

  function rect(x,y,w,h,r,fill){
    pen.beginPath();
    pen.roundRect(x,y,w,h,r);
    pen.fillStyle=fill;
    pen.fill();
  }
  function text(s,x,y,size,color=milk,align='left'){
    pen.font='500 '+size+'px "Microsoft YaHei", system-ui, sans-serif';
    pen.fillStyle=color;
    pen.textAlign=align;
    pen.textBaseline='middle';
    pen.fillText(s,x,y);
  }
  function drawHud(){
    if(!nearby()){hud.hidden=true;return}
    hud.hidden=false;
    pen.clearRect(0,0,412,118);
    const label='市集 · 铜铃合奏';
    const touch=hud.parentElement?.classList.contains('touch-layout');
    if(!game){
      rect(95,71,222,41,21,'#0c1b30dc');
      text('Do    Re    Mi    Fa    Sol    La    Si',206,53,15,milk,'center');
      if(touch)text(label+'　点「加入」',206,92,15,gold,'center');
      else{
        rect(109,80,23,23,6,'#ffebbe');
        text('F',120,91,14,'#342920','center');
        text(label+'　加入',144,92,14);
      }
      hud.setAttribute('aria-label',(touch?'点加入':'按 F 加入')+label);
      return;
    }
    const {me,turn,players,round,phase,notes,step,seconds,event,hint,best,strikes,streak}=game;
    const seat=id=>players.indexOf(id)+1;
    const mine=me===turn;
    const done=phase==='complete',listening=phase==='listen',playing=phase==='play';
    rect(3,4,406,111,19,'#0b1d33e8');
    pen.strokeStyle='#ffe4b555';
    pen.lineWidth=1;
    pen.stroke();
    text('铜铃合奏    '+round+' / 3',20,24,15,gold);
    text('你是 '+seat(me)+' 号   ·   '+players.length+' 人',212,24,13,dim,'center');
    text(touch?'点「离开」':'F 离开',389,24,13,dim,'right');
    const litCount=notes.filter(n=>n!==null).length;
    const next=listening?litCount-1:step;
    for(let i=0;i<notes.length;i++){
      const x=206+(i-(notes.length-1)*.5)*36;
      const note=notes[i]??(i===next?hint:null);
      const active=i===next&&phase!=='complete';
      rect(x-16,39,32,24,8,note!=null?colors[note]:active?'#fbdd97':'#829db34d');
      text(note!=null?names[note]:active?'?':'·',x,51,14,note!=null||active?'#0b1d33':milk,'center');
      if(active)rect(x-7,65,14,2,1,gold);
    }
    const turnAngle=Math.atan2(22.1-camera.x,camera.z+25.6)-camera.yaw;
    const aim=Math.cos(turnAngle)<.68?(Math.sin(turnAngle)>0?'向右转，面朝铜铃':'向左转，面朝铜铃'):'左起 Do Re Mi Fa Sol La Si';
    let main,help=aim+(touch?'   ·   按住捧雪，滑动抛雪瞄准':'   ·   E 捧雪   左键抛球');
    if(done){
      main='合奏完成   ·   最长连中 '+best+' 音   ·   失误 '+strikes+' 次';
      help=touch?'点「重听」再来一曲，或点「离开」':'按 G 再来一曲，或按 F 离开';
    }else if(listening){
      main='先听旋律，记住亮灯顺序';
      help=aim+'   ·   '+seat(turn)+' 号先投';
    }else if(!playing){
      main='第 '+round+' 段合奏成功';
      help='下一段即将开始';
    }else{
      const who=mine?'轮到你':'等 '+seat(turn)+' 号投掷';
      const tip=notice>0&&event?.kind==='miss'?'再试一次':notice>0&&event?.kind==='pass'?'已交棒':
        hint!=null?'瞄准亮灯的铃':notice>0&&event?.kind==='hit'?'连中 '+streak+' 音':'第 '+(step+1)+' 音';
      main=who+'   ·   '+tip+'   ·   '+Math.ceil(seconds)+' 秒';
      help=mine?(touch?'捧雪后按住抛雪瞄准，松手投出   ·   ':'E 捧雪   左键抛球   G 重听   ·   ')+aim:
        '下一棒   '+seat(players[seat(turn)%players.length])+' 号   ·   提前捧好雪球';
    }
    text(main,206,81,14,mine||!playing?milk:dim,'center');
    text(help,206,101,12,dim,'center');
    const caption=label+' '+main+' '+help;
    if(hud.getAttribute('aria-label')!==caption)hud.setAttribute('aria-label',caption);
  }
  function update(dt,mesh){
    time+=dt;
    if(chimes.some(sound=>!sound.paused)){
      const volume=gain();
      if(!volume)hush();
      else for(const sound of chimes)if(sound&&!sound.paused&&sound.volume!==volume)sound.volume=volume;
    }
    if(game&&!nearby())clear();
    notice=Math.max(0,notice-dt);
    finished=Math.max(0,finished-dt);
    litFor=Math.max(0,litFor-dt);
    drawBells(mesh,dt);
    drawHud();
  }
  return {update,key,targets,hit,clear,active:()=>game?'bells':'',sync};
}
