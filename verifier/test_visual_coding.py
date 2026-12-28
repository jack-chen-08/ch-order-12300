#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""12300 独立验证器：pytest + 无头 Chromium + 独立 oracle。

判定口径来自 task/TASK.md 与本目录 oracle/oracle_spec.json，不复用被测实现。
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "oracle"))

import vc_oracle  # noqa: E402
from conftest import PKG, RUN_ROOT, serve_dir  # noqa: E402

SOLUTION_FILES = [
    "index.html", "src/timeline.mjs", "src/data.mjs", "src/render.mjs", "src/app.mjs",
    "README.md", "tests/timeline.test.mjs", "tools/smoke.py",
]


def _state(pg):
    return pg.page.evaluate("() => window.__ys.getState()")


def _set_frame(pg, n):
    return pg.page.evaluate("(n) => window.__ys.setFrame(n)", n)


def _data_url(pg):
    return pg.page.evaluate("() => document.getElementById('stage').toDataURL()")


def _png(data_url: str) -> np.ndarray:
    raw = base64.b64decode(data_url.split(",", 1)[1])
    return np.asarray(Image.open(io.BytesIO(raw)).convert("RGB")).astype(np.int16)


def _shot(pg) -> np.ndarray:
    raw = pg.page.locator("#stage").screenshot()
    return np.asarray(Image.open(io.BytesIO(raw)).convert("RGB")).astype(np.int16)


# ── 1. 交付物与启动 ─────────────────────────────────────────────────────────

def test_01_solution_files_present():
    sol = RUN_ROOT / "solution"
    missing = [f for f in SOLUTION_FILES if not (sol / f).exists()]
    assert not missing, f"缺交付物：{missing}"


def test_02_boot_clean(page):
    assert page.console_errors == [], f"页面报错：{page.console_errors}"
    box = page.page.evaluate(
        "() => { const c = document.getElementById('stage');"
        " return {w: c.width, h: c.height, aw: c.getAttribute('width'), ah: c.getAttribute('height')}; }")
    assert (box["w"], box["h"]) == (1600, 900)
    assert (box["aw"], box["ah"]) == ("1600", "900"), "画布尺寸必须写在属性上"


# ── 2. 状态逐帧对 oracle ────────────────────────────────────────────────────

def test_03_state_matches_oracle_all_frames(page, spec, table, subs, cases):
    bad = []
    for f in cases["frames"]:
        exp = vc_oracle.expect_state(f, spec, table, subs)
        got = _set_frame(page, f)
        for k in ("frame", "sceneId", "sceneName", "sceneIndex", "sceneTitle", "beatsShown",
                  "beatsTotal", "lang", "power", "sub"):
            if got.get(k) != exp[k]:
                bad.append(f"帧 {f} 字段 {k}: 期望 {exp[k]!r} 实得 {got.get(k)!r}")
        for k in ("progress", "seconds"):
            if abs(float(got.get(k, -1)) - exp[k]) > 1e-6:
                bad.append(f"帧 {f} 字段 {k}: 期望 {exp[k]} 实得 {got.get(k)}")
    assert not bad, "；".join(bad[:8])


def test_04_readout_line_format(page, spec, table, subs, cases):
    bad = []
    for f in [0, 150, 300, 360, 455, 520, 700, 767]:
        exp = vc_oracle.expect_state(f, spec, table, subs)
        _set_frame(page, f)
        meta = page.page.inner_text("#meta")
        want = vc_oracle.expect_readout(exp, spec)
        if not meta.startswith(want):
            bad.append(f"帧 {f}: {meta!r} 不以 {want!r} 开头")
            continue
        tail = meta[len(want):]
        if not vc_oracle.SUM_RE.match(tail):
            bad.append(f"帧 {f}: sum 段 {tail!r} 非 8 位小写十六进制")
        st = _state(page)
        if st.get("sum") != tail:
            bad.append(f"帧 {f}: 状态 sum={st.get('sum')!r} 与读数行 {tail!r} 不一致")
    assert not bad, "；".join(bad[:6])


