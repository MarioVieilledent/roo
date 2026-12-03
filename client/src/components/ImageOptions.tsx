import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_IMAGE_SETTINGS, modelsFor, ratioOf, SIZE_PRESETS, type ImageSettings } from '../lib/images';
import type { DiffusionStatus, ModelFile, ModelFileKind } from '../types';
import { DiceIcon, SlidersIcon } from './Icons';

interface Props {
  settings: ImageSettings;
  onChange: (next: ImageSettings) => void;
  status: DiffusionStatus | null;
}

/** The "ratio · steps" pill of the image composer and its settings panel. */
export function ImageOptions({ settings, onChange, status }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<ImageSettings>) => onChange({ ...settings, ...patch });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const models = status?.models ?? [];
  const ratio = ratioOf(settings.width, settings.height);

  return (
    <div className="img-opts" ref={ref}>
      <button
        type="button"
        className={`pill${open ? ' on' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Image settings"
      >
        <SlidersIcon size={16} />
        <span className="img-opts-summary">
          {ratio}
          <span className="sep">·</span>
          {settings.steps} steps
          {settings.seed !== null && (
            <>
              <span className="sep">·</span>
              seed {settings.seed}
            </>
          )}
        </span>
      </button>

      {open && (
        <div className="img-panel" role="dialog" aria-label="Image settings">
          <section>
            <h3>Size</h3>
            <div className="size-grid">
              {SIZE_PRESETS.map((p) => {
                const selected = p.width === settings.width && p.height === settings.height;
                const scale = 26 / Math.max(p.width, p.height);
                return (
                  <button
                    type="button"
                    key={`${p.width}x${p.height}`}
                    className={`size-tile${selected ? ' selected' : ''}`}
                    onClick={() => set({ width: p.width, height: p.height })}
                    aria-pressed={selected}
                    title={`${p.width} × ${p.height}`}
                  >
                    <span className="size-shape-box">
                      <span className="size-shape" style={{ width: p.width * scale, height: p.height * scale }} />
                    </span>
                    <span className="size-ratio">{p.ratio}</span>
                    <span className="size-label">{p.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="img-panel-note">
              {settings.width} × {settings.height} px
            </p>
          </section>

          <section className="img-panel-row">
            <label htmlFor="img-steps">
              <h3>Steps</h3>
              <output>{settings.steps}</output>
            </label>
            <input
              id="img-steps"
              type="range"
              min={1}
              max={50}
              value={settings.steps}
              onChange={(e) => set({ steps: Number(e.target.value) })}
              style={{ '--fill': `${((settings.steps - 1) / 49) * 100}%` } as CSSProperties}
            />
          </section>

          <section className="img-panel-row">
            <label htmlFor="img-cfg">
              <h3>Guidance</h3>
              <output>{settings.cfg.toFixed(1)}</output>
            </label>
            <input
              id="img-cfg"
              type="range"
              min={0}
              max={10}
              step={0.1}
              value={settings.cfg}
              onChange={(e) => set({ cfg: Number(e.target.value) })}
              style={{ '--fill': `${(settings.cfg / 10) * 100}%` } as CSSProperties}
            />
          </section>

          <section className="img-panel-row">
            <label htmlFor="img-seed">
              <h3>Seed</h3>
            </label>
            <div className="seed-row">
              <input
                id="img-seed"
                type="number"
                inputMode="numeric"
                min={0}
                max={2147483647}
                placeholder="Random"
                value={settings.seed ?? ''}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  const n = Number(v);
                  set({ seed: v === '' || !Number.isInteger(n) || n < 0 ? null : Math.min(n, 2147483647) });
                }}
              />
              <button
                type="button"
                className={`icon-btn small${settings.seed === null ? ' active' : ''}`}
                onClick={() => set({ seed: null })}
                title="Random seed for every image"
                aria-label="Use a random seed"
              >
                <DiceIcon size={18} />
              </button>
            </div>
          </section>

          <section className="img-panel-models">
            <ModelSelect label="Text encoder" kind="llm" models={models} value={settings.llm} onChange={(llm) => set({ llm })} />
            <ModelSelect label="VAE" kind="vae" models={models} value={settings.vae} onChange={(vae) => set({ vae })} />
          </section>

          <footer>
            <button
              type="button"
              className="link-btn"
              onClick={() =>
                onChange({
                  ...DEFAULT_IMAGE_SETTINGS,
                  diffusionModel: status?.defaults.diffusionModel ?? settings.diffusionModel,
                  llm: status?.defaults.llm ?? '',
                  vae: status?.defaults.vae ?? '',
                })
              }
            >
              Reset to defaults
            </button>
          </footer>
        </div>
      )}
    </div>
  );
}

function ModelSelect({
  label,
  kind,
  models,
  value,
  onChange,
}: {
  label: string;
  kind: ModelFileKind;
  models: ModelFile[];
  value: string | null;
  onChange: (path: string) => void;
}) {
  const { likely, other } = modelsFor(models, kind);
  const option = (m: ModelFile) => (
    <option key={m.path} value={m.path}>
      {m.path}
    </option>
  );
  return (
    <label className="model-select">
      <span>{label}</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">None</option>
        {likely.length > 0 && <optgroup label="Suggested">{likely.map(option)}</optgroup>}
        {other.length > 0 && <optgroup label="Other files">{other.map(option)}</optgroup>}
      </select>
    </label>
  );
}
