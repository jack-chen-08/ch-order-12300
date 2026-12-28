// src/render.mjs —— 逐帧绘制（纯函数：同 (st, table) 必得同像素；不掺随机数、不读系统时钟）
import {
  TOTAL_FRAMES, LAST_FRAME, SCENES, sceneProgress, beatAlpha, beatsShown, badgeLine, RING,
} from './timeline.mjs';

export const PAL = {
  bg0: '#0C1A24',
  bg1: '#12303C',
  panel: 'rgba(9,24,33,0.62)',
  edge: '#2C4A5C',
  text: '#F2F7FA',
  dim: '#8AA6B4',
  amber: '#FFB860',
  teal: '#5EE0C8',
  sky: '#7CC7F2',
  red: '#F2705A',
  font: '"Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", system-ui, sans-serif',
  mono: '"DejaVu Sans Mono", "Noto Sans Mono", ui-monospace, monospace',
};

function txt(ctx, s, x, y, o = {}) {
  const { size = 28, weight = 500, color = PAL.text, align = 'left', alpha = 1, family = PAL.font } = o;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(s), x, y);
  ctx.restore();
}

function panel(ctx, x, y, w, h, o = {}) {
  const { alpha = 1, fill = PAL.panel, stroke = PAL.edge, radius = 18, lineWidth = 2 } = o;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

function background(ctx, W, H, si) {
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, PAL.bg1);
  g.addColorStop(1, PAL.bg0);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 顶部暖光（压在前景之下，固定坐标，跟帧无关）
  const rg = ctx.createRadialGradient(W * 0.82, -80, 40, W * 0.82, -80, W * 0.7);
  rg.addColorStop(0, 'rgba(255,184,96,0.16)');
  rg.addColorStop(1, 'rgba(255,184,96,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);
  // 底部青调压边
  const lg = ctx.createLinearGradient(0, H * 0.72, 0, H);
  lg.addColorStop(0, 'rgba(94,224,200,0)');
  lg.addColorStop(1, 'rgba(94,224,200,0.10)');
  ctx.fillStyle = lg;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);
}

function header(ctx, st, W) {
  const a = Math.min(1, sceneProgress(st.frame) * 6 + 0.35);
  txt(ctx, st.sceneTitle, 96, 118, { size: 56, weight: 700, alpha: a });
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = PAL.amber;
  ctx.fillRect(96, 138, 44 + 220 * sceneProgress(st.frame), 6);
  ctx.restore();
}

function sceneS1(ctx, st) {
  const a0 = beatAlpha(st.frame, 0);
  const a1 = beatAlpha(st.frame, 1);
  panel(ctx, 360, 250, 880, 250, { alpha: a0, fill: 'rgba(9,24,33,0.5)' });
  txt(ctx, 'YF-600', 800, 400, { size: 132, weight: 800, align: 'center', alpha: a0, color: PAL.text });
  const chips = ['600Wh 级容量', '六口输出', '30 分钟回充 80%'];
  chips.forEach((c, i) => {
    const x = 420 + i * 270;
    panel(ctx, x, 540, 240, 72, { alpha: a1, radius: 36, fill: 'rgba(255,184,96,0.14)', stroke: PAL.amber });
    txt(ctx, c, x + 120, 586, { size: 26, align: 'center', alpha: a1, color: PAL.amber });
  });
}

