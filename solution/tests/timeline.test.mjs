import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  FPS, DURATION_S, TOTAL_FRAMES, LAST_FRAME, CANVAS, LANGS, POWERS, RING, SCENES,
  clampFrame, frameAt, secondsAt, sceneIndexAt, sceneAt, beatsShown, beatsTotal,
  progress, sceneProgress, fnv1a, sumOf, stateAt, readoutLine, badgeLine, ringAt,
} from '../src/timeline.mjs';
import { parseCsv, powerTable, specOf } from '../src/data.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = join(HERE, '..', '..');
const SUB = JSON.parse(readFileSync(join(PKG, 'inputs', '字幕_zh_en.json'), 'utf8'));
const CSV = readFileSync(join(PKG, 'inputs', '放电效率.csv'), 'utf8');
const TABLE = powerTable(CSV);

test('T01 成片规格：24fps × 32s = 768 帧，画布 1600×900', () => {
  assert.equal(FPS, 24);
  assert.equal(DURATION_S, 32);
  assert.equal(TOTAL_FRAMES, 768);
  assert.equal(LAST_FRAME, 767);
  assert.deepEqual(CANVAS, { w: 1600, h: 900 });
  assert.deepEqual(LANGS, ['zh', 'en']);
  assert.deepEqual(POWERS, ['低', '中', '高']);
});

test('T02 六镜连续无缝，并集恰为 0..767', () => {
  assert.equal(SCENES.length, 6);
  assert.equal(SCENES[0].from, 0);
  assert.equal(SCENES[5].to, LAST_FRAME);
  for (let i = 1; i < SCENES.length; i += 1) {
    assert.equal(SCENES[i].from, SCENES[i - 1].to + 1);
  }
});

test('T03 镜标题逐字照规格表', () => {
  const want = ['屿风 YF-600', '30 分钟回充 80%', '能量还能撑多久', '六口同时输出', '七重保护', '屿风 YF-600 · 户外不断电'];
  assert.deepEqual(SCENES.map((s) => s.title), want);
});

test('T04 边界取镜逐点对齐', () => {
  const cases = [[0, 0], [107, 0], [108, 1], [263, 1], [264, 2], [455, 2], [456, 3], [587, 3], [588, 4], [707, 4], [708, 5], [767, 5]];
  for (const [f, i] of cases) assert.equal(sceneIndexAt(f), i, `帧 ${f}`);
});

test('T05 帧号换算与钳位', () => {
  assert.equal(frameAt(15), 360);
  assert.equal(secondsAt(360), 15);
  assert.equal(frameAt(-3), 0);
  assert.equal(frameAt(999), LAST_FRAME);
  assert.equal(clampFrame(undefined), 0);
  assert.equal(clampFrame('abc'), 0);
  assert.equal(clampFrame(360.4), 360);
});

test('T06 全片进度与镜内进度', () => {
  assert.equal(progress(0), 0);
  assert.equal(progress(360), 0.46875);
  assert.equal(progress(LAST_FRAME), 767 / 768);
  assert.equal(sceneProgress(264), 0);
  assert.equal(sceneProgress(455), 1);
});

test('T07 分拍计数口径（帧 ≥ 起始帧即计入）', () => {
  assert.deepEqual(SCENES.map((_, i) => beatsTotal(i)), [2, 3, 4, 3, 2, 1]);
  const s3 = [[264, 0], [287, 0], [288, 1], [335, 1], [336, 2], [383, 2], [384, 3], [431, 3], [432, 4], [455, 4]];
  for (const [f, n] of s3) assert.equal(beatsShown(f), n, `S3 帧 ${f}`);
  assert.equal(beatsShown(708), 0, 'S6 镜首帧必为 0');
  assert.equal(beatsShown(767), 1);
});

test('T08 分拍计数逐帧单调、镜首帧恒为 0', () => {
  for (let i = 0; i < SCENES.length; i += 1) {
    const s = SCENES[i];
    let prev = 0;
    for (let f = s.from; f <= s.to; f += 1) {
      const n = beatsShown(f, i);
      assert.ok(n >= prev, `帧 ${f} 分拍数回退`);
      prev = n;
    }
    assert.equal(beatsShown(s.from, i), 0, `${s.id} 镜首帧不为 0`);
    assert.equal(beatsShown(s.to, i), s.beats.length);
  }
});

test('T09 能量环算术：reveal / soc / remainMin', () => {
  const a = ringAt(264, { minutes: 96, eff: 91.2 });
  assert.equal(a.reveal, 0);
  assert.equal(a.soc, 100);
  const b = ringAt(455, { minutes: 96, eff: 91.2 });
  assert.equal(b.reveal, 1);
  assert.equal(b.soc, 0);
  const c = ringAt(360, { minutes: 96, eff: 91.2 });
  assert.ok(Math.abs(c.reveal - 96 / 191) < 1e-12);
  assert.ok(Math.abs(c.soc - 100 * (1 - 96 / 191)) < 1e-9);
  assert.ok(Math.abs(c.remainMin - (c.soc / 100) * 96) < 1e-9);
  assert.equal(RING.from, 264);
  assert.equal(RING.to, 455);
});

