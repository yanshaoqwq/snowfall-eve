'use strict';

const winterStyles=[
  {name:'莓红斗篷',coat:0xac2444,trim:0xffedd9,scarf:0xffe3be,mitt:0x892038,hair:0x8a4f65,shine:0xf4b79a,iris:['#48213f','#b34530','#ffbd53']},
  {name:'松林呢衣',coat:0x18605b,trim:0xf7e3b9,scarf:0xd85735,mitt:0x884832,hair:0x394367,shine:0x9999dc,iris:['#16274a','#1b849a','#8effd2']},
  {name:'月光长衣',coat:0x344d91,trim:0xf1f4ff,scarf:0xaacff3,mitt:0x445ba0,hair:0xbab2cc,shine:0xfffbec,iris:['#242359','#4466ba','#98efff']},
  {name:'初雪裙装',coat:0xf6e8df,trim:0xfffaf0,scarf:0xac2953,mitt:0x98324e,hair:0xd97a66,shine:0xffe69f,iris:['#482345','#a3519e','#ffcdec']}
];
// HairSample_Female (CC0), see music/CREDITS.md. Positions relative to eye
// level, blink offsets, normals, atlas UVs and material, then triangle indices.
function decodeFace(buffer){
  const a=new Int16Array(buffer),count=a[0],vertices=[];
  for(let i=1;i<=count*12;i+=12){
    vertices.push({
      x:a[i]*.000017,y:1.62+a[i+1]*.000016,z:.021-a[i+2]*.000015,
      dx:a[i+3]*.000017,dy:a[i+4]*.000016,dz:-a[i+5]*.000015,
      nx:a[i+6]/10000,ny:a[i+7]/10000,nz:-a[i+8]/10000,
      u:a[i+9]/30720,v:a[i+10]/30720,part:a[i+11]
    });
  }
  return {vertices,indices:a.subarray(count*12+1)};
}
let faceMesh;
async function loadPortrait(){
  // Old loopback servers can still serve updated JS with a stale file list.
  const local=['127.0.0.1','localhost'].includes(location.hostname);
  async function asset(name){
    let response=await fetch(name);
    if(local&&response.status===404){
      response=await fetch('https://yanshaoqwq.github.io/snowfall-eve/'+name,{referrerPolicy:'no-referrer'});
    }
    if(!response.ok)throw Error(name+' unavailable');
    return response;
  }
  const [data,png]=await Promise.all([asset('face.bin'),asset('face.png')]);
  const mesh=decodeFace(await data.arrayBuffer());
  const atlas=new Image();
  const url=URL.createObjectURL(await png.blob());
  try{atlas.src=url;await atlas.decode()}finally{URL.revokeObjectURL(url)}
  mesh.atlas=atlas;
  faceMesh=mesh;
  return atlas;
}
const portraitReady=typeof Image==='function'?loadPortrait().catch(error=>{
  console.warn(error);
  const hint=document.querySelector('.studio small');
  if(hint)hint.textContent='脸部加载失败，请刷新或重启本地服务';
}):null;

function portraitTexture(gl,unit){
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,223,202,255]));
  const upload=atlas=>{
    if(!atlas)return;
    const active=gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0+unit);
    const old=gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.bindTexture(gl.TEXTURE_2D,old);
    gl.activeTexture(active);
  };
  if(faceMesh)upload(faceMesh.atlas);
  else portraitReady.then(upload);
  return texture;
}

function drawFace(g,head,normal,haircut,blink,wind){
  const style=winterStyles[haircut];
  const {vertices,indices}=faceMesh;
  const colors=[0xffffff,0xffffff,0x392639,0x432b38,tone(style.hair,.72),
    parseInt(style.iris[1].slice(1),16),0xffffff,0xffffff];
  for(let j=0;j<16;j++)colors.push(tone(style.hair,[1.06,.98,1.12,.95][j%4]));
  for(const v of vertices){
    if(v.part>=8){
      const fringe=v.part<16;
      const loose=Math.max(0,(1.75-v.y)*5);
      const part=[.009,-.022,-.006,.021][haircut];
      const y=fringe?1.752+(v.y-1.752)*.74:v.y;
      const taper=1-.21*Math.max(0,Math.min(1,(y-1.716)*15));
      v.point=head((v.x+part*loose+wind*.24*loose)*taper,y,v.z*taper);
    }else v.point=head(v.x+v.dx*blink,v.y+v.dy*blink,v.z+v.dz*blink);
    v.normal=normal(v.nx,v.ny,v.nz);
  }
  for(const index of indices){
    const v=vertices[index];
    g.vertex(v.point,v.normal,colors[v.part],v.u,v.v,v.part>=8?7:6);
  }
}

