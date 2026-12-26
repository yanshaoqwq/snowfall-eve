// npm run bake:props [-- --models]     Node 22, millimetres, Y up.
// Displace a dense surface, bake its tangent normals and local occlusion,
// then discard it. The game needs only the two sheets in a single WebP.
import {mkdir,writeFile} from 'node:fs/promises';
import sharp from 'sharp';
import {propBorder,propTiles,turnDistances} from '../interiors.js';
import {sculpts} from './prop-sculpts.mjs';

const exportMeshes=process.argv.includes('--models');
function optionNumber(name,fallback){
  const i=process.argv.indexOf(name);
  if(i<0)return fallback;
  const value=Number(process.argv[i+1]);
  if(!Number.isFinite(value)||value<.5||value>4)
    throw Error(`${name} must be between 0.5 and 4`);
  return value;
}
// Keep the atlas bake dense. Review meshes use a separate, still-dense grid
// so the inspection page does not spend its memory budget on hidden samples.
const modelScale=optionNumber('--model-scale',1.25);
const folder='.art-review/baked26/sculpts';
if(exportMeshes)await mkdir(folder,{recursive:true});
const size=1024,ss=2,pad=propBorder;
const pixels=Buffer.alloc(size*size*6);
const byte=x=>Math.min(255,Math.max(0,Math.round(x)));
const tau=2*Math.PI;
let triangles=0;

// The meridian runs from the foot to the lip. Cubic Hermite interpolation
// smooths the same turning stations that determine the outline in game.
function meridian(stations,distances,v){
  const last=stations.length-1;
  let i=0;
  while(i<last-1&&distances[i+1]<1-v)i++;
  const span=distances[i+1]-distances[i],t=(1-v-distances[i])/span;
  const sample=k=>{
    const a=stations[i][k],b=stations[i+1][k];
    const m=i===0?b-a:(b-stations[i-1][k])*span/(distances[i+1]-distances[i-1]);
    const n=i+1===last?b-a:(stations[i+2][k]-a)*span/(distances[i+2]-distances[i]);
    return a+(b-a)*t*t*(3-2*t)+t*(1-t)*(m*(1-t)-n*t);
  };
  return [sample(0),sample(1)];
}

function sculpt(name,w,h,design,ink){
  const {width,height,section,carve}=design;
  const distances=section&&turnDistances(section,0,section.length-1);
  const mesh={name,w,h,xyz:new Float32Array(w*h*3),rgb:new Uint8Array(w*h*3),
    gloss:new Uint8Array(w*h),relief:new Float32Array(w*h),rows:[],circle:!!section};
  const {xyz,rgb,gloss,relief,rows}=mesh;
  for(let j=0;j<h;j++){
    const v=(j+.5)/h;
    let r=0,y=(.5-v)*height,nr=1,ny=0,dx=width/w,dy=height/h;
    if(section){
      [y,r]=meridian(section,distances,v);
      const [a,b]=meridian(section,distances,v-.5/h),[c,d]=meridian(section,distances,v+.5/h);
      dx=tau*r/w;dy=Math.hypot(a-c,b-d);
      nr=(a-c)/dy;ny=(d-b)/dy;
    }
    rows.push({nr,ny,dx,dy});
    for(let i=0;i<w;i++){
      const u=(i+.5)/w,k=j*w+i;
      const [z,color,shine]=carve(u,v,ink&&ink.subarray(k*4,k*4+4));
      if(!Number.isFinite(z+color[0]+color[1]+color[2]+shine))throw Error('Invalid surface '+name+' '+i+','+j);
      for(let c=0;c<3;c++)rgb[k*3+c]=byte(color[c]);
      gloss[k]=byte(shine*255);relief[k]=z;
      // Place the UV seam at the back of a turned piece.
      const angle=-tau*u;
      xyz[k*3]=section?(r+z*nr)*Math.sin(angle):(u-.5)*width;
      xyz[k*3+1]=y+ny*z;
      xyz[k*3+2]=section?-(r+z*nr)*Math.cos(angle):z;
    }
  }
  return mesh;
}

