import { useEffect, useMemo, useState } from 'react';
import { getStudentCoins } from '../domain/shopCatalog';
import type { StudentId, StudentProfile } from '../domain/types';
import { ConfettiBurst } from './ConfettiBurst';
import { CoinSvg } from './ShopItemArt';
import { NeonNameTag, StudentAvatar } from './StudentAvatar';

interface PodiumCeremonyProps {
  students: StudentProfile[];
  studentScores: Record<StudentId, number>;
  earnedRewards: Record<StudentId, { coins: number; rank: 1 | 2 | 3 }> | null;
  burstKey: number;
}

interface RankedEntry {
  student: StudentProfile;
  score: number;
  rank: 1 | 2 | 3;
  slotIndex: 0 | 1 | 2; // 0: 1등 자리, 1: 2등 자리, 2: 3등 자리
  rewardCoins: number | null;
}

function GoldCrownSvg() {
  return (
    <svg
      width="44"
      height="32"
      viewBox="0 0 44 32"
      className="animate-bounce"
      aria-hidden="true"
    >
      <path
        d="M5 26 L3 9 L14 17 L22 4 L30 17 L41 9 L39 26 Z"
        fill="#FACC15"
        stroke="#18181B"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect
        x="5"
        y="25"
        width="34"
        height="5"
        rx="1.5"
        fill="#EAB308"
        stroke="#18181B"
        strokeWidth="2.2"
      />
      <circle cx="22" cy="4" r="2.6" fill="#D94826" stroke="#18181B" strokeWidth="1.6" />
      <circle cx="3" cy="8.5" r="2.2" fill="#2563EB" stroke="#18181B" strokeWidth="1.6" />
      <circle cx="41" cy="8.5" r="2.2" fill="#16A34A" stroke="#18181B" strokeWidth="1.6" />
    </svg>
  );
}

/**
 * 1등·2등·3등 입체 포디움 시상대
 * - 왼쪽: 2등(실버, h-32) · 가운데: 1등(황금 + 왕관, h-44) · 오른쪽: 3등(브론즈, h-24)
 * - 3등(0.15초) → 2등(0.5초) → 1등(0.9초 + ConfettiBurst) 순차 등장 애니메이션
 */
