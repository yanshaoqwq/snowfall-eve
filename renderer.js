'use strict';
// Static, world-space meshes. Each vertex carries a material and an optional atlas coordinate.
class Stream {
  constructor(Type=Float32Array) { this.data = new Type(65536); this.n = 0; }
  reserve(count) {
    if(this.n + count > this.data.length) {
      const previous=this.data;
      this.data=new previous.constructor(Math.max(previous.length*2,this.n+count));
      this.data.set(previous);
    }
    const offset=this.n;
    this.n+=count;
    return offset;
  }
  push(...args) {
    const offset=this.reserve(args.length);
    this.data.set(args,offset);
  }
  array(){ return this.data.subarray(0,this.n); }
}

function buildProgram(gl,vertex,fragment,derivatives=false) {
    const p = gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      const ext=derivatives&&type===gl.FRAGMENT_SHADER?'#extension GL_OES_standard_derivatives : enable\n#define CLOTH_NORMALS\n':'';
      gl.shaderSource(shader,ext+'precision highp float;\n'+src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const locations = {};
    const attributes = {};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_ATTRIBUTES);i++){
      const {name}=gl.getActiveAttrib(p,i);
      attributes[name]=gl.getAttribLocation(p,name);
    }
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const {name}=gl.getActiveUniform(p,i);
      locations[name]=gl.getUniformLocation(p,name);
    }
    return {p,attributes,...locations};
}
function packVertices(data,out=new Float32Array(data.length/12*7)){
  const n=new Int8Array(out.buffer),s=new Int16Array(out.buffer);
  for(let j=0;j<data.length/12;j++){
    const i=j*12;
    for(let k=0;k<3;k++){
      out[j*7+k]=data[i+k];
      n[j*28+12+k]=Math.round(Math.max(-1,Math.min(1,data[i+3+k]))*127);
    }
    for(let k=0;k<6;k++)s[j*14+8+k]=Math.round(data[i+6+k]*4096);
  }
  return n.subarray(0,data.length/12*28);
}
// Consecutive furniture vertices usually belong to the same chair, shelf or
// wall. Preserve triangle order and the floor ranges shared by the apartments.
function roomGroups(data,door){
  const groups=[],step=12*3*1024;
  for(let i=0;i<data.length;i+=step){
    const end=Math.min(i+step,data.length);
    let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,n=Infinity,f=-Infinity;
    for(let j=i;j<end;j+=12){
      const u=data[j],y=data[j+1],v=data[j+2];
      // Either leaf can retract 86 cm along its wall in meshVertex.
      const slide=data[j+11]===0&&Math.abs(data[j+10])>1.5?.86:0;
      l=Math.min(l,u-slide);r=Math.max(r,u+slide);
      b=Math.min(b,y);t=Math.max(t,y);
      n=Math.min(n,v-slide);f=Math.max(f,v+slide);
    }
    const u=(l+r)*.5*door.width,v=((n+f)*.5-6)*door.length;
    const w=(r-l)*.5*door.width,d=(f-n)*.5*door.length;
    groups.push({first:i/12,end:end/12,
      x:door.x+door.nz*u+door.nx*v,y:(b+t)*.5,z:door.z-door.nx*u+door.nz*v,
      w:(door.nx?d:w)+.01,h:(t-b)*.5+.01,d:(door.nx?w:d)+.01});
  }
  return groups;
}

// Reserved for the point at a candle wick. Its wider halo is a regular
// glow, and its mesh supplies the bright core up close.
const candlePower=1.35;
// Lights are emitted together by each tree, string or facade. Keep their
// order in the buffer and split only where the next group is far away.
function lightGroups(data){
  const groups=[];
  let start=0;
  while(start<data.length){
    let l=data[start],r=l,b=data[start+1],t=b,n=data[start+2],f=n;
    let end=start,pad=0;
    for(;end<data.length;end+=8){
      const x=data[end],y=data[end+1],z=data[end+2];
      if(x<r-24||x>l+24||z<f-24||z>n+24)break;
      const size=data[end+6],power=data[end+7];
      // Include rising embers and steam, and half the projected sprite
      // diameter from the sparks shader. The pixel minimum is handled below.
      const move=power<0?.64:0;
      l=Math.min(l,x-move);r=Math.max(r,x+move);
      b=Math.min(b,y);t=Math.max(t,y+(power<0?2.34:0));
      n=Math.min(n,z);f=Math.max(f,z);
      pad=Math.max(pad,6.5*size,-.5*size);
    }
    groups.push({first:start/8,end:end/8,x:(l+r)/2,y:(b+t)/2,z:(n+f)/2,
      w:(r-l)/2+pad,h:(t-b)/2+pad,d:(f-n)/2+pad});
    start=end;
  }
  return groups;
}

// Project the near faces of solid buildings from this eye. An open shop
// punches holes in the street mesh, so exclude every shell it touches.
// The mirror shader has no openings, but clips away one side of its plane.
function wallShadows(shells,eye,open,mirror,near){
  const shadows=[];
  function face(alongX,axis,half,u,w,height){
    const distance=Math.abs(axis)-half;
    // Keep distant, shallow silhouettes out of the occluder set. Small
    // rasterization differences there can expose a pixel at the screen edge.
    const lateral=Math.max(0,Math.abs(u)-w);
    if(distance<=near||distance*distance+lateral*lateral>48*48)return;
    // Inset the silhouette and leave room for a 16-bit depth buffer.
    shadows.push({alongX,sign:Math.sign(axis),depth:distance*(1+.0002*distance)+.05,
      left:(u-w+.04)/distance,right:(u+w-.04)/distance,
      bottom:(.04-eye.y)/distance,top:(height-.04-eye.y)/distance});
  }
  for(const b of shells){
    if(mirror){
      if(mirror[0]*b.x+mirror[1]*b.z+mirror[2]-Math.abs(mirror[0])*b.w-Math.abs(mirror[1])*b.d<.16)continue;
    }else if(open.some(r=>Math.abs(r.x-b.x)<=r.w+b.w&&Math.abs(r.z-b.z)<=r.d+b.d))continue;
    const x=b.x-eye.x,z=b.z-eye.z;
    face(true,x,b.w,z,b.d,2*b.h);
    face(false,z,b.d,x,b.w,2*b.h);
  }
  return shadows;
}

// A tile must lie entirely behind one face, including both its nearest
// and farthest corners. Partial coverage at a street corner is never enough.
function behindWall(shadows,c,x,y,z){
  for(const s of shadows){
    const depth=(s.alongX?x:z)*s.sign,r=s.alongX?c.w:c.d;
    const near=depth-r,far=depth+r;
    if(near<=s.depth)continue;
    const u=s.alongX?z:x,w=s.alongX?c.d:c.w;
    if(u-w<=s.left*(s.left>0?far:near)||u+w>=s.right*(s.right>0?near:far))continue;
    if(y-c.h<=s.bottom*(s.bottom>0?far:near)||y+c.h>=s.top*(s.top>0?near:far))continue;
    return true;
  }
  return false;
}

// Blend the pools of reflected light above each district over a full block.
// Mirrors must use the same sky as the real eye, even across a boundary.
function winterLight(scene,x,z){
  const sky=scene.sky.slice(),haze=scene.haze.slice(),ground=[.57,.645,.82];
  function wash(cx,cz,w,d,zenith,fog,snow){
    const t=Math.max(0,Math.min(1,(1-Math.hypot((x-cx)/w,(z-cz)/d))*2));
    if(!t)return;
    const k=t*t*(3-2*t);
    for(let i=0;i<3;i++){
      sky[i]+=(zenith[i]-sky[i])*k;
      haze[i]+=(fog[i]-haze[i])*k;
      ground[i]+=(snow[i]-ground[i])*k;
    }
  }
  if(scene.id===1){
    wash(-119,-151,51,77,[.057,.25,.72],[.64,.48,.38],[.61,.48,.39]);
    wash(-78,-75,44,47,[.249,.176,.107],[.51,.314,.161],[.434,.32,.239]);
    wash(0,192,95,64,[.185,.234,.574],[.50,.345,.46],[.63,.56,.68]);
    wash(0,-146,69,80,[.12,.22,.47],[.157,.193,.318],[.213,.257,.376]);
    wash(23,-37,26,38,[.054,.076,.13],[.535,.45,.37],[.84,.71,.59]);
  }
  return {sky,haze,ground};
}
function inFrustum(view,c,x,y,z,zx,zy){
  for(let i=0;i<4;i++){
    const k=i>>1,s=(i%2?1:-1)*(k?zy:zx);
    const a=view[2]+s*view[k],b=view[5]+s*view[k+3],d=view[8]+s*view[k+6];
    if(a*x+b*y+d*z+Math.abs(a)*c.w+Math.abs(b)*c.h+Math.abs(d)*c.d<0)return false;
  }
  return true;
}
// Test the glazed strips, not the lobby or the full depth of the building.
// Both the transparent pass and the cut in the masonry use this exact mask.
function visibleFloors(d,camera,view,zx,zy){
  let mask=0;
  if(camera.inside===d){
    for(let i=1;i<d.levels.length;i++){
      if(Math.abs(d.levels[i]+1.5-camera.y)<4.65)mask|=1<<(i-1);
    }
    return mask;
  }
  function strip(l,r,v,nx,nz){
    const half=(r-l)*.5,mid=(r+l)*.5;
    const x=d.x+nx*v+nz*mid-camera.x,z=d.z+nz*v-nx*mid-camera.z;
    if(x*nx+z*nz>=0)return;
    const box={w:nx?.13:half,h:1.12,d:nx?half:.13};
    for(let i=1;i<d.levels.length;i++){
      if(inFrustum(view,box,x,d.levels[i]+1.625-camera.y,z,zx,zy))mask|=1<<(i-1);
    }
  }
  strip(d.left,d.right,-.521,d.nx,d.nz);
  if(d.upperSide){
    const [lo,hi,u]=d.upperSide;
    strip(lo,hi,-u,-d.nz,d.nx);
  }
  return mask;
}

// Use the same rectangles to cut the shell and to draw the transparent pass.
// Side windows run along door-local depth. The sign of their plane chooses
// the wall, leaving the two moving leaves and the opposite wall independent.
function shopGlazing(d){
  const data=[],panes=new Float32Array(12*4),sides=d.sideWindows||[];
  function quad(l,r,b,t,v,dir=0){
    data.push(l,b,v,dir,r,b,v,dir,r,t,v,dir,l,b,v,dir,r,t,v,dir,l,t,v,dir);
  }
  if(d.levels)for(const y of d.levels.slice(1)){
    quad(d.left,d.right,y+.59,y+2.66,-.521);
    if(d.upperSide){
      const [lo,hi,u]=d.upperSide;
      quad(lo,hi,y+.59,y+2.66,u,2);
    }
  }
  d.windows.forEach((w,i)=>{
    panes.set(w.slice(0,4),4*i);
    quad(...w);
  });
  sides.forEach((w,i)=>{
    panes.set(w.slice(0,4),4*(11-i));
    quad(...w,2);
  });
  if(!d.hall)for(const dir of [-1,1]){
    const edge=dir*(d.span*.5-(d.glass?.06:0));
    quad(Math.min(0,edge),Math.max(0,edge),d.glass?.13:d.top-d.height*.49,d.glass?2.51:d.top,-d.recess,dir);
  }
  const sideCount=sides.length?Math.sign(sides[0][4])*sides.length:0;
  return {panes,sideCount,vertices:new Float32Array(data)};
}

