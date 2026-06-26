/**
 * Stealth module for GandivaAI
 * 
 * Uses setContentProtection(true) for macOS/Windows baseline.
 * On Windows: additionally uses SetWindowDisplayAffinity via koffi FFI 
 *   for WDA_EXCLUDEFROMCAPTURE (Win10 2004+) — completely invisible.
 * On Linux: setContentProtection is a no-op. We rely on the window 
 *   being on a separate workspace not shared by the user.
 * 
 * Must be re-applied on every show/focus/restore event.
 */
import { BrowserWindow } from 'electron';

const WDA_NONE = 0x00000000;
const WDA_MONITOR = 0x00000001;
const WDA_EXCLUDEFROMCAPTURE = 0x00000011;

let cachedSetAffinity: ((hwnd: number, affinity: number) => number) | null = null;
let koffiChecked = false;

function getSetWindowDisplayAffinity() {
  if (koffiChecked) return cachedSetAffinity;
  koffiChecked = true;

  if (process.platform !== 'win32') return null;

  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    cachedSetAffinity = user32.func(
      'int __stdcall SetWindowDisplayAffinity(intptr hwnd, uint32 dwAffinity)'
    );
    return cachedSetAffinity;
  } catch {
    console.warn('[Stealth] koffi not available — using Electron fallback');
    return null;
  }
}

function readHWND(buf: Buffer): number {
  if (process.arch === 'x64' || process.arch === 'arm64') {
    return Number(buf.readBigUInt64LE(0));
  }
  return buf.readUInt32LE(0);
}

export function applyStealthMode(win: BrowserWindow): void {
  // Electron built-in: macOS NSWindowSharingType.none / Windows WDA_MONITOR
  win.setContentProtection(true);

  if (process.platform !== 'win32') return;

  const SetAffinity = getSetWindowDisplayAffinity();
  if (!SetAffinity) return;

  try {
    const hwnd = readHWND(win.getNativeWindowHandle());

    // Try strongest: WDA_EXCLUDEFROMCAPTURE (Win10 2004+)
    let ok = SetAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE);
    if (ok) {
      console.log('[Stealth] ✅ WDA_EXCLUDEFROMCAPTURE — fully invisible');
      return;
    }

    // Fallback: WDA_MONITOR
    ok = SetAffinity(hwnd, WDA_MONITOR);
    if (ok) {
      console.log('[Stealth] ⚠️ WDA_MONITOR — standard stealth');
    }
  } catch (err) {
    console.warn('[Stealth] FFI error:', err);
  }
}

/** Re-apply stealth on show/focus/restore events (affinity can be lost) */
export function enforceStealthOnWindow(win: BrowserWindow): void {
  win.on('show', () => applyStealthMode(win));
  win.on('focus', () => applyStealthMode(win));
  win.on('restore', () => applyStealthMode(win));
}
