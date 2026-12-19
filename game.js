'use strict';

/* =========================================================
   黄金矿工 · 淘金之路  —— 单机网页版
   ========================================================= */

/* ---------- 基础工具 ---------- */
const $ = (s) => document.querySelector(s);
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function pickWeighted(pairs) {
  let total = 0;
  for (const p of pairs) total += p[1];
  let r = Math.random() * total;
  for (const p of pairs) { r -= p[1]; if (r <= 0) return p[0]; }
  return pairs[pairs.length - 1][0];
}

/* ---------- 常量 ---------- */
const SAVE_KEY = 'goldMiner.web.v1';
const PLATFORM_H = 52;
const BASE_TIME = 60;
const SWING_SPEED = 1.05;      // rad/s（放慢摆动，更好瞄准）
const MAX_ANGLE = 1.18;        // 钩子最大摆角（相对垂直向下）
const SWING_MIN_LEN = 46;
const EXTEND_SPEED = 900;      // px/s
const RETRACT_SPEED = 520;     // px/s（空钩）
const BASE_HOOK_R = 9;         // 基础抓取判定半径
const BASE_WEIGHT_FACTOR = 0.35;
const RESET_COST = 150;

/* ---------- 战利品定义 ---------- */
const LOOT = {
  pebble:     { name: '小石头',          baseValue: 5,   weight: 1.0, r: 14, depth: [0.04, 0.95] },
  rock:       { name: '大石头',          baseValue: 12,  weight: 3.4, r: 28, depth: [0.12, 0.98] },
  goldS:      { name: '金块',            baseValue: 60,  weight: 1.5, r: 18, depth: [0.10, 0.95] },
  goldL:      { name: '大金块',          baseValue: 140, weight: 2.8, r: 27, depth: [0.30, 0.98] },
  diamond:    { name: '钻石',            baseValue: 300, weight: 0.75, r: 16, depth: [0.25, 0.98] },
  mouse:      { name: '小老鼠',          baseValue: 45,  weight: 0.7, r: 16, moving: true },
  mouseCarry: { name: '叼宝石的小老鼠',  baseValue: 45,  weight: 0.9, r: 18, moving: true, carry: true },
  chest:      { name: '藏宝箱',          baseValue: 230, weight: 3.0, r: 24, depth: [0.38, 0.98], randomValue: true },
  tnt:        { name: '炸药桶',          baseValue: 0,   weight: 1.8, r: 20, depth: [0.22, 0.95], danger: true },
  bag:        { name: '神秘袋',          baseValue: 0,   weight: 1.1, r: 17, depth: [0.12, 0.95], randomValue: true },
  fossil:     { name: '化石',            baseValue: 110, weight: 2.4, r: 22, depth: [0.28, 0.98] },
  crown:      { name: '王冠',            baseValue: 480, weight: 1.8, r: 20, depth: [0.42, 0.98] },
  sock:       { name: '奶洋的臭袜',      baseValue: 1,   weight: 0.45, r: 15, depth: [0.08, 0.90] },
};
const UNLOCK = {
  pebble: 1, goldS: 1, rock: 2, goldL: 3, mouse: 4, diamond: 5, chest: 6,
  mouseCarry: 7, tnt: 8, bag: 9, fossil: 10, crown: 12, sock: 2,
};

/* ---------- 图鉴 ---------- */
const CODEX_LIST = ['pebble', 'rock', 'goldS', 'goldL', 'diamond', 'mouse', 'mouseCarry', 'chest', 'tnt', 'bag', 'fossil', 'crown', 'sock'];
const CODEX_DESC = {
  pebble: '又沉又不值钱，尽量避开',
  rock: '大块头，拉起来特别慢',
  goldS: '稳定的收入来源',
  goldL: '沉甸甸的大金块，值不少钱',
  diamond: '又轻又值钱，见到就别放过',
  mouse: '会左右乱窜，抓到了有惊喜',
  mouseCarry: '叼着宝石的老鼠，抓它连宝石一起赚',
  chest: '打开才知道价值，沉甸甸的惊喜',
  tnt: '拉上来会爆炸！扣金币还扣时间',
  bag: '价值完全随机，就像开盲盒',
  fossil: '稀有的古代化石，收藏家很喜欢',
  crown: '华丽的王冠，价值不菲',
  sock: '奶洋的臭袜。拉上来后 10 秒内回收速度 +50%',
};
function codexValue(type) {
  if (type === 'sock') return '价值 1 金币';
  if (type === 'bag') return '随机 30 ~ 330 金币';
  if (type === 'chest') return '随机 180 ~ 340 金币';
  if (type === 'mouseCarry') return '45 金币 + 叼着的宝石';
  if (type === 'tnt') return '危险物品';
  return `基础价值 ${LOOT[type].baseValue} 金币`;
}

/* ---------- 天赋定义 ---------- */
const TALENT_DEFS = [
  { id: 'retract', branch: 'miner', name: '回收速度', max: 5, req: [],
    cur: (lv) => `钩子回收速度 +${lv * 10}%`, next: () => '回收速度再 +10%' },
  { id: 'power', branch: 'miner', name: '力量', max: 5, req: [['retract', 2]],
    cur: (lv) => `重物减速减免 ${lv * 10}%`, next: () => '重物减速再减免 10%' },
  { id: 'time', branch: 'miner', name: '时间管理', max: 5, req: [['power', 2]],
    cur: (lv) => `每关时间 +${lv * 6} 秒`, next: () => '每关时间再 +6 秒' },
  { id: 'fortune', branch: 'luck', name: '财运', max: 5, req: [],
    cur: (lv) => `战利品价值 +${lv * 6}%`, next: () => '战利品价值再 +6%' },
  { id: 'lucky', branch: 'luck', name: '幸运星', max: 5, req: [['fortune', 2]],
    cur: (lv) => `${lv * 5}% 概率获得双倍价值`, next: () => '双倍概率再 +5%' },
  { id: 'member', branch: 'luck', name: '商店会员', max: 5, req: [['fortune', 2]],
    cur: (lv) => `商店价格 -${lv * 8}%`, next: () => '商店价格再降 8%' },
  { id: 'harvest', branch: 'luck', name: '丰收', max: 5, req: [['member', 2]],
    cur: (lv) => `过关额外奖金 +${lv * 5}%`, next: () => '过关奖金再 +5%' },
  { id: 'steady', branch: 'skill', name: '稳定', max: 5, req: [],
    cur: (lv) => `钩子摆动速度 -${lv * 6}%`, next: () => '摆动速度再慢 6%' },
  { id: 'keen', branch: 'skill', name: '鹰眼', max: 5, req: [['steady', 1]],
    cur: (lv) => `抓取判定范围 +${lv * 2}`, next: () => '抓取判定再 +2' },
  { id: 'sapper', branch: 'skill', name: '拆弹专家', max: 5, req: [['steady', 2]],
    cur: (lv) => lv >= 5 ? '炸药桶变废为宝：+25 金币' : `炸药桶损失 -${lv * 20}%`,
    next: (lv) => lv >= 4 ? '炸药桶变废为宝：+25 金币' : '炸药桶损失再降 20%' },
];
const TALENT_MAP = Object.fromEntries(TALENT_DEFS.map((d) => [d.id, d]));

/* ---------- 商店永久升级 ---------- */
const UPGRADES = {
  winch: { name: '液压绞盘', desc: '钩子回收速度 +8%（每级）', max: 5, costs: [100, 180, 300, 480, 720] },
  fast:  { name: '快速滑轮', desc: '钩子伸出速度 +10%（每级）', max: 5, costs: [80, 150, 250, 400, 600] },
  claw:  { name: '精钢钩爪', desc: '抓取判定范围 +4（每级）', max: 4, costs: [120, 220, 380, 600] },
  charm: { name: '幸运护符', desc: '战利品价值 +5%（每级）', max: 5, costs: [140, 260, 440, 700, 1000] },
};

/* ---------- 关卡消耗品 ---------- */
const CONSUMABLES = {
  bomb:      { name: '定时炸弹', desc: '关卡中按下使用：丢弃当前钩住的物品并立即收回钩子', price: 50, active: true },
  hourglass: { name: '时间沙漏', desc: '关卡中使用：剩余时间 +8 秒', price: 70, active: true },
  shield:    { name: '护盾',     desc: '进入下一关时自动使用：抵挡一次炸药桶爆炸', price: 60, passive: true },
  luckycharm:{ name: '幸运符',   desc: '进入下一关时自动使用：本关战利品价值 +20%', price: 80, passive: true },
};

/* ---------- 存档状态 ---------- */
function defaultState() {
  return {
    started: false, level: 1, coins: 0, talentPoints: 0,
    talents: {}, upgrades: {}, items: {}, best: 0, sound: true, discovered: {},
  };
}
function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return base;
    return {
      started: !!s.started,
      level: Math.max(1, Math.floor(Number(s.level) || 1)),
      coins: Math.max(0, Math.floor(Number(s.coins) || 0)),
      talentPoints: Math.max(0, Math.floor(Number(s.talentPoints) || 0)),
      talents: (s.talents && typeof s.talents === 'object') ? { ...s.talents } : {},
      upgrades: (s.upgrades && typeof s.upgrades === 'object') ? { ...s.upgrades } : {},
      items: (s.items && typeof s.items === 'object') ? { ...s.items } : {},
      discovered: (s.discovered && typeof s.discovered === 'object') ? { ...s.discovered } : {},
      best: Math.max(0, Math.floor(Number(s.best) || 0)),
      sound: s.sound !== false,
    };
  } catch (e) { return base; }
}
function saveState() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      started: state.started, level: state.level, coins: state.coins,
      talentPoints: state.talentPoints, talents: state.talents,
      upgrades: state.upgrades, items: state.items, best: state.best,
      discovered: state.discovered, sound: state.sound,
    }));
  } catch (e) { /* ignore */ }
}

let state = loadState();

