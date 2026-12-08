import { describe, expect, it } from 'vitest';
import {
  applyCoinRewardsToStudents,
  calculateCoinRewards,
  DEFAULT_EQUIPMENT,
  DEFAULT_OWNED_ITEMS,
  equipShopItem,
  getStudentCoins,
  getStudentEquipment,
  getStudentOwnedItems,
  purchaseShopItem,
  SHOP_ITEMS,
  SHOP_SLOT_META,
} from './shopCatalog';
import type { ShopSlot, StudentProfile } from './types';

function createStudent(overrides: Partial<StudentProfile> = {}): StudentProfile {
  return {
    id: 's1',
    name: '민수',
    photoDataUrl: null,
    shirtColor: '#2563EB',
    ...overrides,
  };
}

describe('SHOP_ITEMS 카탈로그 무결성', () => {
  it('35종 이상(39종)이며 중복 ID 없이 5개 슬롯이 모두 포함되고 기본 아이템이 존재한다', () => {
    expect(SHOP_ITEMS.length).toBeGreaterThanOrEqual(36);
    const ids = new Set(SHOP_ITEMS.map((item) => item.id));
    expect(ids.size).toBe(SHOP_ITEMS.length);

    const slots: ShopSlot[] = ['hat', 'top', 'bottom', 'rightHand', 'leftHand'];
    for (const slot of slots) {
      expect(SHOP_SLOT_META[slot].label.length).toBeGreaterThan(0);
      const slotItems = SHOP_ITEMS.filter((item) => item.slot === slot);
      expect(slotItems.length).toBeGreaterThanOrEqual(7);
      expect(ids.has(DEFAULT_EQUIPMENT[slot])).toBe(true);
    }

    for (const defaultId of DEFAULT_OWNED_ITEMS) {
      expect(ids.has(defaultId)).toBe(true);
    }
  });
});

describe('하위 호환 헬퍼 (코인·장착·보유)', () => {
  it('초기 학생은 기본 30코인과 기본 장비/보유 목록을 가지며 기존 student.hat과 호환된다', () => {
    const legacy = createStudent({ hat: 'wizard' });
    expect(getStudentCoins(legacy)).toBe(30);
    expect(getStudentEquipment(legacy).hat).toBe('hat-wizard');
    expect(getStudentOwnedItems(legacy)).toContain('hat-wizard');
    expect(getStudentOwnedItems(legacy)).toContain('top-hoodie');
  });
});

describe('calculateCoinRewards & applyCoinRewardsToStudents', () => {
  it('점수에 따라 차등 코인을 지급하고 1/2/3등 순위 보너스를 정확히 계산한다', () => {
    const rewards = calculateCoinRewards({ s1: 120, s2: 80, s3: 40 });

    // s1: 15 + 30 + 25 = 70 (1등)
    expect(rewards.s1).toEqual({ coins: 70, rank: 1 });
    // s2: 15 + 20 + 15 = 50 (2등)
    expect(rewards.s2).toEqual({ coins: 50, rank: 2 });
    // s3: 15 + 10 + 10 = 35 (3등)
    expect(rewards.s3).toEqual({ coins: 35, rank: 3 });

    const students = [
      createStudent({ id: 's1', coins: 30 }),
      createStudent({ id: 's2', coins: 10 }),
      createStudent({ id: 's3' }), // 기본 30
    ];
    const updated = applyCoinRewardsToStudents(students, rewards);
    expect(updated.map((s) => s.coins)).toEqual([100, 60, 65]);
  });

  it('동점(공동 1등, 공동 2등, 모두 0점)과 고득점 상한선(점수 비례 최대 60)을 정확히 처리한다', () => {
    // 공동 1등 2명 + 3등 1명
    const tiedTop = calculateCoinRewards({ s1: 100, s2: 100, s3: 20 });
    expect(tiedTop.s1).toEqual({ coins: 65, rank: 1 }); // 15 + 25 + 25
    expect(tiedTop.s2).toEqual({ coins: 65, rank: 1 });
    expect(tiedTop.s3).toEqual({ coins: 30, rank: 3 }); // 15 + 5 + 10

    // 모두 0점 → 공동 1등
    const allZero = calculateCoinRewards({ s1: 0, s2: 0, s3: 0 });
    expect(allZero.s1).toEqual({ coins: 40, rank: 1 });
    expect(allZero.s2).toEqual({ coins: 40, rank: 1 });
    expect(allZero.s3).toEqual({ coins: 40, rank: 1 });

    // 초고득점 1000점 → 점수 비례 상한 60 적용 (15 + 60 + 25 = 100)
    const high = calculateCoinRewards({ s1: 1000, s2: 0, s3: 0 });
    expect(high.s1).toEqual({ coins: 100, rank: 1 });
  });
});

describe('purchaseShopItem & equipShopItem', () => {
  it('코인이 충분하면 구매와 동시에 코인 차감·보유 추가·자동 장착(hat 동기화 포함)된다', () => {
    const student = createStudent({ coins: 300 });
    const res = purchaseShopItem(student, 'hat-dino'); // 190원

    expect(res.ok).toBe(true);
    expect(res.student.coins).toBe(110);
    expect(res.student.ownedItemIds).toContain('hat-dino');
    expect(res.student.equipment?.hat).toBe('hat-dino');
    expect(res.student.hat).toBe('dino');

    // 중복 구매 차단
    const dup = purchaseShopItem(res.student, 'hat-dino');
    expect(dup.ok).toBe(false);
    expect(dup.student.coins).toBe(110);
  });

  it('코인이 부족하거나 존재하지 않는 아이템은 구매가 차단된다', () => {
    const poor = createStudent({ coins: 15 });
    const tooExpensive = purchaseShopItem(poor, 'hat-crown'); // 130원
    expect(tooExpensive.ok).toBe(false);
    expect(tooExpensive.student.coins).toBe(15);

    const unknown = purchaseShopItem(poor, 'non-existent-item');
    expect(unknown.ok).toBe(false);
  });

  it('보유한 아이템만 장착 가능하며 미보유 아이템 장착은 차단된다', () => {
    const student = createStudent({
      coins: 200,
      ownedItemIds: [...DEFAULT_OWNED_ITEMS, 'hat-crown', 'rh-sword-gold'],
    });

    // 미보유 아이템 차단
    const fail = equipShopItem(student, 'top-knight');
    expect(fail.ok).toBe(false);

    // 보유 중인 왕관 + 황금 검 장착 및 hat 필드 동기화
    const eqHat = equipShopItem(student, 'hat-crown');
    expect(eqHat.ok).toBe(true);
    expect(eqHat.student.equipment?.hat).toBe('hat-crown');
    expect(eqHat.student.hat).toBe('crown');

    const eqSword = equipShopItem(eqHat.student, 'rh-sword-gold');
    expect(eqSword.ok).toBe(true);
    expect(eqSword.student.equipment?.rightHand).toBe('rh-sword-gold');
  });
});