def test_05_ring_matches_oracle(page, spec, table, subs, cases):
    bad = []
    for f in cases["ring_frames"]:
        exp = vc_oracle.expect_state(f, spec, table, subs)
        got = _set_frame(page, f)
        ch = got.get("chart", {})
        for k in ("reveal", "soc", "remainMin", "eff", "watts"):
            if abs(float(ch.get(k, -9)) - exp["chart"][k]) > 2e-3:
                bad.append(f"帧 {f} chart.{k}: 期望 {exp['chart'][k]:.4f} 实得 {ch.get(k)}")
    assert not bad, "；".join(bad[:6])


def test_06_scene_buttons_jump_to_first_frame(page, spec):
    bad = []
    for i, sc in enumerate(spec["scenes"]):
        page.page.click(f'.scene-btn[data-scene="{i}"]')
        st = _state(page)
        if st.get("frame") != sc["from"] or st.get("sceneId") != sc["id"]:
            bad.append(f"章节 {i}: 期望帧 {sc['from']}({sc['id']}) 实得 {st.get('frame')}({st.get('sceneId')})")
    assert not bad, "；".join(bad)
    _set_frame(page, 0)


def test_07_slider_scrub(page, spec):
    page.page.fill("#frame", "360")
    page.page.dispatch_event("#frame", "input")
    st = _state(page)
    assert st["frame"] == 360
    assert abs(st["seconds"] - 15.0) < 1e-9
    assert abs(st["progress"] - 360 / 768) < 1e-9
    assert "15.00s" in page.page.inner_text("#meta")
    page.page.fill("#frame", "0")
    page.page.dispatch_event("#frame", "input")


def test_08_play_advances(page, cases):
    _set_frame(page, 0)
    page.page.click("#play")
    page.page.wait_for_timeout(900)
    page.page.click("#play")
    st = _state(page)
    lo, hi = cases["play_window_frames"]
    assert lo <= st["frame"] <= hi, f"播放 0.9s 推进到帧 {st['frame']}，期望 {lo}..{hi}"
    frozen = st["frame"]
    page.page.wait_for_timeout(200)
    assert _state(page)["frame"] == frozen, "暂停后帧号还在走"
    _set_frame(page, 0)


def test_09_lang_toggle(page, spec, table, subs, cases):
    bad = []
    for f in [0, 360, 700]:
        _set_frame(page, f)
        for lang in ("en", "zh"):
            page.page.click(f"#lang-{lang}")
            st = _state(page)
            exp = vc_oracle.expect_state(f, spec, table, subs, lang=lang)
            if st["lang"] != lang or st["sub"] != exp["sub"]:
                bad.append(f"帧 {f} 语言 {lang}: {st['lang']}/{st['sub']!r} 期望 {exp['sub']!r}")
            if f"字幕 {lang}" not in page.page.inner_text("#meta"):
                bad.append(f"帧 {f} 读数行未同步语言 {lang}")
            if page.page.inner_text("#sub") != exp["sub"]:
                bad.append(f"帧 {f} #sub 未同步 {lang}")
    page.page.click("#lang-zh")
    assert not bad, "；".join(bad[:6])


def _dig(url: str) -> str:
    """大字符串只比摘要：pytest 断言重写在失败时会对兆级字符串跑 difflib，能把进程卡死。"""
    return hashlib.sha256(url.encode("utf-8")).hexdigest()


