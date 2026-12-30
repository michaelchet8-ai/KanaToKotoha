import { BarChart3, BookOpen, Map } from 'lucide-react';
import { AppView } from '../types/course';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onContinue: () => void;
  hasNextNode: boolean;
  inSession?: boolean;
}

export function TopBar({
  activeView,
  onNavigate,
  onContinue,
  hasNextNode,
  inSession = false,
}: TopBarProps) {
  const navItems: { id: AppView; label: string; icon: typeof Map }[] = [
    { id: 'map', label: 'Ruta', icon: Map },
    { id: 'chart', label: 'Silabarios', icon: BookOpen },
    { id: 'progress', label: 'Progreso', icon: BarChart3 },
  ];

  return (
    <>
      <header
        className={`${
          inSession ? 'hidden sm:block ' : ''
        }sticky top-0 z-30 border-b border-zinc-900 bg-black/95 backdrop-blur-md`}
      >
        <div className="mx-auto flex h-14 max-w-[1140px] items-center justify-between gap-3 px-4 sm:h-16 sm:gap-8 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="font-display cursor-pointer whitespace-nowrap shrink-0 text-lg font-extrabold tracking-tight text-white transition-colors hover:text-[#58cc02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58cc02] sm:text-xl"
          >
            KanaToKotoha
          </button>

          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-5 sm:flex sm:gap-7"
          >
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative cursor-pointer whitespace-nowrap shrink-0 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58cc02] ${
                    isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 -bottom-[1px] left-0 h-[2px] rounded-full bg-[#58cc02]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={onContinue}
              className="btn-3d cursor-pointer whitespace-nowrap shrink-0 rounded-xl bg-[#58cc02] px-3.5 py-2 text-xs font-bold tracking-wide text-black shadow-[0_3px_0_#46a302] hover:bg-[#65d90a] active:shadow-[0_0_0_#46a302] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58cc02] focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:px-4 sm:text-sm sm:shadow-[0_4px_0_#46a302]"
            >
              {hasNextNode ? 'Continuar' : 'Repasar'}
            </button>
          </div>
        </div>
      </header>

      {!inSession && (
        <nav
          aria-label="Navegación móvil"
          className="fixed right-0 bottom-0 left-0 z-30 border-t border-zinc-900 bg-black/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
        >
          <div className="grid h-16 grid-cols-3">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative flex cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#58cc02] ${
                    isActive ? 'text-[#58cc02]' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-1/2 h-[2px] w-10 -translate-x-1/2 rounded-full bg-[#58cc02]"
                    />
                  )}
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
