import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShoppingBag,
  Star,
  Trophy,
} from 'lucide-react';
import {
  loadSoloHighScores,
  saveSoloHighScore,
  type SoloGameId,
} from '../data/storage';
import { getStudentCoins } from '../domain/shopCatalog';
import { playSoundEffect } from '../domain/sound';
import type { StudentProfile } from '../domain/types';
import { ConfettiBurst } from './ConfettiBurst';
import { CoinSvg } from './ShopItemArt';
import { NeonNameTag, StudentAvatar } from './StudentAvatar';
import { SoloBumper3D } from './solo/SoloBumper3D';
import { SoloCatch3D } from './solo/SoloCatch3D';
import { SoloMemory3D } from './solo/SoloMemory3D';
import { SoloMeteor3D } from './solo/SoloMeteor3D';
import {
  getDifficultyTuning,
  SoloRunner3D,
  type SoloDifficulty,
} from './solo/SoloRunner3D';
import { SoloSlide3D } from './solo/SoloSlide3D';
import { SoloStack3D } from './solo/SoloStack3D';
import { SoloWhack3D } from './solo/SoloWhack3D';

export interface SoloArcadePanelProps {
  student: StudentProfile;
  muted: boolean;
  onEarnCoins: (earnedCoins: number) => void;
  onOpenShop?: () => void;
  onPlayingChange?: (isPlaying: boolean) => void;
}

interface SoloGameMeta {
  id: SoloGameId;
  code: string;
  title: string;
  stars: number;
  blockGradient: string;
}

const SOLO_GAMES: SoloGameMeta[] = [
  {
    id: 'runner',
    code: 'S1',
    title: '3D 황금 달리기',
    stars: 2,
    blockGradient: 'from-[#FDE047] to-[#F59E0B]',
  },
  {
    id: 'whack',
    code: 'S2',
    title: '슬라임 팡팡',
    stars: 1,
    blockGradient: 'from-[#86EFAC] to-[#16A34A]',
  },
  {
    id: 'catch',
    code: 'S3',
    title: '하늘 별 받기',
    stars: 1,
    blockGradient: 'from-[#7DD3FC] to-[#0284C7]',
  },
  {
    id: 'stack',
    code: 'S4',
    title: '무지개 블록 쌓기',
    stars: 3,
    blockGradient: 'from-[#C4B5FD] to-[#7C3AED]',
  },
  {
    id: 'memory',
    code: 'S5',
    title: '보물 카드 짝찾기',
    stars: 1,
    blockGradient: 'from-[#FDBA74] to-[#EA580C]',
  },
  {
    id: 'meteor',
    code: 'S6',
    title: '로켓 부스터 슈터',
    stars: 2,
    blockGradient: 'from-[#A5B4FC] to-[#4F46E5]',
  },
  {
    id: 'bumper',
    code: 'S7',
    title: '범퍼 아레나 팡팡',
    stars: 2,
    blockGradient: 'from-[#F9A8D4] to-[#DB2777]',
  },
  {
    id: 'slide',
    code: 'S8',
    title: '무지개 터보 슬라이드',
    stars: 3,
    blockGradient: 'from-[#5EEAD4] to-[#0D9488]',
  },
];