function renderer(canvas) {
  const gl = canvas.getContext('webgl',{antialias:false,alpha:false,powerPreference:'high-performance'});
  if (!gl) throw Error('需要支持 WebGL 的浏览器，请打开硬件加速。');
  const program=(v,f)=>buildProgram(gl,v,f);
  // The glass street uses the same lighting for the room surfaces and the
  // additive lamp sprites. Both are in door coordinates before placement.
  const apartmentLight=`
    uniform float occupiedHomes;
    float homePower(vec3 p){
      if(p.y<4.04)return 1.;
      float floorId=floor((p.y-4.04)/3.12);
      if(mod(floor((occupiedHomes+.25)/exp2(floorId)),2.)>.5)return 1.;
      vec3 plan=vec3(.2);
      ${apartmentLights.map((zones,i)=>'if(abs(floorId-'+i+'.)<.5)plan=vec3('+zones.join(',')+');').join('\n')}
      vec2 jamb=vec2(${apartmentDividers.join(',')});
      vec2 blend=smoothstep(jamb-.96,jamb+.96,vec2(p.x));
      float light=mix(mix(plan.x,plan.y,blend.x),plan.z,blend.y);
      // A small guide light stays on at the two stair landings.
      return max(light,.44*smoothstep(5.8,6.6,p.x)*(1.-smoothstep(1.,2.,p.z)));
    }
  `;
  const globals = `
    uniform vec3 eye;
    uniform mat3 view;
    uniform vec2 zoom;
    uniform float density;
    uniform vec3 haze;
    uniform float seconds;
    uniform float scale;
    uniform sampler2D grain;
    uniform float expanded;
    uniform vec4 doorway;
    uniform vec2 roomScale;
    uniform vec2 roomSides;
    uniform float storey;
    vec3 placed(vec3 p){
      vec2 n=doorway.zw;
      vec2 xz=doorway.xy+vec2(n.y,-n.x)*p.x*roomScale.x+n*(p.z-6.)*roomScale.y;
      return vec3(xz.x,p.y+storey,xz.y);
    }
    vec2 fromDoor(vec2 p){
      vec2 n=doorway.zw,v=p-doorway.xy;
      return vec2(dot(v,vec2(n.y,-n.x)),dot(v,n));
    }
    vec2 groundUv(vec2 p){
      return mix(p/320.+vec2(.5,.69),p/576.+.5,expanded);
    }
    vec4 project(vec3 q) {
      return vec4(q.xy*zoom, q.z*1.0007503-.24009, q.z);
    }
  `;
  // Sample the same wind field along each sightline. Fixed distances keep
  // snow between us and a roof continuous across the roof's silhouette.
  const weather=`
    uniform vec2 breeze;
    uniform float mist;
    vec3 snowAir(vec3 surfaceColor,vec3 ray,float dist,float absorb){
      float air=dist*density;
      vec3 wind=vec3(breeze.x,-breeze.y*.82,.13);
      float bank=0.,flecks=0.,low=0.;
      for(int i=0;i<3;i++){
        float layer=float(i);
        float range=19.+layer*(18.+layer*6.);
        float weight=smoothstep(.55*range,1.26*range,dist);
        vec3 p=eye+ray*range;
        vec3 q=p-wind*seconds*(.81+.19*layer);
        vec2 uv=vec2(.81*q.x-.58*q.z,.58*q.x+.81*q.z);
        vec2 sheet=vec2(uv.x+.26*uv.y,uv.y*.37+p.y*1.24+seconds*.24*breeze.y);
        vec2 noise=texture2D(grain,sheet*.0048+layer*.37).gb;
        float cloud=smoothstep(.21,.85,noise.x*.68+noise.y*.32);
        float base=exp(-.32*max(0.,p.y));
        bank+=weight*(cloud-.5);
        low+=weight*base*cloud;
        // Fine falling clumps remain visible as the last individual points fade.
        vec2 grainUv=vec2(uv.x+q.y*.28,uv.y*.36+q.y*.77);
        float crystal=texture2D(grain,grainUv*.018+layer*.35).r;
        flecks+=weight*(.4+cloud)*smoothstep(.68,.99,crystal);
      }
      float horizon=1.-smoothstep(.02,.46,ray.y);
      float snowLoad=mist*clamp(density*98.,.35,1.65);
      float depth=air*(.14+.78*air)*absorb*(.86+mist*.32*horizon);
      depth*=max(.46,1.+snowLoad*.48*bank);
      depth+=snowLoad*(.29*low+.09*flecks)*absorb;
      vec3 light=mix(haze*vec3(.46,.52,.64),haze,horizon);
      light+=snowLoad*(vec3(.075,.08,.092)*bank+.075*low+.081*flecks);
      return mix(light,surfaceColor,exp(-depth));
    }
  `;

  const sky = program(`
    attribute vec2 plane;
    varying vec2 ray;
    void main(){
      ray=plane;
      gl_Position=vec4(plane,1.,1.);
    }
  `,globals+weather+`
    uniform vec3 zenith;
    uniform vec3 horizon;
    varying vec2 ray;
    void main(){
      vec3 d=normalize(vec3(ray/zoom,1.))*view;
      float v=smoothstep(.02,.52,d.y);
      vec2 uv=d.xz/(abs(d.y)+.18)*.09;
      float n=texture2D(grain,uv+seconds*.0008).g-.5;
      vec3 c=mix(haze,zenith,v*.98) + n*.063;
      c+=horizon*exp(-abs(d.y-.038)*12.)*(.65+.35*d.x);
      float high=smoothstep(.015,.43,d.y);
      gl_FragColor=vec4(mix(snowAir(c,d,230.,1.),c,high),1.);
    }
  `);
  const meshVertex=globals+`
    attribute vec3 pos;
    attribute vec3 normal;
    attribute vec3 tint;
    attribute vec3 tex;
    uniform float attributeScale;
    uniform bool animateWicks;
    uniform float slideDoor;
    uniform vec4 roomSlides,moreSlides;
    uniform vec2 hinge;
    varying float doorLeaf;
    varying vec3 world, col, N, tile;
    void main(){
      world=pos;
      col=tint*attributeScale;
      tile=tex*attributeScale;
      doorLeaf=0.;
      N=normal;
      if(animateWicks&&tile.z==1.&&tile.y<0.){
        // The foot of the flame stays on the wick. The tip bends more
        // than the hot centre, with a different draught at each candle.
        float h=-tile.y;
        float phase=tile.x*6.283185+storey;
        float flutter=sin(seconds*8.7+phase*3.);
        float lean=sin(seconds*3.1+phase)+.39*flutter;
        float bend=h*smoothstep(.0,.074,h);
        world+=bend*vec3(.145*lean,.083*flutter,.097*sin(seconds*4.3-phase));
        col.gb*=1.+.044*flutter;
      }
      if(roomScale.x>0. && tile.z==0. && abs(tile.y)>1.5){
        float slot=(abs(tile.y)-2.)*(storey>0.?1.:2.);
        vec4 gaps=slot<4.?roomSlides:moreSlides;
        slot=mod(slot,4.);
        float gap=slot<.5?gaps.x:(slot<1.5?gaps.y:(slot<2.5?gaps.z:gaps.w));
        world.xz+=vec2(1.-tile.x,tile.x)*sign(tile.y)*gap;
      }
      if(abs(tile.x)>1.01 && tile.z>=0. && tile.z<3.5){
        doorLeaf=-1.;
        float dir=sign(tile.x);
        tile.x-=dir*2.;
        vec2 p=fromDoor(pos.xz);
        if(slideDoor>0. && abs(p.x)<1.7 && abs(p.y)<.7){
          doorLeaf=1.;
          vec2 n=doorway.zw;
          if(hinge.x>0.){
            float a=dir*1.54*slideDoor/(hinge.x+.035);
            mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a));
            vec2 pivot=vec2(dir*hinge.x,-hinge.y);
            world.xz=doorway.xy+pivot+turn*(p-pivot);
            N.xz=turn*N.xz;
          }else world.xz+=vec2(n.y,-n.x)*dir*slideDoor+n*min(.38,slideDoor*.85);
        }
      }
      vec3 point=roomScale.x>0.?placed(world):world;
      gl_Position=project(view*(point-eye));
    }
  `;
  const snowMark=`
    vec3 snowMark(vec2 p,vec3 normal){
      vec3 grit=texture2D(grain,p*.43).rgb;
      float rim=length(p)+.24*(grit.g-.5)+.09*sin(p.x*13.+3.*sin(p.y*8.));
      float powder=grit.r*.58+grit.b*.42;
      if(rim>.57+powder*.57)discard;
      float light=.83+normal.y*.08+normal.x*.05+.19*powder-.16*smoothstep(.36,.95,rim);
      return vec3(.88,.94,1.)*light;
    }
  `;
  // A virtual room shared across consecutive panes. Measure the ray in
  // ceiling heights so a narrow opening doesn't squash the furniture.
  // The mirror pass uses the virtual eye and exactly the same wall layout.
  const upperGlass=`
    uniform sampler2D upstairs;
    vec4 roomLayer(float cell,vec2 p){
      vec2 origin=vec2(mod(cell,4.),floor(cell*.25));
      vec2 uv=mix(vec2(.03125,.0625),vec2(.96875,.9375),clamp(p,0.,1.));
      return texture2D(upstairs,(origin+uv)*vec2(.25,.125),-.35);
    }
    vec3 windowRoom(vec3 pane,vec3 tint,vec3 d,vec3 n,float dist){
      float seed=floor((pane.z-3.0625)*1024.+.5);
      float back=mod(seed,8.),middle=mod(floor(seed*.125),8.);
      float farWall=1.06+.32*mod(floor(seed/64.),2.);
      vec2 uv=pane.xy;
      vec2 slope=vec2(dot(d.xz,vec2(n.z,-n.x))/tint.g,-d.y)/max(.001,abs(dot(d,n)));
      if(seed>=128.){uv.x=1.-uv.x;slope.x=-slope.x;}
      vec2 limit=mix(uv,1.-uv,step(vec2(0.),slope))/max(abs(slope),vec2(.00001));
      float depth=min(farWall,min(limit.x,limit.y));
      vec2 wall=uv+slope*depth;
      float z=depth/farWall;
      float surface=back;
      if(depth<farWall){
        if(limit.x<limit.y){
          surface=28.+mod(back,3.);
          wall.x=slope.x<0.?z:1.-z;
        }else{
          surface=slope.y<0.?24.+(middle>=6.?2.:mod(middle,4.)):31.;
          wall.y=z;
        }
      }
      vec3 c=roomLayer(surface,wall).rgb;
      c*=.68+.32*smoothstep(.0,.38,depth);
      // Stop the furniture at the first wall. The fabric at the glass
      // stays anchored to the window, including at oblique street angles.
      if(depth>.43 && dist<96.){
        vec4 furniture=roomLayer(8.+middle,uv+slope*.43)*(1.-smoothstep(68.,96.,dist));
        c=c*(1.-furniture.a)+furniture.rgb;
      }
      {
        float inset=fract(tint.b);
        vec2 paneUV=vec2(uv.x,(uv.y-inset)/(1.-2.*inset));
        vec4 ledge=roomLayer(16.+floor(tint.b),paneUV);
        c=c*(1.-ledge.a)+ledge.rgb;
      }
      float light=abs(tint.r);
      float grey=dot(c,vec3(.28,.57,.15));
      if(light<.5)c=vec3(.025,.055,.103)+vec3(.46,.79,1.13)*grey*light;
      else if(tint.r<0.)c=mix(c,vec3(grey),.74)*vec3(.86,1.,1.14)*light;
      else c=mix(c,vec3(grey),.22)*vec3(1.,1.02,1.07)*light;
      return c;
    }
  `;
  // The reflected scene uses the same world geometry but skips fine surface detail.
  const derivatives=!!gl.getExtension('OES_standard_derivatives');
  const reflected=buildProgram(gl,meshVertex,globals+weather+winterMaterial+snowMark+upperGlass+`
    uniform vec4 mirror;
    uniform float backdropAlpha;
    uniform sampler2D signs, firLeaf, bounce;
    varying vec3 world, col, N, tile;
    void main(){
      if(dot(mirror.xyz,vec3(world.xz,1.))<.14)discard;
      vec3 c=col;
      if(tile.z< -3.5)c=col;
      else if(tile.z>4.5)c=costume(col,tile,N,eye-world);
      else if(tile.z<-2.5)c=snowMark(tile.xy,N);
      else if(tile.z<-.5)c=texture2D(bounce,groundUv(world.xz)).rgb;
      else if(tile.z>3.5){
        vec4 needle=texture2D(firLeaf,tile.xy);
        if(needle.a<.45)discard;
        c*=needle.rgb;
      }else if(tile.z>3.01){
        c=windowRoom(tile,col,world-eye,N,length(world-eye));
      }else if(tile.z>1.5){
        vec4 signColor=texture2D(signs,tile.xy);
        if(signColor.a<.45)discard;
        c*=signColor.rgb;
      }else if(tile.z<.5)c*=.64+.33*N.y+.12*N.x;
      vec3 d=world-eye;
      gl_FragColor=vec4(snowAir(c,normalize(d),length(d),1.),backdropAlpha);
    }
  `,derivatives);
  // Reserve the remaining uniforms for sky, material and lighting.
  const frontLimit=gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS)>=80?3:2;
  const shopPlanes=new Float32Array(frontLimit*4),shopBounds=shopPlanes.slice(),shopDoors=shopPlanes.slice();
  const shopPanes=new Float32Array(frontLimit*48);
  const upperSide=new Float32Array(3);
  let shopCount=0;
  const shopUniforms=`
    uniform int shopCount;
    uniform vec4 shopPlanes[${frontLimit}],shopBounds[${frontLimit}];
    vec2 shopPoint(vec2 pos,vec4 plane){
      vec2 v=pos-plane.xy;
      return vec2(dot(v,vec2(plane.w,-plane.z)),dot(v,plane.zw));
    }
  `;
  // Constant offsets keep the pane array compilable on WebGL 1 / D3D11.
  const cutFront=k=>`
    if(shopCount>${k}){
      vec4 bounds=shopBounds[${k}];
      vec2 q=shopPoint(world.xz,shopPlanes[${k}]);
      vec4 entry=shopDoors[${k}];
      if(entry.z>0. && world.y>4.05){
        bool front=q.x>bounds.x && q.x<bounds.y && q.y> -1.28 && q.y<.04 &&
          (kind>=3. || q.y<-.54);
        bool side=q.y>upperSide.x && q.y<upperSide.y && q.x<bounds.x &&
          q.x>upperSide.z-.02 && (kind>=3. || q.x>upperSide.z+.018);
        if(front || side){
          float level=floor((world.y-4.05)/3.12);
          float height=mod(world.y-4.05,3.12);
          if(height>.58 && height<2.67 && mod(floor((entry.z+.25)/exp2(level)),2.)>.5)discard;
        }
      }
      // Return panes occupy the tail of the existing twelve-rectangle
      // budget. Cut only the shell, backing and original opaque pane. Keep
      // the outer rails, the blind back wall and the other corner intact.
      if(entry.w!=0. && world.y<3.1){
        float outwards=entry.w<0.?bounds.x-q.x:q.x-bounds.y;
        if(outwards>=0. && outwards<.46 && doorLeaf==0.){
          for(int i=9;i<12;i++){
            if(float(i)>=12.-abs(entry.w) && windowAt(panes[${k*12}+i],vec2(q.y,world.y)))discard;
          }
        }
      }
      if(q.y<.04 && q.y> -bounds.z-.68 && q.x>bounds.x && q.x<bounds.y){
        if(doorLeaf<-.5){
          // Neighbouring leaves stay closed. Keep handles and rails.
          if(leafGlass(kind,tile.xy))discard;
        }else if(kind>=0. || q.y<-.42*bounds.w){
          if(q.y> -1.28 && abs(q.x)<entry.x && world.y<entry.y)discard;
          if(world.y<3.55){
            if(q.y< -bounds.z+.26){
              if(q.y> -bounds.z && world.y<.015)discard;
            }else if(q.y< -1.28 || world.y<.015)discard;
            if(q.y> -1.28 && (q.y<-.398 || kind==3.)){
              for(int i=0;i<12;i++){
                if(float(i)<12.-abs(entry.w) && windowAt(panes[${k*12}+i],vec2(q.x,world.y)))discard;
              }
            }
          }
        }
      }
    }
  `;
  const mesh = buildProgram(gl,meshVertex,globals+weather+winterMaterial+snowMark+upperGlass+shopUniforms+apartmentLight+`
    uniform sampler2D signs;
    uniform sampler2D firLeaf;
    uniform sampler2D bounce;
    uniform sampler2D tracks;
    uniform bool bakedProps;
    varying vec3 world, col, N, tile;
    uniform sampler2D mirrorImage;
    uniform vec4 mirror;
    uniform vec2 pixel;
    uniform vec2 trailCenter;
    uniform vec3 tintColor;
    uniform float ambient;
    uniform vec3 snowLight;
    uniform float interior;
    uniform float shellDepth;
    uniform float towerLayouts;
    uniform vec3 upperSide;
    uniform vec2 opening;
    uniform vec4 panes[${frontLimit*12}],shopDoors[${frontLimit}];
    bool windowAt(vec4 bounds,vec2 p){
      return p.x>bounds.x && p.x<bounds.y && p.y>bounds.z && p.y<bounds.w;
    }
    // Use the snow-imprint unit inside rooms. These two surfaces never
    // occur in the same draw. XY store signed tangent normals, Z is gloss.
    vec3 propNormal(vec3 normal,vec2 bump){
      ${derivatives?`
      // Derive both axes independently so that reflected counters,
      // inverted cups, the curved label and the flat saucer all agree.
      vec3 a=dFdx(world),b=dFdy(world);
      vec2 x=dFdx(tile.xy),y=dFdy(tile.xy);
      float side=sign(x.x*y.y-y.x*x.y);
      vec3 t=(a*y.y-b*x.y)*side;
      vec3 s=(b*x.x-a*y.x)*side;
      t-=normal*dot(normal,t);
      s-=normal*dot(normal,s);
      t*=inversesqrt(max(dot(t,t),1.e-24));
      s*=inversesqrt(max(dot(s,s),1.e-24));
      return normalize(normal*sqrt(max(.025,1.-dot(bump,bump)))+t*bump.x+s*bump.y);
      `:'return normal;'}
    }
    vec3 propLight(vec3 normal,vec3 light,float ao){
      // world is room-local here, but eye is always in street metres.
      vec2 offset=fromDoor(eye.xz)/roomScale-world.xz+vec2(0.,6.);
      vec3 sight=vec3(offset.x,eye.y-storey-world.y,offset.y);
      float detail=bakedProps?1.-smoothstep(2.4,4.8,length(sight)):0.;
      vec3 pigment=col;
      float gloss=.15;
      if(detail>0.){
        vec3 baked=texture2D(tracks,tile.xy,-.32).rgb;
        vec3 relief=texture2D(tracks,tile.xy+vec2(0.,.5),-.24).rgb;
        pigment=mix(col,tile.z< -7.875?baked:baked*col,detail);
        normal=propNormal(normal,(relief.xy*255.-128.)*(detail/127.));
        gloss=mix(gloss,relief.z,detail);
      }
      vec3 lamp=normalize(vec3(-.48,.83,.36));
      float diffuse=max(0.,dot(normal,lamp));
      vec3 base=pigment*(.62+.43*diffuse+.08*normal.z+.06*normal.y);
      // A broad warm pendant, a cool window and a darker reflected
      // horizon. Only the small-scale occlusion is fixed in the bake.
      vec3 v=normalize(sight);
      vec3 ray=reflect(-v,normal);
      float metal=smoothstep(.74,.88,gloss);
      float polish=gloss*gloss;
      float fresnel=pow(1.-clamp(dot(normal,v),0.,1.),4.);
      float spot=pow(max(0.,dot(ray,lamp)),mix(9.,105.,polish));
      float windowPane=smoothstep(.72,.9,ray.z)*(1.-smoothstep(.29,.42,abs(ray.y-.16)));
      float stripe=1.-smoothstep(.025,.115,abs(abs(ray.x)-.22));
      float horizon=1.-smoothstep(.0,.23,abs(ray.y+.12));
      vec3 spec=vec3(1.,.85,.64)*spot*1.18+vec3(.71,.88,1.)*windowPane*(.26+.45*stripe);
      spec+=vec3(.61,.73,.86)*(.39*fresnel+.18*smoothstep(.35,.87,ray.y));
      base*=1.-metal*(.27*horizon+.14);
      return (base*light+spec*polish*mix(vec3(1.),pigment*1.26,metal))*ao;
    }
    // Match the two lights and their muntins in winterAtlas tile 11. A
    // filtered colour threshold can flicker between glass and solid timber
    // as adjacent fragments take different branches and mip levels.
    bool leafGlass(float kind,vec2 uv){
      if(kind>2.5)return true;
      if(kind<1.5)return false;
      vec2 p=(uv-vec2(.752,.502))*(512./.246);
      p.x-=p.x<256.?12.:262.;
      if(p.x<12. || p.x>=223. || p.y<20. || p.y>=241.)return false;
      return mod(p.x,58.)>=7. && (p.y>=236. || mod(p.y,59.)>=6.);
    }
    uniform float cathedral;
    uniform float porch;
    uniform float floorDepth;
    varying float doorLeaf;
    uniform float curb;
    // Evaluate prints in metres. A shoe would span just one texel on the light map.
    float footprint(vec2 p,float seed){
      float stepNo=floor(p.y/.635+.5);
      float foot=mod(stepNo,2.)*2.-1.;
      float a=stepNo*.106+seed;
      p.y-=stepNo*.635+.031*sin(a*37.);
      p.x-=.099*foot+.53*sin(a)+.022*cos(a*22.);
      p.x+=p.y*(.127*foot-.086*cos(a));
      float toe=length((p-vec2(0.,.046))/vec2(.059,.104));
      float heel=length((p+vec2(0.,.093))/vec2(.049,.055));
      float rim=min(toe,heel);
      float grooves=.012*cos(164.*p.y+abs(p.x)*69.);
      return (.062+.041*rim+grooves)*(1.-smoothstep(.75,1.1,rim))
        -.034*(1.-smoothstep(.0,.26,abs(rim-1.12)));
    }
    // Material transition across the plough edge. Both street directions
    // contribute wheel tracks in the middle of an intersection.
    float wheel(vec2 p){
      float t=abs(abs(abs(p.x+.07*sin(.31*p.y)) - 2.07)-.77);
      return (1.-smoothstep(.08,.39,t))*.53+.47*(1.-smoothstep(.09,.145,t));
    }
    float stripe(float d,float width){
      return 1.-smoothstep(width-.019,width+.019,abs(d));
    }
    ${streetShader()}
    vec2 streetDistance(vec2 p){
      float northEnd=smoothstep(126.,137.,-p.y);
      vec2 road=vec2(abs(p.x),abs(p.y));
      if(expanded>.5){
        float outerX=p.x<0.?lane_west(p.y):lane_east(p.y);
        float outerZ=p.y<0.?lane_chapel(p.x):lane_quay(p.x);
        road.x=min(abs(p.x-lane_south(p.y))+northEnd*14.,abs(p.x-outerX));
        road.y=min(abs(p.y-lane_crossing(p.x)),abs(p.y-outerZ));
      }
      return road;
    }
    vec3 streetSurface(vec2 p,vec2 road,vec3 whiteSnow,vec3 field,vec3 n,vec3 grit,float dist){
      float edge=min(road.x,road.y);
      if(edge>7.1||expanded>.5&&abs(p.x)<54.&&p.y>183.)return whiteSnow;
      float along=road.x<road.y?p.y:p.x;
      float cross=max(road.x,road.y);
      vec2 q=vec2(edge,along);
      vec3 streak=texture2D(grain,q*vec2(.55,.046)).rgb-.5;
      float tyre=max(wheel(vec2(road.x,p.y)),wheel(vec2(road.y,p.x)));
      float edgeNoise=n.g*.6+n.b*.29+grit.b*.13+streak.g*.31;
      // The plough turns short of the waterfront. Let wind-blown snow
      // break up the end of the painted lanes in front of the postbox.
      if(expanded>.5&&abs(p.x)<12.&&p.y>177.)
        edge=max(edge,1.45*(p.y-177.)+.055*road.x*road.x+edgeNoise*2.);
      float windrow=smoothstep(3.6,5.93,edge+edgeNoise);
      float nearCrossing=1.-smoothstep(9.,12.,cross);
      float scraped=smoothstep(-.49,.44,streak.g*.86+streak.b*.5+n.g*.58+grit.b*.3);
      float dust=clamp(.036+.32*scraped+.17*streak.b-.28*tyre,0.,.58);
      dust+=.22*smoothstep(.31,.63,n.b+grit.g*.33+streak.g*.34);
      float granules=grit.r*.082+n.b*.045+.076*grit.b+.035*streak.b;
      vec3 asphalt=vec3(.175,.204,.254)+granules+(field-vec3(.78,.84,.92))*.52;
      float zebra=stripe(fract((edge+.29)/.99)-.5,.252)*stripe(cross-7.26,1.54);
      float stopBar=stripe(cross-9.44,.17);
      float center=stripe(edge,.07)*(1.-nearCrossing);
      float margin=stripe(edge-3.91,.076)*(1.-nearCrossing);
      float paint=max(max(zebra,stopBar),margin);
      asphalt=mix(asphalt,vec3(.72,.76,.81)+granules,paint*(.76+.28*grit.g));
      asphalt=mix(asphalt,vec3(.93,.63,.26)+granules,center*.82);
      // The wet film picks up the pools of the lamps and tree lights.
      // Project two height bands of the light map along the view ray.
      vec2 ray=(world.xz-eye.xz)/max(.65,eye.y);
      vec2 jitter=(grit.gb*.39+n.bg*.23)*min(2.3,.19*dist);
      vec3 low=texture2D(bounce,groundUv(p+ray*(1.2+.42*n.g)+jitter)).rgb;
      vec3 high=texture2D(bounce,groundUv(p+ray*(4.35+.6*n.b)+jitter)).rgb;
      vec3 tint=low*.68+high*.58;
      tint=max(tint-vec3(min(tint.r,min(tint.g,tint.b)))-.062,vec3(0.));
      float wet=smoothstep(-.36,.27,n.g+.38*grit.b+.35*streak.b);
      asphalt+=tint*(.49+wet*1.03)+vec3(.058,.084,.132)*wet;
      vec3 packedSnow=whiteSnow*vec3(.88,.91,.95)+grit.b*.085;
      float broken=clamp(windrow*(1.04+edgeNoise*.36)+dust,0.,1.);
      return mix(mix(asphalt,packedSnow,broken),whiteSnow,smoothstep(4.64,6.42,edge+edgeNoise));
    }
    // Pools of light and large shadows are baked, powder and tracks are local.
    vec3 snow(float dist) {
      vec2 xz=world.xz+world.y*vec2(.37,.52);
      vec3 n=texture2D(grain,xz*.105).rgb-.5;
      vec3 frost=texture2D(grain,xz*.54).rgb-.5;
      vec2 shift=.042*n.gb+.021*frost.rb;
      vec3 field=texture2D(bounce,groundUv(world.xz+shift)).rgb;
      float warmth=max(0.,field.r-field.b);
      field*=mix(snowLight,vec3(1.,.92,.79),smoothstep(.13,.54,warmth));
      float crystal=texture2D(grain,xz*1.35).r-.5;
      vec3 ripple=texture2D(grain,xz*vec2(.31,.83)+n.gb*.008).rgb-.5;
      float powder=.042*frost.b+.045*n.b+.023*n.g+.037*n.r+.026*frost.r+.055*crystal;
      powder+=.034*ripple.b+.024*ripple.g+.018*abs(frost.b*3.);
      if(tile.z< -1.5){
        vec3 normal=normalize(N+vec3(ripple.b,.0,frost.b)*.17);
        float diffuse=.75+.28*normal.y+.13*normal.x+.079*normal.z;
        vec3 bank=mix(field,vec3(.90,.942,.995)*snowLight,.49);
        return mix(field*.89,bank*diffuse,smoothstep(0.,.21,world.y))+powder;
      }
      vec2 p=xz+shift;
      p.x+=sin(p.y*.17)*.085;
      p.y+=sin(p.x*.13)*.067;
      vec2 lanes=streetDistance(xz+.27*shift);
      vec2 lane=lanes+abs(p)-abs(xz)-vec2(2.30,2.6);
      vec2 rut=abs(abs(lane)-.79);
      float road=min(rut.x,rut.y);
      float tread=1.-smoothstep(.079,.128,road);
      float compacted=1.-smoothstep(.088,.39,road);
      float ridge=1.-smoothstep(.015,.066,abs(road-.153));
      float detail=1.-smoothstep(5.,13.,dist);
      float outer=abs(abs(lanes.x-7.6+.44*sin(.14*p.y))-.82);
      float slush=(1.-smoothstep(.08,.28,outer))*smoothstep(-.33,.26,n.b+frost.g*.7);
      float grooves=sin((rut.x<rut.y?p.y:p.x)*61.+road*55.)*detail;
      float track=(compacted*.044+tread*(.049+grooves*.017)-ridge*.034)
        *smoothstep(-.32,.31,n.g+.51*frost.b)*(1.-smoothstep(103.,133.,-p.y));
      vec2 boot=xz+.19*shift;
      vec2 local=(boot-trailCenter)/16.;
      if(expanded>.5)boot-=vec2(lane_south(boot.y),lane_crossing(boot.x));
      float prints=footprint(boot+vec2(6.83,0.),.25)
        +footprint(vec2(abs(boot.x)-curb-5.7,boot.y),2.45)
        +footprint(boot.yx-vec2(4.8,0.),1.5)
        +footprint(vec2(abs(boot.x)-curb+1.94,boot.y),.34)
        +footprint(boot.yx+vec2(18.52,0.),5.9);
      vec2 impression=texture2D(tracks,local+.5).rg;
      prints+=dot(impression,vec2(.189,-.091))*(1.-smoothstep(.43,.499,max(abs(local.x),abs(local.y))));
      float scuff=.056*slush*(1.-smoothstep(85.,126.,-p.y));
      vec3 c=field+powder-vec3(1.13,1.,.76)*(track+scuff+prints*detail);
      if(expanded>.5&&abs(xz.x-20.83)<3.&&abs(xz.y+38.)<16.){
        float wear=1.-smoothstep(.68,1.59,abs(xz.x-20.83+.17*n.g+.047*frost.r));
        wear*=1.-smoothstep(13.8,15.9,abs(xz.y+38.));
        float boots=footprint(vec2(xz.x-21.38+.067*n.g,xz.y),.85);
        c=mix(c,c*vec3(.82,.85,.91)-.12*boots+.044*frost.r,wear);
      }
      float sheen=.21+.54*pow(1.-abs((eye.y-world.y)/dist),5.);
      c+=sheen*(field-vec3(dot(field,vec3(.3,.54,.16))))*vec3(.53,.54,.39);
      float sparkle=smoothstep(.36,.5,crystal)*smoothstep(-.2,.4,ripple.r);
      c+=vec3(.21,.22,.25)*sparkle*detail;
      return streetSurface(xz+.27*shift,lanes,c,field,n,frost,dist);
    }
    void main(){
      vec3 d=world-eye;
      float dist=length(d);
      float kind=tile.z;
      float absorb=1.;
      vec3 c;
      if(shellDepth>0.){
        vec2 p=fromDoor(world.xz);
        if(doorLeaf>.5){
          // The transparent pass draws the existing glass and the lit cells
          // of the timber atlas. Keep its opaque mullions, handles and rails.
          if(leafGlass(kind,tile.xy))discard;
        }else{
          float u=abs(p.x);
          if(porch>0.){
            // Tower projects 2.49 m beyond the nave. Retain the front
            // stonework on both sides of its existing entrance.
            if(p.y<.04 && p.y> -porch && world.y<7.+cathedral*4.6){
              if(p.y> -1.28 && u<opening.x && world.y<opening.y)discard;
              if(p.y< -2.51 && u<4.94+4.18*cathedral)discard;
              if(u<2.53 && (p.y<-.65 || world.y<.015))discard;
            }
          }
          if(world.y<3.55 || upperSide.z<0.){
            ${Array.from({length:frontLimit},(_,k)=>cutFront(k)).join('\n')}
          }
        }
      }
      if(interior>0.){
        if(porch>0. && world.z>3.51 && abs(world.x)>2.54)discard;
        if(world.z>5.58 && world.y<.04)discard;
        if(porch==0. && world.z<6.-floorDepth+.005 && world.y>3.5)discard;
      }
      if(interior>0. && kind< -7.5){
        c=col;
      }else if(interior>0. && kind< -6.5){
        c=texture2D(mirrorImage,tile.xy).rgb;
      }else if(interior>0. && kind< -5.5){
        float t=seconds;
        float y=world.y-.28;
        float u=world.z+1.9+.06*sin(t*4.+world.z*8.)*y;
        vec2 phase=vec2(1.36*u,y-t*.45);
        float flicker=texture2D(grain,phase).r+.52*texture2D(grain,phase*2.3).b;
        float height=.26+.23*sin(16.*u+sin(3.*t+7.*u))+.42*flicker;
        float heat=(height-y*1.2)*smoothstep(.0,.29,.94-abs(u));
        if(heat<.02)discard;
        c=mix(vec3(.45,.085,.028),vec3(1.,.42,.05),smoothstep(.0,.25,heat));
        c=mix(c,vec3(1.,.92,.47),smoothstep(.26,.76,heat));
      }else if(interior>0. && kind< -4.5){
        c=texture2D(bounce,tile.xy).rgb;
      }else if(kind< -3.5){
        // Intersect the reflected sightline with the lights on the far quay.
        vec2 uv=world.xz*vec2(.036,.19);
        vec3 waves=texture2D(grain,uv+seconds*vec2(.013,-.046)).rgb-.5;
        float ripple=waves.y+.43*waves.z+.14*waves.x;
        const vec3 fir=vec3(${harbourLayout.treeX.toFixed(2)},${harbourLayout.treeZ.toFixed(2)},${harbourLayout.pierZ.toFixed(2)});
        const vec3 quay=vec3(${harbourLayout.west.toFixed(2)},${harbourLayout.east.toFixed(2)},${harbourLayout.wharfZ.toFixed(2)});
        float slope=d.x/max(.01,d.z);
        float x=world.x+slope*(quay.z-world.z)+ripple*3.;
        float tree=exp(-abs(world.x+slope*(fir.y-world.z)+ripple*3.-fir.x)*.36);
        float pierGlow=exp(-abs(world.x+slope*(fir.z-world.z)+ripple*4.-fir.x)*.235);
        float shore=exp(-min(abs(world.x-quay.x),abs(world.x-quay.y))*.31);
        float lamp=exp(-abs(mod(x+5.,10.)-5.)*.71);
        float glitter=smoothstep(-.38,.42,ripple);
        float glint=texture2D(grain,world.xz*vec2(.088,.68)+seconds*vec2(-.019,.07)).g;
        vec3 lights=vec3(1.,.38,.12)*(lamp*.46+shore*.91)*smoothstep(.16,.67,glint)+vec3(1.,.63,.35)*tree*1.74;
        lights+=vec3(1.,.85,.63)*pierGlow*1.61;
        c=vec3(.076,.074,.18)+vec3(.18,.084,.14)*glitter+
          lights*(.076+glitter*glitter*(.32+1.41*glint))*smoothstep(.0,.35,d.z/dist);
      }else if(kind<-2.5) {
        c=snowMark(tile.xy,N);
      } else if(kind<-.5) {
        c=snow(dist);
      } else if(kind>4.5) {
        c=costume(col,tile,N,-d);
      } else if(kind>3.5) {
        vec4 needle=texture2D(firLeaf,tile.xy,-.55);
        if(needle.a<.41) discard;
        c=needle.rgb*col;
      } else if(kind>1.5) {
        if(kind>3.01)c=windowRoom(tile,col,d,N,dist);
        else{
          vec4 sampleColor=texture2D(signs,tile.xy,-.70);
          if(sampleColor.a<.45) discard;
          c=col*sampleColor.rgb;
        }
        absorb=mix(1.,.57,smoothstep(.48,1.0,c.r));
        if(kind>2.5) {
          vec3 ray=reflect(normalize(d),N);
          float facing=abs(dot(ray,N));
          float incidence=pow(1.-facing,2.);
          vec3 tint=mix(haze*.87,haze*.18,smoothstep(.01,.52,ray.y));
          float offset=abs(dot(mirror.xyz,vec3(world.xz,1.)));
          float amount=mirror.w*abs(dot(N.xz,mirror.xy))*(1.-smoothstep(.12,.35,offset));
          vec4 image=texture2D(mirrorImage,gl_FragCoord.xy*pixel);
          vec3 reflection=mix(tint,image.rgb*vec3(.93,1.,1.06),amount);
          // The reflected visitor writes zero alpha. Keep shop lighting
          // visible around the face without washing out the eyes.
          float person=(1.-image.a)*amount*(1.-smoothstep(1.8,5.,dist));
          c=mix(c,reflection,mix(.052+.31*incidence+.068*amount,.58,person));
        }
      } else if(kind>.5){
        c=col;
        absorb=.4;
      } else {
        vec2 uv=abs(N.y)>.65?world.xz:vec2(world.x*N.z-world.z*N.x,world.y);
        vec3 n=texture2D(grain,uv*.22).rgb-.5;
        float ao=.59+.41*smoothstep(0.,1.48,world.y);
        float light=.60+.34*N.y+.15*N.x+.075*N.z;
        c=col*light*ao*tintColor*ambient+(.035*n.g+.057*n.r+.055*n.b)*min(1.,col.r*3.);
        // World-space courses continue across gables and piers. Mipmaps
        // average the joints out as the street recedes or turns edge-on.
        if(kind>.06 && abs(N.y)<.5){
          vec2 unit=kind<.19?vec2(3.8,.205):kind<.31?vec2(.36,.15):vec2(.86,.41);
          vec2 bond=uv/(unit*vec2(8.,16.));
          float relief=texture2D(grain,bond).a-.5;
          if(kind<.19)relief+=.12*(texture2D(grain,uv*vec2(.041,.68)).b-.5);
          c*=1.+relief*.86;
        }
        if(N.y>.64 && col.b>.66) c+=texture2D(bounce,groundUv(world.xz)).rgb*.12;
      }
      if(interior>0.){
        if(abs(kind)<.5||kind< -6.5){
          // Warm pools from pendants, cool light from the window and a
          // moving hearth reflection across the apartment floor.
          vec2 p=world.xz;
          // Slabs and runners are in the shell, while furniture and rugs
          // use a per-storey transform. Both sample the same shadow map.
          bool tower=interior<3.5 && towerLayouts>0.;
          float height=world.y+storey;
          float level=tower&&height>3.99?1.+floor((height-3.99)/3.12):0.;
          float localY=height-(level>0.?4.05+3.12*(level-1.):0.);
          float windowLight=1.-smoothstep(0.,4.8,interior>4.5?p.y+floorDepth-6.:5.32-p.y);
          vec2 roomHalf=vec2((roomSides.y-roomSides.x)*.5,floorDepth*.5);
          vec2 centered=p+vec2(-.5*(roomSides.x+roomSides.y),roomHalf.y-6.);
          vec2 wall=roomHalf-abs(centered);
          float rim=1.-smoothstep(.0,.75,min(wall.x,wall.y));
          float shade=.77+.17*N.y+.065*N.z+.055*N.x;
          float ao=(1.-.16*rim)*(.82+.18*smoothstep(.0,.43,localY));
          vec2 lightUV=clamp(vec2(.5,.75)+centered/(roomHalf*vec2(2.,4.)),vec2(.012,.51),vec2(.988,.99));
          if(tower){
            float layoutId=level>0.?1.+mod(level-1.,towerLayouts):0.;
            lightUV.x=(layoutId+lightUV.x)/(1.+towerLayouts);
          }
          vec3 roomLight=texture2D(bounce,lightUV).rgb;
          if(localY<.07&&N.y>.6)ao*=roomLight.r;
          float warmth=roomLight.g*(.36+.14*smoothstep(0.,2.25,localY));
          warmth+=.86*roomLight.b/(1.+3.2*(localY-1.06)*(localY-1.06));
          if(interior>4.5){
            vec2 lamp=vec2(abs(p.x)-3.35,mod(p.y,3.)-1.5);
            warmth=.40/(1.+dot(lamp,lamp)*.59);
            if(cathedral>.5){
              vec3 wheel=vec3(p.x,world.y-5.3,mod(p.y+2.,8.)-4.);
              float radius=length(wheel.xz)-1.37;
              warmth=.15+.81/(1.+.33*radius*radius+.19*wheel.y*wheel.y);
            }
          }
          vec3 light=vec3(1.06,.94,.86)+vec3(1.,.68,.34)*warmth;
          light+=vec3(.08,.21,.37)*windowLight;
          if(interior<3.5&&level==0.){
            vec3 fire=world-vec3(-4.,.55,-1.9);
            light+=vec3(1.,.45,.12)*(1.02+.096*sin(seconds*6.)+.07*sin(seconds*13.))/(.81+dot(fire,fire));
          }
          if(interior>4.5){
            vec3 altar=world-vec3(0.,1.95,-4.1-20.*cathedral);
            light+=vec3(1.,.67,.3)*.87/(1.+dot(altar,altar)*.53);
          }
          vec2 uv=abs(N.y)>.6?world.xz:vec2(world.x*N.z-world.z*N.x,world.y);
          vec3 grainTex=texture2D(grain,uv*vec2(.64,.063)).rgb-.5;
          if(kind< -7.5){
            c=propLight(normalize(N),light,ao);
          }else if(kind< -6.5){
            vec3 normal=normalize(N);
            float key=max(0.,dot(normal,normalize(vec3(-.4,.87,.27))));
            c=c*col*light*ao*(.67+.48*key+.09*normal.z);
          }else c=col*light*shade*ao*(1.+.076*grainTex.r+.08*grainTex.g);
          c-=.64*max(c-.84,vec3(0.));
        }
        if(towerLayouts>0.&&world.y+storey>4.04){
          float power=homePower(world+vec3(0.,storey,0.));
          vec3 moon=vec3(.017,.037,.071)+dot(c,vec3(.28,.57,.15))*vec3(.08,.14,.21);
          c=mix(moon,c,clamp((power-.06)*1.064,0.,1.));
        }
      }else{
        if(kind>=0.&&kind<3.5&&expanded>.5){
          // Amber window light on the chalet timber and the brick quay.
          float stall=(1.-smoothstep(2.3,3.1,abs(world.x-25.)))*step(-54.,world.z)*step(world.z,-22.);
          float pier=step(226.,world.z)*step(abs(world.x),56.);
          c*=mix(vec3(1.),vec3(1.21,1.08,.925),max(stall,pier));
          if(kind<.5&&world.y<3.&&stall>0.)c+=vec3(.107,.066,.027)*stall;
          // Grazing floodlights across the chapel plaster, between buttresses.
          if(abs(world.x+.9)<13.&&world.z< -147.&&world.z> -183.&&kind<.5){
            float sill=1.-smoothstep(3.,19.,world.y);
            c*=vec3(.72,.798,.99)+vec3(.53,.364,.16)*sill*(.5+.5*cos(world.x*2.2));
          }
        }
        c=snowAir(c,d/max(dist,.001),dist,absorb);
      }
      gl_FragColor=vec4(c,1.);
    }
  `,derivatives);
  // Thin, parallel panes. After refraction at the second interface the
  // outgoing ray is parallel to the first, with a small lateral offset.
  const glass=program(globals+`
    attribute vec4 pos;
    uniform float slideDoor, floors;
    varying vec3 point;
    varying vec2 paneNormal;
    void main(){
      vec2 n=doorway.zw;
      if(pos.y>4.05 && mod(floor((floors+.25)/exp2(floor((pos.y-4.05)/3.12))),2.)<.5){
        gl_Position=vec4(0.,0.,2.,1.);
        return;
      }
      // Tag 2 is a fixed pane on the perpendicular elevation. Only
      // the two signed door leaves move with the sliding door.
      bool side=pos.w==2.;
      vec2 tangent=vec2(n.y,-n.x);
      paneNormal=side?tangent:n;
      float slide=side?0.:pos.w*slideDoor;
      vec2 xz=doorway.xy+tangent*((side?pos.z:pos.x)+slide)
        +n*((side?pos.x:pos.z)+min(.38,abs(slide)*.85));
      point=vec3(xz.x,pos.y,xz.y);
      gl_Position=project(view*(point-eye));
    }
  `,globals+`
    uniform sampler2D sceneDepth,currentFrame,mirrorImage;
    uniform vec4 mirror;
    uniform vec2 pixel;
    uniform bool checkDepth;
    varying vec3 point;
    varying vec2 paneNormal;
    void main(){
      vec2 uv=gl_FragCoord.xy*pixel;
      if(checkDepth && gl_FragCoord.z>texture2D(sceneDepth,uv).r)discard;
      vec3 ray=normalize(point-eye);
      vec3 n=vec3(paneNormal.x,0.,paneNormal.y);
      n=faceforward(n,ray,n);
      float facing=clamp(-dot(ray,n),0.,1.);
      const float ior=1.50;
      float base=(ior-1.)/(ior+1.);
      float fresnel=base*base+(1.-base*base)*pow(1.-facing,5.);
      float offset=abs(dot(mirror.xyz,vec3(point.xz,1.)));
      float weight=mirror.w*abs(dot(n.xz,mirror.xy))*(1.-smoothstep(.14,.48,offset));
      vec4 reflected=texture2D(mirrorImage,uv);
      vec3 light=mix(vec3(.48,.64,.79),reflected.rgb,weight);
      float opacity=min(.72,2.*fresnel/(1.+fresnel)+.029);
      opacity=mix(opacity,.36,weight*(1.-reflected.a));
      if(checkDepth){
        vec3 transmitted=refract(ray,n,1./ior);
        vec3 delta=.008*(transmitted/max(.1,-dot(transmitted,n))-ray/max(.18,facing));
        vec3 q=view*(point-eye+delta);
        vec2 sampleUV=uv+clamp(q.xy*zoom/q.z*.5+.5-uv,-pixel*2.,pixel*2.);
        if(texture2D(sceneDepth,sampleUV).r<gl_FragCoord.z)sampleUV=uv;
        vec3 behind=texture2D(currentFrame,sampleUV).rgb*vec3(.972,.996,1.);
        gl_FragColor=vec4(mix(behind,light,opacity),1.);
      }else gl_FragColor=vec4(light,opacity);
    }
  `);
  const sparks = program(globals+apartmentLight+`
    uniform bool apartments;
    attribute vec3 pos,tint;
    attribute vec2 bulb;
    uniform vec3 clipPlane;
    uniform bool indoors;
    varying vec3 light;
    varying float core;
    varying float flare;
    varying float flame;
    void main(){
      vec3 origin=pos;
      flame=0.;
      float power=bulb.y;
      if(power< -2.){
        float rise=fract(seconds*.57+pos.x*5.31+pos.z);
        origin.y+=rise*2.34;
        origin.x+=rise*(.37+.26*cos(6.*rise+pos.x*33.));
        power=sin(3.14159*rise)*.94;
      }else if(power<0.){
        float cycle=fract(seconds*(.94-power*.64)+pos.x*28.);
        float sway=sin(pos.z*8.+seconds*4.);
        origin.y+=cycle*cycle*.81;
        origin.x+=cycle*(.087+.14*sway);
        flame=1.+cycle;
        power=(1.-cycle*cycle)*.48;
      }
      if(apartments){
        float powerAtLamp=homePower(origin+vec3(0.,storey,0.));
        power*=powerAtLamp*powerAtLamp;
      }
      if(roomScale.x>0.)origin=placed(origin);
      vec3 p=view*(origin-eye);
      float z=max(.1,p.z);
      float radius=bulb.x*scale/z;
      float l=max(.65,radius);
      gl_PointSize=min(300.,l*13.);
      gl_Position=project(p*(max(z-.085,z*.85)/z));
      if(dot(clipPlane,vec3(origin.xz,1.))<0.)gl_Position=vec4(0.,0.,2.,1.);
      float fog=length(origin-eye)*density;
      float a=exp(-fog*(.28+.69*fog));
      bool mistPuff=bulb.x<0.&&bulb.x>-.5;
      if(!mistPuff)a*=mix(1.,clamp(radius*1.32,.18,1.),1.-smoothstep(.06,.115,bulb.x));
      light=pow(tint,vec3(1.58))*a*power*(.96+.04*sin(seconds*1.5+pos.x*32.));
      if(flame>0.)gl_PointSize=clamp(radius*2.67,1.,440.);
      core=clamp(max(1.45,radius)/gl_PointSize,.025,.45);
      flare=smoothstep(.079,.11,bulb.x);
      if(indoors&&bulb.y==${candlePower}){
        float closeUp=1.-smoothstep(1.25,3.25,length(origin-eye));
        core*=1.-.61*closeUp;
        light*=1.-.74*closeUp;
        flare*=1.-closeUp;
      }
      if(bulb.x<0.){
        gl_PointSize=clamp(-radius,1.,440.);
        light*=mistPuff?smoothstep(.1,.7,z):smoothstep(1.,7.,z);
        core=-1.;
      }
    }
  `,`
    varying vec3 light;
    varying float core;
    varying float flare;
    varying float flame;
    void main(){
      vec2 delta=gl_PointCoord-.5;
      float r=length(delta);
      if(flame>0.){
        delta.x*=2.4+flame-2.5*delta.y;
        gl_FragColor=vec4(light*(1.-smoothstep(.03,.48,length(delta))),1.);
        return;
      }
      if(core<0.){
        gl_FragColor=vec4(light*(exp(-r*r*22.)-.0041),1.);
        return;
      }
      float h=max(0.,1.-r*2.);
      float t=1.-smoothstep(core*.31,core*.7,r);
      float bloom=.13*h*h*h+.49*exp(-r*19.)+.045*flare*h;
      float streak=exp(-abs(delta.y)*270.)*h*h*.17*flare;
      vec3 c=light*(t*1.31+bloom+streak)+t*t*light*light*.54;
      gl_FragColor=vec4(c,1.);
    }
  `);
  const steam = program(globals+`
    attribute vec3 pos;
    attribute vec2 strip;
    varying vec2 uv;
    varying float densityFactor;
    void main(){
      vec3 base=placed(pos);
      vec3 offset=base-eye;
      float dist=length(offset);
      if(dist>=3.6||dist<=.19||abs(offset.y)>=.98*dist){
        uv=vec2(0.);
        densityFactor=0.;
        gl_Position=vec4(0.,0.,2.,1.);
        return;
      }
      float h=strip.y;
      float second=abs(strip.x)-1.;
      float phase=dot(base,vec3(4.7,2.9,3.3));
      float speed=2.45+.26*sin(phase)+second*.32;
      // Carry the ripples upward along two independently curling paths.
      // Their centres are in world space. Only the soft edges face the eye.
      float wave=h*7.8-seconds*speed+phase+second*2.7;
      float twist=wave*1.83+sin(wave*.69+phase);
      vec2 drift=vec2(sin(wave),cos(wave*.91+phase))+.32*vec2(cos(twist),sin(twist));
      vec3 p=offset;
      p.xz+=(second-.5)*.041*vec2(cos(phase),sin(phase));
      p.xz+=drift*(.003+.039*h)+h*h*vec2(.046,.023);
      p.y+=h*(.304+.032*cos(phase)-second*.052);
      vec3 q=view*p;
      float width=(.024+.047*h)*(1.-.16*second+.13*sin(twist));
      q.x+=sign(strip.x)*width;
      gl_Position=project(q);
      uv=vec2(sign(strip.x),h);
      float fade=smoothstep(.19,.42,dist)*(1.-smoothstep(1.85,3.6,dist));
      fade*=1.-smoothstep(.72,.98,abs(offset.y)/dist);
      densityFactor=fade*(.16-.043*second)*(.76+.24*cos(wave*1.41+phase));
    }
  `,`
    varying vec2 uv;
    varying float densityFactor;
    void main(){
      float falloff=1.-uv.x*uv.x;
      float veil=smoothstep(.0,.17,uv.y)*(1.-smoothstep(.21,1.,uv.y));
      gl_FragColor=vec4(.99,.965,.92,densityFactor*veil*falloff*falloff*falloff);
    }
  `);
  const snow = program(globals+shopUniforms+`
    attribute vec3 pos;
    attribute vec2 random;
    uniform vec2 breeze;
    varying vec2 uv,axis;
    varying float fade,blur,stretch;
    void main(){
      float t=seconds;
      float farLayer=step(.57,random.x),distant=step(.82,random.x);
      float radius=mix(15.,37.,farLayer)+55.*distant;
      float seed=fract(19.37*random.x);
      float phase=pos.y*3.41+t*(.51+.56*seed);
      float fall=breeze.y*(.46+.47*random.y+.33*seed);
      float gust=sin(t*.74+pos.z*.096);
      vec3 p=pos*vec3(radius/15.,1.,radius/15.);
      p.x+=sin(phase)*.37+breeze.x*(t*(.58+.85*seed)+.81*gust);
      p.z+=cos(phase*.71)*.41+t*.13;
      p.y+=.075*sin(phase*2.)-t*fall;
      vec3 offset=vec3(radius,2.,radius);
      p=mod(p-eye+offset,vec3(2.*radius,18.,2.*radius))-offset;
      vec3 q=view*p;
      for(int k=0;k<${frontLimit};k++){
        if(k>=shopCount)break;
        vec2 q=shopPoint(eye.xz+p.xz,shopPlanes[k]);
        vec4 bounds=shopBounds[k];
        if(q.x>bounds.x && q.x<bounds.y && q.y<0. && q.y> -bounds.z){
          gl_Position=vec4(0.,0.,2.,1.);gl_PointSize=1.;return;
        }
      }
      if(roomScale.x<0.){
        vec2 local=fromDoor(eye.xz+p.xz);
        if(local.x>roomSides.x&&local.x<roomSides.y&&local.y<0.&&local.y> -12.*roomScale.y){
          gl_Position=vec4(0.,0.,2.,1.);gl_PointSize=1.;return;
        }
      }
      gl_Position=project(q);
      float size=(.009+.039*pow(random.y,3.)+.013*farLayer+.024*step(.973,seed))*scale/max(q.z,.3);
      float distanceXZ=length(p.xz);
      blur=1.-smoothstep(.25,3.1,q.z);
      gl_PointSize=min(59.,size+1.25+blur*(9.+13.*smoothstep(.72,.98,random.y)));
      fade=(1.-smoothstep(.71*radius,radius,distanceXZ))*smoothstep(.0,.19,p.y+eye.y);
      fade*=smoothstep(.08,.55,q.z)*(1.-smoothstep(12.,16.,p.y));
      fade*=mix(1.,.67*smoothstep(5.,12.,distanceXZ),farLayer);
      fade*=min(1.,size*.95)*(.47+.47*seed)*(1.-blur*.67);
      float curtain=smoothstep(19.,37.,distanceXZ)*clamp(density*86.,.35,1.);
      fade=mix(fade,curtain*(.25+.41*seed)*fade/(.15+size),distant);
      vec2 velocity=(view*vec3(breeze.x*(1.+.47*gust)+.25*cos(phase),-fall,.13)).xy;
      axis=velocity/max(length(velocity),.001);
      stretch=(.22+.55*seed)*(1.-blur)*min(length(velocity),1.);
      uv=groundUv(eye.xz+p.xz);
    }
  `,`
    uniform sampler2D bounce;
    uniform sampler2D sceneDepth;
    uniform vec2 pixel;
    uniform bool checkDepth;
    varying vec2 uv,axis;
    varying float fade,blur,stretch;
    void main(){
      if(checkDepth&&gl_FragCoord.z>texture2D(sceneDepth,gl_FragCoord.xy*pixel).r)discard;
      vec2 p=gl_PointCoord-.5;
      float across=dot(p,axis.yx);
      float d=sqrt(dot(p,p)+across*across*stretch*2.);
      float petals=cos(6.*atan(p.y+.00001,p.x+.00001)+uv.y*380.);
      d*=1.+.13*petals*(1.-blur);
      float alpha=(1.-smoothstep(.17-.17*blur,.50,d))*fade;
      vec3 pool=texture2D(bounce,uv).rgb;
      vec3 light=vec3(.954,.979,1.)+.53*(pool-vec3(pool.b));
      gl_FragColor=vec4(light,alpha);
    }
  `);
  // Reproject the previous opaque frame onto this one. Subpixel camera motion
  // then averages thin rails, window bars and cables instead of strobing.
  // Restrict history to nearby colours, and keep snow out of it entirely.
  const resolveEdges=program(`
    attribute vec2 plane;
    varying vec2 uv;
    void main(){uv=plane*.5+.5;gl_Position=vec4(plane,0.,1.);}
  `,`
    varying vec2 uv;
    uniform sampler2D currentFrame,previousFrame,sceneDepth;
    uniform vec2 zoom,pixel;
    uniform mat3 view,oldView;
    uniform vec3 delta;
    uniform float history;
    void main(){
      vec3 c=texture2D(currentFrame,uv).rgb;
      float z=.24009/(2.0007503-2.*texture2D(sceneDepth,uv).r);
      float farWeight=smoothstep(5.,19.,z);
      vec3 ray=vec3((uv*2.-1.)/zoom,1.)*view;
      vec3 before=oldView*(delta+ray*z);
      vec2 oldUv=before.xy*zoom/max(.12,before.z)*.5+.5;
      vec2 stepSize=pixel*.78;
      vec3 l=texture2D(currentFrame,uv-vec2(stepSize.x,0.)).rgb;
      vec3 r=texture2D(currentFrame,uv+vec2(stepSize.x,0.)).rgb;
      vec3 b=texture2D(currentFrame,uv-vec2(0.,stepSize.y)).rgb;
      vec3 t=texture2D(currentFrame,uv+vec2(0.,stepSize.y)).rgb;
      vec3 lo=min(c,min(min(l,r),min(t,b)));
      vec3 hi=max(c,max(max(l,r),max(t,b)));
      vec3 last=texture2D(previousFrame,oldUv).rgb;
      float motion=length((oldUv-uv)/pixel);
      float keep=history*(1.-smoothstep(.7,7.,motion));
      float tolerance=.023+.065*(1.-smoothstep(.8,2.8,motion));
      last=clamp(last,lo-tolerance,hi+tolerance);
      vec3 filtered=mix(c,(l+r+t+b)*.25,.29*farWeight);
      gl_FragColor=vec4(mix(filtered,last,.81*keep*farWeight),1.);
    }
  `);
  // Partition static triangles once. Each tile stores its large silhouettes,
  // then medium geometry, then fine trim. Far tiles only submit a prefix.
  function sections(data,source){
    const groups=new Map(),count=source.length/3;
    const owners=new Uint16Array(count),cells=[];
    for(let j=0;j<count;j++){
      const i=source[j*3]*12,b=source[j*3+1]*12,c=source[j*3+2]*12;
      const x=data[i],y=data[i+1],z=data[i+2];
      const bx=data[b],by=data[b+1],bz=data[b+2];
      const cx=data[c],cy=data[c+1],cz=data[c+2];
      const key=Math.floor((x+bx+cx)/48)*1024+Math.floor((z+bz+cz)/48);
      let cell=groups.get(key);
      if(!cell){
        cell={id:cells.length,x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,z0:Infinity,z1:-Infinity,n:[0,0,0]};
        groups.set(key,cell);cells.push(cell);
      }
      cell.x0=Math.min(cell.x0,x,bx,cx);cell.x1=Math.max(cell.x1,x,bx,cx);
      cell.y0=Math.min(cell.y0,y,by,cy);cell.y1=Math.max(cell.y1,y,by,cy);
      cell.z0=Math.min(cell.z0,z,bz,cz);cell.z1=Math.max(cell.z1,z,bz,cz);
      if(Math.abs(data[i+9])>1.01)cell.door=true;
      const len=Math.max(Math.abs(x-bx),Math.abs(y-by),Math.abs(z-bz),Math.abs(cx-bx),Math.abs(cy-by),Math.abs(cz-bz));
      const thin=Math.min((x-bx)**2+(y-by)**2+(z-bz)**2,(x-cx)**2+(y-cy)**2+(z-cz)**2,(bx-cx)**2+(by-cy)**2+(bz-cz)**2);
      const level=data[i+11]!==0?0:len<.22||thin<.0016?2:len<.59||thin<.008?1:0;
      owners[j]=cell.id*3+level;
      cell.n[level]+=3;
    }
    let offset=0;
    for(const c of cells){
      c.x=(c.x1+c.x0)/2;c.y=(c.y1+c.y0)/2;c.z=(c.z1+c.z0)/2;
      c.w=(c.x1-c.x0)/2;c.h=(c.y1-c.y0)/2;c.d=(c.z1-c.z0)/2;
      c.offset=offset;
      c.head=[offset,offset+c.n[0],offset+c.n[0]+c.n[1]];
      c.n[1]+=c.n[0];c.n[2]+=c.n[1];
      offset+=c.n[2];
    }
    // The three levels share a single index buffer.
    const indices=new Uint32Array(count*3);
    for(let j=0;j<count;j++){
      const owner=owners[j],c=cells[Math.floor(owner/3)],k=owner%3;
      const start=c.head[k];c.head[k]+=3;
      indices[start]=source[j*3];indices[start+1]=source[j*3+1];indices[start+2]=source[j*3+2];
    }
    const b=gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    return {cells,b};
  }
  function inView(c,x,y,z,zx,zy){
    if(reflecting&&mirror[0]*c.x+mirror[1]*c.z+mirror[2]+Math.abs(mirror[0])*c.w+Math.abs(mirror[1])*c.d<.14)return false;
    return inFrustum(view,c,x,y,z,zx,zy);
  }
  function drawSections(grid,camera){
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,grid.b);
    const shells=grid.shells.filter(b=>inView(b,b.x-camera.x,b.y-camera.y,b.z-camera.z,zoomX,zoomY));
    const near=.13*Math.hypot(1,1/zoomX,1/zoomY);
    const shadows=wallShadows(shells,camera,openShells,reflecting?mirror:null,near);
    for(const c of grid.cells){
      const x=c.x-camera.x,y=c.y-camera.y,z=c.z-camera.z;
      const dx=Math.max(0,Math.abs(x)-c.w),dz=Math.max(0,Math.abs(z)-c.d);
      const distance=dx*dx+dz*dz;
      if(distance>(reflecting?94*94:215*215))continue;
      if(!inView(c,x,y,z,zoomX,zoomY))continue;
      if(!(c.door&&camera.doorSlide)&&behindWall(shadows,c,x,y,z))continue;
      const n=c.n[reflecting?0:distance<34*34?2:distance<74*74?1:0];
      if(n)gl.drawElements(gl.TRIANGLES,n,gl.UNSIGNED_INT,4*c.offset);
    }
  }
  function drawLights(groups,camera){
    const zx=zoomX/(1+10/(reflecting?mirrorW:canvas.width));
    const zy=zoomY/(1+10/(reflecting?mirrorH:canvas.height));
    let first=-1,end=0;
    for(const c of groups){
      if(!inView(c,c.x-camera.x,c.y-camera.y,c.z-camera.z,zx,zy))continue;
      // Bridge small gaps to avoid one draw call per visible tree.
      if(first<0)first=c.first;
      else if(c.first-end>192){
        gl.drawArrays(gl.POINTS,first,end-first);
        first=c.first;
      }
      end=c.end;
    }
    if(first>=0)gl.drawArrays(gl.POINTS,first,end-first);
  }
  function drawFurniture(groups,camera,start,end,storey){
    let first=-1,limit=0;
    for(const c of groups){
      if(c.first>=end)break;
      if(c.end<=start)continue;
      if(!inView(c,c.x-camera.x,c.y+storey-camera.y,c.z-camera.z,zoomX,zoomY))continue;
      if(first<0)first=Math.max(start,c.first);
      else if(c.first>limit){
        gl.drawArrays(gl.TRIANGLES,first,limit-first);
        first=c.first;
      }
      limit=Math.min(end,c.end);
    }
    if(first>=0)gl.drawArrays(gl.TRIANGLES,first,limit-first);
  }
  function buffer(data,layout) {
    const b=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    const stride=Object.values(layout).reduce((a,b)=>a+b);
    return {b,layout,stride,count:data.length/stride};
  }
  // Keep positions precise enough for glass and narrow mouldings. On touch
  // devices stream the other attributes in small batches, 28 bytes per vertex
  // overall instead of 48. Animated meshes retain their float layout.
  function mobileBuffer(data){
    const count=data.length/12,b=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER,count*28,gl.STATIC_DRAW);
    const batch=32768,f=new Float32Array(batch*7);
    for(let base=0;base<count;base+=batch){
      const length=Math.min(count-base,batch);
      gl.bufferSubData(gl.ARRAY_BUFFER,base*28,packVertices(data.subarray(base*12,(base+length)*12),f));
    }
    return {b,count,packed:true,stride:7,layout:{pos:3,normal:3,tint:3,tex:3}};
  }
  function texture(image,unit,repeat=false){
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    if(!repeat) for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  const backdrop=buffer(new Float32Array([-1,-1,3,-1,-1,3]),{plane:2});
  const temporal=!!gl.getExtension('WEBGL_depth_texture')&&gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)>=9;
  const sceneBuffer=gl.createFramebuffer();
  const oldView=new Float32Array(9);
  let oldEye=null,filter=false,sceneWidth=0,sceneHeight=0;
  function screenTexture(unit,depth=false){
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,t);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,depth?gl.NEAREST:gl.LINEAR);
    return t;
  }
  const screen=temporal?[screenTexture(6),screenTexture(7),screenTexture(8,true)]:[];
  function resizeTargets(width,height){
    oldEye=null;
    if(!temporal||width===sceneWidth&&height===sceneHeight)return;
    sceneWidth=width;sceneHeight=height;
    gl.bindFramebuffer(gl.FRAMEBUFFER,sceneBuffer);
    for(let i=0;i<3;i++){
      const format=i===2?gl.DEPTH_COMPONENT:i===1?gl.RGB:gl.RGBA;
      gl.activeTexture(gl.TEXTURE0+6+i);
      gl.bindTexture(gl.TEXTURE_2D,screen[i]);
      gl.texImage2D(gl.TEXTURE_2D,0,format,width,height,0,format,i===2?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,screen[0],0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,screen[2],0);
    filter=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  texture(noiseTexture(),0,true);
  texture(winterAtlas(),1);
  texture(needles(),3);
  // Unit 6 is sampled by the resolve/glass passes only after the opaque
  // scene is finished. Reuse it even on WebGL 1 with eight texture units.
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  const upperSheet=texture(upperAtlas(),6);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  const faces=portraitTexture(gl,7);
  // One planar reflection shared by the panes along the closest visible facade.
  // The mirror camera reverses one world axis, so both views project a pane
  // to the same screen coordinates, even at an oblique viewing angle.
  const mirror=new Float32Array(4),frame=gl.createFramebuffer();
  const image=gl.createTexture(),depth=gl.createRenderbuffer();
  let mirrorW=1,mirrorH=1;
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,mirrorW,mirrorH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,mirrorW,mirrorH);
  gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,image,0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  let canReflect=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  let panes=[],reflecting=false;
  function sizeMirror(width,height,camera){
    // A bounded target for each display mode. Keep its size stable when
    // walking between windows to avoid allocating textures mid-stride.
    const maxPixels=camera.quality<1?280000:camera.touch?460800:921600;
    const scale=Math.min(1,Math.sqrt(maxPixels/(width*height)));
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    if(!canReflect||w===mirrorW&&h===mirrorH)return;
    mirrorW=w;mirrorH=h;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,image);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    canReflect=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  function pickWindow(camera){
    mirror.fill(0);
    if(!canReflect)return false;
    const range=camera.quality<1?21:34;
    let best=0;
    for(const p of panes){
      const x=p.x-camera.x,z=p.z-camera.z;
      if(Math.abs(x)>range||Math.abs(z)>range)continue;
      const y=p.y-camera.y,d2=x*x+y*y+z*z;
      if(d2>=range*range)continue;
      const depth=x*view[2]+y*view[5]+z*view[8];
      if(depth<.15)continue;
      const u=Math.max(0,Math.abs(x*view[0]+z*view[6])-.95)*zoomX/depth;
      const v=Math.max(0,Math.abs(x*view[1]+y*view[4]+z*view[7])-1.1)*zoomY/depth;
      const edge=Math.max(u,v);
      if(edge>1.08)continue;
      const axis=p.alongX?x:z;
      const weight=Math.min(1,(range-Math.sqrt(d2))*.22,(1.08-edge)*4,Math.abs(axis)*2.4);
      const score=p.area*weight*Math.abs(axis)/((1+d2)*Math.sqrt(d2)*(1+2*u*u+v*v));
      if(score<=best)continue;
      best=score;
      const sign=-Math.sign(axis);
      mirror[0]=p.alongX?sign:0;mirror[1]=p.alongX?0:sign;
      mirror[2]=-sign*(p.alongX?p.x:p.z);
      mirror[3]=weight;
    }
    return best>0;
  }
  // Keep a high resolution patch of the last few metres. Update only on
  // footfall, independent of framerate and of the low-res baked light map.
  const patch=surface(1024), prints=[],center=new Float32Array(2);
  const imprint=texture(patch.canvas,4);
  // One shared sheet per GL context. Rooms do not own this texture and
  // street previews never request it. Keep the original tints on failure.
  let propSheet,loadingProps=false;
  function requestProps(){
    if(propSheet||loadingProps)return;
    loadingProps=true;
    const source=new Image();
    source.onload=()=>{
      loadingProps=false;
      if(source.naturalWidth!==1024||source.naturalHeight!==2048)return;
      propSheet=texture(source,4);
      gl.bindTexture(gl.TEXTURE_2D,imprint);
    };
    source.onerror=()=>{loadingProps=false};
    source.src='decor/props.webp?v=82791e5cb89f';
  }
  function stamp(x,z,heading,side){
    center.set([x,z]);
    if(side){
      prints.push([x+.105*side*Math.cos(heading),z+.105*side*Math.sin(heading),heading+.12*side]);
      if(prints.length>48)prints.shift();
    }else prints.length=0;
    patch.setTransform(64,0,0,64,512,512);
    patch.clearRect(-8,-8,16,16);
    for(const [px,pz,a] of prints){
      for(const [offset,width,length] of [[-.061,.062,.102],[.083,.053,.058]]){
        patch.save();
        patch.translate(px-x,pz-z);
        patch.rotate(a);
        patch.beginPath();
        patch.ellipse(0,offset,width,length,0,0,Math.PI*2);
        patch.lineWidth=.026;
        patch.strokeStyle='#00cb00';
        patch.stroke();
        patch.fillStyle='#ca0000';
        patch.fill();
        patch.clip();
        patch.fillStyle='#820000';
        for(let j=-4;j<=4;j++)patch.fillRect(-width,offset+j*.028,2*width,.012);
        patch.restore();
      }
    }
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,imprint);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,patch.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  let world,lights,flakes,ground,settings,room;
  const rooms=new Map(),previews=new Map(),openShells=[];
  function freeRoom(r){
    if(!r)return;
    for(const buf of [r.mesh,r.glass,r.lights])gl.deleteBuffer(buf.b);
    if(r.steam)gl.deleteBuffer(r.steam.b);
    if(r.art)gl.deleteTexture(r.art);
    if(r.decor)gl.deleteTexture(r.decor);
  }
  function recallRoom(door){
    const item=rooms.get(door);
    if(!item)return;
    rooms.delete(door);rooms.set(door,item);
    return item.surface;
  }
  function hasPreview(door,detailed){
    if(detailed)return rooms.has(door);
    return previews.has(door)||!door.levels&&rooms.has(door);
  }
  function visibleRooms(camera){
    const list=[];
    shopCount=0;
    upperSide.fill(0);
    openShells.length=0;
    const fronts=camera.inside&&camera.fronts?.[0]!==camera.inside?[camera.inside]:camera.fronts||[];
    for(const d of fronts){
      const preview=previews.get(d);
      const distant=d.levels&&d!==camera.inside&&d!==camera.building&&!camera.occupiedFloors;
      const item=distant&&preview?preview:rooms.get(d)||preview;
      if(!item||d.hall&&d!==camera.building)continue;
      if(preview){
        previews.delete(d);previews.set(d,preview);
      }
      if(!d.hall){
        // Keep the cache warm while turning, but skip geometry, bulbs and
        // glass for neighbouring interiors completely outside the frustum.
        const box=item.bounds;
        item.floors=item.tower?visibleFloors(d,camera,view,zoomX,zoomY):0;
        if(item.floors){
          if(d.upperSide)upperSide.set(d.upperSide);
          else upperSide[2]=-1; // Front only, with a zero-width return.
        }
        if(!item.floors&&d!==camera.building&&
            !inView(box,box.x-camera.x,2-camera.y,box.z-camera.z,zoomX,zoomY))continue;
        const i=shopCount++;
        shopPlanes.set([d.x,d.z,d.nx,d.nz],i*4);
        shopBounds.set([d.left,d.right,d.back,d.length],i*4);
        shopDoors.set([d.span*.5,d.top,item.floors,item.sideCount],i*4);
        shopPanes.set(item.panes,i*48);
      }
      openShells.push(item.bounds);
      list.push(item);
      if(list.length===frontLimit)break;
    }
    return list;
  }
  async function stageRoom(model,signal,door){
    if(model.hasProps&&!signal.aborted)requestProps();
    // Worker geometry is already packed. On the main thread pack one batch
    // at a time, aligned to the 1024-triangle furniture visibility groups.
    const mesh=model.mesh,raw=mesh?null:model.data.array();
    const count=mesh?mesh.byteLength/28:raw.length/12;
    const batch=3*1024*(mesh?36:16),b=gl.createBuffer();
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const cancel=()=>{
      gl.deleteBuffer(b);
      model.art?.close?.();model.decor?.close?.();
    };
    if(raw){
      model.groups=[];
      await frame();
      if(signal.aborted){cancel();return}
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER,count*28,gl.STATIC_DRAW);
    const scratch=raw&&new Float32Array(batch*7);
    for(let i=0;i<count;i+=batch){
      if(i)await frame();
      if(signal.aborted){cancel();return}
      let bytes;
      if(raw){
        const data=raw.subarray(i*12,(i+batch)*12);
        for(const group of roomGroups(data,door)){
          group.first+=i;group.end+=i;
          model.groups.push(group);
        }
        bytes=packVertices(data,scratch);
      }else bytes=mesh.subarray(i*28,(i+batch)*28);
      gl.bindBuffer(gl.ARRAY_BUFFER,b);
      gl.bufferSubData(gl.ARRAY_BUFFER,i*28,bytes);
    }
    if(!model.preview)await frame();
    if(signal.aborted){cancel();return}
    model.readyMesh={b,layout:moving.layout,count,stride:7,packed:true};
  }
  function prepareRoom(model,door,surface){
    if(!model){
      for(const cache of [rooms,previews]){
        for(const entry of cache.values())freeRoom(entry);
        cache.clear();
      }
      room=null;
    }else{
      const cache=model.preview?previews:rooms;
      freeRoom(cache.get(door));
      cache.delete(door);
      // Keep the last two detailed interiors and a short ring of street views.
      if(cache.size>=(model.preview?frontLimit+2:2)){
        const oldest=cache.keys().next().value;
        freeRoom(cache.get(oldest));cache.delete(oldest);
      }
      const {panes,sideCount,vertices}=shopGlazing(door);
      const {x,z,nx,nz,back,left,right}=door;
      const u=(left+right)*.5,w=(right-left)*.5+.5,v=back*.5;
      const bounds={x:x+nz*u-nx*v,z:z-nx*u-nz*v,w:nx?v+1:w,h:2.5,d:nx?w:v+1};
      const item={panes,sideCount,door,surface,bounds,tower:model.tower,
        glass:buffer(vertices,{pos:4}),
        decor:model.decor?texture(model.decor,5):null,
        type:model.type,
        mesh:model.readyMesh,
        lights:buffer(model.mesh?model.lights:model.lights.array(),movingLights.layout),
        steam:model.steam?buffer(model.steam,{pos:3,strip:2}):null,
        art:model.art?texture(model.art,2):null
      };
      item.mesh.furniture=model.groups;
      cache.set(door,item);
      model.art?.close?.();model.decor?.close?.();
      if(item.art)gl.bindTexture(gl.TEXTURE_2D,ground);
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,image);
    }
    oldEye=null;
  }
  const moving=buffer(new Float32Array(0),{pos:3,normal:3,tint:3,tex:3});
  const selfMesh=buffer(new Float32Array(0),moving.layout);
  const self=World.movingObjects();
  const movingLights=buffer(new Float32Array(0),{pos:3,tint:3,bulb:2});
  function upload(buf,stream){
    buf.count=stream?stream.n/buf.stride:0;
    if(!buf.count)return;
    gl.bindBuffer(gl.ARRAY_BUFFER,buf.b);
    gl.bufferData(gl.ARRAY_BUFFER,stream.array(),gl.DYNAMIC_DRAW);
  }
  function load(scene,style,touch=false){
    if(world?.grid)gl.deleteBuffer(world.grid.b);
    for(const prev of [world,lights,flakes]) if(prev) gl.deleteBuffer(prev.b);
    if(ground) gl.deleteTexture(ground);
    settings=style;
    oldEye=null;
    panes=scene.windows||[];
    world=touch?mobileBuffer(scene.data.array()):buffer(scene.data.array(),{pos:3,normal:3,tint:3,tex:3});
    if(scene.data.indices){
      world.grid=sections(scene.data.array(),scene.data.indices.array());
      world.grid.shells=scene.shells;
    }
    lights=buffer(scene.lights.array(),{pos:3,tint:3,bulb:2});
    lights.groups=lightGroups(scene.lights.array());
    flakes=buffer(scene.flakes.array(),{pos:3,random:2});
    ground=texture(scene.ground.canvas,2);
  }
  let zoomX,zoomY,light;
  let enabledAttributes=0;
  const view=new Float32Array(9);
  function draw(s,buf,mode,camera,time,start=0,end=buf.count,storey=0) {
    gl.useProgram(s.p);
    const {x,y,z}=camera;
    gl.uniform3f(s.eye,x,y,z);
    if(s.storey)gl.uniform1f(s.storey,storey);
    gl.uniformMatrix3fv(s.view,false,view);
    gl.uniform2f(s.zoom,zoomX,zoomY);
    gl.uniform1f(s.scale,(reflecting?mirrorH:canvas.height)*zoomY*.5);
    const d=camera.building;
    if(s.occupiedHomes){
      const home=room?.tower&&(buf===room.lights||buf===room.mesh);
      if(s.apartments)gl.uniform1i(s.apartments,home?1:0);
      const level=camera.inside===d?camera.level:0;
      const current=level?1<<(level-1):0;
      gl.uniform1f(s.occupiedHomes,(camera.occupiedFloors||0)|current);
    }
    if(s.doorway&&d)gl.uniform4f(s.doorway,d.x,d.z,d.nx,d.nz);
    if(s.roomScale){
      const furniture=d&&(buf===room?.mesh||buf===room?.lights||buf===room?.steam);
      if(s===snow&&d)gl.uniform2f(s.roomScale,d.kind==='church'?-1.8:-d.width,d.hall?(d.kind==='church'?32/12:1):d.back/12);
      else gl.uniform2f(s.roomScale,d?(furniture?d.width:-d.width):0,d?.length||1);
    }
    if(s.roomSides&&d){
      const unit=buf===room?.mesh?d.width:1;
      const half=d.kind==='church'?9:5;
      gl.uniform2f(s.roomSides,d.hall?-half:d.left/unit,d.hall?half:d.right/unit);
    }
    if(s.mirror)gl.uniform4fv(s.mirror,mirror);
    if(s.hinge)gl.uniform2f(s.hinge,d?.hall?d.span*.5:0,d?.recess||0);
    if(s===snow||s===mesh&&buf===world){
      gl.uniform1i(s.shopCount,shopCount);
      gl.uniform4fv(s['shopPlanes[0]'],shopPlanes);
      gl.uniform4fv(s['shopBounds[0]'],shopBounds);
    }
    if(s===glass){
      gl.uniform1f(s.floors,room.floors||0);
      gl.uniform1i(s.currentFrame,filter?6:0);
      gl.uniform1i(s.sceneDepth,filter?8:0);
      gl.uniform1i(s.checkDepth,filter?1:0);
      gl.uniform1i(s.mirrorImage,5);
      gl.uniform1f(s.slideDoor,camera.doorSlide);
    }
    if(s===reflected)gl.uniform1f(s.backdropAlpha,buf===selfMesh?0:1);
    if(s===mesh){
      gl.uniform1i(s.animateWicks,camera.roomMotion&&camera.inside===d&&buf===room?.mesh?1:0);
      gl.uniform1i(s.mirrorImage,5);
      gl.uniform1i(s.bakedProps,propSheet?1:0);
      gl.uniform1f(s.interior,buf===room?.mesh?room.type:0);
      gl.uniform1f(s.cathedral,d?.kind==='church'?1:0);
      gl.uniform1f(s.porch,d?.kind==='church'?32.5:d?.kind==='clock'?19:0);
      gl.uniform1f(s.shellDepth,d&&buf===world?d.back+.68:0);
      gl.uniform1f(s.towerLayouts,buf===room?.mesh?room.tower?.layouts.length||0:0);
      if(buf===room?.mesh&&(storey||d.kind==='inn')){
        const slides=room.surface?.doors?.floors[storey?d.levels.indexOf(storey):0]?.slide;
        gl.uniform4f(s.roomSlides,slides?.[0]||0,slides?.[1]||0,slides?.[2]||0,slides?.[3]||0);
        if(!storey)gl.uniform4f(s.moreSlides,slides?.[4]||0,slides?.[5]||0,slides?.[6]||0,slides?.[7]||0);
      }
      const length=d?.hall?(d.kind==='church'?32:12):d?.back||12;
      gl.uniform1f(s.floorDepth,buf===room?.mesh?length/d.length:length);
      if(d&&buf===world){
        gl.uniform3fv(s.upperSide,upperSide);
        gl.uniform2f(s.opening,d.span*.5,d.top);
        gl.uniform4fv(s['panes[0]'],shopPanes);
        gl.uniform4fv(s['shopDoors[0]'],shopDoors);
      }
      gl.uniform1f(s.slideDoor,d&&buf===world?Math.max(.00001,camera.doorSlide):0);
    }
    if(s.portraits)gl.uniform1i(s.portraits,7);
    if(s.upstairs)gl.uniform1i(s.upstairs,6);
    if(s.pixel)gl.uniform2f(s.pixel,1/canvas.width,1/canvas.height);
    if(s===snow||s===resolveEdges)gl.uniform1i(s.sceneDepth,filter?8:0);
    if(s===snow)gl.uniform1i(s.checkDepth,filter?1:0);
    if(s===resolveEdges){
      gl.uniform1i(s.currentFrame,6);
      gl.uniform1i(s.previousFrame,7);
      gl.uniformMatrix3fv(s.oldView,false,oldEye?oldView:view);
      const prev=oldEye||camera;
      gl.uniform3f(s.delta,x-prev.x,y-prev.y,z-prev.z);
      gl.uniform1f(s.history,oldEye&&Math.hypot(x-prev.x,y-prev.y,z-prev.z)<1.8?1:0);
    }
    if(s===sparks){
      gl.uniform1i(s.indoors,camera.inside===d&&buf===room?.lights?1:0);
      if(reflecting)gl.uniform3f(s.clipPlane,mirror[0],mirror[1],mirror[2]-.14);
      else gl.uniform3f(s.clipPlane,0,0,1);
    }
    gl.uniform1f(s.density,settings.fog*175/(camera.visibility||105));
    gl.uniform1f(s.curb,settings.edge);
    gl.uniform1f(s.expanded,settings.id===1?1:0);
    gl.uniform3fv(s.haze,light.haze);
    gl.uniform3fv(s.zenith,light.sky);
    gl.uniform3fv(s.snowLight,light.ground);
    gl.uniform3fv(s.horizon,settings.horizon);
    gl.uniform3fv(s.tintColor,settings.tint);
    gl.uniform1f(s.ambient,settings.ambient);
    gl.uniform1f(s.mist,settings.mist);
    gl.uniform1f(s.seconds,time);
    gl.uniform1i(s.grain,0);gl.uniform1i(s.signs,1);gl.uniform1i(s.bounce,2);gl.uniform1i(s.firLeaf,3);
    gl.uniform1i(s.tracks,4);gl.uniform2fv(s.trailCenter,center);
    gl.uniform2fv(s.breeze,settings.wind);
    gl.bindBuffer(gl.ARRAY_BUFFER,buf.b);
    if(s.attributeScale)gl.uniform1f(s.attributeScale,buf.packed?1/4096:1);
    let offset=0;
    let used=0;
    for(const [name,count] of Object.entries(buf.layout)){
      const loc=s.attributes[name];
      const bit=1<<loc;
      if(!(enabledAttributes&bit))gl.enableVertexAttribArray(loc);
      used|=bit;
      const type=!buf.packed||name==='pos'?gl.FLOAT:name==='normal'?gl.BYTE:gl.SHORT;
      gl.vertexAttribPointer(loc,count,type,type===gl.BYTE,buf.stride*4,offset);
      offset+=type===gl.FLOAT?count*4:type===gl.BYTE?4:count*2;
    }
    let unused=enabledAttributes&~used;
    for(let loc=0;unused;loc++,unused>>>=1)if(unused&1)gl.disableVertexAttribArray(loc);
    enabledAttributes=used;
    if(buf.grid)drawSections(buf.grid,camera);
    else if(buf.furniture)drawFurniture(buf.furniture,camera,start,end,storey);
    else if(buf.groups)drawLights(buf.groups,camera);
    else gl.drawArrays(mode,start,end-start);
  }
  function render(camera,time,actors) {
    light=winterLight(settings,camera.x,camera.z);
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const quality=camera.quality||1;
    const pixels=camera.touch?1350000:2350000;
    const ratio=Math.min(devicePixelRatio,camera.touch?1.35:1.6,Math.sqrt(pixels/(w*h)))*quality;
    const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width; canvas.height=height;
      gl.viewport(0,0,width,height);
    }
    if(sceneWidth!==width||sceneHeight!==height)resizeTargets(width,height);
    sizeMirror(width,height,camera);
    zoomY=Math.min(1.88,1.42*width/height); zoomX=zoomY*height/width;
    const sy=Math.sin(camera.yaw),cy=Math.cos(camera.yaw);
    const sp=Math.sin(camera.pitch),cp=Math.cos(camera.pitch);
    // Keep the eye's small weight shifts out of collisions and network poses.
    // While looking towards the boots, lift the head clear of the collar.
    // Leave the body on its support and the skyward view at resting height.
    const chin=Number.isFinite(camera.lieYaw)?Math.min(1,Math.max(0,(1.32-camera.pitch)/.91))*
      Math.min(1,Math.max(0,(1.62+(camera.base||0)-camera.y)/.645)):0;
    const rise=(camera.bob||0)+(camera.breath||0)+chin*.255;
    if(Math.abs(rise)>.00001)camera={...camera,y:camera.y+rise};
    view.set([cy,-sy*sp,sy*cp, 0,cp,sp, sy,cy*sp,-cy*cp]);
    const fronts=visibleRooms(camera);
    room=fronts[0];
    if(camera.building!==room?.door)camera={...camera,building:room?.door,doorSlide:0};
    const eyes=fronts.map((r,i)=>i?{...camera,building:r.door,doorSlide:0}:camera);
    upload(moving,actors?.data);
    upload(movingLights,actors?.lights);
    // Opaque surfaces borrow the frame and history units until resolve.
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,upperSheet);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D,faces);
    function drawFloors(program,buf,mode,eye){
      const tower=room.tower;
      if(!tower){draw(program,buf,mode,eye,time);return}
      const field=program===mesh?'mesh':program===steam?'steam':'light';
      const lobbyOnly=program===mesh&&!room.floors&&eye.inside!==room.door;
      const first=lobbyOnly?tower.lobbyEnd:tower.common[field];
      if(first&&(program!==steam||!eye.level))
        draw(program,buf,mode,eye,time,program===mesh&&eye.y>7.6?tower.ground:0,first);
      if(!room.floors)return;
      // Keep the detailed lobby and occupied flats. Repeating the downloaded
      // sofas and kitchen fittings on every empty floor is wasteful outdoors.
      const street=eye.inside!==room.door&&room.surface&&previews.get(room.door);
      const simple=street?room.floors&~eye.occupiedFloors:0;
      if(!simple){drawUpper(program,buf,mode,eye,field,room.floors);return}
      const detail=room;
      if(room.floors&~simple)drawUpper(program,buf,mode,eye,field,room.floors&~simple);
      room=street;
      if(program===mesh){
        gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,room.art);
      }
      drawUpper(program,program===mesh?room.mesh:room.lights,mode,eye,field,simple);
      room=detail;
    }
    function drawUpper(program,buf,mode,eye,field,mask){
      const tower=room.tower;
      for(let i=1;i<tower.levels.length;i++){
        if(program===steam&&i!==eye.level)continue;
        const y=tower.levels[i];
        if(!(mask&(1<<(i-1))))continue;
        for(const range of [tower.common,tower.layouts[tower.byLevel[i]]]){
          const start=range[field],end=range[field+'End'];
          if(end>start)draw(program,buf,mode,eye,time,start,end,y);
        }
      }
    }
    function drawRoom(eye){
      if(propSheet){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,propSheet)}
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,room.art);
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,room.decor||ground);
      drawFloors(mesh,room.mesh,gl.TRIANGLES,eye);
      if(propSheet){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,imprint)}
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,ground);
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,image);
    }
    if(camera.inside)mirror.fill(0);
    else if(pickWindow(camera)){
      const virtual={...camera},axis=mirror[0]?'x':'z',column=mirror[0]?0:6;
      virtual[axis]=-2*mirror[2]*(mirror[0]||mirror[1])-camera[axis];
      for(let i=column;i<column+3;i++)view[i]*=-1;
      self.data.n=self.lights.n=0;
      const separation=Math.abs(mirror[0]*camera.x+mirror[1]*camera.z+mirror[2]);
      actors?.paintSelf?.(self,false,Math.max(2,separation*1.5));
      upload(selfMesh,self.data);
      reflecting=true;
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      gl.viewport(0,0,mirrorW,mirrorH);
      drawScene(virtual,time);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,width,height);
      reflecting=false;
      for(let i=column;i<column+3;i++)view[i]*=-1;
    }
    if(filter)gl.bindFramebuffer(gl.FRAMEBUFFER,sceneBuffer);
    drawScene(camera,time);
    if(actors?.paintSelf&&(actors.carrying?.()||camera.pitch<-.3||camera.seat!==undefined||camera.lieYaw!==undefined)){
      self.data.n=self.lights.n=0;
      actors.paintSelf(self,true);
      upload(selfMesh,self.data);
      draw(mesh,selfMesh,gl.TRIANGLES,camera,time);
    }
    for(const [i,item] of fronts.entries()){
      room=item;
      drawRoom(eyes[i]);
    }
    if(fronts.length){
      gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.ONE,gl.ONE);
      for(const [i,item] of fronts.entries()){
        room=item;
        drawFloors(sparks,room.lights,gl.POINTS,eyes[i]);
      }
      if(camera.roomMotion&&camera.inside===fronts[0].door&&fronts[0].steam){
        room=fronts[0];
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        drawFloors(steam,room.steam,gl.TRIANGLE_STRIP,eyes[0]);
      }
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    if(filter){
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D,screen[0]);
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D,screen[1]);
      gl.disable(gl.DEPTH_TEST);
      draw(resolveEdges,backdrop,gl.TRIANGLES,camera,time);
      gl.activeTexture(gl.TEXTURE7);
      gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,width,height);
      oldView.set(view);
      oldEye={x:camera.x,y:camera.y,z:camera.z};
    }
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    for(const [i,item] of fronts.entries()){
      room=item;
      draw(glass,item.glass,gl.TRIANGLES,eyes[i],time);
    }
    draw(snow,flakes,gl.POINTS,camera,time);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  function drawScene(camera,time){
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    draw(sky,backdrop,gl.TRIANGLES,camera,time);
    gl.enable(gl.DEPTH_TEST);
    const material=reflecting?reflected:mesh;
    draw(material,world,gl.TRIANGLES,camera,time);
    if(moving.count)draw(material,moving,gl.TRIANGLES,camera,time);
    if(reflecting&&selfMesh.count)draw(material,selfMesh,gl.TRIANGLES,camera,time);
    if(reflecting)gl.colorMask(true,true,true,false);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.ONE,gl.ONE);
    draw(sparks,lights,gl.POINTS,camera,time);
    if(movingLights.count)draw(sparks,movingLights,gl.POINTS,camera,time);
    if(reflecting)gl.colorMask(true,true,true,true);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  return {load,render,stamp,prepareRoom,recallRoom,stageRoom,hasPreview,frontLimit,
    indexed:!!gl.getExtension('OES_element_index_uint')};
}
