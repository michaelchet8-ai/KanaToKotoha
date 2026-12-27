import { useCallback, useEffect, useState } from 'react';
import { BossReadingSession } from './components/BossReadingSession';
import { ChestModal } from './components/ChestModal';
import { CourseErrorScreen } from './components/CourseErrorScreen';
import { DevCodeModal } from './components/DevCodeModal';
import { KanaChartView } from './components/KanaChartView';
import { LearningMap } from './components/LearningMap';
import { LiveSrsSession } from './components/LiveSrsSession';
import { ProgressView } from './components/ProgressView';
import { TopBar } from './components/TopBar';
import { WordQuizSession } from './components/WordQuizSession';
import { loadCourseFromManifest } from './engine/loader';
import {
  createInitialProgress,
  findNextAvailableTarget,
  getSrsItemsProgress,
  loadProgressV2,
  recordChestOpened,
  recordNodeCompleted,
  recordScoredNodeAttempt,
  recordSrsItemUpdate,
  saveProgressV2,
} from './engine/progressEngine';
import {
  AppView,
  CourseValidationError,
  ItemProgressState,
  ParsedCourse,
  ParsedCourseModule,
  ParsedCourseNode,
  UserProgressV2,
} from './types/course';
import { initSpeechVoices, playSfx, stopJapaneseSpeech } from './utils/audio';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; errors: CourseValidationError[] }
  | { status: 'ready'; course: ParsedCourse };

interface ActiveTarget {
  moduleId: string;
  nodeId: string;
}

