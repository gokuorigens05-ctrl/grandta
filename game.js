"use strict";

/* ============================================================
   GrandTA - jogo top-down simples (visão de cima)
   Controles:
     WASD / Setas ... andar ou dirigir
     E .............. entrar / sair do carro
     ESPAÇO ......... freio de mão (no carro)
     ESC ............ pausa e volta ao menu
   Objetivo: atropele pedestres para ganhar pontos.
   ============================================================ */

// ---------- Configuração do mundo ----------
const CELL = 300;          // tamanho de cada quarteirão + rua
const ROAD = 100;          // largura da rua
const GRID = 10;           // 10 x 10 quarteirões
const WORLD = CELL * GRID; // 3000 x 3000
const INSET = 14;          // calçada ao redor dos prédios

const NUM_CARS = 25;
const NUM_PEDS = 70;
const TAU = Math.PI * 2;

// ---------- Canvas ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
let W = 0, H = 0;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

// ---------- Utilidades ----------
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// Clareia (amt > 0) ou escurece (amt < 0) uma cor "#rrggbb". Devolve "rgb(...)".
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const target = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const r = Math.round(((n >> 16) & 255) * (1 - p) + target * p);
  const g = Math.round(((n >> 8) & 255) * (1 - p) + target * p);
  const b = Math.round((n & 255) * (1 - p) + target * p);
  return "rgb(" + r + "," + g + "," + b + ")";
}

// Caminho de retângulo com cantos arredondados (não preenche, só cria o caminho)
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- Prédios ----------
const ROOF_COLORS = ["#7a8594", "#9a5d4e", "#cdb88f", "#566f94", "#5f8573", "#74608c", "#4b4f5c", "#8c8f99"];

// Equipamentos no telhado (ar-condicionado, claraboia, caixa d'água), sem sobreposição
function makeRoofDetails(w, h) {
  const items = [];
  const want = 2 + Math.floor(rand(0, 3));
  for (let n = 0; n < want; n++) {
    const type = ["ac", "ac", "sky", "tank"][Math.floor(rand(0, 4))];
    const iw = type === "sky" ? 38 : 22;
    const ih = type === "sky" ? 24 : (type === "tank" ? 22 : 16);
    for (let t = 0; t < 12; t++) {
      const x = rand(14, w - 14 - iw);
      const y = rand(14, h - 14 - ih);
      const clash = items.some(o =>
        x < o.x + o.w + 8 && x + iw + 8 > o.x && y < o.y + o.h + 8 && y + ih + 8 > o.y);
      if (!clash) { items.push({ type, x, y, w: iw, h: ih }); break; }
    }
  }
  return items;
}

const buildings = [];
for (let i = 0; i < GRID; i++) {
  for (let j = 0; j < GRID; j++) {
    const bx = i * CELL + ROAD;
    const by = j * CELL + ROAD;
    const size = CELL - ROAD; // 200
    const bw = size - INSET * 2;
    const roof = ROOF_COLORS[Math.floor(rand(0, ROOF_COLORS.length))];
    buildings.push({
      block: { x: bx, y: by, w: size, h: size },               // calçada
      x: bx + INSET, y: by + INSET, w: bw, h: bw,              // prédio (colisão)
      roof,
      wall: shade(roof, -0.32),
      parapet: shade(roof, -0.2),
      style: Math.floor(rand(0, 3)),
      details: makeRoofDetails(bw, bw)
    });
  }
}

// Árvores nas calçadas (só enfeite, sem colisão)
const trees = [];
for (const b of buildings) {
  const bl = b.block;
  const mid = INSET / 2;
  for (let o = 24; o <= bl.w - 24; o += 44) {
    const spots = [
      [bl.x + o, bl.y + mid],
      [bl.x + o, bl.y + bl.h - mid],
      [bl.x + mid, bl.y + o],
      [bl.x + bl.w - mid, bl.y + o]
    ];
    for (const s of spots) {
      if (Math.random() < 0.4) {
        trees.push({
          x: s[0], y: s[1], r: rand(6.5, 9),
          dark: shade("#2f6b3f", rand(-0.15, 0.1)),
          light: shade("#3f8a52", rand(-0.1, 0.15))
        });
      }
    }
  }
}

// Empurra um círculo para fora de um retângulo. Retorna true se houve colisão.
function resolveCircleRect(o, r, rect) {
  const cx = clamp(o.x, rect.x, rect.x + rect.w);
  const cy = clamp(o.y, rect.y, rect.y + rect.h);
  const dx = o.x - cx;
  const dy = o.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return false;

  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    const push = r - d;
    o.x += (dx / d) * push;
    o.y += (dy / d) * push;
  } else {
    // centro dentro do retângulo: sai pelo lado mais próximo
    const left = o.x - rect.x;
    const right = rect.x + rect.w - o.x;
    const top = o.y - rect.y;
    const bottom = rect.y + rect.h - o.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) o.x = rect.x - r;
    else if (m === right) o.x = rect.x + rect.w + r;
    else if (m === top) o.y = rect.y - r;
    else o.y = rect.y + rect.h + r;
  }
  return true;
}

function collidesBuilding(x, y, r) {
  for (const b of buildings) {
    const cx = clamp(x, b.x, b.x + b.w);
    const cy = clamp(y, b.y, b.y + b.h);
    if (dist(x, y, cx, cy) < r) return true;
  }
  return false;
}

function collideWorld(o, r, rects = buildings) {
  let hit = false;
  for (const b of rects) {
    if (resolveCircleRect(o, r, b)) hit = true;
  }
  const minV = r, maxV = WORLD - r;
  if (o.x < minV) { o.x = minV; hit = true; }
  if (o.x > maxV) { o.x = maxV; hit = true; }
  if (o.y < minV) { o.y = minV; hit = true; }
  if (o.y > maxV) { o.y = maxV; hit = true; }
  return hit;
}

// ---------- Entrada ----------
const keys = {};
let enterPressed = false;
let state = "menu"; // "menu", "playing" ou "map"

window.addEventListener("keydown", (e) => {
  if (state === "menu") return; // no menu, quem cuida das teclas é a parte do menu
  if (e.code === "Escape") {
    if (!e.repeat) { if (state === "map") closeMap(); else openMenu(); }
    return;
  }
  if (e.code === "KeyM") {
    if (!e.repeat) { if (state === "map") closeMap(); else openMap(); }
    return;
  }
  const block = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];
  if (block.includes(e.code)) e.preventDefault();
  if (e.code === "KeyE" && !e.repeat && state === "playing") enterPressed = true;
  keys[e.code] = true;
});
window.addEventListener("keyup", (e) => { keys[e.code] = false; });
window.addEventListener("blur", () => { for (const k in keys) keys[k] = false; });

const up = () => keys["KeyW"] || keys["ArrowUp"];
const down = () => keys["KeyS"] || keys["ArrowDown"];
const left = () => keys["KeyA"] || keys["ArrowLeft"];
const right = () => keys["KeyD"] || keys["ArrowRight"];

// ---------- Jogador ----------
const player = {
  x: 50, y: 50, angle: 0, r: 8, speed: 170,
  car: null, phase: 0, moving: false
};
const PLAYER_LOOK = {
  skin: "#f0c8a0", shirt: "#f2c230", sleeve: "#d9a91c",
  shoe: "#15161c", hair: "#3a2a1c", hat: null
};

