const BASE = 'http://127.0.0.1:3737/api';

async function request<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...opts?.headers },
    ...opts,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? 'Request failed');
  }
  return res.json();
}

// Sessions
export const sessionsApi = {
  start: (body: { job_title?: string; company?: string; resume_id?: string; jd_id?: string }) =>
    request<{ sessionId: string }>('/sessions', { method: 'POST', body: JSON.stringify(body) }),
  end: (id: string) => request<{ ok: boolean }>(`/sessions/${id}/end`, { method: 'PUT' }),
  list: () => request<any[]>('/sessions'),
};

// Resumes
export const resumesApi = {
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return fetch(`${BASE}/resumes/upload`, { method: 'POST', body: form }).then((r) => r.json());
  },
  list: () => request<any[]>('/resumes'),
  delete: (id: string) => request<{ ok: boolean }>(`/resumes/${id}`, { method: 'DELETE' }),
  activate: (id: string) => request<{ ok: boolean }>(`/resumes/${id}/activate`, { method: 'PUT' }),
};

// Answers
export const answersApi = {
  generate: (body: { questionText: string; questionType?: string; sessionId?: string; resumeId?: string; screenCapture?: string }) =>
    request<any>('/answers/generate', { method: 'POST', body: JSON.stringify(body) }),
  coding: (body: { problemText: string; sessionId?: string; resumeId?: string }) =>
    request<any>('/answers/coding', { method: 'POST', body: JSON.stringify(body) }),
};

// Settings
export const settingsApi = {
  get: () => request<any>('/settings'),
  update: (body: Record<string, string>) =>
    request<{ ok: boolean }>('/settings', { method: 'POST', body: JSON.stringify(body) }),
  getModels: () => request<any>('/settings/models'),
};

// Transcript
export const transcriptApi = {
  live: () => request<any[]>('/transcript/live'),
  add: (body: { text: string; speaker?: string; sessionId?: string }) =>
    request<any>('/transcript', { method: 'POST', body: JSON.stringify(body) }),
  clear: () => request<{ ok: boolean }>('/transcript/live', { method: 'DELETE' }),
};
