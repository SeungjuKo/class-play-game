import { useEffect, useRef, useState } from 'react';
import type { RoomState } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { StudentAvatar } from '../StudentAvatar';

interface RocketStageProps {
  state: RoomState;
}

const STAR_ITEMS = [
  { x: 9, y: 10, size: 7, kind: 'star' },
  { x: 26, y: 24, size: 5, kind: 'dot' },
  { x: 74, y: 14, size: 8, kind: 'star' },
  { x: 88, y: 34, size: 6, kind: 'meteor' },
  { x: 16, y: 48, size: 6, kind: 'line' },
  { x: 64, y: 54, size: 5, kind: 'dot' },
  { x: 82, y: 70, size: 7, kind: 'star' },
  { x: 22, y: 80, size: 6, kind: 'meteor' },
  { x: 48, y: 90, size: 6, kind: 'line' },
  { x: 92, y: 86, size: 5, kind: 'dot' },
] as const;

/**
 * 01 우주 로켓 협동 탐험 무대
 * - 토성 고리 행성·초승달·별·유성 SVG가 둥둥 흐르는 우주 배경
 * - 뾰족한 노즈콘 + 양옆 날개 + 3개 원형 창문(아이들 얼굴 탑승) 진짜 우주선 실루엣
 * - 부스터 시 무대 진동 + 불꽃 2배 확대 + 충격파 + 컨페티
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
        <div className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-4 sm:min-h-[330px]">
          <ConfettiBurst triggerKey={burstKey} />

          {/* 실시간 패럴랙스 별/유성/속도선 레이어 */}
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
                <div key={dup} className="relative h-1/2 w-full">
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
                          style={{ height: isBoosting ? item.size * 5 : item.size * 2.5 }}
                        />
                      ) : item.kind === 'meteor' ? (
                        <svg width="24" height="24" viewBox="0 0 24 24">
                          <line x1="20" y1="4" x2="7" y2="17" stroke="#D94826" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
                          <circle cx="7" cy="17" r="2.6" fill="#FACC15" stroke="#18181B" strokeWidth="1.2" />
                        </svg>
                      ) : item.kind === 'star' ? (
                        <svg width={item.size * 2} height={item.size * 2} viewBox="0 0 16 16">
                          <path
                            d="M8 1 L9.8 6.2 L15 8 L9.8 9.8 L8 15 L6.2 9.8 L1 8 L6.2 6.2 Z"
                            fill="#FACC15"
                            stroke="#18181B"
                            strokeWidth="1"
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

            {/* 좌상단 토성 고리 행성 SVG */}
            <svg
              width="76"
              height="52"
              viewBox="0 0 76 52"
              className="animate-planet-float absolute top-4 left-4 opacity-90"
            >
              <ellipse
                cx="38"
                cy="28"
                rx="32"
                ry="9"
                fill="none"
                stroke="#D94826"
                strokeWidth="3"
                transform="rotate(-14 38 28)"
              />
              <circle cx="38" cy="26" r="15" fill="#FDE68A" stroke="#18181B" strokeWidth="2.2" />
              <path
                d="M11 32 Q38 40 65 21"
                fill="none"
                stroke="#18181B"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>

            {/* 우하단 초승달 SVG */}
            <svg
              width="44"
              height="44"
              viewBox="0 0 44 44"
              className="animate-planet-float absolute right-5 bottom-12 opacity-85"
              style={{ animationDelay: '600ms' }}
            >
              <path
                d="M27 8 A14 14 0 1 0 36 30 A11 11 0 1 1 27 8 Z"
                fill="#FFFFFF"
                stroke="#18181B"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* 상단 달 기지 오브젝트 */}
          <div className="relative z-10 flex items-center justify-end gap-2">
            <span className="rounded border border-[var(--border)] bg-[var(--surface)]/95 px-2.5 py-0.5 text-xs font-bold text-[var(--muted)]">
              {reachedMoon ? '달 기지 도착 완료!' : '목표: 달 기지'}
            </span>
            <div
              className={`flex h-13 w-13 items-center justify-center rounded-full border-2 ${
                reachedMoon
                  ? 'animate-celebrate-jump border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[#18181B] bg-[var(--surface)]'
              }`}
              aria-hidden="true"
            >
              <svg width="30" height="30" viewBox="0 0 28 28">
                <circle
                  cx="14"
                  cy="14"
                  r="10"
                  fill="#FDE68A"
                  stroke="#18181B"
                  strokeWidth="2"
                />
                <circle cx="10.5" cy="11" r="2.2" fill="#F59E0B" opacity="0.55" />
                <circle cx="17" cy="15.5" r="2.6" fill="#F59E0B" opacity="0.55" />
                <circle cx="11.5" cy="18" r="1.4" fill="#F59E0B" opacity="0.55" />
                {/* 달 기지 깃발 */}
                <line x1="14" y1="4" x2="14" y2="10" stroke="#18181B" strokeWidth="1.6" />
                <polygon points="14,4 20,6.5 14,9" fill="#D94826" />
              </svg>
            </div>
          </div>

          {/* 로켓 + 충격파 + 플로팅 텍스트 + 3명 승무원 */}
          <div className="relative z-10 my-auto flex flex-col items-center py-2">
            {isBoosting && (
              <span
                key={`wave-${shakeKey}`}
                className="animate-shockwave pointer-events-none absolute top-1/2 left-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--accent)]"
                aria-hidden="true"
              />
            )}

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
                transform: `translateY(${Math.round((1 - progressRatio) * 20 - 10)}px)`,
              }}
            >
              <div
                className={`flex flex-col items-center ${
                  isBoosting ? 'animate-rocket-boost' : 'animate-rocket-hover'
                }`}
              >
                {/* 진짜 우주선 뾰족한 노즈콘 + 안테나 */}
                <svg width="150" height="48" viewBox="0 0 150 48" aria-hidden="true">
                  <line x1="75" y1="2" x2="75" y2="12" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
                  <circle cx="75" cy="4" r="3" fill="#D94826" stroke="#18181B" strokeWidth="1.6" />
                  <path
                    d="M75 10 C106 16 126 30 138 48 L12 48 C24 30 44 16 75 10 Z"
                    fill="#D94826"
                    stroke="#18181B"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                  <line x1="34" y1="38" x2="116" y2="38" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
                </svg>

                {/* 우주선 동체 + 양옆 꺾인 SVG 날개 + 3개 원형 창문 */}
                <div className="relative flex items-center gap-3 rounded-b border-2 border-t-0 border-[#18181B] bg-[var(--surface)] px-4 pt-3 pb-3.5 sm:gap-5 sm:px-6">
                  {/* 좌측 꺾인 날개 SVG */}
                  <svg
                    width="34"
                    height="56"
                    viewBox="0 0 34 56"
                    className="pointer-events-none absolute -bottom-1 -left-8"
                    aria-hidden="true"
                  >
                    <path
                      d="M34 6 L8 28 L4 54 L34 44 Z"
                      fill="#D94826"
                      stroke="#18181B"
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                    />
                  </svg>

                  {/* 우측 꺾인 날개 SVG */}
                  <svg
                    width="34"
                    height="56"
                    viewBox="0 0 34 56"
                    className="pointer-events-none absolute -right-8 -bottom-1"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 6 L26 28 L30 54 L0 44 Z"
                      fill="#D94826"
                      stroke="#18181B"
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                    />
                  </svg>

                  {state.students.map((student) => {
                    const ans = state.answers[student.id];
                    const isCorrect = ans?.isCorrect === true;
                    const isWrong =
                      Boolean(ans) && !ans?.isCorrect && state.phase === 'reveal';
                    const mood =
                      isBoosting && isCorrect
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
                  width="112"
                  height={isBoosting ? 54 : 36}
                  viewBox="0 0 112 54"
                  className="transition-all duration-300"
                  aria-hidden="true"
                >
                  <path
                    d="M26 0 L86 0 L80 10 L32 10 Z"
                    fill="#18181B"
                  />
                  <g className="animate-flame-flicker">
                    <polygon
                      points={
                        isBoosting
                          ? '26,10 86,10 56,54'
                          : '32,10 80,10 56,34'
                      }
                      fill="#D94826"
                    />
                    <polygon
                      points={
                        isBoosting
                          ? '38,10 74,10 56,38'
                          : '42,10 70,10 56,24'
                      }
                      fill="#FACC15"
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
