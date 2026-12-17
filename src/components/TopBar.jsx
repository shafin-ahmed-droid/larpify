import { useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Menu,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

export function TopBar({
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  breadcrumb,
  onNavigate,
  searchQuery,
  onSearchChange,
  onFocusSearch,
  onOpenSources,
  onOpenMobileMenu,
  onRescan,
  scanning,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    const handleKey = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        onFocusSearch();
      } else if (!typing && e.key === '/') {
        e.preventDefault();
        inputRef.current?.focus();
        onFocusSearch();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onFocusSearch]);

  return (
    <header className="min-h-[62px] pt-[env(safe-area-inset-top)] shrink-0 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 border-b border-[var(--border-subtle)] glass-panel sticky top-0 z-20">
      {/* Left: Mobile Menu + Back/Forward + Breadcrumb + Search Bar */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 flex-1 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden w-8 h-8 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-primary)] shrink-0"
        >
          <Menu size={17} />
        </button>

        <div className="hidden sm:flex items-center gap-1 shrink-0">
          <button
            onClick={onBack}
            disabled={!canGoBack}
            aria-label="Go back"
            className="w-8 h-8 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 flex items-center justify-center text-[var(--text-primary)] transition-colors"
          >
            <ChevronLeft size={17} />
          </button>
          <button
            onClick={onForward}
            disabled={!canGoForward}
            aria-label="Go forward"
            className="w-8 h-8 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 flex items-center justify-center text-[var(--text-primary)] transition-colors"
          >
            <ChevronRight size={17} />
          </button>
        </div>

        {/* Section indicator breadcrumb */}
        {breadcrumb && (
          <nav
            aria-label="Current section"
            className="hidden lg:flex items-center gap-1.5 text-[12.5px] text-[var(--text-muted)] min-w-0 max-w-[260px] pr-1"
          >
            {breadcrumb.parentLabel && breadcrumb.parentRoute ? (
              <>
                <button
                  onClick={() => onNavigate(breadcrumb.parentRoute)}
                  className="hover:text-[var(--text-primary)] transition-colors shrink-0 whitespace-nowrap"
                >
                  {breadcrumb.parentLabel}
                </button>
                <span aria-hidden="true" className="shrink-0">/</span>
              </>
            ) : null}
            <span className="font-semibold text-[var(--text-primary)] truncate">
              {breadcrumb.label}
            </span>
          </nav>
        )}

        {/* Frosted Search Bar */}
        <div className="relative flex-1 min-w-0 max-w-[420px]">
          <Search
            size={15}
            aria-hidden="true"
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
          />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onFocus={onFocusSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search local music library"
            placeholder="Search songs, albums, artists..."
            className="w-full h-9 pl-9 pr-9 md:pr-14 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] focus:bg-[var(--bg-surface-active)] border border-[var(--border-subtle)] focus:border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors"
          />
          {searchQuery ? (
            <button
              onClick={() => {
                onSearchChange('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-active)] flex items-center justify-center text-[var(--text-primary)]"
            >
              <X size={12} />
            </button>
          ) : (
            <span className="hidden md:inline-block absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono-num text-[var(--text-muted)] bg-[var(--bg-surface)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] pointer-events-none">
              ⌘K
            </span>
          )}
        </div>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2 shrink-0">
        {scanning && (
          <span
            role="status"
            aria-live="polite"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11.5px] font-medium"
          >
            <RefreshCw size={11} className="animate-spin" />
            <span>Scanning</span>
          </span>
        )}
        <button
          onClick={onRescan}
          disabled={scanning}
          title="Rescan local files"
          aria-label={scanning ? 'Scanning local files' : 'Refresh library'}
          className="h-8 px-3 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 transition-colors disabled:opacity-40"
        >
          <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">{scanning ? 'Scanning' : 'Refresh'}</span>
        </button>
        <button
          onClick={onOpenSources}
          aria-label="Add or manage local music folders"
          className="h-8 px-3.5 rounded-full btn-primary text-[12.5px] font-semibold flex items-center gap-1.5 transition-opacity shadow-sm"
        >
          <FolderPlus size={14} />
          <span className="hidden sm:inline">Add Music</span>
        </button>
      </div>
    </header>
  );
}
