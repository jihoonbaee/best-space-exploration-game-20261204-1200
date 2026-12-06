// Canvas renderer: parallax starfield, nebula washes, planets by type, rings, sites,
// hazard fields, the survey ship silhouette, thrust particles, drift trails and scan pulses.
// Everything is drawn from code; there are no image assets.

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const renderer = {
    canvas, ctx,
    width: 0, height: 0, dpr: 1,
    stars: null,
    cam: { x: 0, y: 0, zoom: 1, shake: 0, shakeX: 0, shakeY: 0, biasX: 0, biasY: 0 },
    particles: [],
    bursts: [],
    time: 0,
  };

  renderer.resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    renderer.width = w;
    renderer.height = h;
    renderer.dpr = dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderer.stars = buildStarfield(w, h);
  };

  return renderer;
}

function buildStarfield(w, h) {
  const depths = [];
  const layerCount = 6;
  const counts = [1500, 1080, 780, 520, 340, 210];
  const ranges = [[0.1, 0.35], [0.28, 0.62], [0.5, 0.92], [0.75, 1.2], [1.0, 1.5], [1.25, 1.85]];
  for (let i = 0; i < layerCount; i++) {
    const stars = [];
    for (let s = 0; s < counts[i]; s++) {
      stars.push({
        x: Math.random() * (w + 400),
        y: Math.random() * (h + 400),
        r: (0.32 + Math.random() * 1.5) * (i + 1) * 0.44,
        a: 0.2 + Math.random() * 0.78,
        tw: Math.random() * TAU,
        hue: Math.random() < 0.16 ? (Math.random() < 0.5 ? '#a8d8ff' : '#ffd9a8') : '#eaf6ff',
      });
    }
    depths.push({ stars, range: ranges[i], par: 0.09 + i * 0.11 });
  }
  return depths;
}

export function updateCamera(renderer, ship, dt, speed) {
  const cam = renderer.cam;
  cam.shake = Math.max(0, cam.shake - dt * 2.6);
  const mag = cam.shake * 18;
  cam.shakeX = (Math.random() - 0.5) * mag;
  cam.shakeY = (Math.random() - 0.5) * mag;
  if (cam.lock) return;
  const lookahead = 0.22;
  const targetX = ship.x + ship.vx * lookahead;
  const targetY = ship.y + ship.vy * lookahead;
  const k = 1 - Math.pow(0.001, dt);
  cam.x += (targetX - cam.x) * k;
  cam.y += (targetY - cam.y) * k;
  if (cam.biasX === undefined) cam.biasX = 0;
  if (cam.biasY === undefined) cam.biasY = 0;
}

export function shakeCamera(renderer, amount) {
  renderer.cam.shake = Math.min(1.4, renderer.cam.shake + amount);
}

function worldToScreen(renderer, x, y) {
  const cam = renderer.cam;
  return {
    x: x - cam.x + renderer.width / 2 + cam.shakeX + (cam.biasX || 0),
    y: y - cam.y + renderer.height / 2 + cam.shakeY + (cam.biasY || 0),
  };
}

export { worldToScreen };

export function spawnThrustParticle(renderer, ship, dt) {
  const back = ship.angle + Math.PI;
  const spread = (Math.random() - 0.5) * 0.6;
  const speed = 200 + Math.random() * 250;
  const ox = Math.cos(back) * 118;
  const oy = Math.sin(back) * 118;
  renderer.particles.push({
    x: ship.x + ox, y: ship.y + oy,
    vx: ship.vx * 0.22 + Math.cos(back + spread) * speed,
    vy: ship.vy * 0.22 + Math.sin(back + spread) * speed,
    life: 1,
    decay: 0.85 + Math.random() * 0.75,
    r: 5 + Math.random() * 7,
    hot: Math.random() < 0.72,
  });
}

export function spawnScanPulse(renderer, target) {
  renderer.bursts.push({
    x: target.x, y: target.y, r: target.radius, life: 1, decay: 1.3, kind: 'ring',
    color: '#5fe6ff',
  });
}

export function spawnDiscoveryBurst(renderer, target) {
  renderer.bursts.push({
    x: target.x, y: target.y, r: target.radius, life: 1, decay: 0.9, kind: 'burst',
    color: '#ffe39a',
  });
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * TAU;
    const sp = 60 + Math.random() * 180;
    renderer.particles.push({
      x: target.x, y: target.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 1, decay: 1.1 + Math.random(), r: 1.4 + Math.random() * 2.2, hot: true, gold: true,
    });
  }
}

function updateParticles(renderer, dt) {
  const ps = renderer.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.4 * dt;
    p.vy *= 1 - 1.4 * dt;
    p.life -= p.decay * dt;
    if (p.life <= 0) ps.splice(i, 1);
  }
  const bs = renderer.bursts;
  for (let i = bs.length - 1; i >= 0; i--) {
    bs[i].life -= bs[i].decay * dt;
    if (bs[i].life <= 0) bs.splice(i, 1);
  }
}

// ---------------- main draw ----------------

export function drawScene(renderer, state) {
  const { ctx } = renderer;
  const dt = state.dt;
  renderer.time += dt;
  updateParticles(renderer, dt);

  drawBackground(renderer, state);
  drawNebulae(renderer, state);
  drawStarfield(renderer, state);
  drawBackgroundPlanets(renderer, state);

  ctx.save();
  drawHazards(renderer, state);
  drawCurrent(renderer, state);
  drawSites(renderer, state);
  drawBeacon(renderer, state);
  drawPlanets(renderer, state);
  drawBursts(renderer, state);
  drawParticles(renderer, state);
  drawShip(renderer, state);
  drawScanRing(renderer, state);
  ctx.restore();

  drawVignette(renderer, state);
}

