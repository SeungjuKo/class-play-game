import { useEffect, useState } from 'react';

interface StageCurtainTransitionProps {
  /** 0보다 큰 값으로 변경될 때마다 천막 열림 연출이 발동된다 */
  openKey: number;
  gameTitle: string;
  subtitle?: string;
  compact?: boolean;
  onComplete?: () => void;
}

/**
 * 시안 A 페이퍼 인형극장 / 서커스 천막 전환 오버레이
 * - 상단 스캘럽 물결 천막 지붕 + 좌/우 코랄·크림 세로 줄무늬 커튼 패널
 * - 0~0.45초: 중앙 타이틀 배지 통통 등장
 * - 0.45~1.48초: 좌우 천막이 양옆으로 걷히며 게임 공간으로 진입
 * - 1.55초 후 자동 종료 (pointer-events-none)
 */
export function StageCurtainTransition({
  openKey,
  gameTitle,
  subtitle = '천막이 열려요!',
  compact = false,
  onComplete,
}: StageCurtainTransitionProps) {
  const [visible, setVisible] = useState<boolean>(false);

  useEffect(() => {
    if (openKey <= 0) {
      setVisible(false);
      return;
    }

    setVisible(true);
    const duration = compact ? 1300 : 1550;
    const timer = window.setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, duration);

    return () => window.clearTimeout(timer);
  }, [openKey, compact, onComplete]);

  if (!visible || openKey <= 0) {
    return null;
  }

  const stripeIndices = compact ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5];

  return (
    <div
      key={openKey}
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* 좌측 천막 커튼 패널 */}
      <div className="animate-curtain-open-left absolute inset-y-0 left-0 flex w-1/2 border-r-2 border-[#18181B]">
        {stripeIndices.map((idx) => (
          <div
            key={idx}
            className="h-full flex-1 border-r border-[#18181B]/20 last:border-r-0"
            style={{
              backgroundColor: idx % 2 === 0 ? '#D94826' : '#F7F5F0',
            }}
          />
        ))}
        {/* 커튼 안쪽 황금/크림 묶음 장식 끈 */}
        <span className="absolute top-1/2 right-2 h-14 w-3 -translate-y-1/2 rounded border-2 border-[#18181B] bg-[#FACC15]" />
      </div>

      {/* 우측 천막 커튼 패널 */}
      <div className="animate-curtain-open-right absolute inset-y-0 right-0 flex w-1/2 border-l-2 border-[#18181B]">
        {stripeIndices.map((idx) => (
          <div
            key={idx}
            className="h-full flex-1 border-r border-[#18181B]/20 last:border-r-0"
            style={{
              backgroundColor: idx % 2 === 0 ? '#F7F5F0' : '#D94826',
            }}
          />
        ))}
        <span className="absolute top-1/2 left-2 h-14 w-3 -translate-y-1/2 rounded border-2 border-[#18181B] bg-[#FACC15]" />
      </div>

      {/* 상단 스캘럽 물결 천막 지붕 (Valance) */}
      <div className="animate-curtain-valance-up absolute inset-x-0 top-0 z-10">
        <div className="h-5 w-full border-b-2 border-[#18181B] bg-[#18181B]" />
        <svg
          viewBox="0 0 800 56"
          preserveAspectRatio="none"
          className="h-10 w-full sm:h-14"
        >
          {Array.from({ length: 10 }).map((_, idx) => {
            const x = idx * 80;
            const fill = idx % 2 === 0 ? '#D94826' : '#F7F5F0';
            return (
              <path
                key={idx}
                d={`M${x} 0 H${x + 80} V28 A40 24 0 0 1 ${x} 28 Z`}
                fill={fill}
                stroke="#18181B"
                strokeWidth="2.4"
              />
            );
          })}
        </svg>
      </div>

      {/* 중앙 게임 타이틀 배지 */}
      <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
        <div className="animate-curtain-badge-pop flex max-w-md flex-col items-center gap-2 rounded border-2 border-[#18181B] bg-[var(--surface)] px-7 py-5 text-center sm:px-10 sm:py-6">
          <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-0.5 text-xs font-extrabold tracking-wider text-[var(--accent)]">
            {subtitle}
          </span>
          <p
            className={`font-extrabold tracking-tight text-[var(--text)] ${
              compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
            }`}
          >
            {gameTitle}
          </p>
          {/* 페이퍼 커팅 장식 별 3개 */}
          <div className="mt-1 flex items-center gap-2">
            {[0, 1, 2].map((s) => (
              <svg key={s} width="14" height="14" viewBox="0 0 16 16">
                <polygon
                  points="8,1 10,6 15,6.5 11.2,9.8 12.2,14.8 8,12.2 3.8,14.8 4.8,9.8 1,6.5 6,6"
                  fill={s === 1 ? '#D94826' : '#FACC15'}
                  stroke="#18181B"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </svg>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
