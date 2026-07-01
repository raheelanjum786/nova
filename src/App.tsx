import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import ChatArea from './components/ChatArea';
import CodePreviewer from './components/CodePreviewer';
import { ImageGalleryDrawer, getPollinationsUrl } from './components/ImageGenerator';
import SettingsModal from './components/SettingsModal';
import { Chat, Message, Settings, GeneratedImage, db } from './utils/db';
import { streamChatCompletion } from './utils/api';

export default function App() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(db.getSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [gallery, setGallery] = useState<GeneratedImage[]>([]);
  const [activePreview, setActivePreview] = useState<{ code: string; language: string } | null>(null);
  const [loading, setLoading] = useState(false);

  // Load initial data on mount
  useEffect(() => {
    const loadedChats = db.getChats();
    setChats(loadedChats);
    setGallery(db.getGallery());

    const lastActiveId = localStorage.getItem('nova_active_chat_id');
    if (lastActiveId && loadedChats.some(c => c.id === lastActiveId)) {
      setActiveChatId(lastActiveId);
    } else if (loadedChats.length > 0) {
      setActiveChatId(loadedChats[0].id);
    }
  }, []);

  const activeChat = chats.find(c => c.id === activeChatId) || null;

  const handleSelectChat = (id: string) => {
    setActiveChatId(id);
    localStorage.setItem('nova_active_chat_id', id);
    setActivePreview(null); // Clear preview when switching chats
  };

  const handleNewChat = (customTitle?: string): string => {
    const newId = `chat-${Date.now()}`;
    const newChat: Chat = {
      id: newId,
      title: customTitle || 'New Conversation',
      messages: [],
      model: settings.defaultModel || 'gpt-5.5',
      systemPrompt: settings.systemPrompt,
      timestamp: Date.now()
    };
    
    const updatedChats = [newChat, ...chats];
    setChats(updatedChats);
    db.saveChats(updatedChats);
    handleSelectChat(newId);
    return newId;
  };

  const handleDeleteChat = (id: string) => {
    const updatedChats = chats.filter(c => c.id !== id);
    setChats(updatedChats);
    db.saveChats(updatedChats);

    if (activeChatId === id) {
      if (updatedChats.length > 0) {
        handleSelectChat(updatedChats[0].id);
      } else {
        setActiveChatId(null);
        localStorage.removeItem('nova_active_chat_id');
      }
      setActivePreview(null);
    }
  };

  const handleRenameChat = (id: string, newTitle: string) => {
    const updatedChats = chats.map(c => {
      if (c.id === id) {
        return { ...c, title: newTitle };
      }
      return c;
    });
    setChats(updatedChats);
    db.saveChats(updatedChats);
  };

  const handleSendMessage = (content: string) => {
    if (!settings.apiKey) {
      setIsSettingsOpen(true);
      return;
    }

    let currentChatId = activeChatId;
    let currentChats = [...chats];

    // Auto-create chat if none active
    if (!currentChatId) {
      // First 5 words as title
      const title = content.split(' ').slice(0, 5).join(' ') + (content.split(' ').length > 5 ? '...' : '');
      currentChatId = handleNewChat(title);
      currentChats = db.getChats();
    }

    const userMessage: Message = {
      id: `msg-user-${Date.now()}`,
      role: 'user',
      content,
      timestamp: Date.now()
    };

    // Update active chat title if it's currently a default template
    let chatToUpdate = currentChats.find(c => c.id === currentChatId)!;
    if (chatToUpdate.messages.length === 0 && chatToUpdate.title === 'New Conversation') {
      const title = content.split(' ').slice(0, 5).join(' ') + (content.split(' ').length > 5 ? '...' : '');
      chatToUpdate.title = title;
    }

    const updatedMessages = [...chatToUpdate.messages, userMessage];
    chatToUpdate.messages = updatedMessages;

    // Save user message to state and localstorage
    const savedChats = currentChats.map(c => c.id === currentChatId ? chatToUpdate : c);
    setChats(savedChats);
    db.saveChats(savedChats);

    setLoading(true);

    // Prepare assistant response placeholder
    const assistantMsgId = `msg-assistant-${Date.now()}`;
    const assistantPlaceholder: Message = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: Date.now()
    };

    chatToUpdate.messages = [...updatedMessages, assistantPlaceholder];
    setChats(currentChats.map(c => c.id === currentChatId ? chatToUpdate : c));

    // Initiate SSE stream call
    streamChatCompletion(
      settings,
      chatToUpdate.model,
      updatedMessages,
      {
        onChunk: (chunk) => {
          setChats(prevChats => {
            return prevChats.map(c => {
              if (c.id === currentChatId) {
                const msgs = c.messages.map(m => {
                  if (m.id === assistantMsgId) {
                    return { ...m, content: m.content + chunk };
                  }
                  return m;
                });
                return { ...c, messages: msgs };
              }
              return c;
            });
          });
        },
        onDone: (fullText) => {
          setLoading(false);
          setChats(prevChats => {
            const finalChats = prevChats.map(c => {
              if (c.id === currentChatId) {
                const msgs = c.messages.map(m => {
                  if (m.id === assistantMsgId) {
                    return { ...m, content: fullText };
                  }
                  return m;
                });
                return { ...c, messages: msgs };
              }
              return c;
            });
            db.saveChats(finalChats);
            return finalChats;
          });
        },
        onError: (err) => {
          setLoading(false);
          setChats(prevChats => {
            const finalChats = prevChats.map(c => {
              if (c.id === currentChatId) {
                const msgs = c.messages.map(m => {
                  if (m.id === assistantMsgId) {
                    return { 
                      ...m, 
                      content: `⚠️ **API Error**: ${err.message}\n\n*Please check your API key, base URL configurations, or network connection.*` 
                    };
                  }
                  return m;
                });
                return { ...c, messages: msgs };
              }
              return c;
            });
            db.saveChats(finalChats);
            return finalChats;
          });
        }
      }
    );
  };

  const handleTriggerImageGeneration = (prompt: string) => {
    let currentChatId = activeChatId;
    let currentChats = [...chats];

    // Create chat if none active
    if (!currentChatId) {
      currentChatId = handleNewChat(`Design: ${prompt.split(' ').slice(0, 3).join(' ')}`);
      currentChats = db.getChats();
    }

    const userMessage: Message = {
      id: `msg-user-img-${Date.now()}`,
      role: 'user',
      content: `Create image: "${prompt}"`,
      timestamp: Date.now()
    };

    const imageUrl = getPollinationsUrl(prompt);
    const assistantMessage: Message = {
      id: `msg-ass-img-${Date.now()}`,
      role: 'assistant',
      content: `Here is the generated image for: "${prompt}"`,
      timestamp: Date.now(),
      isImage: true,
      imagePrompt: prompt,
      imageUrl: imageUrl
    };

    let chatToUpdate = currentChats.find(c => c.id === currentChatId)!;
    
    // Auto rename new conversation
    if (chatToUpdate.messages.length === 0 && chatToUpdate.title === 'New Conversation') {
      chatToUpdate.title = `Image: ${prompt.split(' ').slice(0, 3).join(' ')}...`;
    }

    chatToUpdate.messages = [...chatToUpdate.messages, userMessage, assistantMessage];

    const savedChats = currentChats.map(c => c.id === currentChatId ? chatToUpdate : c);
    setChats(savedChats);
    db.saveChats(savedChats);

    // Save image to gallery
    const galleryItem: GeneratedImage = {
      id: `gallery-img-${Date.now()}`,
      prompt,
      url: imageUrl,
      timestamp: Date.now()
    };
    db.addToGallery(galleryItem);
    setGallery(db.getGallery());
  };

  const handleSettingsSaved = (newSettings: Settings) => {
    setSettings(newSettings);
    // If there is an active chat, make sure it matches the new default model if empty
    if (activeChat && activeChat.messages.length === 0) {
      const updated = chats.map(c => c.id === activeChatId ? { ...c, model: newSettings.defaultModel } : c);
      setChats(updated);
      db.saveChats(updated);
    }
  };

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <Sidebar
        chats={chats}
        activeChatId={activeChatId}
        onSelectChat={handleSelectChat}
        onNewChat={() => handleNewChat()}
        onDeleteChat={handleDeleteChat}
        onRenameChat={handleRenameChat}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Main Conversation Window */}
      <ChatArea
        chat={activeChat}
        activeModel={settings.defaultModel}
        loading={loading}
        onSendMessage={handleSendMessage}
        onTriggerPreview={(code, lang) => setActivePreview({ code, language: lang })}
        onTriggerImageMode={() => setIsGalleryOpen(true)}
        onTriggerImageGeneration={handleTriggerImageGeneration}
        apiKeySet={!!settings.apiKey}
      />

      {/* Slide-out Code Editor & Compiler Sandbox Drawer */}
      <CodePreviewer
        code={activePreview?.code || ''}
        language={activePreview?.language || ''}
        isOpen={!!activePreview}
        onClose={() => setActivePreview(null)}
      />

      {/* Slide-out Image History Gallery Drawer */}
      <ImageGalleryDrawer
        isOpen={isGalleryOpen}
        onClose={() => setIsGalleryOpen(false)}
        gallery={gallery}
        onGenerateImage={(p) => {
          handleTriggerImageGeneration(p);
          setIsGalleryOpen(false); // Close gallery drawer after triggering to see the render live in chat
        }}
      />

      {/* Configuration Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSettingsSaved={handleSettingsSaved}
      />
    </div>
  );
}
