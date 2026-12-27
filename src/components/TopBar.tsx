import { AppView } from '../types/course';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onContinue: () => void;
  hasNextNode: boolean;
}

export function TopBar({ activeView, onNavigate, onContinue, hasNextNode }: TopBarProps) {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'map', label: 'Ruta' },
    { id: 'chart', label: 'Silabarios' },
    { id: 'progress', label: 'Progreso' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-900 bg-black/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1140px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('map')}
          className="font-display cursor-pointer whitespace-nowrap shrink-0 text-xl font-extrabold tracking-tight text-white transition-colors hover:text-[#58cc02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58cc02]"
        >
          KanaRuta
        </button>

        <nav aria-label="Navegación principal" className="flex items-center gap-5 sm:gap-7">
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
            className="btn-3d cursor-pointer whitespace-nowrap shrink-0 rounded-xl bg-[#58cc02] px-4 py-2 text-xs font-bold tracking-wide text-black shadow-[0_4px_0_#46a302] hover:bg-[#65d90a] active:shadow-[0_0_0_#46a302] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58cc02] focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:text-sm"
          >
            {hasNextNode ? 'Continuar' : 'Repasar'}
          </button>
        </div>
      </div>
    </header>
  );
}