// One lighting model for the wardrobe, street and glass. The face has painted
// shading, while wool and hair get different bands of light and a cool edge.
const winterMaterial=`
  uniform sampler2D portraits;
  vec3 costume(vec3 albedo,vec3 tile,vec3 normal,vec3 toEye){
    vec3 n=normalize(normal),v=normalize(toEye);
    float rim=1.-smoothstep(.04,.36,abs(dot(n,v)));
    float key=dot(n,normalize(vec3(-.49,.82,.38)));
    if(tile.z>5.5&&tile.z<6.5){
      vec4 texel=texture2D(portraits,tile.xy);
      if(texel.a<.32)discard;
      vec3 c=texel.rgb;
      if(tile.x>.5&&tile.y>.5&&tile.y<.75){
        float lum=dot(c,vec3(.43,.38,.19));
        c=mix(vec3(.095,.063,.15),albedo,smoothstep(.06,.45,lum));
        c+=vec3(.42,.38,.26)*smoothstep(.48,.77,lum);
      }else if(tile.x>.5&&tile.y<.25)c=mix(c,vec3(1.),.47);
      else if(tile.x>.5&&tile.y<.5||tile.x<.5&&tile.y>.75)c=albedo*(.78+.3*c.r);
      else if(tile.x<.5&&tile.y<.5){
        vec2 cheek=(abs(tile.xy-vec2(.25,.319))-vec2(.097,0.))*vec2(19.,38.);
        c=mix(c,vec3(1.,.46,.49),.29*exp(-dot(cheek,cheek)));
        c*=vec3(1.04,1.02,1.03);
      }
      return c*(.975+.045*key);
    }
    float diffuse=smoothstep(-.29,-.18,key);
    float silk=smoothstep(.45,.57,key);
    vec3 shade=mix(vec3(.58,.56,.71),vec3(.91,.90,.99),diffuse);
    shade+=vec3(.14,.12,.06)*silk;
    vec3 c=albedo*shade;
    if(tile.z<5.5){
      // The edging and embroidery use coordinates along the garment, so
      // they bend with the fabric during a stride or a seated pose.
      if(tile.z>5.41&&tile.y>.07&&tile.y<.19){
        vec2 p=abs(vec2(fract(tile.x)-.5,(tile.y-.123)*8.5));
        vec2 branch=vec2(dot(p,vec2(.5,-.8660254)),dot(p,vec2(.8660254,.5)));
        if(p.x>.57735*p.y)p=abs(branch);
        float stem=max(p.x,p.y-.34);
        float barb=max(abs(p.y-.145-p.x)*.72,p.x-.104);
        float thread=1.-smoothstep(.011,.042,min(stem,barb));
        float dotStitch=1.-smoothstep(.022,.049,length(vec2(fract(tile.x+.5)-.5,(tile.y-.123)*8.5)));
        albedo=mix(albedo,vec3(.78,.923,1.),max(thread,dotStitch));
      }else if(tile.z>5.35&&tile.z<5.41){
        float edge=min(tile.x,tile.y-1.15);
        albedo=mix(vec3(1.,.73,.38),albedo,smoothstep(.036,.041,edge));
        albedo=mix(vec3(1.,.94,.855),albedo,smoothstep(.028,.033,edge));
      }
      // Wrapped diffuse light and grazing fibres. Fabric coordinates follow
      // the animated mesh, fading out before the weave becomes subpixel.
      float detail=1.-smoothstep(1.8,4.3,length(toEye));
      float edge=pow(1.-clamp(abs(dot(n,v)),0.,1.),3.);
      float fill=.5+.5*dot(n,normalize(vec3(.84,.25,-.41)));
      vec3 wool=mix(vec3(.43,.396,.55),vec3(1.13,1.072,1.045),smoothstep(-.84,.92,key));
      wool+=vec3(.065,.085,.13)*fill*fill;
      float rib=0.;
      if(detail>0.){
        vec2 uv=tile.xy;
        float threads=sin(uv.x*447.+sin(uv.y*230.))*sin(uv.y*537.);
        rib=.021*threads;
        if(tile.z>5.1&&tile.z<5.41){
          float knit=cos(uv.x*397.+1.26*sin(uv.y*319.));
          rib+=.052*knit+.034*sin(uv.x*270.)*cos(uv.y*285.);
        }
      }
      float sheen=pow(max(0.,dot(n,normalize(v+vec3(-.31,.7,.5)))),10.);
      return albedo*wool*(1.+detail*rib)+vec3(.055,.046,.044)*sheen+
        vec3(.22,.245,.315)*edge*(.56+fill*.66);
    }
    if(tile.z>6.5)c+=vec3(.079,.055,.069)*smoothstep(.87,.95,dot(n,normalize(v+vec3(-.15,.69,.04))));
    return c+vec3(.15,.19,.235)*rim;
  }
`;