function drawBackground(renderer, state) {
  const { ctx } = renderer;
  const g = ctx.createRadialGradient(
    renderer.width * 0.5, renderer.height * 0.42, 40,
    renderer.width * 0.5, renderer.height * 0.5, renderer.width * 0.8
  );
  g.addColorStop(0, '#12233d');
  g.addColorStop(0.55, '#0a1424');
  g.addColorStop(1, '#04070f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, renderer.width, renderer.height);
}

function drawNebulae(renderer, state) {
  const { ctx } = renderer;
  const cam = renderer.cam;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const neb of state.cluster.sky.nebulae) {
    const par = 0.12;
    const sx = neb.x - cam.x * par + renderer.width / 2;
    const sy = neb.y - cam.y * par + renderer.height / 2;
    const radius = neb.r;
    if (sx < -radius * 1.4 || sx > renderer.width + radius * 1.4 || sy < -radius * 1.4 || sy > renderer.height + radius * 1.4) continue;

    // broad, very soft outer wash
    const outer = ctx.createRadialGradient(sx, sy, radius * 0.15, sx, sy, radius * 1.25);
    outer.addColorStop(0, hexA(neb.color, neb.alpha * 0.9));
    outer.addColorStop(0.5, hexA(neb.color, neb.alpha * 0.38));
    outer.addColorStop(1, hexA(neb.inner, 0));
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 1.25, 0, TAU);
    ctx.fill();

    // brighter inner lobe
    const inner = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 0.6);
    inner.addColorStop(0, hexA(neb.color, Math.min(1, neb.alpha * 1.6)));
    inner.addColorStop(1, hexA(neb.inner, 0));
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 0.6, 0, TAU);
    ctx.fill();

    // offset companion lobe so the wash reads as cloud, not a disc
    const ox = sx + Math.cos(neb.phase) * radius * 0.42;
    const oy = sy + Math.sin(neb.phase) * radius * 0.42;
    const lobe = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius * 0.7);
    lobe.addColorStop(0, hexA(neb.color, neb.alpha * 0.75));
    lobe.addColorStop(1, hexA(neb.inner, 0));
    ctx.fillStyle = lobe;
    ctx.beginPath();
    ctx.arc(ox, oy, radius * 0.7, 0, TAU);
    ctx.fill();
  }

  // screen-anchored soft washes keep the centre of frame alive regardless of position
  const washes = state.cluster.sky && state.cluster.sky.nebulaWashes;
  if (washes) {
    const W = renderer.width;
    const H = renderer.height;
    const t = renderer.time;
    for (const w of washes) {
      const sx = W * w.ax + Math.cos(t * 0.02 + w.phase) * W * 0.05;
      const sy = H * w.ay + Math.sin(t * 0.017 + w.phase) * H * 0.05;
      const radius = Math.min(W, H) * w.r;
      const g = ctx.createRadialGradient(sx, sy, radius * 0.1, sx, sy, radius);
      g.addColorStop(0, hexA(w.color, w.alpha));
      g.addColorStop(0.55, hexA(w.color, w.alpha * 0.4));
      g.addColorStop(1, hexA(w.inner, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawStarfield(renderer, state) {
  const { ctx } = renderer;
  const cam = renderer.cam;
  const t = renderer.time;
  ctx.save();
  for (const layer of renderer.stars) {
    for (const s of layer.stars) {
      const par = layer.par;
      let sx = (s.x - cam.x * par) % (renderer.width + 400);
      let sy = (s.y - cam.y * par) % (renderer.height + 400);
      if (sx < 0) sx += renderer.width + 400;
      if (sy < 0) sy += renderer.height + 400;
      const tw = 0.7 + 0.3 * Math.sin(t * 1.6 + s.tw);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = s.hue;
      ctx.beginPath();
      ctx.arc(sx - 200, sy - 200, s.r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawBackgroundPlanets(renderer, state) {
  const { ctx } = renderer;
  const cam = renderer.cam;
  const t = renderer.time;
  const planets = state.cluster.sky && state.cluster.sky.backgroundPlanets;
  if (!planets) return;
  ctx.save();
  for (const bp of planets) {
    const par = 0.16;
    const sx = renderer.width * bp.ax - cam.x * par * 0.12;
    const sy = renderer.height * bp.ay - cam.y * par * 0.12;
    const r = bp.r;
    if (sx < -r * 2 || sx > renderer.width + r * 2 || sy < -r * 2 || sy > renderer.height + r * 2) continue;
    ctx.globalAlpha = bp.alpha;
    drawPlanetBody(ctx, sx, sy, r, bp.type, bp.seed, t);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawHazards(renderer, state) {
  const { ctx } = renderer;
  for (const h of state.cluster.hazards) {
    const p = worldToScreen(renderer, h.x, h.y);
    const r = h.radius;
    if (p.x < -r || p.x > renderer.width + r || p.y < -r || p.y > renderer.height + r) continue;
    if (h.kind === 'asteroid') {
      drawAsteroidField(renderer, h, p);
    } else if (h.kind === 'radiation' && h.revealed) {
      drawRadiationZone(renderer, h, p);
    }
  }
}

function drawAsteroidField(renderer, h, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, h.radius);
  g.addColorStop(0, 'rgba(120,110,95,0.10)');
  g.addColorStop(1, 'rgba(80,70,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, h.radius, 0, TAU);
  ctx.fill();
  for (const rock of h.rocks) {
    const rx = p.x + rock.x;
    const ry = p.y + rock.y;
    const spin = t * 0.3 + rock.spin;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(spin);
    ctx.fillStyle = '#6b6155';
    ctx.strokeStyle = 'rgba(20,16,12,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const sides = 6;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      const rr = rock.r * (0.7 + 0.3 * Math.sin(i * 2.3 + rock.spin));
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawRadiationZone(renderer, h, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y, h.radius * 0.2, p.x, p.y, h.radius);
  g.addColorStop(0, 'rgba(120,255,120,0.04)');
  g.addColorStop(0.7, 'rgba(90,255,140,0.10)');
  g.addColorStop(1, 'rgba(40,180,90,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, h.radius, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,255,160,0.35)';
  ctx.setLineDash([6, 10]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, h.radius * 0.92, t * 0.2, t * 0.2 + TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawSites(renderer, state) {
  const { ctx } = renderer;
  for (const s of state.cluster.sites) {
    if (s.hidden) continue;
    if (s.kind === 'radiation' || s.kind === 'asteroid') continue;
    const p = worldToScreen(renderer, s.x, s.y);
    if (p.x < -80 || p.x > renderer.width + 80 || p.y < -80 || p.y > renderer.height + 80) continue;
    if (s.kind === 'depot') drawDepot(renderer, s, p);
    else if (s.kind === 'wreck') drawWreck(renderer, s, p);
    else if (s.kind === 'signal') drawSignal(renderer, s, p);
    else if (s.kind === 'relay') drawRelay(renderer, s, p);
    else if (s.kind === 'wormhole') drawWormhole(renderer, s, p);
  }
}

/** Charted currents: the safe Vela ribbon and its risky Ember twin. */
function drawCurrent(renderer, state) {
  const list = state.cluster.currents || (state.cluster.current ? [state.cluster.current] : []);
  for (const c of list) {
    if (c.revealed) drawCurrentBranch(renderer, c);
  }
  drawRouteReveal(renderer, state);
}

function drawCurrentBranch(renderer, c) {
  const { ctx } = renderer;
  const t = renderer.time;
  const risky = !!c.risky;
  const a = worldToScreen(renderer, c.ax, c.ay);
  const b = worldToScreen(renderer, c.bx, c.by);
  if (Math.max(a.x, b.x) < -200 || Math.min(a.x, b.x) > renderer.width + 200) return;

  const ang = Math.atan2(c.by - c.ay, c.bx - c.ax);
  const nx = Math.cos(ang + Math.PI / 2);
  const ny = Math.sin(ang + Math.PI / 2);
  const edge = risky ? '255,140,110' : '160,240,255';
  const spine = risky ? '255,205,170' : '180,245,255';

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  // soft corridor wash
  const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  if (risky) {
    grad.addColorStop(0, 'rgba(255,140,90,0.2)');
    grad.addColorStop(0.5, 'rgba(255,110,80,0.11)');
    grad.addColorStop(1, 'rgba(255,180,120,0.16)');
  } else {
    grad.addColorStop(0, 'rgba(90,220,255,0.16)');
    grad.addColorStop(0.5, 'rgba(120,180,255,0.08)');
    grad.addColorStop(1, 'rgba(150,140,255,0.14)');
  }
  ctx.strokeStyle = grad;
  ctx.lineWidth = c.width * 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();

  // flowing dashes along the spine
  ctx.setLineDash([risky ? 14 : 26, 20]);
  ctx.lineDashOffset = -(t * (risky ? 140 : 90)) % 46;
  ctx.strokeStyle = `rgba(${spine},0.62)`;
  ctx.lineWidth = 2.2;
  for (const off of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.moveTo(a.x + nx * c.width * off, a.y + ny * c.width * off);
    ctx.lineTo(b.x + nx * c.width * off, b.y + ny * c.width * off);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // mouth: a bright ringed aperture that pulses as it "ignites"
  const lit = Math.max(c.mouthLit, 0.5 + 0.5 * Math.sin(t * 2.4));
  for (let i = 0; i < 2; i++) {
    ctx.strokeStyle = `rgba(${edge},${0.35 + 0.35 * lit - i * 0.15})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(a.x, a.y, 16 + i * 10 + lit * 4, 0, TAU);
    ctx.stroke();
  }
  const mg = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, 46);
  mg.addColorStop(0, risky ? `rgba(255,190,150,${0.6 * lit})` : `rgba(190,250,255,${0.55 * lit})`);
  mg.addColorStop(1, risky ? 'rgba(255,110,80,0)' : 'rgba(90,180,255,0)');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(a.x, a.y, 46, 0, TAU);
  ctx.fill();

  // branch plate: name + the trade, on a dark plate so it survives thumbnail scale
  const label = risky ? 'EMBER · HULL → FUEL' : 'VELA · SAFE → RELAY K';
  ctx.font = '700 14px "SF Mono", Consolas, monospace';
  const w = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(3,9,18,0.82)';
  ctx.fillRect(a.x - w / 2 - 8, a.y - 49, w + 16, 22);
  ctx.fillStyle = risky ? '#ffb08a' : '#bff4ff';
  ctx.textAlign = 'center';
  ctx.fillText(label, a.x, a.y - 34);
  if (risky) {
    ctx.font = '11px "SF Mono", Consolas, monospace';
    ctx.fillStyle = 'rgba(255,190,160,0.9)';
    ctx.fillText('HOT CORRIDOR · PAYS FUEL', a.x, a.y + 28);
  }
  ctx.restore();
}

/**
 * The scan tween: a dashed route line draws itself from the scanned world out to each newly
 * charted mouth. One scan event, two visible branches, so the choice reads as a consequence.
 */
function drawRouteReveal(renderer, state) {
  const cluster = state.cluster;
  const prompt = cluster.planets && cluster.planets.find((p) => p.mapsCurrent);
  const reveal = Math.max(0, Math.min(1, cluster.routeReveal || 0));
  if (!prompt || reveal <= 0) return;
  const { ctx } = renderer;
  const o = worldToScreen(renderer, prompt.x, prompt.y);
  const list = cluster.currents || [];
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const c of list) {
    if (!c.revealed) continue;
    const m = worldToScreen(renderer, c.ax, c.ay);
    if (Math.max(o.x, m.x) < -100 || Math.min(o.x, m.x) > renderer.width + 100) continue;
    const ex = o.x + (m.x - o.x) * reveal;
    const ey = o.y + (m.y - o.y) * reveal;
    const color = c.risky ? 'rgba(255,170,130,0.92)' : 'rgba(150,245,255,0.9)';
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -(renderer.time * 60) % 16;
    ctx.strokeStyle = color;
    ctx.lineWidth = c.risky ? 3 : 2.4;
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    if (reveal > 0.72) {
      const ang = Math.atan2(m.y - o.y, m.x - o.x);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - 0.45) * 12, ey - Math.sin(ang - 0.45) * 12);
      ctx.lineTo(ex - Math.cos(ang + 0.45) * 12, ey - Math.sin(ang + 0.45) * 12);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRelay(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  ctx.translate(p.x, p.y);
  // a broken spire with a warm beacon node
  ctx.strokeStyle = s.arrived ? '#ffe39a' : '#c48bff';
  ctx.fillStyle = 'rgba(28,30,46,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, 18); ctx.lineTo(-2, -14); ctx.lineTo(4, -22); ctx.lineTo(8, -8); ctx.lineTo(5, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, 6); ctx.lineTo(18, -2); ctx.lineTo(20, 4); ctx.lineTo(9, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const pulse = 0.6 + 0.4 * Math.sin(t * 3 + s.x);
  const g = ctx.createRadialGradient(2, -22, 0, 2, -22, 22);
  g.addColorStop(0, `rgba(255,227,154,${0.85 * pulse})`);
  g.addColorStop(1, 'rgba(196,139,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(2, -22, 22, 0, TAU);
  ctx.fill();
  ctx.fillStyle = s.arrived ? '#ffe39a' : 'rgba(220,190,255,0.9)';
  ctx.font = '9px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RELAY K', 0, 38);
  if (s.arrived) {
    ctx.fillStyle = 'rgba(255,227,154,0.9)';
    ctx.font = '8px "SF Mono", Consolas, monospace';
    ctx.fillText('◆ ARRIVED', 0, 50);
  }
  ctx.restore();
}

function drawDepot(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  const pulse = 0.6 + 0.4 * Math.sin(t * 2 + s.x);
  ctx.strokeStyle = `rgba(255,194,102,${0.3 + pulse * 0.3})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 30, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#1c2433';
  ctx.strokeStyle = '#ffc266';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const x = p.x + Math.cos(a) * 12;
    const y = p.y + Math.sin(a) * 12;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd694';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,214,148,0.85)';
  ctx.font = '9px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(s.name, p.x, p.y + 46);
  ctx.restore();
}

function drawWreck(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(0.5 + Math.sin(t * 0.3 + s.x) * 0.08);
  ctx.fillStyle = '#5a5f6b';
  ctx.strokeStyle = '#8a94a8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-18, -6); ctx.lineTo(4, -11); ctx.lineTo(20, -3);
  ctx.lineTo(12, 8); ctx.lineTo(-8, 10); ctx.lineTo(-20, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(140,150,170,0.45)';
  ctx.beginPath();
  ctx.moveTo(-4, -10); ctx.lineTo(-2, 9);
  ctx.stroke();
  ctx.fillStyle = 'rgba(196,139,255,0.85)';
  ctx.font = '8px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('DERELICT', 0, 26);
  ctx.restore();
}

function drawSignal(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const ph = ((t * 0.6 + i / 3) % 1);
    ctx.strokeStyle = `rgba(150,240,255,${0.5 * (1 - ph)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8 + ph * 34, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = '#bff3ff';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,240,255,0.8)';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 10); ctx.lineTo(p.x, p.y - 22);
  ctx.stroke();
  ctx.fillStyle = 'rgba(150,240,255,0.85)';
  ctx.font = '8px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SIGNAL', p.x, p.y + 44);
  ctx.restore();
}

function drawWormhole(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  ctx.translate(p.x, p.y);
  for (let i = 0; i < 5; i++) {
    const rr = 8 + i * 5;
    ctx.strokeStyle = `rgba(200,140,255,${0.6 - i * 0.1})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, rr, t * (0.6 + i * 0.15), t * (0.6 + i * 0.15) + Math.PI * 1.4);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
  g.addColorStop(0, 'rgba(220,180,255,0.5)');
  g.addColorStop(1, 'rgba(120,60,200,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawBeacon(renderer, state) {
  const beacon = state.cluster.beacon;
  const p = worldToScreen(renderer, beacon.x, beacon.y);
  if (p.x < -200 || p.x > renderer.width + 200 || p.y < -200 || p.y > renderer.height + 200) return;
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 160);
  g.addColorStop(0, 'rgba(255,225,160,0.5)');
  g.addColorStop(0.3, 'rgba(255,190,90,0.12)');
  g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 160, 0, TAU);
  ctx.fill();

  for (let i = 0; i < 3; i++) {
    const ph = ((t * 0.35 + i / 3) % 1);
    ctx.strokeStyle = `rgba(255,214,148,${0.6 * (1 - ph)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 24 + ph * 90, 0, TAU);
    ctx.stroke();
  }

  ctx.strokeStyle = '#ffd694';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + t * 0.2;
    const x = p.x + Math.cos(a) * 26;
    const y = p.y + Math.sin(a) * 26;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,214,148,0.95)';
  ctx.font = '11px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CORE BEACON', p.x, p.y + 52);
  ctx.restore();
  state.cluster._beaconScreen = p;
}

function drawPlanets(renderer, state) {
  const { ctx } = renderer;
  for (const planet of state.cluster.planets) {
    const p = worldToScreen(renderer, planet.x, planet.y);
    const r = planet.radius;
    if (p.x < -r - 80 || p.x > renderer.width + r + 80 || p.y < -r - 80 || p.y > renderer.height + r + 80) continue;
    drawPlanet(renderer, planet, p);
  }
}

export function drawPlanetBody(ctx, cx, cy, radius, type, seed, time, options = {}) {
  const palettes = {
    rocky: ['#8a7f74', '#b3a28f', '#3f3833'],
    ocean: ['#2d6fa8', '#63c6e0', '#3f8f6a'],
    gas: ['#c98f4e', '#e7c98e', '#8a5a3a'],
    ice: ['#bfe3f2', '#7fb4cc', '#e8f7ff'],
    volcanic: ['#3a2320', '#ff6a3d', '#7a2f22'],
    ringed: ['#b98a5e', '#f0d6a8', '#6b4a33'],
  };
  const [c0, c1, c2] = palettes[type] || palettes.rocky;
  const seedR = (seed % 1000) / 1000;

  // atmosphere halo
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.85, cx, cy, radius * 1.35);
  halo.addColorStop(0, hexA(c1, type === 'volcanic' ? 0.5 : 0.4));
  halo.addColorStop(0.5, hexA(c0, 0.14));
  halo.addColorStop(1, hexA(c0, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.35, 0, TAU);
  ctx.fill();

  // body base
  const body = ctx.createRadialGradient(cx - radius * 0.4, cy - radius * 0.4, radius * 0.1, cx, cy, radius);
  body.addColorStop(0, lighten(c1, 0.32));
  body.addColorStop(0.55, lighten(c0, 0.12));
  body.addColorStop(1, lighten(c2, 0.05));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fill();

  // type detailing, clipped to the disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.clip();

  if (type === 'gas' || type === 'ringed') {
    for (let i = -5; i <= 5; i++) {
      const yy = cy + (i / 6) * radius * 0.95;
      const band = radius * (0.16 + 0.05 * Math.sin(i * 1.7 + seedR * 6));
      ctx.fillStyle = i % 2 === 0 ? hexA(c1, 0.22 + 0.06 * seedR) : hexA(c2, 0.28);
      ctx.fillRect(cx - radius, yy - band / 2, radius * 2, band);
    }
    // storm oval
    const sx = cx + (seedR - 0.5) * radius * 0.9;
    const sy = cy + (Math.sin(seedR * 20) * radius * 0.4);
    ctx.fillStyle = hexA(type === 'ringed' ? '#8a5a3a' : '#8a4a2a', 0.5);
    ctx.beginPath();
    ctx.ellipse(sx, sy, radius * 0.24, radius * 0.12, 0, 0, TAU);
    ctx.fill();
  } else if (type === 'ocean') {
    ctx.fillStyle = hexA('#1d4f78', 0.5);
    for (let i = 0; i < 5; i++) {
      const ox = (Math.sin(seedR * 10 + i * 2.1) * radius * 0.6);
      const oy = (Math.cos(seedR * 8 + i * 1.7) * radius * 0.6);
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, radius * 0.32, radius * 0.2, i, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = hexA('#5fae7a', 0.55);
    for (let i = 0; i < 3; i++) {
      const ox = (Math.sin(seedR * 6 + i * 3.3) * radius * 0.55);
      const oy = (Math.cos(seedR * 9 + i * 2.3) * radius * 0.55);
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, radius * 0.18, radius * 0.1, i * 1.2, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = hexA('#f4fbff', 0.4);
    ctx.beginPath();
    ctx.ellipse(cx, cy - radius * 0.7, radius * 0.5, radius * 0.16, 0, 0, TAU);
    ctx.fill();
  } else if (type === 'volcanic') {
    ctx.fillStyle = 'rgba(255,90,40,0.5)';
    for (let i = 0; i < 9; i++) {
      const a = seedR * 6 + i * 1.9;
      const d = ((i * 0.13 + seedR) % 1) * radius * 0.85;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.05, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,140,60,0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const a = seedR * 9 + i * 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * radius * 0.2, cy + Math.sin(a) * radius * 0.2);
      ctx.lineTo(cx + Math.cos(a + 0.5) * radius * 0.7, cy + Math.sin(a + 0.5) * radius * 0.7);
      ctx.lineTo(cx + Math.cos(a + 0.2) * radius * 0.95, cy + Math.sin(a + 0.2) * radius * 0.95);
      ctx.stroke();
    }
  } else if (type === 'ice') {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const a = seedR * 12 + i * 1.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * radius * 0.15, cy + Math.sin(a) * radius * 0.15);
      ctx.lineTo(cx + Math.cos(a + 0.4) * radius * 0.9, cy + Math.sin(a + 0.4) * radius * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - radius * 0.62, radius * 0.48, radius * 0.2, 0, 0, TAU);
    ctx.fill();
  } else {
    // rocky craters
    ctx.fillStyle = 'rgba(40,34,30,0.4)';
    for (let i = 0; i < 11; i++) {
      const a = seedR * 14 + i * 1.7;
      const d = ((i * 0.11 + seedR) % 1) * radius * 0.85;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      ctx.beginPath();
      ctx.arc(x, y, radius * (0.05 + (i % 3) * 0.02), 0, TAU);
      ctx.fill();
    }
  }

  // terminator shading
  const shade = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  shade.addColorStop(0, 'rgba(255,255,255,0.10)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,8,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();

  // rim light
  ctx.strokeStyle = hexA(c1, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.5, 0, TAU);
  ctx.stroke();
}

function drawPlanet(renderer, planet, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();

  if (planet.type === 'ringed') {
    drawRing(renderer, p.x, p.y, planet.radius, planet.ringTilt, 0.5);
  }
  drawPlanetBody(ctx, p.x, p.y, planet.radius, planet.type, planet.seed, t);
  if (planet.type === 'ringed') {
    drawRingFront(renderer, p.x, p.y, planet.radius, planet.ringTilt, 0.5);
  }

  if (planet.scanned) {
    ctx.strokeStyle = 'rgba(95,230,255,0.35)';
    ctx.setLineDash([3, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, planet.radius + 10, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // catalogue tick
    ctx.fillStyle = 'rgba(95,230,255,0.9)';
    ctx.font = '8px "SF Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('✓ CATALOGUED', p.x, p.y + planet.radius + 24);
  } else if (planet.revealed) {
    ctx.fillStyle = 'rgba(159,199,219,0.6)';
    ctx.font = '8px "SF Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(planet.name, p.x, p.y + planet.radius + 18);
  }
  ctx.restore();
}

function drawRing(renderer, cx, cy, radius, tilt, scale) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(1, 0.3);
  for (let i = 0; i < 4; i++) {
    const rr = radius * (1.35 + i * 0.12);
    ctx.strokeStyle = `rgba(230,210,170,${0.28 - i * 0.05})`;
    ctx.lineWidth = radius * 0.1;
    ctx.beginPath();
    ctx.arc(0, 0, rr, Math.PI, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRingFront(renderer, cx, cy, radius, tilt, scale) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(1, 0.3);
  for (let i = 0; i < 4; i++) {
    const rr = radius * (1.35 + i * 0.12);
    ctx.strokeStyle = `rgba(230,210,170,${0.34 - i * 0.06})`;
    ctx.lineWidth = radius * 0.1;
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBursts(renderer, state) {
  const { ctx } = renderer;
  for (const b of renderer.bursts) {
    const p = worldToScreen(renderer, b.x, b.y);
    if (b.kind === 'ring') {
      const ph = 1 - b.life;
      ctx.strokeStyle = hexA(b.color, 0.6 * b.life);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, b.r + ph * 120, 0, TAU);
      ctx.stroke();
    } else {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, b.r * 2.4);
      g.addColorStop(0, hexA(b.color, 0.6 * b.life));
      g.addColorStop(1, hexA(b.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, b.r * 2.4, 0, TAU);
      ctx.fill();
    }
  }
}

function drawParticles(renderer, state) {
  const { ctx } = renderer;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const p of renderer.particles) {
    const s = worldToScreen(renderer, p.x, p.y);
    const alpha = Math.max(0, p.life) * (p.hot ? 0.95 : 0.62);
    const rad = p.r * (0.5 + p.life * 0.8);
    const col = p.gold ? [255, 220, 140] : p.hot ? [150, 240, 255] : [90, 155, 215];
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad * 2.6);
    g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${alpha})`);
    g.addColorStop(0.45, `rgba(${col[0]},${col[1]},${col[2]},${alpha * 0.5})`);
    g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad * 2.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad * 0.55, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawShip(renderer, state) {
  const { ctx } = renderer;
  const ship = state.ship;
  const p = worldToScreen(renderer, ship.x, ship.y);
  const t = renderer.time;
  const S = 10.4;

  // drift trail: a soft cyan wake that widens toward the ship
  if (ship.trail.length > 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    for (let i = 1; i < ship.trail.length; i++) {
      const a = ship.trail[i - 1];
      const b = ship.trail[i];
      const sa = worldToScreen(renderer, a.x, a.y);
      const sb = worldToScreen(renderer, b.x, b.y);
      const life = Math.max(0, b.life);
      const near = i / ship.trail.length;
      ctx.strokeStyle = `rgba(120,235,255,${0.34 * life * near})`;
      ctx.lineWidth = (3.6 + near * 5.2) * life;
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // scanner reach
  if (ship.scannerRange > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(95,230,255,0.12)';
    ctx.setLineDash([4, 8]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 150 + ship.scannerRange, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  const back = ship.angle + Math.PI;
  const glowAmt = Math.max(ship.engineGlow, ship.flame * 0.8);

  // engine glow: broad halo behind the ship, plus a hot inner core
  if (glowAmt > 0.02) {
    const gx = p.x + Math.cos(back) * 112;
    const gy = p.y + Math.sin(back) * 112;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 210);
    g.addColorStop(0, `rgba(190,250,255,${0.8 * glowAmt})`);
    g.addColorStop(0.3, `rgba(90,205,255,${0.46 * glowAmt})`);
    g.addColorStop(1, 'rgba(40,100,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(gx, gy, 210, 0, TAU);
    ctx.fill();

    const core = ctx.createRadialGradient(gx, gy, 0, gx, gy, 58);
    core.addColorStop(0, `rgba(255,255,255,${0.9 * glowAmt})`);
    core.addColorStop(0.5, `rgba(150,240,255,${0.55 * glowAmt})`);
    core.addColorStop(1, 'rgba(90,205,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(gx, gy, 58, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  ctx.scale(S, S);

  // hull silhouette: a survey needle with swept wings
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.lineTo(4, -6);
  ctx.lineTo(-6, -13);
  ctx.lineTo(-9, -13);
  ctx.lineTo(-5, -4);
  ctx.lineTo(-11, -3);
  ctx.lineTo(-13, 3);
  ctx.lineTo(-5, 4);
  ctx.lineTo(-9, 13);
  ctx.lineTo(-6, 13);
  ctx.lineTo(4, 6);
  ctx.closePath();
  ctx.fillStyle = '#eaf6ff';
  ctx.fill();
  ctx.strokeStyle = '#5fe6ff';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // cockpit
  ctx.fillStyle = '#2b6f8a';
  ctx.beginPath();
  ctx.ellipse(6, 0, 4, 2.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#aef3ff';
  ctx.beginPath();
  ctx.arc(7.5, 0, 1.4, 0, TAU);
  ctx.fill();

  // thruster flare: layered plume out of the tail
  if (ship.flame > 0.02) {
    const flick = Math.sin(t * 42) * 1.6 + Math.sin(t * 91) * 0.9;
    const len = 10 + ship.flame * 13 + flick;
    const g = ctx.createLinearGradient(-12, 0, -12 - len, 0);
    g.addColorStop(0, `rgba(215,250,255,${0.98 * ship.flame})`);
    g.addColorStop(0.35, `rgba(110,215,255,${0.78 * ship.flame})`);
    g.addColorStop(1, 'rgba(60,140,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-11, -3.9);
    ctx.lineTo(-11 - len, 0);
    ctx.lineTo(-11, 3.9);
    ctx.closePath();
    ctx.fill();

    // white-hot core
    const coreLen = len * 0.52;
    const cg = ctx.createLinearGradient(-12, 0, -12 - coreLen, 0);
    cg.addColorStop(0, `rgba(255,255,255,${0.95 * ship.flame})`);
    cg.addColorStop(1, 'rgba(180,240,255,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-11, -1.7);
    ctx.lineTo(-11 - coreLen, 0);
    ctx.lineTo(-11, 1.7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // shield shimmer if recently damaged
  const sinceHit = state.now - ship.lastDamageAt;
  if (sinceHit < 0.5) {
    ctx.strokeStyle = `rgba(255,123,138,${0.5 * (1 - sinceHit / 0.5)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 84, 0, TAU);
    ctx.stroke();
  }
}

function drawScanRing(renderer, state) {
  const scan = state.scan;
  if (!scan.target && !scan.hovered) return;
  const target = scan.target || scan.hovered;
  const p = worldToScreen(renderer, target.x, target.y);
  const { ctx } = renderer;
  const baseR = target.radius + 14;
  const pulse = scan.pulse;

  ctx.save();
  if (scan.hovered === target && !scan.active) {
    ctx.strokeStyle = 'rgba(95,230,255,0.32)';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, baseR, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (scan.active) {
    const progress = scan.progress;
    ctx.strokeStyle = 'rgba(95,230,255,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, baseR, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = '#5fe6ff';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#5fe6ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y, baseR, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
    ctx.stroke();
    ctx.shadowBlur = 0;

    const sweep = -Math.PI / 2 + TAU * progress;
    const sx = p.x + Math.cos(sweep) * baseR;
    const sy = p.y + Math.sin(sweep) * baseR;
    ctx.fillStyle = '#d7fbff';
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, TAU);
    ctx.fill();
  }

  if (pulse > 0) {
    ctx.strokeStyle = `rgba(95,230,255,${0.18 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, baseR + (1 - pulse) * 60, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVignette(renderer, state) {
  const { ctx } = renderer;
  const g = ctx.createRadialGradient(
    renderer.width / 2, renderer.height / 2, renderer.height * 0.35,
    renderer.width / 2, renderer.height / 2, renderer.height * 0.85
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, renderer.width, renderer.height);

  // damage flash overlay
  const ship = state.ship;
  const sinceHit = state.now - ship.lastDamageAt;
  if (sinceHit < 0.4) {
    ctx.fillStyle = `rgba(200,40,60,${0.22 * (1 - sinceHit / 0.4)})`;
    ctx.fillRect(0, 0, renderer.width, renderer.height);
  }
}

// ---------------- minimap / map ----------------

export function drawMinimap(canvas, state) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a1626');
  bg.addColorStop(1, '#060d18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const { cluster, ship } = state;
  const bounds = cluster.bounds;
  const pad = 8;
  const sx = (W - pad * 2) / bounds.w;
  const sy = (H - pad * 2) / bounds.h;
  const s = Math.min(sx, sy);
  const ox = pad + ((W - pad * 2) - bounds.w * s) / 2;
  const oy = pad + ((H - pad * 2) - bounds.h * s) / 2;
  const tx = (x) => ox + x * s;
  const ty = (y) => oy + y * s;

  // grid
  ctx.strokeStyle = 'rgba(95,230,255,0.08)';
  ctx.lineWidth = 0.5;
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(ox + (bounds.w / 6) * i * s, oy);
    ctx.lineTo(ox + (bounds.w / 6) * i * s, oy + bounds.h * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox, oy + (bounds.h / 6) * i * s);
    ctx.lineTo(ox + bounds.w * s, oy + (bounds.h / 6) * i * s);
    ctx.stroke();
  }

  // systems: faint hubs
  for (const system of cluster.systems) {
    ctx.fillStyle = 'rgba(120,150,180,0.18)';
    ctx.beginPath();
    ctx.arc(tx(system.x), ty(system.y), 2.4, 0, TAU);
    ctx.fill();
  }

  // planets: tiny dots, bright when catalogued
  for (const planet of cluster.planets) {
    ctx.fillStyle = planet.scanned ? '#8df4ff' : 'rgba(150,180,205,0.7)';
    ctx.beginPath();
    ctx.arc(tx(planet.x), ty(planet.y), planet.scanned ? 2.6 : 1.6, 0, TAU);
    ctx.fill();
  }

  // revealed sites
  for (const site of cluster.sites) {
    if (site.hidden) continue;
    if (site.kind === 'depot') {
      ctx.fillStyle = '#ffc266';
      ctx.fillRect(tx(site.x) - 2, ty(site.y) - 2, 4, 4);
    } else if (site.kind === 'wreck' || site.kind === 'signal' || site.kind === 'wormhole') {
      ctx.fillStyle = '#c48bff';
      ctx.beginPath();
      ctx.moveTo(tx(site.x), ty(site.y) - 3);
      ctx.lineTo(tx(site.x) + 3, ty(site.y));
      ctx.lineTo(tx(site.x), ty(site.y) + 3);
      ctx.lineTo(tx(site.x) - 3, ty(site.y));
      ctx.closePath();
      ctx.fill();
    }
  }

  // beacon
  const bx = tx(cluster.beacon.x);
  const by = ty(cluster.beacon.y);
  ctx.strokeStyle = '#ffd694';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const x = bx + Math.cos(a) * 4;
    const y = by + Math.sin(a) * 4;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  // ship + heading
  const shpx = tx(ship.x);
  const shpy = ty(ship.y);
  ctx.fillStyle = '#eafaff';
  ctx.beginPath();
  ctx.arc(shpx, shpy, 2.6, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(95,230,255,0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(shpx, shpy);
  ctx.lineTo(shpx + Math.cos(ship.angle) * 9, shpy + Math.sin(ship.angle) * 9);
  ctx.stroke();

  // beacon direction arrow at minimap edge if off-view
  const dx = cluster.beacon.x - ship.x;
  const dy = cluster.beacon.y - ship.y;
  const ang = Math.atan2(dy, dx);
  const ex = shpx + Math.cos(ang) * 22;
  const ey = shpy + Math.sin(ang) * 22;
  if (ex > 2 && ex < W - 2 && ey > 2 && ey < H - 2) {
    ctx.fillStyle = 'rgba(255,214,148,0.9)';
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(ang - 0.4) * 5, ey - Math.sin(ang - 0.4) * 5);
    ctx.lineTo(ex - Math.cos(ang + 0.4) * 5, ey - Math.sin(ang + 0.4) * 5);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Route-decision map: while the Vela current decision is open, the map opens on the start
 * sector instead of the whole cluster, so the depot branch and the free current branch read
 * large and bright. The ordinary cluster map returns once the current has been ridden.
 */
function drawRouteDecisionMap(renderer, state) {
  const { ctx } = renderer;
  const W = renderer.width;
  const H = renderer.height;
  const { cluster, ship } = state;
  const cur = cluster.current;
  const ember = cluster.emberCurrent;
  const relay = cluster.relayK;
  const depot = cluster.depots[0];
  const prompt = cluster.planets.find((p) => p.mapsCurrent);
  const gate = cluster.kestrelGate;

  const bg = ctx.createRadialGradient(W * 0.48, H * 0.52, 80, W * 0.48, H * 0.52, W * 0.72);
  bg.addColorStop(0, 'rgba(14,38,70,0.97)');
  bg.addColorStop(1, 'rgba(3,7,15,0.99)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const points = [
    { x: 1450, y: 5350 }, { x: cur.ax, y: cur.ay }, { x: cur.bx, y: cur.by },
    ember ? { x: ember.ax, y: ember.ay } : null, ember ? { x: ember.bx, y: ember.by } : null,
    { x: depot.x, y: depot.y }, { x: relay.x, y: relay.y }, { x: ship.x, y: ship.y },
    prompt ? { x: prompt.x, y: prompt.y } : null,
    gate ? { x: gate.x, y: gate.y } : null,
  ].filter(Boolean);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const q of points) {
    minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
    minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
  }
  const worldW = Math.max(1800, maxX - minX + 430);
  const worldH = Math.max(900, maxY - minY + 360);
  const padX = 64, padTop = 150, padBot = 78;
  const s = Math.min((W - padX * 2) / worldW, (H - padTop - padBot) / worldH);
  const ox = (W - worldW * s) / 2 - minX * s + 215 * s;
  const oy = padTop + ((H - padTop - padBot) - worldH * s) / 2 - minY * s + 180 * s;
  const tx = (x) => ox + x * s;
  const ty = (y) => oy + y * s;

  // grid
  ctx.strokeStyle = 'rgba(95,230,255,0.18)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 9; i++) {
    const gx = tx(minX - 215 + ((worldW) / 9) * i);
    ctx.beginPath(); ctx.moveTo(gx, padTop); ctx.lineTo(gx, H - padBot); ctx.stroke();
  }
  for (let i = 1; i < 7; i++) {
    const gy = ty(minY - 180 + ((worldH) / 7) * i);
    ctx.beginPath(); ctx.moveTo(padX, gy); ctx.lineTo(W - padX, gy); ctx.stroke();
  }

  // title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eafaff';
  ctx.font = '700 30px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('THREE WAYS OUT OF KESTREL ANCHORAGE', W / 2, 108);
  ctx.font = '11px "SF Mono", Consolas, monospace';
  ctx.fillStyle = 'rgba(157,192,214,0.9)';
  ctx.fillText('DEPOT REFUELS · VELA IS FREE · EMBER TRADES HULL FOR FUEL', W / 2, 130);

  // prompt planet
  if (prompt) {
    drawPlanetBody(ctx, tx(prompt.x), ty(prompt.y), Math.max(24, prompt.radius * s * 1.25), prompt.type, prompt.seed, renderer.time);
    ctx.fillStyle = 'rgba(200,228,242,0.82)';
    ctx.font = '10px "SF Mono", Consolas, monospace';
    ctx.fillText('KESTREL ANCHORAGE I', tx(prompt.x), ty(prompt.y) + prompt.radius * s * 1.25 + 18);
  }

  // route lines from the ship
  const shX = tx(ship.x), shY = ty(ship.y);
  if (depot) {
    ctx.save();
    ctx.setLineDash([12, 9]);
    ctx.strokeStyle = 'rgba(255,194,102,0.78)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(tx(depot.x), ty(depot.y)); ctx.stroke();
    ctx.restore();
  }
  if (cur) {
    ctx.save();
    ctx.strokeStyle = 'rgba(150,242,255,0.9)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(tx(cur.ax), ty(cur.ay)); ctx.stroke();
    ctx.restore();
  }
  if (ember) {
    ctx.save();
    ctx.setLineDash([9, 7]);
    ctx.strokeStyle = 'rgba(255,150,110,0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(tx(ember.ax), ty(ember.ay)); ctx.stroke();
    ctx.restore();
  }

  // Vela current corridor, thick and animated
  if (cur) {
    const ax = tx(cur.ax), ay = ty(cur.ay), bx = tx(cur.bx), by = ty(cur.by);
    const ang = Math.atan2(by - ay, bx - ax);
    const nx = Math.cos(ang + Math.PI / 2), ny = Math.sin(ang + Math.PI / 2);
    const width = Math.max(34, cur.width * s * 2.2);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createLinearGradient(ax, ay, bx, by);
    grad.addColorStop(0, 'rgba(90,220,255,0.5)');
    grad.addColorStop(0.55, 'rgba(120,200,255,0.36)');
    grad.addColorStop(1, 'rgba(180,150,255,0.5)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.setLineDash([18, 12]);
    ctx.lineDashOffset = -(renderer.time * 110) % 30;
    ctx.strokeStyle = 'rgba(220,252,255,0.86)';
    ctx.lineWidth = 4;
    for (const off of [-0.36, 0, 0.36]) {
      ctx.beginPath();
      ctx.moveTo(ax + nx * width * off, ay + ny * width * off);
      ctx.lineTo(bx + nx * width * off, by + ny * width * off);
      ctx.stroke();
    }
    ctx.restore();
    // arrowhead at Relay K
    ctx.fillStyle = '#bff7ff';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - Math.cos(ang - 0.42) * 26, by - Math.sin(ang - 0.42) * 26);
    ctx.lineTo(bx - Math.cos(ang + 0.42) * 26, by - Math.sin(ang + 0.42) * 26);
    ctx.closePath(); ctx.fill();
  }

  // Ember current corridor: the risky twin, warm and faster-flowing on the map.
  if (ember) {
    const ax = tx(ember.ax), ay = ty(ember.ay), bx = tx(ember.bx), by = ty(ember.by);
    const ang = Math.atan2(by - ay, bx - ax);
    const nx = Math.cos(ang + Math.PI / 2), ny = Math.sin(ang + Math.PI / 2);
    const width = Math.max(28, ember.width * s * 2.2);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createLinearGradient(ax, ay, bx, by);
    grad.addColorStop(0, 'rgba(255,140,90,0.58)');
    grad.addColorStop(0.55, 'rgba(255,110,80,0.4)');
    grad.addColorStop(1, 'rgba(255,190,130,0.56)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -(renderer.time * 150) % 22;
    ctx.strokeStyle = 'rgba(255,225,190,0.9)';
    ctx.lineWidth = 3;
    for (const off of [-0.36, 0, 0.36]) {
      ctx.beginPath();
      ctx.moveTo(ax + nx * width * off, ay + ny * width * off);
      ctx.lineTo(bx + nx * width * off, by + ny * width * off);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#ffc9a6';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - Math.cos(ang - 0.42) * 22, by - Math.sin(ang - 0.42) * 22);
    ctx.lineTo(bx - Math.cos(ang + 0.42) * 22, by - Math.sin(ang + 0.42) * 22);
    ctx.closePath(); ctx.fill();
  }

  // depot marker
  if (depot) {
    const dx2 = tx(depot.x), dy2 = ty(depot.y);
    const pulse = 0.6 + 0.4 * Math.sin(renderer.time * 2.4);
    ctx.fillStyle = 'rgba(255,194,102,0.18)';
    ctx.beginPath(); ctx.arc(dx2, dy2, 34 + pulse * 8, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(dx2, dy2); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffc266';
    ctx.fillRect(-11, -11, 22, 22);
    ctx.strokeStyle = '#fff0cf'; ctx.lineWidth = 2; ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    ctx.fillStyle = '#ffe4ad';
    ctx.font = '700 17px "SF Mono", Consolas, monospace';
    ctx.fillText(depot.name, dx2, dy2 + 40);
    ctx.fillStyle = 'rgba(255,214,148,0.92)';
    ctx.font = '13px "SF Mono", Consolas, monospace';
    ctx.fillText('~12 FUEL · REFUEL', dx2, dy2 + 58);
  }

  // Relay K marker
  if (relay) {
    const rx = tx(relay.x), ry = ty(relay.y);
    const pulse = 0.6 + 0.4 * Math.sin(renderer.time * 3.1);
    const g = ctx.createRadialGradient(rx, ry - 18, 0, rx, ry - 18, 52);
    g.addColorStop(0, `rgba(255,227,154,${0.75 * pulse})`);
    g.addColorStop(1, 'rgba(196,139,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(rx, ry - 18, 52, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffe39a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx - 10, ry + 24); ctx.lineTo(rx - 3, ry - 26); ctx.lineTo(rx + 8, ry - 38); ctx.lineTo(rx + 13, ry - 8); ctx.lineTo(rx + 8, ry + 24);
    ctx.stroke();
    ctx.fillStyle = '#ffe39a';
    ctx.font = '700 19px "SF Mono", Consolas, monospace';
    ctx.fillText('RELAY K', rx, ry + 50);
    ctx.fillStyle = 'rgba(255,227,154,0.9)';
    ctx.font = '13px "SF Mono", Consolas, monospace';
    ctx.fillText('RUIN · CURRENT ARRIVAL', rx, ry + 68);
  }

  // gate if the relay has already been surveyed
  if (gate && !gate.hidden) {
    const gx = tx(gate.x), gy = ty(gate.y);
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = `rgba(200,140,255,${0.7 - i * 0.13})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(gx, gy, 12 + i * 7, renderer.time * (0.6 + i * 0.2), renderer.time * (0.6 + i * 0.2) + Math.PI * 1.4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(220,180,255,0.95)';
    ctx.font = '12px "SF Mono", Consolas, monospace';
    ctx.fillText('KESTREL GATE', gx, gy + 44);
  }

  // labels for the two branches, on dark plates so they stay legible when the sheet shrinks
  const plate = (text, x, y, font, color) => {
    ctx.font = font;
    const w = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(3,9,18,0.82)';
    ctx.fillRect(x - w / 2 - 9, y - 15, w + 18, 24);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 2);
  };
  if (depot) {
    plate('DEPOT K-12 · ~12 FUEL', (shX + tx(depot.x)) / 2, (shY + ty(depot.y)) / 2 - 16,
      '700 15px "SF Mono", Consolas, monospace', '#ffd694');
  }
  const midCurX = (tx(cur.ax) + tx(cur.bx)) / 2;
  const midCurY = (ty(cur.ay) + ty(cur.by)) / 2;
  plate('VELA CURRENT · FREE → RELAY K', midCurX, midCurY - 20,
    '700 15px "SF Mono", Consolas, monospace', '#9ff3ff');
  if (ember) {
    const midEmberX = (tx(ember.ax) + tx(ember.bx)) / 2;
    const midEmberY = (ty(ember.ay) + ty(ember.by)) / 2;
    plate('EMBER CURRENT · HULL -20 → FUEL +18', midEmberX, midEmberY + 62,
      '700 15px "SF Mono", Consolas, monospace', '#ffb08a');
  }

  // ship chevron
  const pulse = 0.5 + 0.5 * Math.sin(renderer.time * 3);
  const shg = ctx.createRadialGradient(shX, shY, 0, shX, shY, 48);
  shg.addColorStop(0, 'rgba(95,230,255,0.55)');
  shg.addColorStop(1, 'rgba(95,230,255,0)');
  ctx.fillStyle = shg;
  ctx.beginPath(); ctx.arc(shX, shY, 48, 0, TAU); ctx.fill();
  ctx.save();
  ctx.translate(shX, shY);
  ctx.rotate(ship.angle);
  ctx.scale(1.8, 1.8);
  ctx.fillStyle = '#eafaff';
  ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3, 0); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5fe6ff'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(95,230,255,0.9)';
  ctx.font = '10px "SF Mono", Consolas, monospace';
  ctx.fillText('KESTREL-9', shX, shY - 34);

  // fuel + hull plate, bottom-left: the branch's two currencies side by side
  const fuel = Math.round(ship.fuel), maxFuel = Math.round(ship.maxFuel);
  const hull = Math.round(ship.hull), maxHull = Math.round(ship.maxHull);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(9,20,36,0.9)';
  ctx.fillRect(padX, H - 78, 330, 56);
  ctx.strokeStyle = 'rgba(110,236,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(padX, H - 78, 330, 56);
  ctx.fillStyle = 'rgba(157,192,214,0.9)';
  ctx.font = '10px "SF Mono", Consolas, monospace';
  ctx.fillText('FUEL', padX + 12, H - 60);
  ctx.fillText('HULL', padX + 172, H - 60);
  ctx.fillStyle = '#ffcf7a';
  ctx.font = '700 18px "SF Mono", Consolas, monospace';
  ctx.fillText(fuel + ' / ' + maxFuel, padX + 12, H - 40);
  ctx.fillStyle = '#ff9a8a';
  ctx.fillText(hull + ' / ' + maxHull, padX + 172, H - 40);
  ctx.fillStyle = 'rgba(255,176,138,0.9)';
  ctx.font = '10px "SF Mono", Consolas, monospace';
  ctx.fillText('EMBER TRADE: HULL -20 ↔ FUEL +18', padX + 12, H - 27);
  ctx.fillStyle = 'rgba(157,192,214,0.75)';
  ctx.font = '10px "SF Mono", Consolas, monospace';
  ctx.fillText('TAB / ESC TO CLOSE', W - padX - 128, H - 36);
}

/** Full-screen cluster map. Drawn onto the main canvas when the map overlay is open. */
export function drawClusterMap(renderer, state, view) {
  const { ctx } = renderer;
  const W = renderer.width;
  const H = renderer.height;
  const { cluster, ship } = state;

  if (cluster.current && cluster.current.revealed && cluster.relayK && !cluster.relayK.arrived) {
    drawRouteDecisionMap(renderer, state);
    return;
  }

  ctx.save();
  const mg = ctx.createRadialGradient(W * 0.5, H * 0.5, 60, W * 0.5, H * 0.5, W * 0.7);
  mg.addColorStop(0, 'rgba(9,20,38,0.94)');
  mg.addColorStop(1, 'rgba(2,5,12,0.96)');
  ctx.fillStyle = mg;
  ctx.fillRect(0, 0, W, H);

  const pad = 70;
  const mapW = W - pad * 2;
  const mapH = H - pad * 2 - 40;
  const bounds = cluster.bounds;
  const s = Math.min(mapW / bounds.w, mapH / bounds.h);
  const ox = pad + (mapW - bounds.w * s) / 2;
  const oy = pad + 30 + (mapH - bounds.h * s) / 2;
  const tx = (x) => ox + x * s;
  const ty = (y) => oy + y * s;

  // nebula washes on the map
  for (const neb of cluster.sky.nebulae) {
    const g = ctx.createRadialGradient(tx(neb.x), ty(neb.y), 0, tx(neb.x), ty(neb.y), neb.r * s * 1.3);
    g.addColorStop(0, hexA(neb.color, 0.18));
    g.addColorStop(1, hexA(neb.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(tx(neb.x), ty(neb.y), neb.r * s * 1.3, 0, TAU);
    ctx.fill();
  }

  // grid
  ctx.strokeStyle = 'rgba(95,230,255,0.16)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(ox + (bounds.w / 8) * i * s, oy);
    ctx.lineTo(ox + (bounds.w / 8) * i * s, oy + bounds.h * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox, oy + (bounds.h / 8) * i * s);
    ctx.lineTo(ox + bounds.w * s, oy + (bounds.h / 8) * i * s);
    ctx.stroke();
  }

  // systems: hub markers with names, so the map reads as charted space
  ctx.font = '9px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  for (const system of cluster.systems) {
    const sx = tx(system.x);
    const sy = ty(system.y);
    ctx.strokeStyle = 'rgba(127,162,184,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(159,199,219,0.6)';
    ctx.fillText(system.name, sx, sy - 8);
  }

  // planets — type-coloured so the cluster reads as places, not dots
  const TYPE_COLORS = {
    rocky: '#b9a892', ocean: '#5fc6e6', gas: '#e2b06a',
    ice: '#bfe9ff', volcanic: '#ff7a45', ringed: '#f0cf9a',
  };
  for (const planet of cluster.planets) {
    const px = tx(planet.x);
    const py = ty(planet.y);
    const r = Math.max(3, planet.radius * s * 1.9);
    const col = TYPE_COLORS[planet.type] || '#9fc7db';
    if (planet.scanned) {
      const gg = ctx.createRadialGradient(px, py, 0, px, py, r * 3.2);
      gg.addColorStop(0, 'rgba(95,230,255,0.5)');
      gg.addColorStop(1, 'rgba(95,230,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(px, py, r * 3.2, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = planet.scanned ? '#9ff3ff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = planet.scanned ? 1.6 : 0.8;
    ctx.beginPath();
    ctx.arc(px, py, r + 1, 0, TAU);
    ctx.stroke();
    if (planet.scanned) {
      ctx.fillStyle = '#bff7ff';
      ctx.beginPath();
      ctx.arc(px, py, r * 0.45, 0, TAU);
      ctx.fill();
    }
  }

  // hazards
  for (const h of cluster.hazards) {
    if (h.kind === 'radiation' && h.revealed) {
      ctx.fillStyle = 'rgba(110,255,160,0.10)';
      ctx.strokeStyle = 'rgba(110,255,160,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(tx(h.x), ty(h.y), h.radius * s, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
  }

  // sites
  for (const site of cluster.sites) {
    if (site.hidden) continue;
    if (site.kind === 'depot') {
      ctx.fillStyle = '#ffc266';
      ctx.save();
      ctx.translate(tx(site.x), ty(site.y));
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,214,148,0.8)';
      ctx.font = '8px "SF Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(site.name, tx(site.x), ty(site.y) + 16);
    } else if (site.kind === 'wreck' || site.kind === 'signal' || site.kind === 'wormhole') {
      ctx.fillStyle = '#c48bff';
      ctx.beginPath();
      ctx.moveTo(tx(site.x), ty(site.y) - 4);
      ctx.lineTo(tx(site.x) + 4, ty(site.y));
      ctx.lineTo(tx(site.x), ty(site.y) + 4);
      ctx.lineTo(tx(site.x) - 4, ty(site.y));
      ctx.closePath();
      ctx.fill();
    }
  }

  // beacon
  const bx = tx(cluster.beacon.x);
  const by = ty(cluster.beacon.y);
  const bg = ctx.createRadialGradient(bx, by, 0, bx, by, 40);
  bg.addColorStop(0, 'rgba(255,225,160,0.4)');
  bg.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(bx, by, 40, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#ffd694';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const x = bx + Math.cos(a) * 9;
    const y = by + Math.sin(a) * 9;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,214,148,0.9)';
  ctx.font = '10px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CORE BEACON', bx, by + 28);

  // planned routes: show the current branch and the depot branch as two options with fuel cost.
  const shX = tx(ship.x);
  const shY = ty(ship.y);

  let nearestDepot = null;
  let ndd = Infinity;
  for (const d of cluster.depots) {
    const dd = Math.hypot(d.x - ship.x, d.y - ship.y);
    if (dd < ndd) { ndd = dd; nearestDepot = d; }
  }
  const fuelPerDist = 3 / 118; // thrust burn per second / thrust accel -> fuel per px of ideal burn
  const legFuel = (tx0, ty0) => Math.max(1, Math.round(Math.hypot(tx0 - ship.x, ty0 - ship.y) * fuelPerDist * 1.15));

  // depot branch (amber, dashed): refuel, costs fuel to reach
  if (nearestDepot) {
    ctx.setLineDash([7, 7]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255,194,102,0.55)';
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(tx(nearestDepot.x), ty(nearestDepot.y));
    ctx.stroke();
    ctx.setLineDash([]);
    const midX = (shX + tx(nearestDepot.x)) / 2;
    const midY = (shY + ty(nearestDepot.y)) / 2;
    ctx.fillStyle = 'rgba(255,214,148,0.95)';
    ctx.font = '9px "SF Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DEPOT · ~' + legFuel(nearestDepot.x, nearestDepot.y) + ' FUEL', midX, midY - 6);
  }

  // current branch (cyan arrow): free impulse past the depot to Relay K
  const cur = cluster.current;
  if (cur && cur.revealed) {
    ctx.save();
    ctx.strokeStyle = 'rgba(140,240,255,0.8)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(tx(cur.ax), ty(cur.ay));
    ctx.lineTo(tx(cur.bx), ty(cur.by));
    ctx.stroke();
    ctx.setLineDash([]);
    // arrowhead at the far mouth
    const ang = Math.atan2(ty(cur.by) - ty(cur.ay), tx(cur.bx) - tx(cur.ax));
    const ex = tx(cur.bx);
    const ey = ty(cur.by);
    ctx.fillStyle = '#9ff3ff';
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(ang - 0.42) * 14, ey - Math.sin(ang - 0.42) * 14);
    ctx.lineTo(ex - Math.cos(ang + 0.42) * 14, ey - Math.sin(ang + 0.42) * 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(160,244,255,0.95)';
    ctx.font = '9px "SF Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    const cx0 = (tx(cur.ax) + tx(cur.bx)) / 2;
    const cy0 = (ty(cur.ay) + ty(cur.by)) / 2;
    ctx.fillText('VELA CURRENT · FREE → RELAY K', cx0, cy0 + 16);
    ctx.restore();
  }

  // route to highlighted system if any
  if (view && view.routeTo) {
    ctx.strokeStyle = 'rgba(95,230,255,0.45)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(tx(view.routeTo.x), ty(view.routeTo.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // ship
  const pulse = 0.5 + 0.5 * Math.sin(renderer.time * 3);
  const shg = ctx.createRadialGradient(shX, shY, 0, shX, shY, 34);
  shg.addColorStop(0, 'rgba(95,230,255,0.5)');
  shg.addColorStop(1, 'rgba(95,230,255,0)');
  ctx.fillStyle = shg;
  ctx.beginPath();
  ctx.arc(shX, shY, 34, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = `rgba(95,230,255,${0.5 + pulse * 0.4})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(shX, shY, 12 + pulse * 5, 0, TAU);
  ctx.stroke();
  // hull chevron pointing along heading
  ctx.save();
  ctx.translate(shX, shY);
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#eafaff';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -6);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5fe6ff';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// ---------------- helpers ----------------

function hexA(hex, a) {
  const v = hex.replace('#', '');
  const r = parseInt(v.substring(0, 2), 16);
  const g = parseInt(v.substring(2, 4), 16);
  const b = parseInt(v.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function lighten(hex, amt) {
  const v = hex.replace('#', '');
  let r = parseInt(v.substring(0, 2), 16);
  let g = parseInt(v.substring(2, 4), 16);
  let b = parseInt(v.substring(4, 6), 16);
  r = Math.min(255, Math.round(r + (255 - r) * amt));
  g = Math.min(255, Math.round(g + (255 - g) * amt));
  b = Math.min(255, Math.round(b + (255 - b) * amt));
  return `rgb(${r},${g},${b})`;
}
