const SpriteCache = {};

function makeCircleTexture(color, radius, glow) {
  if (radius === undefined) radius = 32;
  if (glow === undefined) glow = false;
  const key = color + '-' + radius + '-' + glow;
  if (SpriteCache[key]) return SpriteCache[key];
  const size = radius * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (glow) {
    const grad = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.beginPath();
    ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  SpriteCache[key] = tex;
  return tex;
}

function makeSprite(color, scale, glow) {
  if (scale === undefined) scale = 1;
  if (glow === undefined) glow = false;
  const mat = new THREE.SpriteMaterial({
    map: makeCircleTexture(color, 32, glow),
    transparent: true,
    depthWrite: false,
    blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

// Player ship — assembled 3D primitives
function makePlayerMesh() {
  const group = new THREE.Group();

  // Fuselage
  const fuselageGeo = new THREE.BoxGeometry(0.6, 0.2, 1.4);
  const fuselageMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
  const fuselage = new THREE.Mesh(fuselageGeo, fuselageMat);
  group.add(fuselage);

  // Wings
  const wingGeo = new THREE.BoxGeometry(2.2, 0.08, 0.7);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, metalness: 0.5, roughness: 0.5 });
  const wings = new THREE.Mesh(wingGeo, wingMat);
  wings.position.z = 0.1;
  group.add(wings);

  // Cockpit
  const cockpitGeo = new THREE.BoxGeometry(0.35, 0.25, 0.4);
  const cockpitMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.4 });
  const cockpit = new THREE.Mesh(cockpitGeo, cockpitMat);
  cockpit.position.z = -0.35;
  cockpit.position.y = 0.15;
  group.add(cockpit);

  // Exhaust glow (rear of ship — local +Z before yaw flip)
  const exhaustMat = new THREE.SpriteMaterial({ color: 0xff7700, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending });
  const exhaust = new THREE.Sprite(exhaustMat);
  exhaust.scale.set(0.5, 1.2, 1);
  exhaust.position.z = 0.85;
  exhaust.name = 'exhaust';
  group.add(exhaust);

  // Nose must point toward +world Z (= +y on screen = toward ground targets).
  // Default mesh has cockpit at -local Z (up-screen); flip yaw so fire direction matches visuals.
  group.rotation.y = Math.PI;
  group.rotation.x = 0.12;

  return group;
}

// Enemy sprite
function makeEnemySprite(type) {
  if (type === undefined) type = 'default';
  const colors = { default: '#ef4444', fast: '#f97316', heavy: '#a855f7', turret: '#64748b', scout: '#fb923c', fighter: '#a855f7', tank: '#ef4444', diver: '#06b6d4' };
  const color = colors[type] || colors.default;
  return makeSprite(color, 2.5, false);
}

// Bullet sprite (player bullets: cyan glow; enemy: red glow)
function makeBulletSprite(isPlayer) {
  if (isPlayer === undefined) isPlayer = true;
  return makeSprite(isPlayer ? '#38bdf8' : '#f87171', 0.6, true);
}

// Powerup / star
function makeStarSprite() { return makeSprite('#fde047', 0.9, true); }
function makePowerupSprite() { return makeSprite('#4ade80', 1.0, true); }

// Explosion — short-lived Points cloud
function makeExplosionMesh(color, count) {
  if (color === undefined) color = 0xff6600;
  if (count === undefined) count = 30;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = 0; positions[i * 3 + 1] = 0; positions[i * 3 + 2] = 0;
    velocities.push([(Math.random() - 0.5) * 0.15, (Math.random()) * 0.08, (Math.random() - 0.5) * 0.15]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: color, size: 0.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  points.userData.velocities = velocities;
  points.userData.life = 1.0;
  return points;
}
