import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createReadStream, statSync, existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shareTown } from './visitors.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const port = Number(process.env.PORT || 4173);
const gift = resolve(root, 'SMEE,SONO MAKERS - 星座の見分け方は.mp3');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};
const publicFiles = new Set([
  'winter.css','decor/winter-cloth.webp','decor/wreath.svg','decor/fir.svg','decor/ribbon.svg','decor/powder.svg',
  'decor/stitches.svg','decor/village.svg','decor/felt.svg',
  'index.html', 'style.css', 'main.js', 'town.js', 'architecture.js', 'postcard.jpg',
  'geometry.js', 'renderer.js', 'textures.js', 'snow.svg', 'clock.jpg',
  'glass.jpg', 'square.jpg', 'references.html', 'references.jpg', 'festival.js','music.js','decor/props.webp',
  'music/silent.mp3', 'music/midnight.mp3', 'music/bells.mp3','music/bell.mp3','music/footfalls.mp3','music/embers.mp3',
  ...['sofa','chair','arm','bed','book','day','settee','table','dining','rock'].flatMap(key=>['decor/'+key+'.jpg','decor/'+key+'.bin']),
  'districts.js','collision.js','snowplay.js','activities.js','company.js','map.js','voice.js','voice-input.js',
  'bells.js','cocoa.js','settings.js','frost.js','relay.js','starwalk.js','eve.js','buddies.js','postboxes.js','mail.js','album.js',
  'interiors.js','room-worker.js','portraits.js','face.bin','face.png','character.js','wardrobe.js','mobile.js','mobile.css',
]);

function music(request,response,path){
  const size=statSync(path).size;
  const range=/^bytes=(\d+)-(\d*)$/.exec(request.headers.range||'');
  const start=range?Number(range[1]):0;
  const end=range?.[2]?Math.min(Number(range[2]),size-1):size-1;
  if(start>end)return response.writeHead(416,{'Content-Range':`bytes */${size}`}).end();
  if(range)response.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);
  response.writeHead(range?206:200,{'Content-Type':'audio/mpeg','Accept-Ranges':'bytes',
    'Content-Length':end-start+1,'Cache-Control':'public, max-age=86400'});
  if(request.method==='HEAD')return response.end();
  const stream=createReadStream(path,{start,end});
  response.on('close',()=>stream.destroy());
  stream.on('error',()=>response.destroy());
  stream.pipe(response);
}

const server=http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(url.pathname);
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if(relative==='music/gift.mp3'){
      if(!existsSync(gift))return response.writeHead(204,{'Cache-Control':'no-store'}).end();
      return music(request,response,gift);
    }
    if (!publicFiles.has(relative)) {
      response.writeHead(404).end('Not found');
      return;
    }
    const target = resolve(root, relative);
    if(extname(target)==='.mp3')return music(request,response,target);
    const body = await readFile(target);
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(target)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    response.end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  }
});
shareTown(server,{roomSize:Number(process.env.ROOM_SIZE||24)});
const host=process.env.HOST||'127.0.0.1';
server.listen(port,host,()=>{
  process.stdout.write(`Snowfall Eve: http://${host}:${server.address().port}\n`);
});
