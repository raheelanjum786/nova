export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  isImage?: boolean;
  imagePrompt?: string;
  imageUrl?: string;
  isLoadingImage?: boolean;
}

export interface Chat {
  id: string;
  title: string;
  messages: Message[];
  model: string;
  systemPrompt?: string;
  timestamp: number;
}

export interface Settings {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  systemPrompt: string;
}

export interface GeneratedImage {
  id: string;
  prompt: string;
  url: string;
  timestamp: number;
}

const SETTINGS_KEY = 'nova_chatbot_settings';
const CHATS_KEY = 'nova_chatbot_chats';
const GALLERY_KEY = 'nova_chatbot_gallery';

const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  baseUrl: 'https://api.freemodel.dev/v1',
  defaultModel: 'gpt-5.5', // Defaulting to the ChatGPT 5 lineup as requested
  systemPrompt: 'You are Nova, a helpful AI coding and creative assistant. When asked to write code, provide fully-functional code in markdown codeblocks (specifying language like html, css, js, or jsx). When asked to draw or generate an image, output it in markdown format as: ![image](https://image.pollinations.ai/prompt/{URL_ENCODED_PROMPT}) or write the description clearly and wrap the prompt in [IMAGE: description].'
};

export const db = {
  getSettings(): Settings {
    try {
      const stored = localStorage.getItem(SETTINGS_KEY);
      if (stored) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
      }
    } catch (e) {
      console.error('Error parsing settings', e);
    }
    return DEFAULT_SETTINGS;
  },

  saveSettings(settings: Settings): void {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  },

  getChats(): Chat[] {
    try {
      const stored = localStorage.getItem(CHATS_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.error('Error parsing chats', e);
    }
    return [];
  },

  saveChats(chats: Chat[]): void {
    localStorage.setItem(CHATS_KEY, JSON.stringify(chats));
  },

  getGallery(): GeneratedImage[] {
    try {
      const stored = localStorage.getItem(GALLERY_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.error('Error parsing gallery', e);
    }
    return [];
  },

  addToGallery(image: GeneratedImage): void {
    const gallery = this.getGallery();
    gallery.unshift(image); // Add to the top
    localStorage.setItem(GALLERY_KEY, JSON.stringify(gallery));
  }
};
