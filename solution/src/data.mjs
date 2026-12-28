// src/data.mjs —— 放电效率 CSV 解析（纯函数，无 DOM）

export const COLS = { power: '功率档', watts: '标称功率W', minutes: '实测续航min', eff: '转换效率%' };

export function parseCsv(text) {
  const raw = String(text ?? '').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (lines.length < 2) throw new Error('CSV 行数不足：至少要表头 + 一行数据');
  const head = lines.shift().split(',').map((s) => s.trim());
  const need = Object.values(COLS);
  const missing = need.filter((c) => !head.includes(c));
  if (missing.length) throw new Error('CSV 缺列：' + missing.join('、'));
  const idx = {};
  head.forEach((h, i) => { idx[h] = i; });
  const rows = lines.map((l) => {
    const cells = l.split(',').map((s) => s.trim());
    if (cells.length < head.length) throw new Error('CSV 行字段数不足：' + l);
    const row = {};
    for (const c of need) row[c] = cells[idx[c]];
    for (const c of [COLS.watts, COLS.minutes, COLS.eff]) {
      if (!Number.isFinite(Number(row[c]))) throw new Error('CSV 非数值：' + c + '=' + row[c]);
    }
    return row;
  });
  return { head, rows };
}

// → { 低: { watts, minutes, eff }, 中: {...}, 高: {...} }
export function powerTable(text) {
  const { rows } = parseCsv(text);
  const out = {};
  for (const r of rows) {
    out[r[COLS.power]] = {
      watts: Number(r[COLS.watts]),
      minutes: Number(r[COLS.minutes]),
      eff: Number(r[COLS.eff]),
    };
  }
  if (Object.keys(out).length === 0) throw new Error('CSV 没有功率档行');
  return out;
}

export function powerKeys(table) {
  return ['低', '中', '高'].filter((k) => k in table);
}

export function specOf(table, power) {
  const r = table[power];
  if (!r) return { minutes: 0, eff: 0, watts: 0 };
  return r;
}
