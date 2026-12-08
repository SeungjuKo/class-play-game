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
import { StudentAvatar } from '../components/StudentAvatar';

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
    <div className="toy-sky-bg min-h-screen text-[#1e293b]">
      {/* 학생 화면과 동일한 투명 플로팅 Toy Block 상단 HUD */}
      <header className="px-4 pt-3 pb-1 sm:px-6 sm:pt-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon.svg"
              alt="원촌게임방"
              className="h-11 w-11 rounded-2xl border-[3px] border-[#1e293b] shadow-[0_4px_0_#1e293b]"
              draggable={false}
            />
            <h1
              className="font-jua text-2xl leading-none tracking-wide text-white sm:text-3xl"
              style={{
                paintOrder: 'stroke fill',
                WebkitTextStroke: '5px #1e293b',
                textShadow: '0 4px 0 #1e293b',
              }}
            >
              원촌게임방
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleLargeText}
              aria-label="큰 글씨 전환"
              className={`toy-block-hud inline-flex h-10 items-center gap-1 px-3 text-xs font-bold ${
                largeText
                  ? 'bg-[#FACC15] text-[#1e293b]'
                  : 'bg-white/95 text-[#475569]'
              }`}
            >
              <Type className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">큰 글씨</span>
            </button>

            <button
              type="button"
              onClick={handleToggleHighContrast}
              aria-label="고대비 전환"
              className={`toy-block-hud inline-flex h-10 items-center gap-1 px-3 text-xs font-bold ${
                highContrast
                  ? 'bg-[#1e293b] text-white'
                  : 'bg-white/95 text-[#475569]'
              }`}
            >
              <Contrast className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">고대비</span>
            </button>

            <button
              type="button"
              onClick={handleToggleBgm}
              aria-label={bgmMuted ? '음악 켜기' : '음악 끄기'}
              className={`toy-block-hud inline-flex h-10 items-center gap-1.5 px-3.5 text-xs font-bold sm:text-sm ${
                bgmMuted
                  ? 'bg-[#E2E8F0] text-[#64748B]'
                  : 'bg-[#A78BFA] text-white'
              }`}
            >
              <Music className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {bgmMuted ? 'BGM 끔' : 'BGM'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/host')}
              className="toy-block-hud inline-flex h-10 items-center gap-1.5 bg-[#FACC15] px-4 text-xs font-bold text-[#1e293b] hover:bg-[#FDE047] sm:text-sm"
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              <span>선생님 화면</span>
            </button>
          </div>
        </div>
      </header>

      {/* 메인 본문 */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:px-6 sm:py-7">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.95fr]">
          {/* 좌측: 원촌초등학교 1학년 게임방 + 우리반 3명 3D 아바타 + 통합 선생님 화면 */}
          <section className="toy-block flex flex-col justify-between gap-6 bg-white p-5 sm:p-7">
            <div className="space-y-5">
              <h2 className="text-2xl font-black leading-snug tracking-tight text-[#1e293b] sm:text-4xl">
                원촌초등학교 1학년 게임방
              </h2>

              {/* 우리반 3명 3D 아바타 */}
              <div className="grid grid-cols-3 gap-3">
                {students.map((student) => (
                  <div
                    key={student.id}
                    className="flex flex-col items-center gap-1.5 rounded-2xl border-[3px] border-[#1e293b] bg-gradient-to-b from-[#E0F2FE] to-[#FFFFFF] px-2 py-3.5 text-center shadow-[0_4px_0_#1e293b]"
                  >
                    <StudentAvatar student={student} size={78} hideShadow />
                    <span
                      className="font-jua text-lg leading-none text-white sm:text-xl"
                      style={{
                        paintOrder: 'stroke fill',
                        WebkitTextStroke: '3.5px #1e293b',
                        textShadow: '0 3px 0 #1e293b',
                      }}
                    >
                      {student.name}
                    </span>
                    <span className="font-hud mt-0.5 inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FEF08A] px-2.5 py-0.5 text-xs text-[#1e293b]">
                      <CoinSvg size={13} />
                      <span>{getStudentCoins(student)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/host')}
              className="toy-block inline-flex min-h-[62px] w-full items-center justify-center gap-2.5 bg-gradient-to-b from-[#FDE047] to-[#F59E0B] px-5 py-3 text-lg font-black text-[#1e293b] hover:brightness-105"
            >
              <Monitor className="h-6 w-6" aria-hidden="true" />
              <span>선생님 화면 (수업 방 열기 · 우리반 관리)</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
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
