import { useEffect, useRef, useState } from 'react';
import type { RoomState } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { StudentAvatar } from '../StudentAvatar';

interface CakeStageProps {
  state: RoomState;
}

interface CakeLayerSvgProps {
  layerIndex: number;
  widthPercent: number;
  isTop: boolean;
  dropEventKey: number;
}

/**
 * 물결 생크림 데코, 딸기, 초코 드리즐, 별 쿠키, 체리가 그려진 먹음직스러운 페이퍼북 SVG 케이크 층
 */
function CakeLayerSvg({
  layerIndex,
  widthPercent,
  isTop,
  dropEventKey,
}: CakeLayerSvgProps) {
  const variant = layerIndex % 3;
  // 0: 딸기 생크림, 1: 초코 드리즐 + 별 쿠키, 2: 바닐라 + 체리
  const spongeFill =
    variant === 0 ? '#FEF3C7' : variant === 1 ? '#D6B89C' : '#FFFFFF';
  const icingFill =
    variant === 0 ? '#FBEAE5' : variant === 1 ? '#573626' : '#EFECE4';

  return (
    <div
      className={`relative flex items-center justify-center ${
        isTop ? 'animate-cake-drop-squash' : ''
      }`}
      style={{ width: `${widthPercent}%` }}
    >
      {/* 최상단 층 착지 시 양옆 크림 조각 팝업 */}
      {isTop && dropEventKey > 0 && (
        <>
          <span
            key={`cl-${dropEventKey}`}
            className="animate-cream-pop-left pointer-events-none absolute top-2 -left-2 z-20 h-3 w-3 rounded-full border border-[#18181B] bg-[var(--accent)]"
            aria-hidden="true"
          />
          <span
            key={`cr-${dropEventKey}`}
            className="animate-cream-pop-right pointer-events-none absolute top-2 -right-2 z-20 h-3 w-3 rounded-full border border-[#18181B] bg-[var(--surface)]"
            aria-hidden="true"
          />
        </>
      )}

      <svg
        viewBox="0 0 260 46"
        className="h-11 w-full overflow-visible"
        aria-label={`${layerIndex + 1}층 케이크`}
      >
        {/* 케이크 시트 본체 */}
        <rect
          x="6"
          y="10"
          width="248"
          height="34"
          rx="6"
          fill={spongeFill}
          stroke="#18181B"
          strokeWidth="2.4"
        />
        {/* 가운데 크림 샌드 라인 */}
        <line
          x1="10"
          y1="30"
          x2="250"
          y2="30"
          stroke={variant === 1 ? '#FFFFFF' : '#D94826'}
          strokeWidth="3"
          strokeDasharray="10 6"
          strokeLinecap="round"
          opacity="0.7"
        />
        {/* 상단 물결 생크림 / 초코 드리즐 */}
        <path
          d="M6 16 C6 10 12 10 18 10 L242 10 C248 10 254 10 254 16 L254 20 Q238 28 222 19 Q206 29 190 19 Q174 28 158 19 Q142 29 126 19 Q110 28 94 19 Q78 29 62 19 Q46 28 30 19 Q18 26 6 20 Z"
          fill={icingFill}
          stroke="#18181B"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* 토핑 1: 딸기 3개 */}
        {variant === 0 && (
          <g>
            {[56, 130, 204].map((cx) => (
              <g key={cx}>
                <path
                  d={`M${cx} 2 C${cx + 8} 2 ${cx + 9} 13 ${cx} 15 C${cx - 9} 13 ${cx - 8} 2 ${cx} 2 Z`}
                  fill="#D94826"
                  stroke="#18181B"
                  strokeWidth="1.8"
                />
                <path
                  d={`M${cx - 4} 4 L${cx} 1 L${cx + 4} 4`}
                  fill="#16A34A"
                  stroke="#18181B"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </g>
            ))}
          </g>
        )}

        {/* 토핑 2: 별 쿠키 3개 */}
        {variant === 1 && (
          <g>
            {[62, 130, 198].map((cx) => (
              <polygon
                key={cx}
                points={`${cx},1 ${cx + 3},7 ${cx + 9},8 ${cx + 4.5},12 ${cx + 6},17 ${cx},14 ${cx - 6},17 ${cx - 4.5},12 ${cx - 9},8 ${cx - 3},7`}
                fill="#FACC15"
                stroke="#18181B"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            ))}
          </g>
        )}

        {/* 토핑 3: 탱글 체리 3개 */}
        {variant === 2 && (
          <g>
            {[60, 130, 200].map((cx) => (
              <g key={cx}>
                <path
                  d={`M${cx} 7 Q${cx + 3} 0 ${cx + 8} 1`}
                  fill="none"
                  stroke="#16A34A"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <circle
                  cx={cx}
                  cy="10"
                  r="5.5"
                  fill="#D94826"
                  stroke="#18181B"
                  strokeWidth="1.8"
                />
                <circle cx={cx - 1.8} cy="8.2" r="1.4" fill="#FFFFFF" />
              </g>
            ))}
          </g>
        )}

        {/* 좌측 작은 층 번호 */}
        <text
          x="22"
          y="39"
          fill="#18181B"
          fontSize="11"
          fontWeight="800"
        >
          {layerIndex + 1}F
        </text>
      </svg>
    </div>
  );
}