export function PodiumCeremony({
  students,
  studentScores,
  earnedRewards,
  burstKey,
}: PodiumCeremonyProps) {
  const [revealStep, setRevealStep] = useState<number>(0);
  const [podiumBurstKey, setPodiumBurstKey] = useState<number>(burstKey);

  useEffect(() => {
    setRevealStep(0);
    const t3 = window.setTimeout(() => setRevealStep(1), 150);
    const t2 = window.setTimeout(() => setRevealStep(2), 500);
    const t1 = window.setTimeout(() => {
      setRevealStep(3);
      setPodiumBurstKey((k) => k + 1);
    }, 900);

    return () => {
      window.clearTimeout(t3);
      window.clearTimeout(t2);
      window.clearTimeout(t1);
    };
  }, [burstKey]);

  const podiumOrder = useMemo<RankedEntry[]>(() => {
    const sorted = [...students]
      .map((student) => ({
        student,
        score: studentScores[student.id] ?? 0,
      }))
      .sort((a, b) => b.score - a.score);

    const ranked: RankedEntry[] = [];
    for (let i = 0; i < sorted.length; i += 1) {
      const item = sorted[i];
      const prev = i > 0 ? ranked[i - 1] : null;
      const computedRank: 1 | 2 | 3 =
        prev && prev.score === item.score
          ? prev.rank
          : ((Math.min(3, i + 1)) as 1 | 2 | 3);

      const reward = earnedRewards?.[item.student.id];
      ranked.push({
        student: item.student,
        score: item.score,
        rank: reward?.rank ?? computedRank,
        slotIndex: Math.min(2, i) as 0 | 1 | 2,
        rewardCoins: reward ? reward.coins : null,
      });
    }

    // 시각 배치: 왼쪽(2등 자리) · 가운데(1등 자리) · 오른쪽(3등 자리)
    const first = ranked[0];
    const second = ranked[1];
    const third = ranked[2];
    return [second, first, third].filter((x): x is RankedEntry => Boolean(x));
  }, [students, studentScores, earnedRewards]);

  return (
    <div className="relative mt-6 pt-4">
      <ConfettiBurst triggerKey={podiumBurstKey} />

      <div className="mx-auto grid max-w-3xl grid-cols-3 items-end gap-2 sm:gap-5">
        {podiumOrder.map((entry) => {
          const isFirst = entry.slotIndex === 0;
          const isSecond = entry.slotIndex === 1;

          // 순차 등장: 3등(step >= 1), 2등(step >= 2), 1등(step >= 3)
          const visible = isFirst
            ? revealStep >= 3
            : isSecond
              ? revealStep >= 2
              : revealStep >= 1;

          const avatarSize = isFirst ? 124 : isSecond ? 102 : 94;
          const podiumHeightClass = isFirst
            ? 'h-44 sm:h-48'
            : isSecond
              ? 'h-32 sm:h-36'
              : 'h-24 sm:h-28';

          const podiumColors = isFirst
            ? {
                frontBg: '#FACC15',
                topBg: '#FEF08A',
                sideShadow: '0 6px 0 #A16207, inset 0 6px 0 #FEF08A',
                numColor: '#18181B',
                badgeBg: '#18181B',
                badgeText: '#FACC15',
              }
            : isSecond
              ? {
                  frontBg: '#CBD5E1',
                  topBg: '#F1F5F9',
                  sideShadow: '0 6px 0 #64748B, inset 0 6px 0 #F1F5F9',
                  numColor: '#1E293B',
                  badgeBg: '#334155',
                  badgeText: '#FFFFFF',
                }
              : {
                  frontBg: '#E2A777',
                  topBg: '#F4CEAF',
                  sideShadow: '0 6px 0 #9A5526, inset 0 6px 0 #F4CEAF',
                  numColor: '#451A03',
                  badgeBg: '#7C2D12',
                  badgeText: '#FFFFFF',
                };

          const totalCoins = getStudentCoins(entry.student);

          return (
            <div
              key={entry.student.id}
              className={`flex flex-col items-center transition-all duration-500 ease-out ${
                visible
                  ? 'translate-y-0 scale-100 opacity-100'
                  : 'translate-y-12 scale-95 opacity-0'
              }`}
            >
              {/* 1등 머리 위 황금 왕관 */}
              <div className="mb-1 flex h-8 items-end justify-center">
                {isFirst && <GoldCrownSvg />}
              </div>

              {/* 3D 풀바디 아바타 + 네온 이름표 */}
              <div className="mb-2 flex flex-col items-center gap-1.5">
                <div className="scale-90 sm:scale-100">
                  <StudentAvatar
                    student={entry.student}
                    size={avatarSize}
                    mood="excited"
                    highlighted={isFirst}
                  />
                </div>
                <NeonNameTag student={entry.student} size={isFirst ? 'lg' : 'sm'} />
              </div>

              {/* 입체 3D 단상 블록 */}
              <div
                className={`card-3d-depth relative flex w-full flex-col items-center justify-between rounded-t border-2 border-[#18181B] px-1.5 py-2.5 text-center sm:px-3 sm:py-3 ${podiumHeightClass}`}
                style={{
                  backgroundColor: podiumColors.frontBg,
                  boxShadow: podiumColors.sideShadow,
                }}
              >
                {/* 큰 순위 숫자 */}
                <div className="flex items-baseline justify-center gap-0.5">
                  <span
                    className="text-3xl font-black leading-none tabular-nums sm:text-5xl"
                    style={{ color: podiumColors.numColor }}
                  >
                    {entry.rank}
                  </span>
                  <span
                    className="text-xs font-extrabold sm:text-sm"
                    style={{ color: podiumColors.numColor }}
                  >
                    등
                  </span>
                </div>

                {/* 점수 + 차등 코인 보상 배지 */}
                <div className="flex flex-col items-center gap-1">
                  <span
                    className="rounded border border-[#18181B] px-2 py-0.5 text-[11px] font-extrabold tabular-nums sm:text-xs"
                    style={{
                      backgroundColor: podiumColors.badgeBg,
                      color: podiumColors.badgeText,
                    }}
                  >
                    {entry.score}점
                  </span>

                  {entry.rewardCoins !== null && (
                    <span className="inline-flex items-center gap-0.5 rounded border border-[#18181B] bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white sm:px-2 sm:text-xs">
                      <CoinSvg size={12} />
                      <span>+{entry.rewardCoins}</span>
                    </span>
                  )}

                  <span className="hidden items-center gap-0.5 text-[10px] font-extrabold tabular-nums text-[#18181B]/80 sm:inline-flex">
                    <span>보유 {totalCoins}</span>
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
