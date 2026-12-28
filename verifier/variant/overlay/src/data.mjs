// 变体实现（12300 · variant/overlay/src/data.mjs）
// 同口径、不同写法：先拆二维数组再按列名下标取值；用对象字典而不是 for 循环查列。
export const COLS = { power: '功率档', watts: '标称功率W', minutes: '实测续航min', eff: '转换效率%' };

export function parseCsv(text) {
  const cleaned = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  const rows = cleaned.split(/\r?\n/).map((x) => x.trim()).filter((x) => x.length && x[0] !== '#');
  if (rows.length < 2) throw new Error('CSV 行数不足：至少要表头 + 一行数据');
  const head = rows[0].split(',').map((x) => x.trim());
  const col = {};
  head.forEach((h, i) => { col[h] = i; });
  for (const need of Object.values(COLS)) {
    if (!(need in col)) throw new Error('CSV 缺列：' + need);
  }
  const out = [];
  const body = rows.slice(1);
  for (const line of body) {
    const cells = line.split(',');
    if (cells.length < head.length) throw new Error('CSV 行字段数不足：' + line);
    const rec = {
      power: cells[col[COLS.power]].trim(),
      wattsRaw: cells[col[COLS.watts]].trim(),
      minutesRaw: cells[col[COLS.minutes]].trim(),
      effRaw: cells[col[COLS.eff]].trim(),
    };
    for (const [k, v] of [['wattsRaw', '标称功率W'], ['minutesRaw', '实测续航min'], ['effRaw', '转换效率%']]) {
      const num = Number(rec[k]);
      if (!Number.isFinite(num)) throw new Error('CSV 非数值：' + v + '=' + rec[k]);
      rec[k] = num;
    }
    out.push(rec);
  }
  return { head, rows: out };
}

export function powerTable(text) {
  const { rows } = parseCsv(text);
  const dict = {};
  for (const r of rows) dict[r.power] = { watts: r.wattsRaw, minutes: r.minutesRaw, eff: r.effRaw };
  if (Object.keys(dict).length === 0) throw new Error('CSV 没有功率档行');
  return dict;
}

export function powerKeys(table) {
  return ['低', '中', '高'].filter((k) => Object.prototype.hasOwnProperty.call(table, k));
}

export function specOf(table, power) {
  if (Object.prototype.hasOwnProperty.call(table, power)) return table[power];
  return { minutes: 0, eff: 0, watts: 0 };
}
