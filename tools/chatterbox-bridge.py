#!/usr/bin/env python3
"""Pont HTTP local optionnel pour Chatterbox (MIT, resemble-ai/chatterbox).

Le pont écoute uniquement sur 127.0.0.1. Il charge le modèle Chatterbox
paresseusement au premier appel, applique le watermark Perth de Chatterbox et
renvoie un WAV. Il n'est ni embarqué dans NEXUS-01 ni lancé automatiquement.

Exemple :
    python tools/chatterbox-bridge.py --port 8180 --device auto

Dépendances (non incluses) : voir https://github.com/resemble-ai/chatterbox
    pip install chatterbox-tts
"""
from __future__ import annotations

import argparse
import inspect
import io
import json
import os
import sys
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_PORT = 8180
MAX_BODY_BYTES = 64 * 1024
MAX_TEXT_CHARS = 3000
MAX_REFERENCE_BYTES = 10 * 1024 * 1024
MODELS = ("multilingual", "turbo", "nano", "original")
LANGUAGES = (
    "ar", "zh", "da", "nl", "en", "fi", "fr", "de", "el", "he", "hi", "it",
    "ja", "ko", "ms", "no", "pl", "pt", "ru", "es", "sw", "sv", "tr",
)
REFERENCE_EXTENSIONS = (".wav", ".mp3", ".flac", ".ogg", ".m4a")
ENGLISH_ONLY_MODELS = ("turbo", "nano", "original")

_LOCK = threading.RLock()
_MODELS_CACHE: dict[tuple[str, str], object] = {}
_ALLOWED_ROOT = ""
_DEVICE_ARG = "auto"


class BridgeError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def _clean_text(value) -> str:
    if not isinstance(value, str):
        raise BridgeError(400, "INVALID_TEXT", "Texte manquant.")
    text = "".join(ch for ch in value if ch in "\n\t" or ord(ch) >= 32).strip()
    if not text:
        raise BridgeError(400, "INVALID_TEXT", "Texte vide.")
    if len(text) > MAX_TEXT_CHARS:
        raise BridgeError(400, "TEXT_TOO_LONG", f"Texte trop long ({MAX_TEXT_CHARS} caractères maximum).")
    return text


def _clamp_number(value, low: float, high: float, fallback: float) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        number = fallback
    if number != number or number in (float("inf"), float("-inf")):
        number = fallback
    return round(max(low, min(high, number)), 4)


def _normalize_model(value) -> str:
    model = str(value or "multilingual").strip().lower()
    if model not in MODELS:
        raise BridgeError(400, "INVALID_MODEL", "Modèle Chatterbox refusé (multilingual, turbo, nano ou original).")
    return model


def _normalize_language(value, model: str) -> str:
    language = str(value or "fr").strip().lower()
    if language not in LANGUAGES:
        raise BridgeError(400, "INVALID_LANGUAGE", "Langue non prise en charge par Chatterbox Multilingual.")
    if model in ENGLISH_ONLY_MODELS and language != "en":
        raise BridgeError(
            400,
            "LANGUAGE_NOT_SUPPORTED",
            "Les modèles Turbo, Nano et Original sont en anglais. Choisissez Multilingual pour le français.",
        )
    return language


def _reference_path(value) -> str | None:
    if value in (None, ""):
        return None
    if not isinstance(value, str):
        raise BridgeError(400, "INVALID_REFERENCE", "Référence vocale invalide.")
    raw = value.strip()
    if not raw or len(raw) > 600 or "\x00" in raw:
        raise BridgeError(400, "INVALID_REFERENCE", "Référence vocale invalide.")
    if not _ALLOWED_ROOT:
        raise BridgeError(
            403,
            "REFERENCE_NOT_ALLOWED",
            "Référence vocale refusée : démarrez le pont avec --allowed-root pour autoriser un échantillon local.",
        )
    try:
        root = os.path.realpath(_ALLOWED_ROOT)
        candidate = os.path.realpath(raw)
        if os.path.commonpath([root, candidate]) != root:
            raise BridgeError(403, "REFERENCE_OUTSIDE_ROOT", "Référence vocale refusée : fichier hors du dossier autorisé.")
        if not os.path.isfile(candidate):
            raise BridgeError(400, "REFERENCE_MISSING", "Référence vocale introuvable.")
        if not candidate.lower().endswith(REFERENCE_EXTENSIONS):
            raise BridgeError(400, "REFERENCE_FORMAT", "Format de référence refusé (wav, mp3, flac, ogg ou m4a).")
        if os.path.getsize(candidate) > MAX_REFERENCE_BYTES:
            raise BridgeError(400, "REFERENCE_TOO_LARGE", "Référence vocale trop volumineuse (10 Mo maximum).")
        return candidate
    except BridgeError:
        raise
    except Exception:
        raise BridgeError(400, "INVALID_REFERENCE", "Référence vocale invalide.")


