import { useEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { BOARD_TILES } from '../../domain/gameEngine';
import type { RoomState, StudentId } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { NeonNameTag, StudentAvatar } from '../StudentAvatar';
import { BoardTileIllustration } from './BoardTileIllustration';

interface BoardStageProps {
  state: RoomState;
}

/**
 * 02 보물섬 얼굴 보드게임 무대
 * - 12칸 모두 고유한 페이퍼북 SVG 일러스트 + 통통 튀는 개별 애니메이션
 * - 출렁이는 바다 물결 배경 + 칸 사이 방향 화살표
 * - 데구르르 주사위 + 한 칸씩 깡총깡총 순차 이동 + 이벤트 칸 컨페티·만세 점프
 */
export function BoardStage({ state }: BoardStageProps) {
  const { board } = state.gameState;

  const [displayPositions, setDisplayPositions] = useState<Record<StudentId, number>>(
    () => ({ ...board.positions }),
  );
  const displayPosRef = useRef<Record<StudentId, number>>({ ...board.positions });
  displayPosRef.current = displayPositions;

  const [rollingDice, setRollingDice] = useState<{
    active: boolean;
    face: number;
    studentName: string;
    settled: boolean;
  } | null>(null);
  const [hoppingStudentId, setHoppingStudentId] = useState<StudentId | null>(null);
  const [pressedTileIndex, setPressedTileIndex] = useState<number | null>(null);
  const [celebratingAll, setCelebratingAll] = useState<boolean>(false);
  const [confettiKey, setConfettiKey] = useState<number>(0);
  const [floatingEvent, setFloatingEvent] = useState<{
    key: number;
    text: string;
  } | null>(null);

  const lastRollRef = useRef<typeof board.lastRoll>(null);

  useEffect(() => {
    const allZero =
      board.positions.s1 === 0 &&
      board.positions.s2 === 0 &&
      board.positions.s3 === 0 &&
      board.lastRoll === null;
    if (allZero) {
      setDisplayPositions({ s1: 0, s2: 0, s3: 0 });
      setRollingDice(null);
      setHoppingStudentId(null);
      setCelebratingAll(false);
    }
  }, [board.positions.s1, board.positions.s2, board.positions.s3, board.lastRoll]);

  useEffect(() => {
    const roll = board.lastRoll;
    if (!roll || roll === lastRollRef.current) {
      return;
    }
    lastRollRef.current = roll;

    const student = state.students.find((s) => s.id === roll.studentId);
    const studentName = student?.name ?? roll.studentId;
    const targetPos = board.positions[roll.studentId] ?? 0;
    const startPos = displayPosRef.current[roll.studentId] ?? 0;

    const timers: number[] = [];

    setRollingDice({
      active: true,
      face: (roll.dice % 3) + 1,
      studentName,
      settled: false,
    });

    const intervalId = window.setInterval(() => {
      setRollingDice((prev) =>
        prev && prev.active
          ? { ...prev, face: (prev.face % 3) + 1 }
          : prev,
      );
    }, 85);

    const stopRollTimer = window.setTimeout(() => {
      window.clearInterval(intervalId);
      setRollingDice({
        active: false,
        face: roll.dice,
        studentName,
        settled: true,
      });

      const totalSteps = Math.max(0, targetPos - startPos);
      if (totalSteps === 0) {
        setDisplayPositions({ ...board.positions });
      } else {
        setHoppingStudentId(roll.studentId);
        for (let step = 1; step <= totalSteps; step++) {
          const stepTimer = window.setTimeout(() => {
            const nextPos = startPos + step;
            setDisplayPositions((prev) => ({
              ...prev,
              [roll.studentId]: nextPos,
            }));
            setPressedTileIndex(nextPos);
          }, step * 260);
          timers.push(stepTimer);
        }
      }

      const finishTimer = window.setTimeout(() => {
        setHoppingStudentId(null);
        setPressedTileIndex(null);
        setDisplayPositions({ ...board.positions });

        if (roll.eventText) {
          setConfettiKey((k) => k + 1);
          setFloatingEvent({ key: Date.now(), text: roll.eventText });
          setCelebratingAll(true);
          const endCelebrateTimer = window.setTimeout(() => {
            setCelebratingAll(false);
          }, 1500);
          timers.push(endCelebrateTimer);
        }
      }, totalSteps * 260 + 220);
      timers.push(finishTimer);
    }, 780);
    timers.push(stopRollTimer);

    return () => {
      window.clearInterval(intervalId);
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, [board.lastRoll, board.positions, state.students]);

  const lastRollStudent = board.lastRoll
    ? state.students.find((s) => s.id === board.lastRoll?.studentId)
    : null;
  const lastRollHasCatchUp = Boolean(board.lastRoll?.eventText?.includes('추격 부스터'));
  const leaderPos = Math.max(
    0,
    ...state.students.map((s) => board.positions[s.id] ?? 0),
  );

  const pendingNames = board.pendingRollIds
    .map((id) => state.students.find((s) => s.id === id)?.name ?? id)
    .join(', ');

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={confettiKey} />

      {floatingEvent && (
        <div
          key={floatingEvent.key}
          className="animate-float-up-score pointer-events-none absolute top-14 left-1/2 z-30 -translate-x-1/2 rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-4 py-1.5 text-sm font-extrabold whitespace-nowrap text-[var(--accent-text)]"
        >
          {floatingEvent.text}
        </div>
      )}

      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-xs font-semibold tabular-nums text-[var(--muted)]">
            02
          </span>
          <h3 className="text-base font-bold tracking-tight text-[var(--text)]">
            보물섬 얼굴 보드게임
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          {board.pendingRollIds.length > 0 ? (
            <span className="animate-action-pulse rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-[var(--accent)]">
              주사위 차례: {pendingNames}
            </span>
          ) : (
            <span className="text-[var(--muted)]">
              총 <span className="tabular-nums">{BOARD_TILES.length}</span>칸 보물섬 탐험
            </span>
          )}
        </div>
      </div>

      {/* 데구르르 회전하는 대형 주사위 배너 */}
      {rollingDice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3">
          <div className="flex items-center gap-3.5">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded border-2 border-[#18181B] bg-[var(--surface)] text-2xl font-extrabold tabular-nums text-[var(--accent)] ${
                rollingDice.active ? 'animate-dice-tumble' : 'animate-dice-settle'
              }`}
            >
              {rollingDice.face}
            </div>
            <div>
              <p className="text-sm font-extrabold text-[var(--text)] sm:text-base">
                {rollingDice.active
                  ? `${rollingDice.studentName} 친구의 주사위가 데구르르 굴러가요!`
                  : `${rollingDice.studentName} 친구가 주사위 ${rollingDice.face}칸을 굴렸어요!`}
              </p>
              {!rollingDice.active && board.lastRoll?.eventText && (
                <p className="text-xs font-extrabold text-[var(--accent)] sm:text-sm">
                  {board.lastRoll.eventText}
                </p>
              )}
            </div>
          </div>

          {!rollingDice.active && lastRollStudent && (
            <div className="flex flex-wrap items-center gap-2">
              {lastRollHasCatchUp && (
                <span className="inline-flex items-center gap-1 rounded-xl border-[3px] border-[#1e293b] bg-[#FACC15] px-3 py-1 text-xs font-extrabold text-[#1e293b] shadow-[0_3px_0_#1e293b]">
                  <Zap className="h-3.5 w-3.5 fill-[#1e293b] text-[#1e293b]" aria-hidden="true" />
                  <span>추격 부스터 +1칸!</span>
                </span>
              )}
              <span className="rounded border border-[#18181B] bg-[var(--surface)] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[var(--text)]">
                +{rollingDice.face + (lastRollHasCatchUp ? 1 : 0)}칸 이동
              </span>
            </div>
          )}
        </div>
      )}

      {/* 그림책 보물섬 3D 입체 보드판 */}
      <div className="stage-3d-wrap relative overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-3 sm:p-4">
        {/* 출렁이는 바다 물결 배경 SVG */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
          preserveAspectRatio="none"
          viewBox="0 0 800 420"
          aria-hidden="true"
        >
          <g className="animate-cloud-drift" stroke="#93C5FD" strokeWidth="2.5" fill="none" strokeLinecap="round">
            <path d="M20 55 Q50 43 80 55 T140 55 T200 55" />
            <path d="M560 45 Q590 33 620 45 T680 45 T740 45" />
            <path d="M280 210 Q310 198 340 210 T400 210 T460 210" />
            <path d="M60 365 Q90 353 120 365 T180 365 T240 365" />
            <path d="M540 370 Q570 358 600 370 T660 370 T720 370" />
          </g>
        </svg>

        {/* 12칸 입체 3D 일러스트 그리드 */}
        <div className="stage-3d-floor relative z-10 grid grid-cols-3 gap-2.5 rounded bg-[var(--bg)]/60 p-2 sm:grid-cols-4 sm:gap-3">
          {BOARD_TILES.map((tile) => {
            const studentsOnTile = state.students.filter(
              (student) => (displayPositions[student.id] ?? 0) === tile.index,
            );
            const isSpecial =
              tile.kind === 'goal' ||
              tile.kind === 'treasure' ||
              tile.kind === 'bonus' ||
              tile.kind === 'cheer';
            const isGoal = tile.kind === 'goal';
            const isPressed = pressedTileIndex === tile.index;
            const hasNext = tile.index < BOARD_TILES.length - 1;

            return (
              <div
                key={tile.index}
                className={`relative flex min-h-[126px] flex-col items-center justify-between rounded border-2 p-2 transition-colors sm:min-h-[144px] sm:p-2.5 ${
                  isPressed
                    ? 'animate-tile-press card-3d-depth-accent border-[var(--accent)] bg-[var(--accent-soft)]'
                    : isGoal
                      ? 'card-3d-depth-accent border-[var(--accent)] bg-[var(--accent-soft)]'
                      : isSpecial
                        ? 'card-3d-depth border-[#18181B]/45 bg-[var(--surface)]'
                        : 'card-3d-depth border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                {/* 좌상단 칸 번호 + 우상단 보너스 숫자 배지 */}
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`inline-flex h-5 min-w-[22px] items-center justify-center rounded border px-1 text-[11px] font-extrabold tabular-nums ${
                      isGoal || isPressed
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                    }`}
                  >
                    {tile.index + 1}
                  </span>
                  {tile.delta !== undefined && (
                    <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[var(--accent)]">
                      +{tile.delta}
                    </span>
                  )}
                </div>

                {/* 중앙 주인공: 커스텀 통통 튀는 SVG 일러스트 */}
                <div className="relative my-0.5 flex items-center justify-center">
                  <BoardTileIllustration tile={tile} size={58} />

                  {/* 해당 칸에 학생 말이 있으면 일러스트 앞쪽에 생동감 있게 배치 */}
                  {studentsOnTile.length > 0 && (
                    <div className="absolute -bottom-1 left-1/2 z-20 flex -translate-x-1/2 items-end gap-1">
                      {studentsOnTile.map((student) => {
                        const isHopping = hoppingStudentId === student.id;
                        const mood = celebratingAll
                          ? 'excited'
                          : isHopping
                            ? 'jumping'
                            : 'idle';
                        return (
                          <div
                            key={`${student.id}-${tile.index}`}
                            title={`${student.name} (${tile.index + 1}번 칸)`}
                          >
                            <StudentAvatar
                              student={student}
                              size={60}
                              costume="board"
                              mood={mood}
                              highlighted={
                                board.lastRoll?.studentId === student.id ||
                                celebratingAll
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 하단 짧은 보조 캡션 */}
                <span
                  className={`mt-1 w-full truncate text-center text-[11px] font-extrabold leading-tight ${
                    isGoal ? 'text-[var(--accent)]' : 'text-[var(--text)]'
                  }`}
                >
                  {tile.label}
                </span>

                {/* 다음 칸 방향 화살표 (우측) */}
                {hasNext && (
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    className="pointer-events-none absolute top-1/2 -right-2.5 z-20 hidden -translate-y-1/2 sm:block"
                    aria-hidden="true"
                  >
                    <circle cx="7" cy="7" r="6" fill="#FFFFFF" stroke="#DDD7CC" strokeWidth="1.2" />
                    <path
                      d="M5 4.5 L8.8 7 L5 9.5"
                      fill="none"
                      stroke="#D94826"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 하단 3명 현재 칸 요약 */}
      <div className="grid grid-cols-1 gap-2 border-t border-[var(--border)] pt-3 sm:grid-cols-3">
        {state.students.map((student) => {
          const pos = displayPositions[student.id] ?? 0;
          const actualPos = board.positions[student.id] ?? 0;
          const tileLabel = BOARD_TILES[pos]?.label ?? '';
          const isPending = board.pendingRollIds.includes(student.id);
          const canCatchUpBoost =
            state.phase !== 'finished' && leaderPos - actualPos >= 3;
          return (
            <div
              key={student.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-2 text-xs ${
                isPending
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <NeonNameTag student={student} size="sm" />
                {canCatchUpBoost && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border-2 border-[#1e293b] bg-[#FACC15] px-2 py-0.5 text-[11px] font-extrabold text-[#1e293b] shadow-[0_2px_0_#1e293b]">
                    <Zap className="h-3 w-3 fill-[#1e293b] text-[#1e293b]" aria-hidden="true" />
                    <span>추격 부스터 +1칸!</span>
                  </span>
                )}
              </div>
              <span className="shrink-0 font-semibold tabular-nums text-[var(--muted)]">
                {pos + 1}칸 ({tileLabel})
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
