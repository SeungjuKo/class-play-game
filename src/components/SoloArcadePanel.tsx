import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  ShoppingBag,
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
import { SoloRunner3D } from './solo/SoloRunner3D';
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
  subtitle: string;
  difficulty: string;
  controls: string;
  accent: string;
  bg: string;
}

const SOLO_GAMES: SoloGameMeta[] = [
  {
    id: 'runner',
    code: 'S1',
    title: '3D 황금 달리기',
    subtitle: '통나무를 뛰어넘고 코인과 무지개 별을 모으며 60초 질주!',
    difficulty: '보통',
    controls: '좌·우·점프 버튼 / 화면 터치 / 스페이스',
    accent: '#D94826',
    bg: '#FBEAE5',
  },
  {
    id: 'whack',
    code: 'S2',
    title: '3D 메이플 슬라임 팡팡',
    subtitle: '통통 튀어나오는 3D 젤리 슬라임과 왕관 킹슬라임을 터치!',
    difficulty: '쉬움',
    controls: '화면 직접 터치 / 마우스 클릭',
    accent: '#16A34A',
    bg: '#DCFCE7',
  },
  {
    id: 'catch',
    code: 'S3',
    title: '3D 하늘 별 받기',
    subtitle: '하늘에서 떨어지는 황금 별·보석을 받고 가시공은 피해요!',
    difficulty: '쉬움',
    controls: '좌·우 버튼 / 화면 터치 / 방향키',
    accent: '#0284C7',
    bg: '#E0F2FE',
  },
  {
    id: 'stack',
    code: 'S4',
    title: '3D 무지개 블록 쌓기',
    subtitle: '타이밍에 딱 맞춰 25층 무지개 타워를 쌓아 올려요!',
    difficulty: '도전',
    controls: '화면 터치 / 스페이스바 / 쌓기 버튼',
    accent: '#7C3AED',
    bg: '#EDE9FE',
  },
  {
    id: 'memory',
    code: 'S5',
    title: '3D 보물 카드 짝 맞추기',
    subtitle: '입체 보물 카드 12장을 뒤집어 6쌍의 보물을 찾아요!',
    difficulty: '쉬움',
    controls: '카드 터치 / 마우스 클릭',
    accent: '#CA8A04',
    bg: '#FEF9C3',
  },
  {
    id: 'meteor',
    code: 'S6',
    title: '3D 로켓 부스터 슈터',
    subtitle: '우주 고속도로를 비행하며 3D 운석을 레이저 빔으로 팡팡 격파!',
    difficulty: '스피디',
    controls: '좌·우·빔 발사! / 화면 터치 / 스페이스',
    accent: '#6366F1',
    bg: '#E0E7FF',
  },
  {
    id: 'bumper',
    code: 'S7',
    title: '3D 범퍼 아레나 팡팡',
    subtitle: '폭풍 대시로 젤리 봇을 하늘 섬 밖으로 빙글빙글 날려버려요!',
    difficulty: '스피디',
    controls: '화면 터치·드래그 / 폭풍 대시! / 방향키',
    accent: '#EC4899',
    bg: '#FCE7F3',
  },
  {
    id: 'slide',
    code: 'S8',
    title: '3D 무지개 터보 슬라이더',
    subtitle: '무지개 미끄럼틀에서 터보 발판을 밟고 초고속 드리프트 질주!',
    difficulty: '스피디',
    controls: '좌·우·점프! / 화면 터치 / 스페이스',
    accent: '#0EA5E9',
    bg: '#E0F2FE',
  },
];

