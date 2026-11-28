"use strict";

/* ============================================================
   MINI GTA - jogo top-down simples (visão de cima)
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

// ---------- Prédios ----------
const buildings = [];
for (let i = 0; i < GRID; i++) {
  for (let j = 0; j < GRID; j++) {
    const bx = i * CELL + ROAD;
    const by = j * CELL + ROAD;
    const size = CELL - ROAD; // 200
    const hue = Math.floor(rand(190, 230));
    const light = Math.floor(rand(28, 42));
    buildings.push({
      block: { x: bx, y: by, w: size, h: size },               // calçada
      x: bx + INSET, y: by + INSET,                            // prédio (colisão)
      w: size - INSET * 2, h: size - INSET * 2,
      color: `hsl(${hue}, 12%, ${light}%)`,
      roof: `hsl(${hue}, 12%, ${light + 8}%)`
    });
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
  const p = { x, y };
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
let state = "menu"; // "menu" ou "playing"

window.addEventListener("keydown", (e) => {
  if (state !== "playing") return; // no menu, quem cuida das teclas é a parte do menu
  if (e.code === "Escape") { openMenu(); return; }
  const block = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];
  if (block.includes(e.code)) e.preventDefault();
  if (e.code === "KeyE" && !e.repeat) enterPressed = true;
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
  car: null
};

// ---------- Carros ----------
const CAR_COLORS = ["#d94f4f", "#4f8ad9", "#e0c040", "#4fbf6f", "#c0c0c8", "#9b59b6", "#f08030"];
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
    cars.push({
      x, y, angle, speed: 0,
      color: CAR_COLORS[Math.floor(rand(0, CAR_COLORS.length))]
    });
    return;
  }
}
for (let i = 0; i < NUM_CARS; i++) spawnCar();

// ---------- Pedestres ----------
const PED_COLORS = ["#f2c9a0", "#e0a878", "#c68642", "#8d5524", "#ffdbac"];
const SHIRT_COLORS = ["#e74c3c", "#3498db", "#2ecc71", "#f1c40f", "#9b59b6", "#ecf0f1", "#e67e22"];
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

function createPed() {
  const p = {
    x: 0, y: 0, r: 7,
    dir: rand(0, Math.PI * 2),
    speed: rand(30, 60),
    timer: rand(1, 4),
    skin: PED_COLORS[Math.floor(rand(0, PED_COLORS.length))],
    shirt: SHIRT_COLORS[Math.floor(rand(0, SHIRT_COLORS.length))],
    dead: false, deadTimer: 0
  };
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
    c.speed = 0;
  } else {
    const c = nearestCar(55);
    if (c) player.car = c;
  }
}

function updateCar(c, dt, driven) {
  if (driven) {
    const MAX = 420, MAX_REV = -140, ACC = 300, BRAKE = 450;
    if (up()) c.speed += ACC * dt;
    else if (down()) c.speed -= (c.speed > 0 ? BRAKE : ACC * 0.6) * dt;
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 140 * dt);

    if (keys["Space"]) {
      c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 700 * dt);
    }
    c.speed = clamp(c.speed, MAX_REV, MAX);

    const steer = (right() ? 1 : 0) - (left() ? 1 : 0);
    const grip = clamp(c.speed / 150, -1, 1);
    c.angle += steer * 2.6 * grip * dt;
  } else {
    // carros sem motorista perdem velocidade sozinhos
    c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 300 * dt);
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
    return;
  }
  let dx = (right() ? 1 : 0) - (left() ? 1 : 0);
  let dy = (down() ? 1 : 0) - (up() ? 1 : 0);
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len; dy /= len;
    player.angle = Math.atan2(dy, dx);
    player.x += dx * player.speed * dt;
    player.y += dy * player.speed * dt;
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
      p.dir = rand(0, Math.PI * 2);
      p.timer = rand(1, 4);
    }
    p.x += Math.cos(p.dir) * p.speed * dt;
    p.y += Math.sin(p.dir) * p.speed * dt;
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

function update(dt) {
  if (enterPressed) { tryEnterExit(); enterPressed = false; }

  updatePlayer(dt);
  for (const c of cars) {
    if (c !== player.car) updateCar(c, dt, false);
  }
  updateCarCollisions();
  updatePeds(dt);
}

// ---------- Desenho ----------
function drawWorld(camX, camY) {
  // asfalto
  ctx.fillStyle = "#3a3a40";
  ctx.fillRect(0, 0, WORLD, WORLD);

  // faixas amarelas
  ctx.strokeStyle = "#d8c24a";
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 24]);
  for (let k = 0; k < GRID; k++) {
    const center = k * CELL + ROAD / 2;
    for (let i = 0; i < GRID; i++) {
      const start = i * CELL + ROAD;
      const end = Math.min(i * CELL + CELL, WORLD);
      ctx.beginPath(); ctx.moveTo(start, center); ctx.lineTo(end, center); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(center, start); ctx.lineTo(center, end); ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  // calçadas e prédios (só os visíveis)
  for (const b of buildings) {
    const bl = b.block;
    if (bl.x > camX + W || bl.x + bl.w < camX || bl.y > camY + H || bl.y + bl.h < camY) continue;
    ctx.fillStyle = "#8b8b90";
    ctx.fillRect(bl.x, bl.y, bl.w, bl.h);
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = b.roof;
    ctx.fillRect(b.x + 10, b.y + 10, b.w - 20, b.h - 20);
  }

  // manchas de sangue
  for (const s of splats) {
    ctx.globalAlpha = clamp(s.life / 10, 0, 1) * 0.8;
    ctx.fillStyle = "#8b1a1a";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPed(p) {
  if (p.dead) return;
  ctx.fillStyle = p.shirt;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.55, 0, Math.PI * 2); ctx.fill();
}

function drawCar(c) {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  // corpo
  ctx.fillStyle = c.color;
  ctx.fillRect(-22, -11, 44, 22);
  // teto / vidros
  ctx.fillStyle = "#1c2833";
  ctx.fillRect(-6, -9, 14, 18);
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.fillRect(-4, -8, 6, 16);
  // faróis (frente = +x)
  ctx.fillStyle = "#fff3b0";
  ctx.fillRect(20, -9, 3, 5);
  ctx.fillRect(20, 4, 3, 5);
  // lanternas
  ctx.fillStyle = "#c0392b";
  ctx.fillRect(-23, -9, 3, 5);
  ctx.fillRect(-23, 4, 3, 5);
  ctx.restore();
}

function drawPlayer() {
  if (player.car) return; // dentro do carro, não aparece
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);
  ctx.fillStyle = "#222";
  ctx.beginPath(); ctx.arc(0, 0, player.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f5d36b";
  ctx.beginPath(); ctx.arc(0, 0, player.r - 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#222";
  ctx.fillRect(player.r - 3, -2, 6, 4); // "nariz" indica direção
  ctx.restore();
}

function drawMinimap() {
  const size = Math.min(150, W * 0.3);
  const sc = size / WORLD;
  const mx = W - size - 14;
  const my = 14;
  ctx.save();
  ctx.fillStyle = "rgba(20,20,24,0.8)";
  ctx.fillRect(mx - 2, my - 2, size + 4, size + 4);
  ctx.fillStyle = "#555";
  for (const b of buildings) {
    ctx.fillRect(mx + b.block.x * sc, my + b.block.y * sc, b.block.w * sc, b.block.h * sc);
  }
  ctx.fillStyle = "#e0c040";
  for (const c of cars) ctx.fillRect(mx + c.x * sc - 1, my + c.y * sc - 1, 2, 2);
  ctx.fillStyle = "#ff3b3b";
  ctx.beginPath();
  ctx.arc(mx + player.x * sc, my + player.y * sc, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHUD() {
  ctx.save();
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(10, 10, 210, 66);
  ctx.fillStyle = "#fff";
  ctx.fillText("Pontos: " + score, 20, 16);
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Atropelados: " + kills, 20, 46);

  // velocímetro (só dentro do carro)
  if (player.car) {
    const kmh = Math.round(Math.abs(player.car.speed) * 0.35);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(W / 2 - 70, H - 70, 140, 44);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(kmh + " km/h", W / 2, H - 48);
  }
  ctx.restore();
}

function render() {
  ctx.fillStyle = "#0e0e12";
  ctx.fillRect(0, 0, W, H);

  const camX = clamp(player.x - W / 2, 0, Math.max(0, WORLD - W));
  const camY = clamp(player.y - H / 2, 0, Math.max(0, WORLD - H));
  // se a tela for maior que o mundo, centraliza
  const offX = WORLD < W ? (W - WORLD) / 2 : 0;
  const offY = WORLD < H ? (H - WORLD) / 2 : 0;

  ctx.save();
  ctx.translate(-camX + offX, -camY + offY);
  drawWorld(camX, camY);
  for (const p of peds) drawPed(p);
  for (const c of cars) drawCar(c);
  drawPlayer();
  ctx.restore();

  drawMinimap();
  drawHUD();
}

// ---------- Loop principal ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (state === "playing") {
    update(dt);
    render();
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
