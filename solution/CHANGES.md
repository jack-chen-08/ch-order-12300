# CHANGES · 从 starter 骨架到参考实现（12300）

起点 `starter/`：画布 1600×900 + 4 个空签名文件，`window.__ys` 返回 `{}`，无控件、无测试。

## src/timeline.mjs（骨架 → 150 行左右）

- 常量：`FPS=24`、`DURATION_S=32`、`TOTAL_FRAMES=768`、`LAST_FRAME=767`、`CANVAS={1600,900}`、`RING={264,455}`
- `SCENES`：6 镜闭区间（0–107 / 108–263 / 264–455 / 456–587 / 588–707 / 708–767）+ 分拍起始帧表
- 纯函数：`clampFrame`、`frameAt`、`secondsAt`、`sceneIndexAt`、`sceneAt`、`progress`、`sceneProgress`、
  `beatsShown`（帧 ≥ 起始帧即计入）、`beatsTotal`、`beatAlpha`、`langOf`、`powerOf`
- 能量环算术 `ringAt(frame, {minutes, eff, watts})`：`reveal=(f-264)/191` 钳 0..1、`soc=100(1-reveal)`、
  `remainMin=soc/100×minutes`
- 指纹：`fnv1a(str)` + `sumOf(st)`（8 位小写十六进制）
- 组装：`stateAt`（14 个字段）、`readoutLine`（逐字读数行）、`badgeLine`（`S3 0360/767`）

## src/data.mjs

- `parseCsv`：去 BOM、跳 `#` 注释行、缺列 / 非数值 / 行数不足三处报错
- `powerTable` → `{低:{watts,minutes,eff}, 中:…, 高:…}`；`powerKeys`；`specOf`

## src/render.mjs

- `draw(ctx, st, W, H)`：背景渐变 + 暖光 + 顶部标题带 + 六镜各自主体（S1 型号与三枚主张 / S2 回充进度条 /
  S3 能量弧 + 余量面板 / S4 六口逐口点亮 / S5 七重保护逐条 / S6 落版）+ 字幕条 + 全片进度条 + 右上角标
- 不掺随机数、不读时钟；文字用系统字体栈

## src/app.mjs

- 素材加载：`../inputs/放电效率.csv`、`../inputs/字幕_zh_en.json`（三条候选相对路径兜底）
- `render()` 单一出口：画布 + `#meta` + `#sub` + 滑块值 + 按钮高亮
- `requestAnimationFrame` 播放循环：按 `elapsed × FPS` 算帧，到末帧自停
- `window.__ys`：`ready / setFrame / getState / setLang / setPower / play / pause`

## tests/timeline.test.mjs（17 条 `node --test`）

T01 规格常量、T02 六镜无缝、T03 标题逐字、T04 边界取镜、T05 换算与钳位、T06 进度、T07 分拍口径、
T08 分拍单调、T09 能量环算术、T10 读数行逐字、T11 角标补零、T12 双语字幕、T13 CSV 加固、
T14 切档、T15 指纹稳定、T16 无随机/时钟、T17 状态字段齐全

## tools/smoke.py

无头 Chromium：逐帧状态 + 存图 + 点章节按钮 + 切三档（验续航递减）+ 播放 0.9 s + 重绘一致 + 导出 PNG + 切语言

## index.html

`<canvas id="stage" width="1600" height="900">` + `#play` / `#frame`(0..767) / 6×`.scene-btn` / 3×`.power-btn` /
`#lang-zh` `#lang-en` / `#export` `#download` / `#meta` `#sub`（+ `<link rel="icon" href="data:,">` 避免 favicon 404 报错）
