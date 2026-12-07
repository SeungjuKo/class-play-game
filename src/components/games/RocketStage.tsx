import { useEffect, useRef, useState } from 'react';
import type { RoomState } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { StudentAvatar } from '../StudentAvatar';

interface RocketStageProps {
  state: RoomState;
}

const STAR_ITEMS = [
  { x: 10, y: 8, size: 7, kind: 'star' },
  { x: 28, y: 22, size: 5, kind: 'dot' },
  { x: 74, y: 14, size: 8, kind: 'star' },
  { x: 88, y: 34, size: 6, kind: 'line' },
  { x: 16, y: 46, size: 6, kind: 'line' },
  { x: 64, y: 52, size: 5, kind: 'dot' },
  { x: 82, y: 68, size: 7, kind: 'star' },
  { x: 24, y: 78, size: 6, kind: 'dot' },
  { x: 48, y: 90, size: 6, kind: 'line' },
  { x: 92, y: 86, size: 5, kind: 'dot' },
] as const;

/**
 * 01 우주 로켓 협동 탐험 무대
 * - 실시간 패럴랙스 우주 배경 스크롤 + 다층 SVG 불꽃 팔랑임
 * - 정답/슈퍼 부스터 시 무대 미세 진동 + 불꽃 2배 확대 + 충격파 링 + 플로팅 고도 + 페이퍼 컨페티
 */
