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

const GAME_PREVIEWS = [
  { num: '01', name: '우주 로켓 협동 탐험', desc: '정답을 모으면 3명 얼굴 우주선이 달 기지로 날아가요' },
  { num: '02', name: '보물섬 얼굴 보드게임', desc: '정답 후 태블릿 주사위를 굴려 12칸 보물섬을 탐험해요' },
  { num: '03', name: '얼굴 요리사 케이크 쌓기', desc: '요리사 모자를 쓰고 함께 높은 케이크 타워를 쌓아요' },
  { num: '04', name: '통통 점프 정답 잡기', desc: '정답 풍선을 향해 통통 점프하며 끝까지 도전해요' },
];

/**
 * 홈 화면 — 비대칭 2단 페이퍼 에디토리얼 레이아웃
 * ① 전자칠판 수업 시작 (/host)
 * ② 학생 태블릿 입장 (/play, 방 코드 바로 입력)
 * ③ 선생님 준비실 (/teacher, 학생 3명 얼굴 + 문제 편집기)
 */
export function HomePage({ students, quizSets, onNavigate }: HomePageProps) {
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

  // 홈 대기화면 진입 시 평화로운 대기 BGM 재생 + 첫 클릭/터치 시 자동 resume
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

  const totalQuestions = quizSets.reduce((sum, s) => sum + s.questions.length, 0);
  const photoCount = students.filter((s) => Boolean(s.photoDataUrl)).length;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCodeInput.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) {
      setCodeError('전자칠판에 보이는 4자리 숫자 방 코드를 입력해 주세요.');
      return;
    }
    setCodeError(null);
    onNavigate(`/play?room=${cleaned}`);
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 상단 내비게이션 바 */}
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#18181B] bg-[var(--accent)] text-sm font-extrabold text-[var(--accent-text)]">
              CP
            </span>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[var(--text)] sm:text-lg">
                우리반 얼굴 놀이터
              </h1>
              <p className="text-xs text-[var(--muted)]">
                초등 1~2학년 전자칠판 · 태블릿 협동 퀴즈
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleToggleLargeText}
              aria-label="큰 글씨 전환"
              className={`inline-flex min-h-[40px] items-center gap-1 rounded border px-2.5 py-2 text-xs font-bold transition-colors ${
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
              className={`inline-flex min-h-[40px] items-center gap-1 rounded border px-2.5 py-2 text-xs font-bold transition-colors ${
                highContrast
                  ? 'border-[#18181B] bg-[#18181B] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Contrast className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">고대비</span>
            </button>

            <button
              type="button"
              onClick={handleToggleBgm}
              aria-label={bgmMuted ? '대기 음악 켜기' : '대기 음악 끄기'}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded border px-3 py-2 text-xs font-bold transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm ${
                bgmMuted
                  ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                  : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              <Music className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {bgmMuted ? '대기 음악 꺼짐' : '대기 음악 켜짐'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/teacher')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              <span>선생님 준비실</span>
            </button>
          </div>
        </div>
      </header>

      {/* 메인 비대칭 2단 본문 */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.95fr] lg:gap-8">
          {/* 좌측: 메인 교실 수업 시작 섹션 */}
          <section className="flex flex-col justify-between gap-6 rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <span className="text-xs font-bold tracking-wider text-[var(--muted)]">
                  CLASSROOM HOST
                </span>
                <span className="text-xs font-semibold tabular-nums text-[var(--muted)]">
                  준비된 문제 세트 {quizSets.length}개 · 총 {totalQuestions}문항
                </span>
              </div>

              <h2 className="text-2xl font-extrabold leading-snug tracking-tight text-[var(--text)] sm:text-4xl">
                우리반 3명의 얼굴이
                <br />
                교실 앞 주인공이 되는 수업
              </h2>

              <p className="max-w-xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                전자칠판에서 방을 열면 학생들이 태블릿으로 방 코드를 입력해 바로
                입장합니다. 우주 로켓, 보물섬 보드게임, 케이크 쌓기, 통통 점프까지
                네 가지 협동 놀이를 수업 문제 그대로 즐길 수 있습니다.
              </p>

              {/* 등록된 학생 3명 미니 프리뷰 */}
              <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text)]">
                    현재 등록된 우리반 학생 (3명)
                  </span>
                  <span className="text-xs tabular-nums text-[var(--muted)]">
                    얼굴 사진 등록 {photoCount}/3
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {students.map((student) => (
                    <div
                      key={student.id}
                      className="flex flex-col items-center gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-3 text-center"
                    >
                      <StudentAvatar student={student} size={64} />
                      <NeonNameTag student={student} size="sm" />
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold tabular-nums text-[var(--muted)]">
                        <CoinSvg size={13} />
                        <span>{getStudentCoins(student)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => onNavigate('/host')}
                className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-5 py-3 text-base font-extrabold text-[var(--accent-text)] transition-colors hover:opacity-95"
              >
                <Monitor className="h-5 w-5" aria-hidden="true" />
                <span>전자칠판 수업 시작</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/teacher')}
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                <span>얼굴 · 문제 편집</span>
              </button>
            </div>
          </section>

          {/* 우측: 학생 태블릿 빠른 입장 + 준비실 안내 */}
          <div className="flex flex-col gap-6">
            {/* 학생 태블릿 입장 카드 */}
            <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
                <div className="flex items-center gap-2">
                  <Tablet className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                  <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
                    학생 로그인 · 수업 방 입장
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[var(--muted)]">
                  STUDENT
                </span>
              </div>

              <p className="mb-3 text-xs leading-relaxed text-[var(--muted)]">
                로그인 후 한 화면에서 수업 방 입장 · 혼자 놀기 3D 오락실 · 3D 아바타 상점까지 한 번에!
              </p>

              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="home-room-code"
                    className="mb-1.5 block text-xs font-bold text-[var(--muted)]"
                  >
                    전자칠판에 표시된 4자리 방 코드
                  </label>
                  <input
                    id="home-room-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="예: 4821"
                    value={roomCodeInput}
                    onChange={(e) => {
                      const next = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setRoomCodeInput(next);
                      if (codeError) setCodeError(null);
                    }}
                    className="h-14 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-4 text-center text-2xl font-extrabold tracking-[0.28em] tabular-nums text-[var(--text)] placeholder:tracking-normal placeholder:font-medium placeholder:text-base placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                  />
                  {codeError && (
                    <p className="mt-1.5 text-xs font-semibold text-[var(--accent)]">
                      {codeError}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="submit"
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded border border-[#18181B] bg-[#18181B] px-4 py-3 text-sm font-extrabold text-white transition-colors hover:opacity-90"
                  >
                    <span>방 코드로 입장</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/play')}
                    className="inline-flex min-h-[52px] items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    학생 로그인 열기
                  </button>
                </div>
              </form>
            </section>

            {/* 4가지 게임 카탈로그 리스트 (헤어라인 디바이더) */}
            <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-extrabold tracking-tight text-[var(--text)]">
                  수업에서 바로 고르는 협동 · 아케이드 게임
                </h3>
                <span className="text-xs font-semibold tabular-nums text-[var(--muted)]">
                  총 8종
                </span>
              </div>
              <ul className="divide-y divide-[var(--border)]">
                {GAME_PREVIEWS.map((game) => (
                  <li key={game.num} className="flex items-start gap-3 py-2.5 first:pt-1 last:pb-0">
                    <span className="mt-0.5 inline-flex h-6 w-7 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-bold tabular-nums text-[var(--muted)]">
                      {game.num}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text)]">
                        {game.name}
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--muted)]">
                        {game.desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>

        {/* 하단: 우리반 칭찬 별 20개 스티커판 + 교실 도구함 / 3분할 그림 보드 진입 */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.95fr] lg:gap-8">
          {/* 우리반 칭찬 별 스티커판 */}
          <section className="relative overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <ConfettiBurst triggerKey={starBurstKey} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div>
                <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
                  우리반 칭찬 별 스티커판
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  수업이 끝날 때마다 별 +1 · 20개를 모으면 우리반 칭찬 파티!
                </p>
              </div>
              <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-sm font-extrabold tabular-nums text-[var(--accent)]">
                {praiseStars.count} / {praiseStars.goal}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
              {Array.from({ length: praiseStars.goal }).map((_, idx) => {
                const filled = idx < praiseStars.count;
                return (
                  <div
                    key={idx}
                    className={`flex aspect-square items-center justify-center rounded border ${
                      filled
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-dashed border-[var(--border)] bg-[var(--bg)]'
                    }`}
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                      <polygon
                        points="12,2 14.9,8.6 22,9.3 16.6,14 18.2,21 12,17.3 5.8,21 7.4,14 2,9.3 9.1,8.6"
                        fill={filled ? '#FACC15' : 'none'}
                        stroke={filled ? '#18181B' : '#DDD7CC'}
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
                  className="inline-flex h-10 items-center gap-1 rounded border border-[var(--accent)] bg-[var(--accent)] px-3.5 text-xs font-extrabold text-white active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>별 +1 주기</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateStars(praiseStars.count - 1)}
                  disabled={praiseStars.count === 0}
                  className="inline-flex h-10 items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] disabled:opacity-40"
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
                <span>스티커판 초기화</span>
              </button>
            </div>
          </section>

          {/* 교실 도구함 & 오락실 & 상점 & 3분할 그림 보드 진입 카드 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <button
              type="button"
              onClick={() => onNavigate('/solo')}
              className="flex items-center justify-between gap-4 rounded border-2 border-[#18181B] bg-[#18181B] p-5 text-left text-white transition-opacity hover:opacity-95"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/25 bg-[var(--accent)] text-white">
                  <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-base font-extrabold">
                    혼자 놀기 3D 오락실 (5종 미니게임)
                  </p>
                  <p className="mt-0.5 text-xs text-white/80">
                    내 3D 캐릭터로 달리기·슬라임·별 받기·블록 쌓기 놀고 코인 모으기
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="flex items-center justify-between gap-4 rounded border-2 border-[var(--accent)] bg-[var(--accent-soft)] p-5 text-left transition-colors hover:bg-[var(--accent)] hover:text-white"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#18181B] bg-[var(--surface)] text-[var(--accent)]">
                  <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-base font-extrabold">
                    우리반 아바타 상점 (39종 아이템)
                  </p>
                  <p className="mt-0.5 text-xs opacity-85">
                    모은 코인으로 모자·옷·검·방패 사고 나만의 캐릭터 꾸미기
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/local-play')}
              className="flex items-center justify-between gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#18181B] bg-[var(--bg)] text-[var(--accent)]">
                  <SplitSquareHorizontal className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-base font-extrabold text-[var(--text)]">
                    전자칠판 3분할 오프라인 터치 모드
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    태블릿 없이 전자칠판 한 화면에서 3명이 직접 터치로 함께 풀기
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/tools')}
              className="flex items-center justify-between gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#18181B] bg-[var(--bg)] text-[var(--accent)]">
                  <Wrench className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-base font-extrabold text-[var(--text)]">
                    우리반 얼굴 교실 도구함
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    발표자 뽑기 룰렛 · 오늘의 당번 배정 · 활동 타이머
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/whiteboard')}
              className="flex items-center justify-between gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#18181B] bg-[var(--bg)] text-[var(--accent)]">
                  <PenTool className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-base font-extrabold text-[var(--text)]">
                    3분할 손글씨 · 그림 보드
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    3명 독립 드로잉 캔버스 · 색상/굵기 · PNG 저장
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
