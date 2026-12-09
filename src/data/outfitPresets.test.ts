import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_EQUIPMENT, DEFAULT_OWNED_ITEMS } from '../domain/shopCatalog';
import type { StudentProfile } from '../domain/types';
import {
  clearOutfitPreset,
  loadOutfitPresets,
  resolveOwnedPresetEquipment,
  saveOutfitPreset,
} from './outfitPresets';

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

describe('outfitPresets 나만의 코디 3벌 슬롯', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: createMemoryStorage() },
      configurable: true,
      writable: true,
    });
  });

  it('학생별로 3개 슬롯에 6슬롯 코디를 저장·불러오기·삭제할 수 있다', () => {
    expect(loadOutfitPresets('s1')).toEqual([null, null, null]);

    const eq1 = {
      ...DEFAULT_EQUIPMENT,
      hat: 'hat-ribbon',
      face: 'face-blush-peach',
      top: 'top-pastel-knit',
    };
    const afterSave = saveOutfitPreset('s1', 1, eq1);
    expect(afterSave[0]).toBeNull();
    expect(afterSave[1]?.label).toBe('코디 2');
    expect(afterSave[1]?.equipment.hat).toBe('hat-ribbon');
    expect(afterSave[1]?.equipment.face).toBe('face-blush-peach');

    // 다른 학생 슬롯과 격리됨
    expect(loadOutfitPresets('s2')).toEqual([null, null, null]);

    const afterClear = clearOutfitPreset('s1', 1);
    expect(afterClear[1]).toBeNull();
  });

  it('미보유 아이템이 섞인 프리셋은 보유 아이템만 적용하고 나머지는 기본값으로 폴백한다', () => {
    const student: StudentProfile = {
      id: 's1',
      name: '민수',
      photoDataUrl: null,
      shirtColor: '#2563EB',
      ownedItemIds: [...DEFAULT_OWNED_ITEMS, 'hat-ribbon', 'face-blush-peach'],
    };

    const { equipment } = resolveOwnedPresetEquipment(student, {
      hat: 'hat-ribbon', // 보유
      face: 'face-blush-peach', // 보유
      top: 'top-knight', // 미보유 -> top-hoodie 폴백
      bottom: 'bottom-shorts',
      rightHand: 'rh-sword-gold', // 미보유 -> rh-none 폴백
      leftHand: 'lh-none',
    });

    expect(equipment.hat).toBe('hat-ribbon');
    expect(equipment.face).toBe('face-blush-peach');
    expect(equipment.top).toBe(DEFAULT_EQUIPMENT.top);
    expect(equipment.rightHand).toBe(DEFAULT_EQUIPMENT.rightHand);
  });
});
