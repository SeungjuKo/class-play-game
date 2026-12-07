import { useEffect, useRef, useState } from 'react';
import type { QuestionItem, RoomState, StudentId } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { ShapeMarker } from '../ShapeMarker';
import { StudentAvatar } from '../StudentAvatar';

interface JumpStageProps {
  state: RoomState;
}

function getBalloonTargets(question: QuestionItem | undefined): {
  label: string;
  index: number;
  showMarker: boolean;
}[] {
  if (!question) return [];

  if (question.type === 'ox') {
    return [
      { label: 'O', index: 0, showMarker: false },
      { label: 'X', index: 1, showMarker: false },
    ];
  }

  if (question.type === 'number') {
    return [
      {
        label: '숫자 정답 풍선',
        index: 0,
        showMarker: false,
      },
    ];
  }

  return question.options.map((opt, index) => ({
    label: opt,
    index,
    showMarker: true,
  }));
}

interface ActiveLeap {
  studentId: StudentId;
  optionIndex: number;
  isCorrect: boolean;
  seq: number;
  dxPercent: number;
}

/**
 * 04 통통 점프 정답 잡기 무대
 * - 상단 풍선들이 각기 다른 주기로 살랑살랑 부유 + SVG 실 흔들림
 * - 학생이 보기를 누르면 하단 얼굴 캐릭터가 해당 풍선의 수평 위치로 실제로 높게 점프해 닿는 도약 모션
 * - 정답 적중 시 8방향 SVG 파열선 + 페이퍼 컨페티 + `+10` 플로팅 텍스트
 * - 오답 시 풍선이 탱글하게 좌우 흔들리고 캐릭터 도리도리 후 착지
 */
