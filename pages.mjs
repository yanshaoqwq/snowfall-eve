import {mkdir,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

// Only the designated gift track is eligible for publication.
const out='dist/pages';
await mkdir(join(out,'decor'),{recursive:true});
await mkdir(join(out,'music'),{recursive:true});
const html=await readFile('index.html','utf8');
const files=[...html.matchAll(/<script src="([\w-]+\.js)"><\/script>/g)].map(match=>match[1]);
files.push('interiors.js','room-worker.js','voice-input.js','face.bin','face.png','style.css','mobile.css','snow.svg','glass.jpg','clock.jpg','square.jpg',
  'music/silent.mp3','music/midnight.mp3','music/bells.mp3','music/bell.mp3','music/footfalls.mp3','music/embers.mp3',
  ...['sofa','chair','arm','bed','book','day','settee','table','dining','rock'].flatMap(key=>['decor/'+key+'.jpg','decor/'+key+'.bin']),'music/CREDITS.md');
files.push('postcard.jpg');
for(const file of files)await copyFile(file,join(out,file));
const gift=join(out,'music/gift.mp3');
let hasGift=true;
try{
  await copyFile('SMEE,SONO MAKERS - 星座の見分け方は.mp3',gift);
}catch(error){
  if(error.code!=='ENOENT')throw error;
  await rm(gift,{force:true});
  hasGift=false;
}
const modules=[];
for(const file of ['bells.mjs','cocoa.mjs','solo.js']){
  modules.push((await readFile(file,'utf8')).replace('export function ','function '));
}
await writeFile(join(out,'solo.js'),modules.join('\n'));
await writeFile(join(out,'.nojekyll'),'');
const assets=new Map();
for(const name of [...files.filter(name=>name!=='main.js'),'solo.js','main.js']){
  if(!/\.(js|css)$/.test(name))continue;
  if(name==='main.js'){
    const source=await readFile(join(out,name),'utf8');
    await writeFile(join(out,name),source.replaceAll("'./interiors.js'","'./interiors.js?v="+assets.get('interiors.js')+"'")
      .replace("'./room-worker.js'","'./room-worker.js?v="+assets.get('room-worker.js')+"'")
      .replace('nearbyVoice(camera,flash)',"nearbyVoice(camera,flash,'./voice-input.js?v="+assets.get('voice-input.js')+"')"));
  }
  assets.set(name,createHash('sha256').update(await readFile(join(out,name))).digest('hex').slice(0,12));
}
await writeFile(join(out,'index.html'),html
  .replace('<html lang="zh-CN">','<html lang="zh-CN" data-static'+(hasGift?' data-gift':'')+'>')
  .replace('<script src="company.js">','<script src="solo.js"></script>\n  <script src="company.js">')
  .replace(/(src|href)="([\w-]+\.(?:css|js))"/g,(attr,key,file)=>assets.has(file)?key+'="'+file+'?v='+assets.get(file)+'"':attr));
console.log('Static site ready in '+out);