// Each sample takes the area-weighted normal of the four incident faces
// along the grid axes. Use one-sided differences at an open boundary.
function bake(mesh,rect){
  const {w,h,xyz,rgb,gloss,relief,rows,circle}=mesh;
  const [x,y,width,height]=rect,iw=w/ss,ih=h/ss;
  const filtered=new Float32Array(iw*ih*6);
  for(let j=0;j<h;j++){
    const {nr,ny,dx,dy}=rows[j];
    for(let i=0;i<w;i++){
      const p=j*w+i;
      const l=3*(i?p-1:circle?p+w-1:p),r=3*(i<w-1?p+1:circle?p-w+1:p);
      const t=3*(j?p-w:p),b=3*(j<h-1?p+w:p);
      const ax=xyz[r]-xyz[l],ay=xyz[r+1]-xyz[l+1],az=xyz[r+2]-xyz[l+2];
      const bx=xyz[b]-xyz[t],by=xyz[b+1]-xyz[t+1],bz=xyz[b+2]-xyz[t+2];
      const nx=by*az-bz*ay,ny3=bz*ax-bx*az,nz=bx*ay-by*ax;
      const len=Math.hypot(nx,ny3,nz);
      const a=-tau*(i+.5)/w,sn=Math.sin(a),cs=Math.cos(a);
      const u=circle?-(cs*nx+sn*nz):nx;
      const v=circle?(sn*nx-cs*nz)*ny-ny3*nr:-ny3;
      if(!(len>0))throw Error('Degenerate high mesh '+mesh.name);
      // Approximate horizon occlusion in the unwrapped tangent plane.
      // Opposite horizons cancel on a slope and meet inside a recess.
      const horizon=(step,limit,spacing,wrap)=>{
        let slope=-1;
        for(let d=1;d<=32;d*=2){
          if(!wrap&&d>limit)break;
          const q=p+step*d+(wrap&&d>limit?(step<0?w:-w):0);
          slope=Math.max(slope,(relief[q]-relief[p])/(d*spacing));
        }
        return slope/Math.sqrt(1+slope*slope);
      };
      const shade=Math.max(0,horizon(-1,i,dx,circle)+horizon(1,w-1-i,dx,circle))+
        Math.max(0,horizon(-w,j,dy,false)+horizon(w,h-1-j,dy,false));
      const ao=1-Math.min(.53,.22*shade),o=(Math.floor(j/ss)*iw+Math.floor(i/ss))*6;
      for(let c=0;c<3;c++)filtered[o+c]+=rgb[p*3+c]*ao;
      filtered[o+3]+=128+127*u/len;
      filtered[o+4]+=128+127*v/len;
      filtered[o+5]+=gloss[p]*(.6+.4*ao);
    }
  }
  // Extrude each island through its own mip gutter. A turned wall wraps
  // into the *opposite* gutter. Planar stamps clamp to their nearest edge.
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const ix=circle?(i-pad+iw)%iw:Math.min(iw-1,Math.max(0,i-pad));
    const iy=Math.min(ih-1,Math.max(0,j-pad)),o=(iy*iw+ix)*6;
    for(let c=0;c<6;c++){
      const index=((y+j+(c>=3?size:0))*size+x+i)*3+c%3;
      // Quantize after filtering. Preserve the exact neutral normal (128)
      // and keep colour and normals out of any lossy chroma subsampling.
      const step=c===5?8:4;
      pixels[index]=byte(Math.round(filtered[o+c]/(ss*ss*step))*step);
    }
  }
}

// Optional coloured PLY reliefs are inspection assets, never shipped.
async function exportPly({name,w,h,xyz,rgb,circle}){
  const faces=(circle?w:w-1)*(h-1)*2;
  const header=Buffer.from(`ply
format binary_little_endian 1.0
comment Y up, metres
comment grid ${w} ${h}
comment model-scale ${modelScale}
element vertex ${w*h}
property float x
property float y
property float z
property uchar red
property uchar green
property uchar blue
element face ${faces}
property list uchar int vertex_indices
end_header
`);
  const data=Buffer.alloc(w*h*15+faces*13);
  let p=0;
  for(let k=0;k<w*h;k++){
    for(let i=0;i<3;i++)p=data.writeFloatLE(xyz[3*k+i]*.001,p);
    for(let i=0;i<3;i++)data[p++]=rgb[3*k+i];
  }
  function face(a,b,c){
    data[p++]=3;
    for(const v of [a,b,c])p=data.writeInt32LE(v,p);
  }
  for(let j=0;j<h-1;j++)for(let i=0;i<(circle?w:w-1);i++){
    const a=j*w+i,b=j*w+(i+1)%w;
    face(a,a+w,b);face(b,a+w,b+w);
  }
  await writeFile(folder+'/'+name+'.ply',Buffer.concat([header,data]));
}

for(const [name,rect] of Object.entries(propTiles)){
  const texW=ss*(rect[2]-2*pad),texH=ss*(rect[3]-2*pad),design=sculpts[name];
  const ink=design.svg&&await sharp(Buffer.from(design.svg)).resize(texW,texH,{fit:'fill'}).ensureAlpha().raw().toBuffer();
  const mesh=sculpt(name,texW,texH,design,ink);
  bake(mesh,rect);
  if(exportMeshes){
    const modelW=Math.max(8,Math.round((rect[2]-2*pad)*modelScale));
    const modelH=Math.max(8,Math.round((rect[3]-2*pad)*modelScale));
    const modelInk=design.svg&&await sharp(Buffer.from(design.svg)).resize(modelW,modelH,{fit:'fill'}).ensureAlpha().raw().toBuffer();
    const model=sculpt(name,modelW,modelH,design,modelInk);
    triangles+=2*(model.circle?modelW:modelW-1)*(modelH-1);
    await exportPly(model);
  }
}
const out=await sharp(pixels,{raw:{width:size,height:2*size,channels:3}})
  .webp({lossless:true,effort:5}).toFile('decor/props.webp');
console.log(Object.keys(propTiles).length+' islands, '+triangles+' high-poly triangles, '+out.size+' bytes');