// ---------- Física dos carros (valores de um carro de passeio de verdade) ----------
// Escala: 1 metro = 10 pixels (um carro de 4,4 m tem 44 px)
const PX_PER_M = 10;
const G = 9.81;
const CAR = {
  mass: 1300,                          // kg
  wheelR: 0.31,                        // raio da roda (m)
  eff: 0.9,                            // perda na transmissão
  wheelbase: 2.7,                      // distância entre eixos (m)
  ratios: [0, 13.3, 8.4, 6.2, 5.0, 4.34], // marchas 1 a 5 (já com o diferencial)
  idle: 900, redline: 6500,            // rpm
  upshift: 6000, downshift: 2100,      // rpm da troca automática
  peakTorque: 200,                     // N·m
  maxTraction: 7100,                   // N (limite de aderência das rodas)
  cdA: 0.65, rho: 1.2, roll: 0.013,    // resistência do ar e dos pneus
  engineBrake: 0.7,                    // m/s² ao soltar o acelerador
  brake: 8.5,                          // m/s² (freio)
  handbrake: 6.5,                      // m/s² (freio de mão)
  reverseAccel: 3.0, reverseMax: 8,    // ré: m/s²  e  m/s (~29 km/h)
  maxLat: 22,                          // aderência lateral (m/s²): maior = carro mais ágil nas curvas
  maxSteer: 0.6                        // esterço máximo das rodas (rad)
};

function engineTorque(rpm) {
  if (rpm > CAR.redline) return 0;     // corte de giro
  const x = (rpm - 4200) / 4500;
  return CAR.peakTorque * Math.max(0.35, 1 - x * x);
}

function wheelRpm(v, gear) {
  return (Math.max(0, v) / CAR.wheelR) * CAR.ratios[gear] * 60 / TAU;
}

// ---------- Carros ----------
const CAR_COLORS = ["#d94f4f", "#4f8ad9", "#e0c040", "#4fbf6f", "#c0c0c8",
                    "#9b59b6", "#f08030", "#f2f2f2", "#2b2e36"];
const CAR_R = 15;
const cars = [];

function spawnCar() {
  for (let tries = 0; tries < 100; tries++) {
    const horizontal = Math.random() < 0.5;
    const lane = Math.floor(rand(0, GRID));
    const along = rand(150, WORLD - 150);
    const offset = rand(-22, 22);
    let x, y, angle;
    if (horizontal) {
      x = along; y = lane * CELL + ROAD / 2 + offset;
      angle = Math.random() < 0.5 ? 0 : Math.PI;
    } else {
      x = lane * CELL + ROAD / 2 + offset; y = along;
      angle = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2;
    }
    if (dist(x, y, player.x, player.y) < 120) continue;
    if (collidesBuilding(x, y, CAR_R)) continue;
    if (cars.some(c => dist(c.x, c.y, x, y) < 50)) continue;
    const color = CAR_COLORS[Math.floor(rand(0, CAR_COLORS.length))];
    cars.push({
      x, y, angle, speed: 0,           // speed em px/s (+ = para frente)
      color,
      cLight: shade(color, 0.22),
      cDark: shade(color, -0.25),
      cRoof: shade(color, -0.1),
      variant: Math.floor(rand(0, 3)), // 0 liso, 1 faixas, 2 teto solar
      gear: 1, shiftT: 0, rpm: CAR.idle, gearLabel: "N",
      steer: 0, wheelAngle: 0, braking: false
    });
    return;
  }
}
for (let i = 0; i < NUM_CARS; i++) spawnCar();

// ---------- Pedestres ----------
const SKIN_COLORS = ["#f2c9a0", "#e0a878", "#c68642", "#8d5524", "#ffdbac"];
const SHIRT_COLORS = ["#e74c3c", "#3498db", "#2ecc71", "#f1c40f", "#9b59b6", "#ecf0f1", "#e67e22", "#1abc9c"];
const HAIR_COLORS = ["#2b1d14", "#4a3020", "#7a5230", "#c9a063", "#1a1a1f", "#8a8a90"];
const peds = [];

function placePed(p) {
  for (let tries = 0; tries < 100; tries++) {
    const x = rand(20, WORLD - 20);
    const y = rand(20, WORLD - 20);
    if (collidesBuilding(x, y, 10)) continue;
    if (dist(x, y, player.x, player.y) < 60) continue;
    p.x = x; p.y = y;
    return;
  }
  p.x = 50; p.y = 250; // ponto seguro (cruzamento)
}

function pick(list) { return list[Math.floor(rand(0, list.length))]; }

function createPed() {
  const shirt = pick(SHIRT_COLORS);
  const p = {
    x: 0, y: 0, r: 7,
    dir: rand(0, TAU),
    speed: rand(30, 60),
    timer: rand(1, 4),
    phase: rand(0, TAU),
    look: {
      skin: pick(SKIN_COLORS),
      shirt,
      sleeve: shade(shirt, -0.18),
      shoe: "#1b1b22",
      hair: pick(HAIR_COLORS),
      hat: null,
      hatBrim: null
    },
    dead: false, deadTimer: 0
  };
  if (Math.random() < 0.18) {
    p.look.hat = pick(SHIRT_COLORS);
    p.look.hatBrim = shade(p.look.hat, -0.35);
  }
  placePed(p);
  return p;
}
for (let i = 0; i < NUM_PEDS; i++) peds.push(createPed());

// ---------- Estado do jogo ----------
let score = 0;
let kills = 0;
const splats = []; // manchas de sangue {x, y, life}

