import type { RoomState } from '../../domain/types';
import { StudentAvatar } from '../StudentAvatar';

interface RocketStageProps {
  state: RoomState;
}

/**
 * 01 우주 로켓 협동 탐험 무대
 * - 3명 학생 얼굴이 우주선 창문에 탑승
 * - 정답을 맞힐 때마다 고도가 상승하며, 3명 전원 정답 시 슈퍼 부스터 발동
 */
export function RocketStage({ state }: RocketStageProps) {
  const { rocket } = state.gameState;
  const progressRatio = Math.min(
    1,
    Math.max(0, rocket.altitude / Math.max(1, rocket.targetAltitude)),
  );
  const progressPercent = Math.round(progressRatio * 100);
  const reachedMoon = progressPercent >= 100;

  return (
    <div className="flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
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
        <div className="flex items-center justify-between rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2 text-sm font-bold text-[var(--accent)]">
          <span>전원 정답! 슈퍼 부스터가 발동해 +10 km 더 날아올랐어요.</span>
          <span className="tabular-nums">+10 km</span>
        </div>
      )}

      {/* 메인 우주 비행 트랙 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_140px]">
        {/* 비행 무대 */}
        <div className="relative flex min-h-[250px] flex-col justify-between overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-4 sm:min-h-[280px]">
          {/* 배경 눈금선 */}
          <div
            className="pointer-events-none absolute inset-x-4 top-8 bottom-8 flex flex-col justify-between"
            aria-hidden="true"
          >
            {[100, 75, 50, 25, 0].map((mark) => (
              <div
                key={mark}
                className="flex items-center gap-2 border-b border-dashed border-[var(--border)]/80 pb-0.5"
              >
                <span className="text-[11px] font-medium tabular-nums text-[var(--muted)]">
                  {mark}km
                </span>
              </div>
            ))}
          </div>

          {/* 상단 달 기지 오브젝트 */}
          <div className="relative z-10 flex items-center justify-end gap-2">
            <span className="text-xs font-semibold text-[var(--muted)]">
              {reachedMoon ? '달 기지 도착 완료' : '목표: 달 기지'}
            </span>
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-full border-2 ${
                reachedMoon
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
              aria-hidden="true"
            >
              <svg width="26" height="26" viewBox="0 0 24 24">
                <circle
                  cx="12"
                  cy="12"
                  r="8"
                  fill="none"
                  stroke={reachedMoon ? '#D94826' : '#57534E'}
                  strokeWidth="1.8"
                />
                <circle cx="9.5" cy="9.5" r="1.6" fill={reachedMoon ? '#D94826' : '#DDD7CC'} />
                <circle cx="14.5" cy="13.5" r="2.1" fill={reachedMoon ? '#D94826' : '#DDD7CC'} />
                <circle cx="10" cy="15" r="1" fill={reachedMoon ? '#D94826' : '#DDD7CC'} />
              </svg>
            </div>
          </div>

          {/* 로켓 + 3명 승무원 */}
          <div className="relative z-10 my-auto flex flex-col items-center py-3">
            <div
              className={`flex flex-col items-center transition-transform duration-500 ${
                rocket.lastSuperBoost ? 'animate-rocket-boost' : 'animate-rocket-hover'
              }`}
              style={{
                transform: `translateY(${Math.round((1 - progressRatio) * 18 - 10)}px)`,
              }}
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
                <line x1="48" y1="2" x2="48" y2="34" stroke="#18181B" strokeWidth="1.5" opacity="0.25" />
              </svg>

              {/* 로켓 동체 (3명 얼굴 창문) */}
              <div className="relative flex items-center gap-3 rounded border-2 border-[#18181B] bg-[var(--surface)] px-4 py-3 sm:gap-5 sm:px-6">
                {/* 좌우 날개 */}
                <span
                  className="pointer-events-none absolute -left-3.5 bottom-2 h-8 w-3.5 rounded-l border-2 border-r-0 border-[#18181B] bg-[var(--surface-subtle)]"
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute -right-3.5 bottom-2 h-8 w-3.5 rounded-r border-2 border-l-0 border-[#18181B] bg-[var(--surface-subtle)]"
                  aria-hidden="true"
                />

                {state.students.map((student) => {
                  const ans = state.answers[student.id];
                  const isCorrect = ans?.isCorrect === true;
                  return (
                    <div key={student.id} className="flex flex-col items-center gap-1.5">
                      <StudentAvatar
                        student={student}
                        size={56}
                        costume="astronaut"
                        highlighted={isCorrect}
                      />
                      <span className="text-xs font-bold text-[var(--text)]">
                        {student.name}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* 로켓 추진기 불꽃 (단색 기하 도형) */}
              <svg width="84" height="28" viewBox="0 0 84 28" aria-hidden="true">
                <rect
                  x="22"
                  y="0"
                  width="40"
                  height="8"
                  fill="#18181B"
                />
                <polygon
                  points={
                    rocket.lastSuperBoost
                      ? '24,8 60,8 42,28'
                      : '28,8 56,8 42,22'
                  }
                  fill="#D94826"
                />
              </svg>
            </div>
          </div>

          {/* 하단 발사대 */}
          <div className="relative z-10 flex items-center justify-between border-t border-[var(--border)] pt-2 text-xs text-[var(--muted)]">
            <span>지구 발사대</span>
            <span className="font-semibold tabular-nums text-[var(--text)]">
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

          {/* 세로 게이지 바 (데스크톱) / 가로 게이지 바 (모바일) */}
          <div className="relative h-4 flex-1 overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] md:h-40 md:w-8 md:flex-none">
            {/* 모바일 가로 채움 */}
            <div
              className="h-full bg-[var(--accent)] transition-all duration-500 md:hidden"
              style={{ width: `${progressPercent}%` }}
            />
            {/* 데스크톱 세로 채움 */}
            <div
              className="hidden w-full bg-[var(--accent)] transition-all duration-500 md:absolute md:bottom-0 md:block"
              style={{ height: `${progressPercent}%` }}
            />
          </div>

          <p className="text-xs font-medium text-[var(--muted)] md:text-center">
            {reachedMoon
              ? '도착 성공!'
              : `남은 거리 ${Math.max(0, rocket.targetAltitude - rocket.altitude)}km`}
          </p>
        </div>
      </div>
    </div>
  );
}
