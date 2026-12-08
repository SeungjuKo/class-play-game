import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Contrast,
  Gamepad2,
  Minus,
  Monitor,
  Music,
  PenTool,
  Plus,
  RotateCcw,
  Settings2,
  ShoppingBag,
  SplitSquareHorizontal,
  Tablet,
  Type,
  Wrench,
} from 'lucide-react';
import { getStudentCoins } from '../domain/shopCatalog';
import {
  resumeBgmIfSuspended,
  setBgmMuted,
  startBgm,
  stopBgm,
} from '../domain/sound';
import { loadPraiseStars, savePraiseStars } from '../data/storage';
import type { QuizSet, StudentProfile } from '../domain/types';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { CoinSvg } from '../components/ShopItemArt';
import { NeonNameTag, StudentAvatar } from '../components/StudentAvatar';

interface HomePageProps {
  students: StudentProfile[];
  quizSets: QuizSet[];
  onNavigate: (path: string) => void;
}

/**
 * 원촌게임방 홈 화면
 * - 군더더기 없는 우리반 3명 3D 아바타 + 핵심 바로가기 + 칭찬 별 스티커판
 * - 크림 도화지 질감 + 둥글둥글한 키즈 토이 블록 UI
 */
export function HomePage({ students, quizSets: _quizSets, onNavigate }: HomePageProps) {
  void _quizSets;
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [bgmMuted, setBgmMutedState] = useState<boolean>(false);
  const [largeText, setLargeText] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.dataset.largeText === 'true',
  );
  const [highContrast, setHighContrast] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.dataset.highContrast === 'true',
  );
  const [praiseStars, setPraiseStars] = useState<{ count: number; goal: number }>(() =>
    loadPraiseStars(),
  );
  const [starBurstKey, setStarBurstKey] = useState<number>(0);

  useEffect(() => {
    startBgm('lobby', false);
    const handleFirstInteraction = () => {
      resumeBgmIfSuspended();
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      stopBgm();
    };
  }, []);

  const handleToggleBgm = () => {
    setBgmMutedState((prev) => {
      const next = !prev;
      setBgmMuted(next);
      if (!next) {
        startBgm('lobby', false);
        resumeBgmIfSuspended();
      }
      return next;
    });
  };

  const handleToggleLargeText = () => {
    setLargeText((prev) => {
      const next = !prev;
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.largeText = next ? 'true' : 'false';
      }
      return next;
    });
  };

  const handleToggleHighContrast = () => {
    setHighContrast((prev) => {
      const next = !prev;
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.highContrast = next ? 'true' : 'false';
      }
      return next;
    });
  };

  const updateStars = (nextCount: number) => {
    const safeCount = Math.max(0, nextCount);
    const next = { count: safeCount, goal: praiseStars.goal };
    setPraiseStars(next);
    savePraiseStars(next);
    if (safeCount >= praiseStars.goal && praiseStars.count < praiseStars.goal) {
      setStarBurstKey((k) => k + 1);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCodeInput.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) {
      setCodeError('4자리 숫자 방 코드를 입력해 주세요.');
      return;
    }
    setCodeError(null);
    onNavigate(`/play?room=${cleaned}`);
  };

  return (
    <div className="min-h-screen text-[var(--text)]">
      {/* 상단 내비게이션 바 */}
      <header className="border-b-2 border-[var(--border)] bg-[var(--surface)]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#B93C1E] bg-[var(--accent)] text-sm font-black text-white shadow-[0_3px_0_#B93C1E]">
              원촌
            </span>
            <h1 className="text-lg font-black tracking-tight text-[var(--text)] sm:text-xl">
              원촌게임방
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleToggleLargeText}
              aria-label="큰 글씨 전환"
              className={`inline-flex min-h-[40px] items-center gap-1 rounded-full border-2 px-3 py-1.5 text-xs font-extrabold transition-colors ${
                largeText
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Type className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">큰 글씨</span>
            </button>

            <button
              type="button"
              onClick={handleToggleHighContrast}
              aria-label="고대비 전환"
              className={`inline-flex min-h-[40px] items-center gap-1 rounded-full border-2 px-3 py-1.5 text-xs font-extrabold transition-colors ${
                highContrast
                  ? 'border-[#3B302A] bg-[#3B302A] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Contrast className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">고대비</span>
            </button>

            <button
              type="button"
              onClick={handleToggleBgm}
              aria-label={bgmMuted ? '음악 켜기' : '음악 끄기'}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-xs font-extrabold transition-colors sm:text-sm ${
                bgmMuted
                  ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                  : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              <Music className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {bgmMuted ? '음악 꺼짐' : '음악 켜짐'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/teacher')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-extrabold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              <span>선생님 준비실</span>
            </button>
          </div>
        </div>
      </header>

      {/* 메인 본문 */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.95fr]">
          {/* 좌측: 원촌초등학교 1학년 게임방 + 우리반 3명 3D 아바타 + 수업 방 열기 */}
          <section className="toy-card flex flex-col justify-between gap-6 p-5 sm:p-7">
            <div className="space-y-5">
              <h2 className="text-2xl font-black leading-snug tracking-tight text-[var(--text)] sm:text-4xl">
                원촌초등학교 1학년 게임방
              </h2>

              {/* 우리반 3명 3D 아바타 */}
              <div className="grid grid-cols-3 gap-3">
                {students.map((student) => (
                  <div
                    key={student.id}
                    className="flex flex-col items-center gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-2 py-3.5 text-center"
                  >
                    <StudentAvatar student={student} size={74} />
                    <NeonNameTag student={student} size="sm" />
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[var(--accent)]">
                      <CoinSvg size={13} />
                      <span>{getStudentCoins(student)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => onNavigate('/host')}
                className="toy-btn toy-btn-accent inline-flex min-h-[58px] flex-1 items-center justify-center gap-2 px-5 py-3 text-base font-black"
              >
                <Monitor className="h-5 w-5" aria-hidden="true" />
                <span>수업 방 열기</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/teacher')}
                className="toy-btn inline-flex min-h-[58px] items-center justify-center gap-2 border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-extrabold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                <span>선생님 준비실</span>
              </button>
            </div>
          </section>

          {/* 우측: 학생 로그인 & 방 입장 + 혼자 놀기 & 아바타 상점 */}
          <div className="flex flex-col gap-5">
            <section className="toy-card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Tablet className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="text-lg font-black tracking-tight text-[var(--text)]">
                  학생 로그인 · 방 입장
                </h3>
              </div>

              <form onSubmit={handleJoinSubmit} className="space-y-3.5">
                <input
                  id="home-room-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="4자리 방 코드"
                  aria-label="4자리 방 코드"
                  value={roomCodeInput}
                  onChange={(e) => {
                    const next = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setRoomCodeInput(next);
                    if (codeError) setCodeError(null);
                  }}
                  className="h-14 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 text-center text-2xl font-black tracking-[0.28em] tabular-nums text-[var(--text)] placeholder:text-base placeholder:font-bold placeholder:tracking-normal placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                />
                {codeError && (
                  <p className="text-xs font-extrabold text-[var(--accent)]">
                    {codeError}
                  </p>
                )}

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="submit"
                    className="toy-btn toy-btn-cocoa inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 px-4 py-3 text-sm font-black"
                  >
                    <span>방 코드로 입장</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/play')}
                    className="toy-btn inline-flex min-h-[54px] items-center justify-center border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-extrabold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                  >
                    학생 로그인
                  </button>
                </div>
              </form>
            </section>

            {/* 핵심 바로가기 2종: 혼자 놀기 & 아바타 상점 */}
            <div className="grid grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/solo')}
                className="toy-btn toy-btn-cocoa flex min-h-[108px] flex-col items-start justify-between p-4 text-left"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
                  <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-base font-black">혼자 놀기</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/shop')}
                className="toy-btn toy-btn-accent flex min-h-[108px] flex-col items-start justify-between p-4 text-left"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white">
                  <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-base font-black">아바타 상점</span>
              </button>
            </div>
          </div>
        </div>

        {/* 하단: 우리반 칭찬 별 스티커판 + 교실 보조 도구 3종 */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.95fr]">
          <section className="toy-card relative overflow-hidden p-5 sm:p-6">
            <ConfettiBurst triggerKey={starBurstKey} />
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <h3 className="text-base font-black tracking-tight text-[var(--text)]">
                우리반 칭찬 별
              </h3>
              <span className="rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-0.5 text-sm font-black tabular-nums text-[var(--accent)]">
                {praiseStars.count} / {praiseStars.goal}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-10">
              {Array.from({ length: praiseStars.goal }).map((_, idx) => {
                const filled = idx < praiseStars.count;
                return (
                  <div
                    key={idx}
                    className={`flex aspect-square items-center justify-center rounded-2xl border-2 ${
                      filled
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-dashed border-[var(--border)] bg-[var(--bg)]'
                    }`}
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                      <polygon
                        points="12,2 14.9,8.6 22,9.3 16.6,14 18.2,21 12,17.3 5.8,21 7.4,14 2,9.3 9.1,8.6"
                        fill={filled ? '#FACC15' : 'none'}
                        stroke={filled ? '#3B302A' : '#E6DCCF'}
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateStars(praiseStars.count + 1)}
                  className="toy-btn toy-btn-accent inline-flex h-10 items-center gap-1 px-4 text-xs font-black"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>별 +1</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateStars(praiseStars.count - 1)}
                  disabled={praiseStars.count === 0}
                  className="inline-flex h-10 items-center gap-1 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-extrabold text-[var(--text)] disabled:opacity-40"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>-1</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => updateStars(0)}
                className="inline-flex h-10 items-center gap-1 text-xs font-bold text-[var(--muted)] hover:text-[var(--text)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>초기화</span>
              </button>
            </div>
          </section>

          {/* 교실 도구함 · 그림 보드 · 3분할 모드 */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 lg:grid-cols-1">
            <button
              type="button"
              onClick={() => onNavigate('/local-play')}
              className="toy-card flex items-center justify-between gap-3 px-5 py-4 text-left transition-transform active:translate-y-0.5 hover:border-[var(--accent)]"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <SplitSquareHorizontal className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-base font-black text-[var(--text)]">
                  3분할 모드
                </span>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/tools')}
              className="toy-card flex items-center justify-between gap-3 px-5 py-4 text-left transition-transform active:translate-y-0.5 hover:border-[var(--accent)]"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#B45309]">
                  <Wrench className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-base font-black text-[var(--text)]">
                  교실 도구함
                </span>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/whiteboard')}
              className="toy-card flex items-center justify-between gap-3 px-5 py-4 text-left transition-transform active:translate-y-0.5 hover:border-[var(--accent)]"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#DBEAFE] text-[#2563EB]">
                  <PenTool className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-base font-black text-[var(--text)]">
                  그림 보드
                </span>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
