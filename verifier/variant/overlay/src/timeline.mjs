// 变体实现（12300 · variant/overlay/src/timeline.mjs）
// 同口径、不同实现：镜表按「每镜帧数」声明 + 前缀和展开；取镜二分；分拍上界二分；指纹换 djb2。
export const FPS = 24;
export const DURATION_S = 32;
export const TOTAL_FRAMES = FPS * DURATION_S;
export const LAST_FRAME = TOTAL_FRAMES - 1;
export const CANVAS = { w: 1600, h: 900 };
export const LANGS = ['zh', 'en'];
export const POWERS = ['低', '中', '高'];
export const DEFAULT_POWER = '中';
export const RING = { from: 264, to: 455 };
export const BEAT_FADE = 18;

const TABLE = [
  { id: 'S1', name: '开场', len: 108, title: '屿风 YF-600', beats: [24, 56] },
  { id: 'S2', name: '快充', len: 156, title: '30 分钟回充 80%', beats: [132, 180, 228] },
  { id: 'S3', name: '能量环', len: 192, title: '能量还能撑多久', beats: [288, 336, 384, 432] },
  { id: 'S4', name: '口位布局', len: 132, title: '六口同时输出', beats: [480, 524, 568] },
  { id: 'S5', name: '七重保护', len: 120, title: '七重保护', beats: [612, 660] },
  { id: 'S6', name: '收尾', len: 60, title: '屿风 YF-600 · 户外不断电', beats: [732] },
];

const PREFIX = [0];
for (const r of TABLE) PREFIX.push(PREFIX[PREFIX.length - 1] + r.len);

export const SCENES = TABLE.map((r, i) => ({
  id: r.id,
  name: r.name,
  title: r.title,
  from: PREFIX[i],
  to: PREFIX[i + 1] - 1,
  beats: r.beats,
}));

export function clampFrame(n) {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(LAST_FRAME, Math.max(0, v)) : 0;
}

export function frameAt(seconds) { return clampFrame(Number(seconds) * FPS); }
export function secondsAt(frame) { return clampFrame(frame) / FPS; }

// 二分找镜：取最后一个 from <= f 的镜（PREFIX 单调）
export function sceneIndexAt(frame) {
  const f = clampFrame(frame);
  let lo = 0;
  let hi = SCENES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SCENES[mid].from <= f) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function sceneAt(frame) { return SCENES[sceneIndexAt(frame)]; }
export function progress(frame) { return clampFrame(frame) / TOTAL_FRAMES; }

export function sceneProgress(frame) {
  const f = clampFrame(frame);
  const s = SCENES[sceneIndexAt(f)];
  return (f - s.from) / (s.to - s.from);
}

export function beatsTotal(sceneIndex) { return SCENES[sceneIndex].beats.length; }

// 分拍：beats 已升序 → 上界计数
export function beatsShown(frame, sceneIndex) {
  const f = clampFrame(frame);
  const si = sceneIndex === undefined ? sceneIndexAt(f) : sceneIndex;
  const bs = SCENES[si].beats;
  let lo = 0;
  let hi = bs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (bs[mid] <= f) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function beatAlpha(frame, beatIndex) {
  const f = clampFrame(frame);
  const s = SCENES[sceneIndexAt(f)];
  const b = s.beats[beatIndex];
  if (b === undefined || f < b) return 0;
  return Math.min(1, (f - b) / BEAT_FADE);
}

export function langOf(value) { return LANGS.indexOf(value) >= 0 ? value : 'zh'; }
export function powerOf(value) { return POWERS.indexOf(value) >= 0 ? value : DEFAULT_POWER; }

function clamp01(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }

// 能量环：分段表查（与 reference 的逐帧算式等价）
export function ringAt(frame, spec = {}) {
  const f = clampFrame(frame);
  const span = RING.to - RING.from;
  const reveal = clamp01((f - RING.from) / span);
  const soc = 100 - 100 * reveal;
  const minutes = Number(spec.minutes || 0);
  return {
    reveal,
    soc,
    remainMin: (soc * minutes) / 100,
    eff: Number(spec.eff || 0),
    watts: Number(spec.watts || 0),
  };
}

export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// djb2（与 reference 的 FNV-1a 不同；口径只要求 8 位小写十六进制、同帧稳定、邻帧不同）
export function sumOf(st) {
  const s = [
    st.power, st.lang, st.frame, st.sceneId, `${st.beatsShown}/${st.beatsTotal}`,
    st.progress.toFixed(4), st.chart ? st.chart.soc.toFixed(3) : '-',
  ].join('#');
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0);
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function stateAt(frame, opts = {}) {
  const f = clampFrame(frame);
  const si = sceneIndexAt(f);
  const sc = SCENES[si];
  const lang = langOf(opts.lang);
  const power = powerOf(opts.power);
  const line = (opts.subtitles || {})[sc.id] || {};
  const st = {
    frame: f,
    sceneId: sc.id,
    sceneName: sc.name,
    sceneIndex: si,
    sceneTitle: sc.title,
    beatsShown: beatsShown(f, si),
    beatsTotal: beatsTotal(si),
    progress: progress(f),
    seconds: secondsAt(f),
    lang,
    power,
    sub: line[lang] || '',
    chart: ringAt(f, opts.ring || {}),
  };
  st.sum = sumOf(st);
  return st;
}

export function readoutLine(st) {
  const parts = [
    `${st.sceneId} ${st.sceneName}`,
    `帧 ${st.frame}/${LAST_FRAME}`,
    `${st.seconds.toFixed(2)}s`,
    `分拍 ${st.beatsShown}/${st.beatsTotal}`,
    `电量 ${st.chart.soc.toFixed(1)}%`,
    `余 ${Math.round(st.chart.remainMin)}min`,
    `载 ${st.power}`,
    `字幕 ${st.lang}`,
    `sum=${st.sum}`,
  ];
  return parts.join(' · ');
}

export function badgeLine(st) {
  return `${st.sceneId} ${String(st.frame).padStart(4, '0')}/${LAST_FRAME}`;
}
