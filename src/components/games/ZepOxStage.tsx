import { useEffect, useRef, useState } from 'react';
import type { RoomState } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { ShapeMarker } from '../ShapeMarker';
import { StudentAvatar } from '../StudentAvatar';

interface ZepOxStageProps {
  state: RoomState;
}

/**
 * 08 ZEP Quiz 운동장 달리기 무대
 * - 2구역(O/X), 3구역, 또는 4구역(2x2 사분면) 초록 운동장 아레나
 * - 큰 카운트다운 숫자(3초 이하 코랄 펄스)
 * - 3명 얼굴 캐릭터가 positions[id](x%, y%)로 부드럽게 달림
 * - 라운드 판정 시 오답 구역 바닥 어둡게 열림 + 탈락 캐릭터 빙글빙글 퐁당, 정답 구역 ConfettiBurst + 만세 점프
 */
export function ZepOxStage({ state }: ZepOxStageProps) {
  const { zepOx } = state.gameState.arcade;
  const prevSolvedRef = useRef<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);

  useEffect(() => {
    if (zepOx.roundSolved && !prevSolvedRef.current) {
      setBurstKey((k) => k + 1);
    }
    prevSolvedRef.current = zepOx.roundSolved;
  }, [zepOx.roundSolved]);

  const zoneCount = zepOx.zones.length;
  const gridClass =
    zoneCount <= 2
      ? 'grid-cols-2 grid-rows-1'
      : zoneCount === 3
        ? 'grid-cols-3 grid-rows-1'
        : 'grid-cols-2 grid-rows-2';

  const isUrgent = !zepOx.roundSolved && zepOx.roundSecondsLeft <= 3;

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 + 대형 카운트다운 타이머 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            ARCADE 04
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            ZEP Quiz 운동장 달리기
          </h3>
        </div>

        <div
          className={`flex items-center gap-2 rounded border-2 px-3.5 py-1.5 ${
            zepOx.roundSolved
              ? 'border-[#18181B] bg-[var(--surface-subtle)] text-[var(--text)]'
              : isUrgent
                ? 'animate-action-pulse border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                : 'border-[#18181B] bg-[var(--bg)] text-[var(--text)]'
          }`}
        >
          <span className="text-xs font-bold">
            {zepOx.roundSolved ? '판정 완료' : '남은 시간'}
          </span>
          <span className="text-2xl font-extrabold leading-none tabular-nums">
            {zepOx.roundSolved ? '0' : zepOx.roundSecondsLeft}
          </span>
          <span className="text-xs font-bold">초</span>
        </div>
      </div>

      {/* 초록 운동장 아레나 (구역 바닥 + 자유 이동 캐릭터 오버레이) */}
      <div className="relative h-[320px] w-full overflow-hidden rounded border-2 border-[#18181B] bg-[#DCFCE7] sm:h-[360px]">
        {/* 구역 바닥 그리드 */}
        <div className={`grid h-full w-full ${gridClass}`}>
          {zepOx.zones.map((zone) => {
            const isCorrectZone = zone.index === zepOx.correctZoneIndex;
            const isWrongOpened = zepOx.roundSolved && !isCorrectZone;
            const isCorrectLit = zepOx.roundSolved && isCorrectZone;

            return (
              <div
                key={zone.index}
                className={`relative flex flex-col items-center justify-center border border-dashed border-[#18181B]/35 p-3 text-center transition-colors duration-500 ${
                  isWrongOpened
                    ? 'bg-[#18181B]/80 text-white/45'
                    : isCorrectLit
                      ? 'bg-[#BBF7D0] text-[#18181B]'
                      : zone.index % 2 === 0
                        ? 'bg-[#DCFCE7] text-[#18181B]'
                        : 'bg-[#ECFDF5] text-[#18181B]'
                }`}
              >
                {/* 운동장 트랙 코너 라인 장식 */}
                <span className="pointer-events-none absolute top-2 left-2 rounded border border-[#18181B]/25 bg-[var(--surface)]/80 px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[var(--text)]">
                  {zone.index + 1}구역
                </span>

                <div className="flex flex-col items-center gap-1.5">
                  {zoneCount > 2 && (
                    <ShapeMarker
                      index={zone.index}
                      size={24}
                      active={false}
                    />
                  )}
                  <span
                    className={`font-extrabold tracking-tight ${
                      zoneCount <= 2
                        ? 'text-5xl sm:text-6xl'
                        : 'text-xl sm:text-2xl'
                    }`}
                  >
                    {zone.label}
                  </span>
                </div>

                {isCorrectLit && (
                  <span className="mt-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-2.5 py-0.5 text-xs font-extrabold text-white">
                    정답 구역! +20점
                  </span>
                )}
                {isWrongOpened && (
                  <span className="mt-2 rounded border border-white/25 px-2 py-0.5 text-xs font-bold text-white/70">
                    바닥 열림!
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* 3명 얼굴 캐릭터 자유 이동 레이어 */}
        <div className="pointer-events-none absolute inset-0 z-20">
          {state.students.map((student) => {
            const pos = zepOx.positions[student.id] ?? { x: 50, y: 50 };
            const isEliminated =
              zepOx.roundSolved && zepOx.eliminatedIds.includes(student.id);
            const isSurvivor = zepOx.roundSolved && !isEliminated;

            return (
              <div
                key={student.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-250 ease-linear"
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                }}
              >
                <div
                  className={`flex flex-col items-center gap-1 transition-all duration-700 ${
                    isEliminated
                      ? 'scale-0 rotate-180 opacity-15'
                      : 'scale-100 rotate-0 opacity-100'
                  }`}
                >
                  <StudentAvatar
                    student={student}
                    size={54}
                    mood={isSurvivor ? 'excited' : isEliminated ? 'oops' : 'idle'}
                    highlighted={isSurvivor}
                  />
                  <span className="rounded border border-[#18181B] bg-[var(--surface)] px-2 py-0.5 text-xs font-extrabold text-[var(--text)]">
                    {student.name}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 하단 안내 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--muted)]">
        <span>
          태블릿 방향 패드나 빠른 이동 버튼으로 정답 구역에 달려가 서 있으세요!
        </span>
        <span className="tabular-nums text-[var(--text)]">
          정답 구역 생존 시 +20점
        </span>
      </div>
    </div>
  );
}
