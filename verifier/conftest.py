#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""pytest 夹具（12300）：静态服务 + 无头 Chromium + oracle 数据。

环境变量：
    VC_PKG      包根（默认 verifier 的上一级）
    VC_RUN_ROOT 被测包根（默认 = VC_PKG；run_matrix 会指到临时副本）
"""
from __future__ import annotations

import functools
import http.server
import json
import os
import socket
import socketserver
import sys
import threading
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "oracle"))

import vc_oracle  # noqa: E402

PKG = Path(os.environ.get("VC_PKG", str(HERE.parent))).resolve()
RUN_ROOT = Path(os.environ.get("VC_RUN_ROOT", str(PKG))).resolve()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):  # noqa: D102
        pass


def serve_dir(root: Path):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    handler = functools.partial(Quiet, directory=str(root))
    httpd = socketserver.TCPServer(("127.0.0.1", port), handler)
    httpd.allow_reuse_address = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


@pytest.fixture(scope="session")
def spec():
    return vc_oracle.load_spec()


@pytest.fixture(scope="session")
def table(spec):
    return vc_oracle.parse_power_csv((PKG / "inputs" / "放电效率.csv").read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def subs():
    return json.loads((PKG / "inputs" / "字幕_zh_en.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def cases():
    return json.loads((PKG / "verifier" / "fixtures" / "hidden_cases.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def httpd():
    srv, port = serve_dir(RUN_ROOT)
    yield {"port": port, "url": f"http://127.0.0.1:{port}"}
    srv.shutdown()


@pytest.fixture(scope="session")
def chromium_path():
    env = os.environ.get("VC_CHROME")
    if env and Path(env).exists():
        return env
    cands = sorted(Path.home().glob(".cache/ms-playwright/chromium-*/chrome-linux64/chrome"))
    if not cands:
        cands = sorted(Path.home().glob(".cache/ms-playwright/chromium-*/chrome-linux/chrome"))
    if not cands:
        raise RuntimeError("找不到 playwright chromium 可执行文件")
    return str(cands[-1])


@pytest.fixture(scope="session")
def browser(chromium_path):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=chromium_path,
                                args=["--no-sandbox", "--disable-dev-shm-usage"])
        yield br
        br.close()


class PageWrap:
    def __init__(self, page):
        self.page = page
        self.console_errors: list[str] = []


@pytest.fixture(scope="session")
def page(browser, httpd):
    pg = browser.new_page(viewport={"width": 1680, "height": 1200})
    wrap = PageWrap(pg)
    pg.on("pageerror", lambda e: wrap.console_errors.append(f"pageerror: {e}"))
    pg.on("console", lambda m: wrap.console_errors.append(f"console.{m.type}: {m.text}")
          if m.type == "error" else None)
    pg.goto(httpd["url"] + "/solution/index.html", wait_until="load")
    pg.wait_for_function("window.__ys && window.__ys.ready === true", timeout=15000)
    pg.evaluate("async () => { await document.fonts.ready; return true; }")
    yield wrap
    pg.close()