/* ---------- 天赋 / 升级等级与加成 ---------- */
function talentLv(id) { return state.talents[id] || 0; }
function upgLv(id) { return state.upgrades[id] || 0; }

function calcMods() {
  return {
    retractMul: 1 + 0.10 * talentLv('retract') + 0.08 * upgLv('winch'),
    extendMul: 1 + 0.10 * upgLv('fast'),
    valueMul: 1 + 0.06 * talentLv('fortune') + 0.05 * upgLv('charm'),
    swingMul: Math.max(0.4, 1 - 0.06 * talentLv('steady')),
    hookR: BASE_HOOK_R + 2 * talentLv('keen') + 4 * upgLv('claw'),
    timeBonus: 6 * talentLv('time'),
    weightFactor: BASE_WEIGHT_FACTOR * (1 - 0.10 * talentLv('power')),
    sapperLv: talentLv('sapper'),
    luckyChance: 0.05 * talentLv('lucky'),
    shopDiscount: Math.max(0.4, 1 - 0.08 * talentLv('member')),
    harvestBonus: 0.05 * talentLv('harvest'),
  };
}
function shopPrice(base) {
  return Math.max(1, Math.round(base * Math.max(0.4, 1 - 0.08 * talentLv('member'))));
}
function goalFor(level) {
  return Math.round(150 + 95 * (level - 1) + 3.5 * (level - 1) * (level - 1));
}

/* ---------- 音效 ---------- */
let audioCtx = null;
function initAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) { /* ignore */ }
}
function tone(freq, dur, type = 'sine', vol = 0.06, slideTo = null, when = 0) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + when;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(audioCtx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}
function sfx(name) {
  if (!state.sound || !audioCtx) return;
  try {
    switch (name) {
      case 'launch':
        tone(300, 0.10, 'square', 0.03, 520); break;
      case 'hit':
        tone(520, 0.08, 'triangle', 0.10, 700); break;
      case 'coin':
        tone(880, 0.08, 'square', 0.05);
        tone(1320, 0.12, 'square', 0.045, null, 0.07); break;
      case 'power':
        tone(660, 0.09, 'triangle', 0.08);
        tone(990, 0.14, 'triangle', 0.07, null, 0.08); break;
      case 'shield':
        tone(1200, 0.16, 'sine', 0.09, 1600); break;
      case 'boom':
        tone(150, 0.35, 'sawtooth', 0.12, 40);
        tone(70, 0.45, 'triangle', 0.14); break;
      case 'win':
        tone(523, 0.14, 'triangle', 0.09);
        tone(659, 0.14, 'triangle', 0.09, null, 0.12);
        tone(784, 0.22, 'triangle', 0.09, null, 0.24); break;
      case 'lose':
        tone(330, 0.18, 'triangle', 0.09, 250);
        tone(220, 0.28, 'triangle', 0.09, 160, 0.16); break;
    }
  } catch (e) { /* ignore */ }
}

/* ---------- DOM 引用 ---------- */
const overlay = $('#overlay');
const hud = $('#hud');
const gameWrap = $('#gameWrap');
const canvas = $('#cv');
let ctx = canvas.getContext('2d');
const elHLevel = $('#hLevel');
const elHTime = $('#hTime');
const elTimeWrap = $('#hTimeWrap');
const elHCoins = $('#hCoins');
const elHProg = $('#hProg');
const elHBar = $('#hBar');
const elBtnFinish = $('#btnFinish');
const elBtnPause = $('#btnPause');
const elBtnSound = $('#btnSound');
const elBomb = $('#btnBomb');
const elHour = $('#btnHour');
const elNBomb = $('#nBomb');
const elNHour = $('#nHour');

// 奶蛙矿工形象（透明背景 PNG；加载失败时退回简笔奶蛙）
const minerImg = (typeof Image !== 'undefined') ? new Image() : null;
if (minerImg) minerImg.src = 'miner.png?v=3';

/* ---------- 运行时状态 ---------- */
let ui = 'menu';
let prevPanel = 'menu';
let currentLevel = 1;
let goal = 0;
let timeLeft = 0;
let collected = 0;
let items = [];
let floats = [];
let particles = [];
let mods = calcMods();
let active = { shield: false, lucky: false };
let sockBuff = 0;              // 奶洋的臭袜 buff 剩余秒数
let levelActive = false;
let ending = false;
let hook = { angle: 0, dir: 1, length: SWING_MIN_LEN, state: 'swing', caught: null };
let lastResult = null;
let shake = 0;
let nextItemId = 1;
let now = 0;
let w = 0, h = 0, dpr = 1;
const ORIGIN = { x: 0, y: 54 };
let bgCanvas = null;          // 预渲染的矿洞背景
let hudCache = {};
let lastTs = 0;

/* =========================================================
   画布尺寸
   ========================================================= */
function resizeCanvas() {
  const rect = gameWrap.getBoundingClientRect();
  const nw = Math.max(1, Math.floor(rect.width));
  const nh = Math.max(1, Math.floor(rect.height));
  const ndpr = Math.min(3, window.devicePixelRatio || 1);
  if (nw === w && nh === h && ndpr === dpr) return;
  const sx = w > 0 ? nw / w : 1;
  const sy = h > 0 ? nh / h : 1;
  if (levelActive && w > 0 && h > 0) {
    for (const it of items) {
      it.x *= sx; it.y *= sy; it.r *= Math.min(sx, sy);
      if (it.moving) { it.minX *= sx; it.maxX *= sx; it.vx *= sx; }
      if (it.caught) { it.offX *= sx; it.offY *= sy; }
    }
    for (const f of floats) { f.x *= sx; f.y *= sy; }
    for (const p of particles) { p.x *= sx; p.y *= sy; }
  }
  w = nw; h = nh; dpr = ndpr;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ORIGIN.x = w / 2;
  ORIGIN.y = 54;
  buildBackground();
}

/* ---------- 矿洞背景（离屏预渲染，每帧只贴一张图） ---------- */
function buildBackground() {
  try {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = Math.round(w * dpr);
    bgCanvas.height = Math.round(h * dpr);
    const bc = bgCanvas.getContext('2d');
    if (!bc) { bgCanvas = null; return; }
    bc.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 洞壁底色：顶部暖、底部深
    const bg = bc.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#362619');
    bg.addColorStop(0.45, '#221910');
    bg.addColorStop(1, '#0b0806');
    bc.fillStyle = bg;
    bc.fillRect(0, 0, w, h);

    // 矿灯透下来的暖光
    const glow = bc.createRadialGradient(w / 2, ORIGIN.y, 10, w / 2, ORIGIN.y, Math.max(w, h) * 0.85);
    glow.addColorStop(0, 'rgba(255, 176, 70, 0.13)');
    glow.addColorStop(0.5, 'rgba(255, 150, 50, 0.045)');
    glow.addColorStop(1, 'rgba(255, 150, 50, 0)');
    bc.fillStyle = glow;
    bc.fillRect(0, 0, w, h);

    // 远处大块岩层的明暗起伏（低对比度，不干扰物品辨认）
    for (let i = 0; i < 48; i++) {
      const cx = rand(-30, w + 30);
      const cy = rand(PLATFORM_H + 20, h + 30);
      const rw = rand(40, 130), rh = rand(18, 62);
      const pts = 7;
      bc.beginPath();
      for (let k = 0; k < pts; k++) {
        const a = (k / pts) * TAU;
        const rr = rand(0.65, 1.15);
        const px = cx + Math.cos(a) * rw * rr;
        const py = cy + Math.sin(a) * rh * rr;
        if (k === 0) bc.moveTo(px, py); else bc.lineTo(px, py);
      }
      bc.closePath();
      bc.fillStyle = pick(['rgba(255,220,170,0.028)', 'rgba(0,0,0,0.16)', 'rgba(120,80,50,0.10)', 'rgba(255,180,110,0.018)']);
      bc.fill();
    }

    // 岩层分界线
    for (let i = 0; i < 6; i++) {
      const y0 = PLATFORM_H + 34 + i * ((h - PLATFORM_H) / 6) + rand(-10, 10);
      const amp = rand(5, 12);
      const phase = rand(0, TAU);
      bc.beginPath();
      for (let x = -10; x <= w + 10; x += 24) {
        const y = y0 + Math.sin(x * 0.012 + phase) * amp + Math.sin(x * 0.031 + i) * amp * 0.35;
        if (x === -10) bc.moveTo(x, y); else bc.lineTo(x, y);
      }
      bc.strokeStyle = i % 2 ? 'rgba(0,0,0,0.22)' : 'rgba(255,214,160,0.055)';
      bc.lineWidth = rand(2, 5);
      bc.stroke();
    }

    // 碎石颗粒
    const grains = Math.floor((w * h) / 1400);
    for (let i = 0; i < grains; i++) {
      const gx = Math.random() * w;
      const gy = PLATFORM_H + Math.random() * (h - PLATFORM_H);
      const gs = rand(1, 3.2);
      bc.fillStyle = pick(['rgba(255,235,200,0.05)', 'rgba(0,0,0,0.25)', 'rgba(150,105,62,0.14)', 'rgba(90,110,130,0.06)']);
      bc.fillRect(gx, gy, gs, gs);
    }

    // 零星矿点（金色、青色微光）
    for (let i = 0; i < Math.floor(w / 26); i++) {
      const gx = rand(10, w - 10);
      const gy = rand(PLATFORM_H + 40, h - 20);
      bc.fillStyle = i % 4 === 0 ? 'rgba(110,214,240,0.35)' : 'rgba(255,205,90,0.32)';
      bc.beginPath();
      bc.arc(gx, gy, rand(0.8, 1.8), 0, TAU);
      bc.fill();
    }

    // 木板平台 + 木质支护 + 吊灯 + 蛛网
    drawPlatformBg(bc);
    drawMineFrame(bc);
    drawMineLampBg(bc, w * 0.24, PLATFORM_H + 2);
    drawMineLampBg(bc, w * 0.76, PLATFORM_H + 2);
    drawCobwebBg(bc, 22, PLATFORM_H + 14, 1, 1);
    drawCobwebBg(bc, w - 22, PLATFORM_H + 14, -1, 1);

    // 暗角
    const vg = bc.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    bc.fillStyle = vg;
    bc.fillRect(0, 0, w, h);
  } catch (e) {
    bgCanvas = null;
  }
}