export default function App() {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [progress, setProgress] = useState<UserProgressV2>(() => loadProgressV2());
  const [activeView, setActiveView] = useState<AppView>('map');
  const [activeModuleId, setActiveModuleId] = useState<string>('');
  const [activeTarget, setActiveTarget] = useState<ActiveTarget | null>(null);
  const [openChestModuleId, setOpenChestModuleId] = useState<string | null>(null);
  const [devModalOpen, setDevModalOpen] = useState(false);

  const loadCourse = useCallback(async () => {
    setLoadState({ status: 'loading' });
    const result = await loadCourseFromManifest('/courses/manifest.json');
    if (!result.ok) {
      setLoadState({ status: 'error', errors: result.errors });
      return;
    }
    setLoadState({ status: 'ready', course: result.course });
    setActiveModuleId((prev) =>
      result.course.modules.some((m) => m.id === prev)
        ? prev
        : result.course.modules[0]?.id ?? ''
    );
  }, []);

  useEffect(() => {
    initSpeechVoices();
    void loadCourse();
  }, [loadCourse]);

  useEffect(() => {
    saveProgressV2(progress);
  }, [progress]);

  const handleToggleMute = useCallback(() => {
    setProgress((prev) => {
      const nextMuted = !prev.soundMuted;
      if (nextMuted) stopJapaneseSpeech();
      return { ...prev, soundMuted: nextMuted };
    });
  }, []);

  const handleToggleDevMode = useCallback(() => {
    setProgress((prev) => {
      const nextDev = !prev.devMode;
      playSfx('click', prev.soundMuted);
      return { ...prev, devMode: nextDev };
    });
  }, []);

  useEffect(() => {
    const pressed = new Set<string>();
    const onKeyDown = (ev: KeyboardEvent) => {
      const key = ev.key.toLowerCase();
      if (!ev.ctrlKey) {
        pressed.clear();
        return;
      }
      if (key === 'p' || key === 'i') {
        pressed.add(key);
        ev.preventDefault();
        if (pressed.has('p') && pressed.has('i')) {
          pressed.clear();
          setDevModalOpen(true);
        }
      }
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      const key = ev.key.toLowerCase();
      if (key === 'control') {
        pressed.clear();
      } else {
        pressed.delete(key);
      }
    };
    const onBlur = () => pressed.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handleOpenNode = useCallback(
    (mod: ParsedCourseModule, node: ParsedCourseNode) => {
      playSfx('click', progress.soundMuted);
      setActiveModuleId(mod.id);
      setActiveTarget({ moduleId: mod.id, nodeId: node.id });
    },
    [progress.soundMuted]
  );

  const handleExitSession = useCallback(() => {
    stopJapaneseSpeech();
    setActiveTarget(null);
    setActiveView('map');
  }, []);

  const handleNavigate = useCallback((view: AppView) => {
    stopJapaneseSpeech();
    setActiveTarget(null);
    setActiveView(view);
  }, []);

  const handleSaveSrsItems = useCallback(
    (
      moduleId: string,
      nodeId: string,
      itemsById: Record<string, ItemProgressState>,
      incrementReview: boolean
    ) => {
      setProgress((prev) =>
        recordSrsItemUpdate(prev, moduleId, nodeId, itemsById, incrementReview)
      );
    },
    []
  );

  const handleCompleteSrs = useCallback((moduleId: string, nodeId: string) => {
    setProgress((prev) => recordNodeCompleted(prev, moduleId, nodeId));
  }, []);

  const handleFinishScoredNode = useCallback(
    (moduleId: string, nodeId: string, scoreRatio: number, passed: boolean) => {
      setProgress((prev) =>
        recordScoredNodeAttempt(prev, moduleId, nodeId, scoreRatio, passed)
      );
    },
    []
  );

  const handleClaimChest = useCallback((moduleId: string) => {
    setProgress((prev) => recordChestOpened(prev, moduleId));
    setOpenChestModuleId(null);
  }, []);

  const handleResetProgress = useCallback(() => {
    stopJapaneseSpeech();
    setProgress(createInitialProgress());
    setActiveTarget(null);
    setOpenChestModuleId(null);
    setActiveView('map');
    if (loadState.status === 'ready') {
      setActiveModuleId(loadState.course.modules[0]?.id ?? '');
    }
  }, [loadState]);

  if (loadState.status === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-4 text-center">
        <p className="font-display text-2xl font-extrabold text-white">KanaToKotoha</p>
        <p className="mt-2 text-sm text-zinc-400">Cargando y validando curso JSON...</p>
      </div>
    );
  }

  if (loadState.status === 'error') {
    return <CourseErrorScreen errors={loadState.errors} onRetry={loadCourse} />;
  }

  const course = loadState.course;
  const nextTarget = findNextAvailableTarget(course, progress);

  const activeModule = activeTarget
    ? course.modules.find((m) => m.id === activeTarget.moduleId)
    : undefined;
  const activeNode =
    activeModule && activeTarget
      ? activeModule.nodes.find((n) => n.id === activeTarget.nodeId)
      : undefined;

  const chestModule = openChestModuleId
    ? course.modules.find((m) => m.id === openChestModuleId)
    : undefined;

  const handleContinue = () => {
    if (nextTarget) {
      handleOpenNode(nextTarget.module, nextTarget.node);
    } else if (course.modules[0]?.nodes[0]) {
      handleOpenNode(course.modules[0], course.modules[0].nodes[0]);
    }
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100">
      <TopBar
        activeView={activeView}
        onNavigate={handleNavigate}
        onContinue={handleContinue}
        hasNextNode={Boolean(nextTarget)}
      />

      <main className="pb-20 sm:pb-0">
        {activeModule && activeNode && activeNode.type === 'live_srs' ? (
          <LiveSrsSession
            module={activeModule}
            node={activeNode}
            matchMode={course.defaults.romajiMatchMode}
            savedItems={getSrsItemsProgress(progress, activeModule.id, activeNode.id)}
            nodeCompleted={Boolean(
              progress.modules[activeModule.id]?.nodes[activeNode.id]?.completed
            )}
            muted={progress.soundMuted}
            onToggleMute={handleToggleMute}
            onSaveItems={handleSaveSrsItems}
            onComplete={handleCompleteSrs}
            onExit={handleExitSession}
          />
        ) : activeModule && activeNode && activeNode.type === 'word_quiz' ? (
          <WordQuizSession
            module={activeModule}
            node={activeNode}
            matchMode={course.defaults.romajiMatchMode}
            muted={progress.soundMuted}
            onToggleMute={handleToggleMute}
            onFinish={handleFinishScoredNode}
            onExit={handleExitSession}
          />
        ) : activeModule && activeNode && activeNode.type === 'boss_blocks' ? (
          <BossReadingSession
            module={activeModule}
            node={activeNode}
            matchMode={course.defaults.romajiMatchMode}
            muted={progress.soundMuted}
            onToggleMute={handleToggleMute}
            onFinish={handleFinishScoredNode}
            onExit={handleExitSession}
          />
        ) : (
          <>
            {activeView === 'map' && (
              <LearningMap
                course={course}
                progress={progress}
                activeModuleId={activeModuleId}
                onSelectModule={setActiveModuleId}
                onOpenNode={handleOpenNode}
                onOpenChest={(mod) => setOpenChestModuleId(mod.id)}
                onToggleMute={handleToggleMute}
                onToggleDevMode={handleToggleDevMode}
              />
            )}
            {activeView === 'chart' && (
              <KanaChartView
                course={course}
                progress={progress}
                defaultModuleId={activeModuleId}
                onToggleMute={handleToggleMute}
              />
            )}
            {activeView === 'progress' && (
              <ProgressView
                course={course}
                progress={progress}
                onOpenNode={handleOpenNode}
                onToggleMute={handleToggleMute}
                onResetProgress={handleResetProgress}
              />
            )}
          </>
        )}
      </main>

      {chestModule?.milestoneChest && (
        <ChestModal
          chest={chestModule.milestoneChest}
          muted={progress.soundMuted}
          onClaim={() => handleClaimChest(chestModule.id)}
        />
      )}

      {devModalOpen && (
        <DevCodeModal
          isDevModeActive={progress.devMode}
          onSuccess={() => {
            handleToggleDevMode();
            setDevModalOpen(false);
          }}
          onClose={() => setDevModalOpen(false)}
        />
      )}
    </div>
  );
}
