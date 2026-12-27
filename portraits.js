'use strict';

const winterStyles=[
  {name:'莓红斗篷',coat:0xa41f41,trim:0xffeddb,scarf:0xf5d6be,mitt:0x732039,hair:0x80434b,shine:0xf4b79a,iris:['#48213f','#b45533','#ffc066']},
  {name:'松林呢衣',coat:0x19605c,trim:0xf7e3c8,scarf:0xc84d33,mitt:0x793f34,hair:0x3b4265,shine:0xa4b8ef,iris:['#16274a','#1b849a','#95f3d5']},
  {name:'月光长衣',coat:0x384f8c,trim:0xf1f4ff,scarf:0xaacff3,mitt:0x44548a,hair:0xbab1d4,shine:0xfffbec,iris:['#242359','#496cca','#98efff']},
  {name:'初雪裙装',coat:0xf6e8df,trim:0xfffaf0,scarf:0xa4244a,mitt:0x902742,hair:0xce7155,shine:0xffcf96,iris:['#482345','#a3519e','#ffcdec']}
];
// HairSample_Female (CC0), see music/CREDITS.md. Positions relative to eye
// level, blink offsets, normals, atlas UVs and material, then triangle indices.
function decodeFace(buffer){
  const a=new Int16Array(buffer),count=a[0],vertices=[];
  // Shape the open and closed poses with the same continuous deformation.
  // The eyelid edge, lash line and eyeball share positions at the corners.
  function sculpt(x,y,z){
    const cheek=Math.exp(-((y-1.522)**2)*330);
    const socket=Math.exp(-((y-1.624)**2)*230);
    const mouth=Math.exp(-((y-1.529)**2)*2400-x*x*380);
    const chin=Math.max(0,(1.53-y)/.056);
    return [
      x*(1+.086*cheek)-.0075*Math.tanh(x*36)*socket,
      y+.008*chin*chin+.005*mouth*(x*x*1290-.34)+socket*((y-1.621)*.063-.002),
      z+.006*cheek+.005*socket-.006*Math.exp(-x*x*2500-((y-1.57)**2)*2600)
    ];
  }
  for(let i=1;i<=count*12;i+=12){
    const x=a[i]*.000017,y=1.62+a[i+1]*.000016,z=.021-a[i+2]*.000015,part=a[i+11];
    // Materials are sorted. The separately modelled locks replace the
    // sample's hair cards, and the iris shader supplies both catchlights.
    if(part>=8)break;
    const open=sculpt(x,y,z);
    const shut=sculpt(x+a[i+3]*.000017,y+a[i+4]*.000016,z-a[i+5]*.000015);
    vertices.push({
      x:open[0],y:open[1],z:open[2],
      dx:shut[0]-open[0],dy:shut[1]-open[1],dz:shut[2]-open[2],
      nx:a[i+6]/10000,ny:a[i+7]/10000,nz:-a[i+8]/10000,
      u:a[i+9]/30720,v:a[i+10]/30720,part
    });
  }
  const indices=a.subarray(count*12+1).filter(i=>i<vertices.length&&vertices[i].part!==6);
  return {vertices,indices};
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
  // A missing optional cloth sheet must never take away the face.
  const cloth=new Image();
  cloth.src='decor/winter-cloth.webp?v=307dd27f7c14';
  const [data,png,fabric]=await Promise.all([asset('face.bin'),asset('face.png'),
    cloth.decode().then(()=>cloth,()=>null)]);
  const mesh=decodeFace(await data.arrayBuffer());
  const atlas=new Image();
  const url=URL.createObjectURL(await png.blob());
  try{atlas.src=url;await atlas.decode()}finally{URL.revokeObjectURL(url)}
  mesh.atlas=atlas;mesh.cloth=fabric;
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
    // Stack the two 1K sheets on the existing sampler. No canvas copy
    // or rescaling of the portrait, including its alpha channel.
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1024,2048,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
    if(faceMesh.cloth)gl.texSubImage2D(gl.TEXTURE_2D,0,0,1024,gl.RGBA,gl.UNSIGNED_BYTE,faceMesh.cloth);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.bindTexture(gl.TEXTURE_2D,old);
    gl.activeTexture(active);
  };
  if(faceMesh)upload(faceMesh.atlas);
  else portraitReady.then(upload);
  return texture;
}

