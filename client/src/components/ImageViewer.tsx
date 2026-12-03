import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';
import { downloadName, formatBytes, formatSeconds, modelLabel, ratioOf } from '../lib/images';
import type { GeneratedImage } from '../types';
import { ChatIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, DownloadIcon, TrashIcon, WandIcon } from './Icons';
import { CopyButton } from './MessageView';

interface Props {
  images: GeneratedImage[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onReuse: (image: GeneratedImage) => void;
  onDelete: (image: GeneratedImage) => void;
  onOpenChat: (conversationId: string) => void;
  /** Hides "Open chat" once the conversation the image came from is deleted. */
  chatExists: (conversationId: string) => boolean;
}

function Spec({ label, children, copy }: { label: string; children: ReactNode; copy?: string }) {
  return (
    <div className="spec">
      <dt>{label}</dt>
      <dd>
        <span>{children}</span>
        {copy && <CopyButton text={copy} label={`Copy ${label.toLowerCase()}`} />}
      </dd>
    </div>
  );
}

/** Full-screen image with its prompt and every parameter used to make it. */
export function ImageViewer({ images, index, onIndex, onClose, onReuse, onDelete, onOpenChat, chatExists }: Props) {
  const image = images[index];
  const hasPrev = index > 0;
  const hasNext = index < images.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasPrev) onIndex(index - 1);
      else if (e.key === 'ArrowRight' && hasNext) onIndex(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, hasPrev, hasNext, onIndex, onClose]);

  if (!image) return null;
  const created = new Date(image.createdAt);
  const fromChat = image.conversationId && chatExists(image.conversationId) ? image.conversationId : null;

  return createPortal(
    <div className="viewer" role="dialog" aria-modal="true" aria-label="Image details">
      <div className="viewer-stage" onClick={onClose}>
        <img
          key={image.id}
          src={api.imageUrl(image.id)}
          alt={image.prompt}
          style={{ '--ratio': image.width / image.height, aspectRatio: `${image.width} / ${image.height}` } as CSSProperties}
          onClick={(e) => e.stopPropagation()}
        />
        {hasPrev && (
          <button
            type="button"
            className="icon-btn viewer-nav prev"
            aria-label="Previous image"
            onClick={(e) => {
              e.stopPropagation();
              onIndex(index - 1);
            }}
          >
            <ChevronLeftIcon />
          </button>
        )}
        {hasNext && (
          <button
            type="button"
            className="icon-btn viewer-nav next"
            aria-label="Next image"
            onClick={(e) => {
              e.stopPropagation();
              onIndex(index + 1);
            }}
          >
            <ChevronRightIcon />
          </button>
        )}
        {images.length > 1 && (
          <span className="viewer-count">
            {index + 1} / {images.length}
          </span>
        )}
      </div>

      <aside className="viewer-panel">
        <header>
          <h2>Details</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>

        <section className="viewer-prompt">
          <div className="viewer-prompt-head">
            <h3>Prompt</h3>
            <CopyButton text={image.prompt} label="Copy prompt" />
          </div>
          <p>{image.prompt}</p>
        </section>

        <dl className="viewer-specs">
          <Spec label="Size">
            {image.width} × {image.height} <span className="muted">· {ratioOf(image.width, image.height)}</span>
          </Spec>
          <Spec label="Steps">{image.steps}</Spec>
          <Spec label="Guidance">{image.cfg}</Spec>
          <Spec label="Seed" copy={String(image.seed)}>
            <code>{image.seed}</code>
          </Spec>
          <Spec label="Model">
            <span title={image.diffusionModel}>{modelLabel(image.diffusionModel)}</span>
          </Spec>
          <Spec label="Text encoder">{image.llm ? <span title={image.llm}>{modelLabel(image.llm)}</span> : <span className="muted">None</span>}</Spec>
          <Spec label="VAE">{image.vae ? <span title={image.vae}>{modelLabel(image.vae)}</span> : <span className="muted">None</span>}</Spec>
          <Spec label="Time">{formatSeconds(image.durationMs)}</Spec>
          <Spec label="Created">
            {created.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
            {created.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
          </Spec>
          <Spec label="File">PNG · {formatBytes(image.size)}</Spec>
        </dl>

        <div className="viewer-actions">
          <button type="button" className="btn primary" onClick={() => onReuse(image)} title="Same prompt, settings and seed">
            <WandIcon size={18} /> Reuse settings
          </button>
          <a className="btn" href={api.imageUrl(image.id)} download={downloadName(image)}>
            <DownloadIcon size={18} /> Download
          </a>
          {fromChat && (
            <button type="button" className="btn" onClick={() => onOpenChat(fromChat)}>
              <ChatIcon size={18} /> Open chat
            </button>
          )}
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              if (confirm('Delete this image from the library? This cannot be undone.')) onDelete(image);
            }}
          >
            <TrashIcon size={18} /> Delete
          </button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
