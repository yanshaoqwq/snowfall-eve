// Usage: npm run bake:winter. Work in millimetres on the flat garment
// patterns, before sewing and posing. A relief mesh at double resolution
// supplies tangent normals and short-range horizon occlusion for each cut.
import sharp from 'sharp';

const size=1024,ss=2,atlas=Buffer.alloc(size*size*3);
const clamp=x=>Math.min(1,Math.max(0,x)),byte=x=>Math.round(255*clamp(x));
const hill=x=>Math.exp(-x*x);
const tau=2*Math.PI;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
function seam(d,t){
  if(Math.abs(d)>18)return 0;
  const welt=hill((Math.abs(d)-4)/3.6);
  return 1.04*welt-1.28*hill(d/2.9)+.49*hill((d-5)/1.45)*Math.cos(t*.93);
}
function crease(d,width){
  return .53*hill((d/width-1.33)*.83)-hill(d/width);
}
function coat(u,v){
  const y=540+900*v,back=u>.5;
  const x=(u-(back?.75:.25))*1170,a=Math.abs(x),lean=x<0?1:-1;
  const side=a/292.5;
  const waist=y-1030,tail=smooth(-waist/330);
  const dart=105+48*smooth((y-1110)/224)+12*tail;
  const tension=hill((a-182)/122);
  let h=seam(a-dart,y)*.83+seam(292.5-a,y)+seam(x,y)*(back?.74:1.29);
  if(back){
    h+=seam(y-1298-.00087*x*x,x);
    h+=2.7*crease(a-38+(y-1130)*.174,13)*hill((y-1170)/113);
    h+=seam(a-17,y)*smooth((910-y)/116);
  }else{
    h+=seam(x-17,y)*.73;
    h-=2.4*hill((a-23)/19)*hill(Math.sin((y-1125)*Math.PI/96)*3.1);
  }
  // Side tension pulls in towards the belt. Wrinkles taper before the
  // middle of each panel, broadening below it under the weight of wool.
  h+=tension*(3.2*crease(waist-38-.255*(a-190)+lean*9,10)
    +2.6*crease(waist-71+.23*(a-190),9)+2.1*crease(waist+42-.19*(a-155),10));
  h+=3.3*crease(y-1190-.51*(a-173)-lean*10,13)*hill((a-205)/57);
  h+=3.7*crease(y-1156-.28*(a-182),9)*hill((a-244)/49);
  h+=tail*(2.4*Math.cos(12*tau*u+.006*y)+2.2*crease(a-137-24*tail,12));
  h+=1.8*hill(waist/79)*Math.cos(19*tau*u+side+waist*.033);
  return h;
}
function sleeve(u,v){
  const a=tau*u,t=1.75*v,y=463*v,side=Math.sin(a);
  const bend=y-263+17*Math.sin(2*a+.39)+11*side;
  const gather=y-422+7*Math.cos(3*a);
  return seam(440*(u-.54+.023*Math.sin(v*4)),y)*.76+
    seam(y-52-31*Math.cos(a),440*u)*smooth((y+4)/25)+
    (3.7*crease(bend+33,9)+4*crease(bend-5,11)+2.4*crease(bend-31,8))*(.71+.38*side)+
    3.6*crease(gather+11,8)+1.7*crease(gather-9,6)+
    (1.4+1.1*Math.sin(a*3))*Math.sin(7*a+t*3)*hill((t-1.62)*5);
}
function cape(u,v){
  const x=u*804,y=v*320,fall=1-v;
  return seam(x-29,y)+seam(x-379-34*v,y)*.87+seam(y-65,x)*.68+
    fall*(4.2*crease(x-207-74*v,17)+3.5*crease(x-479+31*v,14)+2.8*Math.sin(31*u+v*1.6))
    +2.6*crease(y-153+Math.sin(u*6)*31,12)*hill((u-.53)*5);
}
function glove(u,v){
  const x=u*285,y=v*173;
  const border=Math.abs(x-142.5)-71.25;
  const chevron=Math.abs(x-142.5)*.6+y;
  return seam(border,y)*.64+seam(y-48,x)*.55+
    (hill((chevron-104)/2.8)+hill((chevron-119)/2.8))*hill((x-142.5)/41)*1.43+
    .29*Math.sin(43*tau*u+1.27*Math.sin(y*.8))+.52*Math.cos(10*tau*u)*hill((y-117)/36);
}
function boot(u,v){
  const x=u*390,y=v*240;
  return seam(Math.abs(x-195)-97,y)*.96+seam(y-166-7*Math.sin(u*tau),x)*.7+
    2.8*crease(y-49+15*Math.sin(u*tau*2),8)+1.9*crease(y-75+13*Math.cos(u*tau*2),6);
}
function skirt(u,v){
  const phase=16*tau*u+.33*Math.sin(u*tau*4),x=u*1440;
  return seam(406*v-349,x)*.69+(.74+.26*v)*(3.2*Math.cos(phase)-
    2.71*hill(Math.cos(.5*phase)*3.6)+.6*Math.sin(phase*3+.71*v));
}

