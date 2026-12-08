import { useEffect, useRef, useState } from 'react';
import type { RoomState, SkyPlatform, StudentId } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { NeonNameTag, StudentAvatar } from '../StudentAvatar';

interface SkyJumpStageProps {
  state: RoomState;
}

/**
 * 발판 종류별 페이퍼북 SVG (잔디/구름/스프링/하늘 성)
 */
function PlatformSvg({
  platform,
  isGoal,
}: {
  platform: SkyPlatform;
  isGoal: boolean;
}) {
  if (isGoal) {
    return (
      <svg width="96" height="40" viewBox="0 0 96 40" aria-hidden="true" className="animate-tile-bounce">
        <rect x="14" y="18" width="68" height="18" rx="4" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" />
        <rect x="24" y="8" width="12" height="12" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
        <rect x="42" y="4" width="12" height="16" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
        <rect x="60" y="8" width="12" height="12" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
        <polygon points="48,0 56,5 48,8" fill="#D94826" />
      </svg>
    );
  }

  if (platform.level === 0) {
    return (
      <svg width="92" height="22" viewBox="0 0 92 22" aria-hidden="true">
        <rect x="4" y="4" width="84" height="14" rx="4" fill="#86EFAC" stroke="#18181B" strokeWidth="2.2" />
        <line x1="12" y1="10" x2="80" y2="10" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (platform.kind === 'spring') {
    return (
      <svg width="86" height="32" viewBox="0 0 86 32" aria-hidden="true" className="animate-spring-boing">
        <rect x="10" y="4" width="66" height="10" rx="3" fill="#D94826" stroke="#18181B" strokeWidth="2.2" />
        <path
          d="M24 14 L62 19 L24 24 L62 29"
          fill="none"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (platform.kind === 'cloud') {
    return (
      <svg width="94" height="30" viewBox="0 0 94 30" aria-hidden="true" className="animate-rainbow-float">
        <path
          d="M16 25 C8 25 6 17 13 14 C14 7 24 4 32 8 C39 2 55 2 62 8 C70 5 80 8 81 14 C88 17 86 25 78 25 Z"
          fill="#FFFFFF"
          stroke="#18181B"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg width="88" height="22" viewBox="0 0 88 22" aria-hidden="true">
      <rect x="4" y="4" width="80" height="14" rx="4" fill="#EFECE4" stroke="#18181B" strokeWidth="2.2" />
      <line x1="12" y1="9" x2="76" y2="9" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 07 하늘 계단 점프 2D 무대 (김킷 Don't Look Down 스타일)
 * - 0층(잔디) -> 구름층 -> 스프링층 -> 20층(하늘 성 SVG!)
 * - 1등 높이에 맞춘 6개 층 뷰포트 + 3레인 발판 + 우측 0~20층 고도 미니바
 */
export function SkyJumpStage({ state }: SkyJumpStageProps) {
  const { skyJump } = state.gameState.arcade;
  const lastActionIdRef = useRef<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [activeActionStudent, setActiveActionStudent] = useState<{
    studentId: StudentId;
    kind: 'jump' | 'spring' | 'slip';
  } | null>(null);

  useEffect(() => {
    const act = skyJump.lastAction;
    if (!act || act.id === lastActionIdRef.current) return;
    lastActionIdRef.current = act.id;
    setActiveActionStudent({ studentId: act.studentId, kind: act.kind });

    if (
      act.kind === 'spring' ||
      skyJump.height[act.studentId] >= skyJump.targetHeight
    ) {
      setBurstKey((k) => k + 1);
    }

    const timer = window.setTimeout(() => {
      setActiveActionStudent(null);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [skyJump.lastAction, skyJump.height, skyJump.targetHeight]);

  const maxStudentHeight = Math.max(
    skyJump.height.s1,
    skyJump.height.s2,
    skyJump.height.s3,
  );
  const maxAvailableLevel = Math.max(0, skyJump.platforms.length - 1);
  const windowSize = 6;
  const bottomLevel = Math.max(
    0,
    Math.min(maxAvailableLevel - (windowSize - 1), maxStudentHeight - 2),
  );
  const visibleLevels: number[] = [];
  for (let lv = bottomLevel + windowSize - 1; lv >= bottomLevel; lv -= 1) {
    if (lv >= 0 && lv <= maxAvailableLevel) {
      visibleLevels.push(lv);
    }
  }

  const lastActionStudentName = skyJump.lastAction
    ? state.students.find((s) => s.id === skyJump.lastAction?.studentId)?.name ?? ''
    : '';

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            ARCADE 03
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            하늘 계단 점프
          </h3>
        </div>
        <span className="text-xs font-bold tabular-nums text-[var(--muted)]">
          목표 높이 <strong className="text-[var(--accent)]">{skyJump.targetHeight}층</strong> 하늘 성
        </span>
      </div>

      {/* 최근 점프 액션 배너 */}
      {skyJump.lastAction && (
        <div
          key={skyJump.lastAction.id}
          className={`animate-stage-enter flex items-center justify-between rounded border px-3.5 py-2 text-sm font-extrabold ${
            skyJump.lastAction.kind === 'slip'
              ? 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]'
              : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
          }`}
        >
          <span>
            {skyJump.lastAction.kind === 'spring'
              ? `${lastActionStudentName} 친구가 스프링 발판을 밟아 +2층 높이 도약했어요!`
              : skyJump.lastAction.kind === 'jump'
                ? `${lastActionStudentName} 친구가 안전 발판에 착지했어요! (+1층)`
                : `${lastActionStudentName} 친구가 살짝 미끄러졌어요! 다시 도전!`}
          </span>
          <span className="tabular-nums">
            {skyJump.lastAction.delta >= 0
              ? `+${skyJump.lastAction.delta}층`
              : `${skyJump.lastAction.delta}층`}
          </span>
        </div>
      )}

      {/* 메인 2D 계단 뷰포트 + 우측 0~20층 고도 미니바 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_140px]">
        {/* 2D -> 입체 3D 세로 점프 무대 */}
        <div className="stage-3d-wrap">
          <div className="card-3d-depth flex flex-col divide-y divide-dashed divide-[var(--border)]/80 overflow-hidden rounded border-2 border-[#18181B] bg-[var(--bg)]">
          {visibleLevels.map((level) => {
            const platform = skyJump.platforms[level];
            if (!platform) return null;
            const isGoal = level === skyJump.targetHeight;

            return (
              <div
                key={level}
                className={`grid min-h-[68px] grid-cols-[44px_1fr_1fr_1fr] items-center px-2 py-1.5 ${
                  isGoal ? 'bg-[var(--accent-soft)]/70' : ''
                }`}
              >
                {/* 층 번호 */}
                <span
                  className={`text-xs font-extrabold tabular-nums ${
                    isGoal ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {level}F
                </span>

                {/* 3개 레인 (0: 좌, 1: 중, 2: 우) */}
                {([0, 1, 2] as const).map((laneIdx) => {
                  const isSafe = level === 0 || platform.safeLane === laneIdx;
                  const studentsHere = state.students.filter(
                    (s) =>
                      (skyJump.height[s.id] ?? 0) === level &&
                      (skyJump.lane[s.id] ?? 1) === laneIdx,
                  );

                  return (
                    <div
                      key={laneIdx}
                      className="relative flex min-h-[58px] flex-col items-center justify-end"
                    >
                      {/* 해당 위치의 학생 얼굴 캐릭터 */}
                      {studentsHere.length > 0 && (
                        <div className="z-20 -mb-2 flex items-end gap-1 transition-all duration-300">
                          {studentsHere.map((student) => {
                            const act =
                              activeActionStudent?.studentId === student.id
                                ? activeActionStudent.kind
                                : null;
                            const mood =
                              act === 'spring'
                                ? 'excited'
                                : act === 'jump'
                                  ? 'jumping'
                                  : act === 'slip'
                                    ? 'oops'
                                    : 'idle';
                            return (
                              <StudentAvatar
                                key={`${student.id}-${level}`}
                                student={student}
                                size={64}
                                costume="jump"
                                mood={mood}
                                highlighted={act === 'spring' || level >= skyJump.targetHeight}
                              />
                            );
                          })}
                        </div>
                      )}

                      {/* 안전 발판 SVG (0층은 전체 잔디, 그 위는 safeLane에 발판 표시) */}
                      {isSafe ? (
                        <PlatformSvg platform={platform} isGoal={isGoal} />
                      ) : (
                        <span
                          className="mb-2 h-1.5 w-10 rounded border border-dashed border-[var(--border)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
          </div>
        </div>

        {/* 우측 0~20층 전체 고도 미니바 */}
        <div className="flex flex-col justify-between gap-3 rounded border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
          <p className="text-xs font-extrabold text-[var(--muted)]">
            전체 높이 현황
          </p>
          <div className="space-y-3">
            {state.students.map((student) => {
              const h = skyJump.height[student.id] ?? 0;
              const energy = skyJump.energy[student.id] ?? 0;
              const pct = Math.min(100, Math.round((h / skyJump.targetHeight) * 100));
              return (
                <div key={student.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <NeonNameTag student={student} size="sm" />
                    <span className="tabular-nums text-[var(--accent)]">{h}층</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)]">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[10px] font-semibold tabular-nums text-[var(--muted)]">
                    점프 에너지 {energy}칸
                  </p>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] font-semibold text-[var(--muted)]">
            문제를 맞히면 에너지 +3 충전!
          </p>
        </div>
      </div>
    </div>
  );
}
