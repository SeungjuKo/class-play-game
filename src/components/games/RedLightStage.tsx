import { useEffect, useRef, useState } from 'react';
import type { RoomState } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { NeonNameTag, StudentAvatar } from '../StudentAvatar';

interface RedLightStageProps {
  state: RoomState;
}

/**
 * A7 무궁화 꽃이 피었습니다 무대
 * - 상단 큰 신호등 배너(초록불/빨간불 + 전환 카운트다운)
 * - 우측 결승선 + 술래 인형 SVG (초록불 뒷모습 / 빨간불 앞모습 경고)
 * - 3개 달리기 레인 + 얼음 상태 캐릭터에 얼음 틀 SVG 표시
 */
export function RedLightStage({ state }: RedLightStageProps) {
  const { redLight } = state.gameState.arcade;
  const isRed = redLight.light === 'red';
  const lastEventIdRef = useRef<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);

  useEffect(() => {
    const evt = redLight.lastEvent;
    if (!evt || evt.id === lastEventIdRef.current) return;
    lastEventIdRef.current = evt.id;
    if (evt.highlight) {
      setBurstKey((k) => k + 1);
    }
  }, [redLight.lastEvent]);

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 신호등 배너 */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded border-2 px-4 py-3 transition-colors ${
          isRed
            ? 'animate-action-pulse border-[var(--accent)] bg-[var(--accent)] text-white'
            : 'border-[#16A34A] bg-[#DCFCE7] text-[#18181B]'
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#18181B] ${
              isRed ? 'bg-white' : 'bg-[#16A34A]'
            }`}
            aria-hidden="true"
          >
            <span
              className={`h-4 w-4 rounded-full ${
                isRed ? 'bg-[var(--accent)]' : 'bg-white'
              }`}
            />
          </span>
          <div>
            <p className="text-lg font-extrabold tracking-tight sm:text-xl">
              {isRed ? '빨간불 — 멈춰요! 움직이면 얼음!' : '초록불 — 앞으로 달려요!'}
            </p>
            {redLight.lastEvent && (
              <p className="text-xs font-bold opacity-90">
                {redLight.lastEvent.text}
              </p>
            )}
          </div>
        </div>

        <span className="rounded border border-[#18181B] bg-[var(--surface)] px-3 py-1 text-sm font-extrabold tabular-nums text-[var(--text)]">
          전환까지 {redLight.switchInSec}초
        </span>
      </div>

      {/* 입체 3D 달리기 트랙 + 우측 결승선 & 술래 인형 */}
      <div className="stage-3d-wrap pb-2">
        <div className="stage-3d-floor grid grid-cols-1 gap-4 rounded border-2 border-[#18181B] bg-[var(--bg)] p-4 sm:grid-cols-[1fr_116px] sm:items-center">
        {/* 3개 달리기 레인 */}
        <div className="space-y-4">
          {state.students.map((student) => {
            const pct = Math.max(0, Math.min(100, redLight.progress[student.id] ?? 0));
            const isFrozen = Boolean(redLight.frozen[student.id]);
            const arrived = pct >= 100;

            return (
              <div key={student.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <NeonNameTag student={student} size="sm" />
                  <span
                    className={`tabular-nums ${
                      isFrozen
                        ? 'text-[#2563EB]'
                        : arrived
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--muted)]'
                    }`}
                  >
                    {isFrozen
                      ? '얼음! 퀴즈 푸는 중'
                      : arrived
                        ? '결승선 도착!'
                        : `${pct}% 전진`}
                  </span>
                </div>

                {/* 레인 트랙 */}
                <div className="relative h-22 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-4">
                  {/* 중앙 점선 트랙 */}
                  <div className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-[var(--border)]" />

                  {/* 학생 캐릭터 (progress% 위치) */}
                  <div
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                    style={{ left: `${Math.max(8, Math.min(92, pct))}%` }}
                  >
                    <div className="relative">
                      <StudentAvatar
                        student={student}
                        size={72}
                        mood={isFrozen ? 'oops' : arrived ? 'excited' : 'idle'}
                        highlighted={arrived}
                      />
                      {/* 얼음 틀 SVG 오버레이 */}
                      {isFrozen && (
                        <svg
                          viewBox="0 0 76 76"
                          className="pointer-events-none absolute -inset-1 h-[80px] w-[80px]"
                          aria-label="얼음 상태"
                        >
                          <rect
                            x="3"
                            y="3"
                            width="70"
                            height="70"
                            rx="6"
                            fill="#93C5FD"
                            fillOpacity="0.45"
                            stroke="#2563EB"
                            strokeWidth="2.8"
                          />
                          <line x1="14" y1="12" x2="28" y2="26" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
                          <line x1="48" y1="46" x2="60" y2="58" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
                        </svg>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 우측 결승선 + 술래 인형 SVG */}
        <div
          className={`flex flex-col items-center justify-center gap-2 rounded border-2 p-3 text-center ${
            isRed
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
              : 'border-[var(--border)] bg-[var(--surface)]'
          }`}
        >
          <span className="text-[11px] font-extrabold text-[var(--muted)]">
            결승선 술래
          </span>

          <svg width="72" height="92" viewBox="0 0 72 92" aria-label="술래 인형">
            {/* 몸통 원피스 */}
            <path d="M22 48 L50 48 L58 84 L14 84 Z" fill="#D94826" stroke="#18181B" strokeWidth="2.4" strokeLinejoin="round" />
            <rect x="24" y="48" width="24" height="12" fill="#FACC15" stroke="#18181B" strokeWidth="2" />
            {/* 양갈래 머리 */}
            <circle cx="15" cy="28" r="7" fill="#18181B" />
            <circle cx="57" cy="28" r="7" fill="#18181B" />
            {/* 머리 */}
            <circle
              cx="36"
              cy="28"
              r="18"
              fill={isRed ? '#FFFFFF' : '#18181B'}
              stroke="#18181B"
              strokeWidth="2.4"
            />
            {isRed ? (
              /* 빨간불: 앞을 쳐다보는 경고 눈빛 */
              <>
                <circle cx="30" cy="27" r="3" fill="#D94826" />
                <circle cx="42" cy="27" r="3" fill="#D94826" />
                <line x1="31" y1="36" x2="41" y2="36" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
              </>
            ) : (
              /* 초록불: 뒤돌아본 뒷모습 */
              <path d="M22 24 Q36 32 50 24" fill="none" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" />
            )}
          </svg>

          <span
            className={`rounded px-2 py-0.5 text-[11px] font-extrabold ${
              isRed
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[#DCFCE7] text-[#16A34A]'
            }`}
          >
            {isRed ? '지켜보는 중!' : '뒤돌아봄'}
          </span>
        </div>
        </div>
      </div>
    </div>
  );
}
