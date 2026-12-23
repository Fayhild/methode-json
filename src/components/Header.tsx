import {
  Check,
  HelpCircle,
  LayoutList,
  LogOut,
  Maximize2,
  RefreshCw,
  Save,
  Undo2,
} from 'lucide-react';
import type { ActiveTab, ViewMode, WorkFileState } from '../types';
import type { DirtyState } from '../utils/vocabState';

interface HeaderProps {
  repoSlug: string;
  workFiles: WorkFileState[];
  wordCountsByFile: Record<string, number>;
  knownCount: number;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  dirtyState: DirtyState;
  saving: boolean;
  reloading: boolean;
  canUndo: boolean;
  viewMode: ViewMode;
  onToggleViewMode: () => void;
  onSave: () => void;
  onUndo: () => void;
  onReload: () => void;
  onOpenShortcuts: () => void;
  onDisconnect: () => void;
}

export function Header({
  repoSlug,
  workFiles,
  wordCountsByFile,
  knownCount,
  activeTab,
  onSelectTab,
  dirtyState,
  saving,
  reloading,
  canUndo,
  viewMode,
  onToggleViewMode,
  onSave,
  onUndo,
  onReload,
  onOpenShortcuts,
  onDisconnect,
}: HeaderProps) {
  const dirtySet = new Set(dirtyState.dirtyWorkFiles);

  return (
    <header className="sticky top-0 z-30 border-b border-[#3e3e42] bg-[#252526]">
      {/* Top Action Bar */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="font-jp text-lg font-bold text-[#3794ff]">語</span>
          <span className="font-mono-ui truncate text-xs text-[#a0a0a0] sm:text-sm">
            {repoSlug}
          </span>

          {/* VSCode Save Status Indicator */}
          {saving ? (
            <span className="inline-flex items-center gap-1.5 border border-[#3794ff]/40 bg-[#094771]/40 px-2 py-0.5 text-xs text-[#9cdcfe]">
              <RefreshCw className="h-3 w-3 animate-spin" />
              <span>Enregistrement...</span>
            </span>
          ) : dirtyState.hasUnsavedChanges ? (
            <span
              className="inline-flex items-center gap-1.5 border border-[#cca700]/40 bg-[#3a3000]/50 px-2 py-0.5 text-xs font-medium text-[#f5d061]"
              title={`${dirtyState.dirtyCount} fichier(s) modifié(s) en mémoire`}
            >
              <span>● Non enregistré</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 border border-[#388a34]/40 bg-[#1b2e1b]/50 px-2 py-0.5 text-xs text-[#89d185]">
              <span>Enregistré</span>
              <Check className="h-3 w-3" />
            </span>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onSave}
            disabled={saving || !dirtyState.hasUnsavedChanges}
            title="Enregistrer sur GitHub (Ctrl + S)"
            className={`flex min-h-[40px] items-center gap-1.5 px-3 text-xs font-medium transition-colors sm:min-h-[34px] ${
              dirtyState.hasUnsavedChanges
                ? 'bg-[#0e639c] text-white hover:bg-[#1177bb]'
                : 'border border-[#3e3e42] bg-[#2d2d30] text-[#858585]'
            } disabled:cursor-not-allowed disabled:opacity-60`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>Enregistrer</span>
            <kbd className="font-mono-ui hidden text-[10px] opacity-80 md:inline">
              Ctrl+S
            </kbd>
          </button>

          {activeTab.kind === 'list' && (
            <button
              type="button"
              onClick={onToggleViewMode}
              title={
                viewMode === 'list'
                  ? 'Passer en vue Focus (1 mot à la fois)'
                  : 'Revenir à la vue Liste continue'
              }
              className="flex min-h-[40px] items-center gap-1.5 border border-[#3e3e42] bg-[#2d2d30] px-2.5 text-xs text-[#cccccc] hover:bg-[#3e3e42] sm:min-h-[34px]"
            >
              {viewMode === 'list' ? (
                <>
                  <Maximize2 className="h-3.5 w-3.5 text-[#3794ff]" />
                  <span>Focus</span>
                </>
              ) : (
                <>
                  <LayoutList className="h-3.5 w-3.5 text-[#3794ff]" />
                  <span>Liste</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Annuler la dernière action (Ctrl + Z)"
            aria-label="Annuler la dernière action"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-[#3e3e42] bg-[#2d2d30] text-[#cccccc] hover:bg-[#3e3e42] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[34px] sm:min-w-[34px]"
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onReload}
            disabled={reloading || saving}
            title="Recharger depuis GitHub"
            aria-label="Recharger depuis GitHub"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-[#3e3e42] bg-[#2d2d30] text-[#cccccc] hover:bg-[#3e3e42] disabled:opacity-40 sm:min-h-[34px] sm:min-w-[34px]"
          >
            <RefreshCw className={`h-4 w-4 ${reloading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Raccourcis clavier"
            aria-label="Raccourcis clavier"
            className="hidden min-h-[34px] min-w-[34px] items-center justify-center border border-[#3e3e42] bg-[#2d2d30] text-[#cccccc] hover:bg-[#3e3e42] sm:flex"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onDisconnect}
            title="Déconnexion (supprimer le token local et vider la mémoire)"
            aria-label="Déconnexion"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center border border-[#3e3e42] bg-[#2d2d30] text-[#cccccc] hover:bg-[#4b2323] hover:text-[#f8b4b4] sm:min-h-[34px] sm:min-w-[34px]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* VSCode-style Tab Bar */}
      <nav
        aria-label="Listes de vocabulaire"
        className="mx-auto flex max-w-6xl items-center overflow-x-auto border-t border-[#2d2d30] bg-[#2d2d30]/60 px-2 sm:px-4"
      >
        {workFiles.map((file) => {
          const isActive =
            activeTab.kind === 'list' && activeTab.filename === file.filename;
          const isDirty = dirtySet.has(file.filename);
          const count = wordCountsByFile[file.filename] ?? file.words.length;

          return (
            <button
              key={file.filename}
              type="button"
              onClick={() => onSelectTab({ kind: 'list', filename: file.filename })}
              className={`flex min-h-[42px] shrink-0 items-center gap-2 border-b-2 px-3.5 py-2 text-xs font-medium transition-colors sm:min-h-[36px] ${
                isActive
                  ? 'border-[#007acc] bg-[#1e1e1e] text-[#ffffff]'
                  : 'border-transparent text-[#969696] hover:bg-[#2a2d2e] hover:text-[#cccccc]'
              }`}
            >
              <span>{file.label}</span>
              <span className="font-mono-ui text-[11px] text-[#858585]">
                {count}
              </span>
              {isDirty && (
                <span className="text-[#f5d061]" aria-label="Modifié">
                  ●
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onSelectTab({ kind: 'known' })}
          className={`flex min-h-[42px] shrink-0 items-center gap-2 border-b-2 px-3.5 py-2 text-xs font-medium transition-colors sm:min-h-[36px] ${
            activeTab.kind === 'known'
              ? 'border-[#89d185] bg-[#1e1e1e] text-[#ffffff]'
              : 'border-transparent text-[#969696] hover:bg-[#2a2d2e] hover:text-[#cccccc]'
          }`}
        >
          <span>Connus</span>
          <span className="font-mono-ui text-[11px] text-[#89d185]">
            {knownCount}
          </span>
          {dirtyState.dirtyKnown && (
            <span className="text-[#f5d061]" aria-label="Modifié">
              ●
            </span>
          )}
        </button>
      </nav>
    </header>
  );
}
