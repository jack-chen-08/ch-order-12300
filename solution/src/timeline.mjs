// src/timeline.mjs —— 时间轴纯函数（无 DOM / 无 Canvas 依赖，node --test 可直接跑）
// 口径来自 task/TASK.md 的硬规格表。

export const FPS = 24;
export const DURATION_S = 32;
export const TOTAL_FRAMES = FPS * DURATION_S; // 768
export const LAST_FRAME = TOTAL_FRAMES - 1; // 767
export const CANVAS = { w: 1600, h: 900 };
export const LANGS = ['zh', 'en'];
export const POWERS = ['低', '中', '高'];
export const DEFAULT_POWER = '中';

// 能量环镜的 [起, 止]
export const RING = { from: 264, to: 455 };

export const SCENES = [
  { id: 'S1', name: '开场', from: 0, to: 107, title: '屿风 YF-600', beats: [24, 56] },
  { id: 'S2', name: '快充', from: 108, to: 263, title: '30 分钟回充 80%', beats: [132, 180, 228] },
  { id: 'S3', name: '能量环', from: 264, to: 455, title: '能量还能撑多久', beats: [288, 336, 384, 432] },
  { id: 'S4', name: '口位布局', from: 456, to: 587, title: '六口同时输出', beats: [480, 524, 568] },
  { id: 'S5', name: '七重保护', from: 588, to: 707, title: '七重保护', beats: [612, 660] },
  { id: 'S6', name: '收尾', from: 708, to: 767, title: '屿风 YF-600 · 户外不断电', beats: [732] },
];

export const BEAT_FADE = 18; // 分拍淡入用帧数

export function clampFrame(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(LAST_FRAME, v));
}

export function frameAt(seconds) {
  return clampFrame(Number(seconds) * FPS);
}

export function secondsAt(frame) {
  return clampFrame(frame) / FPS;
}

export function sceneIndexAt(frame) {
  const f = clampFrame(frame);
  for (let i = 0; i < SCENES.length; i += 1) {
    if (f >= SCENES[i].from && f <= SCENES[i].to) return i;
  }
  return SCENES.length - 1;
}

export function sceneAt(frame) {
  return SCENES[sceneIndexAt(frame)];
}

export function sceneFirstFrame(sceneIndex) {
  return SCENES[sceneIndex].from;
}

export function progress(frame) {
  return clampFrame(frame) / TOTAL_FRAMES;
}

export function sceneProgress(frame) {
  const f = clampFrame(frame);
  const s = sceneAt(f);
  return (f - s.from) / (s.to - s.from);
}

export function beatsTotal(sceneIndex) {
  return SCENES[sceneIndex].beats.length;
}

// 分拍计数：帧 ≥ 分拍起始帧即计入；镜首帧必为 0
export function beatsShown(frame, sceneIndex) {
  const f = clampFrame(frame);
  const si = sceneIndex === undefined ? sceneIndexAt(f) : sceneIndex;
  const bs = SCENES[si].beats;
  let n = 0;
  for (const b of bs) if (b <= f) n += 1;
  return n;
}

// 第 i 个分拍的淡入进度（0..1）
export function beatAlpha(frame, beatIndex) {
  const f = clampFrame(frame);
  const s = sceneAt(f);
  const b = s.beats[beatIndex];
  if (b === undefined) return 0;
  if (f < b) return 0;
  return Math.min(1, (f - b) / BEAT_FADE);
}

export function langOf(value) {
  return LANGS.includes(value) ? value : 'zh';
}

export function powerOf(value) {
  return POWERS.includes(value) ? value : DEFAULT_POWER;
}

// 能量环算术：reveal 按帧、soc 按 reveal、remainMin 按「实测续航」档位值
export function ringAt(frame, { minutes = 0, eff = 0, watts = 0 } = {}) {
  const f = clampFrame(frame);
  const span = RING.to - RING.from;
  const reveal = Math.max(0, Math.min(1, (f - RING.from) / span));
  const soc = 100 * (1 - reveal);
  const remainMin = (soc / 100) * Number(minutes || 0);
  return { reveal, soc, remainMin, eff: Number(eff || 0), watts: Number(watts || 0) };
}

// FNV-1a 32bit → 8 位小写十六进制
export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function sumOf(st) {
  const payload = [
    st.frame,
    st.sceneId,
    st.beatsShown,
    st.progress.toFixed(4),
    st.lang,
    st.power,
    st.chart ? `${st.chart.soc.toFixed(3)}|${st.chart.remainMin.toFixed(2)}` : '-',
  ].join('/');
  return fnv1a(payload);
}

export function stateAt(frame, opts = {}) {
  const f = clampFrame(frame);
  const si = sceneIndexAt(f);
  const s = SCENES[si];
  const lang = langOf(opts.lang);
  const power = powerOf(opts.power);
  const subs = opts.subtitles || {};
  const line = subs[s.id] || {};
  const chart = ringAt(f, opts.ring || {});
  const st = {
    frame: f,
    sceneId: s.id,
    sceneName: s.name,
    sceneIndex: si,
    sceneTitle: s.title,
    beatsShown: beatsShown(f, si),
    beatsTotal: beatsTotal(si),
    progress: progress(f),
    seconds: secondsAt(f),
    lang,
    power,
    sub: line[lang] || '',
    chart,
  };
  st.sum = sumOf(st);
  return st;
}

export function readoutLine(st) {
  return (
    `${st.sceneId} ${st.sceneName} · 帧 ${st.frame}/${LAST_FRAME} · ${st.seconds.toFixed(2)}s · ` +
    `分拍 ${st.beatsShown}/${st.beatsTotal} · 电量 ${st.chart.soc.toFixed(1)}% · ` +
    `余 ${Math.round(st.chart.remainMin)}min · 载 ${st.power} · 字幕 ${st.lang} · sum=${st.sum}`
  );
}

export function badgeLine(st) {
  return `${st.sceneId} ${String(st.frame).padStart(4, '0')}/${LAST_FRAME}`;
}
