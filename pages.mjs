import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {join} from 'node:path';

// Only copy files used by the page. Local recordings and review boards stay local.
const out='dist/pages';
await mkdir(join(out,'music'),{recursive:true});
const html=await readFile('index.html','utf8');
const files=[...html.matchAll(/<script src="([\w-]+\.js)"><\/script>/g)].map(match=>match[1]);
files.push('face.bin','face.png','style.css','mobile.css','snow.svg','glass.jpg','clock.jpg','square.jpg',
  'music/silent.mp3','music/midnight.mp3','music/bells.mp3','music/bell.mp3','music/CREDITS.md');
for(const file of files)await copyFile(file,join(out,file));
const modules=[];
for(const file of ['bells.mjs','cocoa.mjs','solo.js']){
  modules.push((await readFile(file,'utf8')).replace('export function ','function '));
}
await writeFile(join(out,'solo.js'),modules.join('\n'));
await writeFile(join(out,'.nojekyll'),'');
await writeFile(join(out,'index.html'),html
  .replace('<html lang="zh-CN">','<html lang="zh-CN" data-static>')
  .replace('<script src="company.js">','<script src="solo.js"></script>\n  <script src="company.js">')
  .replace('街区小游戏</h3>','街区小游戏 · 单人版</h3>')
  .replace('　·　蓝点是朋友',''));
console.log('Static site ready in '+out);
