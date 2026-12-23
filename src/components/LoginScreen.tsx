import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { detectRepoFromLocation } from '../utils/japanese';

interface LoginScreenProps {
  loading: boolean;
  error: string | null;
  initialRepo?: string;
  onConnect: (owner: string, repo: string, token: string) => void;
}

export function LoginScreen({
  loading,
  error,
  initialRepo,
  onConnect,
}: LoginScreenProps) {
  const [repoInput, setRepoInput] = useState(
    () =>
      initialRepo ||
      detectRepoFromLocation(window.location.hostname, window.location.pathname),
  );
  useEffect(() => {
    if (initialRepo) {
      setRepoInput((prev) => prev || initialRepo);
    }
  }, [initialRepo]);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidationError(null);

    const trimmedRepo = repoInput.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
    const parts = trimmedRepo.split('/').filter(Boolean);
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      setValidationError('Format attendu : propriétaire/dépôt (ex: alice/jp-vocab).');
      return;
    }

    const trimmedToken = tokenInput.trim();
    if (!trimmedToken) {
      setValidationError('Veuillez saisir votre GitHub Fine-Grained Personal Access Token.');
      return;
    }

    onConnect(parts[0], parts[1], trimmedToken);
  }

  const displayedError = validationError ?? error;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#1e1e1e] px-4 py-8">
      <div className="w-full max-w-md border border-[#3e3e42] bg-[#252526] shadow-2xl">
        <div className="border-b border-[#3e3e42] px-6 py-5">
          <div className="flex items-center gap-2.5">
            <span className="font-jp text-2xl font-bold text-[#3794ff]">語</span>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[#e4e4e4]">
                Minimalist Japanese Vocabulary Trainer
              </h1>
              <p className="text-xs text-[#858585]">
                Apprentissage actif sans spoiler · Base GitHub directe
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div>
            <label
              htmlFor="github-repo"
              className="mb-1.5 block text-xs font-medium text-[#cccccc]"
            >
              Dépôt GitHub (owner/repo)
            </label>
            <input
              id="github-repo"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              disabled={loading}
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="utilisateur/mon-vocab-japonais"
              className="font-mono-ui min-h-[44px] w-full border border-[#3e3e42] bg-[#1e1e1e] px-3 py-2 text-sm text-[#e4e4e4] placeholder-[#6e6e6e] focus:border-[#007acc] focus:outline-none disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="github-token"
              className="mb-1.5 block text-xs font-medium text-[#cccccc]"
            >
              GitHub Fine-Grained Token
            </label>
            <div className="relative">
              <input
                id="github-token"
                name="password"
                type={showToken ? 'text' : 'password'}
                autoComplete="current-password"
                required
                disabled={loading}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="github_pat_..."
                className="font-mono-ui min-h-[44px] w-full border border-[#3e3e42] bg-[#1e1e1e] py-2 pl-3 pr-11 text-sm text-[#e4e4e4] placeholder-[#6e6e6e] focus:border-[#007acc] focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-1 top-1/2 flex min-h-[36px] min-w-[36px] -translate-y-1/2 items-center justify-center text-[#858585] hover:text-[#e4e4e4]"
                aria-label={showToken ? 'Masquer le token' : 'Afficher le token'}
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {displayedError && (
            <div
              role="alert"
              className="border border-[#f14c4c]/60 bg-[#3a1d1d] px-3 py-2.5 text-xs text-[#f8b4b4]"
            >
              {displayedError}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#0e639c] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1177bb] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Chargement de /source/ et /work/...</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                <span>Connexion au dépôt</span>
              </>
            )}
          </button>
        </form>

        <div className="space-y-2 border-t border-[#3e3e42] bg-[#1e1e1e]/60 px-6 py-4 text-xs text-[#858585]">
          <div className="flex items-start gap-2 text-[#a0a0a0]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#89d185]" />
            <span>
              <strong>Session persistante locale :</strong> le token est conservé dans{' '}
              <code className="font-mono-ui text-[#cccccc]">localStorage</code> sur ce navigateur pour éviter de vous reconnecter, et purgé à la déconnexion ou en cas d’erreur 401. Utilisez un Fine-Grained Token limité au seul dépôt cible avec une date d’expiration.
            </span>
          </div>
          <p>
            Permission requise sur le dépôt cible :{' '}
            <code className="font-mono-ui text-[#cccccc]">Contents: Read and write</code>.
            Les fichiers JSON doivent se trouver dans{' '}
            <code className="font-mono-ui text-[#cccccc]">/source/</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
