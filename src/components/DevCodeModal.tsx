import { FormEvent, useEffect, useRef, useState } from 'react';
import { Lock, X } from 'lucide-react';

const DEV_ACCESS_CODE = 'BHT156';

interface DevCodeModalProps {
  isDevModeActive: boolean;
  onSuccess: () => void;
  onClose: () => void;
}

export function DevCodeModal({ isDevModeActive, onSuccess, onClose }: DevCodeModalProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim() === DEV_ACCESS_CODE) {
      setError(false);
      onSuccess();
      return;
    }
    setError(true);
    setShakeKey((k) => k + 1);
    setCode('');
    inputRef.current?.focus();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dev-code-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        key={shakeKey}
        onClick={(e) => e.stopPropagation()}
        className={`animate-pop-in w-full max-w-sm rounded-2xl border bg-[#111419] p-6 shadow-2xl ${
          error ? 'animate-shake border-rose-500/60' : 'border-zinc-700'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 id="dev-code-title" className="font-display text-lg font-bold text-white">
              Modo desarrollador
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-zinc-300">
          {isDevModeActive
            ? 'Ingresa el código para desactivar el modo desarrollador.'
            : 'Ingresa el código para activar el modo desarrollador.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-4">
          <label htmlFor="dev-code-input" className="sr-only">
            Código de acceso
          </label>
          <input
            ref={inputRef}
            id="dev-code-input"
            type="password"
            autoComplete="off"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError(false);
            }}
            placeholder="Ingresa el código..."
            className={`w-full rounded-xl border-2 bg-black px-4 py-3 text-center font-mono text-base font-bold tracking-widest text-white placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-zinc-600 focus:outline-none ${
              error
                ? 'border-rose-500/70 focus:border-rose-500'
                : 'border-zinc-700 focus:border-amber-400'
            }`}
          />
          {error && (
            <p role="alert" className="mt-2 text-center text-xs font-semibold text-rose-400">
              Código incorrecto.
            </p>
          )}
          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!code.trim()}
              className="cursor-pointer rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-[#1c1500] hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
            >
              {isDevModeActive ? 'Desactivar' : 'Activar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