function drawPlatformBg(bc) {
  const g = bc.createLinearGradient(0, 0, 0, PLATFORM_H);
  g.addColorStop(0, '#5b4632');
  g.addColorStop(0.55, '#3b2a1c');
  g.addColorStop(1, '#20150d');
  bc.fillStyle = g;
  bc.fillRect(0, 0, w, PLATFORM_H);
  // 木板横缝
  bc.strokeStyle = 'rgba(0,0,0,0.32)';
  bc.lineWidth = 1.5;
  bc.beginPath();
  bc.moveTo(0, PLATFORM_H * 0.42); bc.lineTo(w, PLATFORM_H * 0.42);
  bc.moveTo(0, PLATFORM_H * 0.72); bc.lineTo(w, PLATFORM_H * 0.72);
  bc.stroke();
  // 竖向板缝
  const step = Math.max(36, w / 12);
  bc.strokeStyle = 'rgba(0,0,0,0.22)';
  bc.lineWidth = 1;
  for (let x = step * 0.5; x < w; x += step) {
    bc.beginPath();
    bc.moveTo(x, 0); bc.lineTo(x + rand(-2, 2), PLATFORM_H * 0.42);
    bc.stroke();
    bc.beginPath();
    bc.moveTo(x + step * 0.4, PLATFORM_H * 0.42); bc.lineTo(x + step * 0.4 + rand(-2, 2), PLATFORM_H * 0.72);
    bc.stroke();
  }
  // 顶部亮边 / 底部暗边
  bc.fillStyle = 'rgba(255,220,160,0.14)';
  bc.fillRect(0, 0, w, 2);
  bc.fillStyle = 'rgba(0,0,0,0.4)';
  bc.fillRect(0, PLATFORM_H - 4, w, 4);
  // 零星苔藓
  for (let i = 0; i < Math.floor(w / 60); i++) {
    bc.fillStyle = 'rgba(90,120,60,0.25)';
    bc.beginPath();
    bc.ellipse(rand(0, w), 3, rand(3, 8), rand(1.5, 3), 0, 0, TAU);
    bc.fill();
  }
}

function drawMineFrame(bc) {
  // 两侧立柱
  const postW = 16;
  const postH = Math.min(84, Math.max(48, (h - PLATFORM_H) * 0.16));
  for (const side of [0, 1]) {
    const x = side === 0 ? 4 : w - 4 - postW;
    const g = bc.createLinearGradient(x, 0, x + postW, 0);
    g.addColorStop(0, '#2a1c11');
    g.addColorStop(0.45, '#4a3120');
    g.addColorStop(1, '#20140c');
    bc.fillStyle = g;
    bc.fillRect(x, PLATFORM_H - 2, postW, postH);
    bc.strokeStyle = 'rgba(0,0,0,0.28)';
    bc.lineWidth = 1;
    bc.beginPath();
    for (let k = 0; k < 3; k++) {
      const lx = x + 4 + k * 4.5;
      bc.moveTo(lx, PLATFORM_H + 2);
      bc.lineTo(lx + rand(-2, 2), PLATFORM_H + postH - 4);
    }
    bc.stroke();
    bc.fillStyle = 'rgba(40,44,52,0.85)';
    bc.fillRect(x - 1, PLATFORM_H + 8, postW + 2, 4);
  }
  // 横梁
  const beamY = PLATFORM_H - 2, beamH = 10;
  const bg2 = bc.createLinearGradient(0, beamY, 0, beamY + beamH);
  bg2.addColorStop(0, '#5a3e27');
  bg2.addColorStop(0.5, '#3c2818');
  bg2.addColorStop(1, '#23160d');
  bc.fillStyle = bg2;
  bc.fillRect(0, beamY, w, beamH);
  bc.strokeStyle = 'rgba(0,0,0,0.25)';
  bc.lineWidth = 1;
  for (let y = beamY + 3; y < beamY + 9; y += 2.5) {
    bc.beginPath();
    bc.moveTo(0, y); bc.lineTo(w, y);
    bc.stroke();
  }
  // 斜撑
  const reach = Math.min(w * 0.2, 110);
  bc.strokeStyle = '#3a2616';
  bc.lineWidth = 6;
  bc.lineCap = 'round';
  bc.beginPath();
  bc.moveTo(22, PLATFORM_H + 48);
  bc.lineTo(Math.max(30, reach), PLATFORM_H + 8);
  bc.moveTo(w - 22, PLATFORM_H + 48);
  bc.lineTo(w - Math.max(30, reach), PLATFORM_H + 8);
  bc.stroke();
}

function drawMineLampBg(bc, lx, topY) {
  const len = 16;
  bc.strokeStyle = 'rgba(20,16,12,0.9)';
  bc.lineWidth = 2;
  bc.beginPath();
  bc.moveTo(lx, topY);
  bc.lineTo(lx, topY + len);
  bc.stroke();
  const ly = topY + len + 6;
  const g = bc.createRadialGradient(lx, ly, 2, lx, ly, 54);
  g.addColorStop(0, 'rgba(255,200,90,0.30)');
  g.addColorStop(0.4, 'rgba(255,170,60,0.10)');
  g.addColorStop(1, 'rgba(255,170,60,0)');
  bc.fillStyle = g;
  bc.beginPath();
  bc.arc(lx, ly, 54, 0, TAU);
  bc.fill();
  bc.fillStyle = '#2b2a2a';
  bc.beginPath();
  bc.moveTo(lx - 8, ly - 4);
  bc.lineTo(lx + 8, ly - 4);
  bc.lineTo(lx + 5, ly - 9);
  bc.lineTo(lx - 5, ly - 9);
  bc.closePath();
  bc.fill();
  bc.fillStyle = '#ffe9a8';
  bc.beginPath();
  bc.arc(lx, ly, 4, 0, TAU);
  bc.fill();
  bc.fillStyle = 'rgba(255,255,220,0.9)';
  bc.beginPath();
  bc.arc(lx, ly, 1.8, 0, TAU);
  bc.fill();
}

function drawCobwebBg(bc, x, y, sx, sy) {
  const R = 32;
  bc.save();
  bc.translate(x, y);
  bc.scale(sx, sy);
  bc.strokeStyle = 'rgba(225,230,235,0.14)';
  bc.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const a = i * 0.3;
    bc.beginPath();
    bc.moveTo(0, 0);
    bc.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    bc.stroke();
  }
  for (let k = 1; k <= 3; k++) {
    const rr = R * k / 3;
    bc.beginPath();
    bc.arc(0, 0, rr, 0.05, Math.PI / 2 - 0.05);
    bc.stroke();
  }
  bc.restore();
}

/* =========================================================
   关卡生成
   ========================================================= */
function getLootScale() {
  return clamp((h - 60) / 520, 0.72, 1);
}

function makeItem(type, modsRef, scale, lvlMul) {
  const def = LOOT[type];
  if (lvlMul === undefined) lvlMul = 1;
  let base = def.baseValue;
  let carryType = null;
  if (type === 'bag') base = randInt(3, 33) * 10;
  else if (type === 'chest') base = randInt(18, 34) * 10;
  else if (type === 'mouseCarry') {
    carryType = pickWeighted([['goldS', 4], ['goldL', 3], ['diamond', 2]]);
    base = 45 + LOOT[carryType].baseValue;
  }
  const danger = !!def.danger;
  // 奶洋的臭袜固定价值 1 金币，不受财运/关卡缩放影响
  const value = danger ? 0 : (type === 'sock' ? 1 : Math.round(base * modsRef.valueMul * lvlMul));
  return {
    id: nextItemId++,
    type,
    name: def.name,
    x: 0, y: 0,
    r: def.r * scale,
    weight: def.weight,
    depth: def.depth || [0.05, 0.95],
    moving: !!def.moving,
    vx: 0, minX: 0, maxX: 0,
    carryType,
    value,
    caught: false,
    taken: false,
    offX: 0, offY: 0,
    bob: Math.random() * 10,
  };
}

function buildLevel(level, modsRef) {
  const list = [];
  const scale = getLootScale();
  const lvlMul = 1 + 0.05 * (level - 1);
  const addN = (type, n) => {
    for (let i = 0; i < n; i++) list.push(makeItem(type, modsRef, scale, lvlMul));
  };
  const R = Math.random;

  addN('pebble', randInt(3, 5));
  if (level >= 2) addN('rock', 1 + (level >= 10 ? 1 : 0) + (R() < 0.45 ? 1 : 0));
  addN('goldS', 2 + (level >= 6 ? 1 : 0) + (R() < 0.4 ? 1 : 0));
  if (level >= 3 && R() < 0.82) addN('goldL', 1 + (level >= 9 ? 1 : 0) + (R() < 0.3 ? 1 : 0));
  if (level >= 4 && R() < 0.85) addN('mouse', 1 + (level >= 9 && R() < 0.5 ? 1 : 0));
  if (level >= 5 && R() < 0.85) addN('diamond', 1 + (level >= 12 ? 1 : 0) + (level >= 22 ? 1 : 0));
  if (level >= 6 && R() < 0.78) addN('chest', 1 + (level >= 14 ? 1 : 0));
  if (level >= 7 && R() < 0.78) addN('mouseCarry', 1 + (level >= 14 ? 1 : 0));
  if (level >= 8) addN('tnt', 1 + (level >= 18 ? 1 : 0));
  if (level >= 9 && R() < 0.8) addN('bag', 1 + (R() < 0.4 ? 1 : 0));
  if (level >= 10 && R() < 0.78) addN('fossil', 1 + (level >= 20 ? 1 : 0));
  if (level >= 12 && R() < 0.65) addN('crown', 1 + (level >= 22 ? 1 : 0));
  // 奶洋的臭袜：随机彩蛋，不是每关都有
  if (level >= 2 && R() < 0.3) addN('sock', 1);

  // 保证地下总价值足够（避免脸黑导致无法达标）
  const need = goalFor(level) * 1.9;
  let total = list.reduce((s, it) => s + it.value, 0);
  const minRich = level >= 3 ? 100 : 60;
  const rich = Object.keys(LOOT).filter((t) => {
    const def = LOOT[t];
    return UNLOCK[t] <= level && !def.danger && !def.moving && def.baseValue >= minRich;
  });
  let guard = 0;
  while (total < need && guard++ < 60 && rich.length && list.length < 72) {
    const t = pickWeighted(rich.map((tt) => [tt, LOOT[tt].baseValue >= 200 ? 5 : LOOT[tt].baseValue >= 100 ? 3 : 2]));
    const it = makeItem(t, modsRef, scale, lvlMul);
    list.push(it);
    total += it.value;
  }
  return list;
}