let triangles=0;
function bake(x0,y0,width,height,length,rise,sculpt){
  const pad=5,W=(width-pad*2)*ss,H=(height-pad*2)*ss;
  const dx=length/(W-1),dy=rise/(H-1);
  const z=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    z[y*W+x]=sculpt(x/(W-1),y/(H-1));
  }
  triangles+=2*(W-1)*(H-1);
  // Central differences average the incident triangle normals. For each
  // direction find the highest occluding edge in the local tangent plane.
  const rays=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]].map(([x,y])=>{
    const len=Math.hypot(x*dx,y*dy);
    return {x,y,len,delta:x+W*y};
  });
  const sums=new Float32Array(width*height*3);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x;
    const sx=(z[i+(x<W-1?1:0)]-z[i-(x>0?1:0)])/(2*dx);
    const sy=(z[i+(y<H-1?W:0)]-z[i-(y>0?W:0)])/(2*dy);
    const inv=1/Math.sqrt(1+sx*sx+sy*sy);
    let occ=0;
    for(const ray of rays){
      const base=sx*ray.x*dx+sy*ray.y*dy;
      let slope=0;
      for(let s=2;s<=32;s*=2){
        const px=x+s*ray.x,py=y+s*ray.y;
        if(px<0||px>=W||py<0||py>=H)break;
        const delta=(z[i+s*ray.delta]-z[i])/s;
        slope=Math.max(slope,(delta-.6*base)/ray.len);
      }
      occ+=slope/Math.sqrt(1+slope*slope);
    }
    const k=((pad+Math.floor(y/ss))*width+pad+Math.floor(x/ss))*3;
    sums[k]+=.5-.5*sx*inv;
    sums[k+1]+=.5-.5*sy*inv;
    sums[k+2]+=clamp(1-.19*occ);
  }
  // Extend the edges into the gutter before generating mipmaps.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=((y0+y)*size+x0+x)*3;
    const j=(Math.max(pad,Math.min(height-pad-1,y))*width+Math.max(pad,Math.min(width-pad-1,x)))*3;
    for(let c=0;c<3;c++)atlas[i+c]=byte(sums[j+c]/(ss*ss));
  }
}
bake(0,0,1024,512,1170,900,coat);
bake(0,512,256,512,440,463,sleeve);
bake(256,512,512,256,804,320,cape);
bake(768,512,256,256,285,173,glove);
bake(256,768,256,256,390,240,boot);
bake(512,768,512,256,1440,406,skirt);
const info=await sharp(atlas,{raw:{width:size,height:size,channels:3}})
  .webp({lossless:true,effort:5}).toFile('decor/winter-cloth.webp');
console.log(triangles+' triangles baked to '+info.size+' bytes');
