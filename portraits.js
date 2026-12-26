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
    const x=a[i]*.000017,y=1.62+a[i+1]*.000016,part=a[i+11];
    // The solid-colour hair cards have no atlas UVs. Give them a stable
    // coordinate along the lock, with the same fringe cut as drawFace.
    const height=part<16?1.752+(y-1.752)*.74:y;
    vertices.push({
      x,y,z:.021-a[i+2]*.000015,
      dx:a[i+3]*.000017,dy:a[i+4]*.000016,dz:-a[i+5]*.000015,
      nx:a[i+6]/10000,ny:a[i+7]/10000,nz:-a[i+8]/10000,
      u:part>=8?.5+x:a[i+9]/30720,v:part>=8?height-.95:a[i+10]/30720,part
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
      const loose=Math.max(0,(1.75-v.y)*5);
      const part=[.009,-.022,-.006,.021][haircut];
      const y=v.v+.95;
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
  // A repeating eight-point rosette. Fold into one octant and stitch the
  // two sides of a pointed leaf. The outline stays soft without derivatives.
  float rosette(vec2 p){
    p=abs(p);
    float a=max(p.x,p.y),b=min(p.x,p.y);
    if(b>.414214*a){
      p=vec2(a+b,a-b)*.707107;
      a=p.x;b=p.y;
    }
    float petal=b+.39*abs(a-.5);
    return 1.-smoothstep(.135,.202,min(petal,a));
  }
  vec3 costume(vec3 albedo,vec3 tile,vec3 normal,vec3 toEye){
    vec3 n=normalize(normal),v=normalize(toEye);
    float key=dot(n,normalize(vec3(-.49,.82,.38)));
    float detail=1.-smoothstep(1.8,4.3,length(toEye));
    if(tile.z>5.5&&tile.z<6.5){
      vec4 texel=texture2D(portraits,tile.xy);
      if(texel.a<.32)discard;
      vec3 c=texel.rgb;
      if(tile.x>.5&&tile.y>.5&&tile.y<.75){
        float lum=dot(c,vec3(.43,.38,.19));
        vec2 iris=vec2((fract(tile.x*4.)-.5)*5.,(tile.y-.625)*15.);
        c=mix(vec3(.083,.05,.137),albedo,smoothstep(.055,.41,lum));
        // Dark limbal ring, transmitted light below the pupil, two
        // different-sized glints on the same side of both eyes.
        c*=.76+.24*smoothstep(-.75,.48,iris.y);
        c+=vec3(.4,.36,.29)*smoothstep(.44,.83,lum);
        c+=vec3(.12,.109,.076)*smoothstep(.15,.65,iris.y)*(1.-smoothstep(.65,1.,length(iris)));
        float glint=min(length(iris-vec2(-.39,-.33)),length(iris-vec2(.47,.36))*1.9);
        c=mix(c,vec3(1.,.99,.94),1.-smoothstep(.102,.20,glint));
      }else if(tile.x>.5&&tile.y<.25)c=mix(c,vec3(1.),.47);
      else if(tile.x>.5&&tile.y<.5||tile.x<.5&&tile.y>.75)c=albedo*(.78+.3*c.r);
      else if(tile.x<.5&&tile.y<.5){
        vec2 cheek=(abs(tile.xy-vec2(.25,.315))-vec2(.093,0.))*vec2(20.,39.);
        c=mix(c,vec3(1.,.44,.47),.35*exp(-dot(cheek,cheek)));
        float brow=(1.-smoothstep(.196,.258,tile.y))*(1.-smoothstep(.11,.19,abs(tile.x-.25)));
        c*=mix(vec3(1.035,1.012,1.022),vec3(.83,.736,.81),brow);
        c+=vec3(.095,.072,.051)*max(0.,key)*exp(-dot(cheek,cheek));
      }
      return c*(.975+.045*key);
    }
    if(tile.z>6.5){
      float x=tile.x-.5,y=tile.y;
      float rim=1.-smoothstep(.04,.39,abs(dot(n,v)));
      float light=smoothstep(-.55,.61,key);
      vec3 shade=mix(vec3(.48,.43,.64),vec3(1.13,1.02,1.01),light);
      // Cool shadow under the brim and broken satin highlights. The bands
      // follow head-space height, the reflection follows the actual eye.
      shade*=1.-.31*smoothstep(.735,.799,y);
      float strand=x*153.+3.1*y+1.7*sin(x*41.+y*6.);
      float fibres=sin(strand*3.)+.5*sin(strand*5.);
      float h=y-.724+.018*sin(strand*.39)+.007*detail*fibres;
      float band=1.-smoothstep(.005,.027,abs(h));
      float gloss=smoothstep(.52,.99,dot(n,normalize(v+vec3(-.47,.62,.21))));
      vec3 shine=mix(vec3(.66,.63,.89),vec3(1.,.79,.64),light);
      return albedo*shade*(1.+.04*detail*fibres)+shine*(.126*gloss+
        (.071+.228*gloss)*band*(.84+.16*sin(strand)))+vec3(.16,.2,.265)*rim;
    }
    // The edging and embroidery use coordinates along the garment, so
    // they bend with the fabric during a stride or a seated pose.
    if(tile.z>5.45){
      // Overlapping fir stitches on the two coats and the pleated skirt.
      // Keep two rows of backstitch just above the turned hem.
      bool skirt=tile.z>5.475;
      vec2 p=vec2(tile.x*16.,skirt?.317-tile.y:tile.y-.123);
      if(abs(p.y)<.052 && detail>0.){
        float x=abs(fract(p.x)-.5);
        float y=p.y*10.;
        float seam=abs(abs(y)-.43)+max(0.,fract(p.x*6.)-.73);
        float pine=max(x*.9+y*.5-.154,abs(y)-.29);
        float tiers=abs(fract((y+abs(x)*.79)*6.)-.5);
        float bough=max(pine,tiers*.18-.04);
        float stem=max(x-.017,abs(y)-.3);
        float stitch=1.-smoothstep(0.,.048,min(seam,min(bough,stem)));
        albedo=mix(albedo,vec3(1.,.812,.584),detail*stitch*.86);
      }
    }else if(tile.z>5.41&&tile.y>.07&&tile.y<.19){
      float around=tile.x*14.;
      vec2 p=abs(vec2(fract(around)-.5,(tile.y-.123)*8.5));
      vec2 branch=vec2(dot(p,vec2(.5,-.8660254)),dot(p,vec2(.8660254,.5)));
      if(p.x>.57735*p.y)p=abs(branch);
      float stem=max(p.x,p.y-.34);
      float barb=max(abs(p.y-.145-p.x)*.72,p.x-.104);
      float thread=1.-smoothstep(.011,.042,min(stem,barb));
      float dotStitch=1.-smoothstep(.022,.049,length(vec2(fract(around+.5)-.5,(tile.y-.123)*8.5)));
      albedo=mix(albedo,vec3(.78,.923,1.),max(thread,dotStitch));
    }else if(tile.z>5.35&&tile.z<5.41){
      float edge=min(tile.x,tile.y-1.15);
      albedo=mix(vec3(1.,.73,.38),albedo,smoothstep(.036,.041,edge));
      albedo=mix(vec3(1.,.94,.855),albedo,smoothstep(.028,.033,edge));
      if(detail>0. && tile.x>.042){
        vec2 p=vec2(fract(tile.x*9.)-.5,(tile.y-1.248)*8.);
        float stitch=rosette(p*2.8);
        float running=1.-smoothstep(.009,.025,abs(abs(p.y)-.381));
        stitch=max(stitch,running*smoothstep(.12,.3,fract(tile.x*90.)));
        albedo=mix(albedo,vec3(1.,.825,.554),.9*detail*stitch);
      }
    }else if(tile.z>5.15&&tile.z<5.2){
      // Ribbed, folded hat band and turned-back sleeve cuffs. The yarn
      // colour comes from the coat, even in the first-person pass.
      bool hat=tile.z<5.17;
      float around=tile.x*(hat?16.:10.);
      vec2 p=vec2(fract(around)-.5,hat?tile.y:(tile.y-1.874)*7.7);
      float dye=mod(floor(tile.z*1000.+.5),10.);
      vec3 thread=dye<.5?vec3(.66,.092,.188):dye<1.5?vec3(.06,.32,.274):
        dye<2.5?vec3(.22,.361,.642):vec3(.754,.162,.306);
      float seam=1.-smoothstep(.026,.087,abs(abs(p.y)-.77));
      float stitch=rosette(p*vec2(2.32,1.76));
      float ribs=cos(around*18.849556);
      albedo*=1.+.052*detail*ribs;
      albedo=mix(albedo,vec3(1.,.676,.274),.89*seam*detail);
      albedo=mix(albedo,thread,.88*detail*stitch);
    }
    // Wrapped diffuse light and grazing fibres. Fabric coordinates follow
    // the animated mesh, fading out before the weave becomes subpixel.
    float edge=pow(1.-clamp(abs(dot(n,v)),0.,1.),3.);
    float fill=.5+.5*dot(n,normalize(vec3(.84,.25,-.41)));
    vec3 wool=mix(vec3(.43,.396,.55),vec3(1.13,1.072,1.045),smoothstep(-.84,.92,key));
    wool+=vec3(.065,.085,.13)*fill*fill;
    float rib=0.;
    if(detail>0.){
      vec2 uv=tile.xy;
      float threads=sin(uv.x*447.+sin(uv.y*230.))*sin(uv.y*537.);
      rib=.021*threads;
      if(tile.z>5.15&&tile.z<5.2)rib=.022*cos(uv.x*452.4)*sin(uv.y*27.);
      else if(tile.z>5.1&&tile.z<5.41){
        float knit=cos(uv.x*397.+1.26*sin(uv.y*319.));
        rib+=.052*knit+.034*sin(uv.x*270.)*cos(uv.y*285.);
      }
    }
    float sheen=pow(max(0.,dot(n,normalize(v+vec3(-.31,.7,.5)))),10.);
    return albedo*wool*(1.+detail*rib)+vec3(.055,.046,.044)*sheen+
      vec3(.22,.245,.315)*edge*(.56+fill*.66);
  }
`;