def test_10_pixel_determinism(page, cases, browser, httpd):
    f = cases["redraw_frame"]
    other = cases["other_frame"]
    a_url = page.page.evaluate("(n) => { window.__ys.setFrame(n); const u = document.getElementById('stage').toDataURL();"
                               " window.__ys.setFrame(n); return u; }", f)
    b_url = page.page.evaluate("([n, o]) => { window.__ys.setFrame(o); window.__ys.setFrame(n);"
                               " return document.getElementById('stage').toDataURL(); }", [f, other])
    c_url = page.page.evaluate("(n) => { window.__ys.setFrame(n); return document.getElementById('stage').toDataURL(); }",
                               other)
    a, b = _dig(a_url), _dig(b_url)
    assert a == b, f"同帧两画像素不一致（sha {a[:12]} vs {b[:12]}，长度 {len(a_url)} vs {len(b_url)}）"
    assert a != _dig(c_url), "相邻帧像素完全相同（画面没跟着帧走）"
    pg2 = browser.new_page(viewport={"width": 1680, "height": 1200})
    try:
        pg2.goto(httpd["url"] + "/solution/index.html", wait_until="load")
        pg2.wait_for_function("window.__ys && window.__ys.ready === true", timeout=15000)
        pg2.evaluate("async () => { await document.fonts.ready; return true; }")
        a2_url = pg2.evaluate("(n) => { window.__ys.setFrame(n); return document.getElementById('stage').toDataURL(); }", f)
    finally:
        pg2.close()
    a2 = _dig(a2_url)
    assert a2 == a, f"重新打开页面后同帧像素不一致（sha {a2[:12]} vs {a[:12]}）"

def test_11_export_png(page, cases):
    _set_frame(page, 360)
    page.page.click("#export")
    href = page.page.get_attribute("#download", "href") or ""
    assert href.startswith("data:image/png;base64,"), href[:40]
    assert len(href) >= cases["export_min_len"], f"导出长度 {len(href)} 太小"
    name = page.page.get_attribute("#download", "download") or ""
    assert name.endswith(".png"), f"下载名 {name!r}"


def test_12_scene_stagger_visible_in_pixels(page, spec, cases):
    bad = []
    for sc in spec["scenes"]:
        _set_frame(page, sc["from"])
        a = _shot(page)
        _set_frame(page, sc["to"])
        b = _shot(page)
        diff = float(np.abs(a - b).mean())
        if diff < cases["stagger_min_mean_diff"]:
            bad.append(f"{sc['id']} 首末帧均差 {diff:.2f} < {cases['stagger_min_mean_diff']}")
    _set_frame(page, 0)
    assert not bad, "；".join(bad)


def test_13_distinct_colors(page, cases):
    _set_frame(page, 360)
    img = _png(_data_url(page))
    colors = img.reshape(-1, 3)
    uniq = np.unique(colors, axis=0).shape[0]
    assert uniq >= cases["min_distinct_colors"], f"颜色数 {uniq} < {cases['min_distinct_colors']}"


def test_14_subtitle_bar_is_night_blue_not_black(page, cases):
    pr = cases["subtitle_bar_probe"]
    _set_frame(page, 360)
    img = _png(_data_url(page))
    region = img[pr["y"]:pr["y"] + pr["h"], pr["x"]:pr["x"] + pr["w"]]
    mean = region.reshape(-1, 3).mean(axis=0)
    dist_black = float(np.linalg.norm(mean))
    assert dist_black >= pr["min_dist_to_black"], f"字幕条探针区接近纯黑：{mean}"
    assert mean[2] > mean[0], f"字幕条底色不像夜空蓝（蓝通道应大于红通道）：{mean}"


def test_15_no_hardcoded_csv_numbers(cases):
    sol = RUN_ROOT / "solution"
    needles = ["91.2", "88.7", "93.5"]
    hits = []
    for p in list((sol / "src").glob("*.mjs")) + [sol / "index.html"]:
        text = p.read_text(encoding="utf-8")
        for n in needles:
            if re.search(rf"(?<![0-9.]){re.escape(n)}(?![0-9])", text):
                hits.append(f"{p.name} 含 {n}")
    assert not hits, "源码里出现 CSV 数值字面量（应只从 inputs/放电效率.csv 读）：" + "；".join(hits)


