/**
 * Wave / stage boss — phased patterns with telegraphs and optional modular submodules.
 */
class WaveBoss {
  constructor(x, y, wave, w, options = {}) {
    this.name = options.name || 'DEBRIS CORE';
    this.x = x;
    this.y = y;
    this.w = w;
    this.wave = wave;
    this.radius = options.radius ?? 36;
    const defaultHp = options.stageBoss ? 4200 : 2000 + wave * 90;
    this.maxHp = options.maxHp ?? defaultHp;
    this.hp = this.maxHp;
    this.alive = true;
    this.isBoss = true;
    this.phase = 1;
    this.fireTimer = 1.4;
    this.swayT = 0;
    this.points = options.stageBoss ? 5000 : 2500;
    this.stageBoss = !!options.stageBoss;
    this.rageFlash = 0;
    this.fireScale = options.fireScale ?? 1;
    this.bossType = options.bossType || 'debris-core';
    this.grounded = !!options.grounded;
    this.groundY = options.groundY ?? y;

    this.patternState = 'intro';
    this.stateTimer = 1.1;
    this.damageWindow = false;
    this.telegraphFlash = 0;

    if (this.bossType === 'dreadnought') {
      const cannonHp = Math.round(this.maxHp * 0.15);
      this.coreMaxHp = Math.round(this.maxHp * 0.7);
      this.cannons = {
        left: { hp: cannonHp, maxHp: cannonHp, alive: true },
        right: { hp: cannonHp, maxHp: cannonHp, alive: true },
      };
      this.coreHp = this.coreMaxHp;
      this._syncTotalHp();
      this.patternState = 'intro';
      this.stateTimer = 1.2;
    }
  }

  get hpPct() {
    if (this.bossType === 'dreadnought' && this.cannons) {
      return (this.hp / this.maxHp) * 100;
    }
    return (this.hp / this.maxHp) * 100;
  }

  get cannonsAlive() {
    if (!this.cannons) return 0;
    return (this.cannons.left.alive ? 1 : 0) + (this.cannons.right.alive ? 1 : 0);
  }

  _syncTotalHp() {
    if (!this.cannons) return;
    let total = this.coreHp;
    if (this.cannons.left.alive) total += this.cannons.left.hp;
    if (this.cannons.right.alive) total += this.cannons.right.hp;
    this.hp = total;
    this.maxHp = this.coreMaxHp + this.cannons.left.maxHp + this.cannons.right.maxHp;
  }

  _advancePattern(dt) {
    if (this.bossType !== 'dreadnought') {
      if (this.hp / this.maxHp <= 0.5 && this.phase === 1) {
        this.phase = 2;
        this.fireTimer = 0.65;
        this.rageFlash = 0.5;
      }
      return;
    }

    this.stateTimer -= dt;
    if (this.stateTimer > 0) return;

    switch (this.patternState) {
      case 'intro':
        this.patternState = 'telegraph';
        this.stateTimer = 0.45;
        this.telegraphFlash = 0.45;
        this.damageWindow = false;
        break;
      case 'telegraph':
        this.patternState = 'firing';
        this.stateTimer = 0.05;
        this.fireTimer = 0;
        break;
      case 'firing':
        this.patternState = 'vulnerable';
        this.stateTimer = 1.35;
        this.damageWindow = true;
        this.telegraphFlash = 0;
        break;
      case 'vulnerable':
        this.patternState = 'telegraph';
        this.stateTimer = 0.4;
        this.telegraphFlash = 0.4;
        this.damageWindow = false;
        if (this.cannonsAlive === 0 && this.phase === 1) {
          this.phase = 2;
          this.rageFlash = 0.6;
        }
        break;
      default:
        this.patternState = 'telegraph';
        this.stateTimer = 0.4;
    }
  }

