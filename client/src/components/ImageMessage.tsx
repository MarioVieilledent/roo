import { memo, useEffect, useState } from 'react';
import { api } from '../api';
import { downloadName, formatDuration, formatSeconds, ratioOf } from '../lib/images';
import type { GeneratedImage, ImageProgress, LiveReply, Message } from '../types';
import { AlertIcon, DownloadIcon, ExpandIcon, Spark } from './Icons';
import { CopyButton } from './MessageView';

const FRAME = 440;

/** Fits a width × height box into FRAME × FRAME, as a CSS width. */
function frameStyle(width: number, height: number) {
  const w = Math.round(Math.min(FRAME, (FRAME * width) / height));
  return { width: `min(100%, ${w}px)`, aspectRatio: `${width} / ${height}` };
}

export function imageSummary(image: GeneratedImage) {
  return `${image.width}×${image.height} · ${image.steps} steps · CFG ${image.cfg} · seed ${image.seed} · ${formatSeconds(image.durationMs)}`;
}

function ErrorBox({ error }: { error: string }) {
  const [title, ...rest] = error.split('\n');
  const details = rest.join('\n').trim();
  return (
    <div className="msg-error">
      <AlertIcon size={18} />
      <div className="msg-error-body">
        <span>{title}</span>
        {details && (
          <details>
            <summary>sd-cli output</summary>
            <pre>{details}</pre>
          </details>
        )}
      </div>
    </div>
  );
}

export const ImageReply = memo(function ImageReply({ message, onOpen }: { message: Message; onOpen: (image: GeneratedImage) => void }) {
  const image = message.image;
  const [missing, setMissing] = useState(false);
  return (
    <div className="msg assistant">
      <div className="avatar">
        <Spark size={22} />
      </div>
      <div className="msg-body">
        {image && !missing && (
          <figure className="gen-image" style={frameStyle(image.width, image.height)}>
            <button type="button" className="gen-image-open" onClick={() => onOpen(image)} aria-label="Open image details">
              <img src={api.imageUrl(image.id)} alt={image.prompt} loading="lazy" width={image.width} height={image.height} onError={() => setMissing(true)} />
            </button>
            <div className="gen-image-actions">
              <a className="icon-btn small glass" href={api.imageUrl(image.id)} download={downloadName(image)} title="Download" aria-label="Download">
                <DownloadIcon size={16} />
              </a>
              <button type="button" className="icon-btn small glass" onClick={() => onOpen(image)} title="Details" aria-label="Details">
                <ExpandIcon size={16} />
              </button>
            </div>
          </figure>
        )}
        {image && missing && <div className="gen-missing">This image was deleted from the library.</div>}
        {message.error && <ErrorBox error={message.error} />}
        <div className="msg-footer">
          {image && <CopyButton text={image.prompt} label="Copy prompt" />}
          {message.model && <span className="chip">{message.model}</span>}
          {message.stopped && <span className="chip warn">Stopped</span>}
          {image && <span className="meta">{imageSummary(image)}</span>}
        </div>
      </div>
    </div>
  );
});

function useElapsed(startedAt: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, now - Date.parse(startedAt));
}

function describe(p: ImageProgress) {
  switch (p.phase) {
    case 'queued':
      return { title: 'Waiting in line', sub: p.ahead ? `${p.ahead} image${p.ahead === 1 ? '' : 's'} ahead of this one` : 'Starting…' };
    case 'loading':
      return { title: 'Loading models', sub: 'Warming up stable-diffusion.cpp' };
    case 'sampling': {
      const step = p.step ?? 0;
      const left = p.secondsPerStep && step ? Math.round((p.steps - step) * p.secondsPerStep) : null;
      return { title: 'Creating your image', sub: `Step ${step} of ${p.steps}${left !== null ? ` · about ${formatDuration(left)} left` : ''}` };
    }
    case 'decoding':
      return { title: 'Adding the finishing touches', sub: 'Decoding the image' };
  }
}

function percent(p: ImageProgress) {
  if (p.phase === 'sampling') return 8 + ((p.step ?? 0) / p.steps) * 84;
  if (p.phase === 'decoding') return 96;
  return null;
}

export function LiveImage({ live }: { live: LiveReply }) {
  const p = live.image ?? { phase: 'queued' as const, steps: 1, width: 1, height: 1 };
  const elapsed = useElapsed(live.startedAt);
  const { title, sub } = describe(p);
  const pct = percent(p);
  const m = Math.floor(elapsed / 60000);
  const s = Math.floor((elapsed % 60000) / 1000);
  return (
    <div className="msg assistant live">
      <div className="avatar">
        <Spark size={22} spinning />
      </div>
      <div className="msg-body">
        <div className={`gen-frame phase-${p.phase}`} style={frameStyle(p.width, p.height)} role="status" aria-live="polite">
          <div className="gen-glow" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <div className="gen-status">
            <span className="gen-title shimmer-text">{title}</span>
            <span className="gen-sub">{sub}</span>
          </div>
          <span className="gen-clock">
            {m}:{String(s).padStart(2, '0')}
          </span>
          <div className={`gen-bar${pct === null ? ' indeterminate' : ''}`}>
            <span style={pct === null ? undefined : { width: `${pct}%` }} />
          </div>
        </div>
        <div className="msg-footer">
          <span className="chip">{live.model}</span>
          <span className="meta">
            {p.width}×{p.height} · {ratioOf(p.width, p.height)} · {p.steps} steps
          </span>
        </div>
      </div>
    </div>
  );
}
