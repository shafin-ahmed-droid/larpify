import { Disc3, Heart, ListMusic, UserRound } from 'lucide-react';
import { coverUrl } from '../utils/format';

export function CoverArt({
  coverId,
  alt = 'Album cover',
  className = 'w-12 h-12 rounded-lg',
  iconSize = 20,
}) {
  const src = coverUrl(coverId);
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        className={`object-cover bg-[var(--bg-artwork)] select-none shrink-0 ${className}`}
      />
    );
  }
  return (
    <div
      className={`bg-[var(--bg-artwork)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] shrink-0 ${className}`}
    >
      <Disc3 size={iconSize} strokeWidth={1.5} />
    </div>
  );
}

export function ArtistAvatar({
  coverId,
  name = 'Artist',
  className = 'w-16 h-16 rounded-full',
  iconSize = 26,
}) {
  const src = coverUrl(coverId);
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        loading="lazy"
        className={`object-cover bg-[var(--bg-artwork)] select-none shrink-0 ${className}`}
      />
    );
  }
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <div
      className={`bg-[var(--bg-artwork)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] font-semibold select-none shrink-0 ${className}`}
    >
      {initial && initial !== '?' ? (
        <span style={{ fontSize: Math.max(14, Math.round(iconSize * 0.9)) }}>
          {initial}
        </span>
      ) : (
        <UserRound size={iconSize} strokeWidth={1.5} />
      )}
    </div>
  );
}

export function PlaylistCover({
  playlist,
  trackMap,
  className = 'w-12 h-12 rounded-lg',
  iconSize = 20,
}) {
  if (playlist?.isSystem || playlist?.id === 'liked') {
    return (
      <div
        className={`bg-gradient-to-br from-[#fa2d48] via-[#b81d46] to-[#3a0d22] flex items-center justify-center text-white shadow-inner shrink-0 ${className}`}
      >
        <Heart size={iconSize} fill="currentColor" strokeWidth={1.6} />
      </div>
    );
  }

  const uniqueCovers = [];
  const seen = new Set();
  for (const tid of playlist?.trackIds || []) {
    const t = trackMap.get(tid);
    if (t?.coverId && !seen.has(t.coverId)) {
      seen.add(t.coverId);
      uniqueCovers.push(t.coverId);
      if (uniqueCovers.length === 4) break;
    }
  }

  if (uniqueCovers.length === 0) {
    return (
      <div
        className={`bg-[var(--bg-artwork)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] shrink-0 ${className}`}
      >
        <ListMusic size={iconSize} strokeWidth={1.5} />
      </div>
    );
  }

  if (uniqueCovers.length < 4) {
    return (
      <CoverArt
        coverId={uniqueCovers[0]}
        alt={playlist?.name || 'Playlist'}
        className={className}
        iconSize={iconSize}
      />
    );
  }

  return (
    <div
      className={`grid grid-cols-2 grid-rows-2 overflow-hidden bg-[var(--bg-artwork)] shrink-0 ${className}`}
    >
      {uniqueCovers.map((cid) => (
        <img
          key={cid}
          src={coverUrl(cid)}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover"
        />
      ))}
    </div>
  );
}

export function EqualizerBars({ playing = true }) {
  return (
    <div className="flex items-end justify-center gap-[2px] h-3.5 w-3.5" aria-hidden="true">
      <span
        className={`w-[2.5px] bg-[var(--accent)] rounded-full h-full ${
          playing ? 'eq-bar-1' : 'h-1.5 opacity-60'
        }`}
      />
      <span
        className={`w-[2.5px] bg-[var(--accent)] rounded-full h-full ${
          playing ? 'eq-bar-2' : 'h-2.5 opacity-60'
        }`}
      />
      <span
        className={`w-[2.5px] bg-[var(--accent)] rounded-full h-full ${
          playing ? 'eq-bar-3' : 'h-1 opacity-60'
        }`}
      />
    </div>
  );
}
