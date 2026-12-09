import type { StudentId } from '../domain/types';

export type DailyMissionId = 'play_solo' | 'score_100' | 'play_together';

export interface DailyMissionSpec {
  id: DailyMissionId;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  accentColor: string;
}

export interface DailyMissionProgress {
  progress: number;
  claimed: boolean;
}

export interface DailyMissionState {
  dateKey: string;
  items: Record<DailyMissionId, DailyMissionProgress>;
}

export const DAILY_MISSIONS: readonly DailyMissionSpec[] = [
  {
    id: 'play_solo',
    title: '혼자 게임 1판 완주',
    description: '재미있는 3D 게임을 끝까지 완주해요!',
    target: 1,
    rewardCoins: 30,
    accentColor: '#FACC15',
  },
  {
    id: 'score_100',
    title: '100점 돌파 도전!',
    description: '어떤 게임이든 한 판에 100점을 넘겨요!',
    target: 100,
    rewardCoins: 40,
    accentColor: '#38BDF8',
  },
  {
    id: 'play_together',
    title: '함께 게임하기 입장',
    description: '친구들과 함께 놀기 방에 들어가요!',
    target: 1,
    rewardCoins: 50,
    accentColor: '#C084FC',
  },
] as const;

const STORAGE_PREFIX = 'wonchon.dailyMissions.v1.';

export function getLocalDateKey(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function createFreshDailyMissionState(dateKey: string): DailyMissionState {
  return {
    dateKey,
    items: {
      play_solo: { progress: 0, claimed: false },
      score_100: { progress: 0, claimed: false },
      play_together: { progress: 0, claimed: false },
    },
  };
}

function saveDailyMissions(studentId: StudentId, state: DailyMissionState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${studentId}`, JSON.stringify(state));
  } catch {
    // 스토리지 용량/권한 오류 무시
  }
}

export function loadDailyMissions(
  studentId: StudentId,
  dateKey: string = getLocalDateKey(),
): DailyMissionState {
  const fresh = createFreshDailyMissionState(dateKey);
  if (typeof window === 'undefined') return fresh;

  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${studentId}`);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<DailyMissionState>;
    if (parsed.dateKey !== dateKey || !parsed.items) {
      return fresh;
    }

    const next = createFreshDailyMissionState(dateKey);
    for (const spec of DAILY_MISSIONS) {
      const saved = parsed.items[spec.id];
      if (saved && typeof saved.progress === 'number') {
        next.items[spec.id] = {
          progress: Math.max(0, Math.min(spec.target, Math.floor(saved.progress))),
          claimed: Boolean(saved.claimed),
        };
      }
    }
    return next;
  } catch {
    return fresh;
  }
}

export function recordSoloFinishMission(
  studentId: StudentId,
  score: number,
  dateKey: string = getLocalDateKey(),
): DailyMissionState {
  const prev = loadDailyMissions(studentId, dateKey);
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;

  const next: DailyMissionState = {
    dateKey,
    items: {
      ...prev.items,
      play_solo: {
        ...prev.items.play_solo,
        progress: Math.min(1, prev.items.play_solo.progress + 1),
      },
      score_100: {
        ...prev.items.score_100,
        progress: Math.min(100, Math.max(prev.items.score_100.progress, safeScore)),
      },
    },
  };

  saveDailyMissions(studentId, next);
  return next;
}

export function recordTogetherJoinMission(
  studentId: StudentId,
  dateKey: string = getLocalDateKey(),
): DailyMissionState {
  const prev = loadDailyMissions(studentId, dateKey);
  if (prev.items.play_together.progress >= 1) {
    return prev;
  }

  const next: DailyMissionState = {
    dateKey,
    items: {
      ...prev.items,
      play_together: {
        ...prev.items.play_together,
        progress: 1,
      },
    },
  };

  saveDailyMissions(studentId, next);
  return next;
}

export function claimDailyMissionReward(
  studentId: StudentId,
  missionId: DailyMissionId,
  dateKey: string = getLocalDateKey(),
): { claimed: boolean; rewardCoins: number; state: DailyMissionState } {
  const spec = DAILY_MISSIONS.find((m) => m.id === missionId);
  const prev = loadDailyMissions(studentId, dateKey);
  if (!spec) {
    return { claimed: false, rewardCoins: 0, state: prev };
  }

  const entry = prev.items[missionId];
  if (entry.claimed || entry.progress < spec.target) {
    return { claimed: false, rewardCoins: 0, state: prev };
  }

  const next: DailyMissionState = {
    dateKey,
    items: {
      ...prev.items,
      [missionId]: {
        ...entry,
        claimed: true,
      },
    },
  };

  saveDailyMissions(studentId, next);
  return { claimed: true, rewardCoins: spec.rewardCoins, state: next };
}

export function getClaimableMissionCount(state: DailyMissionState): number {
  let count = 0;
  for (const spec of DAILY_MISSIONS) {
    const entry = state.items[spec.id];
    if (entry && !entry.claimed && entry.progress >= spec.target) {
      count += 1;
    }
  }
  return count;
}
