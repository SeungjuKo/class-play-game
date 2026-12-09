import { beforeEach, describe, expect, it } from 'vitest';
import {
  claimDailyMissionReward,
  getClaimableMissionCount,
  loadDailyMissions,
  recordSoloFinishMission,
  recordTogetherJoinMission,
} from './dailyMissions';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('dailyMissions 오늘의 미션 시스템', () => {
  beforeEach(() => {
    const mem = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mem },
      configurable: true,
      writable: true,
    });
  });

  it('솔로 게임 완주 및 100점 돌파 진행도를 누적하고 중복 보상 수령을 막는다', () => {
    const day = '2026-12-09';
    let state = loadDailyMissions('s1', day);
    expect(getClaimableMissionCount(state)).toBe(0);

    state = recordSoloFinishMission('s1', 80, day);
    expect(state.items.play_solo.progress).toBe(1);
    expect(state.items.score_100.progress).toBe(80);
    expect(getClaimableMissionCount(state)).toBe(1);

    // 아직 100점 미만이면 score_100 보상 불가
    const failClaim = claimDailyMissionReward('s1', 'score_100', day);
    expect(failClaim.claimed).toBe(false);
    expect(failClaim.rewardCoins).toBe(0);

    // play_solo 보상 수령 +30
    const firstClaim = claimDailyMissionReward('s1', 'play_solo', day);
    expect(firstClaim.claimed).toBe(true);
    expect(firstClaim.rewardCoins).toBe(30);
    expect(getClaimableMissionCount(firstClaim.state)).toBe(0);

    // 동일 미션 중복 수령 차단
    const dupClaim = claimDailyMissionReward('s1', 'play_solo', day);
    expect(dupClaim.claimed).toBe(false);
    expect(dupClaim.rewardCoins).toBe(0);

    // 135점 기록 시 score_100 달성 & 수령 +40
    state = recordSoloFinishMission('s1', 135, day);
    expect(state.items.score_100.progress).toBe(100);
    const scoreClaim = claimDailyMissionReward('s1', 'score_100', day);
    expect(scoreClaim.claimed).toBe(true);
    expect(scoreClaim.rewardCoins).toBe(40);
  });

  it('함께 게임하기 입장을 기록하고 날짜가 바뀌면 자동 초기화된다', () => {
    const day1 = '2026-12-09';
    const day2 = '2026-12-10';

    const joined = recordTogetherJoinMission('s2', day1);
    expect(joined.items.play_together.progress).toBe(1);
    expect(getClaimableMissionCount(joined)).toBe(1);

    const claim = claimDailyMissionReward('s2', 'play_together', day1);
    expect(claim.claimed).toBe(true);
    expect(claim.rewardCoins).toBe(50);

    // 다음 날이면 0으로 초기화
    const nextDay = loadDailyMissions('s2', day2);
    expect(nextDay.dateKey).toBe(day2);
    expect(nextDay.items.play_together.progress).toBe(0);
    expect(nextDay.items.play_together.claimed).toBe(false);
  });
});
