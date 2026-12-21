#!/usr/bin/env python3
"""Adaptateur local optionnel MarkItDown pour NEXUS-01.

Lit un fichier local et écrit du Markdown sur la sortie standard.
Plugins désactivés. Aucun client LLM, aucun service cloud, aucune URI réseau.
"""
import argparse
import importlib.metadata
import json
import sys
from pathlib import Path

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

ALLOWED_EXTENSIONS = {
    ".pdf", ".docx", ".pptx", ".xlsx", ".xls", ".msg", ".epub",
    ".html", ".htm", ".csv", ".json", ".xml", ".zip",
    ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".gif", ".webp",
}


def load_engine():
    try:
        from markitdown import MarkItDown
    except Exception as exc:  # pragma: no cover - dépend de l'installation locale
        return None, exc
    return MarkItDown, None


def doctor():
    engine, error = load_engine()
    if engine is None:
        print(json.dumps({"ok": False, "error": str(error)}, ensure_ascii=False))
        return 2
    try:
        version = importlib.metadata.version("markitdown")
    except Exception:
        version = "inconnue"
    print(json.dumps({"ok": True, "version": version, "python": sys.version.split()[0]}, ensure_ascii=False))
    return 0


def convert(file_value, max_chars):
    target = Path(file_value).expanduser().resolve()
    if not target.is_file():
        print("Fichier introuvable.", file=sys.stderr)
        return 2
    if target.suffix.lower() not in ALLOWED_EXTENSIONS:
        print(f"Format non pris en charge par MarkItDown : {target.suffix or 'sans extension'}.", file=sys.stderr)
        return 2
    engine, error = load_engine()
    if engine is None:
        print(f"MarkItDown indisponible : {error}", file=sys.stderr)
        return 2
    try:
        converter = engine(enable_plugins=False)
        result = converter.convert_local(str(target))
        text = (getattr(result, "markdown", "") or "").replace("\r\n", "\n").replace("\r", "\n").strip()
        limit = max(1000, min(300000, int(max_chars)))
        if len(text) > limit:
            text = text[:limit]
        if text:
            sys.stdout.write(text)
            sys.stdout.write("\n")
        return 0
    except Exception as exc:  # pragma: no cover - dépend des fichiers réels
        print(f"Conversion MarkItDown impossible : {exc}", file=sys.stderr)
        return 1


def main():
    parser = argparse.ArgumentParser(description="Adaptateur local MarkItDown pour NEXUS-01")
    parser.add_argument("file", nargs="?")
    parser.add_argument("--doctor", action="store_true")
    parser.add_argument("--max-chars", type=int, default=300000)
    args = parser.parse_args()
    if args.doctor:
        return doctor()
    if not args.file:
        print("Fichier manquant.", file=sys.stderr)
        return 2
    return convert(args.file, args.max_chars)


if __name__ == "__main__":
    sys.exit(main())
