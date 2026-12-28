# 12300 交付包 · 屿风 YF-600 便携储能电源产品介绍片（B1 Visual Coding 代码生成视频 · 困难）

| 订单 | 标题 | 分支 | 交付说明 |
|:--|:--|:--|:--|
| **#12300** | [客户代发] B1 Visual Coding 代码生成视频·产品介绍·困难·#03289（平台托管 $102） | `order-12300` | [docs/orders/12300.md](docs/orders/12300.md) |

- 交付期：2026-12-28 ｜ 截止时刻：2026-12-31 06:28 ｜ 交付时剩余约 62 小时
- 交付根：`12300/`（本目录）｜ 状态：可交付（四态矩阵 + 6 变异体全按预期）

## 一眼看懂这是什么

给一份**虚构脱敏**的产品委托（便携储能电源「屿风 YF-600」），要人用**网页 + 画布**做成
**24 fps × 32 s = 768 帧** 的产品介绍片：6 镜、能量环随剩余电量走且续航读实测表、
三档功率（200/400/600 W）可点着切、六口逐口点亮、七重保护逐条点亮、中英字幕可切、
可任意跳帧、**逐帧像素可复现**。

## 包根四件（先看这四件）

| 文件 | 是什么 |
|:--|:--|
| `README.md` | 本文件（索引 + 快速开始 + 复算数字） |
| `docs/orders/12300.md` | 交付说明十节（AC 逐条对应、实测数字、无硬编码证明、四态矩阵、偏差） |
| `SHA256SUMS.txt` | **逐文件** sha256（`cd 12300 && sha256sum -c SHA256SUMS.txt`） |
| `ENVIRONMENT.md` | 版本 + 获取路径 + 离线降级 |
| `rubric.md` | 判分原件：18 条（A 视觉 6 / B 功能 6 / C 定量 6），逐条是/否 + 判定命令 |

## 目录树

```
12300/
├── README.md  ENVIRONMENT.md  rubric.md  SHA256SUMS.txt  .gitignore
├── task/         TASK.md（硬规格表 + 验收方式 + 已知边界）、平台需求原文、AC 原文
├── inputs/       需求纪要（三轮演进）、放电效率.csv、字幕_zh_en.json、参考图_分镜线框.svg
├── starter/      初始态骨架（1600×900 画布 + 4 个空签名文件；应红）
├── solution/     参考实现（index.html + src/*.mjs）+ tests/（17 条 node 单测）+ tools/smoke.py
├── verifier/     独立判分器：oracle/、test_visual_coding.py（21 条）、test_package.py（8 条）、mutations/、variant/
├── scripts/      run_evidence.py、run_matrix.py
├── evidence/     01–07 逐条证据 + 08-smoke.txt + 包体检.txt + matrix.json + smoke.json + 6 张逐帧 PNG + INDEX.md
└── docs/         orders/12300.md、RUBRIC.md、BLOCKING_CRITERIA.md、SOURCES_AND_LICENSES.md、
                  VERIFIER_REVIEW.md、审稿意见_程默_20261228.md
```

## 快速开始（四条命令）

```bash
cd 12300

# ① 纯函数单测（期望末行：# fail 0）
cd solution && node --test tests/timeline.test.mjs | tail -6 && cd ..

# ② 真浏览器冒烟（期望末行：RESULT: PASS）
python3 solution/tools/smoke.py | tail -2

# ③ 独立验证器（期望末行：21 passed）
python3 -m pytest verifier/test_visual_coding.py -q

# ④ 全证据矩阵（initial/empty 必红、reference/variant 必绿、6 变异体必抓）
python3 scripts/run_matrix.py
```

跑不起浏览器时的降级路径见 `docs/orders/12300.md` 第 3 节。

## 复算数字（本次实跑，2026-12-28）

| 项 | 实测 | 阈值 | 判定 |
|:--|:--|:--|:--|
| node 单测 | 17 pass / 0 fail | 全过 | PASS |
| 独立验证器 | 21 passed（17.64 s） | 全过 | PASS |
| oracle 逐字段比对 | 73 帧 × 12 字段，0 差异 | 0 差异 | PASS |
| 能量环 7 帧 | reveal/soc/remainMin/eff/watts 误差 <2e-3 | ≤2e-3 | PASS |
| 三档续航（帧 360） | 90.52 / 47.75 / 30.34 min | 单调递减 | PASS |
| 改 CSV（96→120） | 帧 360 余量 59.686 min | 严格相等 | PASS |
| 同帧重绘 | `toDataURL()` 逐字节相等 | 完全一致 | PASS |
| 播放 0.9 s | 推进 23 帧 | 12–32 帧 | PASS |
| 导出 PNG | 1627802 字符 dataURL | ≥20000 且 `data:image/png` | PASS |
| 6 张截图体积 | 405809 / 370488 / 431685 / 393085 / 417225 / 439640 B | 互不相同且 >3000 B | PASS |
| starter 当答案 | 16 failed / 5 passed | 应红 | PASS |
| 无 solution | 4 failed / 1 passed / 16 errors | 应红 | PASS |
| 等价位实现 | 21 passed + node 17 pass | 应绿 | PASS |
| 6 个变异体 | 6/6 CAUGHT | 6/6 | PASS |

## 模型试做记录

本包**未调用外部模型试做**（本机交付纪律：实现层代码不外发）。可复算的作答下限基线是 `starter/` 骨架：
把它当答案跑验证器得 `16 failed / 5 passed`（node 单测因缺 `solution/tests/timeline.test.mjs` 直接 exit 1），
原始输出见 `evidence/01-initial.txt`。

## 已知边界

- 只验本机 Chromium 161，不考浏览器兼容；不考移动端与触屏。
- 能量环只在 S3（帧 264..455）推进；帧 > 455 后 `soc` 钳到 0%、`余 0min` —— 这是规格写法，不是缺陷。
- 像素一致只在**同一环境/同一字体**下成立；换机器字形不同但状态字段不变。
- 不做音视频文件导出（只出静态帧 PNG + 逐帧绘制）；不做真 3D。
- 素材全部虚构脱敏（委托方「屿风能源」、认证号 `YF-LAB-0007` 均为自撰）；画面内不出现品牌全称。
- AC5（场景与题型不重复）为人工判读项，验证器不判。
