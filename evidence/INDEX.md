# evidence · 复跑索引（12300）

每个文件都是**本次实跑**留下的原始输出。下表给复跑命令与期望末行。

| 文件 | 是什么 | 复跑命令（包根执行） | 期望末行 |
|:--|:--|:--|:--|
| `01-initial.txt` | starter 骨架当作答（应红） | `python3 scripts/run_matrix.py` | `16 failed, 5 passed` |
| `02-empty.txt` | 删掉 solution（应红） | `python3 scripts/run_matrix.py` | `4 failed, 1 passed, 16 errors` |
| `03-reference.txt` | 参考实现（应全绿） | `python3 -m pytest verifier/test_visual_coding.py -q` | `21 passed` |
| `04-variant.txt` | 等价位实现（应全绿） | `python3 scripts/run_matrix.py` | `21 passed` |
| `05-mutants.txt` | 6 条定向破坏（应 6/6 红） | `python3 scripts/run_matrix.py --only mutants` | `6/6 抓到（红），漏网 0 条` |
| `06-node-tests.txt` | 纯函数层 `node --test` | `python3 scripts/run_evidence.py` | `# pass 17 / # fail 0` |
| `07-verifier-reference.txt` | 验证器逐条 | `python3 scripts/run_evidence.py` | `21 passed` |
| `08-smoke.txt` | 冒烟脚本原始输出 | `python3 solution/tools/smoke.py` | `RESULT: PASS` |
| `包体检.txt` | 包体检（结构 / SHA / 禁用词 / 数字自洽） | `python3 -m pytest verifier/test_package.py -q` | `8 passed` |
| `matrix.json` | 四态 + 变异体机读汇总 | `python3 scripts/run_matrix.py` | `"mutants": "6/6 CAUGHT"` |
| `smoke.json` | 冒烟机读报告（逐帧状态 + 按钮结果） | `python3 solution/tools/smoke.py` | `redraw_identical: true` |
| `frame_0000/0150/0360/0520/0650/0760.png` | 6 张逐帧截图（1600×900） | 同上 | 6 个体积互不相同 |

## 关键数字（本次实跑）

| 项 | 值 |
|:--|:--|
| 规格 | 24 fps × 32 s = 768 帧；6 镜；合法帧号 0..767；画布 1600×900 |
| 参考实现：node | 17 pass / 0 fail（141 ms） |
| 参考实现：pytest | 21 passed（15.13 s） |
| 等价位实现 | 21 passed + node 17 pass |
| starter 答案 | 16 failed / 5 passed |
| 无 solution | 4 failed / 1 passed / 16 errors |
| 变异体 | 6/6 CAUGHT |
| 同帧重绘 | `redraw_identical = true` |
| 播放 0.9 s | 推进 23 帧（0.958 s） |
| 三档续航（帧 360） | 90.52 / 47.75 / 30.34 min |
| 导出 PNG | 1627802 字符 |
| JS 报错 | 0 |