function SoloGameIconSvg({
  id,
  className = 'h-22 w-22 sm:h-24 sm:w-24',
}: {
  id: SoloGameId;
  className?: string;
}) {
  switch (id) {
    case 'runner':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M12 40 L20 10 L28 10 L36 40 Z" fill="#FFFBEB" stroke="#1e293b" strokeWidth="2.6" strokeLinejoin="round" />
          <line x1="24" y1="14" x2="24" y2="36" stroke="#EA580C" strokeWidth="2.6" strokeDasharray="4 3" />
          <circle cx="24" cy="24" r="7" fill="#FACC15" stroke="#1e293b" strokeWidth="2.6" />
        </svg>
      );
    case 'whack':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path
            d="M24 8 C27 13 30 14 28 18 C36 19 41 25 41 33 C41 39 34 41 24 41 C14 41 7 39 7 33 C7 25 12 19 20 18 C18 14 21 12 24 8 Z"
            fill="#4ADE80"
            stroke="#1e293b"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="30" r="2.6" fill="#1e293b" />
          <circle cx="30" cy="30" r="2.6" fill="#1e293b" />
          <path d="M20 34 Q24 37 28 34" fill="none" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'catch':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <polygon
            points="24,6 28.2,15.8 39,16.8 30.8,23.8 33.2,34.4 24,28.8 14.8,34.4 17.2,23.8 9,16.8 19.8,15.8"
            fill="#FACC15"
            stroke="#1e293b"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M10 39 H38" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'stack':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="8" y="32" width="32" height="8" rx="2" fill="#FB7185" stroke="#1e293b" strokeWidth="2.6" />
          <rect x="11" y="23" width="26" height="8" rx="2" fill="#FACC15" stroke="#1e293b" strokeWidth="2.6" />
          <rect x="14" y="14" width="20" height="8" rx="2" fill="#4ADE80" stroke="#1e293b" strokeWidth="2.6" />
          <rect x="18" y="6" width="12" height="7" rx="2" fill="#38BDF8" stroke="#1e293b" strokeWidth="2.6" />
        </svg>
      );
    case 'memory':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="8" y="10" width="18" height="24" rx="3" fill="#92400E" stroke="#1e293b" strokeWidth="2.6" />
          <rect x="22" y="14" width="18" height="24" rx="3" fill="#FEF9C3" stroke="#1e293b" strokeWidth="2.6" />
          <polygon
            points="31,20 33,24.6 38,25.2 34.2,28.4 35.4,33.2 31,30.6 26.6,33.2 27.8,28.4 24,25.2 29,24.6"
            fill="#FACC15"
            stroke="#1e293b"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'meteor':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M24 6 L34 27 L24 22 L14 27 Z" fill="#38BDF8" stroke="#1e293b" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M19 28 L24 41 L29 28 Z" fill="#FACC15" stroke="#1e293b" strokeWidth="2.4" strokeLinejoin="round" />
          <circle cx="37" cy="14" r="5.5" fill="#F472B6" stroke="#1e293b" strokeWidth="2.4" />
        </svg>
      );
    case 'bumper':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="17" fill="#FEF3C7" stroke="#1e293b" strokeWidth="3" />
          <circle cx="19" cy="22" r="6.5" fill="#EC4899" stroke="#1e293b" strokeWidth="2.4" />
          <circle cx="31" cy="27" r="5.5" fill="#4ADE80" stroke="#1e293b" strokeWidth="2.4" />
        </svg>
      );
    case 'slide':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M8 38 Q24 8 40 38" fill="none" stroke="#FB7185" strokeWidth="5" strokeLinecap="round" />
          <path d="M12 38 Q24 16 36 38" fill="none" stroke="#FACC15" strokeWidth="5" strokeLinecap="round" />
          <path d="M16 38 Q24 24 32 38" fill="none" stroke="#38BDF8" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
  }
}

interface SoloFinishState {
  gameId: SoloGameId;
  score: number;
  summary: string;
  earnedCoins: number;
  isNewRecord: boolean;
}

/**
 * 재사용 가능한 혼자 놀기 3D 오락실 패널
 * - 5종 3D 미니게임 허브 + 실제 3D 플레이 + 결과/코인 지급/Space 즉시 재시작
 * - /play 학생 통합 화면 및 /solo 독립 페이지에서 공용 사용
 */
