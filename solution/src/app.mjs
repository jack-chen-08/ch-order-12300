// src/app.mjs —— DOM 接线、播放循环、window.__ys 调试钩子
import {
  FPS, LAST_FRAME, TOTAL_FRAMES, DEFAULT_POWER, clampFrame, sceneIndexAt, stateAt, readoutLine,
} from './timeline.mjs';
import { powerTable, specOf } from './data.mjs';
import { draw } from './render.mjs';

const S = {
  frame: 0,
  lang: 'zh',
  power: DEFAULT_POWER,
  playing: false,
  table: null,
  subtitles: {},
  st: null,
};

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { alpha: false });

const INPUT_ROOTS = ['../inputs/', './inputs/', '/inputs/', '../../inputs/'];

async function loadText(name) {
  let lastErr = null;
  for (const root of INPUT_ROOTS) {
    try {
      const res = await fetch(root + encodeURIComponent(name), { cache: 'no-store' });
      if (res.ok) return await res.text();
      lastErr = new Error(`HTTP ${res.status} ${root}${name}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('取不到素材：' + name);
}

function ringSpec() {
  return specOf(S.table, S.power);
}

function render() {
  const st = stateAt(S.frame, { lang: S.lang, power: S.power, subtitles: S.subtitles, ring: ringSpec() });
  S.st = st;
  draw(ctx, st, canvas.width, canvas.height, { table: S.table });
  document.getElementById('meta').textContent = readoutLine(st);
  document.getElementById('sub').textContent = st.sub;
  document.getElementById('frame').value = String(st.frame);
  document.querySelectorAll('.scene-btn').forEach((b) => {
    b.classList.toggle('on', Number(b.dataset.scene) === st.sceneIndex);
  });
  document.querySelectorAll('.power-btn').forEach((b) => {
    b.classList.toggle('on', b.dataset.power === S.power);
  });
  document.getElementById('lang-zh').classList.toggle('on', S.lang === 'zh');
  document.getElementById('lang-en').classList.toggle('on', S.lang === 'en');
}

function setFrame(n) {
  S.frame = clampFrame(n);
  render();
  return S.st;
}

let rafId = 0;
let playFromFrame = 0;
let playFromTs = 0;

function loop(ts) {
  if (!S.playing) return;
  const elapsed = (ts - playFromTs) / 1000;
  const next = playFromFrame + Math.round(elapsed * FPS);
  if (next >= LAST_FRAME) {
    S.playing = false;
    setFrame(LAST_FRAME);
    return;
  }
  if (next !== S.frame) setFrame(next);
  rafId = requestAnimationFrame(loop);
}

function play() {
  if (S.playing) return;
  if (S.frame >= LAST_FRAME) S.frame = 0;
  S.playing = true;
  playFromFrame = S.frame;
  playFromTs = performance.now();
  rafId = requestAnimationFrame(loop);
}

function pause() {
  S.playing = false;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
}

window.__ys = {
  ready: false,
  setFrame,
  getState: () => S.st,
  setLang(l) {
    S.lang = l === 'en' ? 'en' : 'zh';
    render();
    return S.lang;
  },
  setPower(p) {
    S.power = ['低', '中', '高'].includes(p) ? p : DEFAULT_POWER;
    render();
    return S.power;
  },
  play,
  pause,
};

function wire() {
  document.getElementById('play').addEventListener('click', () => {
    if (S.playing) pause();
    else play();
  });
  document.getElementById('frame').addEventListener('input', (e) => {
    if (S.playing) pause();
    setFrame(Number(e.target.value));
  });
  document.querySelectorAll('.scene-btn').forEach((b) => {
    b.addEventListener('click', () => {
      if (S.playing) pause();
      setFrame(Number(b.dataset.sceneFrame));
    });
  });
  document.querySelectorAll('.power-btn').forEach((b) => {
    b.addEventListener('click', () => {
      S.power = b.dataset.power;
      render();
    });
  });
  document.getElementById('lang-zh').addEventListener('click', () => window.__ys.setLang('zh'));
  document.getElementById('lang-en').addEventListener('click', () => window.__ys.setLang('en'));
  document.getElementById('export').addEventListener('click', () => {
    const a = document.getElementById('download');
    a.href = canvas.toDataURL('image/png');
    a.download = `YF600_${String(S.frame).padStart(4, '0')}.png`;
    a.textContent = `已导出帧 ${S.frame}`;
  });
}

async function boot() {
  const [csvText, subsText] = await Promise.all([loadText('放电效率.csv'), loadText('字幕_zh_en.json')]);
  S.table = powerTable(csvText);
  S.subtitles = JSON.parse(subsText);
  wire();
  setFrame(0);
  window.__ys.ready = true;
}

boot().catch((err) => {
  // 素材取不到时把错误摆在页面上，方便排查，但不要伪造 ready
  const box = document.getElementById('err');
  if (box) box.textContent = '启动失败：' + (err && err.message ? err.message : err);
  console.error('boot failed', err);
});
