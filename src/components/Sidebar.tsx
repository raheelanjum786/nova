import React, { useState } from 'react';
import { Plus, MessageSquare, Trash2, Edit2, Check, X, Settings as SettingsIcon } from 'lucide-react';
import { Chat } from '../utils/db';

interface SidebarProps {
  chats: Chat[];
  activeChatId: string | null;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  onDeleteChat: (id: string) => void;
  onRenameChat: (id: string, newTitle: string) => void;
  onOpenSettings: () => void;
}

export default function Sidebar({
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onRenameChat,
  onOpenSettings
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const handleStartRename = (e: React.MouseEvent, chat: Chat) => {
    e.stopPropagation();
    setEditingId(chat.id);
    setEditTitle(chat.title);
  };

  const handleSaveRename = (chatId: string) => {
    if (editTitle.trim()) {
      onRenameChat(chatId, editTitle.trim());
    }
    setEditingId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent, chatId: string) => {
    if (e.key === 'Enter') {
      handleSaveRename(chatId);
    } else if (e.key === 'Escape') {
      setEditingId(null);
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="app-logo">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="url(#logo-grad)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ filter: 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.4))' }}
          >
            <defs>
              <linearGradient id="logo-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#6366f1" />
              </linearGradient>
            </defs>
            <rect width="16" height="12" x="4" y="8" rx="2" />
            <path d="M12 8V4H8" />
            <path d="M2 14h2" />
            <path d="M20 14h2" />
            <path d="M15 13v2" />
            <path d="M9 13v2" />
          </svg>
          <span>Nova Chat</span>
        </div>
      </div>

      <button className="new-chat-btn" onClick={onNewChat}>
        <Plus size={18} />
        New Conversation
      </button>

      <div className="chat-list">
        {chats.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            No chat history. Start a new one!
          </div>
        ) : (
          chats.map((chat) => (
            <div
              key={chat.id}
              className={`chat-list-item ${chat.id === activeChatId ? 'active' : ''}`}
              onClick={() => onSelectChat(chat.id)}
            >
              <MessageSquare size={16} style={{ flexShrink: 0, marginRight: '0.6rem', opacity: 0.8 }} />
              
              {editingId === chat.id ? (
                <input
                  type="text"
                  className="form-input"
                  style={{
                    padding: '0.15rem 0.4rem',
                    fontSize: '0.85rem',
                    background: 'rgba(0,0,0,0.4)',
                    height: '24px',
                    width: '100%',
                    borderRadius: 'var(--radius-sm)'
                  }}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onBlur={() => handleSaveRename(chat.id)}
                  onKeyDown={(e) => handleKeyDown(e, chat.id)}
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span className="chat-title-text">{chat.title}</span>
              )}

              {editingId !== chat.id && (
                <div className="chat-item-actions">
                  <button 
                    className="chat-action-btn" 
                    onClick={(e) => handleStartRename(e, chat)}
                    title="Rename conversation"
                  >
                    <Edit2 size={12} />
                  </button>
                  <button 
                    className="chat-action-btn delete" 
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteChat(chat.id);
                    }}
                    title="Delete conversation"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="sidebar-footer">
        <button className="settings-trigger" onClick={onOpenSettings}>
          <SettingsIcon size={18} />
          <span>API Settings</span>
        </button>
      </div>
    </aside>
  );
}