export function SoloArcadePanel({
  student,
  muted,
  onEarnCoins,
  onOpenShop,
  onPlayingChange,
}: SoloArcadePanelProps) {
  const [activeGameId, setActiveGameId] = useState<SoloGameId | null>(null);
  const [difficulty, setDifficulty] = useState<SoloDifficulty>('normal');
  const [playKey, setPlayKey] = useState<number>(0);
  const [finishState, setFinishState] = useState<SoloFinishState | null>(null);
  const [highScores, setHighScores] = useState<Record<SoloGameId, number>>(() =>
    loadSoloHighScores(),
  );
  const [confettiKey, setConfettiKey] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const stageOverlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        const target = stageOverlayRef.current ?? document.documentElement;
        if (target.requestFullscreen) {
          await target.requestFullscreen();
        }
      }
    } catch {
      // 일부 모바일 브라우저는 Fullscreen API 미지원 (이미 풀-뷰포트 오버레이로 꽉 차 있음)
    }
  };

  const exitActiveGame = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setActiveGameId(null);
    setFinishState(null);
  };

  // 실제 3D 게임 플레이 중인지 여부를 상위에 알림
  const isPlayingGame = activeGameId !== null && finishState === null;
  useEffect(() => {
    onPlayingChange?.(isPlayingGame);
  }, [isPlayingGame, onPlayingChange]);

  // 플레이어 학생이 바뀌면 진행 중이던 게임을 새 캐릭터로 리셋
  useEffect(() => {
    if (activeGameId) {
      setFinishState(null);
      setPlayKey((k) => k + 1);
    }
  }, [student.id]);

  const handleStartGame = useCallback(
    (gameId: SoloGameId) => {
      playSoundEffect('pop', muted);
      setFinishState(null);
      setActiveGameId(gameId);
      setPlayKey((k) => k + 1);
    },
    [muted],
  );

  // 결과/게임오버 화면에서 Space / Enter 키로 0.5초 내 즉시 재시작 (Instant Restart)
  useEffect(() => {
    if (!finishState) return;
    const handleRestartKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleStartGame(finishState.gameId);
      }
    };
    window.addEventListener('keydown', handleRestartKey);
    return () => window.removeEventListener('keydown', handleRestartKey);
  }, [finishState, handleStartGame]);

  const handleFinishGame = useCallback(
    (result: { score: number; summary: string }) => {
      if (!activeGameId) return;
      const prevBest = highScores[activeGameId] ?? 0;
      const updatedHighScores = saveSoloHighScore(activeGameId, result.score);
      setHighScores(updatedHighScores);

      const isNewRecord = result.score > prevBest && result.score > 0;
      const tuning = getDifficultyTuning(difficulty);
      const baseCoins = Math.max(
        10,
        Math.min(45, 10 + Math.floor(result.score / 10)),
      );
      const earnedCoins = Math.round(baseCoins * tuning.coinMult);

      onEarnCoins(earnedCoins);

      setFinishState({
        gameId: activeGameId,
        score: result.score,
        summary: `[${tuning.label}] ${result.summary}`,
        earnedCoins,
        isNewRecord,
      });
      setConfettiKey((k) => k + 1);
    },
    [activeGameId, difficulty, highScores, onEarnCoins],
  );

  const activeMeta = activeGameId
    ? SOLO_GAMES.find((g) => g.id === activeGameId) ?? null
    : null;

  // 1) 게임 완료 결과 화면
  if (finishState) {
    return (
      <section className="toy-card relative mx-auto max-w-xl overflow-hidden p-5 text-center sm:p-8">
        <ConfettiBurst triggerKey={confettiKey} />

        <div className="mb-3 flex items-center justify-center gap-2">
          <span className="rounded-full border-2 border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-0.5 text-xs font-extrabold text-[var(--muted)]">
            {activeMeta?.title}
          </span>
          {finishState.isNewRecord && (
            <span className="animate-pop-in font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-3 py-0.5 text-xs text-white">
              <Trophy className="h-3.5 w-3.5 text-[#1e293b]" aria-hidden="true" />
              <span>신기록 달성!</span>
            </span>
          )}
        </div>

        <div className="my-4 flex flex-col items-center gap-2">
          <StudentAvatar student={student} size={92} />
          <NeonNameTag student={student} size="md" />
        </div>

        <h2 className="animate-pop-in font-hud game-text-3d text-3xl tracking-tight text-[#FACC15] sm:text-4xl">
          멋지게 완주했어요!
        </h2>
        <p className="mt-2 text-sm font-bold text-[var(--muted)]">
          {finishState.summary}
        </p>

        {/* 점수 + 획득 코인 */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-4">
            <p className="text-xs font-extrabold text-[var(--muted)]">획득 점수</p>
            <p className="font-hud game-text-3d-sm mt-1 text-3xl tabular-nums text-white sm:text-4xl">
              {finishState.score}
            </p>
          </div>
          <div className="rounded-2xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] p-4">
            <p className="text-xs font-extrabold text-[var(--accent)]">보상 코인</p>
            <p className="animate-pop-in font-hud game-text-3d-sm mt-1 inline-flex items-center justify-center gap-1.5 text-2xl tabular-nums text-[#FACC15] sm:text-3xl">
              <CoinSvg size={22} />
              <span>+{finishState.earnedCoins}</span>
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs font-extrabold tabular-nums text-[var(--muted)]">
          {student.name}의 현재 보유 코인: {getStudentCoins(student)} 코인
        </p>

        {/* 액션 버튼 */}
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => handleStartGame(finishState.gameId)}
            className="toy-btn toy-btn-accent inline-flex min-h-[54px] flex-1 items-center justify-center gap-1.5 rounded-[20px] border-[3px] border-[#1e293b] px-4 py-2.5 text-sm font-black text-white"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>다시 하기 (Space)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFinishState(null);
              setActiveGameId(null);
            }}
            className="toy-btn inline-flex min-h-[54px] flex-1 items-center justify-center gap-1.5 rounded-[20px] border-[3px] border-[#1e293b] bg-[var(--surface)] px-4 py-2.5 text-sm font-black text-[var(--text)]"
          >
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
            <span>다른 게임 고르기</span>
          </button>
          {onOpenShop && (
            <button
              type="button"
              onClick={onOpenShop}
              className="toy-btn toy-btn-cocoa inline-flex min-h-[54px] flex-1 items-center justify-center gap-1.5 rounded-[20px] border-[3px] border-[#1e293b] px-4 py-2.5 text-sm font-black text-white"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>내 아바타 꾸미기 상점</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  // 2) 실제 3D 미니게임 플레이 화면 (화면 100% 꽉 차는 몰입형 풀-뷰포트 오버레이 + 전체화면 토글)
  if (activeGameId) {
    return (
      <div
        ref={stageOverlayRef}
        className="fixed inset-0 z-50 flex flex-col gap-2 overflow-hidden bg-[var(--bg)] p-2 sm:p-3"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#1e293b] bg-[var(--surface)] px-3.5 py-2 shadow-[0_3px_0_#1e293b]">
          <div className="flex items-center gap-2">
            <span className="font-hud rounded-xl border-2 border-[#1e293b] bg-[var(--accent)] px-2.5 py-0.5 text-xs text-white">
              {activeMeta?.code}
            </span>
            <h2 className="text-base font-bold text-[var(--text)] sm:text-lg">
              {activeMeta?.title}
            </h2>
            <span
              className={`rounded-full border-2 border-[#1e293b] px-2.5 py-0.5 text-xs font-extrabold ${
                difficulty === 'hard'
                  ? 'bg-[#FB7185] text-white'
                  : difficulty === 'normal'
                    ? 'bg-[#FACC15] text-[#1e293b]'
                    : 'bg-[#86EFAC] text-[#1e293b]'
              }`}
            >
              {getDifficultyTuning(difficulty).label}
            </span>
            <span className="hidden text-xs font-bold text-[var(--muted)] sm:inline">
              · {student.name}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {typeof document !== 'undefined' &&
              typeof document.documentElement.requestFullscreen === 'function' && (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="toy-btn inline-flex min-h-[38px] items-center gap-1.5 bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent)]"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isFullscreen ? '창 크기' : '전체화면'}</span>
                </button>
              )}

            <button
              type="button"
              onClick={exitActiveGame}
              className="toy-btn inline-flex min-h-[38px] items-center gap-1 bg-[var(--bg)] px-3 py-1 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>나가기</span>
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          {activeGameId === 'runner' && (
            <SoloRunner3D
              key={`runner-${difficulty}-${playKey}`}
              student={student}
              muted={muted}
              difficulty={difficulty}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'whack' && (
            <SoloWhack3D
              key={`whack-${difficulty}-${playKey}`}
              student={student}
              muted={muted}
              difficulty={difficulty}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'catch' && (
            <SoloCatch3D
              key={`catch-${difficulty}-${playKey}`}
              student={student}
              muted={muted}
              difficulty={difficulty}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'stack' && (
            <SoloStack3D
              key={`stack-${difficulty}-${playKey}`}
              student={student}
              muted={muted}
              difficulty={difficulty}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'memory' && (
            <SoloMemory3D
              key={`memory-${difficulty}-${playKey}`}
              student={student}
              muted={muted}
              difficulty={difficulty}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'meteor' && (
            <SoloMeteor3D
              key={`meteor-${difficulty}-${playKey}`}
              student={student}
              muted={muted}
              difficulty={difficulty}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'bumper' && (
            <SoloBumper3D
              key={`bumper-${difficulty}-${playKey}`}
              student={student}
              muted={muted}
              difficulty={difficulty}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'slide' && (
            <SoloSlide3D
              key={`slide-${difficulty}-${playKey}`}
              student={student}
              muted={muted}
              difficulty={difficulty}
              onFinish={handleFinishGame}
            />
          )}
        </div>
      </div>
    );
  }

  // 3) 8종 3D 게임 팩 선택 화면 (쉬움/중간/어려움 선택 바 + 4열 × 2행 대칭 장난감 블록 원터치 실행)
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      {/* 쉬움 / 중간 / 어려움 난이도 선택 장난감 바 */}
      <div className="flex shrink-0 items-center justify-center gap-2.5">
        {(
          [
            { id: 'easy', label: '쉬움', activeBg: 'bg-[#4ADE80] text-[#1e293b]' },
            { id: 'normal', label: '중간 · 코인 1.3배', activeBg: 'bg-[#FACC15] text-[#1e293b]' },
            { id: 'hard', label: '어려움 · 코인 1.7배', activeBg: 'bg-[#FB7185] text-white' },
          ] as const
        ).map((opt) => {
          const active = difficulty === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                playSoundEffect('pop', muted);
                setDifficulty(opt.id);
              }}
              className={`toy-block-hud h-11 px-4 text-sm font-bold sm:px-5 sm:text-base ${
                active ? opt.activeBg : 'bg-white/95 text-[#475569]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-4 gap-3 sm:grid-cols-4 sm:grid-rows-2 sm:gap-4">
        {SOLO_GAMES.map((game) => {
          const best = highScores[game.id] ?? 0;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => handleStartGame(game.id)}
              className={`toy-block flex h-full min-h-0 flex-col items-center justify-between bg-gradient-to-b p-3 sm:p-4 ${game.blockGradient}`}
            >
              {/* 1) 우측 상단 뱃지: 난이도 별점 + 최고 점수 알약 */}
              <div className="relative z-10 flex w-full items-center justify-between gap-1">
                <span
                  className="inline-flex items-center gap-0.5 rounded-full border-2 border-[#1e293b] bg-white/95 px-2 py-0.5 shadow-[0_2px_0_#1e293b]"
                  aria-label={`난이도 별 ${game.stars}개`}
                >
                  {Array.from({ length: game.stars }).map((_, idx) => (
                    <Star
                      key={idx}
                      className="h-3.5 w-3.5 fill-[#FACC15] text-[#1e293b]"
                      aria-hidden="true"
                    />
                  ))}
                </span>

                <span className="font-hud inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-white/95 px-2.5 py-0.5 text-xs text-[#D97706] shadow-[0_2px_0_#1e293b] sm:text-sm">
                  <Trophy className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                  <span>{best}</span>
                </span>
              </div>

              {/* 2) 중앙 대형 비주얼 (88~104px + 은은한 원형 후광) */}
              <div className="relative flex min-h-0 flex-1 items-center justify-center">
                <div
                  className="pointer-events-none absolute h-24 w-24 rounded-full sm:h-28 sm:w-28"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.22) 55%, transparent 74%)',
                  }}
                  aria-hidden="true"
                />
                <div className="relative z-10 drop-shadow-[0_4px_0_rgba(30,41,59,0.35)]">
                  <SoloGameIconSvg id={game.id} />
                </div>
              </div>

              {/* 3) 하단 굵은 순백색 게임 제목 */}
              <span
                className="font-jua relative z-10 w-full truncate text-center leading-tight text-white"
                style={{
                  fontSize: 'clamp(20px, 2vw, 26px)',
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '4px #1e293b',
                  textShadow: '0 3px 0 #1e293b',
                }}
              >
                {game.title}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