function drawFace(g,head,normal,haircut,blink){
  const style=winterStyles[haircut];
  const {vertices,indices}=faceMesh;
  const colors=[0xffffff,0xffffff,0x352034,0x482433,tone(style.hair,.61),null,null,0xffffff];
  const iris=style.iris.map(hex=>rgb(parseInt(hex.slice(1),16)));
  for(const v of vertices){
    if(v.part===6)continue;
    v.point=head(v.x+v.dx*blink,v.y+v.dy*blink,v.z+v.dz*blink);
    v.normal=normal(v.nx,v.ny,v.nz);
    if(v.part===5){
      const q=Math.max(0,Math.min(2,(v.v-.593)*21)),k=q>1?1:0;
      v.color=iris[k].map((c,i)=>c+(iris[k+1][i]-c)*(q-k));
    }
  }
  for(const index of indices){
    const v=vertices[index];
    g.vertex(v.point,v.normal,v.color||colors[v.part],v.u,v.v,6);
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
      vec4 texel=texture2D(portraits,tile.xy*vec2(1.,.5));
      if(texel.a<.32)discard;
      vec3 c=texel.rgb;
      if(tile.x>.5&&tile.y>.5&&tile.y<.75){
        vec2 iris=vec2((fract(tile.x*4.)-.5)*4.13,(tile.y-.625)*13.5);
        float r=length(iris);
        vec3 ink=vec3(.112,.061,.132);
        float pupil=length((iris+vec2(0.,.086))*vec2(1.17,1.));
        float light=smoothstep(-.59,.38,iris.y);
        c=mix(ink,albedo*(.49+.6*light),smoothstep(.36,.48,pupil)*(1.-smoothstep(.77,.97,r)));
        c+=vec3(.24,.18,.129)*light*(1.-smoothstep(.025,.105,abs(r-.645)));
        float glint=min(length(iris-vec2(-.34,-.235)),length(iris-vec2(.386,.345))*2.);
        c=mix(c,vec3(1.,.986,.94),1.-smoothstep(.13,.205,glint));
      }else if(tile.x>.5&&tile.y<.25)c=mix(c,vec3(1.,.975,.98),.61);
      else if(tile.x>.5&&tile.y<.5||tile.x<.5&&tile.y>.75)c=albedo*(.78+.3*c.r);
      else if(tile.x<.5&&tile.y<.5){
        float x=abs(tile.x-.25);
        vec2 cheek=vec2(x-.087,tile.y-.322)*vec2(23.,43.);
        float blush=exp(-dot(cheek,cheek));
        float brow=(1.-smoothstep(.176,.255,tile.y))*(1.-smoothstep(.11,.19,x));
        float side=smoothstep(.07,.153,x);
        c=mix(c,vec3(.99,.497,.525),.298*blush);
        c*=mix(vec3(.895,.814,.878),vec3(1.026,1.02,1.045),smoothstep(-.67,.62,key));
        c*=1.-vec3(.175,.232,.21)*brow-vec3(.041,.086,.061)*side;
        c+=vec3(.031,.036,.052)*pow(1.-min(1.,abs(dot(n,v))),3.);
        // The atlas has two separate islands at the mouth opening. Trace
        // their shared curve and let the line taper out at the corners.
        float lip=tile.y-.379-.0015*smoothstep(.0,.02,x);
        float smile=(1.-smoothstep(.0007,.0026,abs(lip)))*(1.-smoothstep(.015,.025,x));
        c=mix(c,vec3(.91,.422,.427),.25*exp(-lip*lip*15000.-x*x*1750.));
        c=mix(c,vec3(.501,.177,.236),.68*smile);
        return c;
      }
      return c*(.975+.045*key);
    }
    if(tile.z>6.5){
      float x=tile.x-.5,y=tile.y;
      float rim=1.-smoothstep(.045,.34,abs(dot(n,v)));
      float light=smoothstep(-.48,.65,key);
      vec3 shade=mix(vec3(.59,.545,.732),vec3(1.12,1.056,1.027),light);
      shade*=1.-.24*smoothstep(.735,.815,y);
      // The horizontal coordinate follows each lock all the way to its tip.
      // Split the soft specular arc into short, tapered ribbons.
      float strand=196.*x+2.*sin(81.*x+y*3.);
      float fibres=sin(strand*2.)+.46*sin(strand*5.+y*7.);
      float h=y-.727+.015*sin(x*18.)+.006*detail*fibres;
      float band=1.-smoothstep(.004,.024,abs(h));
      float gloss=smoothstep(.52,.99,dot(n,normalize(v+vec3(-.47,.62,.21))));
      vec3 shine=mix(vec3(.567,.62,.88),vec3(1.,.79,.678),light);
      return albedo*shade*(1.+.035*detail*fibres)+shine*(.09*gloss+
        (.049+.164*gloss)*band*(.84+.16*sin(strand)))+vec3(.116,.132,.185)*rim;
    }
    // Relief from the six full-size garment patterns in bake-winter.mjs.
    // Keep the coordinates continuous across front, back and cuff seams.
    float kind=tile.z;
    bool cloth=kind>5.42 || abs(kind-5.38)<.002 || abs(kind-5.06)<.002 ||
      abs(kind-5.07)<.002 || abs(kind-5.09)<.002;
    if(cloth){
      vec4 cut;
      vec2 uv=tile.xy;
      if(kind>5.475){
        cut=vec4(512.,768.,512.,256.);
        uv.y/=.43;
      }else if(kind>5.42){
        cut=vec4(0.,0.,1024.,512.);
        float hem=kind<5.435?.895:kind<5.45?.54:kind<5.465?.689:.748;
        uv=vec2(.25+uv.x,(tile.y+hem-.54)/.9);
      }else if(kind>5.35){
        cut=vec4(256.,512.,512.,256.);
        uv.y=(tile.y-1.12)/.32;
      }else if(kind>5.085)cut=vec4(256.,768.,256.,256.);
      else if(kind>5.065){
        cut=vec4(768.,512.,256.,256.);
        uv.y=(tile.y+.02)/.173;
      }else{
        cut=vec4(0.,512.,256.,512.);
        uv.y/=1.75;
      }
      vec2 lookup=cut.xy+5.5+clamp(uv,0.,1.)*(cut.zw-11.);
      vec4 relief=texture2D(portraits,(lookup+vec2(0.,1024.))/vec2(1024.,2048.));
      float strength=relief.a*(1.-smoothstep(2.4,7.,length(toEye)));
      albedo*=1.-strength*(1.-relief.b)*.89;
      #ifdef CLOTH_NORMALS
        // Tangents come from the posed surface, including mirror views
        // and the two mirrored sleeve patterns. No per-vertex extra data.
        vec3 dx=dFdx(-toEye),dy=dFdy(-toEye);
        vec2 a=dFdx(uv),b=dFdy(uv);
        float det=a.x*b.y-a.y*b.x;
        vec3 along=(dx*b.y-dy*a.y)*sign(det);
        vec3 across=(dy*a.x-dx*b.x)*sign(det);
        along-=n*dot(n,along);
        across-=n*dot(n,across);
        vec2 slope=(relief.rg*2.-1.)*strength;
        n=normalize(n+.89*(along*slope.x*inversesqrt(max(1.e-18,dot(along,along)))+
          across*slope.y*inversesqrt(max(1.e-18,dot(across,across)))));
        key=dot(n,normalize(vec3(-.49,.82,.38)));
      #endif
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
    }else if(tile.z>5.435&&tile.y>.07&&tile.y<.19){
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
    if(abs(tile.z-5.085)<.009){
      return albedo*wool+vec3(.167,.141,.139)*sheen*sheen+vec3(.098,.122,.17)*edge;
    }
    return albedo*wool*(1.+detail*rib)+vec3(.055,.046,.044)*sheen+
      vec3(.22,.245,.315)*edge*(.56+fill*.66);
  }
`;
