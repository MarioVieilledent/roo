import type {
  DiffusionStatus,
  GeneratedImage,
  ImageParams,
  ModelFile,
  ModelFileKind,
} from "../types";

export interface SizePreset {
  width: number;
  height: number;
  ratio: string;
  label: string;
}

/** Sizes that work well with Z-Image Turbo (from the original z_image_ui). */
export const SIZE_PRESETS: SizePreset[] = [
  { width: 512, height: 512, ratio: "1:1", label: "Fast" },
  { width: 768, height: 768, ratio: "1:1", label: "Balanced" },
  { width: 1024, height: 1024, ratio: "1:1", label: "Detailed" },
  { width: 832, height: 1248, ratio: "2:3", label: "Portrait" },
  { width: 864, height: 1152, ratio: "3:4", label: "Photo" },
  { width: 1248, height: 832, ratio: "3:2", label: "Landscape" },
  { width: 1280, height: 720, ratio: "16:9", label: "Cinematic" },
  { width: 1344, height: 576, ratio: "21:9", label: "Ultrawide" },
];

/**
 * The image composer's settings, kept in localStorage. Model paths are null
 * until chosen (then the server's defaults apply); an empty string is "None".
 */
export interface ImageSettings {
  width: number;
  height: number;
  steps: number;
  cfg: number;
  seed: number | null;
  diffusionModel: string | null;
  llm: string | null;
  vae: string | null;
}

export const DEFAULT_IMAGE_SETTINGS: ImageSettings = {
  width: 512,
  height: 512,
  steps: 9,
  cfg: 1,
  seed: null,
  diffusionModel: null,
  llm: null,
  vae: null,
};

/** Replaces models that no longer exist with the server's defaults. */
export function reconcileSettings(
  s: ImageSettings,
  status: DiffusionStatus,
): ImageSettings {
  const has = (p: string | null) =>
    !!p && status.models.some((m) => m.path === p);
  const pick = (
    current: string | null,
    fallback: string | undefined,
    optional: boolean,
  ) => {
    if (optional && current === "") return "";
    return has(current) ? current : (fallback ?? (optional ? "" : null));
  };
  const next: ImageSettings = {
    ...s,
    diffusionModel: pick(
      s.diffusionModel,
      status.defaults.diffusionModel,
      false,
    ),
    llm: pick(s.llm, status.defaults.llm, true),
    vae: pick(s.vae, status.defaults.vae, true),
  };
  return next.diffusionModel === s.diffusionModel &&
    next.llm === s.llm &&
    next.vae === s.vae
    ? s
    : next;
}

export function toParams(s: ImageSettings): ImageParams | null {
  if (!s.diffusionModel) return null;
  return {
    width: s.width,
    height: s.height,
    steps: s.steps,
    cfg: s.cfg,
    seed: s.seed,
    diffusionModel: s.diffusionModel,
    ...(s.llm ? { llm: s.llm } : {}),
    ...(s.vae ? { vae: s.vae } : {}),
  };
}

/** Settings that reproduce `image` exactly (same seed). */
export function settingsFrom(image: GeneratedImage): ImageSettings {
  return {
    width: image.width,
    height: image.height,
    steps: image.steps,
    cfg: image.cfg,
    seed: image.seed,
    diffusionModel: image.diffusionModel,
    llm: image.llm ?? "",
    vae: image.vae ?? "",
  };
}

export const modelLabel = (rel: string) =>
  (rel.split("/").pop() ?? rel).replace(
    /\.(gguf|safetensors|sft|ckpt|pt|pth)$/i,
    "",
  );

/** Every model file, those that look like `kind` first. */
export function modelsFor(models: ModelFile[], kind: ModelFileKind) {
  return {
    likely: models.filter((m) => m.kind === kind),
    other: models.filter((m) => m.kind !== kind),
  };
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

export function ratioOf(width: number, height: number) {
  const preset = SIZE_PRESETS.find(
    (p) => p.width === width && p.height === height,
  );
  if (preset) return preset.ratio;
  const g = gcd(width, height);
  return `${width / g}:${height / g}`;
}

export function formatBytes(n: number) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1e3))} KB`;
}

export function formatSeconds(ms: number) {
  const s = ms / 1000;
  if (s < 10) return `${s.toFixed(1)}s`;
  return formatDuration(s);
}

/** Whole seconds as "42s", "3m 05s" or "1h 07m". */
export function formatDuration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total}s`;
  if (total < 3600)
    return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, "0")}s`;
  const minutes = Math.round(total / 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** A file name for downloads: the start of the prompt plus the seed. */
export function downloadName(image: GeneratedImage) {
  const slug = image.prompt
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return `${slug || "image"}-${image.seed}.png`;
}

export const EXAMPLE_PROMPTS = [
  "A young Japanese woman with flowing dark hair standing beneath a giant ancient sakura tree, Ghibli-inspired anime, magical atmosphere, soft natural colors",
  "An ornate oriental hammam, white marble columns, intricate mosaic tiles, steaming pools, warm ambient light, architectural photography",
  "A glowing magical mushroom with translucent gills, bioluminescent details, vibrant psychedelic colors, high-end 3D render",
  "A 23-years-old blonde pianist performing on a grand piano in a symphony orchestra, concert hall, 58mm film photography, cinematic lighting",
];
