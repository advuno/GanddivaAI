#!/usr/bin/env python3
"""
One-time Whisper model downloader.
Downloads directly from HuggingFace CDN (no auth, full speed, no rate limit).
Falls back to huggingface_hub if wget/curl unavailable.
"""
import sys
import os
import subprocess
from pathlib import Path

# All files needed for faster-whisper base.en
MODEL_FILES = {
    "base.en": [
        "config.json",
        "model.bin",
        "tokenizer.json",
        "vocabulary.txt",
    ],
    "tiny.en": ["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"],
    "small.en": ["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"],
    "medium.en": ["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"],
    "large-v3": ["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"],
}

def get_model_dir(model_size: str) -> Path:
    """Return the local directory where model files should live."""
    # Store directly in a simple path (not HF cache structure)
    return Path.home() / ".cache" / "faster-whisper" / model_size

def model_is_ready(model_size: str) -> bool:
    """Check model.bin in our cache dir OR the HF hub cache."""
    # Our direct download cache
    direct = get_model_dir(model_size) / "model.bin"
    if direct.exists() and direct.stat().st_size > 1_000_000:
        return True
    # HF hub cache (legacy)
    hub_dir = Path.home() / ".cache" / "huggingface" / "hub" / f"models--Systran--faster-whisper-{model_size}"
    if hub_dir.exists():
        for snap in (hub_dir / "snapshots").glob("*/model.bin"):
            if snap.stat().st_size > 1_000_000:
                return True
    return False

def download_with_wget(url: str, dest: Path) -> bool:
    """Download using wget with progress bar. Returns True on success."""
    try:
        result = subprocess.run(
            ["wget", "-c", "--progress=bar:force", "-O", str(dest), url],
            check=False
        )
        return result.returncode == 0 and dest.exists() and dest.stat().st_size > 1000
    except FileNotFoundError:
        return False

def download_with_curl(url: str, dest: Path) -> bool:
    """Download using curl with progress bar. Returns True on success."""
    try:
        result = subprocess.run(
            ["curl", "-L", "-C", "-", "--progress-bar", "-o", str(dest), url],
            check=False
        )
        return result.returncode == 0 and dest.exists() and dest.stat().st_size > 1000
    except FileNotFoundError:
        return False

def main():
    model_size = sys.argv[1] if len(sys.argv) > 1 else "base.en"

    if model_is_ready(model_size):
        print(f"[Whisper] Model '{model_size}' already cached ✓", flush=True)
        sys.exit(0)

    print(f"", flush=True)
    print(f"╔══════════════════════════════════════════════════════╗", flush=True)
    print(f"║  Downloading Whisper model: {model_size:<25}║", flush=True)
    print(f"║  One-time download via HuggingFace CDN (full speed) ║", flush=True)
    print(f"╚══════════════════════════════════════════════════════╝", flush=True)
    print(f"", flush=True)

    model_dir = get_model_dir(model_size)
    model_dir.mkdir(parents=True, exist_ok=True)

    base_url = f"https://huggingface.co/Systran/faster-whisper-{model_size}/resolve/main"
    files = MODEL_FILES.get(model_size, MODEL_FILES["base.en"])

    all_ok = True
    for filename in files:
        dest = model_dir / filename
        if dest.exists() and dest.stat().st_size > 1000:
            print(f"  ✓ {filename} (cached)", flush=True)
            continue

        url = f"{base_url}/{filename}"
        print(f"\n  ↓ Downloading {filename} ...", flush=True)

        ok = download_with_wget(url, dest) or download_with_curl(url, dest)

        if ok:
            size_mb = dest.stat().st_size / 1_048_576
            print(f"  ✓ {filename} ({size_mb:.1f} MB)", flush=True)
        else:
            print(f"  ✗ Failed: {filename}", flush=True)
            all_ok = False

    if all_ok:
        print(f"\n[Whisper] ✓ All files downloaded to {model_dir}", flush=True)
        # Write the path so asrService can find it
        marker = get_model_dir(model_size) / ".ready"
        marker.write_text(str(model_dir))
        sys.exit(0)
    else:
        print(f"\n[Whisper] ✗ Some files failed. Check your internet connection.", flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