// ---------- Lógica ----------
function nearestCar(maxDist) {
  let best = null, bestD = maxDist;
  for (const c of cars) {
    const d = dist(player.x, player.y, c.x, c.y);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

// Escolhe a marcha certa para a velocidade atual (ao entrar num carro em movimento)
function selectGear(c) {
  const v = Math.max(0, c.speed / PX_PER_M);
  let g = 1;
  while (g < 5 && wheelRpm(v, g) > CAR.upshift) g++;
  c.gear = g;
  c.shiftT = 0;
}

function tryEnterExit() {
  if (player.car) {
    const c = player.car;
    // tenta sair pelos dois lados
    const sides = [Math.PI / 2, -Math.PI / 2];
    let placed = false;
    for (const s of sides) {
      const x = c.x + Math.cos(c.angle + s) * 32;
      const y = c.y + Math.sin(c.angle + s) * 32;
      if (!collidesBuilding(x, y, player.r) &&
          x > 10 && x < WORLD - 10 && y > 10 && y < WORLD - 10) {
        player.x = x; player.y = y;
        placed = true;
        break;
      }
    }
    if (!placed) { player.x = c.x; player.y = c.y; }
    player.car = null;
  } else {
    const c = nearestCar(55);
    if (c) {
      player.car = c;
      selectGear(c);
    }
  }
}

// Física do carro dirigido pelo jogador: motor, câmbio automático, freios e esterço.
function drivePhysics(c, dt, input) {
  let v = c.speed / PX_PER_M;            // m/s (+ frente, - ré)
  const throttle = input.throttle;
  c.braking = false;

  // --- câmbio automático ---
  if (v < 1) { c.gear = 1; c.shiftT = 0; }
  if (c.shiftT > 0) c.shiftT -= dt;
  let rpmWheel = wheelRpm(v, c.gear);
  if (c.shiftT <= 0) {
    if (throttle && rpmWheel > CAR.upshift && c.gear < 5) { c.gear++; c.shiftT = 0.25; }
    else if (rpmWheel < CAR.downshift && c.gear > 1) { c.gear--; c.shiftT = 0.1; }
  }
  rpmWheel = wheelRpm(v, c.gear);
  const engRpm = Math.max(rpmWheel, throttle ? 2200 : CAR.idle); // embreagem patina na saída

  // --- forças ---
  let driveForce = 0;
  let brakeDecel = 0;

  if (throttle) {
    if (v < -0.5) {
      brakeDecel = CAR.brake;            // andando de ré: o acelerador freia primeiro
    } else if (c.shiftT <= 0) {
      driveForce = Math.min(
        engineTorque(engRpm) * CAR.ratios[c.gear] * CAR.eff / CAR.wheelR,
        CAR.maxTraction
      );
    }
  } else if (input.brake && v > 0.5) {
    brakeDecel = CAR.brake;
    c.braking = true;
  }
  if (input.handbrake && Math.abs(v) > 0.1) {
    brakeDecel = Math.max(brakeDecel, CAR.handbrake);
    c.braking = true;
  }

  const drag = 0.5 * CAR.rho * CAR.cdA * v * Math.abs(v);
  const rolling = CAR.roll * CAR.mass * G * clamp(v / 0.5, -1, 1);
  let a = (driveForce - drag - rolling) / CAR.mass;

  if (!throttle && v > 1) a -= CAR.engineBrake; // freio-motor
  if (!throttle && input.brake && v <= 0.5) {   // ré
    a = -CAR.reverseAccel * clamp(1 - (-v) / CAR.reverseMax, 0, 1);
  }

  // --- integra a velocidade ---
  if (brakeDecel > 0) {
    const dv = brakeDecel * dt;
    if (Math.abs(v) <= dv) v = 0; else v -= Math.sign(v) * dv;
  } else {
    const v0 = v;
    v += a * dt;
    const coasting = !throttle && !input.brake;
    if (coasting && v0 !== 0 && Math.sign(v) !== Math.sign(v0)) v = 0; // resistência não inverte o carro
    if (coasting && Math.abs(v) < 0.1) v = 0;
  }
  v = clamp(v, -CAR.reverseMax, 60);

  // --- direção (modelo de bicicleta: curva depende da velocidade) ---
  c.steer += (input.steer - c.steer) * Math.min(1, dt * 12); // volante responde rápido
  const vAbs = Math.abs(v);
  const maxDelta = Math.min(CAR.maxSteer,
    Math.atan((CAR.maxLat * CAR.wheelbase) / Math.max(vAbs * vAbs, 0.01)));
  const delta = c.steer * maxDelta;
  c.wheelAngle = delta;
  c.angle += (v / CAR.wheelbase) * Math.tan(delta) * dt;

  // --- dados para o painel ---
  const targetRpm = clamp(engRpm, CAR.idle, CAR.redline);
  c.rpm += (targetRpm - c.rpm) * Math.min(1, dt * 10);
  c.gearLabel = v < -0.3 ? "R" : (Math.abs(v) < 0.3 && !throttle ? "N" : String(c.gear));

  c.speed = v * PX_PER_M;
}

// Carro sem motorista: só vai parando
function coast(c, dt) {
  c.braking = false;
  c.steer += (0 - c.steer) * Math.min(1, dt * 7);
  c.wheelAngle = c.steer * 0.3;
  const dec = 4 * PX_PER_M * dt; // 4 m/s²
  if (Math.abs(c.speed) <= dec) c.speed = 0;
  else c.speed -= Math.sign(c.speed) * dec;
}

function updateCar(c, dt, driven) {
  if (driven) {
    drivePhysics(c, dt, {
      throttle: !!up(),
      brake: !!down(),
      handbrake: !!keys["Space"],
      steer: (right() ? 1 : 0) - (left() ? 1 : 0)
    });
  } else {
    coast(c, dt);
  }

  c.x += Math.cos(c.angle) * c.speed * dt;
  c.y += Math.sin(c.angle) * c.speed * dt;

  if (collideWorld(c, CAR_R)) c.speed *= 0.4;
}

function updatePlayer(dt) {
  if (player.car) {
    updateCar(player.car, dt, true);
    player.x = player.car.x;
    player.y = player.car.y;
    player.angle = player.car.angle;
    player.moving = false;
    return;
  }
  let dx = (right() ? 1 : 0) - (left() ? 1 : 0);
  let dy = (down() ? 1 : 0) - (up() ? 1 : 0);
  player.moving = dx !== 0 || dy !== 0;
  if (player.moving) {
    const len = Math.hypot(dx, dy);
    dx /= len; dy /= len;
    player.angle = Math.atan2(dy, dx);
    player.x += dx * player.speed * dt;
    player.y += dy * player.speed * dt;
    player.phase += player.speed * dt * 0.07;
  }
  collideWorld(player, player.r);
}

function updatePeds(dt) {
  for (const p of peds) {
    if (p.dead) {
      p.deadTimer -= dt;
      if (p.deadTimer <= 0) {
        p.dead = false;
        placePed(p);
      }
      continue;
    }
    p.timer -= dt;
    if (p.timer <= 0) {
      p.dir = rand(0, TAU);
      p.timer = rand(1, 4);
    }
    p.x += Math.cos(p.dir) * p.speed * dt;
    p.y += Math.sin(p.dir) * p.speed * dt;
    p.phase += p.speed * dt * 0.28;
    if (collideWorld(p, p.r)) p.dir += Math.PI; // bateu: vira

    // atropelamento
    for (const c of cars) {
      if (Math.abs(c.speed) > 80 && dist(c.x, c.y, p.x, p.y) < CAR_R + p.r) {
        p.dead = true;
        p.deadTimer = 6;
        score += 100;
        kills++;
        splats.push({ x: p.x, y: p.y, life: 20 });
        break;
      }
    }
  }
  for (let i = splats.length - 1; i >= 0; i--) {
    splats[i].life -= dt;
    if (splats[i].life <= 0) splats.splice(i, 1);
  }
}

function updateCarCollisions() {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = CAR_R * 2;
      if (d < min && d > 0.0001) {
        const nx = (b.x - a.x) / d;
        const ny = (b.y - a.y) / d;
        const push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // empurra o outro carro e freia um pouco
        if (Math.abs(a.speed) > Math.abs(b.speed)) {
          b.speed = a.speed * 0.5;
          b.angle = Math.atan2(ny, nx);
          a.speed *= 0.5;
        } else {
          a.speed = b.speed * 0.5;
          a.angle = Math.atan2(-ny, -nx);
          b.speed *= 0.5;
        }
      }
    }
  }
}

// ---------- Destino, rota (GPS) e aviso de chegada ----------
const ARRIVE_R = 45;     // distância (px) para considerar que chegou
const TOAST_TIME = 4;    // segundos que o aviso fica na tela
let waypoint = null;     // {x, y} ou null
let route = [];          // pontos [{x, y}] do jogador até o destino
let routeTimer = 0;
let toast = null;        // {text, t}

const roadPos = (k) => k * CELL + ROAD / 2; // centro da rua k (0 a GRID-1)

