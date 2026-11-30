"""Smoke tests for murmuration: fetch() is pure clock, the client is one
state function drawn as a still or set in motion."""

from __future__ import annotations

import importlib.util
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).parent.parent

spec = importlib.util.spec_from_file_location("murmuration_server", ROOT / "server.py")
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)

CLIENT = (ROOT / "client.js").read_text()
PLUGIN = json.loads((ROOT / "plugin.json").read_text())


def _option(name):
    return next(o for o in PLUGIN["cell_options"] if o["name"] == name)


def test_fetch_default():
    out = server.fetch({}, {}, ctx={})
    assert isinstance(out["now_min"], int)
    assert 0 <= out["hour"] < 24
    assert set(out) == {"now_min", "hour"}


def test_fetch_ignores_unknown_options():
    out = server.fetch({"palette": "nope", "flock": 7, "seed": None}, {}, ctx={})
    assert isinstance(out["now_min"], int)


def test_manifest_shape():
    assert PLUGIN["kind"] == "widget"
    assert PLUGIN["version"] == "0.1.0"
    assert PLUGIN["tesserae_compat"] == "1.x"
    assert PLUGIN["supports"]["sizes"] == ["xs", "sm", "md", "lg"]
    assert PLUGIN["fragments"][0]["id"] == "tile"
    assert set(PLUGIN["data_schema"]["sample"]) == {"now_min", "hour"}


def test_every_palette_choice_is_drawn():
    values = [c["value"] for c in _option("palette")["choices"]]
    for required in ("dusk", "dawn", "bluehour", "night", "ink", "gray", "bwry"):
        assert required in values
    for value in values:
        assert re.search(rf"^\s+{value}: \{{", CLIENT, re.M), value
    assert _option("palette")["default"] == "dusk"


def test_select_choices_match_the_client_tables():
    for value in (c["value"] for c in _option("flock")["choices"]):
        assert re.search(rf"\b{value}: \d+", CLIENT), value
    for value in (c["value"] for c in _option("horizon")["choices"]):
        assert re.search(rf"\b{value}: 0\.\d+", CLIENT), value
    for value in (c["value"] for c in _option("motion")["choices"]):
        assert re.search(rf"\b{value}: [\d.]+", CLIENT), value


def test_client_keeps_a_still_and_a_live_path():
    """The client draws a still by default and only animates when the host
    says the page is live; both read the same flock state function."""
    assert "ctx.live === true" in CLIENT and "prefers-reduced-motion" in CLIENT
    assert "if (!live) return;" in CLIENT
    assert "if (!host.isConnected) return;" in CLIENT
    assert CLIENT.count("drawFlock(lastT)") == 2  # the still frame and the live frame
    assert CLIENT.count("function flockState(") == 1


def test_client_stays_inside_the_widget_contract():
    for banned in ("@keyframes", "transition:", "animation:", "@media", "fetch(", "XMLHttpRequest", "@font-face"):
        assert banned not in CLIENT, banned
    assert "Math.random" not in CLIENT  # the scene is deterministic
    assert "appendChild" not in CLIENT  # only ever sets shadow.innerHTML
