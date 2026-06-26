/**
 * Stealth module for GandivaAI
 *
 * Strategy per platform:
 *  - Windows: SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE) via PowerShell P/Invoke.
 *             No native deps required — uses execSync to call a one-liner PowerShell script.
 *             Falls back to WDA_MONITOR via Electron's setContentProtection().
 *  - macOS:   setContentProtection(true) → NSWindowSharingType.none (fully excluded).
 *  - Linux:   No OS-level exclusion — keep on a separate workspace not shared.
 *
 * Must be re-applied on every show/focus/restore event.
 */
import { BrowserWindow } from 'electron';
import { execSync } from 'child_process';

const WDA_EXCLUDEFROMCAPTURE = 0x00000011;

// ── PowerShell P/Invoke helper ────────────────────────────────────────────────
// Calls SetWindowDisplayAffinity from user32.dll without any native Node modules.
function applyWinExcludeFromCapture(hwnd: bigint): boolean {
  try {
    // Inline C# loaded into PowerShell — no compilation, no file on disk
    const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class W {
    [DllImport("user32.dll")] public static extern bool SetWindowDisplayAffinity(IntPtr hwnd, uint dwAffinity);
}
"@
[W]::SetWindowDisplayAffinity([IntPtr]${hwnd}n, 0x11)
`.trim();

    const result = execSync(`powershell -NoProfile -NonInteractive -Command "${psScript.replace(/"/g, '\\"')}"`, {
      timeout: 3000,
      encoding: 'utf8',
    }).trim();

    return result === 'True';
  } catch (err) {
    console.warn('[Stealth] PowerShell P/Invoke failed:', err);
    return false;
  }
}

function getHWND(win: BrowserWindow): bigint {
  const buf = win.getNativeWindowHandle();
  if (process.arch === 'x64' || process.arch === 'arm64') {
    return buf.readBigUInt64LE(0);
  }
  return BigInt(buf.readUInt32LE(0));
}

export function applyStealthMode(win: BrowserWindow): void {
  // Baseline: works perfectly on macOS, partial on Windows (WDA_MONITOR level)
  win.setContentProtection(true);

  if (process.platform !== 'win32') return;

  // Windows: upgrade to WDA_EXCLUDEFROMCAPTURE via PowerShell
  const hwnd = getHWND(win);
  const ok = applyWinExcludeFromCapture(hwnd);

  if (ok) {
    console.log('[Stealth] ✅ WDA_EXCLUDEFROMCAPTURE applied — fully invisible to screen capture');
  } else {
    console.warn('[Stealth] ⚠️  Falling back to WDA_MONITOR (setContentProtection only)');
  }
}

/** Re-apply stealth on show/focus/restore events (affinity can be lost on minimize/restore) */
export function enforceStealthOnWindow(win: BrowserWindow): void {
  win.on('show',    () => applyStealthMode(win));
  win.on('focus',   () => applyStealthMode(win));
  win.on('restore', () => applyStealthMode(win));
}
