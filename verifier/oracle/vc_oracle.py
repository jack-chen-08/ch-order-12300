#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""独立 oracle（12300）：按 task/TASK.md 规格独立重算期望状态，不 import 被测 JS。"""
from __future__ import annotations

import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load_spec() -> dict:
    return json.loads((HERE / "oracle_spec.json").read_text(encoding="utf-8"))


def _clamp_frame(frame, spec) -> int:
    f = int(round(float(frame)))
    return max(0, min(spec["last_frame"], f))


def parse_power_csv(text: str) -> dict:
    """独立解析放电效率表 → {档位: {watts, minutes, eff}}。"""
    lines = [l.strip() for l in text.replace("\ufeff", "").splitlines()]
    lines = [l for l in lines if l and not l.startswith("#")]
    head = [c.strip() for c in lines[0].split(",")]
    idx = {h: i for i, h in enumerate(head)}
    for need in ("功率档", "标称功率W", "实测续航min", "转换效率%"):
        if need not in idx:
            raise AssertionError(f"CSV 缺列 {need}")
    out = {}
    for line in lines[1:]:
        cells = [c.strip() for c in line.split(",")]
        out[cells[idx["功率档"]]] = {
            "watts": float(cells[idx["标称功率W"]]),
            "minutes": float(cells[idx["实测续航min"]]),
            "eff": float(cells[idx["转换效率%"]]),
        }
    return out


def load_inputs(inputs_dir: Path, spec: dict):
    table = parse_power_csv((inputs_dir / "放电效率.csv").read_text(encoding="utf-8"))
    subs = json.loads((inputs_dir / "字幕_zh_en.json").read_text(encoding="utf-8"))
    return table, subs


def scene_index_at(frame: int, spec: dict) -> int:
    f = _clamp_frame(frame, spec)
    for i, sc in enumerate(spec["scenes"]):
        if sc["from"] <= f <= sc["to"]:
            return i
    return len(spec["scenes"]) - 1


def expect_state(frame, spec, table, subs, lang="zh", power=None):
    f = _clamp_frame(frame, spec)
    si = scene_index_at(f, spec)
    sc = spec["scenes"][si]
    lang = lang if lang in ("zh", "en") else "zh"
    power = power if power in table else spec["default_power"]
    beats_shown = sum(1 for b in sc["beats"] if b <= f)
    r0, r1 = spec["ring"]["from"], spec["ring"]["to"]
    reveal = max(0.0, min(1.0, (f - r0) / (r1 - r0)))
    soc = 100.0 * (1 - reveal)
    remain = soc / 100.0 * table[power]["minutes"]
    return {
        "frame": f,
        "sceneId": sc["id"],
        "sceneName": sc["name"],
        "sceneIndex": si,
        "sceneTitle": sc["title"],
        "beatsShown": beats_shown,
        "beatsTotal": len(sc["beats"]),
        "progress": f / spec["total_frames"],
        "seconds": f / spec["fps"],
        "lang": lang,
        "power": power,
        "sub": subs[sc["id"]][lang],
        "chart": {
            "reveal": reveal,
            "soc": soc,
            "remainMin": remain,
            "eff": table[power]["eff"],
            "watts": table[power]["watts"],
        },
    }


def expect_readout(st: dict, spec: dict) -> str:
    return (f"{st['sceneId']} {st['sceneName']} · 帧 {st['frame']}/{spec['last_frame']} · "
            f"{st['seconds']:.2f}s · 分拍 {st['beatsShown']}/{st['beatsTotal']} · "
            f"电量 {st['chart']['soc']:.1f}% · 余 {round(st['chart']['remainMin'])}min · "
            f"载 {st['power']} · 字幕 {st['lang']} · sum=")


def expect_badge(st: dict, spec: dict) -> str:
    return f"{st['sceneId']} {st['frame']:04d}/{spec['last_frame']}"


SUM_RE = re.compile(r"^[0-9a-f]{8}$")
