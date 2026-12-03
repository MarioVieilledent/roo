import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { GeneratedImage } from './types.js';

/**
 * Generated images live in their own directory, independent of conversations:
 * `<id>.png` is the image and `<id>.json` its prompt and parameters. Deleting
 * a conversation keeps its images in the library.
 */

const ID_RE = /^\d{8}-\d{6}-[a-z0-9]{6}$/;

export class ImageStore {
  private cache: GeneratedImage[] | null = null;

  constructor(readonly dir: string) {}

  async init() {
    await mkdir(this.dir, { recursive: true });
  }

  isValidId(id: string) {
    return ID_RE.test(id);
  }

  newId() {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    return `${stamp}-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;
  }

  file(id: string) {
    if (!this.isValidId(id)) throw new Error(`Invalid image id: ${id}`);
    return path.join(this.dir, `${id}.png`);
  }

  private metaFile(id: string) {
    if (!this.isValidId(id)) throw new Error(`Invalid image id: ${id}`);
    return path.join(this.dir, `${id}.json`);
  }

  /** Newest first. */
  async list(): Promise<GeneratedImage[]> {
    if (this.cache) return this.cache;
    const names = (await readdir(this.dir).catch(() => [] as string[])).filter((n) => n.endsWith('.json'));
    const all = await Promise.all(names.map((n) => this.get(n.slice(0, -5)).catch(() => null)));
    this.cache = all.filter((m): m is GeneratedImage => !!m).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return this.cache;
  }

  async get(id: string): Promise<GeneratedImage | null> {
    if (!this.isValidId(id)) return null;
    try {
      return JSON.parse(await readFile(this.metaFile(id), 'utf8')) as GeneratedImage;
    } catch {
      return null;
    }
  }

  /** Writes the metadata once the PNG is in place. */
  async save(meta: GeneratedImage) {
    const file = this.metaFile(meta.id);
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
    await rename(tmp, file);
    this.cache = null;
  }

  async delete(id: string) {
    await unlink(this.metaFile(id)).catch(() => {});
    await unlink(this.file(id)).catch(() => {});
    this.cache = null;
  }
}
