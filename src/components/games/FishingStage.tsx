import { useEffect, useRef, useState } from 'react';
import type { FishCatchRecord, RoomState, StudentId } from '../../domain/types';
import { ConfettiBurst } from '../ConfettiBurst';
import { StudentAvatar } from '../StudentAvatar';

interface FishingStageProps {
  state: RoomState;
}

/**
 * 낚시왕 6종 물고기/장화 커스텀 페이퍼북 SVG
 */
function FishIllustration({
  kind,
  size = 64,
}: {
  kind: FishCatchRecord['fishKind'];
  size?: number;
}) {
  if (kind === 'boot') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path
          d="M22 10 H40 V38 L52 42 C55 44 55 52 49 52 H18 V10 Z"
          fill="#78716C"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <line x1="22" y1="20" x2="40" y2="20" stroke="#18181B" strokeWidth="2" />
        <line x1="18" y1="47" x2="53" y2="47" stroke="#18181B" strokeWidth="2.4" />
      </svg>
    );
  }

  if (kind === 'octopus') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="24" r="16" fill="#D94826" stroke="#18181B" strokeWidth="2.4" />
        <path
          d="M16 34 Q10 46 18 52 M24 38 Q22 50 28 54 M36 38 Q38 50 32 54 M46 34 Q54 46 46 52"
          fill="none"
          stroke="#D94826"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <circle cx="26" cy="24" r="2.8" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.5" />
        <circle cx="38" cy="24" r="2.8" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.5" />
        <path d="M27 30 Q32 34 37 30" fill="none" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'shark') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path
          d="M10 34 C16 18 38 16 52 30 L60 22 L57 34 L60 46 L52 38 C38 48 16 46 10 34 Z"
          fill="#60A5FA"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M28 19 L34 8 L39 20 Z" fill="#3B82F6" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="22" cy="30" r="2.4" fill="#18181B" />
        <path d="M16 38 L20 35 L23 39 L26 35 L29 39" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'whale') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        {/* 물줄기 */}
        <path d="M28 16 Q24 8 18 11 M28 16 Q32 8 38 11" fill="none" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M8 38 C8 20 36 16 48 30 L58 22 L55 34 L60 44 L48 38 C40 48 14 48 8 38 Z"
          fill="#FACC15"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="32" r="2.5" fill="#18181B" />
        <path d="M12 40 Q22 44 34 40" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  // goldfish / trout
  const bodyColor = kind === 'goldfish' ? '#F59E0B' : '#10B981';
  const finColor = kind === 'goldfish' ? '#D94826' : '#FACC15';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <polygon
        points="44,32 58,20 55,32 58,44"
        fill={finColor}
        stroke="#18181B"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <ellipse cx="29" cy="32" rx="18" ry="12" fill={bodyColor} stroke="#18181B" strokeWidth="2.4" />
      <circle cx="20" cy="29" r="2.4" fill="#18181B" />
      <path d="M26 24 Q32 32 26 40" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 06 황금 바다 낚시왕 무대 (블루킷 Fishing Frenzy + 김킷 Fishtopia 스타일)
 * - 출렁이는 바다 파도 위 3척 통통배 + 3명 얼굴 캐릭터 + 낚싯대
 * - 바다 아래 헤엄치는 물고기 실루엣 SVG
 * - 대어 낚시 시 배 들썩 + 물고기 커스텀 SVG 팝업 + ConfettiBurst
 */
