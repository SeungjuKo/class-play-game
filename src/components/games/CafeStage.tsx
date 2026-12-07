import { useEffect, useRef, useState } from 'react';
import type { CafeFoodKind, RoomState, StudentId } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { StudentAvatar } from '../StudentAvatar';

interface CafeStageProps {
  state: RoomState;
}

const FOOD_LABELS: Record<CafeFoodKind, string> = {
  bread: '갓 구운 빵',
  juice: '딸기 주스',
  icecream: '아이스크림',
};

/**
 * 주문 메뉴 커스텀 SVG (빵 / 주스 / 아이스크림)
 */
export function CafeFoodSvg({
  food,
  size = 40,
}: {
  food: CafeFoodKind;
  size?: number;
}) {
  if (food === 'bread') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <path
          d="M8 28 C8 16 40 16 40 28 V36 H8 Z"
          fill="#FDE68A"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <line x1="18" y1="21" x2="15" y2="27" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="25" y1="20" x2="22" y2="27" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="21" x2="29" y2="27" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (food === 'juice') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <path d="M26 16 L32 6 L37 6" fill="none" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d="M14 16 H34 L31 40 H17 Z"
          fill="#FBEAE5"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M15.5 24 H32.5 L31 40 H17 Z" fill="#D94826" />
        <circle cx="22" cy="31" r="2.2" fill="#FFFFFF" opacity="0.8" />
        <circle cx="27" cy="28" r="1.6" fill="#FFFFFF" opacity="0.8" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <polygon
        points="16,24 32,24 24,43"
        fill="#FDE68A"
        stroke="#18181B"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="18" r="9.5" fill="#FBEAE5" stroke="#18181B" strokeWidth="2.4" />
      <circle cx="24" cy="8.5" r="3" fill="#D94826" stroke="#18181B" strokeWidth="1.6" />
    </svg>
  );
}

/**
 * 동물 손님 3종 SVG (토끼 / 곰 / 강아지)
 */
