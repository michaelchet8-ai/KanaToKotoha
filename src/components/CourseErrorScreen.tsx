import { AlertTriangle, RotateCcw } from 'lucide-react';
import { CourseValidationError } from '../types/course';

interface CourseErrorScreenProps {
  errors: CourseValidationError[];
  onRetry: () => void;
}

export function CourseErrorScreen({ errors, onRetry }: CourseErrorScreenProps) {
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 py-12">
      <div className="w-full rounded-3xl border border-rose-500/40 bg-[#140b0c] p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white">
              Error al validar el JSON del curso
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-zinc-300">
              Se detectaron {errors.length} {errors.length === 1 ? 'problema' : 'problemas'} en{' '}
              <span className="font-mono text-zinc-100">/courses/manifest.json</span> o sus módulos.
              Corrige los campos indicados y vuelve a cargar.
            </p>
          </div>
        </div>

        <ul className="mt-6 divide-y divide-rose-500/20 overflow-hidden rounded-2xl border border-rose-500/25 bg-black/50">
          {errors.map((err, idx) => (
            <li key={`${err.path}-${idx}`} className="px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-rose-300">
                <span>{err.path}</span>
                {err.moduleId && (
                  <span className="text-zinc-400">· módulo: {err.moduleId}</span>
                )}
                {err.nodeId && (
                  <span className="text-zinc-400">· nodo: {err.nodeId}</span>
                )}
              </div>
              <p className="mt-1 text-zinc-100">{err.message}</p>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onRetry}
            className="btn-3d inline-flex cursor-pointer items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-bold text-white shadow-[0_4px_0_#be123c] hover:bg-rose-400"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reintentar carga</span>
          </button>
        </div>
      </div>
    </div>
  );
}