function layoutLevelItems() {
  const area = {
    left: 14, right: w - 14,
    top: ORIGIN.y + 95,
    bottom: h - 18,
  };
  if (area.bottom - area.top < 140) {
    area.top = Math.max(ORIGIN.y + 48, area.bottom - 140);
  }
  layoutItems(items, area);
}

function layoutItems(list, area) {
  const placed = [];
  const hgt = Math.max(1, area.bottom - area.top);
  for (const it of list) {
    const r = it.r;
    const isMouse = it.moving;
    let minX = area.left + r, maxX = area.right - r;
    if (maxX < minX) { minX = maxX = w / 2; }
    let yMin, yMax;
    if (isMouse) {
      yMin = area.top + r + 8;
      yMax = area.bottom - r - 8;
    } else {
      const d = it.depth || [0.05, 0.95];
      yMin = area.top + r + d[0] * hgt * 0.9;
      yMax = area.top + r + d[1] * hgt * 0.9;
      yMin = Math.max(area.top + r, yMin);
      yMax = Math.min(area.bottom - r, yMax);
    }
    if (yMax < yMin) { yMin = yMax = (area.top + area.bottom) / 2; }
    let ok = false, x = 0, y = 0;
    for (let attempt = 0; attempt < 800; attempt++) {
      x = rand(minX, maxX);
      y = rand(yMin, yMax);
      let clash = false;
      for (const p of placed) {
        const dx = x - p.x, dy = y - p.y;
        const rr = r + p.r + 3;
        if (dx * dx + dy * dy < rr * rr) { clash = true; break; }
      }
      if (!clash) { ok = true; break; }
    }
    if (!ok) { x = rand(minX, maxX); y = rand(yMin, yMax); }
    it.x = x; it.y = y;
    if (isMouse) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      it.vx = dir * rand(28, 52);
      const span = Math.min(115, (maxX - minX) / 2);
      it.minX = clamp(x - span, minX, maxX);
      it.maxX = clamp(x + span, minX, maxX);
      if (it.maxX - it.minX < 40) { it.minX = minX; it.maxX = maxX; }
    }
    placed.push(it);
  }
}

/* =========================================================
   关卡流程
   ========================================================= */
function startLevel(level) {
  levelActive = false;
  currentLevel = level;
  showPanel('game');
  resizeCanvas();

  mods = calcMods();
  active = { shield: false, lucky: false };
  if ((state.items.shield || 0) > 0) { state.items.shield--; active.shield = true; }
  if ((state.items.luckycharm || 0) > 0) { state.items.luckycharm--; mods.valueMul += 0.20; active.lucky = true; }

  goal = goalFor(level);
  timeLeft = BASE_TIME + mods.timeBonus;
  collected = 0;
  ending = false;
  sockBuff = 0;
  shake = 0;
  floats = [];
  particles = [];
  items = buildLevel(level, mods);
  layoutLevelItems();
  hook = { angle: 0, dir: 1, length: SWING_MIN_LEN, state: 'swing', caught: null };
  hudCache = {};
  levelActive = true;
  state.started = true;
  elBtnSound.textContent = state.sound ? '🔊' : '🔇';
  saveState();
  syncToolbar();
  syncHud();

  if (active.shield) addFloat(ORIGIN.x, ORIGIN.y + 80, '🛡 护盾已就绪', '#7ee7ff', 15);
  if (active.lucky) addFloat(ORIGIN.x, ORIGIN.y + 112, '🍀 幸运符生效', '#9dffb0', 15);
}

function finishLevel() {
  if (!levelActive) return;
  levelActive = false;
  ending = false;
  const lvl = currentLevel;
  const success = collected >= goal;
  let bonus = 0;
  if (success) {
    bonus = Math.round(collected * mods.harvestBonus);
    state.coins += collected + bonus;
    state.talentPoints += 1;
    state.level = lvl + 1;
    state.best = Math.max(state.best || 0, lvl);
    sfx('win');
  } else {
    sfx('lose');
  }
  lastResult = { success, level: lvl, collected, goal, bonus };
  saveState();
  showPanel('result');
}

function launchHook() {
  if (ui !== 'game' || !levelActive || ending) return;
  if (hook.state !== 'swing') return;
  hook.state = 'extend';
  hook.caught = null;
  sfx('launch');
}

function hookTip() {
  return {
    x: ORIGIN.x + Math.sin(hook.angle) * hook.length,
    y: ORIGIN.y + Math.cos(hook.angle) * hook.length,
  };
}

function findHit(tx, ty) {
  let best = null, bestD = Infinity;
  for (const it of items) {
    if (it.taken || it.caught) continue;
    const rr = it.r * 0.8 + mods.hookR;
    const dx = it.x - tx, dy = it.y - ty;
    const d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 < bestD) { best = it; bestD = d2; }
  }
  return best;
}

function grab(it) {
  const tip = hookTip();
  it.caught = true;
  it.offX = it.x - tip.x;
  it.offY = it.y - tip.y;
  hook.caught = it;
  hook.state = 'retract';
  sfx('hit');
  if (it.type === 'tnt') addFloat(tip.x, tip.y, '危险！', '#ff8a8a', 15);
}

function discover(type) {
  if (!state.discovered || typeof state.discovered !== 'object') state.discovered = {};
  if (state.discovered[type]) return false;
  state.discovered[type] = true;
  saveState();
  return true;
}

function settle(it) {
  it.caught = false;
  it.taken = true;
  if (discover(it.type)) {
    addFloat(ORIGIN.x + rand(-30, 30), ORIGIN.y + 58, `📖 新图鉴：${it.name}`, '#9ad7ff', 14);
  }
  if (it.type === 'tnt') {
    const lv = mods.sapperLv;
    if (active.shield) {
      active.shield = false;
      addFloat(ORIGIN.x, ORIGIN.y + 50, '🛡 护盾抵挡了爆炸！', '#7ee7ff', 16);
      sfx('shield');
      return;
    }
    if (lv >= 5) {
      collected += 25;
      addFloat(ORIGIN.x, ORIGIN.y + 30, '+25 拆弹成功', '#9dffb0', 16);
      sfx('coin');
      return;
    }
    const loss = Math.round(60 * (1 - 0.2 * lv));
    collected = Math.max(0, collected - loss);
    timeLeft = Math.max(0, timeLeft - 1.5);
    shake = 0.4;
    addBurst(ORIGIN.x, ORIGIN.y + 24, '#ff7a3d', 26);
    addFloat(ORIGIN.x, ORIGIN.y + 26, `-${loss} 金币 · -1.5秒`, '#ff6b6b', 16);
    sfx('boom');
    try { if (navigator.vibrate) navigator.vibrate(70); } catch (e) { /* ignore */ }
    return;
  }
  let val = it.value;
  const isSock = it.type === 'sock';
  let double = false;
  if (!isSock && mods.luckyChance > 0 && Math.random() < mods.luckyChance) { val *= 2; double = true; }
  collected += val;
  if (isSock) {
    sockBuff = 10;
    addFloat(ORIGIN.x + rand(-26, 26), ORIGIN.y + 30, `+${fmt(val)} 🧦 回收速度 +50% · 10秒`, '#ffc6da', 16);
    addBurst(ORIGIN.x, ORIGIN.y + 20, '#f2a9c4', 12);
    sfx('power');
  } else {
    addFloat(ORIGIN.x + rand(-26, 26), ORIGIN.y + 30, `+${fmt(val)}${double ? ' ✨双倍' : ''}`, double ? '#ffe27a' : '#ffd257', 17);
    addBurst(ORIGIN.x, ORIGIN.y + 20, '#ffd257', 8);
    sfx('coin');
  }
}

