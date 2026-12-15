#!/usr/bin/env python3
"""Dependency-free checks for the static PII compliance website."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse
import json
import re

ROOT = Path(__file__).resolve().parents[1]


class AssetParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.ids = set()
        self.external = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        key = {"a": "href", "link": "href", "script": "src", "img": "src", "object": "data"}.get(tag)
        if key and attrs.get(key):
            value = attrs[key]
            self.refs.append(value)
            parsed = urlparse(value)
            if parsed.scheme in {"http", "https"} and parsed.netloc not in {"4rce.com", "www.4rce.com", "docs.github.com", "www.lda.bayern.de"}:
                self.external.append(value)


def parse(name):
    parser = AssetParser()
    parser.feed((ROOT / name).read_text())
    return parser


def test_local_assets_exist():
    for page in ("index.html", "de.html", "imprint.html", "privacy.html"):
        parser = parse(page)
        for ref in parser.refs:
            parsed = urlparse(ref)
            if parsed.scheme or parsed.netloc or ref.startswith(("#", "mailto:")):
                continue
            path = (ROOT / parsed.path).resolve()
            assert path.is_file(), f"{page}: missing local asset {ref}"


def test_no_external_assets():
    for page in ("index.html", "de.html", "imprint.html", "privacy.html"):
        assert not parse(page).external, f"{page}: external asset reference"
        text = (ROOT / page).read_text()
        assert "@import" not in text
        assert "googleapis" not in text


def test_demo_spans_are_exact():
    examples = json.loads((ROOT / "assets/demo-examples.json").read_text())
    assert len(examples) >= 3
    for example in examples:
        assert example["spans"], example["id"]
        for span in example["spans"]:
            assert example["text"][span["start"]:span["end"]] == span["text"], (example["id"], span)
            assert span["tier"] in (1, 2)
            assert span["start"] >= 0 and span["end"] > span["start"]


def test_document_page_spans_and_pairs():
    examples = json.loads((ROOT / "assets/document-examples.json").read_text())
    assert len(examples) == 100
    for example in examples:
        previous_end = 0
        assert len(example["text"]) > 1000
        for span in example["spans"]:
            assert example["text"][span["start"]:span["end"]] == span["text"]
            assert span["start"] >= previous_end
            previous_end = span["end"]
    index = (ROOT / "index.html").read_text()
    assert 'id="page-speed" type="range"' in index
    assert 'id="page-input"' in index and 'id="page-output"' in index
    assert "did not measure name detection or the redaction of the examples" in index


def test_required_claim_and_privacy_language():
    index = (ROOT / "index.html").read_text()
    assert 'class="power-truth"' not in index
    assert "Does it run on 2.5 W?" not in index
    assert "Unverified estimate" in index
    assert "MODELLED SCENARIO" in index
    assert "does not make an entire organisation compliant" in index
    assert "Your text stays in this browser" in index
    privacy = (ROOT / "privacy.html").read_text()
    assert "not transmitted" in privacy
    imprint = (ROOT / "imprint.html").read_text()
    assert "§ 5 DDG" in imprint
    assert "§ 18 para. 2 MStV" in imprint
    assert "ec.europa.eu/consumers/odr" not in imprint


def test_no_forbidden_public_material():
    for path in ROOT.rglob("*"):
        if not path.is_file() or ".git" in path.parts:
            continue
        if path.suffix.lower() not in {".html", ".js", ".json", ".css", ".svg", ".md", ".yml", ".py"}:
            continue
        if path.resolve() == Path(__file__).resolve():
            continue
        text = path.read_text(errors="ignore")
        if "192.168." in text:
            # RFC1918 example addresses are allowed in demo data and tests only.
            assert path.parent.name in {"assets", "tests"}, f"internal address in {path}"
        assert "/Users/" not in text, f"local path in {path}"
        assert not re.search(r"PII_MASTER_SECRET|PII_APP_AUTH|pii_[a-f0-9]{40,}", text), f"secret-like material in {path}"


def test_no_external_subresource_urls():
    for path in (ROOT / "assets").glob("*.svg"):
        text = path.read_text()
        assert not re.search(r"(?:href|src)=[\"']https?://", text), f"external asset in {path}"


def test_v11_hardware_and_speed_interactions():
    index = (ROOT / "index.html").read_text()
    js = (ROOT / "site.js").read_text()
    assert "speed-test" in index and "This simulation uses fictional pages" in index
    assert 'id="speed-profile"' not in index
    assert 'class="benchmark-details"' in index
    assert "did not measure name detection" in index
    for component in ("soc", "ddr4", "ethernet", "clocks", "power", "storage", "expansion"):
        assert f'data-component="{component}"' in index
    assert "assets/hardware-exploded.svg" in index
    for diagram in ("edge", "loopback", "isolated"):
        assert f"assets/deployment-{diagram}.svg" in index
    assert "MT40A512M16TB" in js
    assert "VSC8221" in js


if __name__ == "__main__":
    tests = [value for name, value in sorted(globals().items()) if name.startswith("test_") and callable(value)]
    for test in tests:
        test()
        print(f"PASS {test.__name__}")
    print(f"{len(tests)} tests passed")
