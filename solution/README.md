# solution · 屿风 YF-600 产品介绍片（参考实现）

## 怎么跑

```bash
# 1) 从包根起静态服务（页面用相对路径 ../inputs/ 取素材）
cd <包根> && python3 -m http.server 8017
# 打开 http://127.0.0.1:8017/solution/index.html

# 2) 纯函数单测（不起浏览器）
cd solution && node --test tests/timeline.test.mjs

# 3) 真浏览器冒烟（逐帧取状态 + 存图 + 真点按钮）
cd .. && python3 solution/tools/smoke.py
```

## 文件职责

| 文件 | 职责 | 对应判据 |
|:--|:--|:--|
| `index.html` | 页面壳：`<canvas id="stage" width="1600" height="900">` + 控件（`#play` `#frame` `.scene-btn` `.power-btn` `#export` `#lang-zh` `#lang-en`）+ `#meta` / `#sub` | A1 / B1–B6 |
| `src/timeline.mjs` | 纯函数时间轴：`FPS=24`、`DURATION_S=32`、`TOTAL_FRAMES=768`、6 镜表、分拍计数、`ringAt` 能量环算术、`stateAt` / `readoutLine` / `badgeLine`、`fnv1a` 指纹 | C1 / C2 / C3 / C4 / C6 |
| `src/data.mjs` | CSV 解析（缺列 / 非数值 / 行数不足都报错）、`powerTable`、`specOf` | C5 + 输入解析加固 |
| `src/render.mjs` | 逐帧绘制（6 镜各自画法 + 字幕条 + 进度条 + 角标），不掺随机数、不读时钟 | A1–A4 / A6 / C6 |
| `src/app.mjs` | DOM 接线、`requestAnimationFrame` 播放循环、`window.__ys` 调试钩子、素材加载（三条候选相对路径） | B1–B5 |
| `tests/timeline.test.mjs` | 17 条 `node --test` 单测 | 见 `rubric.md` |
| `tools/smoke.py` | 无头 Chromium 冒烟：逐帧状态 + 存图 + 跳镜 + 切档 + 播放 + 导出一致性 | 见 `evidence/smoke.json` |
| `CHANGES.md` | 从 starter 骨架到参考实现改了什么 | — |

## 数字怎么来

- 帧率/时长/镜表/分拍：`task/TASK.md` 规格表 → `src/timeline.mjs`（唯一来源）
- 续航 / 转换效率 / 功率：`inputs/放电效率.csv` → `src/data.mjs::powerTable` → `ringAt({minutes, eff, watts})`
- 字幕：`inputs/字幕_zh_en.json` → `stateAt().sub`
- 读数行格式：`readoutLine()` 逐字拼，`sum` 是状态字段的 FNV-1a 指纹（8 位小写十六进制）

## 口径要点（容易踩的三处）

1. **分拍**：帧 ≥ 分拍起始帧就计入，所以镜首帧恒为 0 拍（S3 帧 264 → 0/4，帧 432 → 4/4）。
2. **能量环**：`reveal = (frame-264)/(455-264)`，`soc = 100*(1-reveal)`，`remainMin = soc/100 × 档位续航`；
   环外（帧 > 455）`reveal` 钳到 1、`soc` 为 0 —— 这是规格，不是 bug。
3. **切档**：只换 `power` 与随之变化的 `remainMin` / 读数行，`frame` 不动。