function sceneS2(ctx, st) {
  const p = Math.max(0, Math.min(1, sceneProgress(st.frame) * 1.12));
  const a0 = beatAlpha(st.frame, 0);
  const a1 = beatAlpha(st.frame, 1);
  const a2 = beatAlpha(st.frame, 2);
  const x0 = 200;
  const w = 1200;
  panel(ctx, x0 - 40, 300, w + 80, 210, { alpha: a0 });
  // 轨道
  ctx.save();
  ctx.globalAlpha = a0;
  ctx.fillStyle = 'rgba(138,166,180,0.22)';
  ctx.beginPath();
  ctx.roundRect(x0, 372, w, 60, 30);
  ctx.fill();
  const fillW = w * Math.min(0.8, p * 0.8);
  const g = ctx.createLinearGradient(x0, 0, x0 + fillW, 0);
  g.addColorStop(0, PAL.teal);
  g.addColorStop(1, PAL.amber);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x0, 372, Math.max(8, fillW), 60, 30);
  ctx.fill();
  ctx.restore();
  txt(ctx, `回充 ${(Math.min(0.8, p * 0.8) * 100).toFixed(0)}%`, x0 + w, 344, { size: 40, weight: 700, align: 'right', alpha: a0, color: PAL.amber });
  txt(ctx, '0%', x0, 476, { size: 24, alpha: a0, color: PAL.dim, family: PAL.mono });
  txt(ctx, '80%', x0 + w * 0.8, 476, { size: 24, alpha: a0, color: PAL.dim, family: PAL.mono, align: 'center' });
  txt(ctx, '用时 30 分钟', x0 + w * 0.4, 476, { size: 26, alpha: a0, align: 'center', color: PAL.text });
  txt(ctx, '双向逆变：市电 / 车载 / 太阳能 三路输入', 800, 596, { size: 34, align: 'center', alpha: a1, color: PAL.teal });
  txt(ctx, '实测回充进度按分钟推进，帧号驱动', 800, 664, { size: 26, align: 'center', alpha: a2, color: PAL.dim });
}

function sceneS3(ctx, st) {
  const a0 = beatAlpha(st.frame, 0);
  const a1 = beatAlpha(st.frame, 1);
  const a2 = beatAlpha(st.frame, 2);
  const a3 = beatAlpha(st.frame, 3);
  const cx = 520;
  const cy = 470;
  const r = 190;
  const lw = 34;
  ctx.save();
  ctx.globalAlpha = a0;
  ctx.lineWidth = lw;
  ctx.strokeStyle = 'rgba(138,166,180,0.18)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  const frac = Math.max(0, Math.min(1, st.chart.soc / 100));
  ctx.strokeStyle = PAL.amber;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
  ctx.stroke();
  ctx.restore();
  txt(ctx, `${st.chart.soc.toFixed(1)}%`, cx, cy + 20, { size: 84, weight: 800, align: 'center', alpha: a0 });
  txt(ctx, '剩余电量', cx, cy + 70, { size: 26, align: 'center', alpha: a0, color: PAL.dim });

  panel(ctx, 860, 268, 660, 380, { alpha: Math.max(a1, a2, 0.001), fill: 'rgba(9,24,33,0.55)' });
  txt(ctx, '还能撑', 920, 356, { size: 30, alpha: a1, color: PAL.dim });
  txt(ctx, `${Math.round(st.chart.remainMin)} min`, 920, 460, { size: 104, weight: 800, alpha: a1, color: PAL.amber });
  txt(ctx, `功率档 ${st.power} · 标称 ${Math.round(st.chart.watts || 0)}W`, 920, 528, { size: 30, alpha: a1, color: PAL.text });
  txt(ctx, `转换效率 ${st.chart.eff.toFixed(1)}%`, 920, 584, { size: 30, alpha: a2, color: PAL.teal });
  txt(ctx, '续航读自 inputs/放电效率.csv，切档即变', 800, 706, { size: 26, align: 'center', alpha: a3, color: PAL.dim });
}

const PORTS = [
  { label: 'AC 1', kind: 'ac' }, { label: 'AC 2', kind: 'ac' },
  { label: 'AC 3', kind: 'ac' }, { label: 'AC 4', kind: 'ac' },
  { label: 'USB-C', kind: 'c' }, { label: 'USB-A', kind: 'a' },
];

