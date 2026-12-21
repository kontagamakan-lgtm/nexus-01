#!/usr/bin/env python3
"""Wrapper MCP local et en lecture seule pour l’adaptateur Stickman externe.

Serveur stdio JSON-RPC 2.0, une ligne par message, sans dépendance externe.
Il expose seulement doctor et inventory. Aucun rendu, aucune écriture, aucun réseau.
Il n’est pas enregistré automatiquement dans NEXUS-01.
"""
from __future__ import annotations

import json
import sys
from typing import Any

for _stream in (sys.stdin, sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

from stickman_engine import ENGINE, VERSION, EngineError, doctor_report, inventory_report

PROTOCOL_VERSION = "2024-11-05"
TOOLS = [
    {
        "name": "stickman_doctor",
        "description": "Vérifie les prérequis locaux du moteur Stickman externe (Python, Node, FFmpeg, dépôt source, modules). Lecture seule, sans téléchargement.",
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
    {
        "name": "stickman_inventory",
        "description": "Lit les styles A/B et les modèles de miniatures T01 à T20 du dépôt Stickman installé séparément. Lecture seule.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "skill_dir": {
                    "type": "string",
                    "description": "Dossier skills/directing-stickman-videos du dépôt source, optionnel si NEXUS_STICKMAN_SKILL_DIR est défini.",
                },
            },
            "additionalProperties": False,
        },
    },
]
MAX_SKILL_DIR_CHARS = 400


def send(message: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(message, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def text_result(payload: Any, is_error: bool = False) -> dict[str, Any]:
    return {
        "content": [{"type": "text", "text": json.dumps(payload, ensure_ascii=False)}],
        "isError": is_error,
    }


def read_skill_dir(args: Any) -> str | None:
    if not isinstance(args, dict):
        raise EngineError("Arguments invalides.")
    value = args.get("skill_dir")
    if value is None:
        return None
    if not isinstance(value, str):
        raise EngineError("skill_dir doit être un texte.")
    if len(value) > MAX_SKILL_DIR_CHARS or any(char in value for char in ("\x00", "\n", "\r")):
        raise EngineError("skill_dir invalide.")
    return value


def call_tool(name: Any, args: Any) -> dict[str, Any]:
    try:
        if name == "stickman_doctor":
            if isinstance(args, dict) and args:
                raise EngineError("stickman_doctor n’accepte aucun argument.")
            return text_result(doctor_report())
        if name == "stickman_inventory":
            return text_result(inventory_report(read_skill_dir(args)))
        return text_result({"ok": False, "error": f"Outil inconnu : {str(name or '')[:40]}"}, True)
    except EngineError as exc:
        return text_result({"ok": False, "engine": ENGINE, "error": str(exc)}, True)
    except Exception as exc:  # erreur inattendue : message court, sans trace
        return text_result({"ok": False, "engine": ENGINE, "error": f"{type(exc).__name__}: {str(exc)[:200]}"}, True)


def handle(message: dict[str, Any]) -> None:
    method = message.get("method")
    if method == "initialize":
        send(
            {
                "jsonrpc": "2.0",
                "id": message.get("id"),
                "result": {
                    "protocolVersion": PROTOCOL_VERSION,
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": f"nexus-{ENGINE}", "version": VERSION},
                },
            }
        )
        return
    if method == "notifications/initialized":
        return
    if method == "ping":
        if message.get("id") is not None:
            send({"jsonrpc": "2.0", "id": message.get("id"), "result": {}})
        return
    if method == "tools/list":
        send({"jsonrpc": "2.0", "id": message.get("id"), "result": {"tools": TOOLS}})
        return
    if method == "tools/call":
        params = message.get("params") if isinstance(message.get("params"), dict) else {}
        result = call_tool(params.get("name"), params.get("arguments") or {})
        send({"jsonrpc": "2.0", "id": message.get("id"), "result": result})
        return
    if message.get("id") is not None:
        send(
            {
                "jsonrpc": "2.0",
                "id": message.get("id"),
                "error": {"code": -32601, "message": f"méthode inconnue : {str(method or '')[:40]}"},
            }
        )


def main() -> int:
    for line in sys.stdin:
        trimmed = line.strip()
        if not trimmed:
            continue
        try:
            message = json.loads(trimmed)
        except ValueError:
            continue
        if isinstance(message, dict):
            handle(message)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