export function RocketStage({ state }: RocketStageProps) {
  const { rocket } = state.gameState;
  const progressRatio = Math.min(
    1,
    Math.max(0, rocket.altitude / Math.max(1, rocket.targetAltitude)),
  );
  const progressPercent = Math.round(progressRatio * 100);
  const reachedMoon = progressPercent >= 100;

  const prevAltitudeRef = useRef<number>(rocket.altitude);
  const prevBoostCountRef = useRef<number>(rocket.boostCount);

  const [burstKey, setBurstKey] = useState<number>(0);
  const [shakeKey, setShakeKey] = useState<number>(0);
  const [isBoosting, setIsBoosting] = useState<boolean>(false);
  const [floatingLabel, setFloatingLabel] = useState<{
    key: number;
    text: string;
    isSuper: boolean;
  } | null>(null);

  useEffect(() => {
    const delta = rocket.altitude - prevAltitudeRef.current;
    const boostIncreased = rocket.boostCount > prevBoostCountRef.current;
    prevAltitudeRef.current = rocket.altitude;
    prevBoostCountRef.current = rocket.boostCount;

    if (delta <= 0 && !boostIncreased) return;

    const nowKey = Date.now();
    setIsBoosting(true);
    setShakeKey((k) => k + 1);

    if (boostIncreased || rocket.lastSuperBoost) {
      setBurstKey((k) => k + 1);
      setFloatingLabel({
        key: nowKey,
        text: `SUPER BOOST! +${delta} km`,
        isSuper: true,
      });
    } else {
      setFloatingLabel({
        key: nowKey,
        text: `+${delta} km 상승!`,
        isSuper: false,
      });
    }

    const timer = window.setTimeout(() => {
      setIsBoosting(false);
    }, 1150);

    return () => window.clearTimeout(timer);
  }, [rocket.altitude, rocket.boostCount, rocket.lastSuperBoost]);

  return (
    <div
      key={shakeKey > 0 ? `shake-${shakeKey}` : 'rocket-root'}
      className={`relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 ${
        shakeKey > 0 ? 'animate-screen-shake' : ''
      }`}
    >
      {/* 상단 상태 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-xs font-semibold tabular-nums text-[var(--muted)]">
            01
          </span>
          <h3 className="text-base font-bold tracking-tight text-[var(--text)]">
            우주 로켓 협동 탐험
          </h3>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-[var(--muted)]">
            현재 고도{' '}
            <strong className="font-bold tabular-nums text-[var(--text)]">
              {rocket.altitude}
            </strong>
            <span className="tabular-nums text-[var(--muted)]">
              {' '}
              / {rocket.targetAltitude} km
            </span>
          </span>
          {rocket.boostCount > 0 && (
            <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-bold tabular-nums text-[var(--accent)]">
              부스터 {rocket.boostCount}회
            </span>
          )}
        </div>
      </div>

      {/* 슈퍼 부스터 안내 배너 */}
      {rocket.lastSuperBoost && (
        <div className="flex items-center justify-between rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-2 text-sm font-extrabold text-[var(--accent)]">
          <span>전원 정답! 슈퍼 부스터가 발동해 +10 km 더 날아올랐어요!</span>
          <span className="tabular-nums">+10 km</span>
        </div>
      )}

      {/* 메인 우주 비행 트랙 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_140px]">
        {/* 비행 무대 */}
        <div className="relative flex min-h-[280px] flex-col justify-between overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-4 sm:min-h-[310px]">
          {/* 페이퍼 커팅 컨페티 폭발 */}
          <ConfettiBurst triggerKey={burstKey} />

          {/* 실시간 패럴랙스 별/구름/속도선 레이어 */}
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            aria-hidden="true"
          >
            <div
              className={`absolute inset-x-0 top-0 h-[200%] ${
                isBoosting ? 'animate-star-scroll-fast' : 'animate-star-scroll'
              }`}
            >
              {[0, 1].map((dup) => (
                <div
                  key={dup}
                  className="relative h-1/2 w-full"
                >
                  {STAR_ITEMS.map((item, idx) => (
                    <span
                      key={`${dup}-${idx}`}
                      className="absolute"
                      style={{
                        left: `${item.x}%`,
                        top: `${item.y}%`,
                      }}
                    >
                      {item.kind === 'line' ? (
                        <span
                          className="block w-0.5 rounded bg-[var(--accent)]/40"
                          style={{ height: isBoosting ? item.size * 5 : item.size * 2.4 }}
                        />
                      ) : item.kind === 'star' ? (
                        <svg width={item.size * 2} height={item.size * 2} viewBox="0 0 16 16">
                          <path
                            d="M8 1 L9.8 6.2 L15 8 L9.8 9.8 L8 15 L6.2 9.8 L1 8 L6.2 6.2 Z"
                            fill="#DDD7CC"
                            stroke="#57534E"
                            strokeWidth="0.9"
                          />
                        </svg>
                      ) : (
                        <span
                          className="block rounded-full bg-[var(--muted)]/35"
                          style={{ width: item.size, height: item.size }}
                        />
                      )}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* 상단 달 기지 오브젝트 */}
          <div className="relative z-10 flex items-center justify-end gap-2">
            <span className="rounded border border-[var(--border)] bg-[var(--surface)]/90 px-2 py-0.5 text-xs font-bold text-[var(--muted)]">
              {reachedMoon ? '달 기지 도착 완료!' : '목표: 달 기지'}
            </span>
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-full border-2 ${
                reachedMoon
                  ? 'animate-celebrate-jump border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[#18181B] bg-[var(--surface)]'
              }`}
              aria-hidden="true"
            >
              <svg width="26" height="26" viewBox="0 0 24 24">
                <circle
                  cx="12"
                  cy="12"
                  r="8"
                  fill="none"
                  stroke={reachedMoon ? '#D94826' : '#18181B'}
                  strokeWidth="1.8"
                />
                <circle cx="9.5" cy="9.5" r="1.6" fill={reachedMoon ? '#D94826' : '#DDD7CC'} />
                <circle cx="14.5" cy="13.5" r="2.1" fill={reachedMoon ? '#D94826' : '#DDD7CC'} />
                <circle cx="10" cy="15" r="1" fill={reachedMoon ? '#D94826' : '#DDD7CC'} />
              </svg>
            </div>
          </div>

          {/* 로켓 + 충격파 + 플로팅 텍스트 + 3명 승무원 */}
          <div className="relative z-10 my-auto flex flex-col items-center py-3">
            {/* 충격파 링 (부스트 시 1회 파동) */}
            {isBoosting && (
              <span
                key={`wave-${shakeKey}`}
                className="animate-shockwave pointer-events-none absolute top-1/2 left-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--accent)]"
                aria-hidden="true"
              />
            )}

            {/* 플로팅 고도 텍스트 */}
            {floatingLabel && (
              <div
                key={floatingLabel.key}
                className={`animate-float-up-score pointer-events-none absolute -top-2 z-20 rounded border px-3 py-1 text-sm font-extrabold tabular-nums ${
                  floatingLabel.isSuper
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                    : 'border-[#18181B] bg-[var(--surface)] text-[var(--accent)]'
                }`}
              >
                {floatingLabel.text}
              </div>
            )}

            <div
              className="transition-transform duration-700"
              style={{
                transform: `translateY(${Math.round((1 - progressRatio) * 20 - 12)}px)`,
              }}
            >
              <div
                className={`flex flex-col items-center ${
                  isBoosting ? 'animate-rocket-boost' : 'animate-rocket-hover'
                }`}
              >
                {/* 로켓 노즈콘 */}
                <svg width="96" height="36" viewBox="0 0 96 36" aria-hidden="true">
                  <path
                    d="M48 2 L84 34 L12 34 Z"
                    fill="#D94826"
                    stroke="#18181B"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <line
                    x1="48"
                    y1="2"
                    x2="48"
                    y2="34"
                    stroke="#18181B"
                    strokeWidth="1.5"
                    opacity="0.25"
                  />
                </svg>

                {/* 로켓 동체 (3명 얼굴 창문) */}
                <div className="relative flex items-center gap-3 rounded border-2 border-[#18181B] bg-[var(--surface)] px-4 py-3 sm:gap-5 sm:px-6">
                  <span
                    className="pointer-events-none absolute -left-3.5 bottom-2 h-9 w-3.5 rounded-l border-2 border-r-0 border-[#18181B] bg-[var(--surface-subtle)]"
                    aria-hidden="true"
                  />
                  <span
                    className="pointer-events-none absolute -right-3.5 bottom-2 h-9 w-3.5 rounded-r border-2 border-l-0 border-[#18181B] bg-[var(--surface-subtle)]"
                    aria-hidden="true"
                  />

                  {state.students.map((student) => {
                    const ans = state.answers[student.id];
                    const isCorrect = ans?.isCorrect === true;
                    const isWrong = Boolean(ans) && !ans?.isCorrect && state.phase === 'reveal';
                    const mood = isBoosting && isCorrect
                      ? 'excited'
                      : isCorrect
                        ? 'happy'
                        : isWrong
                          ? 'oops'
                          : 'idle';

                    return (
                      <div key={student.id} className="flex flex-col items-center gap-1.5">
                        <StudentAvatar
                          student={student}
                          size={56}
                          costume="astronaut"
                          mood={mood}
                          highlighted={isCorrect}
                        />
                        <span className="text-xs font-extrabold text-[var(--text)]">
                          {student.name}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* 로켓 다층 추진기 불꽃 (실시간 팔랑임 + 부스트 시 2배 확대) */}
                <svg
                  width="96"
                  height={isBoosting ? 52 : 34}
                  viewBox="0 0 96 52"
                  className="transition-all duration-300"
                  aria-hidden="true"
                >
                  <rect x="24" y="0" width="48" height="9" fill="#18181B" />
                  <g className="animate-flame-flicker">
                    {/* 외곽 큰 불꽃 */}
                    <polygon
                      points={
                        isBoosting
                          ? '22,9 74,9 48,52'
                          : '28,9 68,9 48,32'
                      }
                      fill="#D94826"
                    />
                    {/* 안쪽 밝은 페이퍼 불꽃 */}
                    <polygon
                      points={
                        isBoosting
                          ? '33,9 63,9 48,36'
                          : '37,9 59,9 48,22'
                      }
                      fill="#F7F5F0"
                    />
                  </g>
                </svg>
              </div>
            </div>
          </div>

          {/* 하단 발사대 */}
          <div className="relative z-10 flex items-center justify-between border-t border-[var(--border)] bg-[var(--bg)]/85 pt-2 text-xs text-[var(--muted)]">
            <span className="font-semibold">지구 발사대</span>
            <span className="font-bold tabular-nums text-[var(--text)]">
              진행률 {progressPercent}%
            </span>
          </div>
        </div>

        {/* 우측 수직 고도 게이지 */}
        <div className="flex flex-row items-center justify-between gap-3 rounded border border-[var(--border)] bg-[var(--surface-subtle)] p-3 md:flex-col md:justify-between">
          <div className="text-left md:text-center">
            <p className="text-xs font-semibold text-[var(--muted)]">달 기지까지</p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums tracking-tight text-[var(--text)]">
              {progressPercent}%
            </p>
          </div>

          <div className="relative h-4 flex-1 overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] md:h-44 md:w-8 md:flex-none">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-700 md:hidden"
              style={{ width: `${progressPercent}%` }}
            />
            <div
              className="hidden w-full bg-[var(--accent)] transition-all duration-700 md:absolute md:bottom-0 md:block"
              style={{ height: `${progressPercent}%` }}
            />
          </div>

          <p className="text-xs font-semibold text-[var(--muted)] md:text-center">
            {reachedMoon
              ? '도착 성공!'
              : `남은 거리 ${Math.max(0, rocket.targetAltitude - rocket.altitude)}km`}
          </p>
        </div>
      </div>
    </div>
  );
}
