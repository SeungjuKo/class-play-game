import type { RoomState } from '../../domain/types';
import { StudentAvatar } from '../StudentAvatar';

interface CakeStageProps {
  state: RoomState;
}

const LAYER_STYLES = [
  { bg: '#FFFFFF', cream: '#EFECE4', label: '생크림 시트' },
  { bg: '#F7F5F0', cream: '#D94826', label: '딸기 크림 시트' },
  { bg: '#EFECE4', cream: '#18181B', label: '초코 크림 시트' },
];

/**
 * 03 얼굴 요리사 케이크 쌓기 무대
 * - 요리사 모자를 쓴 3명 얼굴 캐릭터
 * - 정답 후 액션으로 층층이 쌓이는 케이크 타워
 */
export function CakeStage({ state }: CakeStageProps) {
  const { cake } = state.gameState;
  const lastThrower = cake.lastThrowerId
    ? state.students.find((s) => s.id === cake.lastThrowerId)
    : null;
  const pendingNames = cake.pendingThrowIds
    .map((id) => state.students.find((s) => s.id === id)?.name ?? id)
    .join(', ');

  const displayLayers = Math.min(cake.layers, 12);
  const completed = cake.layers >= cake.targetLayers;

  return (
    <div className="flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-xs font-semibold tabular-nums text-[var(--muted)]">
            03
          </span>
          <h3 className="text-base font-bold tracking-tight text-[var(--text)]">
            얼굴 요리사 케이크 쌓기
          </h3>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-[var(--muted)]">
            현재 높이{' '}
            <strong className="font-bold tabular-nums text-[var(--text)]">
              {cake.layers}
            </strong>
            <span className="tabular-nums text-[var(--muted)]">
              {' '}
              / 목표 {cake.targetLayers}층
            </span>
          </span>
        </div>
      </div>

      {/* 최근 기여자 / 대기 안내 */}
      {(cake.pendingThrowIds.length > 0 || lastThrower) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm">
          {lastThrower ? (
            <span className="font-bold text-[var(--text)]">
              방금{' '}
              <span className="text-[var(--accent)]">{lastThrower.name}</span>{' '}
              요리사가 케이크 한 층을 올렸어요!
            </span>
          ) : (
            <span className="text-[var(--muted)]">
              문제를 맞히고 케이크 층을 올려 보세요.
            </span>
          )}
          {cake.pendingThrowIds.length > 0 && (
            <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
              올릴 차례: {pendingNames}
            </span>
          )}
        </div>
      )}

      {/* 본 무대: 케이크 타워 + 좌우/하단 요리사 3명 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_240px]">
        {/* 케이크 타워 */}
        <div className="flex min-h-[250px] flex-col items-center justify-end rounded border border-[var(--border)] bg-[var(--bg)] px-4 pt-6 pb-4">
          {cake.layers === 0 ? (
            <div className="my-auto text-center">
              <p className="text-sm font-bold text-[var(--text)]">
                아직 케이크가 비어 있어요
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                정답을 맞힌 친구가 태블릿에서 케이크 층 올리기를 눌러 보세요.
              </p>
            </div>
          ) : (
            <div className="flex w-full max-w-[300px] flex-col-reverse items-center gap-1">
              {Array.from({ length: displayLayers }).map((_, idx) => {
                const style = LAYER_STYLES[idx % LAYER_STYLES.length];
                const widthPercent = Math.max(58, 96 - idx * 3);
                const isTop = idx === displayLayers - 1;
                return (
                  <div
                    key={idx}
                    className={`relative flex h-8 items-center justify-between overflow-hidden rounded border-2 border-[#18181B] px-3 ${
                      isTop ? 'animate-cake-drop' : ''
                    }`}
                    style={{
                      width: `${widthPercent}%`,
                      backgroundColor: style.bg,
                    }}
                  >
                    {/* 상단 크림 스트라이프 */}
                    <span
                      className="pointer-events-none absolute inset-x-0 top-0 h-2"
                      style={{ backgroundColor: style.cream }}
                      aria-hidden="true"
                    />
                    <span className="relative z-10 mt-1 text-[11px] font-bold tabular-nums text-[var(--muted)]">
                      {idx + 1}층
                    </span>
                    <span className="relative z-10 mt-1 text-[11px] font-semibold text-[var(--text)]">
                      {style.label}
                    </span>
                  </div>
                );
              })}

              {/* 목표 달성 시 최상단 촛불 장식 */}
              {completed && (
                <div className="mb-1 flex flex-col items-center">
                  <span className="h-3 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                  <span className="h-5 w-2 border border-[#18181B] bg-[var(--surface)]" aria-hidden="true" />
                  <span className="mt-1 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
                    목표 케이크 완성!
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 케이크 받침대 */}
          <div className="mt-2 h-3 w-full max-w-[320px] rounded border-2 border-[#18181B] bg-[var(--surface)]" />
          <div className="h-2.5 w-28 border-x-2 border-b-2 border-[#18181B] bg-[var(--surface-subtle)]" />
        </div>

        {/* 요리사 3명 대기열 */}
        <div className="flex flex-col justify-between gap-3 rounded border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            우리반 요리사 팀
          </p>
          <div className="grid grid-cols-3 gap-2 md:grid-cols-1 md:gap-4">
            {state.students.map((student) => {
              const isPending = cake.pendingThrowIds.includes(student.id);
              const isLast = cake.lastThrowerId === student.id;
              return (
                <div
                  key={student.id}
                  className={`flex flex-col items-center gap-2 rounded border px-2.5 pt-6 pb-2.5 md:flex-row md:pt-4 ${
                    isPending
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  <StudentAvatar
                    student={student}
                    size={48}
                    costume="chef"
                    highlighted={isPending || isLast}
                  />
                  <div className="min-w-0 text-center md:text-left">
                    <p className="truncate text-sm font-bold text-[var(--text)]">
                      {student.name}
                    </p>
                    <p className="text-xs font-medium text-[var(--muted)]">
                      {isPending
                        ? '층 올리기 대기'
                        : isLast
                          ? '방금 층 추가'
                          : '준비 완료'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