// Se o ponto cair dentro de um prédio, leva para a calçada mais próxima (lado que tem rua)
function snapWalkable(x, y) {
  x = clamp(x, 2, WORLD - 2);
  y = clamp(y, 2, WORLD - 2);
  for (const b of buildings) {
    if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) {
      const bi = Math.round((b.block.x - ROAD) / CELL);
      const bj = Math.round((b.block.y - ROAD) / CELL);
      const opts = [
        { d: x - b.x, x: b.x - INSET / 2, y },
        { d: y - b.y, x, y: b.y - INSET / 2 }
      ];
      if (bi < GRID - 1) opts.push({ d: b.x + b.w - x, x: b.x + b.w + INSET / 2, y });
      if (bj < GRID - 1) opts.push({ d: b.y + b.h - y, x, y: b.y + b.h + INSET / 2 });
      opts.sort((p, q) => p.d - q.d);
      return { x: opts[0].x, y: opts[0].y };
    }
  }
  return { x, y };
}

// Ponto mais próximo sobre o eixo das ruas
function snapRoad(x, y) {
  const j = clamp(Math.round((y - ROAD / 2) / CELL), 0, GRID - 1);
  const i = clamp(Math.round((x - ROAD / 2) / CELL), 0, GRID - 1);
  const lo = roadPos(0), hi = roadPos(GRID - 1);
  if (Math.abs(y - roadPos(j)) <= Math.abs(x - roadPos(i))) {
    const t = clamp(x, lo, hi);
    return { orient: "h", idx: j, t, x: t, y: roadPos(j) };
  }
  const t = clamp(y, lo, hi);
  return { orient: "v", idx: i, t, x: roadPos(i), y: t };
}

// Menor caminho pelas ruas (Dijkstra nos cruzamentos). Devolve a lista de pontos.
function findRoute(sx, sy, dx, dy) {
  const A = snapRoad(sx, sy);
  const B = snapRoad(dx, dy);
  const N = GRID * GRID, S = N, E = N + 1;
  const id = (i, j) => j * GRID + i;
  const adj = [];
  for (let n = 0; n < N + 2; n++) adj.push([]);
  const link = (a, b, w) => {
    w = Math.max(0, w);
    adj[a].push([b, w]);
    adj[b].push([a, w]);
  };
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      if (i < GRID - 1) link(id(i, j), id(i + 1, j), CELL);
      if (j < GRID - 1) link(id(i, j), id(i, j + 1), CELL);
    }
  }
  // liga início e fim aos dois cruzamentos do trecho de rua onde estão
  const attach = (node, sn) => {
    const seg = clamp(Math.floor((sn.t - roadPos(0)) / CELL), 0, GRID - 2);
    const base = roadPos(seg);
    const n0 = sn.orient === "h" ? id(seg, sn.idx) : id(sn.idx, seg);
    const n1 = sn.orient === "h" ? id(seg + 1, sn.idx) : id(sn.idx, seg + 1);
    link(node, n0, sn.t - base);
    link(node, n1, base + CELL - sn.t);
    return seg;
  };
  const segA = attach(S, A);
  const segB = attach(E, B);
  if (A.orient === B.orient && A.idx === B.idx && segA === segB) {
    link(S, E, Math.abs(A.t - B.t)); // mesmo trecho de rua: vai direto
  }

  const distv = new Array(N + 2).fill(Infinity);
  const prev = new Array(N + 2).fill(-1);
  const done = new Array(N + 2).fill(false);
  distv[S] = 0;
  for (let k = 0; k < N + 2; k++) {
    let u = -1, best = Infinity;
    for (let n = 0; n < N + 2; n++) {
      if (!done[n] && distv[n] < best) { best = distv[n]; u = n; }
    }
    if (u === -1 || u === E) break;
    done[u] = true;
    for (const [v, w] of adj[u]) {
      if (distv[u] + w < distv[v]) { distv[v] = distv[u] + w; prev[v] = u; }
    }
  }

  const nodes = [];
  for (let n = E; n !== -1; n = prev[n]) nodes.push(n);
  nodes.reverse();
  if (nodes[0] !== S) return [{ x: sx, y: sy }, { x: dx, y: dy }]; // não deve acontecer

  const pts = [{ x: sx, y: sy }];
  for (const n of nodes) {
    if (n === S) pts.push({ x: A.x, y: A.y });
    else if (n === E) pts.push({ x: B.x, y: B.y });
    else pts.push({ x: roadPos(n % GRID), y: roadPos(Math.floor(n / GRID)) });
  }
  pts.push({ x: dx, y: dy });

  const out = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const q = out[out.length - 1];
    if (dist(q.x, q.y, pts[k].x, pts[k].y) > 0.5) out.push(pts[k]);
  }
  return out;
}

function routeLength() {
  let len = 0;
  for (let k = 1; k < route.length; k++) {
    len += dist(route[k - 1].x, route[k - 1].y, route[k].x, route[k].y);
  }
  return len;
}

function recomputeRoute() {
  route = waypoint ? findRoute(player.x, player.y, waypoint.x, waypoint.y) : [];
}

function setWaypoint(wx, wy) {
  if (wx < 0 || wx > WORLD || wy < 0 || wy > WORLD) return; // clique fora do mapa
  waypoint = snapWalkable(wx, wy);
  routeTimer = 0.25;
  recomputeRoute();
}

function clearWaypoint() {
  waypoint = null;
  route = [];
}

function updateNavigation(dt) {
  if (toast) {
    toast.t -= dt;
    if (toast.t <= 0) toast = null;
  }
  if (!waypoint) return;
  if (dist(player.x, player.y, waypoint.x, waypoint.y) < ARRIVE_R) {
    clearWaypoint();
    toast = { text: "Você chegou ao seu destino", t: TOAST_TIME };
    return;
  }
  routeTimer -= dt;
  if (routeTimer <= 0) {
    recomputeRoute(); // a rota se refaz sozinha se você pegar outro caminho
    routeTimer = 0.25;
  }
}

function update(dt) {
  if (enterPressed) { tryEnterExit(); enterPressed = false; }

  updatePlayer(dt);
  for (const c of cars) {
    if (c !== player.car) updateCar(c, dt, false);
  }
  updateCarCollisions();
  updatePeds(dt);
  updateNavigation(dt);
}

// ---------- Desenho: prédios ----------
function drawRoofDetail(x, y, d) {
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  if (d.type === "tank") {
    const cx = x + d.w / 2, cy = y + d.h / 2, rad = d.w / 2;
    ctx.beginPath(); ctx.arc(cx + 3, cy + 4, rad, 0, TAU); ctx.fill();
    ctx.fillStyle = "#9a948a";
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#6b665e"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#b9b3a8";
    ctx.beginPath(); ctx.arc(cx - 2, cy - 2, rad * 0.5, 0, TAU); ctx.fill();
    return;
  }
  ctx.fillRect(x + 3, y + 4, d.w, d.h);
  if (d.type === "sky") {
    ctx.fillStyle = "#7fb7da";
    ctx.fillRect(x, y, d.w, d.h);
    ctx.strokeStyle = "#e9f4fb"; ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, d.w - 2, d.h - 2);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.moveTo(x + 8, y + d.h - 4); ctx.lineTo(x + 18, y + 4);
    ctx.moveTo(x + 18, y + d.h - 4); ctx.lineTo(x + 28, y + 4);
    ctx.stroke();
  } else {
    const cx = x + d.w / 2, cy = y + d.h / 2;
    ctx.fillStyle = "#cfd5dc";
    ctx.fillRect(x, y, d.w, d.h);
    ctx.strokeStyle = "#7d858f"; ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, d.w - 1.5, d.h - 1.5);
    ctx.fillStyle = "#59616b";
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy); ctx.lineTo(cx + 4, cy);
    ctx.moveTo(cx, cy - 4); ctx.lineTo(cx, cy + 4);
    ctx.stroke();
  }
}

