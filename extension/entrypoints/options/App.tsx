// entrypoints/options/App.tsx
// Options page — login, settings, excluded domains, API config.

import React, {
  useState,
  useEffect,
  useCallback,
  FormEvent,
  ChangeEvent,
} from 'react';
import browser from 'webextension-polyfill';
import { getSettings, setSettings } from '../../utils/storage';
import { login, logout, ApiError } from '../../utils/api';
import type { ExtensionSettings } from '../../utils/types';

// ---------------------------------------------------------------------------
// Style constants
// ---------------------------------------------------------------------------

const S = {
  card: {
    background: '#1e293b',
    borderRadius: 12,
    padding: '24px 28px',
    marginBottom: 20,
    border: '1px solid #334155',
  } as React.CSSProperties,
  heading: {
    fontSize: 15,
    fontWeight: 700,
    color: '#f1f5f9',
    marginBottom: 16,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  } as React.CSSProperties,
  label: {
    display: 'block',
    fontSize: 12,
    color: '#94a3b8',
    marginBottom: 6,
    fontWeight: 500,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.07em',
  },
  input: {
    width: '100%',
    padding: '10px 14px',
    borderRadius: 8,
    border: '1px solid #334155',
    background: '#0f172a',
    color: '#f1f5f9',
    fontSize: 14,
    outline: 'none',
    marginBottom: 14,
    transition: 'border-color 0.15s',
    fontFamily: 'inherit',
  } as React.CSSProperties,
  textarea: {
    width: '100%',
    padding: '10px 14px',
    borderRadius: 8,
    border: '1px solid #334155',
    background: '#0f172a',
    color: '#f1f5f9',
    fontSize: 13,
    outline: 'none',
    marginBottom: 14,
    resize: 'vertical' as const,
    fontFamily: 'monospace',
    lineHeight: 1.6,
  } as React.CSSProperties,
  select: {
    padding: '10px 14px',
    borderRadius: 8,
    border: '1px solid #334155',
    background: '#0f172a',
    color: '#f1f5f9',
    fontSize: 14,
    outline: 'none',
    fontFamily: 'inherit',
    cursor: 'pointer',
  } as React.CSSProperties,
  btnPrimary: {
    padding: '10px 20px',
    borderRadius: 8,
    border: 'none',
    background: '#00BFA5',
    color: '#0f172a',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'opacity 0.15s',
    fontFamily: 'inherit',
  } as React.CSSProperties,
  btnDanger: {
    padding: '10px 20px',
    borderRadius: 8,
    border: '1px solid #ef4444',
    background: 'transparent',
    color: '#ef4444',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s',
    fontFamily: 'inherit',
  } as React.CSSProperties,
  btnSecondary: {
    padding: '10px 20px',
    borderRadius: 8,
    border: '1px solid #334155',
    background: 'transparent',
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: 500,
    cursor: 'pointer',
    fontFamily: 'inherit',
  } as React.CSSProperties,
  errorBox: {
    padding: '10px 14px',
    borderRadius: 8,
    background: '#7f1d1d30',
    border: '1px solid #ef4444',
    color: '#fca5a5',
    fontSize: 13,
    marginBottom: 14,
  } as React.CSSProperties,
  successBox: {
    padding: '10px 14px',
    borderRadius: 8,
    background: '#065f4630',
    border: '1px solid #34d399',
    color: '#6ee7b7',
    fontSize: 13,
    marginBottom: 14,
  } as React.CSSProperties,
};

// ---------------------------------------------------------------------------
// Auth card
// ---------------------------------------------------------------------------

interface AuthCardProps {
  settings: ExtensionSettings;
  onAuthChange: () => void;
}

