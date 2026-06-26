#!/usr/bin/env python3
"""
GandivaAI — persistent Whisper sidecar server

Protocol (stdin/stdout, newline-delimited JSON):
  Input:  {"id": "req_1", "file": "/tmp/audio.wav"}
  Output: {"id": "req_1", "ok": true,  "text": "hello world"}
       or {"id": "req_1", "ok": false, "text": "", "error": "..."}
  Startup: {"log": "..."} lines, then {"ready": true, "model": "base.en"}
"""
import sys
import os
import json
import signal
from pathlib import Path


def emit(obj: dict):
    print(json.dumps(obj), flush=True)

def log(msg: str):
    emit({"log": msg})

def get_model_path(model_size: str) -> str | None:
    """
    Return the directory containing model.bin, checking both:
    1. Our direct download cache (~/.cache/faster-whisper/<model>/)
    2. HuggingFace hub cache (legacy)
    """
    # 1. Direct download cache (preferred — always complete)
    direct = Path.home() / ".cache" / "faster-whisper" / model_size
    if (direct / "model.bin").exists():
        return str(direct)

    # 2. HF hub cache snapshots
    hub_dir = Path.home() / ".cache" / "huggingface" / "hub" / f"models--Systran--faster-whisper-{model_size}"
    if hub_dir.exists():
        snaps = hub_dir / "snapshots"
        if snaps.exists():
            for snap in snaps.iterdir():
                if (snap / "model.bin").exists():
                    return str(snap)

    return None


def main():
    model_size = sys.argv[1] if len(sys.argv) > 1 else "base.en"
    language   = sys.argv[2] if len(sys.argv) > 2 else "en"

    log(f"Starting Whisper sidecar: {model_size}")

    model_path = get_model_path(model_size)
    if not model_path:
        emit({"startup_error": f"model.bin not found for '{model_size}'. Run the server once to download it."})
        sys.exit(1)

    log(f"Loading model from: {model_path}")

    try:
        from faster_whisper import WhisperModel

        model = WhisperModel(
            model_path,           # pass the directory directly — no HF download
            device="cpu",
            compute_type="int8",
            local_files_only=True,
        )
        log(f"Model ready: {model_size}")
    except Exception as e:
        emit({"startup_error": str(e)})
        sys.exit(1)

    emit({"ready": True, "model": model_size})

    # ── Main loop ─────────────────────────────────────────────────────────────
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue

        req_id = "?"
        try:
            req = json.loads(line)
            req_id = req.get("id", "?")
            audio_file = req.get("file", "")

            if not audio_file or not os.path.exists(audio_file):
                emit({"id": req_id, "ok": False, "text": "", "error": "file not found"})
                continue

            segments, _info = model.transcribe(
                audio_file,
                language=language,
                beam_size=1,
                vad_filter=True,
                word_timestamps=False,
            )

            parts = [s.text.strip() for s in segments if s.text.strip()]
            full_text = " ".join(parts)
            emit({"id": req_id, "ok": True, "text": full_text})

        except Exception as exc:
            emit({"id": req_id, "ok": False, "text": "", "error": str(exc)})


if __name__ == "__main__":
    try:
        signal.signal(signal.SIGPIPE, signal.SIG_DFL)
    except AttributeError:
        pass
    main()