function drawBuilding(b) {
  const x = b.x, y = b.y, w = b.w, h = b.h;

  // sombra projetada na calçada
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(x + 9, y + 11, w, h);

  // paredes (borda) e telhado
  ctx.fillStyle = b.wall;
  ctx.fillRect(x, y, w, h);
  const rx = x + 5, ry = y + 5, rw = w - 10, rh = h - 10;
  ctx.fillStyle = b.roof;
  ctx.fillRect(rx, ry, rw, rh);

  // textura do telhado
  ctx.strokeStyle = "rgba(0,0,0,0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (b.style === 1) {
    for (let o = 28; o < rw; o += 28) { ctx.moveTo(rx + o, ry); ctx.lineTo(rx + o, ry + rh); }
  } else if (b.style === 2) {
    for (let o = 24; o < rh; o += 24) { ctx.moveTo(rx, ry + o); ctx.lineTo(rx + rw, ry + o); }
  }
  ctx.stroke();

  // platibanda
  ctx.strokeStyle = b.parapet;
  ctx.lineWidth = 3;
  ctx.strokeRect(rx + 3, ry + 3, rw - 6, rh - 6);

  // equipamentos
  for (const d of b.details) drawRoofDetail(x + d.x, y + d.y, d);

  // luz e sombra nas bordas
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.moveTo(x + 1, y + h - 1); ctx.lineTo(x + 1, y + 1); ctx.lineTo(x + w - 1, y + 1);
  ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.moveTo(x + w - 1, y + 1); ctx.lineTo(x + w - 1, y + h - 1); ctx.lineTo(x + 1, y + h - 1);
  ctx.stroke();
}

