# rubric · 屿风 YF-600 产品介绍片（12300）

共 18 条，每条**只有「通过 / 不通过」两态**；判定方法一栏给出可复跑命令或可搜索字符串。
权重口径：A 段 6 条 × 1、B 段 6 条 × 1、C 段 6 条 × 2（合计 24 分）。

| 编号 | 判据（是/否） | 判定方法（命令或可搜索字符串） | 权重 |
|:--|:--|:--|--:|
| A1 | 六镜标题逐字照规格表、版面四区（标题 / 主体 / 字幕条 / 右上角标）都在 | `node --test tests/timeline.test.mjs` 的 T03 + 看 `evidence/frame_*.png` | 1 |
| A2 | 分拍逐件出现：每镜首帧与末帧像素均差 ≥ 2.0 | `pytest verifier/test_visual_coding.py::test_12_scene_stagger_visible_in_pixels` | 1 |
| A3 | 字幕条底色是夜空蓝而非纯黑（探针区 (1300,780) 40×20 离纯黑 ≥20 且蓝通道 > 红通道） | `...::test_14_subtitle_bar_is_night_blue_not_black` | 1 |
| A4 | 画面颜色数 ≥ 40（不是纯色块） | `...::test_13_distinct_colors` | 1 |
| A5 | 右上角镜号角标四位补零，形如 `S3 0360/767` | `node --test` 的 T11（`badgeLine` 逐字） | 1 |
| A6 | 全片进度条随帧推进（帧 384 → progress 0.5、16.00s） | `node --test` 的 T06 + `...::test_07_slider_scrub` | 1 |
| B1 | 播放/暂停：0.9 s 推进 12–32 帧，停住后帧号不动 | `...::test_08_play_advances` | 1 |
| B2 | 拖帧同步：`#frame` 置 360 → 15.00 s、progress 360/768、读数行同步 | `...::test_07_slider_scrub` | 1 |
| B3 | 六个章节按钮各落到本镜首帧（0/108/264/456/588/708） | `...::test_06_scene_buttons_jump_to_first_frame` | 1 |
| B4 | 三个功率档按钮切档后续航跟着变、帧号不变 | `...::test_21_power_switch_recalcs_runtime` | 1 |
| B5 | 导出当前帧 PNG：`#download` href 以 `data:image/png;base64,` 开头且 ≥ 20000 字符 | `...::test_11_export_png` | 1 |
| B6 | 中英切换字幕/读数行同步；源码无外部引用（无 CDN/网络字体/外链图） | `...::test_09_lang_toggle` + `...::test_17_no_external_refs` | 1 |
| C1 | 规格常量：24 fps × 32 s = 768 帧、合法帧号 0..767、画布 1600×900 | `node --test` 的 T01 + `...::test_02_boot_clean` | 2 |
| C2 | 六镜连续无缝，并集恰为 0..767（边界 12 帧逐点对） | `node --test` 的 T02 / T04 | 2 |
| C3 | 分拍计数口径：帧 ≥ 起始帧即计入，S3 帧 264→0 拍、432→4 拍 | `node --test` 的 T07 + `...::test_03_state_matches_oracle_all_frames` | 2 |
| C4 | 能量环算术（reveal / soc / remainMin）与 oracle 误差 ≤ 2e-3 | `...::test_05_ring_matches_oracle` | 2 |
| C5 | 改 CSV（中档续航 96→120）后帧 360 的余量变到 59.686 | `...::test_16_csv_mutation_changes_curve` | 2 |
| C6 | 同帧重绘 / 重开页面像素一致；`sum` 为 8 位小写十六进制、同帧稳定、邻帧不同 | `...::test_10_pixel_determinism` + `...::test_04_readout_line_format` + `node --test` 的 T15 | 2 |

## 判分流程（三步）

1. `node --test solution/tests/timeline.test.mjs`（17 条，判 A1/A5/A6、C1/C2/C3、以及数据解析加固）
2. `python3 -m pytest verifier/test_visual_coding.py -q`（21 条，判 A2/A3/A4、B 段全部、C 段真机部分）
3. 看 `evidence/frame_*.png` 与手点一遍：确认版面分区、分拍渐渐出现、切档数字在动（人眼兜底）

## 硬红线（不算分，直接判 0）

见 `docs/BLOCKING_CRITERIA.md`：同帧像素不可复现 / 数据写死 / 引外部资源 / 帧号不钳位 / 画面出现品牌全称。
