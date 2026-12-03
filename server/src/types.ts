export type Role = 'user' | 'assistant';

export interface MessageStats {
  evalCount?: number;
  evalDurationMs?: number;
  promptEvalCount?: number;
  totalDurationMs?: number;
}

export type AttachmentKind = 'image' | 'audio';

export interface Attachment {
  /** `<sha256 prefix>.<ext>`, the file name in the attachments directory. */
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

/** What the user asked sd-cli for. A null seed means "pick one at random". */
export interface ImageParams {
  width: number;
  height: number;
  steps: number;
  cfg: number;
  seed: number | null;
  /** Model paths, relative to the models directory. */
  diffusionModel: string;
  llm?: string;
  vae?: string;
}

/** A generated image, stored as `<images>/<id>.png` plus `<id>.json` holding this. */
export interface GeneratedImage extends Omit<ImageParams, 'seed'> {
  id: string;
  prompt: string;
  /** The seed actually used, so the image can be reproduced. */
  seed: number;
  createdAt: string;
  durationMs: number;
  size: number;
  conversationId?: string;
}

export type ImagePhase = 'queued' | 'loading' | 'sampling' | 'decoding';

/** Live state of an image being generated. */
export interface ImageProgress {
  phase: ImagePhase;
  /** Jobs ahead of this one while queued. */
  ahead?: number;
  step?: number;
  steps: number;
  width: number;
  height: number;
  /** Seconds per sampling step, as reported by sd-cli. */
  secondsPerStep?: number;
}

export type ModelFileKind = 'diffusion' | 'llm' | 'vae';

export interface ModelFile {
  /** Relative to the models directory, with forward slashes. */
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

export type MessageMode = 'image';

export interface Message {
  role: Role;
  content: string;
  createdAt: string;
  /** 'image' for an image prompt and its result; absent for chat. */
  mode?: MessageMode;
  image?: GeneratedImage;
  attachments?: Attachment[];
  thinking?: string;
  /** Time spent in the thinking phase, in milliseconds. */
  thinkingMs?: number;
  model?: string;
  think?: boolean;
  stats?: MessageStats;
  error?: string;
  stopped?: boolean;
}

export interface ConversationMeta {
  id: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
}

export interface Conversation extends ConversationMeta {
  messages: Message[];
}

export interface ConversationSummary extends ConversationMeta {
  generating: boolean;
  messageCount: number;
  imageCount: number;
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
  /** Raw output of the `ollama list` command (or an equivalent rendering). */
  command: string;
  output: string;
  source: 'cli' | 'api' | 'none';
  error?: string;
  models: ModelInfo[];
  checkedAt: string;
}
