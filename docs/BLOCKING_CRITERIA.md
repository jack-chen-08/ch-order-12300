# BLOCKING_CRITERIA · 硬红线（违反任一条判 0 分，不看其它条）

| 编号 | 红线 | 怎么判 | 说明 |
|:--|:--|:--|:--|
| B1 | 画面必须由帧号纯函数算出：同帧重复绘制 / 重开页面 `toDataURL()` 完全一致 | `test_10_pixel_determinism` | 禁 `Math.random`、`Date.now`、`new Date`（`node --test` T16 扫源码） |
| B2 | 数据必须从 `inputs/放电效率.csv` 读，不许写死 | `test_15_no_hardcoded_csv_numbers`（源码 0 命中）+ `test_16_csv_mutation_changes_curve` | 写死续航的一律 0 分 |
| B3 | 切功率档不许改帧号，只改档位与续航 | `test_21_power_switch_recalcs_runtime` | 三档续航必须单调递减（182 > 96 > 61 min） |
| B4 | 禁外部资源：CDN、网络字体、外链图片、npm 包 | `test_17_no_external_refs` | 离线可跑是硬条件 |
| B5 | 帧号必须钳到 0..767，非法值当 0 | `node --test` T05 + oracle 边界帧比对 | 越界不钳位直接判 0 |
| B6 | 画面与 DOM 文本都不许出现品牌全称「屿风能源」 | `test_19_no_secret_or_placeholder_text` | R3 口径；只出型号 |
| B7 | 页面不许有 `undefined` / `NaN` / `TODO` 类占位文字 | `test_19` | 含读数行与字幕区 |

判定只看验证器与 `node --test` 的 exit code；`evidence/matrix.json` 里 `reference` 必须 PASS、`variant` 必须 PASS、
`mutants` 必须 6/6 CAUGHT，否则本包不算交付。
