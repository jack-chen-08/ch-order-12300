#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""真浏览器冒烟：起静态服务 → 无头 Chromium → 逐帧取状态 + 存图 + 真点按钮。

用法（从包根跑）：
    python3 solution/tools/smoke.py [--frames 0,150,360,520,650,760] [--out evidence]
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import os
import socket
import socketserver
import sys
import threading
from pathlib import Path

PKG = Path(__file__).resolve().parents[2]


def chrome_path() -> str:
    # 先挑新布局 chrome-linux64 里构建号最高的一份，没有再退到旧布局 chrome-linux
    cands = sorted(Path.home().glob(".cache/ms-playwright/chromium-*/chrome-linux64/chrome"))
    if not cands:
        cands = sorted(Path.home().glob(".cache/ms-playwright/chromium-*/chrome-linux/chrome"))
    env = os.environ.get("VC_CHROME")
    if env and Path(env).exists():
        return env
    if not cands:
        raise SystemExit("找不到 playwright chromium 可执行文件")
    return str(cands[-1])


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):  # noqa: D102
        pass


def serve(root: Path) -> tuple[socketserver.TCPServer, int]:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    handler = functools.partial(Quiet, directory=str(root))
    httpd = socketserver.TCPServer(("127.0.0.1", port), handler)
    httpd.allow_reuse_address = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", default="0,150,360,520,650,760")
    ap.add_argument("--out", default="evidence")
    args = ap.parse_args()
    frames = [int(x) for x in args.frames.split(",")]
    outdir = PKG / args.out
    outdir.mkdir(parents=True, exist_ok=True)

    from playwright.sync_api import sync_playwright

    httpd, port = serve(PKG)
    url = f"http://127.0.0.1:{port}/solution/index.html"
    errors: list[str] = []
    report: dict = {"url": url, "chrome": chrome_path(), "frames": {}}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=chrome_path(),
                args=["--no-sandbox", "--disable-dev-shm-usage"],
            )
            page = browser.new_page(viewport={"width": 1680, "height": 1200})
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}")
                    if m.type == "error" else None)
            page.goto(url, wait_until="load")
            page.wait_for_function("window.__ys && window.__ys.ready === true", timeout=20000)
            page.evaluate("async () => { await document.fonts.ready; return true; }")

            for f in frames:
                st = page.evaluate("(n) => window.__ys.setFrame(n)", f)
                meta = page.inner_text("#meta")
                sub = page.inner_text("#sub")
                shot = outdir / f"frame_{f:04d}.png"
                page.locator("#stage").screenshot(path=str(shot))
                report["frames"][str(f)] = {
                    "state": st,
                    "meta": meta,
                    "sub": sub,
                    "png": shot.name,
                    "png_bytes": shot.stat().st_size,
                }

            # 章节按钮 → 首帧
            page.click('.scene-btn[data-scene="2"]')
            jump = page.evaluate("() => window.__ys.getState()")
            report["jump_s3"] = {"frame": jump["frame"], "sceneId": jump["sceneId"]}

            # 功率档切换：续航跟着变、帧号不变
            page.evaluate("() => window.__ys.setFrame(360)")
            low = page.evaluate("() => { window.__ys.setPower('低'); return window.__ys.getState(); }")
            high = page.evaluate("() => { window.__ys.setPower('高'); return window.__ys.getState(); }")
            page.click('.power-btn[data-power="中"]')
            mid = page.evaluate("() => window.__ys.getState()")
            report["power_switch"] = {
                "frames": [low["frame"], mid["frame"], high["frame"]],
                "remain": [round(low["chart"]["remainMin"], 2), round(mid["chart"]["remainMin"], 2),
                           round(high["chart"]["remainMin"], 2)],
                "meta_mid": page.inner_text("#meta"),
            }

            # 播放 0.9s 推进
            page.evaluate("() => window.__ys.setFrame(0)")
            page.click("#play")
            page.wait_for_timeout(900)
            page.click("#play")
            played = page.evaluate("() => window.__ys.getState()")
            report["play_0_9s"] = {"frame": played["frame"], "seconds": played["seconds"]}

            # 同帧两画一致性
            a = page.evaluate("() => { window.__ys.setFrame(360); return document.getElementById('stage').toDataURL(); }")
            b = page.evaluate("() => { window.__ys.setFrame(150); window.__ys.setFrame(360); return document.getElementById('stage').toDataURL(); }")
            report["redraw_identical"] = (a == b)
            report["dataurl_len"] = len(a)

            # 导出 PNG
            page.click("#export")
            href = page.get_attribute("#download", "href") or ""
            report["export_png"] = {"prefix": href[:22], "len": len(href)}

            # 语言切换
            zh = page.evaluate("() => { window.__ys.setLang('zh'); return window.__ys.getState().sub; }")
            en = page.evaluate("() => { window.__ys.setLang('en'); return window.__ys.getState().sub; }")
            report["lang"] = {"zh": zh, "en": en, "differs": zh != en}

            browser.close()
    finally:
        httpd.shutdown()

    report["js_errors"] = errors
    (outdir / "smoke.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    ok = (
        not errors
        and report["redraw_identical"]
        and report["jump_s3"] == {"frame": 264, "sceneId": "S3"}
        and report["play_0_9s"]["frame"] >= 14
        and report["power_switch"]["remain"][0] > report["power_switch"]["remain"][1] > report["power_switch"]["remain"][2]
        and report["lang"]["differs"]
        and report["export_png"]["prefix"].startswith("data:image/png")
        and all(v["png_bytes"] > 3000 for v in report["frames"].values())
    )
    print(json.dumps({k: report[k] for k in
                      ("jump_s3", "power_switch", "play_0_9s", "redraw_identical", "lang", "export_png", "js_errors")},
                     ensure_ascii=False))
    for k, v in report["frames"].items():
        print(f"  帧 {k}: {v['meta']} | png={v['png_bytes']}B")
    print("RESULT: PASS" if ok else "RESULT: FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