// ---------- Desenho: mundo ----------
// (vx, vy) = canto superior esquerdo da área visível, em coordenadas do mundo
function drawWorld(vx, vy) {
  const vr = vx + W, vb = vy + H;

  // asfalto
  ctx.fillStyle = "#383940";
  ctx.fillRect(0, 0, WORLD, WORLD);

  // faixas amarelas tracejadas (um traço só)
  ctx.strokeStyle = "#d8c24a";
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 24]);
  ctx.beginPath();
  for (let k = 0; k < GRID; k++) {
    const center = k * CELL + ROAD / 2;
    for (let i = 0; i < GRID; i++) {
      const start = i * CELL + ROAD;
      const end = Math.min(i * CELL + CELL, WORLD);
      ctx.moveTo(start, center); ctx.lineTo(end, center);
      ctx.moveTo(center, start); ctx.lineTo(center, end);
    }
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // faixas de pedestres nos cruzamentos visíveis
  const i0 = clamp(Math.floor(vx / CELL), 0, GRID - 1);
  const i1 = clamp(Math.floor(vr / CELL), 0, GRID - 1);
  const j0 = clamp(Math.floor(vy / CELL), 0, GRID - 1);
  const j1 = clamp(Math.floor(vb / CELL), 0, GRID - 1);
  ctx.fillStyle = "rgba(235,238,245,0.85)";
  ctx.beginPath();
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const x0 = i * CELL, y0 = j * CELL;
      for (let o = 8; o <= 78; o += 14) {
        ctx.rect(x0 + o, y0 + 4, 7, 12);   // norte
        ctx.rect(x0 + o, y0 + 84, 7, 12);  // sul
        ctx.rect(x0 + 4, y0 + o, 12, 7);   // oeste
        ctx.rect(x0 + 84, y0 + o, 12, 7);  // leste
      }
    }
  }
  ctx.fill();

  // calçadas e prédios (só os visíveis)
  for (const b of buildings) {
    const bl = b.block;
    if (bl.x > vr + 20 || bl.x + bl.w < vx - 20 || bl.y > vb + 20 || bl.y + bl.h < vy - 20) continue;

    ctx.fillStyle = "#a5a6ae";
    ctx.fillRect(bl.x, bl.y, bl.w, bl.h);

    // juntas do piso
    ctx.strokeStyle = "rgba(0,0,0,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let o = 20; o < bl.w; o += 20) {
      ctx.moveTo(bl.x + o, bl.y); ctx.lineTo(bl.x + o, bl.y + bl.h);
      ctx.moveTo(bl.x, bl.y + o); ctx.lineTo(bl.x + bl.w, bl.y + o);
    }
    ctx.stroke();

    // meio-fio
    ctx.strokeStyle = "#6a6b73";
    ctx.lineWidth = 3;
    ctx.strokeRect(bl.x + 1.5, bl.y + 1.5, bl.w - 3, bl.h - 3);

    drawBuilding(b);
  }

  // árvores
  for (const t of trees) {
    if (t.x < vx - 20 || t.x > vr + 20 || t.y < vy - 20 || t.y > vb + 20) continue;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath(); ctx.arc(t.x + 3, t.y + 4, t.r, 0, TAU); ctx.fill();
    ctx.fillStyle = t.dark;
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill();
    ctx.fillStyle = t.light;
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.2, t.y - t.r * 0.25, t.r * 0.62, 0, TAU); ctx.fill();
  }

  // manchas de sangue
  for (const s of splats) {
    ctx.globalAlpha = clamp(s.life / 10, 0, 1) * 0.8;
    ctx.fillStyle = "#8b1a1a";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 10, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- Desenho: pessoas ----------
// Vista de cima: pés, braços, ombros, cabeça e cabelo. O corpo balança ao andar.
function drawHuman(x, y, angle, phase, moving, r, look) {
  // sombra
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 3, r * 1.1, r * 1.2, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle); // frente = +x
  const sw = moving ? Math.sin(phase) : 0;

  // pés
  ctx.fillStyle = look.shoe;
  ctx.beginPath(); ctx.ellipse(sw * r * 0.55, -r * 0.4, r * 0.42, r * 0.28, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-sw * r * 0.55, r * 0.4, r * 0.42, r * 0.28, 0, 0, TAU); ctx.fill();

  // braços
  ctx.fillStyle = look.sleeve;
  ctx.beginPath(); ctx.ellipse(-sw * r * 0.45, -r * 0.95, r * 0.38, r * 0.26, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(sw * r * 0.45, r * 0.95, r * 0.38, r * 0.26, 0, 0, TAU); ctx.fill();

  // tronco
  ctx.fillStyle = look.shirt;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.62, r * 1.0, 0, 0, TAU); ctx.fill();

  // cabeça
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.arc(r * 0.1, 0, r * 0.58, 0, TAU); ctx.fill();

  // cabelo (parte de trás da cabeça)
  ctx.fillStyle = look.hair;
  ctx.beginPath(); ctx.arc(r * 0.1, 0, r * 0.6, Math.PI * 0.42, Math.PI * 1.58); ctx.closePath(); ctx.fill();

  // boné
  if (look.hat) {
    ctx.fillStyle = look.hat;
    ctx.beginPath(); ctx.arc(r * 0.05, 0, r * 0.6, 0, TAU); ctx.fill();
    ctx.fillStyle = look.hatBrim;
    ctx.beginPath(); ctx.ellipse(r * 0.6, 0, r * 0.3, r * 0.42, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawPed(p) {
  if (p.dead) return;
  drawHuman(p.x, p.y, p.dir, p.phase, true, p.r, p.look);
}

function drawPlayer() {
  if (player.car) return; // dentro do carro, não aparece
  drawHuman(player.x, player.y, player.angle, player.phase, player.moving, player.r * 1.1, PLAYER_LOOK);
}

// ---------- Desenho: carros ----------
function drawCar(c) {
  // sombra
  ctx.save();
  ctx.translate(c.x + 3, c.y + 4);
  ctx.rotate(c.angle);
  rr(-22, -11, 44, 22, 7);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle); // frente = +x

  // rodas (as da frente viram com o volante)
  ctx.fillStyle = "#14161c";
  for (const wx of [-13, 13]) {
    for (const wy of [-11.5, 11.5]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (wx > 0) ctx.rotate(c.wheelAngle);
      rr(-4.5, -2.4, 9, 4.8, 1.6);
      ctx.fill();
      ctx.restore();
    }
  }

  // carroceria
  const g = ctx.createLinearGradient(0, -11, 0, 11);
  g.addColorStop(0, c.cLight);
  g.addColorStop(0.5, c.color);
  g.addColorStop(1, c.cDark);
  rr(-22, -11, 44, 22, 7);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.stroke();

  // teto
  rr(-12.5, -8, 20, 16, 4);
  ctx.fillStyle = c.cRoof;
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(-10, -6.5, 16, 3);

  // faixas de corrida
  if (c.variant === 1) {
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.fillRect(-21, -3.4, 42, 2.2);
    ctx.fillRect(-21, 1.2, 42, 2.2);
  }

  // para-brisa e vidro traseiro
  ctx.fillStyle = "#18242f";
  ctx.beginPath();
  ctx.moveTo(7.5, -9); ctx.lineTo(13, -7.5); ctx.lineTo(13, 7.5); ctx.lineTo(7.5, 9);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-12, -8.5); ctx.lineTo(-16.5, -7); ctx.lineTo(-16.5, 7); ctx.lineTo(-12, 8.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.moveTo(8.5, -8.3); ctx.lineTo(12.2, -7); ctx.lineTo(8.5, -2.5);
  ctx.closePath(); ctx.fill();

  // teto solar
  if (c.variant === 2) {
    rr(-7, -4.5, 10, 9, 2);
    ctx.fillStyle = "#18242f";
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(-6, -3.5, 3, 7);
  }

  // faróis
  ctx.fillStyle = "#fff8cc";
  rr(19.5, -9, 3, 5, 1.2); ctx.fill();
  rr(19.5, 4, 3, 5, 1.2); ctx.fill();

  // lanternas (acendem forte ao frear)
  if (c.braking) {
    ctx.fillStyle = "rgba(255,50,40,0.4)";
    ctx.beginPath(); ctx.arc(-21, -6.5, 7, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-21, 6.5, 7, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = c.braking ? "#ff4a3d" : "#a82a24";
  rr(-22.5, -9, 3, 5, 1.2); ctx.fill();
  rr(-22.5, 4, 3, 5, 1.2); ctx.fill();

  // retrovisores
  ctx.fillStyle = c.cDark;
  rr(6.5, -13.5, 3.5, 2.5, 1); ctx.fill();
  rr(6.5, 11, 3.5, 2.5, 1); ctx.fill();

  ctx.restore();
}

// ---------- Desenho: peças do mapa ----------
// Ruas claras e quarteirões escuros (só os que cruzam o retângulo informado)
function drawCityMap(x0, y0, x1, y1) {
  ctx.fillStyle = "#cfd6de";
  ctx.fillRect(0, 0, WORLD, WORLD);
  for (const b of buildings) {
    const bl = b.block;
    if (bl.x > x1 || bl.x + bl.w < x0 || bl.y > y1 || bl.y + bl.h < y0) continue;
    rr(bl.x, bl.y, bl.w, bl.h, 16);
    ctx.fillStyle = "#5b6874";
    ctx.fill();
    rr(b.x, b.y, b.w, b.h, 8);
    ctx.fillStyle = "#4a5660";
    ctx.fill();
  }
}

// Seta do jogador (aponta para onde ele está virado)
function drawArrow(x, y, angle, k) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(9.5 * k, 0);
  ctx.lineTo(-7 * k, -6.5 * k);
  ctx.lineTo(-3.5 * k, 0);
  ctx.lineTo(-7 * k, 6.5 * k);
  ctx.closePath();
  ctx.fillStyle = "#f2c230";
  ctx.fill();
  ctx.lineJoin = "round";
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "#0b0e13";
  ctx.stroke();
  ctx.restore();
}

// Pino de destino: a ponta fica em (x, y)
function drawPin(x, y, r) {
  const cy = y - r * 1.9;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - r * 0.85, cy + r * 0.55);
  ctx.lineTo(x + r * 0.85, cy + r * 0.55);
  ctx.closePath();
  ctx.moveTo(x + r, cy);
  ctx.arc(x, cy, r, 0, TAU);
  ctx.lineJoin = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#0b0e13";
  ctx.stroke();
  ctx.fillStyle = "#ff3d8b";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(x, cy, r * 0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// Linha da rota (toScreen converte ponto do mundo em ponto da tela)
function strokeRoute(toScreen, lineW) {
  if (route.length < 2) return;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let k = 0; k < route.length; k++) {
    const q = toScreen(route[k].x, route[k].y);
    if (k === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
  }
  ctx.strokeStyle = "#0b0e13";
  ctx.lineWidth = lineW + 3;
  ctx.stroke();
  ctx.strokeStyle = "#ff3d8b";
  ctx.lineWidth = lineW;
  ctx.stroke();
  ctx.restore();
}

// ---------- Desenho: minimapa (estilo GTA, canto inferior esquerdo) ----------
function drawMinimap() {
  const size = clamp(Math.min(W, H) * 0.3, 120, 200); // diâmetro
  const r = size / 2;
  const margin = 24;
  const cx = margin + r;
  const cy = H - margin - r;
  const RANGE = 430;     // quantos "pixels do mundo" cabem do centro até a borda
  const s = r / RANGE;

  ctx.save();

  // base com sombra
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, TAU);
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#0b0e13";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // área do mapa, recortada em círculo
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();

  ctx.fillStyle = "#0b0e13"; // fora do mapa
  ctx.fillRect(cx - r, cy - r, size, size);

  // cidade centrada no jogador
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.translate(-player.x, -player.y);
  drawCityMap(player.x - RANGE, player.y - RANGE, player.x + RANGE, player.y + RANGE);
  ctx.restore();

  // carros próximos
  ctx.fillStyle = "#1f3a5f";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1;
  for (const c of cars) {
    if (c === player.car) continue;
    const dx = (c.x - player.x) * s;
    const dy = (c.y - player.y) * s;
    if (dx * dx + dy * dy > r * r) continue;
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 2.4, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  // rota até o destino (aparece só aqui e no mapa grande, nunca no mundo do jogo)
  strokeRoute((x, y) => ({ x: cx + (x - player.x) * s, y: cy + (y - player.y) * s }), 3);

  // destino: pino se estiver dentro do círculo, senão uma seta na borda
  let edgeAngle = null;
  if (waypoint) {
    const dxw = (waypoint.x - player.x) * s;
    const dyw = (waypoint.y - player.y) * s;
    if (Math.hypot(dxw, dyw) <= r - 14) drawPin(cx + dxw, cy + dyw, 6);
    else edgeAngle = Math.atan2(dyw, dxw);
  }

  drawArrow(cx, cy, player.angle, 1);

  // escurece as bordas (profundidade)
  const g = ctx.createRadialGradient(cx, cy, r * 0.62, cx, cy, r);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, size, size);
  ctx.restore(); // fim do recorte

  // anel
  ctx.beginPath();
  ctx.arc(cx, cy, r + 1, 0, TAU);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#0b0e13";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 3.5, 0, TAU);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(238,240,247,0.55)";
  ctx.stroke();

  // marcador do Norte (o mapa é sempre "norte para cima", igual à tela do jogo)
  ctx.beginPath();
  ctx.arc(cx, cy - r - 2, 8, 0, TAU);
  ctx.fillStyle = "#0b0e13";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(238,240,247,0.7)";
  ctx.stroke();
  ctx.fillStyle = "#eef0f7";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", cx, cy - r - 1.5);

  // seta na borda apontando para o destino que está fora do minimapa
  if (edgeAngle !== null) {
    ctx.save();
    ctx.translate(cx + Math.cos(edgeAngle) * (r + 2), cy + Math.sin(edgeAngle) * (r + 2));
    ctx.rotate(edgeAngle);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -7);
    ctx.lineTo(-5, 7);
    ctx.closePath();
    ctx.fillStyle = "#ff3d8b";
    ctx.fill();
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0b0e13";
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

// ---------- Desenho: painel e velocímetro ----------
const uiFont = (weight, size) =>
  weight + " " + size + 'px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif';

function drawSpeedometer() {
  const c = player.car;
  const w = 210, h = 92, m = 22;
  const x = W - w - m, y = H - h - m;

  rr(x, y, w, h, 16);
  ctx.fillStyle = "rgba(10,13,20,0.78)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.stroke();

  // marcha
  rr(x + 14, y + 14, 52, 52, 10);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f2c230";
  ctx.font = uiFont(700, 38);
  ctx.fillText(c.gearLabel, x + 40, y + 41);

  // velocidade
  const kmh = Math.round(Math.abs(c.speed) / PX_PER_M * 3.6);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = uiFont(700, 46);
  ctx.fillText(String(kmh), x + w - 56, y + 38);
  ctx.textAlign = "left";
  ctx.fillStyle = "#aab2c5";
  ctx.font = uiFont(500, 15);
  ctx.fillText("km/h", x + w - 50, y + 44);

  // giro do motor (fica vermelho perto da troca de marcha)
  const bx = x + 14, by = y + h - 18, bw = w - 28, bh = 7;
  rr(bx, by, bw, bh, 3.5);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fill();
  const f = clamp(c.rpm / 7000, 0, 1);
  if (bw * f > 8) {
    rr(bx, by, bw * f, bh, 3.5);
    ctx.fillStyle = c.rpm > CAR.upshift ? "#ff4d5a" : "#eef0f7";
    ctx.fill();
  }
}

function drawToast() {
  if (!toast) return;
  const age = TOAST_TIME - toast.t;
  const alpha = clamp(Math.min(age / 0.25, toast.t / 0.6), 0, 1); // aparece e some suave
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = uiFont(600, 20);
  const tw = ctx.measureText(toast.text).width;
  const w = tw + 62, h = 40;
  const x = (W - w) / 2, y = 18;
  rr(x, y, w, h, 20);
  ctx.fillStyle = "rgba(10,13,20,0.82)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.stroke();
  drawPin(x + 25, y + h / 2 + 8, 6);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#eef0f7";
  ctx.fillText(toast.text, x + 44, y + h / 2 + 1);
  ctx.restore();
}

function drawHUD() {
  ctx.save();
  const px = 16, py = 16, pw = 236, ph = 58;
  rr(px, py, pw, ph, 12);
  ctx.fillStyle = "rgba(10,13,20,0.72)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#aab2c5";
  ctx.font = uiFont(500, 15);
  ctx.fillText("Pontos", px + 16, py + 22);
  ctx.fillText("Atropelados", px + 128, py + 22);
  ctx.font = uiFont(700, 28);
  ctx.fillStyle = "#f2c230";
  ctx.fillText(String(score), px + 16, py + 48);
  ctx.fillStyle = "#eef0f7";
  ctx.fillText(String(kills), px + 128, py + 48);

  if (player.car) drawSpeedometer();
  drawToast();
  ctx.restore();
}

// escurece levemente as bordas da tela
let vigCache = null, vigW = 0, vigH = 0;
function drawVignette() {
  if (!vigCache || vigW !== W || vigH !== H) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45,
                                       W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.38)");
    vigCache = g; vigW = W; vigH = H;
  }
  ctx.fillStyle = vigCache;
  ctx.fillRect(0, 0, W, H);
}

function render() {
  ctx.fillStyle = "#0e0e12";
  ctx.fillRect(0, 0, W, H);

  const camX = clamp(player.x - W / 2, 0, Math.max(0, WORLD - W));
  const camY = clamp(player.y - H / 2, 0, Math.max(0, WORLD - H));
  // se a tela for maior que o mundo, centraliza
  const offX = WORLD < W ? (W - WORLD) / 2 : 0;
  const offY = WORLD < H ? (H - WORLD) / 2 : 0;
  const vx = camX - offX, vy = camY - offY;
  const inView = (x, y, m) => x > vx - m && x < vx + W + m && y > vy - m && y < vy + H + m;

  ctx.save();
  ctx.translate(-camX + offX, -camY + offY);
  drawWorld(vx, vy);
  for (const p of peds) if (!p.dead && inView(p.x, p.y, 40)) drawPed(p);
  for (const c of cars) if (inView(c.x, c.y, 50)) drawCar(c);
  drawPlayer();
  ctx.restore();

  drawVignette();
  drawMinimap();
  drawHUD();
}

// ---------- Mapa grande (tecla M) ----------
const MAP_MAX_SCALE = 1.8;
const mapView = { s: 1, cx: WORLD / 2, cy: WORLD / 2 }; // s = zoom; (cx, cy) = ponto do mundo no centro da tela
let mapDrag = null; // {sx, sy, lx, ly, moved} enquanto o botão esquerdo está apertado

const mapFitScale = () => Math.min(W, H) * 0.9 / WORLD; // mapa inteiro cabendo na tela

function clampMapView() {
  mapView.s = clamp(mapView.s, mapFitScale(), MAP_MAX_SCALE);
  const sc = mapView.s;
  if (WORLD * sc <= W) mapView.cx = WORLD / 2;
  else mapView.cx = clamp(mapView.cx, W / (2 * sc), WORLD - W / (2 * sc));
  if (WORLD * sc <= H) mapView.cy = WORLD / 2;
  else mapView.cy = clamp(mapView.cy, H / (2 * sc), WORLD - H / (2 * sc));
}

function screenToWorld(mx, my) {
  return {
    x: (mx - W / 2) / mapView.s + mapView.cx,
    y: (my - H / 2) / mapView.s + mapView.cy
  };
}

function openMap() {
  state = "map"; // o jogo fica pausado enquanto o mapa está aberto
  mapView.s = mapFitScale();
  mapView.cx = WORLD / 2;
  mapView.cy = WORLD / 2;
  mapDrag = null;
  clampMapView();
  canvas.style.cursor = "crosshair";
}

function closeMap() {
  state = "playing";
  mapDrag = null;
  canvas.style.cursor = "";
}

function formatDistance(px) {
  const m = px / PX_PER_M;
  if (m >= 1000) return (m / 1000).toFixed(1).replace(".", ",") + " km";
  if (m < 100) return Math.round(m) + " m";
  return Math.round(m / 10) * 10 + " m";
}

function drawMapTitle() {
  const hasDest = !!waypoint && route.length > 1;
  const label = hasDest ? "Destino a " + formatDistance(routeLength()) : "";
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = uiFont(700, 26);
  const w1 = ctx.measureText("Mapa").width;
  ctx.font = uiFont(500, 20);
  const w2 = hasDest ? ctx.measureText(label).width : 0;
  const pw = 32 + w1 + (hasDest ? 24 + w2 : 0);
  rr(16, 16, pw, 44, 12);
  ctx.fillStyle = "rgba(10,13,20,0.78)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.stroke();
  ctx.font = uiFont(700, 26);
  ctx.fillStyle = "#f2c230";
  ctx.fillText("Mapa", 32, 39);
  if (hasDest) {
    ctx.font = uiFont(500, 20);
    ctx.fillStyle = "#eef0f7";
    ctx.fillText(label, 32 + w1 + 24, 39);
  }
  ctx.restore();
}

function renderMap() {
  clampMapView();
  const sc = mapView.s;
  const toS = (x, y) => ({ x: (x - mapView.cx) * sc + W / 2, y: (y - mapView.cy) * sc + H / 2 });

  ctx.fillStyle = "#0b0e13";
  ctx.fillRect(0, 0, W, H);

  // cidade
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(sc, sc);
  ctx.translate(-mapView.cx, -mapView.cy);
  drawCityMap(mapView.cx - W / (2 * sc), mapView.cy - H / (2 * sc),
              mapView.cx + W / (2 * sc), mapView.cy + H / (2 * sc));
  ctx.restore();

  // moldura do mundo
  const tl = toS(0, 0);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(238,240,247,0.35)";
  ctx.strokeRect(tl.x, tl.y, WORLD * sc, WORLD * sc);

  // carros
  ctx.fillStyle = "#1f3a5f";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1;
  for (const c of cars) {
    if (c === player.car) continue;
    const q = toS(c.x, c.y);
    if (q.x < -10 || q.x > W + 10 || q.y < -10 || q.y > H + 10) continue;
    ctx.beginPath();
    ctx.arc(q.x, q.y, 3, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  // rota, destino e jogador
  strokeRoute(toS, 4);
  if (waypoint) {
    const q = toS(waypoint.x, waypoint.y);
    drawPin(q.x, q.y, 9);
  }
  const pq = toS(player.x, player.y);
  drawArrow(pq.x, pq.y, player.angle, 1.4);

  drawMapTitle();
}

// scroll = zoom no ponto onde está o mouse
canvas.addEventListener("wheel", (e) => {
  if (state !== "map") return;
  e.preventDefault();
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  const before = screenToWorld(e.clientX, e.clientY);
  mapView.s = clamp(mapView.s * Math.exp(-dy * 0.0015), mapFitScale(), MAP_MAX_SCALE);
  mapView.cx = before.x - (e.clientX - W / 2) / mapView.s;
  mapView.cy = before.y - (e.clientY - H / 2) / mapView.s;
  clampMapView();
}, { passive: false });

// botão esquerdo: arrastar move o mapa; clique sem arrastar marca o destino
canvas.addEventListener("mousedown", (e) => {
  if (state !== "map" || e.button !== 0) return;
  mapDrag = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
});
window.addEventListener("mousemove", (e) => {
  if (state !== "map" || !mapDrag) return;
  if (!mapDrag.moved && Math.hypot(e.clientX - mapDrag.sx, e.clientY - mapDrag.sy) > 5) {
    mapDrag.moved = true;
    canvas.style.cursor = "grabbing";
  }
  if (mapDrag.moved) {
    mapView.cx -= (e.clientX - mapDrag.lx) / mapView.s;
    mapView.cy -= (e.clientY - mapDrag.ly) / mapView.s;
    clampMapView();
  }
  mapDrag.lx = e.clientX;
  mapDrag.ly = e.clientY;
});
window.addEventListener("mouseup", (e) => {
  if (state !== "map" || !mapDrag || e.button !== 0) return;
  const d = mapDrag;
  mapDrag = null;
  canvas.style.cursor = "crosshair";
  if (!d.moved) {
    const w = screenToWorld(e.clientX, e.clientY);
    setWaypoint(w.x, w.y);
  }
});
// botão direito: remove o destino
canvas.addEventListener("contextmenu", (e) => {
  if (state !== "map") return;
  e.preventDefault();
  clearWaypoint();
});

// ---------- Loop principal ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (state === "playing") {
    update(dt);
    render();
  } else if (state === "map") {
    renderMap();
  }
  requestAnimationFrame(loop);
}

// ---------- Menu ----------
const mainScreen = document.getElementById("screen-main");
const controlsScreen = document.getElementById("screen-controls");
const btnPlay = document.getElementById("btn-play");
const btnControls = document.getElementById("btn-controls");
const btnBack = document.getElementById("btn-back");
const btnPlayLabel = btnPlay.querySelector("span");

function showScreen(name, focus) {
  mainScreen.hidden = name !== "main";
  controlsScreen.hidden = name !== "controls";
  if (focus) (name === "main" ? btnPlay : btnBack).focus();
}

function startGame() {
  state = "playing";
  document.body.classList.add("playing");
  btnPlayLabel.textContent = "Continuar"; // depois da 1ª vez, o jogo só é retomado
}

function openMenu() {
  state = "menu";
  document.body.classList.remove("playing");
  for (const k in keys) keys[k] = false; // evita o carro seguir acelerando
  enterPressed = false;
  showScreen("main", true);
}

btnPlay.addEventListener("click", startGame);
btnControls.addEventListener("click", () => showScreen("controls", true));
btnBack.addEventListener("click", () => showScreen("main", true));

window.addEventListener("keydown", (e) => {
  if (state !== "menu") return;
  const inControls = !controlsScreen.hidden;

  if (e.code === "Escape" && inControls) {
    showScreen("main", true);
    return;
  }
  if (e.code === "ArrowDown" || e.code === "ArrowUp") {
    e.preventDefault();
    const items = inControls ? [btnBack] : [btnPlay, btnControls];
    const i = items.indexOf(document.activeElement);
    const step = e.code === "ArrowDown" ? 1 : -1;
    const next = i < 0 ? 0 : (i + step + items.length) % items.length;
    items[next].focus();
    return;
  }
  // Enter sem nenhum botão em foco inicia o jogo
  if ((e.code === "Enter" || e.code === "NumpadEnter") &&
      !inControls && document.activeElement === document.body) {
    e.preventDefault();
    startGame();
  }
});

showScreen("main", false);
requestAnimationFrame(loop);