def test_16_csv_mutation_changes_curve(browser, chromium_path, spec, cases):
    mut = cases["csv_mutation"]
    tmp = Path(__file__).resolve().parent.parent / "_mut_tmp"
    if tmp.exists():
        shutil.rmtree(tmp)
    shutil.copytree(RUN_ROOT, tmp, ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache"))
    csv_p = tmp / "inputs" / "放电效率.csv"
    text = csv_p.read_text(encoding="utf-8")
    assert mut["find"] in text, "变异串不在 CSV 里，夹具与素材不同步"
    csv_p.write_text(text.replace(mut["find"], mut["replace"], 1), encoding="utf-8")
    srv, port = serve_dir(tmp)
    pg = browser.new_page(viewport={"width": 1680, "height": 1200})
    try:
        pg.goto(f"http://127.0.0.1:{port}/solution/index.html", wait_until="load")
        pg.wait_for_function("window.__ys && window.__ys.ready === true", timeout=15000)
        st = pg.evaluate("(n) => window.__ys.setFrame(n)", mut["check_frame"])
        got = st["chart"]["remainMin"]
        assert abs(got - mut["expect_remain_min"]) < 0.01, f"改 CSV 后续航 {got} 未跟随（期望 {mut['expect_remain_min']}）"
        assert "余" in pg.inner_text("#meta")
    finally:
        pg.close()
        srv.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)


def test_17_no_external_refs():
    sol = RUN_ROOT / "solution"
    hits = []
    for p in [sol / "index.html"] + list((sol / "src").glob("*.mjs")):
        text = p.read_text(encoding="utf-8")
        for m in re.findall(r"https?://[^\s\"')]+", text):
            hits.append(f"{p.name}: {m}")
    assert not hits, "出现外部引用（CDN/网络字体/外链图）：" + "；".join(hits[:5])


def test_18_no_console_errors_after_tour(page, spec):
    for i in range(len(spec["scenes"])):
        page.page.click(f'.scene-btn[data-scene="{i}"]')
    page.page.click("#lang-en")
    page.page.click('.power-btn[data-power="高"]')
    page.page.click("#export")
    page.page.click("#lang-zh")
    page.page.click('.power-btn[data-power="中"]')
    assert page.console_errors == [], f"操作过程有报错：{page.console_errors}"


def test_19_no_secret_or_placeholder_text(page, cases):
    body = page.page.inner_text("body")
    for bad in ("undefined", "NaN", "TODO", "FIXME", "lorem"):
        assert bad not in body, f"页面上出现占位/异常文字 {bad!r}"
    for word in ("屿风能源",):
        assert word not in body, f"画面外文本也不应出现 {word}（R3 口径）"
    _set_frame(page, 0)


def test_20_rubric_has_binary_verdicts():
    text = (PKG / "rubric.md").read_text(encoding="utf-8")
    rows = [l for l in text.splitlines() if re.match(r"^\|\s*(A|B|C)\d", l)]
    assert len(rows) >= 18, f"rubric 条数 {len(rows)} < 18"
    assert "是" in text and "否" in text and "两态" in text, "rubric 缺两态声明"
    for l in rows:
        assert re.search(r"\|\s*\d+\s*\|\s*$", l.strip()), f"权重列非整数：{l[:60]}"


def test_21_power_switch_recalcs_runtime(page, spec, table, subs, cases):
    f = cases["power_switch_frame"]
    bad = []
    remains = {}
    for pw in spec["powers"]:
        page.page.click(f'.power-btn[data-power="{pw}"]')
        st = _set_frame(page, f)
        exp = vc_oracle.expect_state(f, spec, table, subs, power=pw)
        if st["power"] != pw:
            bad.append(f"档位 {pw}: 状态 power={st['power']}")
        if abs(st["chart"]["remainMin"] - exp["chart"]["remainMin"]) > 0.01:
            bad.append(f"档位 {pw}: 续航 {st['chart']['remainMin']} 期望 {exp['chart']['remainMin']}")
        if st["frame"] != f:
            bad.append(f"档位 {pw}: 切档把帧号改了（{st['frame']}）")
        if f"载 {pw}" not in page.page.inner_text("#meta"):
            bad.append(f"档位 {pw}: 读数行未同步")
        remains[pw] = st["chart"]["remainMin"]
    assert not bad, "；".join(bad[:6])
    assert remains["低"] > remains["中"] > remains["高"], f"三档续航未单调递减：{remains}"
    page.page.click('.power-btn[data-power="中"]')
    _set_frame(page, 0)