function AuthCard({ settings, onAuthChange }: AuthCardProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const isLoggedIn = Boolean(settings.jwt);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const response = await login(email.trim(), password);
      await setSettings({ jwt: response.token.access_token });
      setSuccess('Logged in successfully!');
      setEmail('');
      setPassword('');
      onAuthChange();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Network error — is the API server running?');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      await logout();
      await setSettings({ jwt: null });
      setSuccess('Logged out.');
      onAuthChange();
    } catch {
      await setSettings({ jwt: null });
      setSuccess('Logged out locally.');
      onAuthChange();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={S.card}>
      <div style={S.heading}>
        <span>🔐</span> Account
      </div>

      {error && <div style={S.errorBox}>{error}</div>}
      {success && <div style={S.successBox}>{success}</div>}

      {isLoggedIn ? (
        <div>
          <p style={{ fontSize: 14, color: '#94a3b8', marginBottom: 16 }}>
            You are logged in and syncing is active.
          </p>
          <button
            style={S.btnDanger}
            onClick={() => void handleLogout()}
            disabled={loading}
          >
            {loading ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleLogin(e)}>
          <label style={S.label}>Email</label>
          <input
            style={S.input}
            type="email"
            value={email}
            autoComplete="email"
            placeholder="you@example.com"
            required
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setEmail(e.target.value)
            }
          />
          <label style={S.label}>Password</label>
          <input
            style={S.input}
            type="password"
            value={password}
            autoComplete="current-password"
            placeholder="••••••••"
            required
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setPassword(e.target.value)
            }
          />
          <button
            type="submit"
            style={{ ...S.btnPrimary, opacity: loading ? 0.6 : 1 }}
            disabled={loading}
          >
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sync settings card
// ---------------------------------------------------------------------------

interface SyncCardProps {
  settings: ExtensionSettings;
  onSave: (patch: Partial<ExtensionSettings>) => void;
  saving: boolean;
}

const SYNC_INTERVALS = [
  { label: '30 seconds', value: 30 },
  { label: '1 minute', value: 60 },
  { label: '5 minutes', value: 300 },
];

function SyncCard({ settings, onSave, saving }: SyncCardProps) {
  const [interval, setInterval_] = useState(settings.syncIntervalSeconds);

  useEffect(() => {
    setInterval_(settings.syncIntervalSeconds);
  }, [settings.syncIntervalSeconds]);

  return (
    <div style={S.card}>
      <div style={S.heading}>
        <span>🔄</span> Sync Settings
      </div>
      <label style={S.label}>Sync interval</label>
      <div style={{ marginBottom: 18 }}>
        <select
          style={S.select}
          value={interval}
          onChange={(e: ChangeEvent<HTMLSelectElement>) =>
            setInterval_(Number(e.target.value))
          }
        >
          {SYNC_INTERVALS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <button
        style={{ ...S.btnPrimary, opacity: saving ? 0.6 : 1 }}
        disabled={saving}
        onClick={() => onSave({ syncIntervalSeconds: interval })}
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Excluded domains card
// ---------------------------------------------------------------------------

interface ExcludedDomainsCardProps {
  settings: ExtensionSettings;
  onSave: (patch: Partial<ExtensionSettings>) => void;
  saving: boolean;
}

function ExcludedDomainsCard({
  settings,
  onSave,
  saving,
}: ExcludedDomainsCardProps) {
  const [text, setText] = useState(settings.excludedDomains.join('\n'));

  useEffect(() => {
    setText(settings.excludedDomains.join('\n'));
  }, [settings.excludedDomains]);

  const handleSave = () => {
    const domains = text
      .split('\n')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    onSave({ excludedDomains: domains });
  };

  return (
    <div style={S.card}>
      <div style={S.heading}>
        <span>🚫</span> Excluded Domains
      </div>
      <p style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>
        One domain per line. Time on these sites will not be recorded.
      </p>
      <textarea
        style={{ ...S.textarea, minHeight: 120 }}
        value={text}
        placeholder={'example.com\nmail.google.com\nlocalhost'}
        onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setText(e.target.value)}
      />
      <button
        style={{ ...S.btnPrimary, opacity: saving ? 0.6 : 1 }}
        disabled={saving}
        onClick={handleSave}
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// API config card
// ---------------------------------------------------------------------------

interface ApiCardProps {
  settings: ExtensionSettings;
  onSave: (patch: Partial<ExtensionSettings>) => void;
  saving: boolean;
}

function ApiCard({ settings, onSave, saving }: ApiCardProps) {
  const [apiBase, setApiBase] = useState(settings.apiBase);

  useEffect(() => {
    setApiBase(settings.apiBase);
  }, [settings.apiBase]);

  return (
    <div style={S.card}>
      <div style={S.heading}>
        <span>🌐</span> API Server
      </div>
      <label style={S.label}>Base URL</label>
      <input
        style={S.input}
        type="url"
        value={apiBase}
        placeholder="http://localhost:8000"
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          setApiBase(e.target.value)
        }
      />
      <button
        style={{ ...S.btnPrimary, opacity: saving ? 0.6 : 1 }}
        disabled={saving}
        onClick={() => onSave({ apiBase })}
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function App() {
  const [settings, setSettingsState] = useState<ExtensionSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');

  const loadSettings = useCallback(async () => {
    const s = await getSettings();
    setSettingsState(s);
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (patch: Partial<ExtensionSettings>) => {
    setSaving(true);
    setSaveSuccess('');
    try {
      const updated = await setSettings(patch);
      setSettingsState(updated);
      // Reload alarms in case sync interval changed.
      if ('syncIntervalSeconds' in patch) {
        try {
          await browser.runtime.sendMessage({ type: 'RELOAD_ALARMS' });
        } catch {
          // Background may not be ready.
        }
      }
      setSaveSuccess('Saved!');
      setTimeout(() => setSaveSuccess(''), 2500);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <div style={{ color: '#475569', textAlign: 'center', paddingTop: 40 }}>
        Loading settings…
      </div>
    );
  }

  return (
    <div
      style={{
        fontFamily: "'Inter', system-ui, sans-serif",
        color: '#f8fafc',
        maxWidth: 640,
        margin: '0 auto',
        padding: '0 16px 40px',
      }}
    >
      {/* Page header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          marginBottom: 28,
          paddingTop: 8,
        }}
      >
        <span style={{ fontSize: 28 }}>⏱</span>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#00BFA5' }}>
            TimeSpent
          </div>
          <div style={{ fontSize: 12, color: '#475569' }}>
            Extension Settings
          </div>
        </div>
      </div>

      {/* Global save feedback */}
      {saveSuccess && (
        <div style={{ ...S.successBox, marginBottom: 20 }}>{saveSuccess}</div>
      )}

      <AuthCard settings={settings} onAuthChange={() => void loadSettings()} />

      <SyncCard
        settings={settings}
        onSave={(p) => void handleSave(p)}
        saving={saving}
      />

      <ExcludedDomainsCard
        settings={settings}
        onSave={(p) => void handleSave(p)}
        saving={saving}
      />

      <ApiCard
        settings={settings}
        onSave={(p) => void handleSave(p)}
        saving={saving}
      />

      {/* Device info */}
      <div style={{ ...S.card, background: '#0f172a' }}>
        <div style={S.heading}>
          <span>💻</span> Device
        </div>
        <div style={{ fontSize: 12, color: '#475569', fontFamily: 'monospace' }}>
          Device ID: {settings.deviceId || '(not assigned yet)'}
        </div>
      </div>
    </div>
  );
}
