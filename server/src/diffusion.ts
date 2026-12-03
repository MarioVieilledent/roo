import { spawn, type ChildProcess } from 'node:child_process';
import { constants } from 'node:fs';
import { access, readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { ImageStore } from './images.js';
import type { DiffusionStatus, GeneratedImage, ImageParams, ImageProgress, ModelFile, ModelFileKind } from './types.js';

/**
 * Image generation with stable-diffusion.cpp's `sd-cli`.
 *
 * One GPU, one job: requests from every conversation go through a single FIFO
 * queue. Progress is read from sd-cli's output (its `| 3/9 - 1.2s/it` bar).
 */

const ROOT = path.resolve(import.meta.dirname, '../..');
const env = (name: string, fallback: string) => process.env[name] ?? fallback;

export const SD_DIR = path.resolve(ROOT, env('SD_DIR', '../stablediffusion.cpp'));
const SD_CLI = path.resolve(ROOT, env('SD_CLI', path.join(SD_DIR, 'build/bin/sd-cli')));
const SD_MODELS_DIR = path.resolve(ROOT, env('SD_MODELS_DIR', path.join(SD_DIR, 'models')));

/** Hardware flags, kept out of the UI. Set one to an empty string to omit it. */
const HARDWARE = {
  backend: env('SD_BACKEND', 'te=cpu,vae=cpu,diffusion=vulkan0'),
  threads: env('SD_THREADS', '6'),
  offloadToCpu: env('SD_OFFLOAD_TO_CPU', '1') !== '0',
  flashAttn: env('SD_FLASH_ATTN', 'off,diffusion=on'),
  extra: env('SD_EXTRA_ARGS', '').split(/\s+/).filter(Boolean),
};

/** The files z_image_ui used; they stay the defaults when present. */
const PREFERRED = {
  diffusionModel: 'z_image_turbo-Q3_K.gguf',
  llm: 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf',
  vae: 'ae.safetensors',
};

const MODEL_EXT = /\.(gguf|safetensors|sft|ckpt|pt|pth)$/i;
const MAX_SEED = 2147483647;
const LOG_TAIL = 8000;

export const LIMITS = { minSide: 64, maxSide: 2048, maxSteps: 100, maxCfg: 30, maxPrompt: 4000 };

export interface ImageRequest extends ImageParams {
  prompt: string;
}

interface Job {
  req: ImageRequest;
  conversationId?: string;
  signal: AbortSignal;
  onProgress: (p: Partial<ImageProgress>) => void;
  resolve: (image: GeneratedImage) => void;
  reject: (error: Error) => void;
  child?: ChildProcess;
}

/** Best guess of what a model file is, from its folder and name. */
export function classify(rel: string): ModelFileKind {
  const p = rel.toLowerCase();
  const dirs = p.split('/').slice(0, -1);
  const base = p.split('/').pop() ?? p;
  if (dirs.some((d) => /^vaes?$/.test(d))) return 'vae';
  if (dirs.some((d) => /^(llms?|text_encoders?|clip|te)$/.test(d))) return 'llm';
  if (dirs.some((d) => /^(diffusion_models?|unet|checkpoints?)$/.test(d))) return 'diffusion';
  if (/(^|[^a-z])(vae|ae|taesd\w*|taef\w*)([^a-z]|$)/.test(base)) return 'vae';
  if (/qwen[-_]?image|flux|z[-_]?image|sdxl|sd3|unet|diffusion|chroma|krea|hidream|lumina|wan2/.test(base)) return 'diffusion';
  if (/qwen|llm|llama|gemma|mistral|(^|[^a-z0-9])u?t5|clip|text[-_]?enc|instruct/.test(base)) return 'llm';
  return 'diffusion';
}

async function scanModels(dir: string): Promise<ModelFile[]> {
  const out: ModelFile[] = [];
  const walk = async (rel: string, depth: number) => {
    const entries = await readdir(path.join(dir, rel), { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory() && depth < 4) await walk(child, depth + 1);
      else if ((e.isFile() || e.isSymbolicLink()) && MODEL_EXT.test(e.name)) {
        const size = await stat(path.join(dir, child)).then((s) => s.size, () => 0);
        out.push({ path: child, name: e.name, kind: classify(child), size });
      }
    }
  };
  await walk('', 0);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

function pickDefault(models: ModelFile[], kind: ModelFileKind, preferred: string) {
  return (models.find((m) => m.name === preferred) ?? models.find((m) => m.kind === kind))?.path;
}

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

function lastLines(log: string, n: number) {
  return stripAnsi(log)
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-n)
    .join('\n');
}

const httpError = (status: number, message: string) => Object.assign(new Error(message), { status });

export class Diffusion {
  private queue: Job[] = [];
  private active: Job | null = null;

  constructor(private images: ImageStore) {}

  get cli() {
    return SD_CLI;
  }

  async status(): Promise<DiffusionStatus> {
    const models = await scanModels(SD_MODELS_DIR);
    const available = await access(SD_CLI, constants.X_OK).then(() => true, () => false);
    const error = !available
      ? `sd-cli not found at ${SD_CLI}. Set SD_DIR (or SD_CLI) to your stable-diffusion.cpp build.`
      : !models.some((m) => m.kind === 'diffusion')
        ? `No models found in ${SD_MODELS_DIR}. Set SD_MODELS_DIR if they live elsewhere.`
        : undefined;
    return {
      available,
      cli: SD_CLI,
      modelsDir: SD_MODELS_DIR,
      ...(error ? { error } : {}),
      models,
      defaults: {
        diffusionModel: pickDefault(models, 'diffusion', PREFERRED.diffusionModel),
        llm: pickDefault(models, 'llm', PREFERRED.llm),
        vae: pickDefault(models, 'vae', PREFERRED.vae),
      },
      queue: { active: !!this.active, waiting: this.queue.length },
    };
  }

  /** Checks and normalizes the image settings sent by the client. */
  async parse(raw: unknown, prompt: string): Promise<ImageRequest> {
    const r = (raw ?? {}) as Record<string, unknown>;
    const int = (v: unknown, min: number, max: number, name: string) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) throw httpError(400, `${name} must be a whole number between ${min} and ${max}`);
      return n;
    };
    const width = int(r.width, LIMITS.minSide, LIMITS.maxSide, 'Width');
    const height = int(r.height, LIMITS.minSide, LIMITS.maxSide, 'Height');
    if (width % 8 || height % 8) throw httpError(400, 'Width and height must be multiples of 8');
    const steps = int(r.steps, 1, LIMITS.maxSteps, 'Steps');
    const cfg = Number(r.cfg);
    if (!Number.isFinite(cfg) || cfg < 0 || cfg > LIMITS.maxCfg) throw httpError(400, `Guidance must be between 0 and ${LIMITS.maxCfg}`);
    const seed = r.seed === null || r.seed === undefined || r.seed === '' ? null : int(r.seed, 0, MAX_SEED, 'Seed');
    if (!prompt.trim()) throw httpError(400, 'Describe the image to generate');
    if (prompt.length > LIMITS.maxPrompt) throw httpError(400, `The prompt is limited to ${LIMITS.maxPrompt} characters`);

    const models = await scanModels(SD_MODELS_DIR);
    const known = (v: unknown, label: string) => {
      if (v === undefined || v === null || v === '') return undefined;
      if (typeof v !== 'string' || !models.some((m) => m.path === v)) throw httpError(400, `Unknown ${label}: ${String(v)}`);
      return v;
    };
    const diffusionModel = known(r.diffusionModel, 'diffusion model');
    if (!diffusionModel) throw httpError(400, 'Choose a diffusion model');
    const llm = known(r.llm, 'text encoder');
    const vae = known(r.vae, 'VAE');
    return {
      prompt: prompt.trim(),
      width,
      height,
      steps,
      cfg: Math.round(cfg * 100) / 100,
      seed,
      diffusionModel,
      ...(llm ? { llm } : {}),
      ...(vae ? { vae } : {}),
    };
  }

  /** Queues a generation. Aborting the signal dequeues it or kills sd-cli. */
  generate(
    req: ImageRequest,
    opts: { conversationId?: string; signal: AbortSignal; onProgress: (p: Partial<ImageProgress>) => void },
  ): Promise<GeneratedImage> {
    return new Promise((resolve, reject) => {
      const job: Job = { req, ...opts, resolve, reject };
      if (opts.signal.aborted) return reject(new Error('Stopped'));
      opts.signal.addEventListener(
        'abort',
        () => {
          const i = this.queue.indexOf(job);
          if (i !== -1) {
            this.queue.splice(i, 1);
            this.announce();
            reject(new Error('Stopped'));
          } else job.child?.kill('SIGTERM');
        },
        { once: true },
      );
      this.queue.push(job);
      this.announce();
      this.pump();
    });
  }

  /** Tells every waiting job how many are ahead of it. */
  private announce() {
    const busy = this.active ? 1 : 0;
    this.queue.forEach((job, i) => job.onProgress({ phase: 'queued', ahead: i + busy }));
  }

  private pump() {
    if (this.active || !this.queue.length) return;
    const job = this.queue.shift()!;
    this.active = job;
    this.announce();
    this.run(job)
      .then(job.resolve, job.reject)
      .finally(() => {
        this.active = null;
        this.pump();
      });
  }

  private args(req: ImageRequest, seed: number, output: string) {
    const model = (rel: string) => path.join(SD_MODELS_DIR, rel);
    const args = ['--diffusion-model', model(req.diffusionModel)];
    if (req.llm) args.push('--llm', model(req.llm));
    if (req.vae) args.push('--vae', model(req.vae));
    if (HARDWARE.backend) args.push('--backend', HARDWARE.backend);
    if (HARDWARE.offloadToCpu) args.push('--offload-to-cpu');
    if (HARDWARE.flashAttn) args.push('--flash-attn', HARDWARE.flashAttn);
    if (HARDWARE.threads) args.push('--threads', HARDWARE.threads);
    args.push(
      ...HARDWARE.extra,
      '--steps', String(req.steps),
      '--cfg-scale', String(req.cfg),
      '-W', String(req.width),
      '-H', String(req.height),
      '--seed', String(seed),
      '-p', req.prompt,
      '-o', output,
    );
    return args;
  }

  private async run(job: Job): Promise<GeneratedImage> {
    const { req } = job;
    const id = this.images.newId();
    const output = this.images.file(id);
    const seed = req.seed ?? Math.floor(Math.random() * MAX_SEED);
    const startedAt = Date.now();
    let log = '';
    let carry = '';
    let phase: ImageProgress['phase'] = 'loading';
    job.onProgress({ phase, ahead: undefined, step: 0 });

    const onOutput = (chunk: Buffer) => {
      const text = stripAnsi(chunk.toString());
      log = (log + text).slice(-LOG_TAIL);
      if (phase === 'loading' && /generating image|sampling using|start sampling/i.test(text)) {
        phase = 'sampling';
        job.onProgress({ phase, step: 0 });
      }
      // The bar is redrawn with `\r`, possibly split across chunks: look at the latest one.
      carry = (carry + text).slice(-400);
      const bars = [...carry.matchAll(/\|\s*(\d+)\/(\d+)\s*-\s*([\d.]+)\s*(s\/it|it\/s)/g)];
      const bar = bars[bars.length - 1];
      if (bar && phase !== 'decoding' && Number(bar[2]) === req.steps) {
        const step = Number(bar[1]);
        const rate = Number(bar[3]);
        const secondsPerStep = bar[4] === 's/it' ? rate : rate > 0 ? 1 / rate : undefined;
        phase = step >= req.steps ? 'decoding' : 'sampling';
        job.onProgress({ phase, step, secondsPerStep });
      } else if (phase === 'sampling' && /sampling completed|decod/i.test(text)) {
        phase = 'decoding';
        job.onProgress({ phase, step: req.steps });
      }
    };

    const code = await new Promise<number | null>((resolve, reject) => {
      const child = spawn(SD_CLI, this.args(req, seed, output), {
        cwd: SD_DIR,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      job.child = child;
      child.stdout.on('data', onOutput);
      child.stderr.on('data', onOutput);
      child.on('error', (e: NodeJS.ErrnoException) => {
        reject(
          e.code === 'ENOENT'
            ? new Error(`sd-cli not found at ${SD_CLI}. Set SD_DIR (or SD_CLI) to your stable-diffusion.cpp build.`)
            : e,
        );
      });
      child.on('close', resolve);
    });

    const size = await stat(output).then((s) => s.size, () => 0);
    if (job.signal.aborted) {
      await unlink(output).catch(() => {});
      throw new Error('Stopped');
    }
    if (code !== 0 || !size) {
      await unlink(output).catch(() => {});
      const tail = lastLines(log, 12);
      throw new Error(`sd-cli ${code === 0 ? 'did not write an image' : `exited with code ${code}`}.${tail ? `\n\n${tail}` : ''}`);
    }

    const image: GeneratedImage = {
      id,
      prompt: req.prompt,
      width: req.width,
      height: req.height,
      steps: req.steps,
      cfg: req.cfg,
      seed,
      diffusionModel: req.diffusionModel,
      ...(req.llm ? { llm: req.llm } : {}),
      ...(req.vae ? { vae: req.vae } : {}),
      createdAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      size,
      ...(job.conversationId ? { conversationId: job.conversationId } : {}),
    };
    await this.images.save(image);
    return image;
  }
}
