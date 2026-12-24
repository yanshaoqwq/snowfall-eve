import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

// These tests inspect geometry and collision bounds without a browser canvas.
const drawingContext = {
  canvas: { width: 2048, height: 2048 },
  scale() {}, translate() {}, fillRect() {}, save() {}, restore() {}, rotate() {},
  beginPath() {}, ellipse() {}, fill() {},
  createRadialGradient() { return { addColorStop() {} }; },
};
const context = createContext({ testSurface: () => drawingContext });
for (const file of ['renderer.js', 'geometry.js', 'textures.js', 'architecture.js', 'town.js', 'festival.js','districts.js']) {
  runInContext(readFileSync(new URL(file, import.meta.url), 'utf8'), context, { filename: file });
}
runInContext('surface = testSurface', context);

function checkAvenuePaths(scene,world) {
  const {market,church,cafe,fire,bells,cocoa,park,arcade,cottages}=scene.views;
  const walks=[
    [scene.start,[0,0],church,[0,-147]],
    [scene.start,[market[0],0],market,[market[0],-54],[0,-54],church],
    [scene.start,[0,0],[0,-17],cafe,fire],
    [market,[market[0],bells[1]],bells],
    [[0,cocoa[1]],cocoa],
    [[-119,park[1]],park],
    [[119,arcade[1]],arcade],
    [[0,108],cottages],
    [[0,0],[-119,0],scene.views.clock],
    [[0,0],[119,0],scene.views.crossing],
  ];
  for (const route of walks) {
    for(let i=1;i<route.length;i++){
      const [x,z]=route[i-1], [endX,endZ]=route[i];
      const steps=Math.ceil(Math.hypot(endX-x,endZ-z)/.15);
      for(let j=0;j<=steps;j++){
        const u=x+(endX-x)*j/steps,v=z+(endZ-z)*j/steps;
        assert.ok(!world.obstacles.some(([l,k,r,f])=>u>l&&u<r&&v>k&&v<f),
          `Avenue blocked at (${u}, ${v})`);
      }
    }
  }
}

function checkStreetNetwork(scene,world) {
  for(const [name,pose] of Object.entries(scene.views)){
    const [x,z]=pose;
    assert.ok(pose.length===4&&pose.every(Number.isFinite),name+' has an invalid camera pose');
    assert.ok(Math.abs(x)<scene.maxX&&z>scene.far&&z<scene.front,name+' is outside the map');
    assert.ok(!world.obstacles.some(([l,k,r,f])=>x>l&&x<r&&z>k&&z<f),name+' is blocked');
  }
  // Check the full width between junctions so a narrow pole between two
  // samples cannot silently block a route. The centre lane ends at church.
  function clearLane(l,k,r,f){
    assert.ok(l>=-scene.maxX&&r<=scene.maxX&&k>=scene.far&&f<=scene.front);
    const obstacle=world.obstacles.find(([a,b,c,d])=>a<r&&b<f&&c>l&&d>k);
    assert.equal(obstacle,undefined,`Street [${l},${k},${r},${f}] obstructed by ${obstacle}`);
  }
  for(const x of [-119,0,119])clearLane(x-3,x===0?-143:-186,x+3,182);
  for(const z of [-104,0,108])clearLane(-196,z-3,196,z+3);
}

for (const id of [0, 1, 2]) {
  test(`scene ${id + 1} generates valid meshes and has a walkable spawn`, async t => {
    const { scene, world } = runInContext(`({scene:scenes[${id}],world:makeTown(scenes[${id}])})`, context);
    assert.ok(world.data.n > 0 && world.data.n % 36 === 0);
    assert.ok(world.data.array().every(Number.isFinite));
    assert.ok(world.lights.array().every(Number.isFinite));
    assert.equal(world.flakes.n, 5 * scene.count);
    assert.ok(world.seats.length>=4);
    for(const [i,seat] of world.seats.entries()){
      assert.equal(seat.id,i);
      assert.ok(Number.isFinite(seat.yaw)&&Number.isFinite(seat.x)&&Number.isFinite(seat.z));
    }
    const [x, z] = scene.start;
    assert.ok(Math.abs(x) < scene.edge && z < scene.front);
    assert.ok(scene.sidewalk >= 11 && scene.cross >= 13);
    assert.ok(!world.obstacles.some(([l,k,r,f]) => x > l && x < r && z > k && z < f));
    assert.ok(world.obstacles.some(([l,k,r,f]) => r-l>14 && Math.abs((l+r)/2)<20 && k<-126 && f>scene.far));
    if(id===1){
      await t.test('all glass district views and six through streets are clear',()=>checkStreetNetwork(scene,world));
      await t.test('landmarks and activities connect to the street network',()=>checkAvenuePaths(scene,world));
    }
  });
}

test('changing the atmosphere leaves the district mesh intact', () => {
  const [first, relit] = runInContext('[makeTown(scenes[0]), makeTown({...districts[0],...looks[1]})]', context);
  assert.equal(first.data.n, relit.data.n);
  const relitMesh = relit.data.array();
  assert.ok(first.data.array().every((value, i) => relitMesh[i] === value));
  assert.equal(JSON.stringify(first.obstacles), JSON.stringify(relit.obstacles));
  assert.notEqual(first.flakes.n, relit.flakes.n);
});