  update(dt, bulletPool, player, wave) {
    if (!this.alive) return;
    this.swayT += dt;
    this.x = this.w / 2 + Math.sin(this.swayT * 0.85) * (this.w * 0.26);
    if (this.grounded) {
      this.y = this.groundY + Math.sin(this.swayT * 0.45) * 5;
    } else {
      this.y = 95 + Math.sin(this.swayT * 0.45) * 14;
    }

    this._advancePattern(dt);

    if (this.telegraphFlash > 0) {
      this.telegraphFlash -= dt;
      this.rageFlash = Math.max(this.rageFlash, this.telegraphFlash);
    }
    if (this.rageFlash > 0) this.rageFlash -= dt;

    if (this.bossType === 'dreadnought') {
      if (this.patternState === 'intro' || this.patternState === 'telegraph' || this.patternState === 'vulnerable') {
        return;
      }
    }

    this.fireTimer -= dt;
    if (this.fireTimer > 0) return;

    const bal = window.ENEMY_BALANCE?.boss || {};
    const p1 = bal.phase1 || { bullets: 5, interval: 1.12 };
    const p2 = bal.phase2 || { arms: 7, interval: 0.58, extraAimed: false };
    const interval = (this.phase === 1 ? p1.interval : p2.interval) / this.fireScale;
    this.fireTimer = interval;
    const damage = (7 + Math.max(0, wave - 2)) * (this.phase === 2 ? 1.15 : 1);
    const speed = Math.min(205, 150 + wave * 2 + (this.phase === 2 ? 10 : 0));

    if (this.phase === 1) {
      const count = p1.bullets ?? 5;
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI / 2 + ((i / (count - 1)) - 0.5) * 0.95;
        bulletPool.spawnEnemyBullet(
          this.x,
          this.y + this.radius,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          damage,
        );
      }
    } else {
      const arms = p2.arms ?? 7;
      const base = this.swayT * 2.8;
      for (let i = 0; i < arms; i += 1) {
        const angle = base + (i / arms) * Math.PI * 2;
        bulletPool.spawnEnemyBullet(
          this.x,
          this.y,
          Math.cos(angle) * speed * 0.88,
          Math.sin(angle) * speed * 0.88,
          damage,
        );
      }
      if (p2.extraAimed) {
        bulletPool.spawnEnemyBullet(
          this.x,
          this.y + this.radius,
          (player.x - this.x) * 0.6,
          200,
          damage + 1,
        );
      }
    }

    if (this.bossType === 'dreadnought') {
      this.patternState = 'vulnerable';
      this.stateTimer = 1.1;
      this.damageWindow = true;
      this.fireTimer = 99;
    }
  }

  takeDamage(amount, hitX = this.x, hitY = this.y) {
    if (!this.alive) return { killed: false };

    let mult = 1;
    if (this.damageWindow) mult = 3.5;
    const dmg = amount * mult;
    let submoduleKill = null;

    if (this.bossType === 'dreadnought' && this.cannons) {
      const localX = hitX - this.x;
      const localY = hitY - this.y;
      const onLeft = localX < -this.radius * 0.05 && localY > -this.radius * 0.35;
      const onRight = localX > this.radius * 0.05 && localY > -this.radius * 0.35;

      if (onLeft && this.cannons.left.alive) {
        this.cannons.left.hp -= dmg;
        if (this.cannons.left.hp <= 0) {
          this.cannons.left.alive = false;
          submoduleKill = 'left';
        }
      } else if (onRight && this.cannons.right.alive) {
        this.cannons.right.hp -= dmg;
        if (this.cannons.right.hp <= 0) {
          this.cannons.right.alive = false;
          submoduleKill = 'right';
        }
      } else {
        const coreMult = this.cannonsAlive > 0 ? 0.35 : 1;
        this.coreHp -= dmg * coreMult;
      }
      this._syncTotalHp();
      if (this.coreHp <= 0) {
        this.hp = 0;
        this.alive = false;
        return { killed: true, submoduleKill };
      }
      return { killed: false, submoduleKill };
    }

    this.hp -= dmg;
    if (this.hp <= 0) {
      this.alive = false;
      return { killed: true, submoduleKill };
    }
    return { killed: false, submoduleKill };
  }

  draw(ctx) {
    if (!this.alive) return;
    ctx.save();
    ctx.translate(this.x, this.y);

    if (this.damageWindow) {
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 22;
    } else if (this.rageFlash > 0) {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 28;
    } else {
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 18;
    }

    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = this.bossType === 'dreadnought'
      ? (this.phase === 2 ? '#dc2626' : '#64748b')
      : (this.phase === 2 ? '#ef4444' : '#fb923c');
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (this.bossType === 'dreadnought') {
      ctx.rect(-this.radius, -this.radius * 0.75, this.radius * 2, this.radius * 1.5);
    } else {
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? this.radius : this.radius * 0.72;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    if (this.bossType === 'dreadnought' && this.cannons) {
      const drawCannon = (side, xOff) => {
        if (!this.cannons[side].alive) return;
        ctx.fillStyle = this.damageWindow ? '#fbbf24' : '#475569';
        ctx.fillRect(xOff, this.radius * 0.35, this.radius * 0.35, this.radius * 0.25);
        const pct = this.cannons[side].hp / this.cannons[side].maxHp;
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(xOff, this.radius * 0.35, this.radius * 0.35 * pct, 3);
      };
      drawCannon('left', -this.radius * 0.85);
      drawCannon('right', this.radius * 0.5);
    }

    ctx.fillStyle = this.bossType === 'dreadnought'
      ? (this.damageWindow ? '#fde047' : this.phase === 2 ? '#ef4444' : '#64748b')
      : (this.phase === 2 ? '#ef4444' : '#fbbf24');
    ctx.beginPath();
    ctx.arc(0, 0, this.radius * 0.35, 0, Math.PI * 2);
    ctx.fill();

    if (this.bossType === 'dreadnought' && this.damageWindow) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
    ctx.font = 'bold 8px Rajdhani, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.textAlign = 'center';
    ctx.fillText(this.name, 0, this.radius + 16);

    ctx.restore();
  }
}