function AnimalCustomerSvg({ index }: { index: number }) {
  const kind = index % 3;
  if (kind === 0) {
    // 토끼
    return (
      <svg width="56" height="58" viewBox="0 0 56 58" className="animate-tile-bounce" aria-hidden="true">
        <ellipse cx="20" cy="14" rx="5" ry="12" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
        <ellipse cx="20" cy="15" rx="2.5" ry="7" fill="#FBEAE5" />
        <ellipse cx="36" cy="14" rx="5" ry="12" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
        <ellipse cx="36" cy="15" rx="2.5" ry="7" fill="#FBEAE5" />
        <circle cx="28" cy="36" r="16" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.4" />
        <circle cx="22" cy="35" r="2.2" fill="#18181B" />
        <circle cx="34" cy="35" r="2.2" fill="#18181B" />
        <polygon points="28,38 25.5,41 30.5,41" fill="#D94826" />
      </svg>
    );
  }
  if (kind === 1) {
    // 곰
    return (
      <svg width="56" height="58" viewBox="0 0 56 58" className="animate-tile-bounce" style={{ animationDelay: '220ms' }} aria-hidden="true">
        <circle cx="15" cy="21" r="7" fill="#D6B89C" stroke="#18181B" strokeWidth="2.2" />
        <circle cx="41" cy="21" r="7" fill="#D6B89C" stroke="#18181B" strokeWidth="2.2" />
        <circle cx="28" cy="35" r="16" fill="#D6B89C" stroke="#18181B" strokeWidth="2.4" />
        <ellipse cx="28" cy="40" rx="7" ry="5.5" fill="#F7F5F0" stroke="#18181B" strokeWidth="1.6" />
        <circle cx="22" cy="33" r="2.2" fill="#18181B" />
        <circle cx="34" cy="33" r="2.2" fill="#18181B" />
        <circle cx="28" cy="38.5" r="2.4" fill="#18181B" />
      </svg>
    );
  }
  // 강아지
  return (
    <svg width="56" height="58" viewBox="0 0 56 58" className="animate-tile-bounce" style={{ animationDelay: '440ms' }} aria-hidden="true">
      <ellipse cx="12" cy="32" rx="5.5" ry="11" fill="#B45309" stroke="#18181B" strokeWidth="2.2" transform="rotate(14 12 32)" />
      <ellipse cx="44" cy="32" rx="5.5" ry="11" fill="#B45309" stroke="#18181B" strokeWidth="2.2" transform="rotate(-14 44 32)" />
      <circle cx="28" cy="35" r="16" fill="#FEF3C7" stroke="#18181B" strokeWidth="2.4" />
      <circle cx="22" cy="33" r="2.2" fill="#18181B" />
      <circle cx="34" cy="33" r="2.2" fill="#18181B" />
      <ellipse cx="28" cy="39" rx="3.2" ry="2.2" fill="#18181B" />
      <path d="M24 43 Q28 46 32 43" fill="none" stroke="#D94826" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * A5 우리반 카페 서빙 무대
 * - 카페 카운터 뒤 3명 얼굴 바리스타(요리사 모자) + 동물 손님(토끼·곰·강아지) + 주문 말풍선 SVG
 */
export function CafeStage({ state }: CafeStageProps) {
  const { cafe } = state.gameState.arcade;
  const lastEventIdRef = useRef<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [recentServerId, setRecentServerId] = useState<StudentId | null>(null);

  useEffect(() => {
    const evt = cafe.lastEvent;
    if (!evt || evt.id === lastEventIdRef.current) return;
    lastEventIdRef.current = evt.id;
    setBurstKey((k) => k + 1);
    setRecentServerId(evt.studentId);

    const timer = window.setTimeout(() => {
      setRecentServerId(null);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [cafe.lastEvent]);

  const totalServed = cafe.served.s1 + cafe.served.s2 + cafe.served.s3;

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            ARCADE A5
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            우리반 카페 서빙
          </h3>
        </div>
        <span className="text-xs font-bold tabular-nums text-[var(--muted)]">
          총 서빙 완료{' '}
          <strong className="text-[var(--accent)]">{totalServed}그릇</strong>
        </span>
      </div>

      {/* 최근 서빙 배너 */}
      <div
        key={cafe.lastEvent?.id ?? 'idle'}
        className={`rounded border-2 px-4 py-2.5 text-sm font-extrabold ${
          cafe.lastEvent
            ? 'animate-stage-enter border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
        }`}
      >
        {cafe.lastEvent
          ? cafe.lastEvent.text
          : '문제를 맞혀 재료를 채우고, 동물 손님이 주문한 메뉴를 팡! 서빙해 보세요!'}
      </div>

      {/* 3개 카페 카운터 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {state.students.map((student, idx) => {
          const servedCount = cafe.served[student.id] ?? 0;
          const stockCount = cafe.stock[student.id] ?? 0;
          const order = cafe.customerOrder[student.id] ?? 'bread';
          const isServing = recentServerId === student.id;

          return (
            <div
              key={student.id}
              className={`flex flex-col justify-between gap-3 rounded border-2 p-4 ${
                isServing
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              {/* 카운터 뒤 얼굴 바리스타 */}
              <div className="flex flex-col items-center pt-4">
                <StudentAvatar
                  student={student}
                  size={60}
                  costume="chef"
                  mood={isServing ? 'excited' : stockCount > 0 ? 'happy' : 'idle'}
                  highlighted={isServing || stockCount > 0}
                />
                <p className="mt-2 text-sm font-extrabold text-[var(--text)]">
                  {student.name} 바리스타
                </p>
              </div>

              {/* 카페 나무 카운터 선반 */}
              <div className="h-3 w-full rounded border-2 border-[#18181B] bg-[#D6B89C]" />

              {/* 카운터 앞 동물 손님 + 주문 말풍선 */}
              <div className="flex items-center justify-around gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
                <AnimalCustomerSvg index={idx} />
                <div className="flex flex-col items-center rounded border-2 border-[#18181B] bg-[var(--bg)] px-2.5 py-1.5">
                  <CafeFoodSvg food={order} size={36} />
                  <span className="mt-0.5 text-[11px] font-extrabold text-[var(--text)]">
                    {FOOD_LABELS[order]}
                  </span>
                </div>
              </div>

              {/* 서빙 & 재료 요약 */}
              <div className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-extrabold tabular-nums">
                <span className="text-[var(--accent)]">서빙 {servedCount}회</span>
                <span className="text-[var(--muted)]">재료 {stockCount}개</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
