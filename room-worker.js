'use strict';

// Build one room at a time. Transfer vertices and finished atlases so walking
// and mouse input never have to wait for furniture decoding or canvas work.
let interiors,active;
self.onmessage=async ({data:{scripts,source,door,job}})=>{
  active?.abort();
  if(!door)return;
  active=new AbortController();
  const {signal}=active;
  try{
    if(!interiors){
      importScripts(...scripts);
      interiors=import(source);
    }
    const {furnishRoom,loadDecor}=await interiors;
    const assets=await loadDecor(door.kind,signal);
    if(signal.aborted)return;
    const g=furnishRoom(door.id,door.kind,assets,door);
    const {seats,beds,obstacles,bounds,type,tower}=g;
    const groups=roomGroups(g.data.array(),door);
    const mesh=packVertices(g.data.array()),lights=g.lights.array();
    const art=g.art.transferToImageBitmap(),decor=g.decor.transferToImageBitmap();
    self.postMessage({job,model:{seats,beds,obstacles,bounds,type,tower,mesh,groups,lights,art,decor}},
      [mesh.buffer,lights.buffer,art,decor]);
  }catch(error){
    if(!signal.aborted)self.postMessage({job,error:String(error)});
  }
};
