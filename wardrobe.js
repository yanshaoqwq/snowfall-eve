'use strict';

function wardrobe(camera){
  const panel=document.querySelector('#wardrobe'),canvas=document.querySelector('#portrait');
  const toggle=document.querySelector('#changeLook'),zoom=document.querySelector('#zoomLook');
  const options=document.querySelector('.settings-columns'),body=document.querySelector('.settings-body');
  let draw,full=false,turn=0,last=0,pointer=0;
  const hex=value=>'#'+value.toString(16).padStart(6,'0');
  function choices(parent,key,labels){
    const group=document.querySelector(parent);
    function select(index){
      camera[key]=index;
      Array.from(group.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    }
    winterStyles.forEach((s,i)=>{
      const button=document.createElement('button'),swatch=document.createElement('i');
      button.type='button';
      swatch.style.background=key==='hair'
        ?'linear-gradient(130deg,'+hex(s.shine)+','+hex(s.hair)+' 57%,'+s.iris[1]+' 58%)'
        :'linear-gradient(135deg,'+hex(s.coat)+' 0 62%,'+hex(s.scarf)+' 64%)';
      button.append(swatch,labels[i]);
      button.onclick=()=>{
        select(i);
        try{localStorage.setItem('eve.'+key,String(i))}catch{}
      };
      group.append(button);
    });
    let saved=0;
    try{saved=Number(localStorage.getItem('eve.'+key))}catch{}
    select(Number.isInteger(saved)&&winterStyles[saved]?saved:0);
  }
  choices('#haircuts','hair',['栗色长发','黛蓝短发','银紫长发','蜜橘短发']);
  choices('#outfits','look',winterStyles.map(s=>s.name));
  if(!document.documentElement.hasAttribute('data-static')){
    document.querySelector('#meetOptions').hidden=false;
    const meeting=document.querySelector('#meeting');
    for(const [key,[name]] of Object.entries(meetingPlaces))meeting.add(new Option(name,key));
    const nickname=document.querySelector('#nickname');
    try{nickname.value=(localStorage.getItem('eve.nickname')||'').slice(0,12)}catch{}
    nickname.oninput=()=>{
      camera.nickname=nickname.value.trim();
      try{localStorage.setItem('eve.nickname',camera.nickname)}catch{}
    };
    nickname.oninput();
    meeting.onchange=()=>{camera.meeting=meeting.value};
  }
  function show(visible){
    panel.hidden=!visible;
    options.hidden=visible;
    toggle.setAttribute('aria-expanded',String(visible));
    toggle.querySelector('span').textContent=visible?'返回设置':'我的角色';
    body.scrollTop=0;
    if(visible){turn=0;last=0}
  }
  toggle.onclick=()=>show(panel.hidden);
  zoom.onclick=()=>{
    full=!full;
    zoom.textContent=full?'看近景':'看全身';
  };
  canvas.onpointerdown=e=>{
    pointer=e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.dataset.start=e.clientX;
  };
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId)||pointer!==e.pointerId)return;
    turn=Math.max(-Math.PI,Math.min(Math.PI,turn-(e.clientX-Number(canvas.dataset.start))*3.4/canvas.clientWidth));
    canvas.dataset.start=e.clientX;
  };
  canvas.onkeydown=e=>{
    if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
      e.preventDefault();
      turn+=e.code==='ArrowLeft'?.17:-.17;
    }
  };
  function update(time,menu){
    if(panel.hidden)return;
    if(!menu){show(false);return}
    if(time-last<1/32)return;
    last=time;
    if(!draw)draw=characterStudio(canvas);
    draw({look:camera.look,hair:camera.hair,yaw:Math.PI+turn,time},full);
  }
  return {update};
}

// Render only while the drawer is visible. Reuse the live geometry, cloth
// shader and portrait coordinates without moving the player in the street.
function characterStudio(canvas){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true});
  if(!gl){
    canvas.hidden=true;
    canvas.parentElement.querySelector('small').textContent='暂时无法预览';
    return ()=>{};
  }
  const program=buildProgram(gl,`
    attribute vec3 pos,normal,tint,tex;
    varying vec3 world,N,col,tile;
    uniform vec3 eye;
    uniform vec2 scale;
    void main(){
      N=normal;col=tint;tile=tex;world=pos;
      vec3 q=pos-eye;
      gl_Position=vec4(q.xy*scale,-q.z-.2,-q.z);
    }
  `,winterMaterial+`
    varying vec3 world,N,col,tile;
    uniform vec3 eye;
    void main(){
      vec3 c=tile.z>4.5?costume(col,tile,N,eye-world):col;
      if(tile.z<-.5)c=vec3(.93,.97,1.);
      gl_FragColor=vec4(c,1.);
    }
  `);
  gl.useProgram(program.p);
  portraitTexture(gl,0);
  gl.enable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  for(const [i,key] of ['pos','normal','tint','tex'].entries()){
    const loc=program.attributes[key];
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,3,gl.FLOAT,false,48,i*12);
  }
  const mesh=World.movingObjects();
  const visitor={id:0,x:0,y:1.62,z:0,walk:0,phase:0,throwTime:0,marks:[]};
  return (pose,full)=>{
    const density=Math.min(devicePixelRatio*1.6,2);
    const w=Math.max(1,Math.round(canvas.clientWidth*density)),h=Math.max(1,Math.round(canvas.clientHeight*density));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(program.eye,0,full?.98:1.62,full?4.05:1.68);
    const zoom=full?3.4:3.55;
    gl.uniform2f(program.scale,zoom*h/w,zoom);
    mesh.data.n=0;
    paintGuest(mesh,Object.assign(visitor,pose),1);
    gl.bufferData(gl.ARRAY_BUFFER,mesh.data.array(),gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES,0,mesh.data.n/12);
  };
}