def _resolve_device(model: str) -> str:
    requested = str(_DEVICE_ARG or "auto").strip().lower()
    if requested in ("cpu", "cuda", "mps"):
        return requested
    if model == "nano":
        return "cpu"
    try:
        import torch

        if torch.cuda.is_available():
            return "cuda"
        mps = getattr(getattr(torch, "backends", None), "mps", None)
        if mps is not None and callable(getattr(mps, "is_available", None)) and mps.is_available():
            return "mps"
    except Exception:
        pass
    return "cpu"


def _load_model(model: str, device: str):
    key = (model, device)
    if key in _MODELS_CACHE:
        return _MODELS_CACHE[key]
    try:
        if model == "multilingual":
            from chatterbox.mtl_tts import ChatterboxMultilingualTTS

            params = inspect.signature(ChatterboxMultilingualTTS.from_pretrained).parameters
            kwargs = {"device": device}
            if "t3_model" in params:
                kwargs["t3_model"] = "v3"
            instance = ChatterboxMultilingualTTS.from_pretrained(**kwargs)
        elif model in ("turbo", "nano"):
            from chatterbox.tts_turbo import ChatterboxTurboTTS

            params = inspect.signature(ChatterboxTurboTTS.from_pretrained).parameters
            if model == "nano" and "nano" in params:
                instance = ChatterboxTurboTTS.from_pretrained(device=device, nano=True)
            else:
                instance = ChatterboxTurboTTS.from_pretrained(device=device)
        else:
            from chatterbox.tts import ChatterboxTTS

            instance = ChatterboxTTS.from_pretrained(device=device)
    except ImportError as exc:
        raise BridgeError(
            503,
            "CHATTERBOX_NOT_INSTALLED",
            "Chatterbox n'est pas installé dans cet environnement Python (pip install chatterbox-tts).",
        ) from exc
    except Exception as exc:
        raise BridgeError(500, "CHATTERBOX_LOAD_FAILED", f"Chargement du modèle Chatterbox impossible : {str(exc)[:240]}") from exc
    _MODELS_CACHE[key] = instance
    return instance


def _wav_bytes(output, sample_rate: int) -> bytes:
    wav = output.detach().cpu() if hasattr(output, "detach") else output
    if len(wav.shape) == 3:
        wav = wav.squeeze(0)
    # WAV PCM 16 bits standard (mono), compatible avec wave, navigateurs et lecteurs.
    try:
        import numpy as np
        import wave

        array = wav.numpy() if hasattr(wav, "numpy") else np.asarray(wav)
        if array.ndim > 1:
            array = array.reshape(-1, array.shape[-1]).mean(axis=0)
        pcm = (np.clip(array, -1.0, 1.0) * 32767.0).astype("<i2")
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as writer:
            writer.setnchannels(1)
            writer.setsampwidth(2)
            writer.setframerate(sample_rate)
            writer.writeframes(pcm.tobytes())
        return buffer.getvalue()
    except Exception:
        pass
    try:
        import torchaudio

        buffer = io.BytesIO()
        torchaudio.save(buffer, wav, sample_rate, format="wav")
        data = buffer.getvalue()
        if data[:4] == b"RIFF":
            return data
    except Exception:
        pass
    raise BridgeError(500, "AUDIO_ENCODE_FAILED", "Encodage WAV impossible.")


def synthesize(payload: dict):
    if not isinstance(payload, dict):
        raise BridgeError(400, "INVALID_BODY", "Corps JSON invalide.")
    text = _clean_text(payload.get("input"))
    model = _normalize_model(payload.get("model"))
    language = _normalize_language(payload.get("language"), model)
    exaggeration = _clamp_number(payload.get("exaggeration"), 0.0, 1.0, 0.5)
    cfg_weight = _clamp_number(payload.get("cfg_weight"), 0.0, 1.0, 0.5)
    temperature = _clamp_number(payload.get("temperature"), 0.05, 1.5, 0.8)
    reference = _reference_path(payload.get("reference_audio_path"))

    with _LOCK:
        device = _resolve_device(model)
        instance = _load_model(model, device)
        sample_rate = int(getattr(instance, "sr", 24000) or 24000)
        kwargs = {"text": text}
        if reference:
            kwargs["audio_prompt_path"] = reference
        if model == "multilingual":
            kwargs.update(
                language_id=language,
                exaggeration=exaggeration,
                cfg_weight=cfg_weight,
                temperature=temperature,
            )
        elif model in ("turbo", "nano"):
            kwargs.update(temperature=temperature, top_k=1000, top_p=0.95)
        else:
            kwargs.update(exaggeration=exaggeration, cfg_weight=cfg_weight, temperature=temperature)
        try:
            output = instance.generate(**kwargs)
        except Exception as exc:
            raise BridgeError(500, "CHATTERBOX_GENERATE_FAILED", f"Synthèse Chatterbox impossible : {str(exc)[:240]}") from exc
        audio = _wav_bytes(output, sample_rate)

    if not audio.startswith(b"RIFF"):
        raise BridgeError(500, "AUDIO_ENCODE_FAILED", "Le service n'a pas produit de WAV valide.")
    return {
        "audio": audio,
        "model": model,
        "language": language,
        "device": device,
        "sampleRate": sample_rate,
        "bytes": len(audio),
        "watermark": "perth",
    }


