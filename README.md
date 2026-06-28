<div align="center">

# 🏹 GandivaAI

### Real-time AI Interview Assistant — Stealth Mode, Vision-Capable, Privacy-First

[![Node.js](https://img.shields.io/badge/Node.js-22-green?logo=node.js)](https://nodejs.org)
[![Electron](https://img.shields.io/badge/Electron-Latest-blue?logo=electron)](https://electronjs.org)
[![Python](https://img.shields.io/badge/Python-3.10+-yellow?logo=python)](https://python.org)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue?logo=docker)](https://docker.com)
[![License](https://img.shields.io/badge/License-MIT-purple)](LICENSE)

> GandivaAI listens to your interview in real time, reads your screen, references your resume,
> and delivers AI-generated answers — **completely invisible to the interviewer.**

</div>

---

## ✨ What is GandivaAI?

GandivaAI is a **stealth desktop overlay** built with Electron that sits invisibly on your screen during technical interviews. It:

- 🎙 **Listens** to everything said via your microphone (local Whisper or cloud ASR)
- 🖥 **Reads your screen** and understands what's being shown (vision AI)
- 📄 **Knows your resume** and personalizes every answer to your actual experience
- 🤖 **Generates answers** automatically or on demand using 100+ AI models
- 👻 **Stays invisible** — excluded from screen capture at the OS level

---

## 🚀 Quick Start (5 Minutes)

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed
- [Node.js 22+](https://nodejs.org) installed (for the Electron client)
- An [OpenRouter API key](https://openrouter.ai) (free tier available)

### Step 1 — Clone & Configure

```bash
git clone https://github.com/your-username/GandivaAI.git
cd GandivaAI
```

Open `server/.env` and add your OpenRouter key:

```env
OPENROUTER_API_KEY=sk-or-your-key-here
```

### Step 2 — Choose Your Whisper Model

In `server/.env`, pick a model based on your CPU:

```env
# Choose ONE based on your hardware:
WHISPER_MODEL=tiny.en      # ~40 MB  — low-end CPU / fastest
WHISPER_MODEL=base.en      # ~150 MB — mid-range CPU (default)
WHISPER_MODEL=small.en     # ~500 MB — good CPU / best accuracy ← recommended
WHISPER_MODEL=medium.en    # ~1.5 GB — powerful CPU / highest accuracy
```

The model downloads **automatically** on first run. No manual steps needed.

### Step 3 — Start the Server

```bash
# From the root GandivaAI/ folder:
docker compose up
```

The server will:
1. Install Python dependencies
2. Download the Whisper model (first run only — progress shown)
3. Start on `http://localhost:3737`

### Step 4 — Start the Electron App

```bash
cd client
npm install
npm run electron:dev
```

The GandivaAI overlay will appear on your screen. Press `Ctrl+Shift+G` to hide/show it.

### Step 5 — First Time Setup in the App

1. Go to **Resume tab** → upload your resume (PDF/DOCX/TXT)
2. Go to **Settings tab** → select your preferred AI model
3. Go to **Live tab** → click **▶ Start Listening**
4. GandivaAI is now active — speak freely, it handles the rest

---

## 🎯 Features

### 1. 🤖 100+ AI Models via One API Key

Add your [OpenRouter](https://openrouter.ai) key and get instant access to every major model:

| Model | Speed | Quality | Vision |
|-------|-------|---------|--------|
| `openai/gpt-4o` | Fast | Best | ✅ |
| `openai/gpt-4o-mini` | Fastest | Great | ✅ |
| `google/gemini-2.5-flash` | Ultra-fast | Great | ✅ |
| `anthropic/claude-3.5-sonnet` | Fast | Excellent | ✅ |
| `meta-llama/llama-3.3-70b-instruct` | Moderate | Strong | ❌ |

Switch models **live** from the Settings tab — no restart needed. Preference is saved.

> **Offline mode**: Set `LLM_PROVIDER=ollama` in `.env` to use [Ollama](https://ollama.ai) locally. No API key needed, no internet required.

---

### 2. 🎙 Live Interview Mode — Auto & Manual

The core feature. Click **▶ Start Listening** and GandivaAI silently coaches you.

**What happens:**
1. Microphone activates and transcribes speech in real time
2. Questions are automatically detected and classified
3. AI answer is generated — automatically or when you click

**Question types auto-detected:**

| Type | Example | Answer Format |
|------|---------|---------------|
| `TECHNICAL` | "What is the difference between REST and GraphQL?" | Concept → Depth → Examples |
| `BEHAVIORAL` | "Tell me about a challenging project" | STAR method + spoken versions |
| `CODING` | "Implement a binary search" | Approach → Code → Complexity → Edge cases |
| `SYSTEM DESIGN` | "Design a URL shortener" | Requirements → Architecture → API → DB → Scaling |
| `HR` | "Why do you want to join us?" | Concise, positive, resume-aligned |

#### ⚡ Auto Mode (default)
Answer generated the **instant** a question is detected. Zero clicks required. Screen is captured automatically if Screen Share is ON.

#### 🖱 Manual Mode
Transcription runs in the background. Questions are highlighted. You click **Generate Answer** when you're ready — useful when you want to attempt the question yourself first.

Toggle between modes with the **⚡ Auto / Manual** button in the title bar.

#### 🧠 Conversation Memory
AI remembers the **last 3 Q&A pairs** from the current session. Follow-up questions like *"Can you elaborate on that?"* are answered coherently without hallucinating.

---

### 3. 🖥 Screen Share & Analyze Screen

#### Screen Share (Continuous Context)
1. Click **🖥 Screen Share** — a picker shows thumbnails of all open screens/windows
2. Select your interview window (browser, IDE, CoderPad, etc.)
3. Button turns green — **Screen ON ✓**
4. Every AI answer now includes a real-time screenshot of that screen as visual context

The AI can see:
- Coding problems displayed on screen
- Diagrams and architecture diagrams
- Slides and presentation content
- Any on-screen text or UI

#### 🔍 Analyze Screen (On-Demand)
Click **Analyze Screen** at any time — **no microphone needed**:
1. Current screen is captured instantly
2. Vision AI reads and extracts the question/problem
3. Full answer is generated in seconds

Perfect for: HackerRank problems, LeetCode, CoderPad, any on-screen content.

> ⚠️ Vision features require a vision-capable model (GPT-4o, Gemini Flash, Claude Sonnet).

---

### 4. 💻 Coding Interview Tab

Dedicated tab for algorithm problems:

1. Copy problem from LeetCode / HackerRank / CoderPad
2. Paste into the textarea
3. Click **⚡ Solve**

You receive:
- **Approach** — algorithm in plain English
- **Code** — clean, commented implementation
- **Complexity** — Time & Space complexity
- **Edge Cases** — important cases to mention

---

### 5. 📄 Resume Upload — Personalized Answers

Upload your resume so every answer reflects **your** actual experience.

- Supports: PDF, DOCX, DOC, TXT
- Resume is chunked and stored in a **local vector database** (RAG)
- Relevant sections retrieved for each question
- Upload multiple resumes — switch active resume per interview
- All stored locally — never uploaded to any cloud

**Without resume:** Generic answer  
**With resume:** Answer references your actual projects, skills, and achievements

---

### 6. 🎤 Speech Recognition — Your Choice

```env
ASR_PROVIDER=whisper     # Options: whisper | deepgram | assemblyai
```

| Provider | Privacy | Accuracy | Requires |
|----------|---------|----------|----------|
| **Whisper** (local) | 🔒 100% offline | Good → Excellent | Nothing |
| **Deepgram** | Cloud | Industry-leading | API key |
| **AssemblyAI** | Cloud | High | API key |

**Whisper model sizes** (set `WHISPER_MODEL` in `.env`):
```
tiny.en    ~40 MB   Fastest — works on any machine
base.en    ~150 MB  Good balance for low-end CPUs
small.en   ~500 MB  Best balance — recommended for most users
medium.en  ~1.5 GB  Highest accuracy — needs a decent CPU
```

Downloaded once at startup. Model is cached — restarts are instant.

**LLM-based transcript correction** runs automatically after every ASR output — fixes mishearings of technical terms (e.g. "gym knee" → "Gen AI").

---

### 7. 🗄 Local Database — Full Privacy

Everything stored locally using SQLite (Node.js built-in, no install needed):

```env
SQLITE_PATH=./data/gandiva.db     # Sessions, Q&A history, settings
VECTOR_DB_PATH=./data/vectordb    # Resume embeddings (RAG)
UPLOAD_PATH=./data/uploads        # Uploaded resume files
```

Nothing is sent externally except:
- Your chosen LLM API calls (OpenRouter / Ollama)
- Your chosen ASR API calls (Whisper runs locally)

---

### 8. 👻 Stealth Mode

GandivaAI is excluded from screen capture at the **OS level**:

| Platform | Method | Result |
|----------|--------|--------|
| **Windows** | `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` via PowerShell P/Invoke | Fully invisible to Zoom, Meet, Teams |
| **macOS** | `NSWindowSharingType.none` via Electron `setContentProtection` | Excluded from all screen recordings |
| **Linux** | Use a separate virtual workspace not shared with interviewer | Manual workspace management |

**Controls:**
- `Ctrl+Shift+G` — global hotkey to toggle show/hide (works even when hidden)
- System tray icon — right-click for quick controls
- No taskbar / no dock entry
- Opacity: `◑` decrease / `◐` increase (range: 20% → 100%)
- Always stays on top of all other windows

---

### 9. 🐳 Cross-Platform via Docker

```bash
docker compose up   # runs on Windows, macOS, Linux — identical behavior
```

Docker provides:
- Node.js 22 runtime
- Python 3 + `faster-whisper`
- `wget` for model downloads
- All system dependencies pre-installed

| Platform | Native Dev | Docker |
|----------|-----------|--------|
| Linux | ✅ Fully supported | ✅ |
| macOS | ✅ Fully supported | ✅ |
| Windows | ⚠️ Python PATH issues | ✅ Recommended |

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+G` | Toggle show / hide overlay (global) |
| `◑` button | Decrease opacity |
| `◐` button | Increase opacity |
| `⚡ Auto/Manual` | Toggle answer generation mode |

---

## 🗂 Project Structure

```
GandivaAI/
├── client/                        # Electron desktop app
│   ├── electron/
│   │   ├── main.ts                # Window management, IPC, stealth, screen capture
│   │   ├── preload.ts             # Secure renderer ↔ main bridge
│   │   └── stealth.ts             # OS-level screen capture exclusion
│   └── src/
│       ├── main.tsx               # Full UI — Live, Coding, Resume, Settings
│       ├── hooks/
│       │   ├── useAudio.ts        # Mic capture (6s chunks for context)
│       │   └── useWebSocket.ts    # Real-time server connection
│       └── services/api.ts        # HTTP API client
│
├── server/                        # Node.js + TypeScript backend
│   └── src/
│       ├── index.ts               # Startup sequence: DB → settings → Whisper → HTTP
│       ├── ws/wsServer.ts         # WebSocket: audio → ASR → correction → detection
│       ├── services/
│       │   ├── asr/
│       │   │   ├── asrService.ts          # ASR provider abstraction layer
│       │   │   ├── whisper_sidecar.py     # Persistent Whisper process (fast inference)
│       │   │   └── whisper_download.py    # One-time CDN model downloader with progress
│       │   ├── llm/llmService.ts          # OpenRouter / Ollama abstraction
│       │   ├── prompt/promptBuilder.ts    # Context builder (resume + history + screen)
│       │   ├── rag/ragService.ts          # Vector similarity search for resume
│       │   └── questionDetector/          # Question type classification
│       └── controllers/
│           ├── answerController.ts        # /generate + /analyze-screen endpoints
│           └── settingsController.ts      # Runtime settings management
│
├── docker-compose.yml             # One-command cross-platform server setup
├── server/Dockerfile              # Node 22 + Python 3 + faster-whisper image
├── FEATURES.txt                   # Plain-text full feature reference
└── README.md                      # This file
```

---

## ⚙️ Full Configuration Reference

```env
# server/.env

# ── LLM ──────────────────────────────────────────────────────
LLM_PROVIDER=openrouter           # openrouter | ollama
OPENROUTER_API_KEY=sk-or-...
OPENROUTER_MODEL=openai/gpt-4o-mini
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2

# ── ASR ──────────────────────────────────────────────────────
ASR_PROVIDER=whisper              # whisper | deepgram | assemblyai
WHISPER_MODEL=small.en            # tiny.en | base.en | small.en | medium.en
DEEPGRAM_API_KEY=
ASSEMBLYAI_API_KEY=

# ── Storage ───────────────────────────────────────────────────
SQLITE_PATH=./data/gandiva.db
VECTOR_DB_PATH=./data/vectordb
UPLOAD_PATH=./data/uploads

# ── Server ────────────────────────────────────────────────────
PORT=3737
CORS_ORIGIN=http://localhost:5173
```

---

## 🛠 Development — Running Without Docker

```bash
# Terminal 1 — Server
cd server
npm install
npm run dev

# Terminal 2 — Electron Client
cd client
npm install
npm run electron:dev
```

**Requirements for native run:**
- Node.js 22+
- Python 3.10+ with `pip`
- `wget` available in PATH (Linux/macOS: built-in, Windows: install manually)

---

## 🤝 Contributing

Contributions are welcome! Here's how to get started:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make your changes
4. Test with both Docker and native modes
5. Submit a Pull Request

### Good first issues:
- Add support for new ASR providers
- Improve question type detection accuracy
- Add more LLM prompt templates
- Improve Windows native support
- Add keyboard shortcuts for common actions

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

## ⚠️ Disclaimer

GandivaAI is intended as a **learning and preparation tool**. Use it responsibly and in accordance with the terms of service of any platform you use it with. The authors are not responsible for any consequences arising from misuse.

---

<div align="center">

**Built with ❤️ for developers who deserve a fair shot**

[Report Bug](https://github.com/your-username/GandivaAI/issues) · [Request Feature](https://github.com/your-username/GandivaAI/issues) · [Discussions](https://github.com/your-username/GandivaAI/discussions)

</div>