function update(dt) {
  if (!ending) timeLeft = Math.max(0, timeLeft - dt);
  if (sockBuff > 0) sockBuff = Math.max(0, sockBuff - dt);

  // 老鼠移动
  for (const it of items) {
    if (it.taken || !it.moving || it.caught) continue;
    it.x += it.vx * dt;
    if (it.x < it.minX) { it.x = it.minX; it.vx = Math.abs(it.vx); }
    else if (it.x > it.maxX) { it.x = it.maxX; it.vx = -Math.abs(it.vx); }
  }

  // 钩子
  if (hook.state === 'swing') {
    const sp = SWING_SPEED * mods.swingMul;
    hook.angle += hook.dir * sp * dt;
    if (hook.angle >= MAX_ANGLE) { hook.angle = MAX_ANGLE; hook.dir = -1; }
    else if (hook.angle <= -MAX_ANGLE) { hook.angle = -MAX_ANGLE; hook.dir = 1; }
    hook.length = SWING_MIN_LEN;
  } else if (hook.state === 'extend') {
    let remain = EXTEND_SPEED * mods.extendMul * dt;
    while (remain > 0 && hook.state === 'extend') {
      const step = Math.min(10, remain);
      remain -= step;
      hook.length += step;
      const tip = hookTip();
      if (tip.x < 6 || tip.x > w - 6 || tip.y > h - 4) {
        hook.state = 'retract';
        break;
      }
      const hit = findHit(tip.x, tip.y);
      if (hit) { grab(hit); break; }
    }
  } else if (hook.state === 'retract') {
    const wt = hook.caught ? hook.caught.weight : 0;
    const sockMul = sockBuff > 0 ? 1.5 : 1;
    const sp = RETRACT_SPEED * mods.retractMul * sockMul / (1 + wt * mods.weightFactor);
    hook.length -= sp * dt;
    if (hook.length <= SWING_MIN_LEN) {
      hook.length = SWING_MIN_LEN;
      if (hook.caught) {
        const it = hook.caught;
        hook.caught = null;
        hook.state = 'swing';
        settle(it);
      } else {
        hook.state = 'swing';
      }
    } else if (hook.caught) {
      const tip = hookTip();
      hook.caught.x = tip.x + hook.caught.offX;
      hook.caught.y = tip.y + hook.caught.offY;
    }
  }

  // 结束判定
  if (!ending && timeLeft <= 0) {
    ending = true;
    if (!(hook.state === 'retract' && hook.caught)) { finishLevel(); return; }
  }
  if (ending && hook.state === 'swing') { finishLevel(); return; }

  // 特效
  for (const f of floats) { f.life += dt; f.y += f.vy * dt; }
  floats = floats.filter((f) => f.life < f.max);
  for (const p of particles) {
    p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt;
  }
  particles = particles.filter((p) => p.life < p.max);
  if (shake > 0) shake = Math.max(0, shake - dt);

  syncToolbar();
}

/* ---------- 特效数据 ---------- */
function addFloat(x, y, text, color, size) {
  floats.push({ x, y, text, color: color || '#ffd257', size: size || 16, life: 0, max: 1.05, vy: -38 });
}
function addBurst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU;
    const sp = rand(40, 190);
    particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0, max: rand(0.35, 0.75), color, size: rand(1.8, 4),
    });
  }
}

/* ---------- 道具 ---------- */
function useBomb() {
  if (ui !== 'game' || !levelActive || ending) return;
  if ((state.items.bomb || 0) <= 0) return;
  if (!hook.caught) {
    addFloat(ORIGIN.x, ORIGIN.y + 60, '没有钩住东西', '#ffb86b', 14);
    return;
  }
  state.items.bomb--;
  const it = hook.caught;
  it.taken = true;
  it.caught = false;
  hook.caught = null;
  hook.state = 'retract';
  addFloat(ORIGIN.x, ORIGIN.y + 40, '💥 已丢弃', '#ffb86b', 15);
  addBurst(ORIGIN.x, ORIGIN.y + 36, '#ffb86b', 8);
  sfx('hit');
  saveState();
  syncToolbar();
}
function useHourglass() {
  if (ui !== 'game' || !levelActive || ending) return;
  if ((state.items.hourglass || 0) <= 0) return;
  if (timeLeft <= 0) return;
  state.items.hourglass--;
  timeLeft += 8;
  addFloat(ORIGIN.x, ORIGIN.y + 44, '+8 秒', '#7ee7ff', 16);
  sfx('power');
  saveState();
  syncToolbar();
}

/* ---------- HUD ---------- */
function syncToolbar() {
  const b = state.items.bomb || 0;
  const hg = state.items.hourglass || 0;
  if (elNBomb.textContent !== String(b)) elNBomb.textContent = String(b);
  if (elNHour.textContent !== String(hg)) elNHour.textContent = String(hg);
  const bombDisabled = b <= 0 || !hook || !hook.caught || !levelActive || ending;
  const hourDisabled = hg <= 0 || !levelActive || ending;
  if (elBomb.disabled !== bombDisabled) elBomb.disabled = bombDisabled;
  if (elHour.disabled !== hourDisabled) elHour.disabled = hourDisabled;
}

function syncHud() {
  if (!levelActive && ui !== 'game') return;
  const t = Math.max(0, Math.ceil(timeLeft));
  if (hudCache.level !== currentLevel) { elHLevel.textContent = currentLevel; hudCache.level = currentLevel; }
  if (hudCache.time !== t) {
    elHTime.textContent = t;
    hudCache.time = t;
    elTimeWrap.classList.toggle('low', t <= 10);
  }
  const coins = state.coins + collected;
  if (hudCache.coins !== coins) { elHCoins.textContent = fmt(coins); hudCache.coins = coins; }
  const prog = fmt(collected) + ' / ' + fmt(goal);
  if (hudCache.prog !== prog) { elHProg.textContent = prog; hudCache.prog = prog; }
  const pct = goal > 0 ? Math.min(100, collected / goal * 100) : 0;
  const pctStr = pct.toFixed(1) + '%';
  if (hudCache.pct !== pctStr) { elHBar.style.width = pctStr; hudCache.pct = pctStr; }
  const done = collected >= goal;
  if (hudCache.done !== done) {
    elHBar.classList.toggle('done', done);
    elHProg.classList.toggle('ok', done);
    elBtnFinish.hidden = !done;
    hudCache.done = done;
  }
}

/* =========================================================
   绘制
   ========================================================= */
function roundRectPath(x, y, ww, hh, r) {
  r = Math.min(r, ww / 2, hh / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + ww, y, x + ww, y + hh, r);
  ctx.arcTo(x + ww, y + hh, x, y + hh, r);
  ctx.arcTo(x, y + hh, x, y, r);
  ctx.arcTo(x, y, x + ww, y, r);
  ctx.closePath();
}

function drawBackground() {
  if (bgCanvas) {
    ctx.drawImage(bgCanvas, 0, 0, w, h);
    return;
  }
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2c2118');
  bg.addColorStop(1, '#0d0a08');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
}

function drawRockShape(r, big) {
  const g = ctx.createLinearGradient(-r, -r, r, r);
  if (big) { g.addColorStop(0, '#9aa3ad'); g.addColorStop(1, '#5a626c'); }
  else { g.addColorStop(0, '#8a929c'); g.addColorStop(1, '#5a6069'); }
  ctx.fillStyle = g;
  const pts = [[-0.9, 0.1], [-0.55, -0.8], [0.1, -0.95], [0.8, -0.5], [0.95, 0.3], [0.5, 0.85], [-0.3, 0.9]];
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0] * r, y = pts[i][1] * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.28, -r * 0.34, r * 0.28, r * 0.16, -0.5, 0, TAU);
  ctx.fill();
  if (big) {
    ctx.strokeStyle = 'rgba(25,30,36,0.55)';
    ctx.lineWidth = Math.max(1.4, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.22);
    ctx.lineTo(-r * 0.16, r * 0.12);
    ctx.lineTo(r * 0.2, r * 0.46);
    ctx.stroke();
  }
}

function drawGoldShape(r) {
  const g = ctx.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, '#fff6b0');
  g.addColorStop(0.45, '#ffd23f');
  g.addColorStop(1, '#c98a12');
  ctx.fillStyle = g;
  const pts = [[-0.85, 0.05], [-0.6, -0.62], [-0.05, -0.92], [0.65, -0.55], [0.9, 0.15], [0.5, 0.82], [-0.15, 0.86], [-0.7, 0.55]];
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0] * r, y = pts[i][1] * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.25, -r * 0.32, r * 0.26, r * 0.12, -0.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,76,0,0.45)';
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, r * 0.2);
  ctx.lineTo(r * 0.15, r * 0.45);
  ctx.stroke();
}

function drawDiamondShape(r) {
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#e4fcff');
  g.addColorStop(0.5, '#57d6f5');
  g.addColorStop(1, '#1a8fc7');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-r * 0.75, -r * 0.25);
  ctx.lineTo(-r * 0.4, -r * 0.72);
  ctx.lineTo(r * 0.4, -r * 0.72);
  ctx.lineTo(r * 0.75, -r * 0.25);
  ctx.lineTo(0, r * 0.95);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.beginPath();
  ctx.moveTo(-r * 0.75, -r * 0.25); ctx.lineTo(r * 0.75, -r * 0.25);
  ctx.moveTo(-r * 0.4, -r * 0.25); ctx.lineTo(0, -r * 0.72);
  ctx.moveTo(r * 0.4, -r * 0.25); ctx.lineTo(0, -r * 0.72);
  ctx.moveTo(-r * 0.4, -r * 0.25); ctx.lineTo(0, r * 0.95);
  ctx.moveTo(r * 0.4, -r * 0.25); ctx.lineTo(0, r * 0.95);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(-r * 0.2, -r * 0.45, r * 0.1, 0, TAU);
  ctx.fill();
}

