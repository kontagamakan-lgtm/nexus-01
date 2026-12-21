#!/usr/bin/env python3
"""Adaptateur externe optionnel pour Stickman Video Director.

Outil local, hors Electron et hors noyau NEXUS-01. Il ne télécharge rien, n’installe
rien et n’écrit aucun fichier. Il vérifie les prérequis d’une installation séparée du
dépôt source, lit l’inventaire des styles et des miniatures, et relaie une commande
autorisée au moteur local. Les actes humains (approbation, livraison) sont refusés.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

VERSION = "1.0.0"
ENGINE = "stickman-engine"
MIN_PYTHON = (3, 10)
MIN_NODE_MAJOR = 20
MAX_PATH_CHARS = 400
MAX_ARGS = 40
MAX_ARG_CHARS = 500
DEFAULT_SKILL_DIR = Path.home() / ".nexus-stickman" / "stickman-video-director" / "skills" / "directing-stickman-videos"
REQUIRED_SKILL_FILES = (
    "SKILL.md",
    "scripts/autopilot.mjs",
    "references/thumbnail-templates.json",
)
NODE_MODULES = ("@napi-rs/canvas", "sharp")
UPSTREAM_COMMANDS = {
    "doctor",
    "probe",
    "init",
    "preflight",
    "draft",
    "plan-iteration",
    "review-pack",
    "check-review",
    "captions",
    "validate",
    "preview",
    "render",
    "accept-text",
    "accept-picture",
    "accept-visual",
    "verify-delivery",
    "simulate",
    "caption-check",
    "style-check",
    "workflow",
    "record-art",
    "verify-art",
    "art-brief",
    "test-review",
    "proposal",
    "keyposes",
    "bind-art",
    "prompts",
    "review-preview",
}
HUMAN_ONLY_COMMANDS = {"approve", "deliver"}
STYLE_LINE_RE = re.compile(r"^\|\s*([AB]\d{1,2})\s*\|\s*([^|]+?)\s*\|")


class EngineError(Exception):
    """Erreur d’entrée ou prérequis manquant."""


class RawOutput:
    """Sortie brute d’une commande du moteur local."""

    def __init__(self, code: int, stdout: str, stderr: str) -> None:
        self.code = code
        self.stdout = stdout
        self.stderr = stderr


def clean_path_text(value: Any) -> str:
    text = str(value or "").strip()
    if "\x00" in text or "\n" in text or "\r" in text:
        raise EngineError("Chemin invalide.")
    return text[:MAX_PATH_CHARS]


def resolve_skill_dir(explicit: str | None = None, env: dict[str, str] | None = None) -> tuple[str, Path | None]:
    source = env if env is not None else os.environ
    raw = explicit if explicit is not None else (source.get("NEXUS_STICKMAN_SKILL_DIR") or str(DEFAULT_SKILL_DIR))
    text = clean_path_text(raw)
    if not text:
        return "", None
    candidate = Path(text).expanduser()
    try:
        resolved = candidate.resolve()
    except OSError:
        return text, None
    if resolved.is_dir():
        return text, resolved
    return text, None


def probe_tool(command: str, version_args: list[str] | None = None, env: dict[str, str] | None = None) -> dict[str, Any]:
    found_path = shutil.which(command)
    if not found_path:
        return {"found": False, "path": "", "version": ""}
    info: dict[str, Any] = {"found": True, "path": found_path[:MAX_PATH_CHARS], "version": ""}
    try:
        done = subprocess.run(
            [found_path, *(version_args or ["--version"])],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=10,
            env=env,
        )
        first = (done.stdout or done.stderr or "").strip().splitlines()
        info["version"] = (first[0] if first else "")[:120]
        info["exitCode"] = done.returncode
    except (OSError, subprocess.SubprocessError) as exc:
        info["version"] = f"non vérifié : {type(exc).__name__}"
    return info


def probe_node(env: dict[str, str]) -> dict[str, Any]:
    configured = clean_path_text(env.get("NEXUS_STICKMAN_NODE") or "")
    command = configured or "node"
    info = probe_tool(command, ["--version"], env=env)
    major = 0
    match = re.search(r"v?(\d+)", info.get("version") or "")
    if match:
        major = int(match.group(1))
    info["major"] = major
    info["ok"] = bool(info["found"] and major >= MIN_NODE_MAJOR)
    return info


def probe_python() -> dict[str, Any]:
    current = sys.version_info
    version = f"{current.major}.{current.minor}.{current.micro}"
    return {
        "found": True,
        "path": sys.executable[:MAX_PATH_CHARS],
        "version": version,
        "ok": (current.major, current.minor) >= MIN_PYTHON,
    }


def probe_modules(skill_dir: Path | None, node: dict[str, Any], env: dict[str, str]) -> dict[str, Any]:
    modules = {name: {"found": False, "detail": "non vérifié"} for name in NODE_MODULES}
    if skill_dir is None:
        return {"checked": False, "ok": False, "modules": modules, "detail": "Dossier du moteur introuvable."}
    if not node.get("found"):
        return {"checked": False, "ok": False, "modules": modules, "detail": "Node introuvable."}
    node_bin = node.get("path") or "node"
    script = (
        "const out={};"
        "for (const name of " + json.dumps(list(NODE_MODULES)) + ") {"
        "  try { out[name] = require.resolve(name); } catch { out[name] = ''; }"
        "}"
        "console.log(JSON.stringify(out));"
    )
    try:
        done = subprocess.run(
            [node_bin, "-e", script],
            cwd=str(skill_dir),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            env=env,
        )
        parsed = json.loads((done.stdout or "").strip().splitlines()[-1] if (done.stdout or "").strip() else "{}")
    except (OSError, subprocess.SubprocessError, ValueError, IndexError) as exc:
        return {
            "checked": False,
            "ok": False,
            "modules": modules,
            "detail": f"Vérification impossible : {type(exc).__name__}",
        }
    for name in NODE_MODULES:
        resolved = parsed.get(name) if isinstance(parsed, dict) else ""
        modules[name] = {
            "found": bool(resolved),
            "detail": "présent" if resolved else "absent du dossier du moteur",
        }
    return {
        "checked": True,
        "ok": all(modules[name]["found"] for name in NODE_MODULES),
        "modules": modules,
        "detail": "Modules Node locaux vérifiés sans installation.",
    }


def read_styles(skill_dir: Path | None) -> list[dict[str, str]]:
    if skill_dir is None:
        return []
    file = skill_dir / "references" / "style-selection.md"
    try:
        text = file.read_text(encoding="utf-8")
    except OSError:
        return []
    rows: list[dict[str, str]] = []
    seen: set[str] = set()
    for line in text.splitlines():
        match = STYLE_LINE_RE.match(line)
        if not match:
            continue
        style_id, name = match.group(1), match.group(2).strip()
        if style_id in seen or not name:
            continue
        seen.add(style_id)
        rows.append({"id": style_id, "name": name[:120]})
    return rows[:40]


def read_templates(skill_dir: Path | None) -> list[dict[str, str]]:
    if skill_dir is None:
        return []
    file = skill_dir / "references" / "thumbnail-templates.json"
    try:
        data = json.loads(file.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    if not isinstance(data, list):
        return []
    rows: list[dict[str, str]] = []
    for item in data[:60]:
        if not isinstance(item, dict):
            continue
        ident = str(item.get("id") or "").strip()[:20]
        name = str(item.get("name") or "").strip()[:120]
        if ident:
            rows.append({"id": ident, "name": name})
    return rows


def doctor_report(skill_dir: str | None = None, env: dict[str, str] | None = None) -> dict[str, Any]:
    source = dict(env) if env is not None else dict(os.environ)
    requested, resolved = resolve_skill_dir(skill_dir, source)
    node = probe_node(source)
    python = probe_python()
    ffmpeg = probe_tool("ffmpeg", ["-version"], source)
    ffprobe = probe_tool("ffprobe", ["-version"], source)
    files = {
        rel: bool(resolved is not None and (resolved / rel).is_file())
        for rel in REQUIRED_SKILL_FILES
    }
    styles = read_styles(resolved)
    templates = read_templates(resolved)
    modules = probe_modules(resolved, node, source)
    checks = [
        {"name": "python", "ok": bool(python["ok"]), "detail": python["version"]},
        {"name": "node", "ok": bool(node["ok"]), "detail": node["version"] or "introuvable"},
        {"name": "ffmpeg", "ok": bool(ffmpeg["found"]), "detail": ffmpeg["version"] or "introuvable"},
        {"name": "ffprobe", "ok": bool(ffprobe["found"]), "detail": ffprobe["version"] or "introuvable"},
        {"name": "skill", "ok": resolved is not None, "detail": str(resolved) if resolved else "dossier introuvable"},
        {"name": "autopilot", "ok": files["scripts/autopilot.mjs"], "detail": "scripts/autopilot.mjs" if files["scripts/autopilot.mjs"] else "absent"},
        {"name": "templates", "ok": len(templates) > 0, "detail": f"{len(templates)} modèle(s)"},
        {"name": "node_modules", "ok": bool(modules["ok"]), "detail": modules["detail"]},
    ]
    notes: list[str] = []
    if resolved is None:
        notes.append("Dossier du moteur Stickman introuvable. Définissez NEXUS_STICKMAN_SKILL_DIR vers le dossier skills/directing-stickman-videos du dépôt source installé séparément.")
    if not node["ok"]:
        notes.append("Node 20 ou plus est requis pour le moteur local. Définissez NEXUS_STICKMAN_NODE si besoin.")
    if not modules["ok"]:
        notes.append("Les modules Node locaux @napi-rs/canvas et sharp doivent être installés dans le dossier du moteur, hors NEXUS-01.")
    notes.append("Aucun téléchargement, aucune installation et aucune écriture ne sont effectués par cet adaptateur.")
    return {
        "ok": all(row["ok"] for row in checks),
        "engine": ENGINE,
        "version": VERSION,
        "mode": "local-external",
        "installedInApp": False,
        "downloadsPerformed": False,
        "skillDir": str(resolved) if resolved else "",
        "requestedSkillDir": requested,
        "components": {
            "python": python,
            "node": node,
            "ffmpeg": ffmpeg,
            "ffprobe": ffprobe,
        },
        "skill": {
            "found": resolved is not None,
            "files": files,
            "styles": len(styles),
            "templates": len(templates),
        },
        "nodeModules": modules,
        "checks": checks,
        "notes": notes,
    }


def inventory_report(skill_dir: str | None = None, env: dict[str, str] | None = None) -> dict[str, Any]:
    source = dict(env) if env is not None else dict(os.environ)
    _, resolved = resolve_skill_dir(skill_dir, source)
    if resolved is None:
        raise EngineError("Dossier du moteur Stickman introuvable. Définissez NEXUS_STICKMAN_SKILL_DIR.")
    styles = read_styles(resolved)
    templates = read_templates(resolved)
    if not styles and not templates:
        raise EngineError("Références du moteur Stickman illisibles : style-selection.md et thumbnail-templates.json sont absents.")
    return {
        "ok": True,
        "engine": ENGINE,
        "version": VERSION,
        "skillDir": str(resolved),
        "readOnly": True,
        "styles": styles,
        "thumbnails": templates,
        "counts": {"styles": len(styles), "thumbnails": len(templates)},
    }


def run_upstream(args: list[str], skill_dir: str | None = None, env: dict[str, str] | None = None) -> RawOutput:
    source = dict(env) if env is not None else dict(os.environ)
    _, resolved = resolve_skill_dir(skill_dir, source)
    if resolved is None:
        raise EngineError("Dossier du moteur Stickman introuvable. Définissez NEXUS_STICKMAN_SKILL_DIR.")
    autopilot = resolved / "scripts" / "autopilot.mjs"
    if not autopilot.is_file():
        raise EngineError("scripts/autopilot.mjs est absent du dossier du moteur.")
    if not args:
        raise EngineError("Arguments du moteur absents. Exemple : run -- doctor")
    if len(args) > MAX_ARGS:
        raise EngineError(f"Trop d’arguments (maximum {MAX_ARGS}).")
    cleaned: list[str] = []
    for value in args:
        text = str(value)
        if len(text) > MAX_ARG_CHARS or any(char in text for char in ("\x00", "\n", "\r")):
            raise EngineError("Argument du moteur invalide.")
        cleaned.append(text)
    while cleaned and cleaned[0] == "--":
        cleaned.pop(0)
    if not cleaned:
        raise EngineError("Arguments du moteur absents. Exemple : run -- doctor")
    command = cleaned[0]
    if command in HUMAN_ONLY_COMMANDS:
        raise EngineError(f"Commande réservée à un acte humain : {command}. Lancez-la directement dans le moteur externe après accord explicite.")
    if command not in UPSTREAM_COMMANDS:
        raise EngineError(f"Commande moteur non autorisée : {command[:40]}.")
    node = probe_node(source)
    if not node["found"]:
        raise EngineError("Node est introuvable. Définissez NEXUS_STICKMAN_NODE.")
    try:
        done = subprocess.run(
            [node["path"] or "node", str(autopilot), *cleaned],
            cwd=str(resolved),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            env=source,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        raise EngineError(f"Exécution du moteur impossible : {type(exc).__name__}") from exc
    return RawOutput(done.returncode, done.stdout or "", done.stderr or "")


def json_out(payload: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog=ENGINE,
        description="Adaptateur externe optionnel pour Stickman Video Director (hors NEXUS-01).",
    )
    parser.add_argument("--version", action="version", version=f"{ENGINE} {VERSION}")
    commands = parser.add_subparsers(dest="command", required=True)

    doctor = commands.add_parser("doctor", help="Vérifier Python, Node, FFmpeg, FFprobe, le dossier du moteur et les modules locaux.")
    doctor.add_argument("--skill-dir")

    inventory = commands.add_parser("inventory", help="Lire les styles et les modèles de miniatures du dépôt source.")
    inventory.add_argument("--skill-dir")

    run = commands.add_parser("run", help="Relaire une commande autorisée au moteur local (hors approbation et livraison).")
    run.add_argument("--skill-dir")
    run.add_argument("args", nargs=argparse.REMAINDER)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if args.command == "doctor":
            json_out(doctor_report(args.skill_dir))
            return 0
        if args.command == "inventory":
            json_out(inventory_report(args.skill_dir))
            return 0
        if args.command == "run":
            result = run_upstream(list(args.args or []), args.skill_dir)
            if result.stdout:
                sys.stdout.write(result.stdout)
                if not result.stdout.endswith("\n"):
                    sys.stdout.write("\n")
            if result.stderr:
                sys.stderr.write(result.stderr)
            return result.code
        raise EngineError("Commande inconnue.")
    except EngineError as exc:
        json_out({"ok": False, "engine": ENGINE, "error": str(exc)})
        return 2
    except Exception as exc:  # erreur inattendue : message court, sans trace
        json_out({"ok": False, "engine": ENGINE, "error": f"{type(exc).__name__}: {str(exc)[:300]}"})
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
