import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, RefreshCw, Key, Globe, Terminal, Bot } from 'lucide-react';
import { Settings, db } from '../utils/db';
import { fetchModels } from '../utils/api';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsSaved: (settings: Settings) => void;
}

export default function SettingsModal({ isOpen, onClose, onSettingsSaved }: SettingsModalProps) {
  const [settings, setSettings] = useState<Settings>(db.getSettings());
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<string[]>([
    'gpt-5.5',
    'gpt-5.4',
    'gpt-5.4-mini',
    'gpt-5.3-codex',
    'gpt-4o',
    'claude-3-5-sonnet'
  ]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Load models on mount if API Key is present
  useEffect(() => {
    if (settings.apiKey) {
      handleFetchModels(settings.apiKey, settings.baseUrl);
    }
  }, []);

  const handleFetchModels = async (apiKey: string, url: string) => {
    if (!apiKey) return;
    setLoadingModels(true);
    setFetchError(null);
    try {
      const fetched = await fetchModels(apiKey, url);
      if (fetched.length > 0) {
        setModels(fetched);
        // If the current default model is not in the fetched list, select the first one
        if (!fetched.includes(settings.defaultModel)) {
          setSettings(prev => ({ ...prev, defaultModel: fetched[0] }));
        }
      } else {
        setFetchError('No models returned from API.');
      }
    } catch (err: any) {
      setFetchError(err.message || 'Failed to fetch models from server.');
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    db.saveSettings(settings);
    onSettingsSaved(settings);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div 
        className="modal-content glass-panel" 
        onClick={(e) => e.stopPropagation()}
        style={{ border: '1px solid rgba(139, 92, 246, 0.2)' }}
      >
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Bot size={24} style={{ color: '#8b5cf6' }} /> API Configuration
          </h2>
          <button className="close-drawer-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* API Key */}
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Key size={14} /> Freemodel.dev API Key
            </label>
            <div style={{ position: 'relative', display: 'flex', width: '100%' }}>
              <input
                type={showKey ? 'text' : 'password'}
                className="form-input"
                style={{ width: '100%', paddingRight: '2.5rem' }}
                placeholder="Enter your freemodel.dev api key"
                value={settings.apiKey}
                onChange={(e) => setSettings({ ...settings, apiKey: e.target.value })}
                required
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="help-text">Obtain your key from freemodel.dev. It is stored securely in your browser.</p>
          </div>

          {/* Base URL */}
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Globe size={14} /> Base URL
            </label>
            <input
              type="text"
              className="form-input"
              value={settings.baseUrl}
              onChange={(e) => setSettings({ ...settings, baseUrl: e.target.value })}
              placeholder="https://api.freemodel.dev/v1"
              required
            />
          </div>

          {/* Model Selector & Sync */}
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">Default Model</label>
              <button
                type="button"
                onClick={() => handleFetchModels(settings.apiKey, settings.baseUrl)}
                disabled={loadingModels || !settings.apiKey}
                className="code-action-btn"
                style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
              >
                <RefreshCw size={10} className={loadingModels ? 'spin' : ''} />
                {loadingModels ? 'Fetching...' : 'Sync Models'}
              </button>
            </div>
            <select
              className="form-select"
              value={settings.defaultModel}
              onChange={(e) => setSettings({ ...settings, defaultModel: e.target.value })}
            >
              {models.map((model) => (
                <option key={model} value={model} style={{ background: '#09090b', color: '#fff' }}>
                  {model}
                </option>
              ))}
            </select>
            {fetchError && (
              <p className="help-text" style={{ color: 'var(--error)' }}>
                {fetchError}. (Fallback list shown)
              </p>
            )}
          </div>

          {/* System Instructions */}
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Terminal size={14} /> System Instruction Prompt
            </label>
            <textarea
              className="form-input"
              style={{ minHeight: '80px', resize: 'vertical' }}
              value={settings.systemPrompt}
              onChange={(e) => setSettings({ ...settings, systemPrompt: e.target.value })}
              placeholder="System prompt instructions for the AI model..."
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