function drawMouseShape(r, carryType, dir) {
  ctx.save();
  if (dir < 0) ctx.scale(-1, 1);
  // 尾巴
  ctx.strokeStyle = '#c9a0a8';
  ctx.lineWidth = Math.max(1.5, r * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 0.7, r * 0.15);
  ctx.quadraticCurveTo(r * 1.5, r * 0.2, r * 1.25, -r * 0.4);
  ctx.stroke();
  // 身体
  ctx.fillStyle = '#9aa3b0';
  ctx.beginPath();
  ctx.ellipse(r * 0.15, 0, r * 0.85, r * 0.62, 0, 0, TAU);
  ctx.fill();
  // 头（默认朝左）
  ctx.beginPath();
  ctx.arc(-r * 0.65, -r * 0.2, r * 0.48, 0, TAU);
  ctx.fill();
  // 耳朵
  ctx.fillStyle = '#b8c0cc';
  ctx.beginPath();
  ctx.arc(-r * 0.5, -r * 0.62, r * 0.28, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#e8a7b5';
  ctx.beginPath();
  ctx.arc(-r * 0.5, -r * 0.62, r * 0.14, 0, TAU);
  ctx.fill();
  // 眼睛
  ctx.fillStyle = '#1c1f25';
  ctx.beginPath();
  ctx.arc(-r * 0.78, -r * 0.28, r * 0.09, 0, TAU);
  ctx.fill();
  // 鼻子
  ctx.fillStyle = '#e8a7b5';
  ctx.beginPath();
  ctx.arc(-r * 1.06, -r * 0.12, r * 0.12, 0, TAU);
  ctx.fill();
  // 脚
  ctx.fillStyle = '#7f8794';
  ctx.beginPath();
  ctx.ellipse(-r * 0.25, r * 0.58, r * 0.2, r * 0.1, 0, 0, TAU);
  ctx.ellipse(r * 0.5, r * 0.58, r * 0.2, r * 0.1, 0, 0, TAU);
  ctx.fill();
  // 叼着的战利品
  if (carryType) {
    ctx.save();
    ctx.translate(-r * 1.22, r * 0.08);
    ctx.scale(0.5, 0.5);
    if (carryType === 'diamond') drawDiamondShape(r * 1.1);
    else drawGoldShape(r * 1.05);
    ctx.restore();
  }
  ctx.restore();
}

function drawChestShape(r) {
  // 底座
  ctx.fillStyle = '#8a5a2b';
  roundRectPath(-r * 0.9, -r * 0.35, r * 1.8, r * 1.0, r * 0.18);
  ctx.fill();
  // 盖子
  ctx.fillStyle = '#a06a33';
  ctx.beginPath();
  ctx.moveTo(-r * 0.9, -r * 0.35);
  ctx.quadraticCurveTo(0, -r * 1.15, r * 0.9, -r * 0.35);
  ctx.closePath();
  ctx.fill();
  // 金箍
  ctx.fillStyle = '#e8b53a';
  ctx.fillRect(-r * 0.13, -r * 0.9, r * 0.26, r * 1.5);
  ctx.fillRect(-r * 0.9, -r * 0.35, r * 1.8, r * 0.14);
  // 锁
  ctx.fillStyle = '#ffd75e';
  roundRectPath(-r * 0.2, -r * 0.2, r * 0.4, r * 0.46, r * 0.08);
  ctx.fill();
  ctx.fillStyle = '#6b4a12';
  ctx.beginPath();
  ctx.arc(0, r * 0.02, r * 0.07, 0, TAU);
  ctx.fill();
}

function drawTntShape(r) {
  const g = ctx.createLinearGradient(-r, 0, r, 0);
  g.addColorStop(0, '#8a2222');
  g.addColorStop(0.5, '#d64545');
  g.addColorStop(1, '#7a1c1c');
  ctx.fillStyle = g;
  roundRectPath(-r * 0.65, -r * 0.7, r * 1.3, r * 1.4, r * 0.2);
  ctx.fill();
  ctx.fillStyle = '#f3c13a';
  ctx.fillRect(-r * 0.65, -r * 0.2, r * 1.3, r * 0.4);
  ctx.fillStyle = '#402000';
  ctx.font = `bold ${Math.max(8, Math.round(r * 0.45))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TNT', 0, r * 0.02);
  // 导火索
  ctx.strokeStyle = '#d8c39a';
  ctx.lineWidth = Math.max(1.5, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.7);
  ctx.quadraticCurveTo(r * 0.3, -r * 1.1, r * 0.1, -r * 1.25);
  ctx.stroke();
  const flick = 0.7 + 0.3 * Math.sin(now / 100);
  ctx.fillStyle = '#ffcf5c';
  ctx.beginPath();
  ctx.arc(r * 0.1, -r * 1.28, r * 0.16 * flick, 0, TAU);
  ctx.fill();
}

function drawBagShape(r) {
  const g = ctx.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, '#c98a55');
  g.addColorStop(1, '#8a5a2b');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, -r * 0.7);
  ctx.bezierCurveTo(-r * 1.05, -r * 0.25, -r * 1.0, r * 0.85, 0, r * 0.9);
  ctx.bezierCurveTo(r * 1.0, r * 0.85, r * 1.05, -r * 0.25, r * 0.35, -r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7a4a20';
  ctx.fillRect(-r * 0.42, -r * 0.85, r * 0.84, r * 0.2);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = `bold ${Math.round(r * 0.95)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, r * 0.16);
}

function drawFossilShape(r) {
  ctx.fillStyle = '#c9b48a';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.95, r * 0.75, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#8a744a';
  ctx.lineWidth = Math.max(1.5, r * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = t * Math.PI * 3.2;
    const rad = r * 0.6 * (1 - t * 0.8);
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.7;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawCrownShape(r) {
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#ffe98a');
  g.addColorStop(1, '#d29a1e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, r * 0.55);
  ctx.lineTo(-r * 0.95, -r * 0.35);
  ctx.lineTo(-r * 0.45, r * 0.0);
  ctx.lineTo(0, -r * 0.75);
  ctx.lineTo(r * 0.45, r * 0.0);
  ctx.lineTo(r * 0.95, -r * 0.35);
  ctx.lineTo(r * 0.85, r * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8b53a';
  roundRectPath(-r * 0.85, r * 0.42, r * 1.7, r * 0.25, r * 0.08);
  ctx.fill();
  ctx.fillStyle = '#e84141';
  ctx.beginPath();
  ctx.arc(0, -r * 0.1, r * 0.15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#4fc3f7';
  ctx.beginPath();
  ctx.arc(-r * 0.5, r * 0.28, r * 0.12, 0, TAU);
  ctx.arc(r * 0.5, r * 0.28, r * 0.12, 0, TAU);
  ctx.fill();
}

function drawSockShape(r) {
  ctx.save();
  // 臭味线条
  ctx.strokeStyle = 'rgba(150, 230, 140, 0.8)';
  ctx.lineWidth = Math.max(1.2, r * 0.09);
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const ox = -r * 0.3 + i * r * 0.28;
    const off = Math.sin(now / 260 + i * 1.7) * r * 0.08;
    ctx.beginPath();
    ctx.moveTo(ox + off, -r * 1.0);
    ctx.quadraticCurveTo(ox + r * 0.16 + off, -r * 1.2, ox + off, -r * 1.4);
    ctx.stroke();
  }
  // 袜筒 + 袜脚
  ctx.fillStyle = '#f2a9c4';
  roundRectPath(-r * 0.46, -r * 0.92, r * 0.58, r * 1.25, r * 0.12);
  ctx.fill();
  roundRectPath(-r * 0.46, r * 0.08, r * 1.28, r * 0.62, r * 0.22);
  ctx.fill();
  // 条纹
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 0.46, -r * 0.64, r * 0.58, r * 0.16);
  ctx.fillRect(-r * 0.46, -r * 0.36, r * 0.58, r * 0.16);
  // 袜口
  roundRectPath(-r * 0.5, -r * 1.02, r * 0.66, r * 0.2, r * 0.08);
  ctx.fill();
  // 袜尖和脚跟
  ctx.fillStyle = '#d980a2';
  ctx.beginPath();
  ctx.ellipse(r * 0.72, r * 0.4, r * 0.22, r * 0.29, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, r * 0.5, r * 0.2, r * 0.18, 0, 0, TAU);
  ctx.fill();
  // 高光
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.25, -r * 0.2, r * 0.08, r * 0.3, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawLootShape(type, r, carryType, dir) {
  const d = dir === undefined ? 1 : dir;
  switch (type) {
    case 'pebble': drawRockShape(r, false); break;
    case 'rock': drawRockShape(r, true); break;
    case 'goldS':
    case 'goldL': drawGoldShape(r); break;
    case 'diamond': drawDiamondShape(r); break;
    case 'mouse': drawMouseShape(r, null, d); break;
    case 'mouseCarry': drawMouseShape(r, carryType || 'diamond', d); break;
    case 'chest': drawChestShape(r); break;
    case 'tnt': drawTntShape(r); break;
    case 'bag': drawBagShape(r); break;
    case 'fossil': drawFossilShape(r); break;
    case 'crown': drawCrownShape(r); break;
    case 'sock': drawSockShape(r); break;
  }
}

function drawItem(it) {
  if (it.taken) return;
  ctx.save();
  ctx.translate(it.x, it.y);
  if (it.moving && !it.caught) ctx.translate(0, Math.sin(now / 280 + it.bob) * 1.2);
  if (it.caught) ctx.rotate(Math.sin(now / 45) * 0.06);
  const dir = (it.type === 'mouse' || it.type === 'mouseCarry') ? (it.vx < 0 ? 1 : -1) : 1;
  drawLootShape(it.type, it.r, it.carryType, dir);
  ctx.restore();
}

function drawMiner() {
  const base = PLATFORM_H - 2;
  ctx.save();
  // 脚底影子
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(ORIGIN.x, base, 15, 4, 0, 0, TAU);
  ctx.fill();
  if (minerImg && minerImg.complete && minerImg.naturalWidth > 0) {
    const mh = 48;
    const mw = mh * minerImg.naturalWidth / minerImg.naturalHeight;
    ctx.drawImage(minerImg, ORIGIN.x - mw / 2, base - mh + 1, mw, mh);
  } else {
    // 图片没加载出来时的简笔奶蛙
    ctx.translate(ORIGIN.x, base);
    ctx.fillStyle = '#f4c62e';
    ctx.beginPath();
    ctx.ellipse(0, -22, 15, 22, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f3e0a2';
    ctx.beginPath();
    ctx.ellipse(0, -15, 9, 11, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#cfe6b0';
    ctx.beginPath();
    ctx.arc(-5, -37, 4.4, 0, TAU);
    ctx.arc(5, -36, 4.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(-5, -37, 2, 0, TAU);
    ctx.arc(5, -36, 2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#8a7a68';
    ctx.beginPath();
    ctx.ellipse(-8, -1, 6, 3, 0, 0, TAU);
    ctx.ellipse(8, -1, 6, 3, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawHook() {
  const tip = hookTip();
  // 绳
  ctx.strokeStyle = '#d9c49a';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ORIGIN.x, ORIGIN.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  // 绞盘
  ctx.fillStyle = '#8a734d';
  ctx.beginPath();
  ctx.arc(ORIGIN.x, ORIGIN.y, 6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#5c4a2f';
  ctx.beginPath();
  ctx.arc(ORIGIN.x, ORIGIN.y, 3, 0, TAU);
  ctx.fill();
  // 钩爪
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(-hook.angle);
  ctx.strokeStyle = '#cfd6e0';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, -4);
  ctx.quadraticCurveTo(-12, 5, -4, 11);
  ctx.lineTo(0, 7);
  ctx.moveTo(7, -4);
  ctx.quadraticCurveTo(12, 5, 4, 11);
  ctx.lineTo(0, 7);
  ctx.stroke();
  ctx.fillStyle = '#9aa4b3';
  ctx.beginPath();
  ctx.arc(0, -2, 4.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#dfe5ee';
  ctx.beginPath();
  ctx.arc(-1, -3.5, 1.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    const alpha = 1 - p.life / p.max;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloats() {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 16px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  for (const f of floats) {
    const alpha = Math.max(0, 1 - f.life / f.max);
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${f.size}px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawSockBuff() {
  if (sockBuff <= 0) return;
  const txt = `🧦 回收速度+50% ${sockBuff.toFixed(1)}s`;
  const bw = Math.min(w - 20, 180);
  const bh = 28;
  const bx = 10;
  const by = ORIGIN.y + 8;
  ctx.save();
  ctx.font = 'bold 12px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(12, 20, 30, 0.82)';
  roundRectPath(bx, by, bw, bh, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 169, 196, 0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffd9e6';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, bx + 12, by + bh / 2 + 1);
  ctx.restore();
}

function render() {
  if (!w || !h) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawBackground();
  ctx.save();
  if (shake > 0) {
    const s = shake * 16;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  for (const it of items) drawItem(it);
  drawMiner();
  drawHook();
  drawParticles();
  drawFloats();
  ctx.restore();
  drawSockBuff();
}

/* =========================================================
   面板（HTML）
   ========================================================= */
function menuHtml() {
  const hasSave = state.started;
  return `<div class="panel menu">
    <div class="logo">⛏️</div>
    <h1>黄金矿工</h1>
    <p class="sub">淘金之路 · 单机网页版</p>
    <div class="stats">
      <div>最高通关<b>${state.best ? '第 ' + state.best + ' 关' : '—'}</b></div>
      <div>金币<b>${fmt(state.coins)}</b></div>
      <div>天赋点<b>${state.talentPoints}</b></div>
    </div>
    <div class="btn-col">
      ${hasSave ? `<button class="primary big" data-act="continue">▶ 继续游戏（第 ${state.level} 关）</button>` : ''}
      <button class="${hasSave ? 'ghost big' : 'primary big'}" data-act="start">${hasSave ? '🔄 重新开始' : '⛏ 开始游戏'}</button>
      <div class="btn-row" style="margin-top:2px">
        <button class="ghost" data-act="codex">📖 图鉴</button>
        <button class="ghost" data-act="shop">🛒 商店</button>
        <button class="ghost" data-act="talents">🌳 天赋树</button>
        <button class="ghost" data-act="help">❓ 玩法</button>
      </div>
    </div>
  </div>`;
}

function helpHtml() {
  return `<div class="panel">
    <div class="panel-head"><h2>❓ 玩法说明</h2></div>
    <div class="help-body">
      <p><b>怎么玩：</b>点击屏幕（电脑也可以按空格 / ↓）放下钩子。钩子抓住碰到的第一件东西后收回，越重的东西收得越慢。</p>
      <ul>
        <li>🪨 小石头 / 大石头：又重又不值钱，尽量避开</li>
        <li>🟡 金块 / 大金块：稳定的收入</li>
        <li>💎 钻石：轻又值钱</li>
        <li>🐭 小老鼠、叼宝石的小老鼠：会左右移动，抓稳了很赚</li>
        <li>🧰 藏宝箱：沉甸甸的惊喜</li>
        <li>❓ 神秘袋：价值随机</li>
        <li>🦴 化石、👑 王冠：稀有宝物</li>
        <li>🧨 炸药桶：钩上来会爆炸，扣金币还扣时间！可以在它收回前用炸弹丢掉</li>
        <li>🧦 奶洋的臭袜：只值 1 金币，但拉上来后 10 秒内回收速度 +50%，而且不是每关都有</li>
      </ul>
      <p><b>过关：</b>在限定时间内挖到目标金额。达标后可以继续挖，也可以点“收工”提前结算。时间到还没达标，本关收获不计入金币，可以重试。</p>
      <p><b>成长：</b>每过一关获得 1 点天赋点；挖到的金币可以在商店购买永久升级和关卡道具。战利品会随着关卡推进逐渐解锁更多种类。</p>
      <p><b>图鉴：</b>在菜单打开“图鉴”，可以查看已经抓到过的战利品；还没获得的会显示成问号。</p>
      <p><b>操作：</b>点击 / 空格 / ↓ 发射 · B 炸弹 · T 沙漏 · P 或 Esc 暂停</p>
      <div class="btn-row"><button class="ghost" data-act="back">返回</button></div>
    </div>
  </div>`;
}

function resultHtml() {
  const r = lastResult;
  if (!r) return '';
  if (r.success) {
    return `<div class="panel">
      <div class="rtitle">🎉 第 ${r.level} 关 完成！</div>
      <div class="rbig">+${fmt(r.collected)} 🪙</div>
      <div class="rrow"><span>本关挖掘</span><b>${fmt(r.collected)}</b></div>
      <div class="rrow"><span>过关目标</span><b>${fmt(r.goal)}</b></div>
      ${r.bonus > 0 ? `<div class="rrow"><span>丰收奖金</span><b>+${fmt(r.bonus)}</b></div>` : ''}
      <div class="rrow"><span>天赋点</span><b>+1 ✨</b></div>
      <div class="rrow"><span>金币余额</span><b>${fmt(state.coins)}</b></div>
      <div class="btn-row">
        <button class="ghost" data-act="shop">🛒 商店</button>
        <button class="ghost" data-act="talents">🌳 天赋</button>
        <button class="primary" data-act="next">⛏ 进入第 ${state.level} 关</button>
      </div>
      <div class="btn-row" style="margin-top:10px">
        <button class="ghost" data-act="menu">返回菜单</button>
      </div>
    </div>`;
  }
  return `<div class="panel">
    <div class="rtitle bad">⏰ 时间到，未达标</div>
    <div class="rrow"><span>本关挖掘</span><b>${fmt(r.collected)}</b></div>
    <div class="rrow"><span>过关目标</span><b>${fmt(r.goal)}</b></div>
    <p class="hint">本关收获不计入金币。去商店或天赋树提升一下，再试一次吧！</p>
    <div class="btn-row">
      <button class="ghost" data-act="shop">🛒 商店</button>
      <button class="ghost" data-act="talents">🌳 天赋</button>
      <button class="primary" data-act="retry">🔁 重试第 ${r.level} 关</button>
    </div>
    <div class="btn-row" style="margin-top:10px">
      <button class="ghost" data-act="menu">返回菜单</button>
    </div>
  </div>`;
}

function pauseHtml() {
  return `<div class="panel">
    <div class="rtitle">⏸ 已暂停</div>
    <p class="pause-time">第 ${currentLevel} 关 · 剩余 ${Math.max(0, Math.ceil(timeLeft))} 秒</p>
    <div class="btn-col">
      <button class="primary" data-act="resume">▶ 继续游戏</button>
      <button class="ghost" data-act="giveup">放弃本关，返回菜单</button>
    </div>
  </div>`;
}

function codexHtml() {
  const total = CODEX_LIST.length;
  const found = CODEX_LIST.filter((t) => state.discovered && state.discovered[t]).length;
  let cards = '';
  for (const t of CODEX_LIST) {
    const has = !!(state.discovered && state.discovered[t]);
    if (has) {
      cards += `<div class="cx-card found">
        <canvas class="cx-icon" data-type="${t}" width="64" height="64"></canvas>
        <div class="cx-name">${LOOT[t].name}</div>
        <div class="cx-val">${codexValue(t)}</div>
        <div class="cx-desc">${CODEX_DESC[t] || ''}</div>
      </div>`;
    } else {
      cards += `<div class="cx-card locked">
        <div class="cx-q">?</div>
        <div class="cx-name">？？？</div>
        <div class="cx-desc">还没有抓到过</div>
      </div>`;
    }
  }
  return `<div class="panel wide">
    <div class="panel-head"><h2>📖 战利品图鉴</h2><div class="tp">已收集 <b>${found}</b> / ${total}</div></div>
    <p class="cx-hint">把战利品拉回地面就算“获得”，会记录在这里；问号是还没见过的战利品。</p>
    <div class="codex-grid">${cards}</div>
    <div class="btn-row"><button class="ghost" data-act="back">返回</button></div>
  </div>`;
}

function drawCodexIcons() {
  if (typeof overlay.querySelectorAll !== 'function') return;
  const nodes = overlay.querySelectorAll('canvas.cx-icon');
  for (const cv of nodes) {
    const type = cv.dataset.type;
    if (!LOOT[type]) continue;
    const size = 64;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(size * ratio);
    cv.height = Math.round(size * ratio);
    cv.style.width = size + 'px';
    cv.style.height = size + 'px';
    const c2 = cv.getContext('2d');
    if (!c2) continue;
    c2.setTransform(ratio, 0, 0, ratio, 0, 0);
    c2.clearRect(0, 0, size, size);
    const oldCtx = ctx;
    ctx = c2;
    c2.save();
    c2.translate(size / 2, size / 2 + 1);
    drawLootShape(type, 20, type === 'mouseCarry' ? 'diamond' : null, 1);
    c2.restore();
    ctx = oldCtx;
  }
}

function shopHtml() {
  let h = `<div class="panel">
    <div class="panel-head"><h2>🛒 商店</h2><div class="coins">🪙 ${fmt(state.coins)}</div></div>
    <div class="shop-sec">永久升级</div>`;
  for (const id of Object.keys(UPGRADES)) {
    const u = UPGRADES[id];
    const lv = upgLv(id);
    const maxed = lv >= u.max;
    const cost = maxed ? 0 : shopPrice(u.costs[lv]);
    const can = !maxed && state.coins >= cost;
    h += `<div class="shop-item">
      <div class="si-info">
        <div class="si-name">${u.name} <span class="lv">Lv.${lv}/${u.max}</span></div>
        <div class="si-desc">${u.desc}</div>
      </div>
      <button data-act="buyUp" data-arg="${id}" ${can ? '' : 'disabled'}>${maxed ? '已满级' : '🪙 ' + fmt(cost)}</button>
    </div>`;
  }
  h += `<div class="shop-sec">关卡道具（买了自动存放在背包里）</div>`;
  for (const id of Object.keys(CONSUMABLES)) {
    const c = CONSUMABLES[id];
    const cost = shopPrice(c.price);
    const have = state.items[id] || 0;
    const can = state.coins >= cost;
    h += `<div class="shop-item">
      <div class="si-info">
        <div class="si-name">${c.name} <span class="lv">持有 ${have}</span></div>
        <div class="si-desc">${c.desc}</div>
      </div>
      <button data-act="buyItem" data-arg="${id}" ${can ? '' : 'disabled'}>🪙 ${fmt(cost)}</button>
    </div>`;
  }
  h += `<div class="btn-row"><button class="ghost" data-act="back">返回</button></div></div>`;
  return h;
}

const BRANCH_NAMES = [['miner', '⛏ 矿工系'], ['luck', '🍀 幸运系'], ['skill', '🎯 技巧系']];

function talentCard(def) {
  const lv = talentLv(def.id);
  const maxed = lv >= def.max;
  const lockReqs = def.req.filter((r) => talentLv(r[0]) < r[1]);
  const locked = lockReqs.length > 0;
  const can = !maxed && !locked && state.talentPoints >= 1;
  const cur = lv > 0 ? def.cur(lv) : '尚未学习';
  let reqTxt = '';
  if (locked) reqTxt = `<div class="treq">🔒 需要：${lockReqs.map((r) => `${TALENT_MAP[r[0]].name} Lv.${r[1]}`).join('、')}</div>`;
  let btn;
  if (maxed) btn = `<button disabled>已满级</button>`;
  else if (locked) btn = `<button disabled>🔒 未解锁</button>`;
  else btn = `<button data-act="buyTalent" data-arg="${def.id}" ${can ? '' : 'disabled'}>升级（1 点）</button>`;
  const pips = '●'.repeat(lv) + '○'.repeat(def.max - lv);
  return `<div class="tcard ${locked ? 'locked' : ''}">
    <div class="tname">${def.name} <span class="lv">Lv.${lv}/${def.max}</span></div>
    <div class="tcur">${cur}</div>
    ${lv < def.max ? `<div class="tnext">下一级：${def.next(lv)}</div>` : ''}
    <div class="pips">${pips}</div>
    ${reqTxt}
    ${btn}
  </div>`;
}

function talentsHtml() {
  let cols = '';
  for (const br of BRANCH_NAMES) {
    cols += `<div class="tcol"><h3>${br[1]}</h3>`;
    for (const def of TALENT_DEFS) {
      if (def.branch === br[0]) cols += talentCard(def);
    }
    cols += `</div>`;
  }
  const spent = Object.values(state.talents).reduce((s, v) => s + (Number(v) || 0), 0);
  const canReset = spent > 0 && state.coins >= RESET_COST;
  return `<div class="panel wide">
    <div class="panel-head"><h2>🌳 天赋树</h2><div class="tp">天赋点 <b>${state.talentPoints}</b></div></div>
    <div class="talent-cols">${cols}</div>
    <div class="tfoot">
      <button class="ghost" data-act="back">返回</button>
      <button class="ghost" data-act="resetTalents" ${canReset ? '' : 'disabled'}>重置天赋（🪙 ${RESET_COST}）</button>
    </div>
  </div>`;
}

/* =========================================================
   面板渲染与交互
   ========================================================= */
function renderPanel() {
  const isGame = ui === 'game';
  overlay.classList.toggle('show', !isGame);
  overlay.classList.toggle('center', ui === 'menu' || ui === 'help' || ui === 'pause' || ui === 'result');
  overlay.classList.toggle('transparent', ui === 'pause');
  if (isGame) overlay.innerHTML = '';
  else if (ui === 'menu') overlay.innerHTML = menuHtml();
  else if (ui === 'result') overlay.innerHTML = resultHtml();
  else if (ui === 'shop') overlay.innerHTML = shopHtml();
  else if (ui === 'talents') overlay.innerHTML = talentsHtml();
  else if (ui === 'help') overlay.innerHTML = helpHtml();
  else if (ui === 'pause') overlay.innerHTML = pauseHtml();
  else if (ui === 'codex') overlay.innerHTML = codexHtml();

  const showHud = ui === 'game' || ui === 'pause';
  hud.hidden = !showHud;
  document.body.classList.toggle('ingame', showHud);
  if (ui === 'codex') drawCodexIcons();
}

function showPanel(name) {
  ui = name;
  renderPanel();
}

function resetGame() {
  const sound = state.sound;
  state = defaultState();
  state.sound = sound;
  state.started = true;
}

function onAction(act, arg) {
  switch (act) {
    case 'start': {
      if (state.started && !window.confirm('重新开始会清空当前进度（金币、天赋、装备、关卡），确定吗？')) return;
      resetGame();
      startLevel(1);
      break;
    }
    case 'continue': startLevel(state.level); break;
    case 'codex': prevPanel = ui; showPanel('codex'); break;
    case 'shop': prevPanel = ui; showPanel('shop'); break;
    case 'talents': prevPanel = ui; showPanel('talents'); break;
    case 'help': prevPanel = ui === 'help' ? 'menu' : ui; showPanel('help'); break;
    case 'back': showPanel(prevPanel || 'menu'); break;
    case 'menu': showPanel('menu'); break;
    case 'next': startLevel(state.level); break;
    case 'retry': startLevel(currentLevel); break;
    case 'resume': showPanel('game'); break;
    case 'giveup':
      levelActive = false;
      ending = false;
      saveState();
      showPanel('menu');
      break;
    case 'buyUp': buyUpgrade(arg); break;
    case 'buyItem': buyItem(arg); break;
    case 'buyTalent': buyTalent(arg); break;
    case 'resetTalents': resetTalents(); break;
  }
}

function buyUpgrade(id) {
  const u = UPGRADES[id];
  if (!u) return;
  const lv = upgLv(id);
  if (lv >= u.max) return;
  const cost = shopPrice(u.costs[lv]);
  if (state.coins < cost) return;
  state.coins -= cost;
  state.upgrades[id] = lv + 1;
  saveState();
  sfx('power');
  renderPanel();
}
function buyItem(id) {
  const c = CONSUMABLES[id];
  if (!c) return;
  const cost = shopPrice(c.price);
  if (state.coins < cost) return;
  state.coins -= cost;
  state.items[id] = (state.items[id] || 0) + 1;
  saveState();
  sfx('power');
  renderPanel();
}
function buyTalent(id) {
  const def = TALENT_MAP[id];
  if (!def) return;
  const lv = talentLv(id);
  if (lv >= def.max) return;
  if (def.req.some((r) => talentLv(r[0]) < r[1])) return;
  if (state.talentPoints < 1) return;
  state.talents[id] = lv + 1;
  state.talentPoints -= 1;
  saveState();
  sfx('power');
  renderPanel();
}
function resetTalents() {
  const spent = Object.values(state.talents).reduce((s, v) => s + (Number(v) || 0), 0);
  if (spent <= 0 || state.coins < RESET_COST) return;
  if (!window.confirm(`花费 ${RESET_COST} 金币重置全部天赋，返还 ${spent} 点天赋点？`)) return;
  state.coins -= RESET_COST;
  state.talentPoints += spent;
  state.talents = {};
  saveState();
  renderPanel();
}

/* =========================================================
   输入与主循环
   ========================================================= */
overlay.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  initAudio();
  onAction(btn.dataset.act, btn.dataset.arg);
});

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  initAudio();
  launchHook();
});

elBtnPause.addEventListener('click', () => {
  if (ui === 'game' && levelActive) showPanel('pause');
});
elBtnFinish.addEventListener('click', () => {
  if (ui === 'game' && levelActive && collected >= goal) finishLevel();
});
elBtnSound.addEventListener('click', () => {
  state.sound = !state.sound;
  elBtnSound.textContent = state.sound ? '🔊' : '🔇';
  saveState();
  initAudio();
  if (state.sound) sfx('power');
});
elBomb.addEventListener('click', () => { initAudio(); useBomb(); });
elHour.addEventListener('click', () => { initAudio(); useHourglass(); });

window.addEventListener('keydown', (e) => {
  if (ui === 'game') {
    if (e.code === 'Space' || e.code === 'ArrowDown') {
      if (e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      initAudio();
      launchHook();
    } else if (e.code === 'KeyB') {
      initAudio();
      useBomb();
    } else if (e.code === 'KeyT') {
      initAudio();
      useHourglass();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (levelActive) showPanel('pause');
    }
  } else if (ui === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) {
    showPanel('game');
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && ui === 'game' && levelActive) showPanel('pause');
});

function loop(ts) {
  requestAnimationFrame(loop);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.05) dt = 0.05;
  if (ui === 'game' && levelActive) update(dt);
  now = ts;
  render();
  if (ui === 'game') syncHud();
}

/* ---------- 尺寸监听 ---------- */
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => resizeCanvas()).observe(gameWrap);
} else {
  window.addEventListener('resize', resizeCanvas);
}
window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 250));

/* ---------- 启动 ---------- */
resizeCanvas();
showPanel('menu');
requestAnimationFrame(loop);
