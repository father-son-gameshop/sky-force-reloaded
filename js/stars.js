class StarManager {
  constructor() {
    this.list = [];
  }

  spawn(x, y, value = 10) {
    this.list.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 40,
      vy: 30 + Math.random() * 20,
      value,
      radius: 11,
      active: true,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  update(dt, drift, player, magnetRadius = 0, magnetStrength = 0) {
    for (const s of this.list) {
      if (!s.active) continue;
      s.wobble += dt * 5;
      if (player && magnetRadius > 0) {
        const dx = player.x - s.x;
        const dy = player.y - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist < magnetRadius && dist > 1) {
          const pull = magnetStrength / dist;
          s.vx += dx * pull * dt * 0.02;
          s.vy += dy * pull * dt * 0.02;
        }
      }
      s.x += s.vx * dt + Math.sin(s.wobble) * 15 * dt;
      s.y += (s.vy + drift) * dt;
    }
    this.list = this.list.filter((s) => s.active && s.y < 680);
  }

  draw(ctx) {
    for (const s of this.list) {
      if (!s.active) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.sin(s.wobble) * 0.15);
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 26;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#fde68a';
      // classic 5-pointed star
      const spikes = 5;
      const outer = s.radius * 1.15;
      const inner = s.radius * 0.48;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i += 1) {
        const rad = i % 2 === 0 ? outer : inner;
        const ang = (Math.PI / spikes) * i - Math.PI / 2;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur = 0;
  }

  prune() {
    this.list = this.list.filter((s) => s.active);
  }
}
