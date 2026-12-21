#!/usr/bin/env python3
"""Adaptateur externe optionnel Design DNA, hors Electron.

Mesure une image, compare deux images, exporte un SVG, rend un PNG avec
Chromium/Playwright et crée ou vérifie des bundles portables .dnab.
N’est jamais lancé par le noyau NEXUS-01 : l’utilisateur l’exécute à la main.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import sys
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

VERSION = "1.0.0"
MAX_JSON_BYTES = 2_000_000
MAX_IMAGE_BYTES = 50_000_000
MAX_BUNDLE_BYTES = 100_000_000
MAX_BUNDLE_UNCOMPRESSED = 200_000_000
MAX_BUNDLE_ENTRIES = 500
MAX_ASSET_BYTES = 10_000_000
MAX_TOTAL_ASSET_BYTES = 50_000_000
MAX_ASSET_FILES = 200
MAX_NODES = 500
MAX_TEXT_CHARS = 4000
MAX_IMAGE_DATA_BYTES = 5_000_000

COLOR_RE = re.compile(r"^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s]{1,40}\)|[a-zA-Z]{3,24})$")
FONT_RE = re.compile(r"^[A-Za-z0-9À-ÿ ,_'\-]{1,120}$")
WEIGHT_RE = re.compile(r"^(normal|bold|[1-9]00)$")
DATA_IMAGE_RE = re.compile(r"^data:image/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$")
SAFE_ASSET_RE = re.compile(r"^[A-Za-z0-9._\-/]{1,200}$")
MIME_BY_EXT = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}


class EngineError(Exception):
    """Erreur lisible pour l’utilisateur."""


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def json_out(value: dict) -> None:
    print(json.dumps(value, ensure_ascii=False, indent=2))


def write_bytes_atomic(path: Path, data: bytes) -> None:
    path = path.resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=".dna-", dir=str(path.parent))
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
        os.replace(temp_name, path)
    except Exception:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


def write_text_atomic(path: Path, text: str) -> None:
    write_bytes_atomic(path, text.encode("utf-8"))


def read_json_file(path: Path, max_bytes: int = MAX_JSON_BYTES) -> tuple[dict, bytes]:
    path = path.resolve()
    if not path.is_file():
        raise EngineError(f"Fichier introuvable : {path}")
    stat = path.stat()
    if stat.st_size > max_bytes:
        raise EngineError(f"Fichier JSON trop volumineux ({stat.st_size} octets, maximum {max_bytes}).")
    raw = path.read_bytes()
    try:
        parsed = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise EngineError(f"JSON invalide dans {path.name} : {exc}") from exc
    if not isinstance(parsed, dict):
        raise EngineError(f"Objet JSON attendu dans {path.name}.")
    return parsed, raw


def number(value, default=0.0, label="nombre") -> float:
    if value is None or value == "":
        result = float(default)
    else:
        try:
            result = float(value)
        except (TypeError, ValueError) as exc:
            raise EngineError(f"{label} invalide.") from exc
    if result != result or result in (float("inf"), float("-inf")):
        raise EngineError(f"{label} invalide.")
    return result


def fmt(value: float) -> str:
    return f"{value:g}"


def css_color(value, default: str) -> str:
    text = str(value if value not in (None, "") else default).strip()
    if not COLOR_RE.match(text):
        raise EngineError(f"Couleur invalide : {text[:40]}")
    return text


def attr(value) -> str:
    return escape(str(value), {'"': "&quot;", "'": "&apos;"})


def load_model(path: Path) -> tuple[dict, float, float, list]:
    model, _raw = read_json_file(path)
    canvas = model.get("canvas")
    if not isinstance(canvas, dict):
        raise EngineError("Le modèle doit contenir un objet canvas.")
    width = number(canvas.get("width"), 0, "Largeur du canvas")
    height = number(canvas.get("height"), 0, "Hauteur du canvas")
    if width < 1 or height < 1 or width > 20000 or height > 20000:
        raise EngineError("Dimensions du canvas invalides (1 à 20000 pixels).")
    nodes = model.get("nodes", [])
    if not isinstance(nodes, list) or len(nodes) > MAX_NODES:
        raise EngineError(f"Le modèle doit contenir au plus {MAX_NODES} nœuds.")
    return model, width, height, nodes


def asset_href(node: dict, base_dir: Path, asset_root: Path) -> str:
    raw = str(node.get("src") or node.get("asset") or "").strip()
    if not raw:
        raise EngineError("Nœud image sans source ni asset.")
    match = DATA_IMAGE_RE.match(raw)
    if match:
        try:
            payload = base64.b64decode(re.sub(r"\s+", "", match.group(2)), validate=True)
        except Exception as exc:
            raise EngineError("Image data URI invalide.") from exc
        if len(payload) > MAX_IMAGE_DATA_BYTES:
            raise EngineError("Image embarquée trop volumineuse.")
        mime = "image/jpeg" if match.group(1) in ("jpg", "jpeg") else f"image/{match.group(1)}"
        return f"data:{mime};base64,{base64.b64encode(payload).decode('ascii')}"
    if raw.startswith(("http://", "https://", "file://")):
        raise EngineError("Les images distantes sont refusées : utilisez un asset local.")
    if not SAFE_ASSET_RE.match(raw) or ".." in Path(raw).parts:
        raise EngineError("Chemin d’asset invalide.")
    root = asset_root.resolve()
    candidate = (root / raw).resolve()
    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise EngineError("Asset hors du dossier autorisé.") from exc
    if candidate == base_dir.resolve() or not candidate.is_file():
        raise EngineError(f"Asset introuvable : {raw}")
    mime = MIME_BY_EXT.get(candidate.suffix.lower())
    if not mime:
        raise EngineError("Format d’asset image refusé (PNG, JPEG ou WebP).")
    data = candidate.read_bytes()
    if len(data) > MAX_IMAGE_DATA_BYTES:
        raise EngineError("Asset image trop volumineux.")
    return f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"


def build_svg(model_path: Path, model: dict, width: float, height: float, nodes: list, asset_root: Path) -> str:
    canvas = model.get("canvas") or {}
    background = css_color(canvas.get("background"), "#ffffff")
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{fmt(width)}" height="{fmt(height)}" '
        f'viewBox="0 0 {fmt(width)} {fmt(height)}">',
        f'<rect x="0" y="0" width="{fmt(width)}" height="{fmt(height)}" fill="{background}"/>',
    ]
    for index, node in enumerate(nodes):
        if not isinstance(node, dict):
            raise EngineError(f"Nœud {index + 1} invalide.")
        kind = str(node.get("type") or "").strip().lower()
        node_id = f' id="{attr(str(node.get("id") or f"noeud-{index + 1}")[:80])}"'
        x = number(node.get("x"), 0, "x")
        y = number(node.get("y"), 0, "y")
        opacity = node.get("opacity")
        opacity_attr = ""
        if opacity is not None:
            alpha = number(opacity, 1, "opacité")
            if alpha < 0 or alpha > 1:
                raise EngineError("Opacité invalide (0 à 1).")
            opacity_attr = f' opacity="{fmt(alpha)}"'
        if kind == "rect":
            w = number(node.get("width"), 0, "largeur")
            h = number(node.get("height"), 0, "hauteur")
            if w <= 0 or h <= 0:
                raise EngineError("Rectangle sans largeur ou hauteur positive.")
            fill = css_color(node.get("fill"), "#000000")
            radius = max(0.0, number(node.get("radius"), 0, "rayon"))
            stroke = node.get("stroke")
            stroke_attr = ""
            if stroke not in (None, ""):
                stroke_width = max(0.0, number(node.get("strokeWidth"), 1, "épaisseur"))
                stroke_attr = f' stroke="{css_color(stroke, "#000000")}" stroke-width="{fmt(stroke_width)}"'
            radius_attr = f' rx="{fmt(radius)}" ry="{fmt(radius)}"' if radius > 0 else ""
            parts.append(
                f'<rect{node_id} x="{fmt(x)}" y="{fmt(y)}" width="{fmt(w)}" height="{fmt(h)}" '
                f'fill="{fill}"{radius_attr}{stroke_attr}{opacity_attr}/>'
            )
        elif kind == "circle":
            r = number(node.get("radius"), 0, "rayon")
            if r <= 0:
                raise EngineError("Cercle sans rayon positif.")
            fill = css_color(node.get("fill"), "#000000")
            parts.append(
                f'<circle{node_id} cx="{fmt(x)}" cy="{fmt(y)}" r="{fmt(r)}" fill="{fill}"{opacity_attr}/>'
            )
        elif kind == "text":
            text = str(node.get("text") or "")[:MAX_TEXT_CHARS]
            if not text:
                raise EngineError("Nœud texte vide.")
            font_size = number(node.get("fontSize"), 24, "taille de police")
            if font_size < 4 or font_size > 500:
                raise EngineError("Taille de police invalide (4 à 500).")
            family = str(node.get("fontFamily") or "sans-serif").strip() or "sans-serif"
            if not FONT_RE.match(family):
                raise EngineError("Famille de police invalide.")
            weight = str(node.get("fontWeight") or "normal").strip() or "normal"
            if not WEIGHT_RE.match(weight):
                raise EngineError("Graisse de police invalide.")
            color = css_color(node.get("color"), "#111827")
            align = str(node.get("align") or "left").strip().lower()
            box_width = number(node.get("width"), 0, "largeur")
            anchor = "start"
            text_x = x
            if align in ("center", "centre", "middle"):
                anchor = "middle"
                if box_width > 0:
                    text_x = x + box_width / 2
            elif align in ("right", "end", "droite"):
                anchor = "end"
                if box_width > 0:
                    text_x = x + box_width
            line_height = number(node.get("lineHeight"), font_size * 1.2, "interlignage")
            if line_height <= 0 or line_height > 2000:
                raise EngineError("Interlignage invalide.")
            lines = text.split("\n")[:80]
            spans = []
            for line_index, line in enumerate(lines):
                delta = "0" if line_index == 0 else fmt(line_height)
                spans.append(f'<tspan x="{fmt(text_x)}" dy="{delta}">{escape(line)}</tspan>')
            parts.append(
                f'<text{node_id} y="{fmt(y + font_size)}" font-family="{attr(family)}" '
                f'font-size="{fmt(font_size)}" font-weight="{attr(weight)}" fill="{color}" '
                f'text-anchor="{anchor}"{opacity_attr}>{"".join(spans)}</text>'
            )
        elif kind == "image":
            w = number(node.get("width"), 0, "largeur")
            h = number(node.get("height"), 0, "hauteur")
            if w <= 0 or h <= 0:
                raise EngineError("Image sans largeur ou hauteur positive.")
            href = asset_href(node, model_path.parent, asset_root)
            parts.append(
                f'<image{node_id} x="{fmt(x)}" y="{fmt(y)}" width="{fmt(w)}" height="{fmt(h)}" '
                f'href="{href}" preserveAspectRatio="xMidYMid meet"{opacity_attr}/>'
            )
        else:
            raise EngineError(f"Type de nœud non pris en charge : {kind or 'vide'}.")
    parts.append("</svg>")
    svg = "\n".join(parts) + "\n"
    if len(svg) > 12_000_000:
        raise EngineError("SVG généré trop volumineux.")
    return svg


def cmd_export_svg(args) -> dict:
    model_path = Path(args.model).resolve()
    asset_root = Path(args.asset_root).resolve() if args.asset_root else model_path.parent
    model, width, height, nodes = load_model(model_path)
    svg = build_svg(model_path, model, width, height, nodes, asset_root)
    out = Path(args.out).resolve()
    write_text_atomic(out, svg)
    return {
        "ok": True,
        "output": str(out),
        "bytes": len(svg.encode("utf-8")),
        "sha256": sha256_bytes(svg.encode("utf-8")),
        "width": width,
        "height": height,
        "nodes": len(nodes),
    }


def cmd_render(args) -> dict:
    try:
        from playwright.sync_api import sync_playwright
    except Exception as exc:
        raise EngineError(
            "Playwright est absent. Installez requirements.txt puis exécutez : python -m playwright install chromium"
        ) from exc
    model_path = Path(args.model).resolve()
    asset_root = Path(args.asset_root).resolve() if args.asset_root else model_path.parent
    model, width, height, nodes = load_model(model_path)
    if width > 8000 or height > 8000:
        raise EngineError("Rendu refusé au-delà de 8000 pixels de large ou de haut.")
    svg = build_svg(model_path, model, width, height, nodes, asset_root)
    out = Path(args.out).resolve()
    html = (
        "<!doctype html><html><head><meta charset=\"utf-8\">"
        "<style>html,body{margin:0;padding:0;background:transparent;}svg{display:block;}</style>"
        f"</head><body>{svg}</body></html>"
    )
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        try:
            context = browser.new_context(
                viewport={"width": int(width), "height": int(height)},
                device_scale_factor=1,
                java_script_enabled=False,
            )
            page = context.new_page()
            page.route(
                "**/*",
                lambda route: route.abort()
                if route.request.url.startswith(("http://", "https://"))
                else route.continue_(),
            )
            page.set_content(html, wait_until="load")
            data = page.screenshot(type="png", full_page=False, omit_background=False)
            version = browser.version
            context.close()
        finally:
            browser.close()
    write_bytes_atomic(out, data)
    return {
        "ok": True,
        "output": str(out),
        "width": int(width),
        "height": int(height),
        "bytes": len(data),
        "sha256": sha256_bytes(data),
        "renderer": "playwright-chromium",
        "rendererVersion": version,
        "networkBlocked": True,
        "javaScriptEnabled": False,
    }


def cmd_measure(args) -> dict:
    try:
        from PIL import Image
    except Exception as exc:
        raise EngineError("Pillow est absent. Installez requirements.txt.") from exc
    path = Path(args.image).resolve()
    if not path.is_file():
        raise EngineError(f"Image introuvable : {path}")
    stat = path.stat()
    if stat.st_size > MAX_IMAGE_BYTES:
        raise EngineError(f"Image trop volumineuse ({stat.st_size} octets).")
    try:
        with Image.open(path) as image:
            image.load()
            width, height = image.size
            image_format = str(image.format or "")
            mode = image.mode
            rgb = image.convert("RGB")
            rgb.thumbnail((64, 64))
            colors = rgb.getcolors(maxcolors=64 * 64) or []
    except EngineError:
        raise
    except Exception as exc:
        raise EngineError(f"Image illisible : {exc}") from exc
    total = sum(count for count, _color in colors) or 1
    top = sorted(colors, key=lambda row: row[0], reverse=True)[:8]
    dominant = [
        {"hex": "#%02x%02x%02x" % color, "share": round(count / total, 4)}
        for count, color in top
    ]
    return {
        "ok": True,
        "image": str(path),
        "width": width,
        "height": height,
        "format": image_format,
        "mode": mode,
        "bytes": stat.st_size,
        "sha256": sha256_file(path),
        "dominantColors": dominant,
        "engine": "Pillow",
        "note": "Mesure les pixels décodés et les couleurs dominantes ; n’identifie aucune police.",
    }


def cmd_compare(args) -> dict:
    try:
        from PIL import Image
        import numpy as np
    except Exception as exc:
        raise EngineError("Pillow et numpy sont absents. Installez requirements.txt.") from exc
    first = Path(args.a).resolve()
    second = Path(args.b).resolve()
    for path in (first, second):
        if not path.is_file():
            raise EngineError(f"Image introuvable : {path}")
        if path.stat().st_size > MAX_IMAGE_BYTES:
            raise EngineError(f"Image trop volumineuse : {path.name}")
    try:
        with Image.open(first) as image_a, Image.open(second) as image_b:
            image_a.load()
            image_b.load()
            width_a, height_a = image_a.size
            width_b, height_b = image_b.size
            if image_a.mode != "RGBA":
                image_a = image_a.convert("RGBA")
            if image_b.mode != "RGBA":
                image_b = image_b.convert("RGBA")
            array_a = np.asarray(image_a, dtype=np.int16)
            array_b = np.asarray(image_b, dtype=np.int16)
    except EngineError:
        raise
    except Exception as exc:
        raise EngineError(f"Comparaison impossible : {exc}") from exc
    bytes_identical = sha256_file(first) == sha256_file(second)
    dimensions_match = (width_a, height_a) == (width_b, height_b)
    if not dimensions_match:
        return {
            "ok": True,
            "bytesIdentical": bytes_identical,
            "pixelsIdentical": False,
            "dimensionsMatch": False,
            "widthA": width_a,
            "heightA": height_a,
            "widthB": width_b,
            "heightB": height_b,
            "changedPixels": None,
            "totalPixels": None,
            "changedRatio": None,
            "maxChannelDiff": None,
            "mae": None,
            "rmse": None,
            "status": "fail",
            "note": "Dimensions différentes : identité des pixels impossible.",
        }
    diff = np.abs(array_a - array_b)
    per_pixel = diff.max(axis=2)
    changed = int(np.count_nonzero(per_pixel))
    total = int(width_a * height_a)
    pixels_identical = changed == 0
    return {
        "ok": True,
        "bytesIdentical": bytes_identical,
        "pixelsIdentical": pixels_identical,
        "dimensionsMatch": True,
        "width": width_a,
        "height": height_a,
        "totalPixels": total,
        "changedPixels": changed,
        "changedRatio": round(changed / total, 8) if total else 0.0,
        "maxChannelDiff": int(diff.max()) if diff.size else 0,
        "mae": round(float(diff.mean()), 6) if diff.size else 0.0,
        "rmse": round(float(np.sqrt(np.mean(diff.astype(np.float64) ** 2))), 6) if diff.size else 0.0,
        "status": "pass" if pixels_identical else "fail",
        "note": "Identité des pixels calculée séparément de l’identité des octets ; SSIM non calculé.",
    }


def safe_bundle_path(raw: str) -> str:
    text = str(raw or "").replace("\\", "/")
    pure = Path(text)
    if not text or text.startswith("/") or pure.is_absolute() or ".." in pure.parts:
        raise EngineError(f"Chemin de bundle refusé : {raw}")
    if any(part in ("", ".") for part in pure.parts):
        raise EngineError(f"Chemin de bundle refusé : {raw}")
    if len(text) > 240 or ":" in text:
        raise EngineError(f"Chemin de bundle refusé : {raw}")
    return "/".join(pure.parts)


def collect_assets(assets_dir: Path | None) -> list[tuple[str, bytes]]:
    if assets_dir is None:
        return []
    root = assets_dir.resolve()
    if not root.is_dir():
        raise EngineError(f"Dossier d’assets introuvable : {root}")
    rows: list[tuple[str, bytes]] = []
    total = 0
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            raise EngineError("Lien symbolique refusé dans les assets.")
        if not path.is_file():
            continue
        relative = path.relative_to(root).as_posix()
        if not SAFE_ASSET_RE.match(relative) or ".." in Path(relative).parts:
            raise EngineError(f"Nom d’asset refusé : {relative[:80]}")
        data = path.read_bytes()
        if len(data) > MAX_ASSET_BYTES:
            raise EngineError(f"Asset trop volumineux : {relative}")
        total += len(data)
        if total > MAX_TOTAL_ASSET_BYTES:
            raise EngineError("Total des assets trop volumineux.")
        rows.append((f"assets/{relative}", data))
        if len(rows) > MAX_ASSET_FILES:
            raise EngineError(f"Trop d’assets (maximum {MAX_ASSET_FILES}).")
    return rows


def cmd_bundle(args) -> dict:
    model_path = Path(args.model).resolve()
    model, model_raw = read_json_file(model_path)
    load_model(model_path)
    passport = None
    passport_raw = None
    if args.passport:
        passport_path = Path(args.passport).resolve()
        passport, passport_raw = read_json_file(passport_path, 1_000_000)
    out = Path(args.out).resolve()
    if out.suffix.lower() != ".dnab":
        raise EngineError("Extension .dnab attendue pour le bundle.")
    files: dict[str, bytes] = {"model.json": model_raw}
    if passport is not None and passport_raw is not None:
        files["passport.json"] = passport_raw
    for name, data in collect_assets(Path(args.assets_dir) if args.assets_dir else None):
        files[name] = data
    file_rows = [
        {"path": name, "bytes": len(data), "sha256": sha256_bytes(data)}
        for name, data in sorted(files.items())
    ]
    manifest = {
        "format": "nexus-dnab",
        "formatVersion": 1,
        "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "name": str(model.get("name") or "Sans titre")[:120],
        "modelFile": "model.json",
        "passportFile": "passport.json" if "passport.json" in files else "",
        "assets": [name for name in files if name.startswith("assets/")],
        "license": str((passport or {}).get("license") or model.get("license") or "")[:200],
        "files": file_rows,
        "limitations": "Bundle portable non chiffré. Vérifiez les empreintes avant usage.",
    }
    manifest_raw = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    out.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=".dnab-", suffix=".tmp", dir=str(out.parent))
    os.close(fd)
    try:
        with zipfile.ZipFile(temp_name, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
            archive.writestr("manifest.json", manifest_raw)
            for name in sorted(files):
                archive.writestr(name, files[name])
        data = Path(temp_name).read_bytes()
        if len(data) > MAX_BUNDLE_BYTES:
            raise EngineError("Bundle trop volumineux.")
        os.replace(temp_name, out)
    except Exception:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise
    entries = ["manifest.json", *sorted(files)]
    return {
        "ok": True,
        "bundle": str(out),
        "bytes": len(data),
        "sha256": sha256_bytes(data),
        "entries": entries,
        "manifest": manifest,
    }


def verify_bundle_file(path: Path) -> tuple[dict, dict[str, bytes]]:
    path = path.resolve()
    if not path.is_file():
        raise EngineError(f"Bundle introuvable : {path}")
    if path.stat().st_size > MAX_BUNDLE_BYTES:
        raise EngineError("Bundle trop volumineux.")
    problems: list[str] = []
    contents: dict[str, bytes] = {}
    manifest: dict | None = None
    try:
        with zipfile.ZipFile(path, "r") as archive:
            infos = archive.infolist()
            if len(infos) > MAX_BUNDLE_ENTRIES + 1:
                problems.append("Trop d’entrées dans le bundle.")
            total_size = 0
            names: set[str] = set()
            for info in infos:
                try:
                    name = safe_bundle_path(info.filename)
                except EngineError:
                    problems.append(f"Chemin refusé : {info.filename[:80]}")
                    continue
                if name in names:
                    problems.append(f"Entrée en double : {name}")
                    continue
                names.add(name)
                if info.is_dir():
                    problems.append(f"Dossier refusé dans le bundle : {name}")
                    continue
                if info.file_size > MAX_IMAGE_BYTES * 2 or info.file_size > MAX_BUNDLE_UNCOMPRESSED:
                    problems.append(f"Entrée trop volumineuse : {name}")
                    continue
                total_size += info.file_size
                if total_size > MAX_BUNDLE_UNCOMPRESSED:
                    problems.append("Taille décompressée du bundle trop importante.")
                    break
            if "manifest.json" not in names:
                problems.append("Manifeste absent.")
            if not problems:
                manifest_raw = archive.read("manifest.json")
                if len(manifest_raw) > MAX_JSON_BYTES:
                    problems.append("Manifeste trop volumineux.")
                else:
                    try:
                        parsed = json.loads(manifest_raw.decode("utf-8"))
                        if not isinstance(parsed, dict):
                            raise ValueError("objet attendu")
                        manifest = parsed
                    except Exception as exc:
                        problems.append(f"Manifeste illisible : {exc}")
            if manifest is not None:
                if manifest.get("format") != "nexus-dnab" or manifest.get("formatVersion") != 1:
                    problems.append("Format ou version de bundle non reconnu.")
                declared_raw = manifest.get("files")
                declared: dict[str, dict] = {}
                if not isinstance(declared_raw, list):
                    problems.append("Liste de fichiers absente du manifeste.")
                else:
                    for row in declared_raw:
                        if not isinstance(row, dict):
                            problems.append("Entrée de manifeste invalide.")
                            continue
                        try:
                            name = safe_bundle_path(str(row.get("path") or ""))
                        except EngineError:
                            problems.append("Chemin de manifeste refusé.")
                            continue
                        if name == "manifest.json" or name in declared:
                            problems.append(f"Entrée de manifeste invalide ou en double : {name}")
                            continue
                        declared[name] = row
                actual = names - {"manifest.json"}
                for name in sorted(set(declared) - actual):
                    problems.append(f"Fichier manquant : {name}")
                for name in sorted(actual - set(declared)):
                    problems.append(f"Fichier non déclaré : {name}")
                for name in sorted(set(declared) & actual):
                    if problems and any(p.startswith(("Taille décompressée", "Entrée trop volumineuse")) for p in problems):
                        continue
                    data = archive.read(name)
                    contents[name] = data
                    row = declared[name]
                    if row.get("bytes") != len(data):
                        problems.append(f"Taille différente : {name}")
                    if str(row.get("sha256") or "") != sha256_bytes(data):
                        problems.append(f"Empreinte différente : {name}")
            if not problems:
                contents["manifest.json"] = archive.read("manifest.json")
    except zipfile.BadZipFile as exc:
        raise EngineError("Bundle illisible : archive ZIP invalide.") from exc
    result = {
        "ok": len(problems) == 0,
        "bundle": str(path),
        "format": manifest.get("format") if manifest else "",
        "formatVersion": manifest.get("formatVersion") if manifest else None,
        "filesChecked": len([name for name in contents if name != "manifest.json"]),
        "problems": problems,
        "manifest": manifest,
    }
    return result, contents


def cmd_verify_bundle(args) -> tuple[dict, int]:
    result, _contents = verify_bundle_file(Path(args.bundle))
    return result, 0 if result["ok"] else 1


def cmd_unbundle(args) -> dict:
    result, contents = verify_bundle_file(Path(args.bundle))
    if not result["ok"]:
        raise EngineError(f"Bundle invalide : {result['problems'][0] if result['problems'] else 'erreur inconnue'}")
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[str] = []
    for name in sorted(contents):
        try:
            safe = safe_bundle_path(name)
        except EngineError as exc:
            raise EngineError(f"Chemin refusé : {name}") from exc
        target = (out_dir / safe).resolve()
        try:
            target.relative_to(out_dir)
        except ValueError as exc:
            raise EngineError(f"Chemin hors du dossier de sortie : {name}") from exc
        if target.exists():
            raise EngineError(f"Fichier déjà présent : {safe}")
        write_bytes_atomic(target, contents[name])
        written.append(safe)
    return {"ok": True, "outputDir": str(out_dir), "files": written}


def cmd_doctor(_args) -> dict:
    report = {
        "ok": True,
        "engine": "design-dna-engine",
        "version": VERSION,
        "python": sys.version.split()[0],
        "components": {},
        "note": "Adaptateur externe optionnel, hors du noyau Electron NEXUS-01.",
    }
    for module in ("PIL", "numpy", "playwright"):
        try:
            loaded = __import__(module)
            version = getattr(loaded, "__version__", "")
            if not version:
                try:
                    from importlib.metadata import version as package_version
                    version = package_version("pillow" if module == "PIL" else module)
                except Exception:
                    version = ""
            report["components"][module] = {"available": True, "version": str(version)}
        except Exception:
            report["components"][module] = {"available": False, "version": ""}
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as playwright:
            executable = playwright.chromium.executable_path
            report["components"]["chromium"] = {
                "available": bool(executable and Path(executable).exists()),
                "path": str(executable or ""),
            }
    except Exception as exc:
        report["components"]["chromium"] = {"available": False, "error": str(exc)[:160]}
    report["ok"] = all(report["components"].get(key, {}).get("available") for key in ("PIL", "numpy", "chromium"))
    return report


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="design_engine.py",
        description="Adaptateur externe optionnel Design DNA (hors NEXUS-01).",
    )
    parser.add_argument("--version", action="version", version=f"design-dna-engine {VERSION}")
    commands = parser.add_subparsers(dest="command", required=True)

    measure = commands.add_parser("measure", help="Mesurer une image et ses couleurs dominantes.")
    measure.add_argument("--image", required=True)
    measure.set_defaults(handler=cmd_measure)

    compare = commands.add_parser("compare", help="Comparer deux images pixel par pixel.")
    compare.add_argument("--a", required=True)
    compare.add_argument("--b", required=True)
    compare.add_argument("--fail-on-diff", action="store_true")
    compare.set_defaults(handler=cmd_compare)

    export_svg = commands.add_parser("export-svg", help="Exporter un modèle JSON en SVG.")
    export_svg.add_argument("--model", required=True)
    export_svg.add_argument("--out", required=True)
    export_svg.add_argument("--asset-root")
    export_svg.set_defaults(handler=cmd_export_svg)

    render = commands.add_parser("render", help="Rendre un modèle en PNG avec Chromium/Playwright.")
    render.add_argument("--model", required=True)
    render.add_argument("--out", required=True)
    render.add_argument("--asset-root")
    render.set_defaults(handler=cmd_render)

    bundle = commands.add_parser("bundle", help="Créer un bundle portable .dnab (ZIP avec empreintes).")
    bundle.add_argument("--model", required=True)
    bundle.add_argument("--out", required=True)
    bundle.add_argument("--passport")
    bundle.add_argument("--assets-dir")
    bundle.set_defaults(handler=cmd_bundle)

    verify = commands.add_parser("verify-bundle", help="Vérifier les empreintes et chemins d’un bundle .dnab.")
    verify.add_argument("--bundle", required=True)
    verify.set_defaults(handler=cmd_verify_bundle)

    unbundle = commands.add_parser("unbundle", help="Extraire un bundle .dnab vérifié dans un dossier vide.")
    unbundle.add_argument("--bundle", required=True)
    unbundle.add_argument("--out", required=True)
    unbundle.set_defaults(handler=cmd_unbundle)

    doctor = commands.add_parser("doctor", help="Vérifier Python, Pillow, numpy, Playwright et Chromium.")
    doctor.set_defaults(handler=cmd_doctor)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        result = args.handler(args)
        code = 0
        if isinstance(result, tuple):
            result, code = result
        if args.command == "compare" and getattr(args, "fail_on_diff", False) and not result.get("pixelsIdentical"):
            code = 1
        json_out(result)
        return code
    except EngineError as exc:
        json_out({"ok": False, "error": str(exc)})
        return 2
    except Exception as exc:  # erreur inattendue : message court, pas de trace secrète
        json_out({"ok": False, "error": f"{type(exc).__name__}: {str(exc)[:300]}"})
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
