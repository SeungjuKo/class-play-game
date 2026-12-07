import { useEffect, useRef, useState } from 'react';
import { BOARD_TILES } from '../../domain/gameEngine';
import type { RoomState, StudentId } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { StudentAvatar } from '../StudentAvatar';

interface BoardStageProps {
  state: RoomState;
}

/**
 * 02 보물섬 얼굴 보드게임 무대
 * - 주사위 굴림 시 0.8초간 큰 주사위가 데구르르 회전하며 숫자가 바뀌다가 쿵! 멈추는 연출
 * - 말 이동 시 이전 위치에서 목표 위치까지 한 칸씩 깡총! 깡총! 순차 이동(260ms/칸) + 타일 눌림
 * - 이벤트 칸(보물/점프/만세/도착) 도착 시 컨페티 + 플로팅 텍스트 + 3명 동시 만세 점프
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

  // 게임 리셋 등으로 위치가 0으로 돌아간 경우 즉시 동기화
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

  // 주사위 굴림 및 순차 이동 연출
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

    // 1단계: 0.8초간 큰 주사위가 데구르르 회전하며 숫자 빠르게 변경
    setRollingDice({
      active: true,
      face: ((roll.dice % 3) + 1),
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

      // 2단계: 한 칸씩 깡총! 깡총! 순차 이동 (260ms/칸)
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

      // 3단계: 착지 완료 후 이벤트 칸 연출 (컨페티 + 플로팅 + 3명 동시 만세 점프)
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

  const pendingNames = board.pendingRollIds
    .map((id) => state.students.find((s) => s.id === id)?.name ?? id)
    .join(', ');

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      {/* 이벤트 칸 컨페티 */}
      <ConfettiBurst triggerKey={confettiKey} />

      {/* 플로팅 이벤트 배지 */}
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
              총 <span className="tabular-nums">{BOARD_TILES.length}</span>칸 코스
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
            <span className="rounded border border-[#18181B] bg-[var(--surface)] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[var(--text)]">
              +{rollingDice.face}칸 이동
            </span>
          )}
        </div>
      )}

      {/* 12칸 보드 그리드 */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5">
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

          return (
            <div
              key={tile.index}
              className={`relative flex min-h-[90px] flex-col justify-between rounded border p-2.5 transition-colors sm:min-h-[104px] ${
                isPressed ? 'animate-tile-press border-[var(--accent)] bg-[var(--accent-soft)]' : ''
              } ${
                !isPressed && isGoal
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : !isPressed && isSpecial
                    ? 'border-[var(--text)]/35 bg-[var(--surface-subtle)]'
                    : !isPressed
                      ? 'border-[var(--border)] bg-[var(--bg)]'
                      : ''
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <span
                  className={`text-xs font-bold tabular-nums ${
                    isGoal || isPressed ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {String(tile.index + 1).padStart(2, '0')}
                </span>
                <span
                  className={`text-right text-[11px] font-bold leading-tight sm:text-xs ${
                    isGoal ? 'text-[var(--accent)]' : 'text-[var(--text)]'
                  }`}
                >
                  {tile.label}
                </span>
              </div>

              {/* 해당 칸에 서 있는 학생 얼굴 말 */}
              <div className="mt-2 flex min-h-[44px] flex-wrap items-end gap-1.5">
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
                      className="flex flex-col items-center"
                      title={`${student.name} (${tile.index + 1}번 칸)`}
                    >
                      <StudentAvatar
                        student={student}
                        size={40}
                        costume="board"
                        mood={mood}
                        highlighted={
                          board.lastRoll?.studentId === student.id || celebratingAll
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 하단 3명 현재 칸 요약 */}
      <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
        {state.students.map((student) => {
          const pos = displayPositions[student.id] ?? 0;
          const tileLabel = BOARD_TILES[pos]?.label ?? '';
          const isPending = board.pendingRollIds.includes(student.id);
          return (
            <div
              key={student.id}
              className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 text-xs ${
                isPending
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <span className="truncate font-bold text-[var(--text)]">
                {student.name}
              </span>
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
