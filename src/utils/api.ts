import { Message, Settings } from './db';

export async function fetchModels(apiKey: string, baseUrl: string): Promise<string[]> {
  if (!apiKey) return [];
  
  const targetUrl = baseUrl.startsWith('https://api.freemodel.dev')
    ? baseUrl.replace('https://api.freemodel.dev', '/api-proxy')
    : baseUrl;
  
  try {
    const response = await fetch(`${targetUrl}/models`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch models: ${response.statusText}`);
    }

    const data = await response.json();
    if (data && Array.isArray(data.data)) {
      return data.data
        .map((m: { id: string }) => m.id)
        .sort((a: string, b: string) => a.localeCompare(b));
    }
    return [];
  } catch (error) {
    console.error('Error fetching models:', error);
    throw error;
  }
}

interface StreamCallbacks {
  onChunk: (text: string) => void;
  onDone: (fullText: string) => void;
  onError: (error: Error) => void;
}

export async function streamChatCompletion(
  settings: Settings,
  model: string,
  history: Message[],
  callbacks: StreamCallbacks
): Promise<void> {
  const { apiKey, baseUrl, systemPrompt } = settings;

  if (!apiKey) {
    callbacks.onError(new Error('Please set your Freemodel.dev API Key in settings first!'));
    return;
  }

  try {
    const formattedMessages = [
      { role: 'system', content: systemPrompt },
      ...history.map(msg => ({
        role: msg.role,
        content: msg.content
      }))
    ];

    const targetUrl = baseUrl.startsWith('https://api.freemodel.dev')
      ? baseUrl.replace('https://api.freemodel.dev', '/api-proxy')
      : baseUrl;

    const response = await fetch(`${targetUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model || settings.defaultModel,
        messages: formattedMessages,
        stream: true
      })
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`API Error (${response.status}): ${errBody || response.statusText}`);
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder('utf-8');

    if (!reader) {
      throw new Error('Readable stream not supported in this browser.');
    }

    let fullText = '';
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      
      // Save the last line if it's incomplete
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (trimmed === 'data: [DONE]') continue;

        if (trimmed.startsWith('data: ')) {
          try {
            const dataJson = JSON.parse(trimmed.slice(6));
            const chunkText = dataJson.choices?.[0]?.delta?.content || '';
            if (chunkText) {
              fullText += chunkText;
              callbacks.onChunk(chunkText);
            }
          } catch (e) {
            // Ignore parse errors on incomplete lines or weird chunks
          }
        }
      }
    }

    // Flush remaining buffer
    if (buffer && buffer.startsWith('data: ')) {
      try {
        const dataJson = JSON.parse(buffer.slice(6));
        const chunkText = dataJson.choices?.[0]?.delta?.content || '';
        if (chunkText) {
          fullText += chunkText;
          callbacks.onChunk(chunkText);
        }
      } catch (e) {}
    }

    callbacks.onDone(fullText);
  } catch (error: any) {
    callbacks.onError(error instanceof Error ? error : new Error(error?.message || 'Unknown network error. Check API settings/CORS.'));
  }
}
