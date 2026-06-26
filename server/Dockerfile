# ─────────────────────────────────────────────────────────────
#  GandivaAI Server — Dockerfile
#  Works identically on Windows, macOS, and Linux.
#
#  Usage:
#    docker compose up
#
#  The model is downloaded once into a named volume (whisper-cache)
#  so restarts are instant.
# ─────────────────────────────────────────────────────────────

# Node 22 on Debian Bookworm — node:sqlite built-in requires Node 22+
FROM node:22-bookworm-slim

# ── System dependencies ───────────────────────────────────────
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 \
      python3-pip \
      python3-venv \
      wget \
      curl \
      ca-certificates \
   && rm -rf /var/lib/apt/lists/*

# Make `python3` available as `python` (fixes Windows-style `python` calls)
RUN ln -sf /usr/bin/python3 /usr/bin/python

# ── Unbuffered output — logs and wget progress show in real time ──────────────
ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
ENV NODE_NO_WARNINGS=1

# Use dot-style wget progress (works with Docker log capture — bar-style uses \r which Docker swallows)
RUN echo "progress = dot:mega" > /root/.wgetrc

# ── Python dependencies ────────────────────────────────────────
# Install faster-whisper globally so the sidecar can import it
RUN pip3 install --no-cache-dir --break-system-packages faster-whisper

# ── App setup ─────────────────────────────────────────────────
WORKDIR /app

# Copy package files first for layer caching
COPY server/package*.json ./

# Install Node dependencies
RUN npm install

# Copy server source
COPY server/ .

# ── Ports & Volumes ───────────────────────────────────────────
EXPOSE 3737

# Persist Whisper model cache between restarts (avoids re-downloading)
VOLUME ["/root/.cache/faster-whisper", "/app/data"]

# ── Start ─────────────────────────────────────────────────────
CMD ["npm", "run", "dev"]
