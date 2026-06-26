import React, { useEffect, useRef, useState, useCallback } from 'react';
import { resumesApi } from '../../services/api';
import type { Resume } from '../../types';

interface Props {
  activeResumeId: string | null;
  onActivate: (id: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export default function ResumeManager({ activeResumeId, onActivate, onToast }: Props) {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const list = await resumesApi.list().catch(() => []);
    setResumes(list);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const file = files[0];
      const result = await resumesApi.upload(file);
      onToast(`Uploaded "${file.name}" — indexing ${result.chunks} chunks…`);
      await load();
    } catch (e: any) {
      onToast(e.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    await resumesApi.delete(id).catch(() => {});
    onToast('Resume deleted');
    setResumes((prev) => prev.filter((r) => r.id !== id));
  };

  const handleActivate = async (id: string) => {
    await resumesApi.activate(id).catch(() => {});
    onActivate(id);
    setResumes((prev) => prev.map((r) => ({ ...r, is_active: r.id === id ? 1 : 0 })));
    onToast('Resume set as active');
  };

  return (
    <div className="panel-body" style={{ padding: '20px' }}>
      <div
        className={`upload-zone ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
      >
        <div className="upload-icon">{uploading ? '⏳' : '📎'}</div>
        <p>{uploading ? 'Uploading & indexing…' : 'Drop your resume here or click to upload'}</p>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
          Supports PDF, DOCX, DOC, TXT — max 20MB
        </p>
        <input
          ref={inputRef}
          type="file"
          style={{ display: 'none' }}
          accept=".pdf,.docx,.doc,.txt,.md"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {resumes.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📄</div>
          <p>No resumes uploaded yet</p>
        </div>
      ) : (
        resumes.map((r) => (
          <div key={r.id} className={`resume-card ${r.is_active ? 'active' : ''}`}>
            <span className="resume-icon">📄</span>
            <div className="resume-info">
              <div className="resume-name" title={r.filename}>{r.filename}</div>
              <div className="resume-meta">
                {r.is_active ? '✓ Active' : 'Inactive'} · {new Date(r.indexed_at).toLocaleDateString()}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              {!r.is_active && (
                <button className="btn btn-ghost btn-sm" onClick={() => handleActivate(r.id)}>
                  Set Active
                </button>
              )}
              <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r.id)}>
                Delete
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
