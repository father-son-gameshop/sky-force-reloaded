class Renderer3D {
  constructor(gameCanvas) {
    this.gameCanvas = gameCanvas;
    this.W = gameCanvas.width;
    this.H = gameCanvas.height;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a1a);
    this.scene.fog = new THREE.Fog(0x0a0a1a, 30, 120);

    // Camera
    this.camera = new THREE.PerspectiveCamera(65, this.W / this.H, 0.1, 500);
    this.camera.position.set(0, 22, 32);
    this.camera.lookAt(0, 0, 5);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.W, this.H);
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    // Insert canvas behind game-canvas
    const container = document.createElement('div');
    container.id = 'three-canvas-container';
    gameCanvas.parentElement.appendChild(container);
    container.appendChild(this.renderer.domElement);

    // Lights
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(5, 20, -10);
    this.scene.add(sun);
    this.scene.add(new THREE.AmbientLight(0x334155, 1.2));

    // Post-processing
    this.composer = new THREE.EffectComposer(this.renderer);
    this.composer.addPass(new THREE.RenderPass(this.scene, this.camera));
    const bloom = new THREE.UnrealBloomPass(
      new THREE.Vector2(this.W, this.H), 1.3, 0.4, 0.85
    );
    this.composer.addPass(bloom);

    // Background elements
    this._buildBackground();

    // Player mesh — scaled up so it's visible at close camera distance
    this.playerMesh = makePlayerMesh();
    this.playerMesh.scale.set(3.0, 3.0, 3.0);
    this.scene.add(this.playerMesh);

    this.entityMap = new Map();   // id → {obj, type}
    this.explosions = [];          // { points, light, life, velocities }[]

    // Exhaust trail (initialized lazily on first sync)
    this.exhaustTrail = null;
    this._exhaustBuf = null;
    this._exhaustHead = 0;

    // Resize
    window.addEventListener('resize', () => this._onResize());
  }

  _buildBackground() {
    // ── Deep space skybox quad ──────────────────────────────────────────────
    // A large plane far behind everything painted with a vertical gradient.
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4; skyCanvas.height = 256;
    const skyCtx = skyCanvas.getContext('2d');
    const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
    skyGrad.addColorStop(0, '#000005');
    skyGrad.addColorStop(0.5, '#060d2a');
    skyGrad.addColorStop(1, '#0a1040');
    skyCtx.fillStyle = skyGrad;
    skyCtx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    const skyGeo = new THREE.PlaneGeometry(WORLD_W * 8, WORLD_D * 8);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false, side: THREE.FrontSide });
    this.skyQuad = new THREE.Mesh(skyGeo, skyMat);
    this.skyQuad.position.set(0, 5, -60);
    this.scene.add(this.skyQuad);

    // ── Three parallax star layers ──────────────────────────────────────────
    // Each entry: { points, scrollMult, zMin, zMax, spread }
    const layerDefs = [
      { count: 1200, size: 0.055, opacity: 0.55, scrollMult: 0.15, yMin: 1,  yMax: 22, color: 0xaabbff },
      { count: 400,  size: 0.10,  opacity: 0.75, scrollMult: 0.40, yMin: 0,  yMax: 14, color: 0xddeeff },
      { count: 150,  size: 0.18,  opacity: 1.00, scrollMult: 0.80, yMin: 0,  yMax: 6,  color: 0xffffff },
    ];

    this.starLayers = layerDefs.map((def) => {
      const pos = new Float32Array(def.count * 3);
      const xSpread = WORLD_W * 3;
      const zSpread = WORLD_D * 5;
      for (let i = 0; i < def.count; i++) {
        pos[i * 3]     = (Math.random() - 0.5) * xSpread;
        pos[i * 3 + 1] = def.yMin + Math.random() * (def.yMax - def.yMin);
        pos[i * 3 + 2] = (Math.random() - 0.5) * zSpread;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color: def.color,
        size: def.size,
        transparent: true,
        opacity: def.opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(geo, mat);
      this.scene.add(pts);
      return { points: pts, scrollMult: def.scrollMult, zRange: WORLD_D * 5 };
    });

    // ── Terrain — two alternating ground segments for infinite scroll ───────
    const segW = WORLD_W * 2.2;
    const segD = WORLD_D * 3;
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0f1f3d,
      emissive: 0x050f1a,
      emissiveIntensity: 1,
      roughness: 1,
      metalness: 0,
    });
    this.groundSegs = [];
    for (let i = 0; i < 2; i++) {
      const geo = new THREE.PlaneGeometry(segW, segD);
      const mesh = new THREE.Mesh(geo, groundMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = -0.5;
      mesh.position.z = i * segD - segD * 0.5;
      this.scene.add(mesh);
      this.groundSegs.push(mesh);
    }
    this._groundSegD = segD;

    // Keep a single reference for theme-based colour updates (both share one material)
    this.ground = this.groundSegs[0];
  }

  _getOrCreate(id, type, factory) {
    if (!this.entityMap.has(id)) {
      const obj = factory();
      this.scene.add(obj);
      this.entityMap.set(id, { obj: obj, type: type });
    }
    return this.entityMap.get(id).obj;
  }

  _pruneEntities(activeIds) {
    for (const [id, entry] of this.entityMap) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.obj);
        this.entityMap.delete(id);
      }
    }
  }

  spawnExplosion(x2d, y2d, color) {
    if (color === undefined) color = 0xff6600;
    const points = makeExplosionMesh(color);
    const w = toWorld(x2d, y2d, this.W, this.H);
    points.position.set(w.x, 0.3, w.z);
    this.scene.add(points);

    // Point light for explosion illumination
    const light = new THREE.PointLight(0xff6600, 8, 8);
    light.position.set(w.x, 0.3, w.z);
    this.scene.add(light);

    this.explosions.push({
      points: points,
      light: light,
      life: points.userData.life,
      velocities: points.userData.velocities,
    });
  }

  _updateExplosions(dt) {
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const entry = this.explosions[i];
      entry.life -= dt * 1.5;
      const t = Math.max(0, entry.life);

      // Update particle cloud
      const exp = entry.points;
      exp.material.opacity = t;
      const pos = exp.geometry.attributes.position;
      const vels = entry.velocities;
      for (let j = 0; j < vels.length; j++) {
        pos.array[j * 3]     += vels[j][0];
        pos.array[j * 3 + 1] += vels[j][1];
        pos.array[j * 3 + 2] += vels[j][2];
      }
      pos.needsUpdate = true;

      // Fade point light in sync with life
      entry.light.intensity = t * 8;

      if (entry.life <= 0) {
        this.scene.remove(exp);
        this.scene.remove(entry.light);
        this.explosions.splice(i, 1);
      }
    }
  }

  // ── Exhaust trail (ring buffer of 10 world positions) ──────────────────
  _initExhaustTrail() {
    const count = 10;
    const pos = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xff7700,
      size: 0.22,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.exhaustTrail = new THREE.Points(geo, mat);
    this.scene.add(this.exhaustTrail);
    this._exhaustBuf = new Array(count).fill(null).map(() => ({ x: 0, y: 0.2, z: 0 }));
    this._exhaustHead = 0;
  }

  _updateExhaustTrail(pw) {
    if (!this.exhaustTrail) this._initExhaustTrail();
    const count = this._exhaustBuf.length;
    // Trail emits from rear of ship (world −Z after yaw flip)
    this._exhaustBuf[this._exhaustHead] = { x: pw.x, y: 0.2, z: pw.z - 0.85 };
    this._exhaustHead = (this._exhaustHead + 1) % count;

    // Write positions in age order (oldest first = lowest opacity already via material)
    const posArr = this.exhaustTrail.geometry.attributes.position.array;
    for (let k = 0; k < count; k++) {
      const idx = (this._exhaustHead + k) % count;
      const p = this._exhaustBuf[idx];
      posArr[k * 3]     = p.x;
      posArr[k * 3 + 1] = p.y;
      posArr[k * 3 + 2] = p.z;
    }
    this.exhaustTrail.geometry.attributes.position.needsUpdate = true;
    // Fade opacity based on age: newest particles are brighter
    this.exhaustTrail.material.opacity = 0.55 + 0.3 * Math.random();
  }

  // Called each frame from game.draw() — syncs 3D objects from 2D game state
  sync(game, dt) {
    if (dt === undefined) dt = 0.016;

    // Always read the live canvas size — canvas may have been resized after renderer init
    const canvasW = game.canvas.width;
    const canvasH = game.canvas.height;
    if (canvasW > 0 && canvasH > 0 && (canvasW !== this.W || canvasH !== this.H)) {
      this.W = canvasW;
      this.H = canvasH;
      this._onResize();
    }
    const W = this.W, H = this.H;

    // Player
    const pw = toWorld(game.player.x, game.player.y, W, H);
    this.playerMesh.position.set(pw.x, 0.3, pw.z);
    this.playerMesh.rotation.z = -(game.player.bankAngle || 0);
    const exhaust = this.playerMesh.getObjectByName('exhaust');
    if (exhaust) exhaust.material.opacity = 0.6 + 0.4 * Math.random();

    // ── Scroll parallax star layers ────────────────────────────────────────
    const baseScroll = (game.scrollSpeed || 52) * dt * (WORLD_D / H);
    for (let li = 0; li < this.starLayers.length; li++) {
      const layer = this.starLayers[li];
      layer.points.position.z += baseScroll * layer.scrollMult;
      if (layer.points.position.z > layer.zRange * 0.5) {
        layer.points.position.z -= layer.zRange;
      }
    }

    // ── Scroll terrain ground segments ────────────────────────────────────
    const groundScrollZ = baseScroll;
    for (let gi = 0; gi < this.groundSegs.length; gi++) {
      this.groundSegs[gi].position.z += groundScrollZ;
    }
    // Recycle segment that has scrolled past camera
    const segD = this._groundSegD;
    for (let gi = 0; gi < this.groundSegs.length; gi++) {
      if (this.groundSegs[gi].position.z > segD) {
        // Find the rearmost segment and place this one behind it
        let minZ = Infinity;
        for (let gj = 0; gj < this.groundSegs.length; gj++) {
          if (this.groundSegs[gj].position.z < minZ) minZ = this.groundSegs[gj].position.z;
        }
        this.groundSegs[gi].position.z = minZ - segD;
      }
    }

    const theme = game.background && game.background.theme;
    const groundColor = theme === 'space' ? 0x050510 : 0x0f1f3d;
    this.ground.material.color.set(groundColor);

    // ── Drain explosion queue from game ───────────────────────────────────
    if (game._explosionQueue && game._explosionQueue.length > 0) {
      for (let qi = 0; qi < game._explosionQueue.length; qi++) {
        const ev = game._explosionQueue[qi];
        this.spawnExplosion(ev.x, ev.y, ev.color !== undefined ? ev.color : 0xff6600);
      }
      game._explosionQueue.length = 0;
    }

    // ── Update exhaust trail ───────────────────────────────────────────────
    this._updateExhaustTrail(pw);

    // Enemies
    const activeIds = new Set();
    const enemyList = game.enemies && game.enemies.list ? game.enemies.list : [];
    for (let i = 0; i < enemyList.length; i++) {
      const e = enemyList[i];
      if (!e.alive) continue;
      const id = 'enemy-' + i;
      activeIds.add(id);
      const sprite = this._getOrCreate(id, 'enemy', () => makeEnemySprite(e.type));
      const ew = toWorld(e.x, e.y, W, H);
      sprite.position.set(ew.x, 0.2, ew.z);
      const sz = (e.radius || 16) / 16 * 1.2;
      sprite.scale.set(sz, sz, 1);
    }

    // Player bullets
    const playerBullets = game.bullets && game.bullets.playerBullets ? game.bullets.playerBullets : [];
    for (let i = 0; i < playerBullets.length; i++) {
      const b = playerBullets[i];
      if (!b.active) continue;
      const id = 'pbullet-' + i;
      activeIds.add(id);
      const sprite = this._getOrCreate(id, 'pbullet', () => makeBulletSprite(true));
      const bw = toWorld(b.x, b.y, W, H);
      sprite.position.set(bw.x, 0.15, bw.z);
    }

    // Enemy bullets
    const enemyBullets = game.bullets && game.bullets.enemyBullets ? game.bullets.enemyBullets : [];
    for (let i = 0; i < enemyBullets.length; i++) {
      const b = enemyBullets[i];
      if (!b.active) continue;
      const id = 'ebullet-' + i;
      activeIds.add(id);
      const sprite = this._getOrCreate(id, 'ebullet', () => makeBulletSprite(false));
      const bw = toWorld(b.x, b.y, W, H);
      sprite.position.set(bw.x, 0.15, bw.z);
    }

    // Missiles
    const missiles = game.bullets && game.bullets.missiles ? game.bullets.missiles : [];
    for (let i = 0; i < missiles.length; i++) {
      const b = missiles[i];
      if (!b.active) continue;
      const id = 'missile-' + i;
      activeIds.add(id);
      const sprite = this._getOrCreate(id, 'missile', () => makeBulletSprite(true));
      const bw = toWorld(b.x, b.y, W, H);
      sprite.position.set(bw.x, 0.15, bw.z);
    }

    // Stars / pickups
    const starList = game.stars && game.stars.list ? game.stars.list : [];
    for (let i = 0; i < starList.length; i++) {
      const s = starList[i];
      if (!s.active) continue;
      const id = 'star-' + i;
      activeIds.add(id);
      const sprite = this._getOrCreate(id, 'star', () => makeStarSprite());
      const sw = toWorld(s.x, s.y, W, H);
      sprite.position.set(sw.x, 0.1, sw.z);
    }

    const powerupList = game.powerups && game.powerups.list ? game.powerups.list : [];
    for (let i = 0; i < powerupList.length; i++) {
      const p = powerupList[i];
      if (!p.active) continue;
      const id = 'powerup-' + i;
      activeIds.add(id);
      const sprite = this._getOrCreate(id, 'powerup', () => makePowerupSprite());
      const puw = toWorld(p.x, p.y, W, H);
      sprite.position.set(puw.x, 0.1, puw.z);
    }

    // Boss
    if (game.boss && game.boss.alive) {
      const id = 'boss';
      activeIds.add(id);
      const bossSprite = this._getOrCreate(id, 'boss', () => makeSprite('#7c3aed', 3.0, true));
      const bw = toWorld(game.boss.x, game.boss.y, W, H);
      bossSprite.position.set(bw.x, 0.5, bw.z);

      // Boss sprite pulse
      if (bossSprite.material) {
        bossSprite.material.transparent = true;
        bossSprite.material.opacity = 0.85 + 0.15 * Math.sin(Date.now() / 200);
      }

      // Boss intro cinematic: trigger once per run when boss first becomes active
      const bossNowActive = game.bossActive === true;
      if (bossNowActive && !this._bossIntroTriggered) {
        this._bossIntroTriggered = true;
        this._bossIntroTimer = 1.5;
        this._bossIntroBaseZ = this.camera.position.z; // snapshot original Z

        // Add red point light for intro ramp
        if (!this._bossLight) {
          this._bossLight = new THREE.PointLight(0xff2222, 0, 20);
          this.scene.add(this._bossLight);
        }
      }

      // Drive boss intro timer
      if (this._bossIntroTimer > 0) {
        this._bossIntroTimer -= dt;

        // Position the red light at boss location
        if (this._bossLight) {
          this._bossLight.position.set(bw.x, 2, bw.z);
          const progress = 1 - this._bossIntroTimer / 1.5; // 0→1 over 1.5s
          this._bossLight.intensity = 12 * progress;
        }

        // Camera zoom: lerp toward (baseZ - 15) for first 0.5s, then lerp back over next 1.0s
        const elapsed = 1.5 - this._bossIntroTimer;
        const baseZ = this._bossIntroBaseZ !== undefined ? this._bossIntroBaseZ : 140;
        if (elapsed < 0.5) {
          const t = elapsed / 0.5; // 0→1
          this.camera.position.z += ((baseZ - 5) - this.camera.position.z) * Math.min(t * 6 * dt, 1);
        } else {
          this.camera.position.z += (baseZ - this.camera.position.z) * Math.min(4 * dt, 1);
        }

        // Intro complete: clean up light
        if (this._bossIntroTimer <= 0) {
          if (this._bossLight) {
            this.scene.remove(this._bossLight);
            this._bossLight = null;
          }
        }
      }
    } else {
      // Boss gone — reset intro flag so it triggers again next run
      if (this._bossIntroTriggered && !(game.boss && game.boss.alive)) {
        this._bossIntroTriggered = false;
        this._bossIntroTimer = 0;
        if (this._bossLight) {
          this.scene.remove(this._bossLight);
          this._bossLight = null;
        }
      }
    }

    // ── Screen shake via camera micro-jitter ──────────────────────────────
    if (game.screenShake > 0) {
      const s = game.screenShake * 0.08;
      this.camera.position.x = (Math.random() - 0.5) * s;
      this.camera.position.y = 22 + (Math.random() - 0.5) * s;
    } else {
      this.camera.position.x = 0;
      this.camera.position.y = 22;
    }

    this._pruneEntities(activeIds);
    this._updateExplosions(dt);
    this.composer.render();
  }

  _onResize() {
    const w = this.W, h = this.H;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }
}
