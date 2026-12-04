import type { Attachment, Conversation, ConversationSummary, DiffusionStatus, GeneratedImage, ImageParams, OllamaStatus } from './types';

/** Fired whenever the server says the session is missing or expired. */
export const UNAUTHORIZED = 'roo:unauthorized';

export interface AuthState {
  authenticated: boolean;
  required: boolean;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body ? { 'content-type': 'application/json', ...init.headers } : init?.headers,
  });
  if (res.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED));
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `${res.status} ${res.statusText}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export interface SendBody {
  content: string;
  model: string;
  think: boolean;
  attachments?: Attachment[];
  mode?: 'image';
  image?: ImageParams;
}

export const api = {
  session: () => request<AuthState>('/api/auth/session'),
  login: (password: string) => request<AuthState>('/api/auth/login', { method: 'POST', body: JSON.stringify({ password }) }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  status: () => request<OllamaStatus>('/api/status'),
  conversations: () => request<ConversationSummary[]>('/api/conversations'),
  conversation: (id: string) => request<Conversation>(`/api/conversations/${encodeURIComponent(id)}`),
  create: (body: SendBody) => request<Conversation>('/api/conversations', { method: 'POST', body: JSON.stringify(body) }),
  send: (id: string, body: SendBody) =>
    request<Conversation>(`/api/conversations/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify(body) }),
  stop: (id: string) => request<{ stopped: boolean }>(`/api/conversations/${encodeURIComponent(id)}/stop`, { method: 'POST' }),
  rename: (id: string, title: string) =>
    request<ConversationSummary>(`/api/conversations/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ title }) }),
  remove: (id: string) => request<void>(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  streamUrl: (id: string) => `/api/conversations/${encodeURIComponent(id)}/stream`,
  upload: (blob: Blob) =>
    request<Pick<Attachment, 'id' | 'kind' | 'mime' | 'size'>>('/api/attachments', {
      method: 'POST',
      body: blob,
      headers: { 'content-type': blob.type || 'application/octet-stream' },
    }),
  attachmentUrl: (id: string) => `/api/attachments/${encodeURIComponent(id)}`,
  imageStatus: () => request<DiffusionStatus>('/api/images/status'),
  images: () => request<GeneratedImage[]>('/api/images'),
  removeImage: (id: string) => request<void>(`/api/images/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  imageUrl: (id: string) => `/api/images/${encodeURIComponent(id)}/file`,
};
