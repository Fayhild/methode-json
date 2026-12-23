import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string; desc: string }> = [
  { keys: '↑ / ↓  ou  K / J', desc: 'Mot précédent / suivant' },
  { keys: '← / →', desc: 'Mot précédent / suivant (vue Focus)' },
  { keys: 'Entrée  ou  Espace', desc: 'Action principale (Jisho ou Traductions selon le mode)' },
  { keys: 'R', desc: 'Afficher / masquer la lecture (ou révéler le mot en Reverse)' },
  { keys: 'T', desc: 'Afficher / masquer les traductions du mot courant' },
  { keys: 'V', desc: 'Activer / désactiver le mode Reverse (traductions en premier)' },
  { keys: 'F', desc: 'Basculer entre la vue Liste et la vue Focus' },
  { keys: '+  ou  *', desc: 'Ajouter une étoile de difficulté (*)' },
  { keys: '-', desc: 'Retirer une étoile de difficulté' },
  { keys: '0 – 9', desc: 'Saisir directement le nombre d’étoiles (ex. 5, 42)' },
  { keys: 'M', desc: 'Poser / retirer un marque-page' },
  { keys: 'B', desc: 'Aller au marque-page suivant (en boucle)' },
  { keys: 'I', desc: 'Copier le prompt IA dans le presse-papier' },
  { keys: 'Ctrl + Suppr / Retour', desc: 'Marquer comme connu (→ known.json)' },
  { keys: 'Shift + Suppr / Retour', desc: 'Marquer comme connu (→ known.json)' },
  { keys: '/', desc: 'Aller à la barre de recherche' },
  { keys: '?', desc: 'Ouvrir / fermer cette aide des raccourcis' },
  { keys: 'Échap', desc: 'Fermer la modale / quitter la saisie' },
  { keys: 'Ctrl + Z  /  Cmd + Z', desc: 'Annuler la dernière action' },
  { keys: 'Ctrl + S  /  Cmd + S', desc: 'Enregistrer (commit) sur GitHub' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Raccourcis clavier"
        className="flex max-h-[85vh] w-full max-w-lg flex-col border border-[#3e3e42] bg-[#252526] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#3e3e42] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#e4e4e4]">
            Raccourcis clavier
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[36px] min-w-[36px] items-center justify-center text-[#858585] hover:bg-[#2d2d30] hover:text-[#e4e4e4]"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-[#2d2d30] overflow-y-auto px-4 py-2">
          {SHORTCUTS.map((item) => (
            <div
              key={item.keys}
              className="flex items-center justify-between gap-4 py-2.5 text-sm"
            >
              <span className="text-[#cccccc]">{item.desc}</span>
              <kbd className="font-mono-ui shrink-0 border border-[#3e3e42] bg-[#1e1e1e] px-2 py-0.5 text-xs text-[#9cdcfe]">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
