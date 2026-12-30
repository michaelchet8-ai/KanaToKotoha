import { useEffect } from 'react';
import { Gift } from 'lucide-react';
import { MilestoneChest } from '../types/course';
import { playSfx } from '../utils/audio';
import { resolveAppUrl } from '../utils/paths';
import { MultimediaPreview } from './MultimediaPreview';

interface ChestModalProps {
  chest: MilestoneChest;
  muted: boolean;
  onClaim: () => void;
}

export function ChestModal({ chest, muted, onClaim }: ChestModalProps) {
  useEffect(() => {
    playSfx('chest', muted);
  }, [muted]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chest-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div className="animate-pop-in w-full max-w-md rounded-3xl border border-amber-500/40 bg-[#101114] p-7 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-36 w-36 items-center justify-center">
          {chest.multimedia ? (
            <MultimediaPreview
              src={chest.multimedia}
              alt="Cofre de recompensa desbloqueado"
              className="h-full w-full object-contain animate-soft-float"
            />
          ) : chest.imageUrl ? (
            <img
              src={resolveAppUrl(chest.imageUrl)}
              alt="Cofre de recompensa desbloqueado"
              referrerPolicy="no-referrer"
              className={
                chest.imageUrl.includes('pngwing.com_b8c03d5f')
                  ? 'h-28 w-28 object-contain animate-soft-float [filter:brightness(0)_saturate(100%)_invert(68%)_sepia(100%)_saturate(500%)]'
                  : 'h-full w-full object-contain mix-blend-lighten animate-soft-float'
              }
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-amber-500/20 text-amber-400">
              <Gift className="h-12 w-12" />
            </div>
          )}
        </div>
        <p className="text-xs font-bold tracking-wider text-amber-400 uppercase">
          Cofre abierto
        </p>
        <h2
          id="chest-modal-title"
          className="font-display mt-2 text-2xl font-extrabold text-white"
        >
          {chest.rewardTitle}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-300">
          {chest.rewardText}
        </p>
        <button
          type="button"
          onClick={onClaim}
          className="btn-3d mt-6 w-full cursor-pointer rounded-2xl bg-[#ffc800] px-6 py-3.5 text-sm font-extrabold text-[#1c1500] shadow-[0_5px_0_#c99700] hover:bg-[#ffd433] active:shadow-[0_0_0_#c99700] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          ¡Continuar hacia el Jefe Final!
        </button>
      </div>
    </div>
  );
}
