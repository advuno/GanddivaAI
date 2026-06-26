import React, { useEffect, useState } from 'react';
import { settingsApi } from '../../services/api';
import type { Settings, ModelsConfig } from '../../types';

interface Props { onToast: (msg: string, type?: 'success' | 'error') => void; }

export default function SettingsPanel({ onToast }: Props) {
  const [settings, setSettings] = useState<Partial<Settings>>({});
  const [models, setModels] = useState<Partial<ModelsConfig>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([settingsApi.get(), settingsApi.getModels()])
      .then(([s, m]) => { setSettings(s); setModels(m); })
      .catch(() => {});
  }, []);

  const update = (key: keyof Settings, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      if (settings.llmProvider) payload['llm_provider'] = settings.llmProvider;
      if (settings.openRouterModel) payload['openrouter_model'] = settings.openRouterModel;
      if (settings.ollamaModel) payload['ollama_model'] = settings.ollamaModel;
      if (settings.asrProvider) payload['asr_provider'] = settings.asrProvider;
      if (settings.whisperModel) payload['whisper_model'] = settings.whisperModel;
      await settingsApi.update(payload);
      onToast('Settings saved');
    } catch (e: any) {
      onToast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel-body" style={{ padding: '20px', maxWidth: 560 }}>
      <div className="settings-group">
        <div className="settings-group-title">LLM Provider</div>
        <div className="field">
          <label>Provider</label>
          <select value={settings.llmProvider ?? ''} onChange={(e) => update('llmProvider', e.target.value)}>
            {(models.llmProviders ?? []).map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        {settings.llmProvider === 'openrouter' && (
          <div className="field">
            <label>Model</label>
            <select value={settings.openRouterModel ?? ''} onChange={(e) => update('openRouterModel', e.target.value)}>
              {(models.openRouterModels ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        )}
        {settings.llmProvider === 'ollama' && (
          <div className="field">
            <label>Ollama Model</label>
            <input
              type="text"
              value={settings.ollamaModel ?? ''}
              onChange={(e) => update('ollamaModel', e.target.value)}
              placeholder="e.g. llama3.2"
            />
          </div>
        )}
      </div>

      <div className="settings-group">
        <div className="settings-group-title">Speech Recognition (ASR)</div>
        <div className="field">
          <label>Provider</label>
          <select value={settings.asrProvider ?? ''} onChange={(e) => update('asrProvider', e.target.value)}>
            {(models.asrProviders ?? []).map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        {settings.asrProvider === 'whisper' && (
          <div className="field">
            <label>Whisper Model Size</label>
            <select value={settings.whisperModel ?? ''} onChange={(e) => update('whisperModel', e.target.value)}>
              {(models.whisperModels ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="settings-group" style={{ background: 'var(--amber-dim)', borderColor: 'var(--amber)' }}>
        <div className="settings-group-title" style={{ color: 'var(--amber)' }}>Stealth Mode — Active</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          The overlay window is invisible to screen capture tools on <strong>macOS</strong> and <strong>Windows</strong>
          via <code>setContentProtection(true)</code>.<br />
          Toggle overlay: <kbd>Ctrl+Shift+G</kbd> · Bring main window: <kbd>Ctrl+Shift+M</kbd>
        </p>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
          On Linux (X11), use a workspace that is not being shared for best stealth.
        </p>
      </div>

      <button className="btn btn-primary" onClick={save} disabled={saving}>
        {saving ? 'Saving…' : 'Save Settings'}
      </button>
    </div>
  );
}
