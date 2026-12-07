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
 * - 하이라이트 반사광·매듭·곡선 실이 있는 진짜 풍선 일러스트
 * - 상단 둥둥 떠가는 구름 SVG + 하단 둥근 잔디 언덕 SVG 배경
 * - 응답 시 학생 얼굴이 해당 풍선 위치로 높이 도약 + 8방향 파열선 + 컨페티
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

  useEffect(() => {
    lastSeqRef.current = 0;
    setActiveLeap(null);
    setShakingBalloonIndex(null);
    setBurstInfo(null);
  }, [currentQuestion?.id]);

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

    const impactTimer = window.setTimeout(() => {
      if (latest.isCorrect) {
        setBurstInfo({ key: latest.seq, optionIndex: clampedTarget });
        setConfettiKey((k) => k + 1);
      } else {
        setShakingBalloonIndex(clampedTarget);
      }
    }, 220);
    timers.push(impactTimer);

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

      {/* 무대 본체: 둥둥 구름 + 잔디 언덕 그림책 배경 */}
      <div className="relative flex min-h-[310px] flex-col justify-between gap-6 overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-4 sm:min-h-[340px] sm:p-5">
        {/* 상단 둥둥 떠가는 구름 SVG 배경 */}
        <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-between px-4 opacity-85" aria-hidden="true">
          <svg width="78" height="36" viewBox="0 0 78 36" className="animate-cloud-drift">
            <path
              d="M14 30 C7 30 5 22 11 18 C11 10 21 6 28 11 C34 4 48 6 51 15 C60 14 66 22 60 28 C58 30 55 30 52 30 Z"
              fill="#FFFFFF"
              stroke="#DDD7CC"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <svg
            width="68"
            height="32"
            viewBox="0 0 68 32"
            className="animate-cloud-drift"
            style={{ animationDelay: '900ms' }}
          >
            <path
              d="M12 26 C6 26 5 19 10 16 C11 9 20 6 26 10 C32 5 44 7 46 15 C54 15 58 22 52 26 Z"
              fill="#FFFFFF"
              stroke="#DDD7CC"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* 하단 둥근 잔디 언덕 SVG 배경 */}
        <svg
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full"
          preserveAspectRatio="none"
          viewBox="0 0 800 110"
          aria-hidden="true"
        >
          <path
            d="M0 110 L0 62 Q180 18 400 54 T800 44 L800 110 Z"
            fill="#DCFCE7"
            stroke="#86EFAC"
            strokeWidth="2"
          />
          <path
            d="M0 110 L0 78 Q240 42 520 74 T800 66 L800 110 Z"
            fill="#BBF7D0"
          />
        </svg>

        {/* 상단 진짜 풍선 타깃 영역 */}
        <div className="relative z-10 flex flex-wrap items-center justify-around gap-3 pt-4 sm:gap-5">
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
                {/* 정답 풍선 적중 시 8방향 SVG 파열선 + `+10점!` */}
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
                  className={`flex flex-col items-center ${
                    isShaking
                      ? 'animate-head-shake'
                      : !isPopped
                        ? 'animate-balloon-float'
                        : ''
                  }`}
                  style={
                    !isPopped && !isShaking
                      ? {
                          animationDelay: `${target.index * 360}ms`,
                          animationDuration: `${2.8 + (target.index % 3) * 0.45}s`,
                        }
                      : undefined
                  }
                >
                  {/* 풍선 몸체 + 하이라이트 반사광 */}
                  <div
                    className={`relative flex min-h-[86px] min-w-[108px] max-w-[192px] flex-col items-center justify-center gap-1 rounded-full border-2 px-4 py-3 text-center transition-colors ${
                      isPopped
                        ? 'animate-balloon-pop border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : isRevealedCorrect
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                          : 'border-[#18181B] bg-[var(--surface)] text-[var(--text)]'
                    }`}
                  >
                    {/* 풍선 반사광 하이라이트 SVG */}
                    {!isPopped && (
                      <svg
                        width="22"
                        height="26"
                        viewBox="0 0 22 26"
                        className="pointer-events-none absolute top-2.5 left-3.5 opacity-60"
                        aria-hidden="true"
                      >
                        <path
                          d="M15 3 C8 5 4 11 4 19"
                          fill="none"
                          stroke={isRevealedCorrect ? '#FFFFFF' : '#DDD7CC'}
                          strokeWidth="3.2"
                          strokeLinecap="round"
                        />
                      </svg>
                    )}

                    {target.showMarker && (
                      <ShapeMarker
                        index={target.index}
                        size={18}
                        active={Boolean(isRevealedCorrect && !isPopped)}
                      />
                    )}
                    <span className="relative z-10 text-sm font-extrabold leading-tight sm:text-base">
                      {currentQuestion?.type === 'number' &&
                      (isPopped || state.phase === 'reveal')
                        ? `정답 ${currentQuestion.correctAnswer}`
                        : target.label}
                    </span>
                    {isPopped && (
                      <span className="text-[11px] font-extrabold">팡! 적중</span>
                    )}
                  </div>

                  {/* 풍선 매듭 삼각형 + 살랑이는 곡선 실 */}
                  <svg
                    width="18"
                    height="30"
                    viewBox="0 0 18 30"
                    className="pointer-events-none -mt-0.5"
                    aria-hidden="true"
                  >
                    <polygon
                      points="9,0 14,7 4,7"
                      fill={isRevealedCorrect ? '#D94826' : '#FFFFFF'}
                      stroke="#18181B"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M9 7 Q13 14 9 19 Q5 24 9 30"
                      fill="none"
                      stroke="#57534E"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>
            );
          })}
        </div>

        {/* 하단 3명 점프 캐릭터 라인 (잔디 언덕 위) */}
        <div className="relative z-10 grid grid-cols-3 gap-3 pt-4">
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
                          transform: `translate(${activeLeap.dxPercent}%, -106px) scale(1.12)`,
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
                <div className="rounded border border-[var(--border)] bg-[var(--surface)]/95 px-2.5 py-1 text-center">
                  <p className="text-sm font-extrabold text-[var(--text)]">
                    {student.name}
                  </p>
                  <p
                    className={`text-xs font-bold ${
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
