import React, { useState } from 'react';
import { Download, ZoomIn, RefreshCw, X, Sparkles, Copy, Check } from 'lucide-react';
import { GeneratedImage, db } from '../utils/db';

export function getPollinationsUrl(prompt: string): string {
  const seed = Math.floor(Math.random() * 1000000);
  const cleanPrompt = encodeURIComponent(prompt.trim());
  return `https://image.pollinations.ai/prompt/${cleanPrompt}?width=1024&height=1024&nologo=true&private=true&enhance=true&seed=${seed}`;
}

interface ImageCardProps {
  prompt: string;
  url: string;
  onRegenerate?: () => void;
}

export function ImageCard({ prompt, url, onRegenerate }: ImageCardProps) {
  const [loading, setLoading] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleDownload = async () => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `nova-image-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (e) {
      // Fallback: open in new tab
      window.open(url, '_blank');
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div className="image-card glass-card">
        <div className="image-card-preview">
          {loading && (
            <div className="image-loading-placeholder">
              <div className="spinner"></div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Rendering image...</span>
            </div>
          )}
          <img
            src={url}
            alt={prompt}
            className={loading ? 'loading' : ''}
            onLoad={() => setLoading(false)}
            style={{ width: '100%', height: '100%', display: 'block' }}
          />
          {!loading && (
            <div className="image-card-overlay">
              <button className="image-overlay-btn" onClick={() => setZoomed(true)} title="Zoom In">
                <ZoomIn size={18} />
              </button>
              <button className="image-overlay-btn" onClick={handleDownload} title="Download to computer">
                <Download size={18} />
              </button>
              {onRegenerate && (
                <button className="image-overlay-btn" onClick={onRegenerate} title="Regenerate Image">
                  <RefreshCw size={18} />
                </button>
              )}
            </div>
          )}
        </div>
        <div className="image-card-info">
          <p className="image-card-prompt" title={prompt}>
            {prompt}
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
            <button 
              className="code-action-btn" 
              style={{ fontSize: '0.7rem', padding: '0.15rem 0.4rem' }}
              onClick={handleCopyLink}
            >
              {copied ? <Check size={10} style={{ color: 'var(--success)' }} /> : <Copy size={10} />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        </div>
      </div>

      {zoomed && (
        <div className="image-zoom-overlay" onClick={() => setZoomed(false)}>
          <div className="image-zoom-container" onClick={(e) => e.stopPropagation()}>
            <img src={url} alt={prompt} />
            <button 
              className="image-overlay-btn" 
              style={{ position: 'absolute', top: '15px', right: '15px' }}
              onClick={() => setZoomed(false)}
            >
              <X size={20} />
            </button>
            <div 
              style={{ 
                position: 'absolute', 
                bottom: '15px', 
                left: '15px', 
                right: '15px', 
                background: 'rgba(0,0,0,0.7)', 
                backdropFilter: 'blur(8px)',
                padding: '0.8rem 1rem', 
                borderRadius: 'var(--radius-md)',
                color: 'white',
                fontSize: '0.9rem',
                border: '1px solid rgba(255,255,255,0.1)'
              }}
            >
              <p style={{ margin: 0 }}>{prompt}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

interface ImageGalleryProps {
  isOpen: boolean;
  onClose: () => void;
  gallery: GeneratedImage[];
  onGenerateImage: (prompt: string) => void;
}

export function ImageGalleryDrawer({ isOpen, onClose, gallery, onGenerateImage }: ImageGalleryProps) {
  const [prompt, setPrompt] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim()) {
      onGenerateImage(prompt.trim());
      setPrompt('');
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="preview-drawer glass-panel"
      style={{
        position: 'fixed',
        right: 0,
        top: 0,
        height: '100vh',
        zIndex: 90,
        boxShadow: '-10px 0 30px rgba(0,0,0,0.5)',
        width: 'var(--preview-drawer-width)',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      <div className="preview-drawer-header">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Sparkles size={18} style={{ color: '#8b5cf6' }} /> Image Creator
        </h3>
        <button className="close-drawer-btn" onClick={onClose}>
          <X size={20} />
        </button>
      </div>

      <div style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            type="text"
            className="form-input"
            style={{ flex: 1 }}
            placeholder="Describe the image you want to generate..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <button type="submit" className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <Sparkles size={14} /> Generate
          </button>
        </form>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '1rem' }}>
        <h4 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
          Generated Images History ({gallery.length})
        </h4>
        {gallery.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Describe an image above or type in chat to start creating.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem' }}>
            {gallery.map((img) => (
              <div 
                key={img.id} 
                className="glass-card" 
                style={{ overflow: 'hidden', cursor: 'pointer' }}
                onClick={() => onGenerateImage(img.prompt)}
              >
                <div style={{ width: '100%', paddingBottom: '100%', position: 'relative', background: '#09090b' }}>
                  <img 
                    src={img.url} 
                    alt={img.prompt} 
                    style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover' }} 
                  />
                </div>
                <div style={{ padding: '0.5rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  <p style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={img.prompt}>
                    {img.prompt}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
