import test from 'node:test';
import assert from 'node:assert/strict';
import winterJournal from './album.js';
const {captureCanvas,winterRoute,photoDirections}=winterJournal;

const views=Object.fromEntries(['clock','glass','park','harbour','chapel','stalls','north','arcade','cottages'].map((id,i)=>[id,[i*30,0,0,.2]]));
const routeViews={...views,tree:[11.9,-18,0,.06],bakery:[41.85,-19.62,0,0],lounge:[-25.2,-63.2125,-Math.PI/2,0]};

test('the four-stop short walk uses customer and door-side anchors',()=>{
  const stops=winterRoute(routeViews);
  assert.deepEqual(stops.map(p=>p.name),['平安树','面包摊小铺','4号街角咖啡馆','玻璃街 B 机位']);
  assert.deepEqual(stops.map(p=>[p.x,p.z]),[[11.9,-18],[41.85,-19.62],[-25.2,-63.2125],[30,0]]);
  assert.deepEqual(stops.map(p=>p.kind),['pickup','shop','shop','photo']);
  assert.deepEqual(stops.map(p=>p.landing),['customer','door','door','view']);
  assert.ok(stops.every(p=>p.radius>0));
});

test('photoDirections can guide each consecutive short-walk leg',()=>{
  const stops=winterRoute(routeViews),navigate=photoDirections({maxX:206,far:-272,front:192},[],(p,dx,dz)=>{
    p.x+=dx;p.z+=dz;
  });
  let from=stops[0],total=0;
  for(const goal of stops.slice(1)){
    const route=navigate(from,goal);
    assert.ok(route.length>0);
    const last=route.at(-1);
    assert.deepEqual([last.x,last.z],[goal.x,goal.z]);
    for(const point of route)total+=Math.hypot(point.x-from.x,point.z-from.z),from=point;
  }
  assert.ok(total>100);
});

test('captureCanvas scales a wide frame and reports an unavailable readback context',()=>{
  const frame={width:1200,height:600},draw=[];
  const copy={width:0,height:0,getContext(){return {drawImage(...args){draw.push(args)}}},
    toDataURL(type,quality){assert.equal(type,'image/jpeg');assert.equal(quality,.86);return 'data:image/jpeg;base64,YQ=='}};
  const doc={createElement(tag){assert.equal(tag,'canvas');return copy}};
  assert.equal(captureCanvas(frame,doc),'data:image/jpeg;base64,YQ==');
  assert.deepEqual([copy.width,copy.height], [900,450]);
  assert.deepEqual(draw,[[frame,0,0,900,450]]);
  assert.throws(()=>captureCanvas(frame,{createElement:()=>({getContext:()=>null})}),/2d canvas unavailable/);
});

test('original album keys survive the three new walks and all nine shots reload',()=>{
  const src='data:image/jpeg;base64,YQ==',data=new Map();
  const store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  for(const id of Object.keys(views).slice(0,6))data.set('eve.walk.'+id,JSON.stringify({time:123,src}));
  const book=winterJournal(views,store);
  assert.equal(book.places.map(p=>p.letter).join(''),'ABCDEFGHI');
  assert.equal(book.total,6);
  for(const p of book.places.slice(6)){
    assert.equal(book.nearest(p),p);
    assert.ok(book.facing(p,p));
    assert.ok(book.collect(p,src));
  }
  assert.equal(winterJournal(views,store).total,9);
});

test('journal remembers shots and walking distance without drawing a line across a reset',()=>{
  const data=new Map(),storage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)};
  const book=winterJournal(views,storage),cam={x:30,z:1,yaw:2*Math.PI,pitch:.2};
  const p=book.nearest(cam);
  assert.equal(p.letter,'B');assert.ok(book.facing(cam,p));
  assert.equal(book.nearest({...cam,inside:true}),undefined);
  assert.equal(book.facing({...cam,yaw:Math.PI},p),false);
  book.step(1,0,1);book.step(3,0,1);book.breakPath();book.step(4,0,.5);book.flush();
  book.collect(p,'data:image/jpeg;base64,YQ==');
  const next=winterJournal(views,storage);
  assert.equal(next.total,1);assert.equal(next.meters,2);
  assert.deepEqual(next.path.map(p=>p[2]),[0,1,0]);
});

test('a visitor can download the first photo even if local storage is disabled',()=>{
  const book=winterJournal(views);
  assert.equal(book.collect(book.places[0],'data:image/jpeg;base64,YQ=='),false);
  assert.equal(book.total,1);
});

test('walking, turning or opening a panel interrupts automatic capture',()=>{
  const book=winterJournal(views),p=book.places[1],cam={x:30,y:1.62,z:1,yaw:0,pitch:.2};
  for(let i=0;i<120;i++){
    cam.x+=.004;
    assert.equal(book.ready(cam,p,1/120),false);
  }
  cam.yaw=.09;assert.equal(book.ready(cam,p,.1),false);
  assert.equal(book.ready(cam,p,.54),false);
  book.ready(cam,null,.1);
  book.ready(cam,p,.1);assert.equal(book.ready(cam,p,.54),false);
  assert.equal(book.ready(cam,p,.02),true);
  book.collect(p,'data:image/jpeg;base64,YQ==');assert.equal(book.ready(cam,p,.08),false);
});

test('when a retake exceeds quota, the new shot can still be downloaded and the previous disk copy survives',()=>{
  const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const book=winterJournal(views,store),p=book.places[1],src='data:image/jpeg;base64,YQ==';
  assert.ok(book.collect(p,src));store.setItem=()=>{throw Error('quota')};
  assert.equal(book.collect(p,'retake'),false);assert.equal(p.photo.src,'retake');
  assert.equal(book.available,false);assert.equal(winterJournal(views,store).places[1].photo.src,src);
});
