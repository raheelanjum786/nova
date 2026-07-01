import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, Image as ImageIcon, Code, User, Bot, AlertCircle, Play } from 'lucide-react';
import { Chat, Message } from '../utils/db';
import { ImageCard, getPollinationsUrl } from './ImageGenerator';

interface ChatAreaProps {
  chat: Chat | null;
  activeModel: string;
  loading: boolean;
  onSendMessage: (content: string) => void;
  onTriggerPreview: (code: string, lang: string) => void;
  onTriggerImageMode: () => void;
  onTriggerImageGeneration: (prompt: string) => void;
  apiKeySet: boolean;
}

export default function ChatArea({
  chat,
  activeModel,
  loading,
  onSendMessage,
  onTriggerPreview,
  onTriggerImageMode,
  onTriggerImageGeneration,
  apiKeySet
}: ChatAreaProps) {
  const [input, setInput] = useState('');
  const [imageMode, setImageMode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat?.messages, loading]);

  // Auto-resize textarea height
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  }, [input]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    if (imageMode) {
      onTriggerImageGeneration(input.trim());
      setImageMode(false);
    } else {
      // Check if user manually started with /image
      if (input.trim().startsWith('/image ')) {
        const prompt = input.replace('/image ', '').trim();
        onTriggerImageGeneration(prompt);
      } else {
        onSendMessage(input.trim());
      }
    }
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const selectSuggestion = (text: string, isImage: boolean) => {
    if (isImage) {
      onTriggerImageGeneration(text);
    } else {
      onSendMessage(text);
    }
  };

  // Custom regex markdown parser returning HTML safely
  const renderMessageContent = (text: string) => {
    if (!text) return null;

    // Split text by code blocks (```)
    const parts = text.split(/```/);
    return parts.map((part, index) => {
      // If index is odd, this is a code block
      if (index % 2 === 1) {
        const lines = part.split('\n');
        const lang = lines[0].trim().toLowerCase() || 'code';
        const code = lines.slice(1).join('\n').trim();

        const canPreview = ['html', 'css', 'js', 'javascript', 'jsx', 'ts', 'typescript', 'tsx'].includes(lang);

        return (
          <CodeBlock 
            key={index} 
            code={code} 
            lang={lang} 
            canPreview={canPreview} 
            onPreview={() => onTriggerPreview(code, lang)} 
          />
        );
      }

      // Even index: regular text, check for images inside it
      return parseTextAndImages(part, index);
    });
  };

  // Parses text to extract image tags like [IMAGE: prompt] or markdown pollinations urls
  const parseTextAndImages = (text: string, key: number) => {
    // Matches: ![caption](https://image.pollinations.ai/prompt/...)
    // Or Matches: [IMAGE: prompt description]
    const customImageRegex = /\[IMAGE:\s*([\s\S]*?)\]/gi;
    const mdImageRegex = /!\[(.*?)\]\((https:\/\/image\.pollinations\.ai\/prompt\/([^)]+))\)/gi;

    let match;
    const elements: React.ReactNode[] = [];
    let lastIndex = 0;

    // Check [IMAGE: description]
    const checkCustomImages = () => {
      let index = 0;
      let textSegment = text;
      let customMatch;

      while ((customMatch = customImageRegex.exec(textSegment)) !== null) {
        const prompt = customMatch[1].trim();
        const url = getPollinationsUrl(prompt);

        // Add text before image
        const beforeText = textSegment.substring(lastIndex, customMatch.index);
        if (beforeText) {
          elements.push(<span key={`txt-${key}-${index}`} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(beforeText) }} />);
        }

        // Add ImageCard
        elements.push(
          <div key={`img-${key}-${index}`} style={{ margin: '1rem 0' }}>
            <ImageCard prompt={prompt} url={url} onRegenerate={() => onTriggerImageGeneration(prompt)} />
          </div>
        );

        lastIndex = customImageRegex.lastIndex;
        index++;
      }

      // Add remaining text
      const remainingText = textSegment.substring(lastIndex);
      if (remainingText && elements.length > 0) {
        elements.push(<span key={`txt-${key}-end`} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(remainingText) }} />);
      }
    };

    // Check MD pollinations URLs
    let mdIndex = 0;
    while ((match = mdImageRegex.exec(text)) !== null) {
      const caption = match[1];
      const url = match[2];
      const prompt = decodeURIComponent(match[3]).split('?')[0];

      // Add text before image
      const beforeText = text.substring(lastIndex, match.index);
      if (beforeText) {
        elements.push(<span key={`txt-md-${key}-${mdIndex}`} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(beforeText) }} />);
      }

      // Add ImageCard
      elements.push(
        <div key={`img-md-${key}-${mdIndex}`} style={{ margin: '1rem 0' }}>
          <ImageCard prompt={prompt || caption} url={url} onRegenerate={() => onTriggerImageGeneration(prompt || caption)} />
        </div>
      );

      lastIndex = mdImageRegex.lastIndex;
      mdIndex++;
    }

    if (elements.length > 0) {
      const remaining = text.substring(lastIndex);
      if (remaining) {
        elements.push(<span key={`txt-md-${key}-end`} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(remaining) }} />);
      }
      return <div key={key}>{elements}</div>;
    }

    // Attempt custom image check if no markdown image match
    checkCustomImages();
    if (elements.length > 0) return <div key={key}>{elements}</div>;

    // Plain text block, just parse inline elements like bold and code
    return (
      <div 
        key={key} 
        dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(text) }} 
        style={{ whiteSpace: 'pre-wrap' }}
      />
    );
  };

  // Basic inline formatting: **bold**, `code`, lists, line breaks
  const formatInlineMarkdown = (txt: string) => {
    let escaped = txt
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Code blocks `code`
    escaped = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
    
    // Bold **text**
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    // Bullet points
    escaped = escaped.replace(/^\s*-\s+(.+)$/gm, '• $1');

    return escaped;
  };

  return (
    <div className="chat-main">
      {/* Header */}
      <div className="chat-header">
        <div>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 600 }}>
            {chat ? chat.title : 'New Session'}
          </h2>
        </div>
        <div className="header-model-info">
          <span>Active Model:</span>
          <span className="model-badge">{chat ? chat.model : activeModel}</span>
        </div>
      </div>

      {/* Main timeline */}
      <div className="messages-container">
        {!apiKeySet && (
          <div 
            style={{
              padding: '1rem',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245, 158, 11, 0.05)',
              color: '#f59e0b',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              marginBottom: '1rem'
            }}
          >
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <div>
              <strong>API Key Required:</strong> Please configure your Freemodel.dev API Key by clicking <strong>API Settings</strong> at the bottom of the sidebar to start chatting.
            </div>
          </div>
        )}

        {!chat || chat.messages.length === 0 ? (
          <div className="welcome-container">
            <div className="welcome-logo">
              <Sparkles size={36} color="white" />
            </div>
            <h1 className="welcome-title">What can I build today?</h1>
            <p className="welcome-subtitle">
              Ask me to generate code with a live interactive sandbox, paint creative images, or assist with anything you need.
            </p>

            <div className="suggestions-grid">
              <div 
                className="suggestion-card" 
                onClick={() => selectSuggestion('Create a beautiful glassmorphic music player card in React with Tailwind CSS', false)}
              >
                <div className="suggestion-header">
                  <Code size={14} style={{ color: '#8b5cf6' }} /> Write React Code
                </div>
                <div className="suggestion-desc">Generate an interactive widget with a live sandbox compile preview.</div>
              </div>

              <div 
                className="suggestion-card" 
                onClick={() => selectSuggestion('A cyber cat working on a computer in a dark futuristic room, cinematic lighting', true)}
              >
                <div className="suggestion-header">
                  <ImageIcon size={14} style={{ color: '#6366f1' }} /> Create Images
                </div>
                <div className="suggestion-desc">Render premium AI images instantly using Pollinations AI.</div>
              </div>

              <div 
                className="suggestion-card" 
                onClick={() => selectSuggestion('Explain how JavaScript Promises and Async/Await work under the hood', false)}
              >
                <div className="suggestion-header">
                  <Bot size={14} style={{ color: '#10b981' }} /> Explain Concepts
                </div>
                <div className="suggestion-desc">Break down complex technical terms or design choices.</div>
              </div>

              <div 
                className="suggestion-card" 
                onClick={() => selectSuggestion('Paint a beautiful Japanese street in neon vaporwave style, detailed artwork', true)}
              >
                <div className="suggestion-header">
                  <Sparkles size={14} style={{ color: '#ec4899' }} /> Artistic Prompts
                </div>
                <div className="suggestion-desc">Create highly detailed artistic and abstract images.</div>
              </div>
            </div>
          </div>
        ) : (
          chat.messages.map((msg) => {
            if (msg.isImage) {
              return (
                <div key={msg.id} className={`message-wrapper ${msg.role}`}>
                  <div className="avatar">
                    {msg.role === 'user' ? <User size={18} /> : <Bot size={18} />}
                  </div>
                  <div className="message-bubble" style={{ background: 'transparent', border: 'none', padding: 0 }}>
                    <ImageCard 
                      prompt={msg.imagePrompt || ''} 
                      url={msg.imageUrl || ''} 
                      onRegenerate={() => onTriggerImageGeneration(msg.imagePrompt || '')}
                    />
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className={`message-wrapper ${msg.role}`}>
                <div className="avatar">
                  {msg.role === 'user' ? <User size={18} /> : <Bot size={18} />}
                </div>
                <div className="message-bubble">
                  {renderMessageContent(msg.content)}
                </div>
              </div>
            );
          })
        )}

        {loading && (
          <div className="message-wrapper assistant">
            <div className="avatar">
              <Bot size={18} />
            </div>
            <div className="message-bubble" style={{ background: 'transparent', border: 'none' }}>
              <div className="typing-container">
                <div className="typing-dot"></div>
                <div className="typing-dot"></div>
                <div className="typing-dot"></div>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input container */}
      <div className="chat-input-container">
        <form onSubmit={handleSubmit} className="chat-input-form">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={imageMode ? 'Describe the image to generate...' : 'Type a message or code request, start with /image for image maker...'}
            className="chat-textarea"
            disabled={loading}
          />
          <div className="input-actions-bar">
            <div className="input-modes">
              <button
                type="button"
                className={`mode-btn ${!imageMode ? 'active' : ''}`}
                onClick={() => setImageMode(false)}
              >
                <Bot size={12} /> Chat Mode
              </button>
              <button
                type="button"
                className={`mode-btn ${imageMode ? 'active' : ''}`}
                onClick={() => setImageMode(true)}
              >
                <ImageIcon size={12} /> Image Mode
              </button>
              <button
                type="button"
                className="mode-btn"
                onClick={onTriggerImageMode}
                title="View Gallery"
              >
                <Sparkles size={12} /> View Gallery
              </button>
            </div>
            <button
              type="submit"
              className="send-message-btn"
              disabled={loading || !input.trim() || !apiKeySet}
              title="Send Message"
            >
              <Send size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CodeBlockProps {
  code: string;
  lang: string;
  canPreview: boolean;
  onPreview: () => void;
}

function CodeBlock({ code, lang, canPreview, onPreview }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-block-container">
      <div className="code-block-header">
        <span className="code-lang-tag">{lang}</span>
        <div className="code-header-actions">
          <button type="button" className="code-action-btn" onClick={handleCopy}>
            {copied ? <Check size={12} style={{ color: 'var(--success)' }} /> : <Code size={12} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          {canPreview && (
            <button type="button" className="code-action-btn preview-btn" onClick={onPreview}>
              <Play size={12} /> Run Preview
            </button>
          )}
        </div>
      </div>
      <pre className="code-block-content">
        <code>{code}</code>
      </pre>
    </div>
  );
}