def _chatterbox_installed() -> bool:
    try:
        import importlib.util

        return importlib.util.find_spec("chatterbox") is not None
    except Exception:
        return False


def health() -> dict:
    return {
        "ok": True,
        "service": "chatterbox-bridge",
        "version": 1,
        "engine": "chatterbox",
        "watermark": "perth",
        "models": list(MODELS),
        "languages": list(LANGUAGES),
        "englishOnlyModels": list(ENGLISH_ONLY_MODELS),
        "installed": _chatterbox_installed(),
        "device": _DEVICE_ARG,
        "referenceAllowed": bool(_ALLOWED_ROOT),
        "loadedModels": sorted({key[0] for key in _MODELS_CACHE}),
    }


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        return

    def _json(self, status: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            self.wfile.write(body)
        except Exception:
            pass

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            self._json(200, health())
            return
        self._json(404, {"ok": False, "error": {"code": "NOT_FOUND", "message": "Route inconnue. Utilisez GET /health."}})

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path != "/v1/audio/speech":
            self._json(404, {"ok": False, "error": {"code": "NOT_FOUND", "message": "Route inconnue. Utilisez POST /v1/audio/speech."}})
            return
        try:
            content_type = str(self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
            if content_type and content_type != "application/json":
                raise BridgeError(415, "UNSUPPORTED_MEDIA", "Content-Type application/json attendu.")
            try:
                length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                raise BridgeError(400, "INVALID_LENGTH", "Longueur de requête invalide.")
            if length <= 0:
                raise BridgeError(400, "EMPTY_BODY", "Corps JSON manquant.")
            if length > MAX_BODY_BYTES:
                raise BridgeError(413, "BODY_TOO_LARGE", "Corps JSON trop volumineux (64 Ko maximum).")
            raw = self.rfile.read(length)
            try:
                payload = json.loads(raw.decode("utf-8"))
            except Exception:
                raise BridgeError(400, "INVALID_JSON", "JSON invalide.")
            result = synthesize(payload)
            audio = result.pop("audio")
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(audio)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Chatterbox-Watermark", "perth")
            self.send_header("X-Chatterbox-Model", result["model"])
            self.send_header("X-Chatterbox-Language", result["language"])
            self.send_header("X-Chatterbox-Device", result["device"])
            self.end_headers()
            self.wfile.write(audio)
        except BridgeError as exc:
            self._json(exc.status, {"ok": False, "error": {"code": exc.code, "message": exc.message}})
        except Exception as exc:
            traceback.print_exc(file=sys.stderr)
            self._json(500, {"ok": False, "error": {"code": "INTERNAL", "message": f"Erreur interne du pont Chatterbox : {str(exc)[:180]}"}})


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Pont HTTP local Chatterbox pour NEXUS-01 (127.0.0.1 uniquement).")
    parser.add_argument("--host", default="127.0.0.1", help="Adresse d'écoute (127.0.0.1 uniquement).")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help=f"Port local (défaut {DEFAULT_PORT}).")
    parser.add_argument("--device", default="auto", choices=("auto", "cpu", "cuda", "mps"), help="Périphérique PyTorch.")
    parser.add_argument("--allowed-root", default="", help="Dossier autorisé pour les références vocales (optionnel).")
    return parser.parse_args(argv)


def main(argv=None) -> int:
    global _ALLOWED_ROOT, _DEVICE_ARG
    args = parse_args(argv)
    if args.host != "127.0.0.1":
        print("Le pont Chatterbox exige --host 127.0.0.1 (aucune exposition réseau).", file=sys.stderr)
        return 2
    if not (1 <= args.port <= 65535):
        print("Port invalide (1 à 65535).", file=sys.stderr)
        return 2
    _DEVICE_ARG = args.device
    _ALLOWED_ROOT = os.path.realpath(args.allowed_root) if args.allowed_root else ""
    if _ALLOWED_ROOT and not os.path.isdir(_ALLOWED_ROOT):
        print("Dossier --allowed-root introuvable.", file=sys.stderr)
        return 2
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.daemon_threads = True
    print(
        f"Pont Chatterbox prêt sur http://127.0.0.1:{args.port} "
        f"(device={args.device}, watermark=perth, reference={'oui' if _ALLOWED_ROOT else 'non'}).",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Arrêt du pont Chatterbox.", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
