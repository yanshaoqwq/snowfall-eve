'use strict';

// Each worker handles one lane, either street previews or detailed interiors.
let interiors,active;
self.onmessage=async ({data:{scripts,source,door,preview,job}})=>{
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
    const assets=preview?null:await loadDecor(door.kind,signal);
    if(signal.aborted)return;
    const g=furnishRoom(door.id,door.kind,assets,door,preview);
    const {seats,beds,obstacles,bounds,type,tower}=g;
    const groups=roomGroups(g.data.array(),door);
    const mesh=packVertices(g.data.array()),lights=g.lights.array();
    const art=g.art.transferToImageBitmap(),decor=g.decor?.transferToImageBitmap();
    self.postMessage({job,model:{preview,seats,beds,obstacles,bounds,type,tower,mesh,groups,lights,art,decor}},
      [mesh.buffer,lights.buffer,art,...(decor?[decor]:[])]);
  }catch(error){
    if(!signal.aborted)self.postMessage({job,error:String(error)});
  }
};
