import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { playSoundEffect } from '../domain/sound';
import type { StudentProfile } from '../domain/types';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { StudentAvatar } from '../components/StudentAvatar';

interface ToolsPageProps {
  students: StudentProfile[];
  onNavigate: (path: string) => void;
}

type ToolTab = 'roulette' | 'duty' | 'timer';

const TIMER_PRESETS = [
  { label: '1분', sec: 60 },
  { label: '3분', sec: 180 },
  { label: '5분', sec: 300 },
  { label: '10분', sec: 600 },
];

function formatTimer(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * 우리반 얼굴 교실 도구함 (/tools)
 * - 01 발표자 뽑기 얼굴 룰렛
 * - 02 오늘의 당번 배정
 * - 03 교실 활동 타이머
 */
export function ToolsPage({ students, onNavigate }: ToolsPageProps) {
  const [activeTab, setActiveTab] = useState<ToolTab>('roulette');

  // 1. 발표자 뽑기 룰렛 상태
  const [spinning, setSpinning] = useState<boolean>(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(0);
  const [winnerIdx, setWinnerIdx] = useState<number | null>(null);
  const [rouletteBurstKey, setRouletteBurstKey] = useState<number>(0);
  const rouletteTimersRef = useRef<number[]>([]);

  // 2. 오늘의 당번 배정 상태
  const [dutyRoles, setDutyRoles] = useState<string[]>([
    '칠판 지우기',
    '줄 서기 대장',
    '책·우유 도우미',
  ]);
  const [dutyOrder, setDutyOrder] = useState<number[]>([0, 1, 2]);
  const [dutyBurstKey, setDutyBurstKey] = useState<number>(0);

  // 3. 교실 활동 타이머 상태
  const [timerTotalSec, setTimerTotalSec] = useState<number>(180);
  const [timerLeftSec, setTimerLeftSec] = useState<number>(180);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerBurstKey, setTimerBurstKey] = useState<number>(0);

  // 룰렛 타이머 정리
  useEffect(() => {
    return () => {
      for (const id of rouletteTimersRef.current) {
        window.clearTimeout(id);
      }
    };
  }, []);

  // 활동 타이머 1초 틱
  useEffect(() => {
    if (!timerRunning) return;
    const intervalId = window.setInterval(() => {
      setTimerLeftSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playSoundEffect('finish', false);
          setTimerBurstKey((k) => k + 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [timerRunning]);

  const handleSpinRoulette = () => {
    if (spinning || students.length === 0) return;
    for (const id of rouletteTimersRef.current) {
      window.clearTimeout(id);
    }
    rouletteTimersRef.current = [];

    setSpinning(true);
    setWinnerIdx(null);

    const targetWinner = Math.floor(Math.random() * students.length);
    const totalSteps = 14 + targetWinner;
    let elapsed = 0;

    for (let step = 0; step <= totalSteps; step += 1) {
      const progress = step / totalSteps;
      const delay = Math.round(70 + progress * progress * 220);
      elapsed += delay;

      const timerId = window.setTimeout(() => {
        const current = step % students.length;
        setHighlightIdx(current);
        if (step < totalSteps) {
          playSoundEffect('pop', false);
        } else {
          setSpinning(false);
          setWinnerIdx(current);
          setRouletteBurstKey((k) => k + 1);
          playSoundEffect('boost', false);
        }
      }, elapsed);
      rouletteTimersRef.current.push(timerId);
    }
  };

  const handleShuffleDuty = () => {
    const indices = [0, 1, 2];
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    setDutyOrder(indices);
    setDutyBurstKey((k) => k + 1);
    playSoundEffect('dice', false);
  };

  const handleSelectTimerPreset = (sec: number) => {
    setTimerRunning(false);
    setTimerTotalSec(sec);
    setTimerLeftSec(sec);
  };

  const timerProgressPct =
    timerTotalSec > 0 ? Math.round((timerLeftSec / timerTotalSec) * 100) : 0;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 상단 바 */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex h-10 items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>홈</span>
            </button>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[var(--text)] sm:text-lg">
                우리반 얼굴 교실 도구함
              </h1>
              <p className="text-xs text-[var(--muted)]">
                발표자 뽑기 · 오늘의 당번 · 활동 타이머
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/whiteboard')}
            className="inline-flex h-10 items-center rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
          >
            3분할 그림 보드
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {/* 탭 바 */}
        <div className="inline-flex flex-wrap gap-1 rounded border border-[var(--border)] bg-[var(--surface)] p-1">
          {(
            [
              { id: 'roulette', label: '01 · 발표자 뽑기 룰렛' },
              { id: 'duty', label: '02 · 오늘의 당번 배정' },
              { id: 'timer', label: '03 · 교실 활동 타이머' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] rounded px-4 text-sm font-extrabold transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#18181B] text-white'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ======================== 01. 발표자 뽑기 얼굴 룰렛 ======================== */}
        {activeTab === 'roulette' && (
          <section className="relative overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] p-6 text-center sm:p-8">
            <ConfettiBurst triggerKey={rouletteBurstKey} />

            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
              SPEAKER ROULETTE
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-3xl">
              {winnerIdx !== null && students[winnerIdx]
                ? `오늘의 발표자는 ${students[winnerIdx].name} 친구예요!`
                : spinning
                  ? '두구두구... 누가 뽑힐까요?'
                  : '버튼을 눌러 발표할 친구를 뽑아 보아요!'}
            </h2>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {students.map((student, idx) => {
                const isActive = spinning
                  ? highlightIdx === idx
                  : winnerIdx === idx;
                const isWinner = !spinning && winnerIdx === idx;

                return (
                  <div
                    key={student.id}
                    className={`flex flex-col items-center gap-3 rounded border-2 p-6 transition-all ${
                      isWinner
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] scale-[1.03]'
                        : isActive
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70'
                          : 'border-[var(--border)] bg-[var(--bg)]'
                    }`}
                  >
                    <StudentAvatar
                      student={student}
                      size={88}
                      mood={isWinner ? 'excited' : isActive ? 'happy' : 'idle'}
                      highlighted={isActive}
                    />
                    <p className="text-xl font-extrabold text-[var(--text)]">
                      {student.name}
                    </p>
                    <span
                      className={`rounded px-2.5 py-0.5 text-xs font-extrabold ${
                        isWinner
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--surface)] text-[var(--muted)]'
                      }`}
                    >
                      {isWinner ? '발표자 당첨!' : isActive ? '선택 중' : '대기'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={handleSpinRoulette}
                disabled={spinning}
                className="inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-8 py-4 text-lg font-extrabold text-[var(--accent-text)] transition-transform active:scale-95 disabled:opacity-50"
              >
                <Sparkles className="h-5 w-5" aria-hidden="true" />
                <span>{spinning ? '뽑는 중...' : '발표자 뽑기 시작!'}</span>
              </button>
            </div>
          </section>
        )}

        {/* ======================== 02. 오늘의 당번 배정 ======================== */}
        {activeTab === 'duty' && (
          <section className="relative overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
            <ConfettiBurst triggerKey={dutyBurstKey} />

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                  CLASSROOM ROLES
                </p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--text)]">
                  오늘의 우리반 당번 배정
                </h2>
              </div>
              <button
                type="button"
                onClick={handleShuffleDuty}
                className="inline-flex min-h-[48px] items-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-5 py-2.5 text-sm font-extrabold text-white transition-transform active:scale-95"
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                <span>역할 랜덤 섞기</span>
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {dutyRoles.map((role, idx) => {
                const student = students[dutyOrder[idx] ?? idx] ?? students[0];
                if (!student) return null;
                return (
                  <div
                    key={idx}
                    className="flex flex-col items-center gap-4 rounded border border-[var(--border)] bg-[var(--bg)] p-5 text-center"
                  >
                    <input
                      type="text"
                      value={role}
                      onChange={(e) => {
                        const next = [...dutyRoles];
                        next[idx] = e.target.value;
                        setDutyRoles(next);
                      }}
                      aria-label={`${idx + 1}번 당번 역할`}
                      className="h-10 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-center text-sm font-extrabold text-[var(--accent)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <StudentAvatar
                      student={student}
                      size={84}
                      mood={dutyBurstKey > 0 ? 'happy' : 'idle'}
                      highlighted
                    />
                    <p className="text-xl font-extrabold text-[var(--text)]">
                      {student.name}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ======================== 03. 교실 활동 타이머 ======================== */}
        {activeTab === 'timer' && (
          <section className="relative overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] p-6 text-center sm:p-8">
            <ConfettiBurst triggerKey={timerBurstKey} />

            <div className="flex flex-wrap items-center justify-center gap-2">
              {TIMER_PRESETS.map((preset) => (
                <button
                  key={preset.sec}
                  type="button"
                  onClick={() => handleSelectTimerPreset(preset.sec)}
                  className={`min-h-[44px] rounded border px-4 text-sm font-extrabold tabular-nums transition-colors ${
                    timerTotalSec === preset.sec
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="my-8 flex flex-col items-center gap-3">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--muted)]">
                <Clock className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <span>
                  {timerLeftSec === 0
                    ? '활동 시간이 끝났어요!'
                    : timerRunning
                      ? '열심히 활동하는 중이에요'
                      : '시작 버튼을 눌러 주세요'}
                </span>
              </div>

              <p
                className={`text-7xl font-extrabold tracking-tight tabular-nums sm:text-8xl ${
                  timerLeftSec <= 10 && timerLeftSec > 0
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text)]'
                }`}
              >
                {formatTimer(timerLeftSec)}
              </p>

              {/* 대형 시각 진행바 */}
              <div className="mt-2 h-6 w-full max-w-xl overflow-hidden rounded border-2 border-[#18181B] bg-[var(--bg)]">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-500"
                  style={{ width: `${timerProgressPct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (timerLeftSec === 0) {
                    setTimerLeftSec(timerTotalSec);
                  }
                  setTimerRunning((prev) => !prev);
                }}
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-8 text-base font-extrabold text-white transition-transform active:scale-95"
              >
                {timerRunning ? (
                  <>
                    <Pause className="h-5 w-5" aria-hidden="true" />
                    <span>일시정지</span>
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                    <span>{timerLeftSec === 0 ? '다시 시작' : '타이머 시작'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerLeftSec(timerTotalSec);
                }}
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-6 text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>초기화</span>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