export function FishingStage({ state }: FishingStageProps) {
  const { fishing } = state.gameState.arcade;
  const lastCatchIdRef = useRef<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [catchingStudentId, setCatchingStudentId] = useState<StudentId | null>(null);

  useEffect(() => {
    const rec = fishing.lastCatch;
    if (!rec || rec.id === lastCatchIdRef.current) return;
    lastCatchIdRef.current = rec.id;
    setCatchingStudentId(rec.studentId);

    if (
      rec.rarity === 'rare' ||
      rec.rarity === 'epic' ||
      rec.rarity === 'legendary'
    ) {
      setBurstKey((k) => k + 1);
    }

    const timer = window.setTimeout(() => {
      setCatchingStudentId(null);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [fishing.lastCatch]);

  const lastCatchStudent = fishing.lastCatch
    ? state.students.find((s) => s.id === fishing.lastCatch?.studentId)
    : null;

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            ARCADE 02
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            황금 바다 낚시왕
          </h3>
        </div>
        <span className="text-xs font-bold tabular-nums text-[var(--muted)]">
          우리반 총 어획량{' '}
          <strong className="text-[var(--accent)]">
            {fishing.totalWeight.s1 + fishing.totalWeight.s2 + fishing.totalWeight.s3} kg
          </strong>
        </span>
      </div>

      {/* 최근 낚시 대어 배너 */}
      {fishing.lastCatch && lastCatchStudent && (
        <div
          key={fishing.lastCatch.id}
          className="animate-stage-enter flex flex-wrap items-center justify-between gap-3 rounded border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5"
        >
          <div className="flex items-center gap-3">
            <div className="animate-tile-bounce flex h-12 w-12 items-center justify-center rounded border border-[#18181B] bg-[var(--surface)]">
              <FishIllustration kind={fishing.lastCatch.fishKind} size={42} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[var(--text)] sm:text-base">
                {lastCatchStudent.name} 친구가{' '}
                <span className="text-[var(--accent)]">
                  {fishing.lastCatch.fishName}
                </span>
                을(를) 낚았어요!
              </p>
              <p className="text-xs font-bold tabular-nums text-[var(--muted)]">
                무게 +{fishing.lastCatch.weightKg} kg
                {fishing.lastCatch.rarity === 'legendary'
                  ? ' · 전설의 대어!'
                  : fishing.lastCatch.rarity === 'epic'
                    ? ' · 대어 등장!'
                    : ''}
              </p>
            </div>
          </div>

          <span className="rounded border border-[#18181B] bg-[var(--surface)] px-3 py-1 text-sm font-extrabold tabular-nums text-[var(--accent)]">
            +{fishing.lastCatch.weightKg}kg
          </span>
        </div>
      )}

      {/* 메인 바다 무대: 3척 통통배 + 다층 파도 + 헤엄치는 물고기 */}
      <div className="relative overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] pt-6">
        {/* 상단 구름 */}
        <div className="pointer-events-none flex justify-around px-6 pb-2 opacity-80" aria-hidden="true">
          <svg width="68" height="28" viewBox="0 0 68 28" className="animate-cloud-drift">
            <path d="M10 24 C5 24 4 18 9 15 C10 9 18 6 24 10 C30 5 42 7 44 15 C51 15 54 22 48 24 Z" fill="#FFFFFF" stroke="#DDD7CC" strokeWidth="1.8" />
          </svg>
          <svg width="60" height="26" viewBox="0 0 68 28" className="animate-cloud-drift" style={{ animationDelay: '700ms' }}>
            <path d="M10 24 C5 24 4 18 9 15 C10 9 18 6 24 10 C30 5 42 7 44 15 C51 15 54 22 48 24 Z" fill="#FFFFFF" stroke="#DDD7CC" strokeWidth="1.8" />
          </svg>
        </div>

        {/* 3척의 통통배 + 학생 얼굴 + 낚싯대 */}
        <div className="relative z-10 grid grid-cols-3 gap-2 px-3 sm:gap-5 sm:px-6">
          {state.students.map((student, idx) => {
            const isCatching = catchingStudentId === student.id;
            const hasCastReady = (fishing.pendingCasts[student.id] ?? 0) > 0;
            const mood = isCatching ? 'excited' : hasCastReady ? 'happy' : 'idle';

            return (
              <div
                key={student.id}
                className="relative flex flex-col items-center"
              >
                {/* 방금 낚은 물고기 튀어오름 팝업 */}
                {isCatching && fishing.lastCatch && (
                  <div
                    key={fishing.lastCatch.id}
                    className="animate-float-up-score pointer-events-none absolute -top-6 z-30 flex items-center gap-1 rounded border-2 border-[#18181B] bg-[var(--surface)] px-2 py-1"
                  >
                    <FishIllustration kind={fishing.lastCatch.fishKind} size={30} />
                    <span className="text-xs font-extrabold tabular-nums text-[var(--accent)]">
                      +{fishing.lastCatch.weightKg}kg
                    </span>
                  </div>
                )}

                <div
                  className={isCatching ? 'animate-jump-hop' : 'animate-wave-rock'}
                  style={!isCatching ? { animationDelay: `${idx * 280}ms` } : undefined}
                >
                  <div className="relative flex flex-col items-center">
                    {/* 낚싯대 SVG */}
                    <svg
                      width="90"
                      height="52"
                      viewBox="0 0 90 52"
                      className="pointer-events-none absolute -top-2 -right-8 z-10"
                      aria-hidden="true"
                    >
                      <path
                        d="M12 48 Q45 8 78 12"
                        fill="none"
                        stroke="#18181B"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <line
                        x1="78"
                        y1="12"
                        x2="78"
                        y2="52"
                        stroke="#57534E"
                        strokeWidth="1.4"
                        strokeDasharray="3 2"
                      />
                    </svg>

                    <StudentAvatar
                      student={student}
                      size={56}
                      mood={mood}
                      highlighted={isCatching || hasCastReady}
                    />

                    {/* 통통배 선체 SVG */}
                    <svg
                      width="116"
                      height="32"
                      viewBox="0 0 116 32"
                      className="-mt-2"
                      aria-hidden="true"
                    >
                      <path
                        d="M8 6 H108 L94 28 H22 Z"
                        fill={idx === 0 ? '#D94826' : idx === 1 ? '#18181B' : '#2563EB'}
                        stroke="#18181B"
                        strokeWidth="2.4"
                        strokeLinejoin="round"
                      />
                      <line x1="16" y1="15" x2="100" y2="15" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 다층 출렁이는 바다 + 물고기 실루엣 */}
        <div className="relative -mt-3 h-28 w-full overflow-hidden border-t-2 border-[#18181B] bg-[#DBEAFE]">
          <svg
            className="animate-cloud-drift pointer-events-none absolute inset-x-0 top-1 h-8 w-full"
            preserveAspectRatio="none"
            viewBox="0 0 800 32"
            aria-hidden="true"
          >
            <path
              d="M0 16 Q40 4 80 16 T160 16 T240 16 T320 16 T400 16 T480 16 T560 16 T640 16 T720 16 T800 16"
              fill="none"
              stroke="#60A5FA"
              strokeWidth="3"
            />
          </svg>

          {/* 물속 헤엄치는 물고기 실루엣 */}
          <div className="animate-cloud-drift pointer-events-none flex h-full items-center justify-around px-6 opacity-55" aria-hidden="true">
            <FishIllustration kind="goldfish" size={34} />
            <FishIllustration kind="trout" size={36} />
            <FishIllustration kind="octopus" size={36} />
            <FishIllustration kind="shark" size={40} />
          </div>
        </div>
      </div>

      {/* 하단 3명 어획량 & 낚싯대 레벨 스트립 */}
      <div className="grid grid-cols-3 gap-2.5">
        {state.students.map((student) => {
          const weight = fishing.totalWeight[student.id] ?? 0;
          const rod = fishing.rodLevel[student.id] ?? 1;
          const casts = fishing.pendingCasts[student.id] ?? 0;

          return (
            <div
              key={student.id}
              className={`rounded border p-2.5 text-center sm:p-3 ${
                casts > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-sm font-extrabold text-[var(--text)]">
                  {student.name}
                </span>
                <span className="shrink-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[var(--muted)]">
                  낚싯대 Lv.{rod}
                </span>
              </div>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-[var(--accent)]">
                {weight}
                <span className="ml-0.5 text-xs font-bold text-[var(--muted)]">kg</span>
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-[var(--muted)]">
                {casts > 0 ? `낚시 기회 ${casts}회!` : '문제 풀고 미끼 모으기'}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