function SoloGameIconSvg({ id }: { id: SoloGameId }) {
  switch (id) {
    case 'runner':
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <path d="M12 40 L20 10 L28 10 L36 40 Z" fill="#FDE68A" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="24" y1="14" x2="24" y2="36" stroke="#D94826" strokeWidth="2.2" strokeDasharray="4 3" />
          <circle cx="24" cy="24" r="6" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" />
        </svg>
      );
    case 'whack':
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <path
            d="M24 8 C27 13 30 14 28 18 C36 19 41 25 41 33 C41 39 34 41 24 41 C14 41 7 39 7 33 C7 25 12 19 20 18 C18 14 21 12 24 8 Z"
            fill="#4ADE80"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="30" r="2.4" fill="#18181B" />
          <circle cx="30" cy="30" r="2.4" fill="#18181B" />
          <path d="M20 34 Q24 37 28 34" fill="none" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'catch':
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <polygon
            points="24,6 28.2,15.8 39,16.8 30.8,23.8 33.2,34.4 24,28.8 14.8,34.4 17.2,23.8 9,16.8 19.8,15.8"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M12 39 H36" stroke="#0284C7" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'stack':
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <rect x="8" y="32" width="32" height="8" rx="1.5" fill="#D94826" stroke="#18181B" strokeWidth="2.2" />
          <rect x="11" y="23" width="26" height="8" rx="1.5" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" />
          <rect x="14" y="14" width="20" height="8" rx="1.5" fill="#16A34A" stroke="#18181B" strokeWidth="2.2" />
          <rect x="18" y="6" width="12" height="7" rx="1.5" fill="#3B82F6" stroke="#18181B" strokeWidth="2.2" />
        </svg>
      );
    case 'memory':
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <rect x="8" y="10" width="18" height="24" rx="2" fill="#8C4A27" stroke="#18181B" strokeWidth="2.2" />
          <rect x="22" y="14" width="18" height="24" rx="2" fill="#FEF9C3" stroke="#18181B" strokeWidth="2.2" />
          <polygon
            points="31,20 33,24.6 38,25.2 34.2,28.4 35.4,33.2 31,30.6 26.6,33.2 27.8,28.4 24,25.2 29,24.6"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'meteor':
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <path d="M24 6 L33 26 L24 22 L15 26 Z" fill="#38BDF8" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M20 28 L24 40 L28 28 Z" fill="#FACC15" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="37" cy="14" r="5" fill="#A855F7" stroke="#18181B" strokeWidth="2" />
        </svg>
      );
    case 'bumper':
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <circle cx="24" cy="24" r="17" fill="#FEF3C7" stroke="#F97316" strokeWidth="3.2" />
          <circle cx="19" cy="22" r="6" fill="#EC4899" stroke="#18181B" strokeWidth="2" />
          <circle cx="31" cy="27" r="5" fill="#4ADE80" stroke="#18181B" strokeWidth="2" />
        </svg>
      );
    case 'slide':
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <path d="M8 38 Q24 10 40 38" fill="none" stroke="#FB7185" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M12 38 Q24 17 36 38" fill="none" stroke="#FACC15" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M16 38 Q24 24 32 38" fill="none" stroke="#38BDF8" strokeWidth="4.5" strokeLinecap="round" />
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
      const earnedCoins = Math.max(
        10,
        Math.min(45, 10 + Math.floor(result.score / 10)),
      );

      onEarnCoins(earnedCoins);

      setFinishState({
        gameId: activeGameId,
        score: result.score,
        summary: result.summary,
        earnedCoins,
        isNewRecord,
      });
      setConfettiKey((k) => k + 1);
    },
    [activeGameId, highScores, onEarnCoins],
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
              key={`runner-${playKey}`}
              student={student}
              muted={muted}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'whack' && (
            <SoloWhack3D
              key={`whack-${playKey}`}
              student={student}
              muted={muted}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'catch' && (
            <SoloCatch3D
              key={`catch-${playKey}`}
              student={student}
              muted={muted}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'stack' && (
            <SoloStack3D
              key={`stack-${playKey}`}
              student={student}
              muted={muted}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'memory' && (
            <SoloMemory3D
              key={`memory-${playKey}`}
              student={student}
              muted={muted}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'meteor' && (
            <SoloMeteor3D
              key={`meteor-${playKey}`}
              student={student}
              muted={muted}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'bumper' && (
            <SoloBumper3D
              key={`bumper-${playKey}`}
              student={student}
              muted={muted}
              onFinish={handleFinishGame}
            />
          )}
          {activeGameId === 'slide' && (
            <SoloSlide3D
              key={`slide-${playKey}`}
              student={student}
              muted={muted}
              onFinish={handleFinishGame}
            />
          )}
        </div>
      </div>
    );
  }

  // 3) 5종 3D 게임 허브 화면
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <h2 className="text-lg font-black tracking-tight text-[var(--text)] sm:text-xl">
          {student.name}의 게임
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-extrabold text-[var(--muted)]">
          <CoinSvg size={14} />
          <span>1판당 10 ~ 45 코인</span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SOLO_GAMES.map((game) => {
          const best = highScores[game.id] ?? 0;
          return (
            <article
              key={game.id}
              className="toy-card flex flex-col justify-between gap-3.5 p-4 transition-colors hover:border-[var(--accent)]"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="inline-flex h-12 w-12 items-center justify-center rounded border border-[#18181B]"
                    style={{ backgroundColor: game.bg }}
                  >
                    <SoloGameIconSvg id={game.id} />
                  </div>
                  <div className="text-right">
                    <span className="inline-block rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--muted)]">
                      난이도 {game.difficulty}
                    </span>
                    <p className="mt-1 inline-flex items-center justify-end gap-1 text-xs font-extrabold tabular-nums text-[var(--text)]">
                      <Trophy className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                      <span>최고 {best}점</span>
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold tracking-wider text-[var(--muted)]">
                    {game.code}
                  </p>
                  <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
                    {game.title}
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--muted)]">
                    {game.subtitle}
                  </p>
                </div>

                <p className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--muted)]">
                  조작: {game.controls}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleStartGame(game.id)}
                className="toy-btn inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[20px] border-[3px] border-[#1e293b] px-4 py-2 text-base font-black text-white"
                style={{ backgroundColor: game.accent }}
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>게임 시작!</span>
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
