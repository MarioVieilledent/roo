export type Role = 'user' | 'assistant';

export interface MessageStats {
  evalCount?: number;
  evalDurationMs?: number;
  promptEvalCount?: number;
  totalDurationMs?: number;
}

export type AttachmentKind = 'image' | 'audio';

/** An image or audio clip stored on the server, served at `/api/attachments/<id>`. */
export interface Attachment {
  id: string;
  kind: AttachmentKind;
  mime: string;
  size: number;
  name?: string;
  width?: number;
  height?: number;
  durationMs?: number;
  /** Normalized peak levels (0–1) used to draw the audio waveform. */
  waveform?: number[];
}

export type Mode = 'chat' | 'image';

/** What is sent to sd-cli. A null seed means random. Model paths are relative to the models directory. */
export interface ImageParams {
  width: number;
  height: number;
  steps: number;
  cfg: number;
  seed: number | null;
  diffusionModel: string;
  llm?: string;
  vae?: string;
}

export interface GeneratedImage extends Omit<ImageParams, 'seed'> {
  id: string;
  prompt: string;
  seed: number;
  createdAt: string;
  durationMs: number;
  size: number;
  conversationId?: string;
}

export type ImagePhase = 'queued' | 'loading' | 'sampling' | 'decoding';

export interface ImageProgress {
  phase: ImagePhase;
  ahead?: number;
  step?: number;
  steps: number;
  width: number;
  height: number;
  secondsPerStep?: number;
}

export type ModelFileKind = 'diffusion' | 'llm' | 'vae';

export interface ModelFile {
  path: string;
  name: string;
  kind: ModelFileKind;
  size: number;
}

export interface DiffusionStatus {
  available: boolean;
  cli: string;
  modelsDir: string;
  error?: string;
  models: ModelFile[];
  defaults: { diffusionModel?: string; llm?: string; vae?: string };
  queue: { active: boolean; waiting: number };
}

export interface Message {
  role: Role;
  content: string;
  createdAt: string;
  mode?: 'image';
  image?: GeneratedImage;
  attachments?: Attachment[];
  thinking?: string;
  thinkingMs?: number;
  model?: string;
  think?: boolean;
  stats?: MessageStats;
  error?: string;
  stopped?: boolean;
}

export interface ConversationSummary {
  id: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
  generating: boolean;
  messageCount: number;
  imageCount: number;
}

export interface Conversation extends Omit<ConversationSummary, 'messageCount'> {
  messages: Message[];
}

export interface ModelInfo {
  name: string;
  id: string;
  size: string;
  sizeBytes?: number;
  modified: string;
  modifiedAt?: string;
  family?: string;
  families?: string[];
  parameterSize?: string;
  quantization?: string;
  format?: string;
  capabilities: string[];
  contextLength?: number;
  loaded: boolean;
}

export interface OllamaStatus {
  running: boolean;
  installed: boolean;
  host: string;
  version?: string;
  command: string;
  output: string;
  source: 'cli' | 'api' | 'none';
  error?: string;
  models: ModelInfo[];
  checkedAt: string;
}

/** The in-flight assistant reply, as streamed from the server. */
export interface LiveReply {
  kind?: 'text' | 'image';
  image?: ImageProgress;
  model: string;
  think: boolean;
  startedAt: string;
  thinking: string;
  content: string;
}