function sceneS4(ctx, st) {
  const a0 = beatAlpha(st.frame, 0);
  const a1 = beatAlpha(st.frame, 1);
  const a2 = beatAlpha(st.frame, 2);
  PORTS.forEach((p, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 300 + col * 350;
    const y = 250 + row * 230;
    const a = i < 4 ? a0 : (i === 4 ? a1 : a2);
    panel(ctx, x, y, 300, 180, { alpha: a, fill: 'rgba(9,24,33,0.5)', stroke: p.kind === 'ac' ? PAL.amber : PAL.teal });
    txt(ctx, p.label, x + 150, y + 96, { size: 46, weight: 700, align: 'center', alpha: a });
    txt(ctx, p.kind === 'ac' ? '220V 输出' : (p.kind === 'c' ? '60W 双向' : '18W 输出'), x + 150, y + 142,
      { size: 24, align: 'center', alpha: a, color: PAL.dim });
  });
  txt(ctx, '六口同时输出 · 逐口点亮', 800, 726, { size: 28, align: 'center', alpha: a2, color: PAL.amber });
}

const PROTECT = ['过压', '过流', '过温', '短路', '过放', '过充', '浪涌'];

function sceneS5(ctx, st) {
  const a0 = beatAlpha(st.frame, 0);
  const a1 = beatAlpha(st.frame, 1);
  PROTECT.forEach((name, i) => {
    const x = 170 + i * 182;
    const a = i < 4 ? a0 : a1;
    panel(ctx, x, 330, 158, 158, { alpha: a, radius: 20, fill: 'rgba(9,24,33,0.5)', stroke: PAL.sky });
    txt(ctx, String(i + 1).padStart(2, '0'), x + 79, 388, { size: 26, align: 'center', alpha: a, color: PAL.dim, family: PAL.mono });
    txt(ctx, name, x + 79, 452, { size: 40, weight: 700, align: 'center', alpha: a });
  });
  txt(ctx, '七重保护 · 逐条点亮', 800, 560, { size: 30, align: 'center', alpha: a1, color: PAL.sky });
  txt(ctx, '认证编号 YF-LAB-0007（虚构）', 800, 626, { size: 26, align: 'center', alpha: a1, color: PAL.dim });
}

function sceneS6(ctx, st) {
  const a0 = beatAlpha(st.frame, 0);
  txt(ctx, '屿风 YF-600', 800, 420, { size: 116, weight: 800, align: 'center', alpha: a0 });
  txt(ctx, '户外不断电', 800, 512, { size: 56, align: 'center', alpha: a0, color: PAL.amber });
  txt(ctx, '600W · 六口 · 七重保护', 800, 596, { size: 30, align: 'center', alpha: a0, color: PAL.dim });
}

function subtitleBar(ctx, st, W, H) {
  const x = 72;
  const y = H - 148;
  const w = W - 144;
  const h = 74;
  ctx.save();
  ctx.fillStyle = '#0B2230';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,199,242,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PAL.amber;
  ctx.fillRect(x + 16, y + 16, 6, h - 32);
  ctx.restore();
  const size = st.lang === 'en' ? 28 : 34;
  txt(ctx, st.sub, x + 44, y + h / 2 + size * 0.34, { size, color: PAL.text });
}

function progressBar(ctx, st, W, H) {
  ctx.save();
  ctx.fillStyle = 'rgba(138,166,180,0.18)';
  ctx.fillRect(0, H - 14, W, 14);
  ctx.fillStyle = PAL.amber;
  ctx.fillRect(0, H - 14, Math.round(W * st.progress), 14);
  ctx.restore();
}

export function draw(ctx, st, W, H, extra = {}) {
  const si = st.sceneIndex;
  background(ctx, W, H, si);
  header(ctx, st, W);
  if (st.sceneId === 'S1') sceneS1(ctx, st, extra);
  else if (st.sceneId === 'S2') sceneS2(ctx, st, extra);
  else if (st.sceneId === 'S3') sceneS3(ctx, st, extra);
  else if (st.sceneId === 'S4') sceneS4(ctx, st, extra);
  else if (st.sceneId === 'S5') sceneS5(ctx, st, extra);
  else sceneS6(ctx, st, extra);
  subtitleBar(ctx, st, W, H);
  progressBar(ctx, st, W, H);
  txt(ctx, badgeLine(st), W - 56, 74, { size: 26, align: 'right', color: PAL.dim, family: PAL.mono });
  txt(ctx, `${st.lang.toUpperCase()} · ${st.power}`, 56, H - 30, { size: 22, color: PAL.dim, family: PAL.mono });
}
