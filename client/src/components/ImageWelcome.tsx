import { EXAMPLE_PROMPTS, formatBytes } from '../lib/images';
import type { DiffusionStatus, ModelFileKind } from '../types';
import { AlertIcon, RefreshIcon, TerminalIcon, WandIcon } from './Icons';

const KIND_LABEL: Record<ModelFileKind, string> = { diffusion: 'Diffusion', llm: 'Text encoder', vae: 'VAE' };

interface Props {
  status: DiffusionStatus | null;
  refreshing: boolean;
  onRefresh: () => void;
  onPick: (prompt: string) => void;
}

export function ImageWelcome({ status, refreshing, onRefresh, onPick }: Props) {
  const ready = !!status?.available && !status.error;
  return (
    <div className="welcome">
      <h1 className="hello">
        <span className="gradient-text">What should we create?</span>
      </h1>
      <p className="hello-sub">Describe an image and stable-diffusion.cpp will paint it on this machine.</p>

      <div className="prompt-ideas">
        {EXAMPLE_PROMPTS.map((p) => (
          <button type="button" key={p} className="prompt-idea" onClick={() => onPick(p)}>
            <WandIcon size={16} />
            <span>{p}</span>
          </button>
        ))}
      </div>

      <section className="status-card">
        <header className="status-head">
          <div className="status-title">
            <TerminalIcon size={16} />
            <code title={status?.cli}>{status?.cli ?? 'sd-cli'}</code>
          </div>
          <span className={`status-pill ${status === null ? 'pending' : ready ? 'ok' : 'down'}`}>
            <span className="dot" />
            {status === null ? 'Checking' : ready ? 'Ready' : status.available ? 'No models' : 'Not found'}
          </span>
          <button type="button" className={`icon-btn${refreshing ? ' spin' : ''}`} onClick={onRefresh} title="Check again" aria-label="Refresh status">
            <RefreshIcon size={16} />
          </button>
        </header>

        {status?.error && (
          <div className="status-down">
            <AlertIcon size={18} />
            <p>{status.error}</p>
          </div>
        )}

        {status && status.models.length > 0 && (
          <ul className="sd-models">
            {status.models.map((m) => (
              <li key={m.path}>
                <span className={`cap cap-${m.kind}`}>{KIND_LABEL[m.kind]}</span>
                <span className="sd-model-path">{m.path}</span>
                <span className="sd-model-size">{formatBytes(m.size)}</span>
              </li>
            ))}
          </ul>
        )}
        {status && <p className="sd-models-dir">Models folder: <code>{status.modelsDir}</code></p>}
      </section>
    </div>
  );
}
