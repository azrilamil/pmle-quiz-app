import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildMagicSyncUrl,
  normalizeSyncKey,
} from '../utils/syncCrypto';
import {
  mergeSyncPayloads,
  validateAndSanitizeSyncPayload,
  type SyncPayloadV2,
} from '../utils/progressSync';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncModalProps {
  open: boolean;
  onClose: () => void;
  syncKey: string;
  syncStatus: SyncStatus;
  syncError: string | null;
  currentPayload: SyncPayloadV2;
  onEnableSync: () => void;
  onLinkSyncKey: (normalizedKey: string) => void;
  onDisconnect: () => void;
  onRetrySync: () => void;
  onImportPayload: (merged: SyncPayloadV2) => void;
  onResetAllProgress: () => void;
}

function extractSyncKeyInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hashIdx = trimmed.indexOf('#sync=');
  if (hashIdx !== -1) {
    const fragment = trimmed.slice(hashIdx + '#sync='.length);
    try {
      return normalizeSyncKey(decodeURIComponent(fragment));
    } catch {
      return '';
    }
  }
  return normalizeSyncKey(trimmed);
}

function maskSyncKey(key: string): string {
  const parts = key.split('-');
  if (parts.length !== 6) return 'PMLE-****-****-****-****-****';
  return `${parts[0]}-****-****-****-****-${parts[5]}`;
}

