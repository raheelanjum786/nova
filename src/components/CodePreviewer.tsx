import React, { useState, useEffect, useRef } from 'react';
import { X, Play, Code as CodeIcon, Terminal, Copy, Check, Maximize2, Minimize2, ExternalLink } from 'lucide-react';

interface CodePreviewerProps {
  code: string;
  language: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function CodePreviewer({ code: initialCode, language, isOpen, onClose }: CodePreviewerProps) {
  const [activeTab, setActiveTab] = useState<'code' | 'preview' | 'console'>('preview');
  const [userCode, setUserCode] = useState(initialCode);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<Array<{ type: 'log' | 'error' | 'warn'; text: string }>>([]);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Sync userCode when initialCode changes
  useEffect(() => {
    setUserCode(initialCode);
    setConsoleLogs([]);
    setActiveTab('preview');
  }, [initialCode]);

  // Handle iframe messaging for console interception
  useEffect(() => {
    const handleConsoleMessage = (event: MessageEvent) => {
      if (event.data && event.data.source === 'iframe-console') {
        setConsoleLogs((prev) => [...prev, { type: event.data.type, text: event.data.message }]);
      }
    };
    window.addEventListener('message', handleConsoleMessage);
    return () => window.removeEventListener('message', handleConsoleMessage);
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(userCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text', err);
    }
  };

  const getCleanCodeForReact = (rawCode: string) => {
    // 1. Remove ES imports
    let cleaned = rawCode.replace(/import\s+[\s\S]*?\s+from\s+['"].*?['"];?/g, '');
    
    // 2. Normalize exports
    cleaned = cleaned.replace(/export\s+default\s+function\s+(\w+)/g, 'function $1');
    cleaned = cleaned.replace(/export\s+default\s+(\w+)/g, 'const AppComponent = $1;');
    cleaned = cleaned.replace(/export\s+/g, '');
    
    return cleaned;
  };

  const runPreview = () => {
    if (!iframeRef.current) return;
    setConsoleLogs([]);

    const isReact = 
      language.toLowerCase() === 'jsx' || 
      language.toLowerCase() === 'tsx' || 
      userCode.includes('React') || 
      userCode.includes('useState') ||
      userCode.includes('export default');

    const cleanReactCode = isReact ? getCleanCodeForReact(userCode) : '';

    const srcDoc = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <!-- Add Tailwind CSS CDN -->
        <script src="https://cdn.tailwindcss.com"></script>
        <!-- Add Lucide Icons CDN -->
        <script src="https://unpkg.com/lucide@latest"></script>
        ${
          isReact
            ? `
          <!-- Add React & ReactDOM CDNs -->
          <script src="https://unpkg.com/react@18/umd/react.development.js" crossorigin></script>
          <script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js" crossorigin></script>
          <!-- Add Babel Standalone -->
          <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
          `
            : ''
        }
        <style>
          body {
            margin: 0;
            padding: 1rem;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background-color: #0f172a;
            color: #f8fafc;
          }
          /* Custom Scrollbar inside iframe */
          ::-webkit-scrollbar {
            width: 6px;
            height: 6px;
          }
          ::-webkit-scrollbar-track {
            background: transparent;
          }
          ::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.15);
            border-radius: 3px;
          }
        </style>
        <script>
          // Console Interceptor to forward to parent window
          const originalConsole = {
            log: console.log,
            error: console.error,
            warn: console.warn
          };

          const formatArgs = (args) => {
            return args.map(arg => {
              if (typeof arg === 'object') {
                try { return JSON.stringify(arg, null, 2); } catch (e) { return String(arg); }
              }
              return String(arg);
            }).join(' ');
          };

          window.console.log = (...args) => {
            originalConsole.log(...args);
            window.parent.postMessage({ source: 'iframe-console', type: 'log', message: formatArgs(args) }, '*');
          };

          window.console.error = (...args) => {
            originalConsole.error(...args);
            window.parent.postMessage({ source: 'iframe-console', type: 'error', message: formatArgs(args) }, '*');
          };

          window.console.warn = (...args) => {
            originalConsole.warn(...args);
            window.parent.postMessage({ source: 'iframe-console', type: 'warn', message: formatArgs(args) }, '*');
          };

          window.onerror = (message, source, lineno, colno, error) => {
            window.parent.postMessage({ source: 'iframe-console', type: 'error', message: message + " (Line " + lineno + ")" }, '*');
          };
        </script>
      </head>
      <body>
        <div id="root"></div>

        ${
          isReact
            ? `
          <script type="text/babel">
            // Inject compiled code
            try {
              ${cleanReactCode}

              // Determine component to mount
              let TargetComponent = null;
              if (typeof AppComponent !== 'undefined') {
                TargetComponent = AppComponent;
              } else if (typeof App !== 'undefined') {
                TargetComponent = App;
              } else {
                // Fallback: search window keys for component functions
                const declared = Object.keys(window);
                const candidates = declared.filter(key => {
                  if (key === 'AppComponent' || key === 'App') return false;
                  return /^[A-Z]/.test(key) && typeof window[key] === 'function';
                });
                if (candidates.length > 0) {
                  TargetComponent = window[candidates[candidates.length - 1]];
                }
              }

              if (TargetComponent) {
                const root = ReactDOM.createRoot(document.getElementById('root'));
                root.render(React.createElement(TargetComponent));
                // Initialize Lucide Icons after render
                setTimeout(() => {
                  if (typeof lucide !== 'undefined') {
                    lucide.createIcons();
                  }
                }, 100);
              } else {
                document.getElementById('root').innerHTML = \`
                  <div style="padding: 1.5rem; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; background: rgba(0,0,0,0.2);">
                    <h3 style="color: #f59e0b; margin-top: 0;">Component Mounting Notice</h3>
                    <p style="font-size: 0.9rem; margin-bottom: 0;">Please define a React component like <code>App</code> or export a default component to render.</p>
                  </div>
                \`;
              }
            } catch (err) {
              console.error("React Sandbox Error: " + err.message);
              document.getElementById('root').innerHTML = \`
                <div style="padding: 1.5rem; border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 8px; background: rgba(239, 68, 68, 0.05); color: #fca5a5;">
                  <h3 style="color: #ef4444; margin-top: 0;">Compilation / Runtime Error</h3>
                  <pre style="white-space: pre-wrap; font-family: monospace; font-size: 0.85rem; margin: 0;">\${err.message}</pre>
                </div>
              \`;
            }
          </script>
          `
            : `
          <!-- Plain HTML/JS Injection -->
          <div id="html-container">
            ${userCode}
          </div>
          <script>
            // Initialize Lucide Icons
            if (typeof lucide !== 'undefined') {
              lucide.createIcons();
            }
          </script>
          `
        }
      </body>
      </html>
    `;

    // Write source document directly to iframe
    const iframeDoc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
    if (iframeDoc) {
      iframeDoc.open();
      iframeDoc.write(srcDoc);
      iframeDoc.close();
    }
  };

  // Trigger reload on preview tab select
  useEffect(() => {
    if (activeTab === 'preview' && isOpen) {
      // Small timeout to guarantee iframe ref is mounted
      const timer = setTimeout(runPreview, 100);
      return () => clearTimeout(timer);
    }
  }, [activeTab, userCode, isOpen]);

  const handleOpenNewTab = () => {
    const w = window.open();
    if (w) {
      w.document.write(iframeRef.current?.srcDoc || '');
      w.document.close();
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className={`preview-drawer glass-panel ${isFullscreen ? 'fullscreen-mode' : ''}`}
      style={{
        position: 'fixed',
        right: 0,
        top: 0,
        height: '100vh',
        zIndex: 90,
        boxShadow: '-10px 0 30px rgba(0,0,0,0.5)',
        width: isFullscreen ? '100vw' : 'var(--preview-drawer-width)',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* Header */}
      <div className="preview-drawer-header">
        <div className="preview-tabs">
          <button 
            className={`preview-tab ${activeTab === 'preview' ? 'active' : ''}`}
            onClick={() => setActiveTab('preview')}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Play size={14} /> Live Preview
          </button>
          <button 
            className={`preview-tab ${activeTab === 'code' ? 'active' : ''}`}
            onClick={() => setActiveTab('code')}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <CodeIcon size={14} /> Edit Source
          </button>
          <button 
            className={`preview-tab ${activeTab === 'console' ? 'active' : ''}`}
            onClick={() => setActiveTab('console')}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Terminal size={14} /> Console ({consoleLogs.length})
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button 
            className="code-action-btn" 
            onClick={handleCopy}
            title="Copy source code"
          >
            {copied ? <Check size={14} style={{ color: 'var(--success)' }} /> : <Copy size={14} />}
          </button>
          
          <button 
            className="code-action-btn"
            onClick={handleOpenNewTab}
            title="Open in new window"
          >
            <ExternalLink size={14} />
          </button>

          <button 
            className="code-action-btn" 
            onClick={() => setIsFullscreen(!isFullscreen)}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>

          <button className="close-drawer-btn" onClick={onClose} title="Close drawer">
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Editor & Viewer Content */}
      <div className="preview-drawer-content" style={{ flex: 1, overflow: 'hidden' }}>
        {activeTab === 'code' && (
          <textarea
            className="code-editor-raw"
            value={userCode}
            onChange={(e) => setUserCode(e.target.value)}
            spellCheck={false}
            style={{ border: 'none', outline: 'none', width: '100%', height: '100%', resize: 'none' }}
          />
        )}

        {activeTab === 'preview' && (
          <iframe
            ref={iframeRef}
            className="sandbox-iframe"
            title="Code Preview Sandbox"
            sandbox="allow-scripts allow-modals allow-same-origin"
          />
        )}

        {activeTab === 'console' && (
          <div 
            style={{ 
              height: '100%', 
              background: '#09090b', 
              padding: '1.5rem', 
              overflowY: 'auto',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.85rem'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '0.5rem' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Console logs and error output</span>
              <button 
                className="code-action-btn" 
                style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem' }} 
                onClick={() => setConsoleLogs([])}
              >
                Clear Console
              </button>
            </div>
            {consoleLogs.length === 0 ? (
              <div style={{ color: 'var(--text-muted)' }}>Console is empty.</div>
            ) : (
              consoleLogs.map((log, idx) => (
                <div 
                  key={idx} 
                  style={{ 
                    borderBottom: '1px solid rgba(255,255,255,0.03)', 
                    padding: '0.4rem 0',
                    color: log.type === 'error' ? '#ef4444' : log.type === 'warn' ? '#fbbf24' : '#e4e4e7',
                    whiteSpace: 'pre-wrap',
                    display: 'flex',
                    gap: '0.5rem'
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>[{new Date().toLocaleTimeString()}]</span>
                  <span>{log.text}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
