import { useEffect, useRef, useState } from 'react';
import { formatBytes, modelLabel, modelsFor } from '../lib/images';
import type { DiffusionStatus, ModelFile } from '../types';
import { CheckIcon, ChevronIcon } from './Icons';

/** The topbar picker in Image mode: which diffusion model sd-cli loads. */
export function ImageModelPicker({
  status,
  value,
  onChange,
}: {
  status: DiffusionStatus | null;
  value: string | null;
  onChange: (path: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const { likely, other } = modelsFor(status?.models ?? [], 'diffusion');
  const ready = !!status?.available && !!value;
  const label = value ? modelLabel(value) : status === null ? 'Checking…' : !status.available ? 'sd-cli not found' : 'No diffusion model';

  const option = (m: ModelFile) => (
    <button
      type="button"
      role="option"
      aria-selected={m.path === value}
      key={m.path}
      className={`model-option${m.path === value ? ' selected' : ''}`}
      onClick={() => {
        onChange(m.path);
        setOpen(false);
      }}
    >
      <div className="model-option-main">
        <span className="model-option-name">{modelLabel(m.path)}</span>
        <span className="model-option-meta">
          {m.path} · {formatBytes(m.size)}
        </span>
      </div>
      {m.path === value && <CheckIcon size={16} className="model-check" />}
    </button>
  );

  return (
    <div className="model-picker" ref={ref}>
      <button type="button" className="model-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="listbox">
        <span className={`dot ${status === null ? 'pending' : ready ? 'ok' : 'down'}`} />
        <span className="model-name">{label}</span>
        <span className="model-kind">Image</span>
        <ChevronIcon size={16} />
      </button>
      {open && (
        <div className="model-menu" role="listbox">
          <div className="model-menu-head">
            {status?.available ? `stable-diffusion.cpp · ${likely.length} diffusion model${likely.length === 1 ? '' : 's'}` : (status?.error ?? 'Checking…')}
          </div>
          {likely.map(option)}
          {other.length > 0 && (
            <>
              <div className="model-menu-head">Other files</div>
              {other.map(option)}
            </>
          )}
          {status && status.models.length === 0 && (
            <div className="model-empty">
              No model files in <code>{status.modelsDir}</code>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
