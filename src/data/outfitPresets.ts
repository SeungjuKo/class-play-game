import {
  DEFAULT_EQUIPMENT,
  getShopItemById,
  getStudentOwnedItems,
} from '../domain/shopCatalog';
import type { AvatarEquipment, ShopSlot, StudentProfile } from '../domain/types';

export type OutfitPresetIndex = 0 | 1 | 2;

export interface OutfitPresetSlot {
  label: string;
  equipment: AvatarEquipment;
  updatedAt: number;
}

export type OutfitPresetTuple = [
  OutfitPresetSlot | null,
  OutfitPresetSlot | null,
  OutfitPresetSlot | null,
];

const STORAGE_PREFIX = 'wonchon.outfitPresets.v1.';
const SLOTS: readonly ShopSlot[] = ['hat', 'face', 'top', 'bottom', 'rightHand', 'leftHand'];
const DEFAULT_LABELS: readonly [string, string, string] = ['코디 1', '코디 2', '코디 3'];

function normalizePresetEquipment(raw: unknown): AvatarEquipment | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<Record<ShopSlot, unknown>>;
  const pick = (slot: ShopSlot): string => {
    const val = obj[slot];
    if (typeof val === 'string') {
      const item = getShopItemById(val);
      if (item && item.slot === slot) {
        return val;
      }
    }
    return DEFAULT_EQUIPMENT[slot];
  };

  return {
    hat: pick('hat'),
    face: pick('face'),
    top: pick('top'),
    bottom: pick('bottom'),
    rightHand: pick('rightHand'),
    leftHand: pick('leftHand'),
  };
}

export function loadOutfitPresets(studentId: string): OutfitPresetTuple {
  const empty: OutfitPresetTuple = [null, null, null];
  if (typeof window === 'undefined' || !studentId) return empty;

  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${studentId}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return empty;

    const result: OutfitPresetTuple = [null, null, null];
    ([0, 1, 2] as const).forEach((idx) => {
      const entry = parsed[idx];
      if (!entry || typeof entry !== 'object') return;
      const eq = normalizePresetEquipment((entry as { equipment?: unknown }).equipment);
      if (!eq) return;
      const rawLabel = (entry as { label?: unknown }).label;
      const label =
        typeof rawLabel === 'string' && rawLabel.trim().length > 0
          ? rawLabel.trim().slice(0, 12)
          : DEFAULT_LABELS[idx];
      const rawTs = (entry as { updatedAt?: unknown }).updatedAt;
      result[idx] = {
        label,
        equipment: eq,
        updatedAt: typeof rawTs === 'number' && Number.isFinite(rawTs) ? rawTs : 0,
      };
    });
    return result;
  } catch {
    return empty;
  }
}

function persistOutfitPresets(studentId: string, presets: OutfitPresetTuple): void {
  if (typeof window === 'undefined' || !studentId) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${studentId}`, JSON.stringify(presets));
  } catch {
    // 스토리지 접근 실패 무시
  }
}

export function saveOutfitPreset(
  studentId: string,
  index: OutfitPresetIndex,
  equipment: AvatarEquipment,
  customLabel?: string,
): OutfitPresetTuple {
  const current = loadOutfitPresets(studentId);
  const normalized = normalizePresetEquipment(equipment) ?? { ...DEFAULT_EQUIPMENT };
  const label =
    typeof customLabel === 'string' && customLabel.trim().length > 0
      ? customLabel.trim().slice(0, 12)
      : DEFAULT_LABELS[index];

  const next: OutfitPresetTuple = [...current] as OutfitPresetTuple;
  next[index] = {
    label,
    equipment: normalized,
    updatedAt: Date.now(),
  };
  persistOutfitPresets(studentId, next);
  return next;
}

export function clearOutfitPreset(
  studentId: string,
  index: OutfitPresetIndex,
): OutfitPresetTuple {
  const current = loadOutfitPresets(studentId);
  const next: OutfitPresetTuple = [...current] as OutfitPresetTuple;
  next[index] = null;
  persistOutfitPresets(studentId, next);
  return next;
}

/**
 * 저장된 프리셋을 현재 학생의 실제 보유 아이템 목록과 대조하여,
 * 보유 중인 파츠만 안전하게 반환하고 미보유 파츠는 기본 장비로 대체한다.
 */
export function resolveOwnedPresetEquipment(
  student: StudentProfile,
  presetEquipment: AvatarEquipment,
): { equipment: AvatarEquipment; appliedItemIds: string[] } {
  const ownedSet = new Set(getStudentOwnedItems(student));
  const resolved: AvatarEquipment = { ...DEFAULT_EQUIPMENT };
  const appliedItemIds: string[] = [];

  for (const slot of SLOTS) {
    const desiredId = presetEquipment[slot] ?? DEFAULT_EQUIPMENT[slot];
    const safeId = ownedSet.has(desiredId) ? desiredId : DEFAULT_EQUIPMENT[slot];
    resolved[slot] = safeId;
    appliedItemIds.push(safeId);
  }

  return { equipment: resolved, appliedItemIds };
}
