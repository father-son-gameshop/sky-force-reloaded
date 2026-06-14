// 2D game coords (px, origin top-left, +y down) → Three.js world (XZ plane, Y=0)
const WORLD_W = 20;   // world units wide (tune to taste)
const WORLD_D = 36;   // world units deep (tall)

function toWorld(x2d, y2d, canvasW, canvasH) {
  return {
    x: (x2d / canvasW - 0.5) * WORLD_W,
    y: 0,
    z: (y2d / canvasH - 0.5) * WORLD_D,
  };
}

function toWorldVec(x2d, y2d, canvasW, canvasH) {
  const w = toWorld(x2d, y2d, canvasW, canvasH);
  return new THREE.Vector3(w.x, w.y, w.z);
}