/**
 * 03 얼굴 요리사 케이크 쌓기 무대
 * - 물결 생크림·딸기·초코 드리즐·별 쿠키·체리 SVG 케이크 층
 * - 새 층 낙하 시 젤리 스쿼시&스트레치 + 요리사 도약 + 크림 팝업 + 꼭대기 촛불 완성 연출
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

  const prevLayersRef = useRef<number>(cake.layers);
  const [dropEventKey, setDropEventKey] = useState<number>(0);
  const [confettiKey, setConfettiKey] = useState<number>(0);
  const [jumpingChefId, setJumpingChefId] = useState<string | null>(null);

  useEffect(() => {
    const increased = cake.layers > prevLayersRef.current;
    prevLayersRef.current = cake.layers;
    if (!increased) return;

    setDropEventKey((k) => k + 1);
    if (cake.lastThrowerId) {
      setJumpingChefId(cake.lastThrowerId);
    }

    if (cake.layers >= cake.targetLayers) {
      setConfettiKey((k) => k + 1);
    }

    const timer = window.setTimeout(() => {
      setJumpingChefId(null);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [cake.layers, cake.lastThrowerId, cake.targetLayers]);

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={confettiKey} />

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
              요리사가 케이크 한 층을 착! 올렸어요!
            </span>
          ) : (
            <span className="text-[var(--muted)]">
              문제를 맞히고 맛있는 케이크 층을 올려 보세요.
            </span>
          )}
          {cake.pendingThrowIds.length > 0 && (
            <span className="animate-action-pulse rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--accent)]">
              올릴 차례: {pendingNames}
            </span>
          )}
        </div>
      )}

      {/* 본 무대: 케이크 타워 + 요리사 3명 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_240px]">
        {/* 케이크 타워 */}
        <div className="relative flex min-h-[290px] flex-col items-center justify-end overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] px-4 pt-10 pb-4">
          {/* `+1층!` 플로팅 배지 */}
          {dropEventKey > 0 && cake.layers > 0 && (
            <div
              key={`float-${dropEventKey}`}
              className="animate-float-up-score pointer-events-none absolute top-4 z-20 rounded border border-[#18181B] bg-[var(--accent)] px-3 py-1 text-sm font-extrabold tabular-nums text-[var(--accent-text)]"
            >
              +1층 완성! ({cake.layers}층)
            </div>
          )}

          {cake.layers === 0 ? (
            <div className="my-auto flex flex-col items-center gap-3 text-center">
              {/* 빈 케이크 접시 + 점선 실루엣 일러스트 */}
              <svg width="120" height="72" viewBox="0 0 120 72" aria-hidden="true" className="animate-tile-bounce">
                <rect
                  x="22"
                  y="14"
                  width="76"
                  height="38"
                  rx="6"
                  fill="#FFFFFF"
                  stroke="#DDD7CC"
                  strokeWidth="2.4"
                  strokeDasharray="6 4"
                />
                <circle cx="60" cy="33" r="8" fill="#FBEAE5" stroke="#D94826" strokeWidth="1.8" />
                <path d="M56 33 H64 M60 29 V37" stroke="#D94826" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <div>
                <p className="text-sm font-bold text-[var(--text)]">
                  첫 번째 케이크 층을 올려 보세요!
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  정답을 맞힌 친구가 태블릿에서 버튼을 누르면 층이 쌓여요.
                </p>
              </div>
            </div>
          ) : (
            <div className="relative flex w-full max-w-[310px] flex-col-reverse items-center -space-y-1.5 space-y-reverse">
              {Array.from({ length: displayLayers }).map((_, idx) => {
                const widthPercent = Math.max(60, 98 - idx * 3);
                const isTop = idx === displayLayers - 1;
                return (
                  <CakeLayerSvg
                    key={isTop ? `top-${cake.layers}-${idx}` : idx}
                    layerIndex={idx}
                    widthPercent={widthPercent}
                    isTop={isTop}
                    dropEventKey={dropEventKey}
                  />
                );
              })}

              {/* 목표 달성 시 꼭대기 흔들리는 촛불 3개 + 통통 튀는 왕관 장식 */}
              {completed && (
                <div className="mb-1 flex flex-col items-center">
                  <div className="flex items-end gap-3">
                    {[0, 1, 2].map((c) => (
                      <div key={c} className="flex flex-col items-center">
                        <svg width="20" height="20" viewBox="0 0 24 22" aria-hidden="true">
                          <g
                            className="animate-flame-flicker"
                            style={{ animationDelay: `${c * 110}ms` }}
                          >
                            <path
                              d="M12 2 C16 8 17 13 12 19 C7 13 8 8 12 2 Z"
                              fill="#D94826"
                              stroke="#18181B"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M12 7 C14 10 14 13 12 16 C10 13 10 10 12 7 Z"
                              fill="#FACC15"
                            />
                          </g>
                        </svg>
                        <span
                          className="h-5 w-2.5 border-2 border-[#18181B] bg-[var(--surface)]"
                          aria-hidden="true"
                        />
                      </div>
                    ))}
                  </div>
                  <span className="animate-tile-bounce mt-1.5 rounded border border-[var(--accent)] bg-[var(--accent)] px-3 py-0.5 text-xs font-extrabold text-[var(--accent-text)]">
                    목표 케이크 완성!
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 케이크 받침대 */}
          <div className="mt-2 h-3.5 w-full max-w-[320px] rounded border-2 border-[#18181B] bg-[var(--surface)]" />
          <div className="h-3 w-32 border-x-2 border-b-2 border-[#18181B] bg-[var(--surface-subtle)]" />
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
              const isJumping = jumpingChefId === student.id;
              const mood = completed
                ? 'excited'
                : isJumping
                  ? 'jumping'
                  : isLast
                    ? 'happy'
                    : 'idle';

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
                    mood={mood}
                    highlighted={isPending || isLast || completed}
                  />
                  <div className="min-w-0 text-center md:text-left">
                    <p className="truncate text-sm font-bold text-[var(--text)]">
                      {student.name}
                    </p>
                    <p className="text-xs font-semibold text-[var(--muted)]">
                      {completed
                        ? '완성 축하!'
                        : isJumping
                          ? '영차! 올렸어요!'
                          : isPending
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
