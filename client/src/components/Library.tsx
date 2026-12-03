import { useMemo, useState } from 'react';
import { api } from '../api';
import { groupByDate } from '../lib/dates';
import { modelLabel, ratioOf } from '../lib/images';
import type { GeneratedImage } from '../types';
import { CloseIcon, PaletteIcon, SearchIcon } from './Icons';

interface Props {
  images: GeneratedImage[];
  loaded: boolean;
  onOpen: (list: GeneratedImage[], index: number) => void;
  onCreate: () => void;
}

/** Every generated image, newest first, grouped by day. */
export function Library({ images, loaded, onOpen, onCreate }: Props) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return images;
    return images.filter((i) => i.prompt.toLowerCase().includes(q) || i.diffusionModel.toLowerCase().includes(q) || String(i.seed) === q);
  }, [images, query]);
  const groups = useMemo(() => groupByDate(filtered, (i) => i.createdAt), [filtered]);

  return (
    <div className="library">
      <header className="library-head">
        <div>
          <h1>Library</h1>
          <p>
            {images.length} image{images.length === 1 ? '' : 's'} created with stable-diffusion.cpp
          </p>
        </div>
        {images.length > 0 && (
          <label className="search">
            <SearchIcon size={18} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search prompts" aria-label="Search prompts" />
            {query && (
              <button type="button" className="icon-btn small" onClick={() => setQuery('')} aria-label="Clear search">
                <CloseIcon size={14} />
              </button>
            )}
          </label>
        )}
      </header>

      {loaded && images.length === 0 && (
        <div className="library-empty">
          <div className="library-empty-icon">
            <PaletteIcon size={30} />
          </div>
          <h2>No images yet</h2>
          <p>Switch the composer to Image and describe what you want to see. Everything you create shows up here.</p>
          <button type="button" className="btn primary" onClick={onCreate}>
            <PaletteIcon size={18} /> Create an image
          </button>
        </div>
      )}

      {images.length > 0 && filtered.length === 0 && <p className="library-none">No image matches “{query}”.</p>}

      {groups.map((g) => (
        <section key={g.label} className="library-group">
          <h2>{g.label}</h2>
          <div className="library-grid">
            {g.items.map((image) => (
              <button
                type="button"
                key={image.id}
                className="tile"
                onClick={() => onOpen(filtered, filtered.indexOf(image))}
                style={{ aspectRatio: `${image.width} / ${image.height}` }}
                title={image.prompt}
              >
                <img src={api.imageUrl(image.id)} alt={image.prompt} loading="lazy" />
                <span className="tile-overlay">
                  <span className="tile-prompt">{image.prompt}</span>
                  <span className="tile-meta">
                    {ratioOf(image.width, image.height)} · {modelLabel(image.diffusionModel)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
