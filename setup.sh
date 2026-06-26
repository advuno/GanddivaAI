#!/usr/bin/env bash
# GandivaAI Setup Script
# Run once before first launch

set -e
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}╔══════════════════════════════════════╗${NC}"
echo -e "${GREEN}║     GandivaAI Setup                  ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════╝${NC}"

# Check Node.js
if ! command -v node &> /dev/null; then
  echo "❌ Node.js is required. Install from https://nodejs.org"
  exit 1
fi
echo "✅ Node.js $(node --version)"

# Check Python (for faster-whisper)
if command -v python3 &> /dev/null; then
  echo "✅ Python $(python3 --version)"
  echo "📦 Installing faster-whisper..."
  pip3 install faster-whisper --quiet || pip install faster-whisper --quiet || echo -e "${YELLOW}⚠ faster-whisper install failed — ASR will fall back to API providers${NC}"
else
  echo -e "${YELLOW}⚠ Python not found — faster-whisper unavailable. Install Deepgram/AssemblyAI key in .env for cloud ASR${NC}"
fi

# Install server deps
echo ""
echo "📦 Installing server dependencies..."
cd "$(dirname "$0")/server"
npm install
echo "✅ Server dependencies installed"

# Install client deps
echo ""
echo "📦 Installing client dependencies..."
cd ../client
npm install
echo "✅ Client dependencies installed"

echo ""
echo -e "${GREEN}✅ Setup complete!${NC}"
echo ""
echo "To start GandivaAI:"
echo "  Terminal 1:  cd server && npm run dev"
echo "  Terminal 2:  cd client && npm run electron:dev"
echo ""
echo "Or use the dev script: ./dev.sh"