export default function SyncModal({
  open,
  onClose,
  syncKey,
  syncStatus,
  syncError,
  currentPayload,
  onEnableSync,
  onLinkSyncKey,
  onDisconnect,
  onRetrySync,
  onImportPayload,
  onResetAllProgress,
}: SyncModalProps) {
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [copiedState, setCopiedState] = useState<'key' | 'link' | null>(null);
  const [dataMessage, setDataMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = extractSyncKeyInput(linkInput);
    if (!normalized) {
      setLinkError('Invalid sync key format. Enter a PMLE-XXXX-... key or magic sync link.');
      return;
    }
    setLinkError(null);
    setLinkInput('');
    onLinkSyncKey(normalized);
  };

  const handleCopy = async (kind: 'key' | 'link') => {
    if (!syncKey) return;
    try {
      const value = kind === 'key' ? syncKey : buildMagicSyncUrl(syncKey);
      await navigator.clipboard.writeText(value);
      setCopiedState(kind);
      setTimeout(() => setCopiedState((prev) => (prev === kind ? null : prev)), 2000);
    } catch {
      setDataMessage({ type: 'error', text: 'Clipboard access unavailable in this browser.' });
    }
  };

  const handleExport = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `gcp-pmle-prep-backup-${dateStamp}.json`;
    const blob = new Blob([JSON.stringify(currentPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDataMessage({ type: 'success', text: `Exported ${filename}.` });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = validateAndSanitizeSyncPayload(text);
      if (!parsed) {
        setDataMessage({
          type: 'error',
          text: 'Invalid backup file. Please choose a valid GCP PMLE Prep JSON backup.',
        });
        return;
      }
      const merged = mergeSyncPayloads(currentPayload, parsed);
      onImportPayload(merged);
      setDataMessage({ type: 'success', text: 'Backup imported and merged cleanly.' });
    } catch {
      setDataMessage({ type: 'error', text: 'Could not read the selected backup file.' });
    }
  };

  const renderStatusBanner = () => {
    if (syncStatus === 'error' || syncError) {
      return (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            flexWrap: 'wrap',
            padding: '0.65rem 0.85rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--yellow-bg)',
            border: '1px solid var(--yellow)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--yellow)', fontWeight: 600, fontSize: '0.85rem' }}>
            <AlertCircle size={16} />
            <span>{syncError || 'Cloud sync encountered an error. Local changes are safe.'}</span>
          </div>
          <button
            type="button"
            className="brutal-btn"
            onClick={onRetrySync}
            style={{ padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
          >
            <RefreshCw size={14} />
            <span>Retry Sync</span>
          </button>
        </div>
      );
    }

    if (syncStatus === 'offline') {
      return (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.65rem 0.85rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--yellow-bg)',
            border: '1px solid var(--yellow)',
            color: 'var(--yellow)',
            fontWeight: 600,
            fontSize: '0.85rem',
          }}
        >
          <CloudOff size={16} />
          <span>Offline mode. Changes are queued locally and sync automatically when online.</span>
        </div>
      );
    }

    if (syncStatus === 'syncing') {
      return (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.65rem 0.85rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--blue-bg)',
            border: '1px solid var(--blue)',
            color: 'var(--blue)',
            fontWeight: 600,
            fontSize: '0.85rem',
          }}
        >
          <RefreshCw size={16} className="animate-spin" />
          <span>Syncing your progress...</span>
        </div>
      );
    }

    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          padding: '0.65rem 0.85rem',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--green-bg)',
          border: '1px solid var(--green-border)',
          color: 'var(--green)',
          fontWeight: 600,
          fontSize: '0.85rem',
        }}
      >
        <Cloud size={16} />
        <span>Cloud Sync Active. Progress and bookmarks sync automatically.</span>
      </div>
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-modal-title"
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
            paddingBottom: '0.75rem',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Cloud size={20} color="var(--blue)" />
            <h2 id="sync-modal-title" style={{ margin: 0, fontSize: '1.15rem' }}>
              Cloud Sync & Backup
            </h2>
          </div>
          <button
            type="button"
            className="utility-btn"
            onClick={onClose}
            aria-label="Close cloud sync modal"
          >
            <X size={16} />
          </button>
        </div>

        {!syncKey ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Your progress saves automatically in this browser. Enable Cloud Sync with one click to back up and share progress across devices with no account needed.
            </p>

            <button
              type="button"
              className="brutal-btn primary"
              onClick={onEnableSync}
              style={{ width: '100%' }}
            >
              <KeyRound size={16} />
              <span>Enable Cloud Sync (Generate Key)</span>
            </button>

            <form
              onSubmit={handleLinkSubmit}
              style={{
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: '0.9rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem',
              }}
            >
              <label htmlFor="link-sync-key-input" className="section-eyebrow">
                Link an Existing Sync Key
              </label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  id="link-sync-key-input"
                  type="text"
                  className="app-input"
                  placeholder="Paste PMLE-... key or #sync= link"
                  aria-label="Sync key or magic link"
                  value={linkInput}
                  onChange={(e) => {
                    setLinkInput(e.target.value);
                    if (linkError) setLinkError(null);
                  }}
                  style={{ flex: 1, minWidth: '190px' }}
                />
                <button type="submit" className="brutal-btn">
                  <Link2 size={15} />
                  <span>Link Key</span>
                </button>
              </div>
              {linkError && (
                <div role="alert" style={{ color: 'var(--red)', fontSize: '0.82rem', fontWeight: 600 }}>
                  {linkError}
                </div>
              )}
            </form>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            {renderStatusBanner()}

            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <span className="section-eyebrow">YOUR SYNC KEY</span>
                <button
                  type="button"
                  className="utility-btn"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Hide sync key' : 'Show sync key'}
                >
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{showKey ? 'Hide' : 'Show'}</span>
                </button>
              </div>

              <code
                className="mono-text"
                style={{
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  wordBreak: 'break-all',
                  color: 'var(--text-color)',
                }}
              >
                {showKey ? syncKey : maskSyncKey(syncKey)}
              </code>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="brutal-btn"
                  onClick={() => void handleCopy('key')}
                  style={{ flex: 1 }}
                >
                  {copiedState === 'key' ? <Check size={15} color="var(--green)" /> : <Copy size={15} />}
                  <span>{copiedState === 'key' ? 'Key Copied' : 'Copy Key'}</span>
                </button>
                <button
                  type="button"
                  className="brutal-btn primary"
                  onClick={() => void handleCopy('link')}
                  style={{ flex: 1 }}
                >
                  {copiedState === 'link' ? <Check size={15} /> : <Link2 size={15} />}
                  <span>{copiedState === 'link' ? 'Link Copied' : 'Copy Magic Sync Link'}</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Disconnecting keeps all local progress in this browser.
              </span>
              <button
                type="button"
                className="brutal-btn ghost"
                onClick={onDisconnect}
              >
                <CloudOff size={15} />
                <span>Disconnect Device</span>
              </button>
            </div>
          </div>
        )}

        {/* Data Management */}
        <div
          style={{
            marginTop: '1.15rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <span className="section-eyebrow">Data Management</span>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="brutal-btn" onClick={handleExport} style={{ flex: 1 }}>
              <Download size={15} />
              <span>Export JSON Backup</span>
            </button>

            <button
              type="button"
              className="brutal-btn"
              onClick={() => fileInputRef.current?.click()}
              style={{ flex: 1 }}
            >
              <Upload size={15} />
              <span>Import JSON Backup</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
              style={{ display: 'none' }}
              aria-label="Import JSON backup file"
            />
          </div>

          {dataMessage && (
            <div
              role={dataMessage.type === 'error' ? 'alert' : 'status'}
              style={{
                fontSize: '0.82rem',
                fontWeight: 600,
                color: dataMessage.type === 'error' ? 'var(--red)' : 'var(--green)',
              }}
            >
              {dataMessage.text}
            </div>
          )}

          {!confirmReset ? (
            <button
              type="button"
              className="brutal-btn ghost"
              onClick={() => setConfirmReset(true)}
              style={{ color: 'var(--red)', borderColor: 'var(--red-bg)' }}
            >
              <Trash2 size={15} />
              <span>Reset All Progress</span>
            </button>
          ) : (
            <div
              style={{
                background: 'var(--red-bg)',
                border: '1px solid var(--red)',
                borderRadius: 'var(--radius-sm)',
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
              }}
            >
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--red)' }}>
                Clear all study progress, bookmarks, mock history, and target exam date in this browser?
              </span>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="brutal-btn ghost"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="brutal-btn danger"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetAllProgress();
                    setDataMessage({ type: 'success', text: 'All local progress reset.' });
                  }}
                >
                  Confirm Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
