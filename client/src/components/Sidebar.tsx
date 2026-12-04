import { useState } from 'react';
import { api } from '../api';
import { groupByDate } from '../lib/dates';
import type { ConversationSummary, DiffusionStatus, GeneratedImage, OllamaStatus } from '../types';
import { CloseIcon, LibraryIcon, LogOutIcon, PaletteIcon, PencilIcon, PlusIcon, Spark, TrashIcon } from './Icons';

interface Props {
  conversations: ConversationSummary[];
  currentId: string | null;
  libraryActive: boolean;
  open: boolean;
  status: OllamaStatus | null;
  diffusion: DiffusionStatus | null;
  images: GeneratedImage[];
  onClose: () => void;
  onSelect: (id: string | null) => void;
  onLibrary: () => void;
  onOpenImage: (index: number) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onSignOut?: () => void;
}

const RECENT = 6;

export function Sidebar({
  conversations,
  currentId,
  libraryActive,
  open,
  status,
  diffusion,
  images,
  onClose,
  onSelect,
  onLibrary,
  onOpenImage,
  onDelete,
  onRename,
  onSignOut,
}: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const groups = groupByDate(conversations, (c) => c.updatedAt);

  const commit = (id: string) => {
    const t = draft.trim();
    setEditing(null);
    if (t) onRename(id, t);
  };

  return (
    <>
      <div className={`backdrop${open ? ' show' : ''}`} onClick={onClose} />
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="sidebar-head">
          <div className="brand">
            <Spark size={22} />
            <span>Roo</span>
          </div>
          <button type="button" className="icon-btn mobile-only" onClick={onClose} aria-label="Close menu">
            <CloseIcon size={18} />
          </button>
        </div>
        <button type="button" className="new-chat" onClick={() => onSelect(null)}>
          <PlusIcon size={18} />
          <span>New chat</span>
        </button>
        <button type="button" className={`side-link${libraryActive ? ' active' : ''}`} onClick={onLibrary}>
          <LibraryIcon size={18} />
          <span>Library</span>
          {images.length > 0 && <span className="side-count">{images.length}</span>}
        </button>
        <nav className="conv-list">
          {images.length > 0 && (
            <div className="recent-images">
              <div className="conv-group-label">Recent images</div>
              <div className="recent-grid">
                {images.slice(0, RECENT).map((image, i) => (
                  <button type="button" key={image.id} className="recent-thumb" onClick={() => onOpenImage(i)} title={image.prompt}>
                    <img src={api.imageUrl(image.id)} alt={image.prompt} loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {conversations.length === 0 && <p className="empty">Your conversations will appear here.</p>}
          {groups.map((g) => (
            <div key={g.label} className="conv-group">
              <div className="conv-group-label">{g.label}</div>
              {g.items.map((c) => (
                <div key={c.id} className={`conv-item${c.id === currentId ? ' active' : ''}`}>
                  {editing === c.id ? (
                    <input
                      autoFocus
                      className="conv-rename"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={() => commit(c.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commit(c.id);
                        if (e.key === 'Escape') setEditing(null);
                      }}
                    />
                  ) : (
                    <button type="button" className="conv-link" onClick={() => onSelect(c.id)} title={c.title}>
                      {c.generating && <span className="conv-live" title="Generating…" />}
                      {!c.generating && c.imageCount > 0 && (
                        <span className="conv-kind" title={`${c.imageCount} image${c.imageCount === 1 ? '' : 's'}`}>
                          <PaletteIcon size={14} />
                        </span>
                      )}
                      <span className="conv-title">{c.title}</span>
                    </button>
                  )}
                  {editing !== c.id && (
                    <div className="conv-actions">
                      <button
                        type="button"
                        className="icon-btn small"
                        aria-label="Rename"
                        title="Rename"
                        onClick={() => {
                          setDraft(c.title);
                          setEditing(c.id);
                        }}
                      >
                        <PencilIcon size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn small"
                        aria-label="Delete"
                        title="Delete"
                        onClick={() => {
                          if (confirm(`Delete “${c.title}”?`)) onDelete(c.id);
                        }}
                      >
                        <TrashIcon size={15} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="foot-row">
            <span className={`dot ${status === null ? 'pending' : status.running ? 'ok' : 'down'}`} />
            <span>
              {status === null ? 'Checking Ollama…' : status.running ? `Ollama ${status.version ?? ''}` : 'Ollama offline'}
            </span>
            <span className="host">{status?.host.replace(/^https?:\/\//, '')}</span>
          </div>
          <div className="foot-row" title={diffusion?.error ?? diffusion?.cli}>
            <span className={`dot ${diffusion === null ? 'pending' : diffusion.available && !diffusion.error ? 'ok' : 'down'}`} />
            <span>
              {diffusion === null ? 'Checking sd-cli…' : diffusion.available ? 'stable-diffusion.cpp' : 'sd-cli not found'}
            </span>
          </div>
          {onSignOut && (
            <button type="button" className="foot-row sign-out" onClick={onSignOut}>
              <LogOutIcon size={16} />
              <span>Sign out</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