export function JumpStage({ state }: JumpStageProps) {
  const { jump } = state.gameState;
  const currentQuestion = state.questions[state.currentQuestionIndex];
  const targets = getBalloonTargets(currentQuestion);

  const lastSeqRef = useRef<number>(0);
  const [activeLeap, setActiveLeap] = useState<ActiveLeap | null>(null);
  const [shakingBalloonIndex, setShakingBalloonIndex] = useState<number | null>(null);
  const [burstInfo, setBurstInfo] = useState<{
    key: number;
    optionIndex: number;
  } | null>(null);
  const [confettiKey, setConfettiKey] = useState<number>(0);

  // 문항이 바뀌면 점프 연출 상태 초기화
  useEffect(() => {
    lastSeqRef.current = 0;
    setActiveLeap(null);
    setShakingBalloonIndex(null);
    setBurstInfo(null);
  }, [currentQuestion?.id]);

  // 새 점프 액션 감지 → 타깃 풍선 방향으로 높이 도약 + 적중/오답 피드백
  useEffect(() => {
    const latest = jump.recentJumps[jump.recentJumps.length - 1];
    if (!latest || latest.seq === lastSeqRef.current) {
      return;
    }
    lastSeqRef.current = latest.seq;

    const studentIdx = Math.max(
      0,
      state.students.findIndex((s) => s.id === latest.studentId),
    );
    const studentCount = Math.max(1, state.students.length);
    const targetCount = Math.max(1, targets.length);
    const clampedTarget = Math.min(
      targetCount - 1,
      Math.max(0, latest.optionIndex),
    );

    const startX = ((studentIdx + 0.5) / studentCount) * 100;
    const targetX = ((clampedTarget + 0.5) / targetCount) * 100;
    const dxPercent = Math.max(-75, Math.min(75, (targetX - startX) * 1.45));

    setActiveLeap({
      studentId: latest.studentId,
      optionIndex: clampedTarget,
      isCorrect: latest.isCorrect,
      seq: latest.seq,
      dxPercent,
    });

    const timers: number[] = [];

    // 도약 정점(220ms)에서 풍선 적중/튕김 연출
    const impactTimer = window.setTimeout(() => {
      if (latest.isCorrect) {
        setBurstInfo({ key: latest.seq, optionIndex: clampedTarget });
        setConfettiKey((k) => k + 1);
      } else {
        setShakingBalloonIndex(clampedTarget);
      }
    }, 220);
    timers.push(impactTimer);

    // 720ms 후 자연스럽게 착지 완료
    const landTimer = window.setTimeout(() => {
      setActiveLeap(null);
      setShakingBalloonIndex(null);
    }, 760);
    timers.push(landTimer);

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, [jump.recentJumps, state.students, targets.length]);

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      {/* 정답 적중 페이퍼 컨페티 */}
      <ConfettiBurst triggerKey={confettiKey} />

      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-xs font-semibold tabular-nums text-[var(--muted)]">
            04
          </span>
          <h3 className="text-base font-bold tracking-tight text-[var(--text)]">
            통통 점프 정답 잡기
          </h3>
        </div>
        <span className="text-xs font-medium text-[var(--muted)]">
          틀려도 다시 점프해서 정답 풍선을 터뜨릴 수 있어요
        </span>
      </div>

      {/* 무대 본체 */}
      <div className="relative flex min-h-[290px] flex-col justify-between gap-6 overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-4 sm:min-h-[320px] sm:p-5">
        {/* 상단 풍선 타깃 영역 */}
        <div className="flex flex-wrap items-center justify-around gap-3 pt-2 sm:gap-5">
          {targets.map((target) => {
            const isPopped = jump.poppedOptionIndex === target.index;
            const isShaking = shakingBalloonIndex === target.index;
            const showBurst = burstInfo?.optionIndex === target.index;
            const isRevealedCorrect =
              state.phase === 'reveal' &&
              currentQuestion &&
              ((currentQuestion.type === 'ox' &&
                ((target.index === 0 && currentQuestion.correctAnswer === 'O') ||
                  (target.index === 1 && currentQuestion.correctAnswer === 'X'))) ||
                ((currentQuestion.type === 'multiple' ||
                  currentQuestion.type === 'image') &&
                  Number(currentQuestion.correctAnswer) === target.index) ||
                currentQuestion.type === 'number');

            return (
              <div
                key={`${currentQuestion?.id ?? 'q'}-${target.index}`}
                className="relative flex flex-col items-center"
              >
                {/* 정답 풍선 적중 시 8방향 SVG 파열선 + `+10` 플로팅 */}
                {showBurst && (
                  <>
                    <svg
                      key={`ray-${burstInfo.key}`}
                      viewBox="0 0 120 120"
                      className="animate-burst-ray pointer-events-none absolute -top-5 left-1/2 z-20 h-32 w-32 -translate-x-1/2"
                      aria-hidden="true"
                    >
                      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                        <line
                          key={deg}
                          x1="60"
                          y1="18"
                          x2="60"
                          y2="6"
                          stroke="#D94826"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          transform={`rotate(${deg} 60 60)`}
                        />
                      ))}
                    </svg>
                    <span
                      key={`score-${burstInfo.key}`}
                      className="animate-float-up-score pointer-events-none absolute -top-4 z-30 rounded border border-[#18181B] bg-[var(--accent)] px-2.5 py-0.5 text-sm font-extrabold tabular-nums text-[var(--accent-text)]"
                    >
                      +10점!
                    </span>
                  </>
                )}

                <div
                  className={
                    isShaking
                      ? 'animate-head-shake'
                      : !isPopped
                        ? 'animate-balloon-float'
                        : ''
                  }
                  style={
                    !isPopped && !isShaking
                      ? {
                          animationDelay: `${target.index * 360}ms`,
                          animationDuration: `${2.8 + (target.index % 3) * 0.45}s`,
                        }
                      : undefined
                  }
                >
                  <div
                    className={`flex min-h-[82px] min-w-[104px] max-w-[190px] flex-col items-center justify-center gap-1 rounded-full border-2 px-4 py-3 text-center transition-colors ${
                      isPopped
                        ? 'animate-balloon-pop border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : isRevealedCorrect
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                          : 'border-[#18181B] bg-[var(--surface)] text-[var(--text)]'
                    }`}
                  >
                    {target.showMarker && (
                      <ShapeMarker
                        index={target.index}
                        size={18}
                        active={Boolean(isRevealedCorrect && !isPopped)}
                      />
                    )}
                    <span className="text-sm font-extrabold leading-tight sm:text-base">
                      {currentQuestion?.type === 'number' &&
                      (isPopped || state.phase === 'reveal')
                        ? `정답 ${currentQuestion.correctAnswer}`
                        : target.label}
                    </span>
                    {isPopped && (
                      <span className="text-[11px] font-extrabold">팡! 적중</span>
                    )}
                  </div>
                </div>

                {/* 흔들리는 SVG 곡선 풍선 실 */}
                <svg
                  width="14"
                  height="24"
                  viewBox="0 0 14 24"
                  className="pointer-events-none text-[var(--muted)]"
                  aria-hidden="true"
                >
                  <path
                    d="M7 0 Q11 8 7 14 Q3 20 7 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                </svg>
              </div>
            );
          })}
        </div>

        {/* 하단 3명 점프 캐릭터 라인 */}
        <div className="grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-4">
          {state.students.map((student) => {
            const ans = state.answers[student.id];
            const isCorrect = ans?.isCorrect === true;
            const isLeaping = activeLeap?.studentId === student.id;
            const mood = isLeaping
              ? activeLeap.isCorrect
                ? 'excited'
                : 'oops'
              : isCorrect
                ? 'happy'
                : ans
                  ? 'oops'
                  : 'idle';

            return (
              <div
                key={student.id}
                className="flex flex-col items-center justify-end gap-2"
              >
                <div
                  className="transition-transform duration-300 ease-out"
                  style={
                    isLeaping
                      ? {
                          transform: `translate(${activeLeap.dxPercent}%, -104px) scale(1.12)`,
                        }
                      : {
                          transform: 'translate(0%, 0px) scale(1)',
                        }
                  }
                >
                  <StudentAvatar
                    student={student}
                    size={58}
                    costume="jump"
                    mood={mood}
                    highlighted={isCorrect || isLeaping}
                  />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-[var(--text)]">
                    {student.name}
                  </p>
                  <p
                    className={`text-xs font-semibold ${
                      isCorrect ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    {isLeaping
                      ? activeLeap.isCorrect
                        ? '풍선 터뜨렸다!'
                        : '통통 다시 도전!'
                      : isCorrect
                        ? '정답 잡기 성공!'
                        : ans
                          ? '다시 점프 도전!'
                          : '점프 준비'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
