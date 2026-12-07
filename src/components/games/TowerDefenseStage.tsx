import { useEffect, useRef, useState } from 'react';
import type { RoomState, StudentId } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { StudentAvatar } from '../StudentAvatar';

interface TowerDefenseStageProps {
  state: RoomState;
}

/**
 * A6 협동 타워 디펜스 무대
 * - 좌측: 우리반 성벽 SVG + 체력바 + 방어 타워 SVG(1~8개) + 3명 얼굴 수호대
 * - 우측: 통통 튀는 거대 장난꾸러기 슬라임 보스 SVG + WAVE N + 체력바
 */
export function TowerDefenseStage({ state }: TowerDefenseStageProps) {
  const { towerDefense } = state.gameState.arcade;
  const prevWaveRef = useRef<number>(towerDefense.wave);
  const prevActionIdRef = useRef<number>(0);

  const [burstKey, setBurstKey] = useState<number>(0);
  const [beamFlashKey, setBeamFlashKey] = useState<number>(0);
  const [recentHeroId, setRecentHeroId] = useState<StudentId | null>(null);

  useEffect(() => {
    if (towerDefense.wave > prevWaveRef.current) {
      setBurstKey((k) => k + 1);
    }
    prevWaveRef.current = towerDefense.wave;
  }, [towerDefense.wave]);

  useEffect(() => {
    const act = towerDefense.lastAction;
    if (!act || act.id === prevActionIdRef.current) return;
    prevActionIdRef.current = act.id;
    setRecentHeroId(act.studentId);
    setBeamFlashKey((k) => k + 1);

    const timer = window.setTimeout(() => {
      setRecentHeroId(null);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [towerDefense.lastAction]);

  const castlePct = Math.max(
    0,
    Math.min(100, Math.round((towerDefense.castleHp / Math.max(1, towerDefense.maxCastleHp)) * 100)),
  );
  const slimePct = Math.max(
    0,
    Math.min(100, Math.round((towerDefense.slimeHp / Math.max(1, towerDefense.maxSlimeHp)) * 100)),
  );
  const displayTowers = Math.min(8, Math.max(0, towerDefense.towers));

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            ARCADE A6
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            협동 타워 디펜스
          </h3>
        </div>
        <span className="rounded border border-[#18181B] bg-[#18181B] px-3 py-0.5 text-xs font-extrabold tabular-nums text-white">
          WAVE {towerDefense.wave}
        </span>
      </div>

      {/* 최근 액션 배너 */}
      <div
        key={towerDefense.lastAction?.id ?? 'idle'}
        className={`rounded border-2 px-4 py-2.5 text-sm font-extrabold ${
          towerDefense.lastAction
            ? 'animate-stage-enter border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
        }`}
      >
        {towerDefense.lastAction
          ? towerDefense.lastAction.text
          : '문제를 맞혀 에너지를 모으고, 방어 타워를 짓거나 슬라임에게 빔을 쏘아 성벽을 지켜요!'}
      </div>

      {/* 메인 전장: 좌측 성벽+타워+수호대 vs 우측 거대 슬라임 보스 */}
      <div className="relative grid grid-cols-1 gap-5 overflow-hidden rounded border-2 border-[#18181B] bg-[var(--bg)] p-4 sm:grid-cols-[1.15fr_0.85fr] sm:p-6">
        {/* 빔 발사 효과선 */}
        {beamFlashKey > 0 && recentHeroId && (
          <svg
            key={beamFlashKey}
            viewBox="0 0 400 40"
            className="animate-burst-ray pointer-events-none absolute top-1/2 left-1/2 z-20 hidden h-10 w-64 -translate-x-1/2 -translate-y-1/2 sm:block"
            aria-hidden="true"
          >
            <line
              x1="10"
              y1="20"
              x2="380"
              y2="20"
              stroke="#D94826"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <line
              x1="10"
              y1="20"
              x2="380"
              y2="20"
              stroke="#FACC15"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* 좌측: 우리반 성벽 + 타워 + 3명 수호대 */}
        <div className="flex flex-col justify-between gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-[var(--text)]">우리반 성벽 체력</span>
              <span className="tabular-nums text-[var(--accent)]">
                {towerDefense.castleHp} / {towerDefense.maxCastleHp}
              </span>
            </div>
            <div className="h-4 w-full overflow-hidden rounded border border-[#18181B] bg-[var(--bg)]">
              <div
                className="h-full bg-[#16A34A] transition-all duration-300"
                style={{ width: `${castlePct}%` }}
              />
            </div>
          </div>

          {/* 성벽 SVG + 방어 타워 목록 */}
          <div className="flex items-end justify-between gap-3 py-2">
            {/* 성벽 일러스트 */}
            <svg width="96" height="86" viewBox="0 0 96 86" className="shrink-0" aria-hidden="true">
              <rect x="8" y="24" width="80" height="58" fill="#EFECE4" stroke="#18181B" strokeWidth="2.4" />
              <rect x="8" y="12" width="16" height="14" fill="#EFECE4" stroke="#18181B" strokeWidth="2.4" />
              <rect x="40" y="12" width="16" height="14" fill="#EFECE4" stroke="#18181B" strokeWidth="2.4" />
              <rect x="72" y="12" width="16" height="14" fill="#EFECE4" stroke="#18181B" strokeWidth="2.4" />
              <path d="M36 82 V56 A12 12 0 0 1 60 56 V82 Z" fill="#B45309" stroke="#18181B" strokeWidth="2.4" />
              <line x1="48" y1="2" x2="48" y2="12" stroke="#18181B" strokeWidth="2" />
              <polygon points="48,2 62,6 48,10" fill="#D94826" stroke="#18181B" strokeWidth="1.4" />
            </svg>

            {/* 세워진 방어 타워들 (1~8개) */}
            <div className="flex flex-1 flex-wrap items-end justify-start gap-1.5">
              {displayTowers === 0 ? (
                <span className="text-xs font-bold text-[var(--muted)]">
                  아직 타워가 없어요 (타워 짓기 버튼!)
                </span>
              ) : (
                Array.from({ length: displayTowers }).map((_, idx) => (
                  <svg
                    key={idx}
                    width="28"
                    height="38"
                    viewBox="0 0 28 38"
                    className="animate-tile-bounce"
                    style={{ animationDelay: `${idx * 120}ms` }}
                    aria-hidden="true"
                  >
                    <polygon points="14,2 24,14 4,14" fill="#D94826" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
                    <rect x="6" y="14" width="16" height="21" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
                    <circle cx="14" cy="23" r="3" fill="#2563EB" />
                  </svg>
                ))
              )}
            </div>
          </div>

          {/* 3명 얼굴 수호대 */}
          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
            {state.students.map((student) => {
              const energy = towerDefense.energy[student.id] ?? 0;
              const isActing = recentHeroId === student.id;
              return (
                <div key={student.id} className="flex flex-col items-center gap-1 text-center">
                  <StudentAvatar
                    student={student}
                    size={46}
                    mood={isActing ? 'excited' : energy > 0 ? 'happy' : 'idle'}
                    highlighted={isActing || energy > 0}
                  />
                  <span className="truncate text-xs font-extrabold text-[var(--text)]">
                    {student.name}
                  </span>
                  <span className="text-[11px] font-bold tabular-nums text-[var(--accent)]">
                    에너지 {energy}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 우측: 거대 장난꾸러기 슬라임 보스 */}
        <div className="flex flex-col items-center justify-between gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
          <div className="w-full space-y-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-[var(--text)]">슬라임 보스 (WAVE {towerDefense.wave})</span>
              <span className="tabular-nums text-[var(--accent)]">
                {towerDefense.slimeHp} / {towerDefense.maxSlimeHp}
              </span>
            </div>
            <div className="h-4 w-full overflow-hidden rounded border border-[#18181B] bg-[var(--bg)]">
              <div
                className="h-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${slimePct}%` }}
              />
            </div>
          </div>

          {/* 통통 튀는 거대 슬라임 SVG */}
          <div className={recentHeroId ? 'animate-head-shake' : 'animate-tile-bounce'}>
            <svg width="144" height="120" viewBox="0 0 144 120" aria-label="슬라임 보스">
              <path
                d="M16 98 C12 52 38 18 72 18 C106 18 132 52 128 98 C126 108 112 110 72 110 C32 110 18 108 16 98 Z"
                fill="#86EFAC"
                stroke="#18181B"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* 뿔/왕관 장식 */}
              <polygon points="56,22 64,6 72,20" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
              <polygon points="72,20 80,6 88,22" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
              {/* 장난꾸러기 눈 */}
              <circle cx="52" cy="64" r="6" fill="#18181B" />
              <circle cx="50" cy="62" r="2" fill="#FFFFFF" />
              <circle cx="92" cy="64" r="6" fill="#18181B" />
              <circle cx="90" cy="62" r="2" fill="#FFFFFF" />
              {/* 볼터치 & 입 */}
              <ellipse cx="38" cy="74" rx="6" ry="3.5" fill="#D94826" opacity="0.45" />
              <ellipse cx="106" cy="74" rx="6" ry="3.5" fill="#D94826" opacity="0.45" />
              <path d="M58 80 Q72 90 86 80" fill="none" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </div>

          <p className="text-xs font-bold text-[var(--muted)]">
            방어 타워 {towerDefense.towers}개가 성벽을 든든히 지키고 있어요!
          </p>
        </div>
      </div>
    </div>
  );
}
