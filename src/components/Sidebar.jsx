import {
  Disc3,
  Folder,
  FolderPlus,
  Home,
  Moon,
  Music2,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { PlaylistCover } from './Artwork';

export function Sidebar({
  activeRoute,
  onNavigate,
  playlists,
  trackMap,
  totalTracks,
  totalAlbums,
  scanning,
  theme,
  onChangeTheme,
  mobileOpen,
  onCloseMobile,
  onCreatePlaylist,
  onOpenSources,
  onRescan,
}) {
  const navItems = [
    { id: 'home', label: 'Home', icon: Home, matchTypes: ['home'] },
    { id: 'search', label: 'Search', icon: Search, matchTypes: ['search'] },
    { id: 'songs', label: 'Songs', icon: Music2, matchTypes: ['songs'] },
    { id: 'albums', label: 'Albums', icon: Disc3, matchTypes: ['albums', 'album'] },
    { id: 'artists', label: 'Artists', icon: Users, matchTypes: ['artists', 'artist'] },
    { id: 'folders', label: 'Folders', icon: Folder, matchTypes: ['folders'] },
  ];

  const likedPlaylist = playlists.find((p) => p.id === 'liked');
  const customPlaylists = playlists.filter((p) => p.id !== 'liked');

  const handleNav = (route) => {
    onNavigate(route);
    onCloseMobile?.();
  };

  const content = (
    <aside
      aria-label="Library navigation"
      className="w-[224px] xl:w-[248px] shrink-0 h-full bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] flex flex-col select-none"
    >
      {/* Brand header */}
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <button
          onClick={() => handleNav({ type: 'home' })}
          aria-label="larpify Home"
          className="flex items-center gap-2.5 group rounded-lg"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#fa2d48] via-[#d91e47] to-[#7c1230] flex items-center justify-center shadow-[0_4px_16px_rgba(250,45,72,0.28)]">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              className="text-white"
              aria-hidden="true"
            >
              <rect x="3" y="10" width="2.8" height="8" rx="1.4" fill="currentColor" opacity="0.75" />
              <rect x="8.2" y="5" width="2.8" height="14" rx="1.4" fill="currentColor" />
              <rect x="13.4" y="8" width="2.8" height="11" rx="1.4" fill="currentColor" opacity="0.9" />
              <rect x="18.6" y="4" width="2.8" height="15" rx="1.4" fill="currentColor" opacity="0.75" />
            </svg>
          </div>
          <span className="text-[19px] font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            larpify
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono-num uppercase tracking-widest text-[var(--text-muted)] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            Local
          </span>
          {mobileOpen && (
            <button
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="md:hidden w-7 h-7 rounded-full hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-secondary)]"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Primary navigation */}
      <nav className="px-3 space-y-0.5" aria-label="Primary sections">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.matchTypes.includes(activeRoute.type);
          return (
            <button
              key={item.id}
              onClick={() => handleNav({ type: item.id })}
              aria-current={active ? 'page' : undefined}
              className={`relative w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors ${
                active
                  ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent)]"
                />
              )}
              <Icon
                size={17}
                strokeWidth={active ? 2.1 : 1.75}
                className={active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Playlists section */}
      <div className="mt-5 px-3 flex-1 min-h-0 flex flex-col">
        <div className="px-3 pb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Playlists
          </span>
          <button
            onClick={onCreatePlaylist}
            title="New Playlist"
            aria-label="Create Playlist"
            className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            <Plus size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
          {likedPlaylist && (
            <button
              onClick={() => handleNav({ type: 'playlist', id: likedPlaylist.id })}
              aria-current={
                activeRoute.type === 'playlist' && activeRoute.id === likedPlaylist.id
                  ? 'page'
                  : undefined
              }
              className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                activeRoute.type === 'playlist' && activeRoute.id === likedPlaylist.id
                  ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
              }`}
            >
              <PlaylistCover
                playlist={likedPlaylist}
                trackMap={trackMap}
                className="w-8 h-8 rounded-md"
                iconSize={14}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium truncate">
                  {likedPlaylist.name}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
                  {likedPlaylist.trackIds.length}{' '}
                  {likedPlaylist.trackIds.length === 1 ? 'song' : 'songs'}
                </div>
              </div>
            </button>
          )}

          {customPlaylists.map((pl) => {
            const active =
              activeRoute.type === 'playlist' && activeRoute.id === pl.id;
            return (
              <button
                key={pl.id}
                onClick={() => handleNav({ type: 'playlist', id: pl.id })}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                  active
                    ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
                }`}
              >
                <PlaylistCover
                  playlist={pl}
                  trackMap={trackMap}
                  className="w-8 h-8 rounded-md"
                  iconSize={14}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium truncate">{pl.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
                    {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
                  </div>
                </div>
              </button>
            );
          })}

          {customPlaylists.length === 0 && (
            <button
              onClick={onCreatePlaylist}
              className="w-full mt-2 px-3 py-2.5 rounded-lg border border-dashed border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-subtle)] transition-colors flex items-center gap-2"
            >
              <Plus size={14} />
              <span>Create a playlist</span>
            </button>
          )}
        </div>
      </div>

      {/* Footer: Theme toggle + Local library controls */}
      <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] space-y-2.5">
        {/* Theme switcher */}
        <div
          role="group"
          aria-label="Color theme"
          className="grid grid-cols-2 p-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
        >
          <button
            type="button"
            onClick={() => onChangeTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`h-7 rounded-md text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
              theme === 'dark'
                ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Moon size={12} />
            <span>Dark</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTheme('light')}
            aria-pressed={theme === 'light'}
            className={`h-7 rounded-md text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
              theme === 'light'
                ? 'bg-[var(--bg-modal)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sun size={12} />
            <span>Light</span>
          </button>
        </div>

        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] text-[var(--text-muted)] font-mono-num">
            {totalTracks} {totalTracks === 1 ? 'song' : 'songs'} · {totalAlbums}{' '}
            {totalAlbums === 1 ? 'album' : 'albums'}
          </span>
          <button
            onClick={onRescan}
            disabled={scanning}
            title="Rescan local library"
            aria-label="Rescan local library"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-40 p-1 rounded"
          >
            <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
          </button>
        </div>

        <button
          onClick={() => {
            onOpenSources();
            onCloseMobile?.();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[12.5px] font-medium text-[var(--text-primary)] transition-colors border border-[var(--border-subtle)]"
        >
          <FolderPlus size={14} className="text-[var(--text-secondary)]" />
          <span>Local Music Folders</span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden md:block h-full shrink-0">{content}</div>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="md:hidden fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs flex animate-backdrop-in"
        >
          <div onClick={(e) => e.stopPropagation()} className="h-full animate-drawer-in">
            {content}
          </div>
        </div>
      )}
    </>
  );
}
