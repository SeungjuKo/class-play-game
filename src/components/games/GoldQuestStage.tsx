import { useEffect, useRef, useState } from 'react';
import type { RoomState, StudentId } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { NeonNameTag, StudentAvatar } from '../StudentAvatar';

interface GoldQuestStageProps {
  state: RoomState;
}

/**
 * 05 황금 보물상자 쟁탈전 무대 (블루킷 Gold Quest 스타일)
 * - 3명 얼굴 캐릭터가 각자의 황금 동전 탑(SVG 스택) 위에 서 있고 금화가 늘면 실시간 상승
 * - 1등 머리 위 황금 왕관 SVG 통통 튀기
 * - 실시간 역전 이벤트 배너 + ConfettiBurst 폭발 + 보물 상자 3개 장식
 */
export function GoldQuestStage({ state }: GoldQuestStageProps) {
  const { goldQuest } = state.gameState.arcade;
  const lastEventIdRef = useRef<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [recentActorId, setRecentActorId] = useState<StudentId | null>(null);

  useEffect(() => {
    const evt = goldQuest.lastEvent;
    if (!evt || evt.id === lastEventIdRef.current) return;
    lastEventIdRef.current = evt.id;
    setBurstKey((k) => k + 1);
    setRecentActorId(evt.studentId);

    const timer = window.setTimeout(() => {
      setRecentActorId(null);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [goldQuest.lastEvent]);

  const maxGold = Math.max(
    40,
    goldQuest.gold.s1,
    goldQuest.gold.s2,
    goldQuest.gold.s3,
  );
  const leaderGold = Math.max(
    goldQuest.gold.s1,
    goldQuest.gold.s2,
    goldQuest.gold.s3,
  );

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            ARCADE 01
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            황금 보물상자 쟁탈전
          </h3>
        </div>
        <span className="text-xs font-bold tabular-nums text-[var(--muted)]">
          우리반 총 금화{' '}
          <strong className="text-[var(--accent)]">
            {goldQuest.gold.s1 + goldQuest.gold.s2 + goldQuest.gold.s3}
          </strong>
          개
        </span>
      </div>

      {/* 실시간 역전 이벤트 배너 */}
      <div
        key={goldQuest.lastEvent?.id ?? 'idle'}
        className={`flex flex-wrap items-center justify-between gap-3 rounded border-2 px-4 py-3 ${
          goldQuest.lastEvent
            ? 'animate-stage-enter border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--border)] bg-[var(--bg)]'
        }`}
      >
        <p className="text-sm font-extrabold text-[var(--text)] sm:text-base">
          {goldQuest.lastEvent
            ? goldQuest.lastEvent.text
            : '태블릿에서 문제를 맞히면 3개의 보물상자가 열려요! 2배·바꾸기·선물 역전이 기다려요!'}
        </p>

        {/* 보물상자 3개 장식 SVG */}
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((idx) => (
            <svg
              key={idx}
              width="28"
              height="24"
              viewBox="0 0 32 28"
              className="animate-chest-wiggle"
              style={{ animationDelay: `${idx * 240}ms` }}
            >
              <path
                d="M4 12 C4 5 28 5 28 12 Z"
                fill="#B45309"
                stroke="#18181B"
                strokeWidth="2"
              />
              <rect
                x="4"
                y="12"
                width="24"
                height="13"
                rx="2"
                fill="#D97706"
                stroke="#18181B"
                strokeWidth="2"
              />
              <rect x="4" y="14" width="24" height="3" fill="#FACC15" />
              <rect
                x="13"
                y="12"
                width="6"
                height="7"
                rx="1"
                fill="#FFFFFF"
                stroke="#18181B"
                strokeWidth="1.6"
              />
            </svg>
          ))}
        </div>
      </div>

      {/* 메인 무대: 입체 3D 단상 위 3명 동전 탑 대결 */}
      <div className="stage-3d-wrap pb-2">
        <div className="stage-3d-floor grid min-h-[300px] grid-cols-3 items-end gap-3 rounded border-2 border-[#18181B] bg-[var(--bg)] px-3 pt-10 pb-4 sm:min-h-[330px] sm:gap-6 sm:px-6">
        {state.students.map((student) => {
          const gold = goldQuest.gold[student.id] ?? 0;
          const isLeader = leaderGold > 0 && gold === leaderGold;
          const isPickingChest = Boolean(goldQuest.pendingChests[student.id]);
          const isRecent = recentActorId === student.id;
          const coinStacks = Math.min(
            12,
            Math.max(1, Math.round((gold / maxGold) * 11) + (gold > 0 ? 1 : 0)),
          );
          const mood = isRecent
            ? 'excited'
            : isLeader
              ? 'happy'
              : 'idle';

          return (
            <div
              key={student.id}
              className="flex flex-col items-center justify-end gap-2"
            >
              {/* 1등 황금 왕관 SVG */}
              <div className="flex h-8 items-end justify-center">
                {isLeader && (
                  <svg
                    width="34"
                    height="28"
                    viewBox="0 0 36 28"
                    className="animate-tile-bounce"
                    aria-label="현재 1등 왕관"
                  >
                    <path
                      d="M4 23 L7 8 L14 16 L18 4 L22 16 L29 8 L32 23 Z"
                      fill="#FACC15"
                      stroke="#18181B"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                    <rect
                      x="4"
                      y="22"
                      width="28"
                      height="4.5"
                      rx="1.5"
                      fill="#D94826"
                      stroke="#18181B"
                      strokeWidth="1.8"
                    />
                  </svg>
                )}
              </div>

              {/* 학생 얼굴 아바타 */}
              <StudentAvatar
                student={student}
                size={96}
                mood={mood}
                highlighted={isLeader || isPickingChest || isRecent}
              />

              {/* 실시간 황금 동전 스택 SVG */}
              <div className="flex w-full max-w-[110px] flex-col-reverse items-center -space-y-1.5 space-y-reverse transition-all duration-500">
                {Array.from({ length: coinStacks }).map((_, idx) => (
                  <svg
                    key={idx}
                    viewBox="0 0 96 20"
                    className="h-4 w-full"
                    aria-hidden="true"
                  >
                    <ellipse
                      cx="48"
                      cy="12"
                      rx="42"
                      ry="6.5"
                      fill="#D97706"
                      stroke="#18181B"
                      strokeWidth="2"
                    />
                    <ellipse
                      cx="48"
                      cy="8"
                      rx="42"
                      ry="6.5"
                      fill={idx === coinStacks - 1 ? '#FDE047' : '#FACC15'}
                      stroke="#18181B"
                      strokeWidth="2"
                    />
                  </svg>
                ))}
              </div>

              {/* 하단 이름·금화·상태 카드 */}
              <div
                className={`mt-1 w-full rounded border p-2 text-center sm:p-2.5 ${
                  isPickingChest
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                <NeonNameTag student={student} size="md" />
                <p className="mt-1 text-lg font-extrabold tabular-nums text-[var(--accent)]">
                  {gold}
                  <span className="ml-0.5 text-xs font-bold text-[var(--muted)]">
                    금화
                  </span>
                </p>
                <span
                  className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-bold ${
                    isPickingChest
                      ? 'animate-action-pulse bg-[var(--accent)] text-white'
                      : 'bg-[var(--surface-subtle)] text-[var(--muted)]'
                  }`}
                >
                  {isPickingChest ? '상자 고르는 중!' : '문제 푸는 중'}
                </span>
              </div>
            </div>
          );
        })}
        </div>
      </div>
    </div>
  );
}