test('T10 读数行逐字格式 + 指纹 8 位小写十六进制', () => {
  const st = stateAt(360, { subtitles: SUB, ring: specOf(TABLE, '中'), power: '中' });
  const line = readoutLine(st);
  assert.equal(line, `S3 能量环 · 帧 360/767 · 15.00s · 分拍 2/4 · 电量 49.7% · 余 48min · 载 中 · 字幕 zh · sum=${st.sum}`);
  assert.match(st.sum, /^[0-9a-f]{8}$/);
});

test('T11 镜号角标四位补零', () => {
  const st = stateAt(360, { subtitles: SUB, ring: specOf(TABLE, '中') });
  assert.equal(badgeLine(st), 'S3 0360/767');
  const st2 = stateAt(7, { subtitles: SUB });
  assert.equal(badgeLine(st2), 'S1 0007/767');
});

test('T12 双语字幕 6 镜齐全，英文行纯 ASCII', () => {
  for (const s of SCENES) {
    const row = SUB[s.id];
    assert.ok(row, `${s.id} 缺字幕`);
    assert.ok(row.zh && row.en, `${s.id} 中英都要有`);
    assert.match(row.en, /^[\x20-\x7E]+$/);
    assert.notEqual(row.zh, row.en);
  }
  const st = stateAt(360, { subtitles: SUB, ring: specOf(TABLE, '中'), lang: 'en' });
  assert.equal(st.lang, 'en');
  assert.equal(st.sub, SUB.S3.en);
});

test('T13 CSV 解析加固：缺列 / 非数值 / 行数不足都会报错', () => {
  assert.throws(() => parseCsv('功率档,标称功率W,实测续航min\n低,200,182'), /缺列/);
  assert.throws(() => parseCsv('功率档,标称功率W,实测续航min,转换效率%\n低,x,182,93.5'), /非数值|实测续航min/);
  assert.throws(() => parseCsv('功率档,标称功率W,实测续航min,转换效率%'), /行数不足/);
  const t = powerTable(CSV);
  assert.deepEqual(Object.keys(t).sort(), ['中', '低', '高'].sort());
  assert.equal(t['中'].minutes, 96);
  assert.equal(t['高'].eff, 88.7);
});

test('T14 切功率档：续航跟着表变，档位字段跟着变', () => {
  const low = stateAt(360, { subtitles: SUB, ring: specOf(TABLE, '低'), power: '低' });
  const mid = stateAt(360, { subtitles: SUB, ring: specOf(TABLE, '中'), power: '中' });
  const high = stateAt(360, { subtitles: SUB, ring: specOf(TABLE, '高'), power: '高' });
  assert.equal(low.power, '低');
  assert.ok(low.chart.remainMin > mid.chart.remainMin);
  assert.ok(mid.chart.remainMin > high.chart.remainMin);
  assert.ok(readoutLine(low).includes('载 低'));
  assert.ok(readoutLine(high).includes('载 高'));
  assert.equal(low.frame, mid.frame);
});

test('T15 指纹确定：同帧同值、相邻帧异值', () => {
  for (const f of [0, 100, 264, 360, 455, 600, 767]) {
    const a = stateAt(f, { subtitles: SUB, ring: specOf(TABLE, '中') });
    const b = stateAt(f, { subtitles: SUB, ring: specOf(TABLE, '中') });
    assert.equal(a.sum, b.sum, `帧 ${f} 指纹不稳`);
    const c = stateAt(Math.min(LAST_FRAME, f + 1), { subtitles: SUB, ring: specOf(TABLE, '中') });
    if (f < LAST_FRAME) assert.notEqual(a.sum, c.sum, `帧 ${f} 与 ${f + 1} 指纹相同`);
  }
  assert.equal(fnv1a('abc'), fnv1a('abc'));
});

test('T16 源码无随机数与系统时钟（否则像素不可复现）', () => {
  const src = join(PKG, 'solution', 'src');
  const files = readdirSync(src).filter((f) => f.endsWith('.mjs'));
  assert.ok(files.length >= 3);
  const bad = ['Math.random', 'Date.now', 'new Date'];
  for (const f of files) {
    const text = readFileSync(join(src, f), 'utf8');
    for (const b of bad) assert.ok(!text.includes(b), `${f} 含 ${b}`);
  }
});

test('T17 状态字段齐全（验收按这些键比对）', () => {
  const st = stateAt(360, { subtitles: SUB, ring: specOf(TABLE, '中'), power: '中' });
  for (const k of ['frame', 'sceneId', 'sceneName', 'sceneIndex', 'sceneTitle', 'beatsShown', 'beatsTotal',
    'progress', 'seconds', 'lang', 'power', 'sub', 'chart', 'sum']) {
    assert.ok(k in st, `缺字段 ${k}`);
  }
  for (const k of ['reveal', 'soc', 'remainMin', 'eff', 'watts']) {
    assert.ok(k in st.chart, `chart 缺字段 ${k}`);
  }
  const st2 = stateAt(360, { subtitles: SUB, ring: specOf(TABLE, '中'), power: '乱写' });
  assert.equal(st2.power, '中', '非法档位回落到默认中');
});
