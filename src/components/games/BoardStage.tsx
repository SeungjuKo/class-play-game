import { BOARD_TILES } from '../../domain/gameEngine';
import type { RoomState } from '../../domain/types';
import { StudentAvatar } from '../StudentAvatar';

interface BoardStageProps {
  state: RoomState;
}

/**
 * 02 보물섬 얼굴 보드게임 무대
 * - BOARD_TILES 12칸 그리드
 * - 각 칸 위에 위치한 학생 얼굴 말 표시
 * - 최근 주사위 결과 및 이벤트 안내
 */
export function BoardStage({ state }: BoardStageProps) {
  const { board } = state.gameState;
  const lastRollStudent = board.lastRoll
    ? state.students.find((s) => s.id === board.lastRoll?.studentId)
    : null;

  const pendingNames = board.pendingRollIds
    .map((id) => state.students.find((s) => s.id === id)?.name ?? id)
    .join(', ');

  return (
    <div className="flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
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
            <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-[var(--accent)]">
              주사위 차례: {pendingNames}
            </span>
          ) : (
            <span className="text-[var(--muted)]">
              총 <span className="tabular-nums">{BOARD_TILES.length}</span>칸 코스
            </span>
          )}
        </div>
      </div>

      {/* 최근 주사위 결과 배너 */}
      {board.lastRoll && lastRollStudent && (
        <div className="animate-dice-settle flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--accent)] bg-[var(--surface)] text-base font-extrabold tabular-nums text-[var(--accent)]">
              {board.lastRoll.dice}
            </span>
            <p className="text-sm font-bold text-[var(--text)]">
              {lastRollStudent.name} 친구가 주사위{' '}
              <span className="tabular-nums text-[var(--accent)]">
                {board.lastRoll.dice}
              </span>
              칸을 굴렸어요!
            </p>
          </div>
          {board.lastRoll.eventText && (
            <span className="text-sm font-bold text-[var(--accent)]">
              {board.lastRoll.eventText}
            </span>
          )}
        </div>
      )}

      {/* 12칸 보드 그리드 (모바일 3열, 태블릿/칠판 4열) */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5">
        {BOARD_TILES.map((tile) => {
          const studentsOnTile = state.students.filter(
            (student) => (board.positions[student.id] ?? 0) === tile.index,
          );
          const isSpecial =
            tile.kind === 'goal' ||
            tile.kind === 'treasure' ||
            tile.kind === 'bonus' ||
            tile.kind === 'cheer';
          const isGoal = tile.kind === 'goal';

          return (
            <div
              key={tile.index}
              className={`relative flex min-h-[88px] flex-col justify-between rounded border p-2.5 sm:min-h-[100px] ${
                isGoal
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : isSpecial
                    ? 'border-[var(--text)]/35 bg-[var(--surface-subtle)]'
                    : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <span
                  className={`text-xs font-bold tabular-nums ${
                    isGoal ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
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
              <div className="mt-2 flex min-h-[42px] flex-wrap items-end gap-1.5">
                {studentsOnTile.map((student) => (
                  <div
                    key={student.id}
                    className="flex flex-col items-center"
                    title={`${student.name} (${tile.index + 1}번 칸)`}
                  >
                    <StudentAvatar
                      student={student}
                      size={38}
                      costume="board"
                      highlighted={board.lastRoll?.studentId === student.id}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* 하단 3명 현재 칸 요약 */}
      <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
        {state.students.map((student) => {
          const pos = board.positions[student.id] ?? 0;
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
