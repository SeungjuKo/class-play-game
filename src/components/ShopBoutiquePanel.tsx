import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Crown,
  DoorOpen,
  Eye,
  Footprints,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Shirt,
  ShoppingBag,
  Smile,
  Sparkles,
  Star,
  Sword,
  X,
} from 'lucide-react';
import {
  clearOutfitPreset,
  loadOutfitPresets,
  resolveOwnedPresetEquipment,
  saveOutfitPreset,
  type OutfitPresetIndex,
  type OutfitPresetTuple,
} from '../data/outfitPresets';
import {
  DEFAULT_EQUIPMENT,
  getShopItemById,
  getStudentCoins,
  getStudentEquipment,
  getStudentOwnedItems,
  SHOP_ITEMS,
  SHOP_SLOT_META,
} from '../domain/shopCatalog';
import { playSoundEffect } from '../domain/sound';
import type {
  AvatarEquipment,
  ShopItem,
  ShopSlot,
  StudentProfile,
} from '../domain/types';
import { Avatar3DViewer } from './Avatar3DViewer';
import { ConfettiBurst } from './ConfettiBurst';
import { CoinSvg, ShopItemPreviewSvg } from './ShopItemArt';

interface ShopBoutiquePanelProps {
  student: StudentProfile;
  onBuy: (itemId: string) => void;
  onEquip: (itemId: string) => void;
  compact?: boolean;
}

const SLOTS_ORDER: ShopSlot[] = ['hat', 'face', 'top', 'bottom', 'rightHand', 'leftHand'];

function SlotCategoryIcon({ slot, className = 'h-5 w-5' }: { slot: ShopSlot; className?: string }) {
  switch (slot) {
    case 'hat':
      return <Crown className={className} aria-hidden="true" />;
    case 'face':
      return <Smile className={className} aria-hidden="true" />;
    case 'top':
      return <Shirt className={className} aria-hidden="true" />;
    case 'bottom':
      return <Footprints className={className} aria-hidden="true" />;
    case 'rightHand':
      return <Sword className={className} aria-hidden="true" />;
    case 'leftHand':
      return <Shield className={className} aria-hidden="true" />;
  }
}

const RARITY_VISUAL: Record<
  ShopItem['rarity'],
  { stars: number; border: string; glow: string; badgeBg: string }
> = {
  basic: {
    stars: 1,
    border: 'border-[#CBD5E1]',
    glow: 'radial-gradient(circle, rgba(226,232,240,0.8) 0%, transparent 72%)',
    badgeBg: 'bg-[#F1F5F9]',
  },
  cute: {
    stars: 2,
    border: 'border-[#38BDF8]',
    glow: 'radial-gradient(circle, rgba(186,230,253,0.9) 0%, transparent 72%)',
    badgeBg: 'bg-[#E0F2FE]',
  },
  hero: {
    stars: 3,
    border: 'border-[#A855F7]',
    glow: 'radial-gradient(circle, rgba(233,213,255,0.92) 0%, transparent 72%)',
    badgeBg: 'bg-[#F3E8FF]',
  },
  legend: {
    stars: 4,
    border: 'border-[#F59E0B]',
    glow: 'radial-gradient(circle, rgba(254,240,138,0.95) 0%, rgba(251,146,60,0.22) 52%, transparent 74%)',
    badgeBg: 'bg-[#FEF3C7]',
  },
};

function chunkItems<T>(items: T[], perRow: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += perRow) {
    rows.push(items.slice(i, i + perRow));
  }
  return rows;
}

/**
 * 아바타 꾸미기 패널 ('상점' & '내 옷장' 2단 모드 분리)
 * - 좌측: 3D 피팅룸 (중복 코인·긴 안내 제거, 360° 뱃지 + 대형 5슬롯 장비창 원터치 해제 + 파티클)
 * - 우측: '상점'(미리보기·구매) / '내 옷장'(보유 아이템 즉시 착탈 + 랜덤 코디)
 */
export function ShopBoutiquePanel({
  student,
  onBuy,
  onEquip,
  compact = false,
}: ShopBoutiquePanelProps) {
  const [panelMode, setPanelMode] = useState<'shop' | 'wardrobe'>('shop');
  const [activeSlot, setActiveSlot] = useState<ShopSlot>('hat');
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [jumpTrigger, setJumpTrigger] = useState<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [outfitPresets, setOutfitPresets] = useState<OutfitPresetTuple>(() =>
    loadOutfitPresets(student.id),
  );
  const [pendingEquip, setPendingEquip] = useState<{
    studentId: string;
    items: string[];
  }>({ studentId: student.id, items: [] });
  const inFlightEquipIdRef = useRef<string | null>(null);

  useEffect(() => {
    setPreviewItemId(null);
    setOutfitPresets(loadOutfitPresets(student.id));
    inFlightEquipIdRef.current = null;
    setPendingEquip({ studentId: student.id, items: [] });
  }, [student.id]);

  const coins = getStudentCoins(student);
  const ownedSet = useMemo(() => new Set(getStudentOwnedItems(student)), [student]);
  const equipped = useMemo(() => getStudentEquipment(student), [student]);

  // 부모 onEquip 클로저 덮어쓰기 & 학생 전환 레이스 방지: studentId 일치 검증 + 1.5초 타임아웃 폴백
  useEffect(() => {
    if (pendingEquip.studentId !== student.id || pendingEquip.items.length === 0) {
      inFlightEquipIdRef.current = null;
      return;
    }

    const nextItemId = pendingEquip.items[0];
    const itemMeta = getShopItemById(nextItemId);
    if (!itemMeta) {
      inFlightEquipIdRef.current = null;
      setPendingEquip((prev) =>
        prev.studentId === student.id ? { ...prev, items: prev.items.slice(1) } : prev,
      );
      return;
    }

    const defaultForSlot = DEFAULT_EQUIPMENT[itemMeta.slot] ?? '';
    const isOwnedOrDefault =
      nextItemId === defaultForSlot || ownedSet.has(nextItemId);
    const currentForSlot = equipped[itemMeta.slot] ?? defaultForSlot;

    if (!isOwnedOrDefault || currentForSlot === nextItemId) {
      inFlightEquipIdRef.current = null;
      setPendingEquip((prev) =>
        prev.studentId === student.id ? { ...prev, items: prev.items.slice(1) } : prev,
      );
      return;
    }

    if (inFlightEquipIdRef.current !== nextItemId) {
      inFlightEquipIdRef.current = nextItemId;
      onEquip(nextItemId);
    }

    // 원격 방 상점 패킷 유실 시 영구 정체 방지용 1.5초 폴백 스킵
    const stallTimer = window.setTimeout(() => {
      if (inFlightEquipIdRef.current === nextItemId) {
        inFlightEquipIdRef.current = null;
        setPendingEquip((prev) =>
          prev.studentId === student.id && prev.items[0] === nextItemId
            ? { ...prev, items: prev.items.slice(1) }
            : prev,
        );
      }
    }, 1500);

    return () => {
      window.clearTimeout(stallTimer);
    };
  }, [pendingEquip, student.id, equipped, ownedSet, onEquip]);

  const previewItem = useMemo(
    () => (previewItemId ? getShopItemById(previewItemId) ?? null : null),
    [previewItemId],
  );

  const displayEquipment = useMemo<AvatarEquipment>(() => {
    if (!previewItem) return equipped;
    return {
      ...equipped,
      [previewItem.slot]: previewItem.id,
    };
  }, [equipped, previewItem]);

  // 모드에 따라 아이템 필터/정렬:
  // - 상점: 미보유 아이템 먼저(가격순), 이미 산 아이템은 뒤로 정렬
  // - 내 옷장: 내가 보유한 아이템만 표시
  const displayedItems = useMemo(() => {
    const bySlot = SHOP_ITEMS.filter((item) => item.slot === activeSlot);
    if (panelMode === 'wardrobe') {
      return bySlot.filter((item) => ownedSet.has(item.id));
    }
    return [...bySlot].sort((a, b) => {
      const aOwned = ownedSet.has(a.id) ? 1 : 0;
      const bOwned = ownedSet.has(b.id) ? 1 : 0;
      if (aOwned !== bOwned) return aOwned - bOwned;
      return a.price - b.price;
    });
  }, [activeSlot, panelMode, ownedSet]);

  const shelfRows = useMemo(
    () => chunkItems(displayedItems, compact ? 2 : 3),
    [displayedItems, compact],
  );

  const handleSelectPreview = (item: ShopItem) => {
    setPreviewItemId(item.id);
    playSoundEffect('pop', false);
  };

  const handleBuyItem = (item: ShopItem) => {
    if (coins < item.price) return;
    inFlightEquipIdRef.current = null;
    setPendingEquip({ studentId: student.id, items: [] });
    onBuy(item.id);
    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('boost', false);
  };

  const handleEquipItem = (item: ShopItem) => {
    inFlightEquipIdRef.current = null;
    setPendingEquip({ studentId: student.id, items: [] });
    onEquip(item.id);
    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('pop', false);
  };

  const handleUnequipSlot = (slot: ShopSlot) => {
    const defaultId = DEFAULT_EQUIPMENT[slot] ?? '';
    if (!defaultId || (equipped[slot] ?? defaultId) === defaultId) return;
    inFlightEquipIdRef.current = null;
    setPendingEquip({ studentId: student.id, items: [] });
    onEquip(defaultId);
    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('pop', false);
  };

  const handleSavePresetSlot = (index: OutfitPresetIndex) => {
    inFlightEquipIdRef.current = null;
    setPendingEquip({ studentId: student.id, items: [] });
    const next = saveOutfitPreset(student.id, index, equipped, `코디 ${index + 1}`);
    setOutfitPresets(next);
    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('boost', false);
  };

  const handleClearPresetSlot = (index: OutfitPresetIndex) => {
    const next = clearOutfitPreset(student.id, index);
    setOutfitPresets(next);
    playSoundEffect('pop', false);
  };

  const handleApplyPresetSlot = (index: OutfitPresetIndex) => {
    const preset = outfitPresets[index];
    if (!preset) return;
    const { equipment: targetEquipment } = resolveOwnedPresetEquipment(
      student,
      preset.equipment,
    );
    const diffItemIds: string[] = [];
    for (const slot of SLOTS_ORDER) {
      const defaultId = DEFAULT_EQUIPMENT[slot] ?? '';
      const desiredId = targetEquipment[slot] ?? defaultId;
      const currentId = equipped[slot] ?? defaultId;
      if (desiredId && currentId !== desiredId) {
        diffItemIds.push(desiredId);
      }
    }

    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('boost', false);

    inFlightEquipIdRef.current = null;
    setPendingEquip({ studentId: student.id, items: diffItemIds });
  };

  const isPreviewUnowned =
    previewItem !== null && !ownedSet.has(previewItem.id);

  /** 대형 6슬롯 입체 장난감 착장 소켓 (착용 중이면 노랑/하늘 빛나는 테두리 + 원터치 해제) */
  const renderPaperDollSlot = (slot: ShopSlot) => {
    const defaultId = DEFAULT_EQUIPMENT[slot] ?? '';
    const equippedId = equipped[slot] ?? defaultId;
    const item = getShopItemById(equippedId);
    const isDefault = equippedId === defaultId;
    const isActiveTab = activeSlot === slot;

    return (
      <div
        className={`relative flex flex-col items-center rounded-[20px] border-[3px] p-2 transition-all ${
          isActiveTab
            ? 'border-[#0284C7] bg-[#E0F2FE] shadow-[0_5px_0_#1e293b] ring-2 ring-[#38BDF8]'
            : !isDefault
              ? 'border-[#1e293b] bg-[#FFFBEB] shadow-[0_5px_0_#1e293b] ring-2 ring-[#FACC15]'
              : 'border-[#1e293b]/70 bg-white/95 shadow-[0_4px_0_rgba(30,41,59,0.28)] hover:border-[#1e293b]'
        }`}
      >
        {!isDefault && (
          <span
            className="pointer-events-none absolute -top-2 -right-2 z-20 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#1e293b] bg-[#FB7185] text-white shadow-[0_2px_0_#1e293b]"
            aria-hidden="true"
          >
            <X className="h-3.5 w-3.5 stroke-[3]" />
          </span>
        )}

        <button
          type="button"
          onClick={() => {
            if (!isDefault) {
              handleUnequipSlot(slot);
            } else {
              playSoundEffect('pop', false);
              setActiveSlot(slot);
            }
          }}
          title={
            !isDefault
              ? `${item?.name ?? SHOP_SLOT_META[slot].shortLabel} 터치해서 벗기`
              : `${SHOP_SLOT_META[slot].shortLabel} 고르기`
          }
          className="flex w-full flex-col items-center gap-1 text-center"
        >
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
              !isDefault
                ? 'bg-[#FEF08A] text-[#92400E]'
                : 'bg-[#F1F5F9] text-[#475569]'
            }`}
          >
            {SHOP_SLOT_META[slot].shortLabel}
          </span>
          <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-white/90 shadow-[inset_0_2px_0_rgba(15,23,42,0.06)]">
            {isDefault ? (
              <SlotCategoryIcon slot={slot} className="h-8 w-8 text-[#94A3B8]" />
            ) : (
              <ShopItemPreviewSvg
                itemId={equippedId}
                shirtColor={student.shirtColor}
                size={56}
              />
            )}
          </div>
        </button>
      </div>
    );
  };

  return (
    <div
      className={`grid grid-cols-1 gap-5 ${
        compact
          ? 'lg:grid-cols-[330px_1fr]'
          : 'lg:grid-cols-[380px_1fr] lg:items-start'
      }`}
    >
      {/* ======================== 왼쪽: 3D 피팅룸 + 마네킹 캐릭터 착장 보드 ======================== */}
      <aside className="toy-block relative flex flex-col gap-3 bg-white p-4 lg:sticky lg:top-4">
        <ConfettiBurst triggerKey={burstKey} />

        {/* 미리보기 중 배지 */}
        {previewItem && (
          <div className="animate-pop-in flex items-center justify-between gap-2 rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF08A] px-3 py-2 text-xs font-extrabold text-[#1e293b] shadow-[0_3px_0_#1e293b]">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">미리 입어보는 중: {previewItem.name}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                playSoundEffect('pop', false);
                setPreviewItemId(null);
              }}
              className="inline-flex shrink-0 items-center gap-1 underline"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>벗기</span>
            </button>
          </div>
        )}

        {/* Three.js 3D 풀바디 아바타 뷰어 */}
        <Avatar3DViewer
          student={student}
          equipment={displayEquipment}
          jumpTrigger={jumpTrigger}
          height={compact ? 290 : 340}
        />

        {/* 미리보기 중인 상품 바로 사기 / 입기 */}
        {previewItem && (
          <div className="flex gap-2">
            {isPreviewUnowned ? (
              <button
                type="button"
                disabled={coins < previewItem.price}
                onClick={() => handleBuyItem(previewItem)}
                className="toy-btn toy-btn-accent inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 px-3 text-sm font-bold text-white disabled:opacity-45"
              >
                <CoinSvg size={16} />
                <span className="tabular-nums">
                  {coins >= previewItem.price
                    ? `${previewItem.price} 바로 사기!`
                    : `${previewItem.price - coins} 코인 부족`}
                </span>
              </button>
            ) : equipped[previewItem.slot] !== previewItem.id ? (
              <button
                type="button"
                onClick={() => handleEquipItem(previewItem)}
                className="toy-btn toy-btn-cocoa min-h-[48px] flex-1 px-3 text-sm font-bold text-white"
              >
                바로 입기!
              </button>
            ) : null}
          </div>
        )}

        {/* 로그인 화면과 동일한 순백색+굵은 남색 외곽선 이름표 + 신나게 점프 */}
        <div className="flex items-center justify-between gap-2 px-1">
          <span
            className="font-jua leading-none tracking-wide text-white"
            style={{
              fontSize: 'clamp(26px, 2.6vw, 34px)',
              paintOrder: 'stroke fill',
              WebkitTextStroke: '5px #1e293b',
              textShadow: '0 4px 0 #1e293b',
            }}
          >
            {student.name}
          </span>
          <button
            type="button"
            onClick={() => {
              setJumpTrigger((n) => n + 1);
              playSoundEffect('pop', false);
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-gradient-to-b from-[#FDE047] to-[#FACC15] px-4 text-sm font-bold text-[#1e293b]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>점프!</span>
          </button>
        </div>

        {/* 캐릭터 착장 보드 (귀여운 2등신 실루엣 + 5슬롯 입체 소켓) */}
        <div className="rounded-[22px] border-[3px] border-[#1e293b] bg-gradient-to-b from-[#E0F2FE] via-[#F0F9FF] to-[#E0F2FE] p-3 shadow-[inset_0_3px_0_rgba(255,255,255,0.85)]">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="rounded-full border-2 border-[#1e293b] bg-white px-2.5 py-0.5 text-xs font-extrabold text-[#1e293b]">
              내 착장 보드
            </span>
            <span className="text-[11px] font-bold text-[#0369A1]">
              눌러서 바로 벗기!
            </span>
          </div>
          <div className="relative mx-auto max-w-[310px] py-1">
            {/* 귀여운 2등신 캐릭터 실루엣 SVG */}
            <svg
              viewBox="0 0 220 240"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
              aria-hidden="true"
            >
              <circle cx="110" cy="48" r="32" fill="#7DD3FC" stroke="#0284C7" strokeWidth="3.5" />
              <rect x="74" y="84" width="72" height="72" rx="26" fill="#7DD3FC" stroke="#0284C7" strokeWidth="3.5" />
              <path d="M74 98 L36 122 L46 138 L76 118 Z" fill="#7DD3FC" stroke="#0284C7" strokeWidth="3.5" strokeLinejoin="round" />
              <path d="M146 98 L184 122 L174 138 L144 118 Z" fill="#7DD3FC" stroke="#0284C7" strokeWidth="3.5" strokeLinejoin="round" />
              <rect x="80" y="156" width="24" height="58" rx="12" fill="#7DD3FC" stroke="#0284C7" strokeWidth="3.5" />
              <rect x="116" y="156" width="24" height="58" rx="12" fill="#7DD3FC" stroke="#0284C7" strokeWidth="3.5" />
            </svg>

            <div className="relative z-10 grid grid-cols-3 items-center gap-2.5">
              {renderPaperDollSlot('hat')}
              <div />
              {renderPaperDollSlot('face')}

              {renderPaperDollSlot('leftHand')}
              {renderPaperDollSlot('top')}
              {renderPaperDollSlot('rightHand')}

              <div />
              {renderPaperDollSlot('bottom')}
              <div />
            </div>
          </div>

          {/* 나만의 코디 1 · 2 · 3 저장 & 원터치 변신 슬롯 */}
          <div className="mt-3 border-t-[2.5px] border-dashed border-[#7DD3FC] pt-3">
            <div className="mb-2 flex items-center justify-between gap-1 px-0.5">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1e293b]">
                <Bookmark className="h-3.5 w-3.5 fill-[#FACC15] text-[#1e293b]" aria-hidden="true" />
                <span>나만의 코디 1 · 2 · 3</span>
              </span>
              <span className="text-[11px] font-bold text-[#0369A1]">
                한 번에 갈아입기
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {([0, 1, 2] as const).map((presetIdx) => {
                const slotNum = presetIdx + 1;
                const preset = outfitPresets[presetIdx];

                if (!preset) {
                  return (
                    <div
                      key={presetIdx}
                      className="flex items-center justify-between gap-2 rounded-2xl border-[2.5px] border-dashed border-[#38BDF8] bg-white/90 px-2.5 py-1.5"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tabular-nums text-[#475569]">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#1e293b] bg-[#E0F2FE] text-[11px] font-black text-[#1e293b]">
                          {slotNum}
                        </span>
                        <span>코디 {slotNum}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => handleSavePresetSlot(presetIdx)}
                        className="toy-block-hud inline-flex min-h-[36px] items-center justify-center gap-1 bg-gradient-to-b from-[#FEF08A] to-[#FACC15] px-3 text-xs font-extrabold text-[#1e293b] hover:brightness-105"
                      >
                        <Plus className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                        <span>저장</span>
                      </button>
                    </div>
                  );
                }

                const { equipment: resolvedEq } = resolveOwnedPresetEquipment(
                  student,
                  preset.equipment,
                );
                const isWearingPreset =
                  (pendingEquip.studentId !== student.id ||
                    pendingEquip.items.length === 0) &&
                  SLOTS_ORDER.every(
                    (s) =>
                      (equipped[s] ?? DEFAULT_EQUIPMENT[s]) ===
                      (resolvedEq[s] ?? DEFAULT_EQUIPMENT[s]),
                  );

                const previewColors = SLOTS_ORDER.reduce<string[]>((acc, s) => {
                  const id = resolvedEq[s] ?? DEFAULT_EQUIPMENT[s];
                  if (id !== DEFAULT_EQUIPMENT[s]) {
                    const meta = getShopItemById(id);
                    if (meta?.primaryColor && acc.length < 4) {
                      acc.push(meta.primaryColor);
                    }
                  }
                  return acc;
                }, []);
                const dotColors =
                  previewColors.length > 0 ? previewColors : [student.shirtColor];

                return (
                  <div
                    key={presetIdx}
                    className={`flex items-center gap-1.5 rounded-2xl border-[2.5px] border-[#1e293b] p-1.5 shadow-[0_3px_0_#1e293b] transition-colors ${
                      isWearingPreset ? 'bg-[#FEF9C3]' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyPresetSlot(presetIdx)}
                      className={`toy-block-hud flex min-h-[38px] min-w-0 flex-1 items-center justify-between gap-1.5 px-2.5 text-xs font-extrabold ${
                        isWearingPreset
                          ? 'bg-gradient-to-b from-[#34D399] to-[#059669] text-white'
                          : 'bg-gradient-to-b from-[#38BDF8] to-[#0284C7] text-white'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                        {isWearingPreset ? (
                          <Check className="h-3.5 w-3.5 shrink-0 stroke-[3]" aria-hidden="true" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate tabular-nums">
                          {isWearingPreset
                            ? `코디 ${slotNum} 착용 중`
                            : `코디 ${slotNum} 입기`}
                        </span>
                      </span>

                      <span className="inline-flex shrink-0 items-center -space-x-1" aria-hidden="true">
                        {dotColors.map((hex, cIdx) => (
                          <span
                            key={cIdx}
                            className="h-3.5 w-3.5 rounded-full border-[1.5px] border-[#1e293b]"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSavePresetSlot(presetIdx)}
                      title={`현재 착장으로 코디 ${slotNum} 덮어쓰기`}
                      aria-label={`현재 착장으로 코디 ${slotNum} 덮어쓰기`}
                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-xl border-2 border-[#1e293b] bg-[#FEF08A] px-2 text-[11px] font-extrabold text-[#1e293b] shadow-[0_2px_0_#1e293b] transition-transform active:translate-y-0.5 hover:bg-[#FDE047]"
                    >
                      <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>덮어쓰기</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleClearPresetSlot(presetIdx)}
                      title={`코디 ${slotNum} 비우기`}
                      aria-label={`코디 ${slotNum} 비우기`}
                      className="inline-flex h-[38px] w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#1e293b] bg-[#FEE2E2] text-[#DC2626] shadow-[0_2px_0_#1e293b] transition-transform active:translate-y-0.5 hover:bg-[#FECACA]"
                    >
                      <X className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* ======================== 오른쪽: '상점' / '내 옷장' 2단 모드 패널 ======================== */}
      <section className="toy-block flex flex-col overflow-hidden bg-white">
        {/* 1) 최상단 2단 모드 전환 장난감 블록 탭: 상점 | 내 옷장 */}
        <div className="grid grid-cols-2 gap-3 border-b-[4px] border-[#1e293b] bg-[#E0F2FE] p-3">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', false);
              setPanelMode('shop');
            }}
            className={`toy-block-hud flex h-14 items-center justify-center gap-2 text-lg font-bold shadow-[inset_0_3px_0_rgba(255,255,255,0.45)] sm:text-xl ${
              panelMode === 'shop'
                ? 'bg-gradient-to-b from-[#FB7185] to-[#EF4444] text-white'
                : 'bg-white text-[#475569]'
            }`}
          >
            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
            <span>상점</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', false);
              setPanelMode('wardrobe');
              setPreviewItemId(null);
            }}
            className={`toy-block-hud flex h-14 items-center justify-center gap-2 text-lg font-bold shadow-[inset_0_3px_0_rgba(255,255,255,0.45)] sm:text-xl ${
              panelMode === 'wardrobe'
                ? 'bg-gradient-to-b from-[#34D399] to-[#059669] text-white'
                : 'bg-white text-[#475569]'
            }`}
          >
            <DoorOpen className="h-6 w-6" aria-hidden="true" />
            <span>내 옷장 ({ownedSet.size})</span>
          </button>
        </div>

        {/* 2) 모드별 상단 테마 헤더 (상점: '장난감 보물 상점' + 물결 차양막 / 내 옷장: 깔끔한 드레스룸 헤더) */}
        {panelMode === 'shop' ? (
          <div className="relative bg-white">
            <div className="flex items-center justify-center border-b-[3px] border-[#1e293b] bg-gradient-to-r from-[#EF4444] via-[#F97316] to-[#EF4444] px-4 py-2.5 text-white">
              <span
                className="font-jua tracking-wide text-white"
                style={{
                  fontSize: 'clamp(22px, 2.4vw, 28px)',
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '4px #1e293b',
                  textShadow: '0 3px 0 #1e293b',
                }}
              >
                장난감 보물 상점
              </span>
            </div>
            {/* 도톰한 입체 물결(Scalloped) 3D 천막 + 하단 그림자 */}
            <svg
              viewBox="0 0 800 54"
              preserveAspectRatio="none"
              className="block h-10 w-full drop-shadow-[0_5px_0_rgba(30,41,59,0.2)] sm:h-12"
              aria-hidden="true"
            >
              {Array.from({ length: 10 }).map((_, idx) => {
                const x = idx * 80;
                return (
                  <g key={idx}>
                    <path
                      d={`M${x} 0 H${x + 80} V28 A40 24 0 0 1 ${x} 28 Z`}
                      fill={idx % 2 === 0 ? '#EF4444' : '#FFFFFF'}
                      stroke="#1e293b"
                      strokeWidth="3"
                    />
                    <path
                      d={`M${x + 6} 6 H${x + 74} V16 H${x + 6} Z`}
                      fill={idx % 2 === 0 ? '#FCA5A5' : '#F1F5F9'}
                      opacity="0.45"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="relative flex items-center justify-center gap-2.5 border-b-[4px] border-[#1e293b] bg-gradient-to-r from-[#A7F3D0] via-[#D1FAE5] to-[#A7F3D0] px-4 py-3.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-[#1e293b] bg-[#FACC15] shadow-[0_3px_0_#1e293b]">
              <DoorOpen className="h-5 w-5 text-[#1e293b]" aria-hidden="true" />
            </span>
            <p
              className="font-jua tracking-wide text-white"
              style={{
                fontSize: 'clamp(22px, 2.4vw, 28px)',
                paintOrder: 'stroke fill',
                WebkitTextStroke: '4px #1e293b',
                textShadow: '0 3px 0 #1e293b',
              }}
            >
              내 드레스룸 옷장
            </p>
          </div>
        )}

        {/* 3) 선명한 원색 장난감 블록 6개 카테고리 탭 (모바일 3x2 대칭 · 태블릿/PC 6x1 한 줄) */}
        <div className="border-b-[3px] border-[#1e293b] bg-[#F8FAFC] px-3 py-3">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {SLOTS_ORDER.map((slot, idx) => {
              const active = activeSlot === slot;
              const activeColors = [
                'from-[#FDE047] to-[#F59E0B] text-[#1e293b]',
                'from-[#F472B6] to-[#DB2777] text-white',
                'from-[#38BDF8] to-[#0284C7] text-white',
                'from-[#4ADE80] to-[#16A34A] text-white',
                'from-[#FB923C] to-[#EA580C] text-white',
                'from-[#C084FC] to-[#7C3AED] text-white',
              ];
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    playSoundEffect('pop', false);
                    setActiveSlot(slot);
                  }}
                  className={`toy-block-hud flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-bold shadow-[inset_0_3px_0_rgba(255,255,255,0.45)] sm:flex-row sm:gap-1.5 sm:text-sm ${
                    active
                      ? `bg-gradient-to-b ${activeColors[idx % activeColors.length]}`
                      : 'bg-white text-[#334155] hover:bg-[#E0F2FE]'
                  }`}
                >
                  <SlotCategoryIcon slot={slot} className="h-5 w-5 shrink-0" />
                  <span>{SHOP_SLOT_META[slot].shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4) 스크롤 가능한 입체 선반(상점) / 옷걸이 봉(내 옷장) 목록 */}
        <div
          className={`space-y-7 p-4 pb-10 sm:p-5 sm:pb-12 ${
            panelMode === 'wardrobe'
              ? 'bg-gradient-to-b from-[#ECFDF5] to-[#D1FAE5]'
              : 'bg-gradient-to-b from-[#FFFFFF] to-[#F0F9FF]'
          }`}
        >
          {shelfRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border-[3px] border-dashed border-[#94A3B8] bg-white/90 py-14 text-center">
              <p className="text-lg font-bold text-[#475569]">
                아직 이 칸에 가진 아이템이 없어요!
              </p>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('pop', false);
                  setPanelMode('shop');
                }}
                className="toy-block-hud mt-2 bg-[#FACC15] px-5 py-2 text-base font-bold text-[#1e293b]"
              >
                상점 구경하기!
              </button>
            </div>
          ) : (
            shelfRows.map((row, rowIdx) => (
              <div key={rowIdx} className="flex flex-col">
                {/* 내 옷장 모드: 상단 가로 은색/우드 옷걸이 봉(Clothes Rod) */}
                {panelMode === 'wardrobe' && (
                  <div className="relative mb-1 flex items-center" aria-hidden="true">
                    <span className="h-5 w-3 rounded-l-md border-[2.5px] border-[#1e293b] bg-[#D97706]" />
                    <div className="h-3.5 flex-1 border-y-[2.5px] border-[#1e293b] bg-gradient-to-b from-[#F8FAFC] via-[#CBD5E1] to-[#94A3B8] shadow-[0_3px_0_rgba(30,41,59,0.2)]" />
                    <span className="h-5 w-3 rounded-r-md border-[2.5px] border-[#1e293b] bg-[#D97706]" />
                  </div>
                )}

                <div
                  className={`grid gap-3.5 px-1 pb-2 ${
                    compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {row.map((item) => {
                    const isEquipped = equipped[item.slot] === item.id;
                    const isOwned = ownedSet.has(item.id);
                    const isPreviewing = previewItemId === item.id;
                    const canAfford = coins >= item.price;
                    const rv = RARITY_VISUAL[item.rarity];
                    const isDefault = item.id === DEFAULT_EQUIPMENT[item.slot];

                    return (
                      <div key={item.id} className="flex flex-col items-center">
                        {/* 내 옷장 모드: 옷걸이 봉에 대롱대롱 걸린 옷걸이 고리 SVG */}
                        {panelMode === 'wardrobe' && (
                          <svg
                            viewBox="0 0 64 22"
                            className="-mt-1.5 -mb-1 h-5 w-14 shrink-0"
                            aria-hidden="true"
                          >
                            <path
                              d="M32 2 C36 2 37 7 32 9 L32 13 M12 21 L32 12 L52 21"
                              fill="none"
                              stroke="#1e293b"
                              strokeWidth="3.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M12 21 L32 12 L52 21"
                              fill="none"
                              stroke="#F59E0B"
                              strokeWidth="1.4"
                              strokeLinecap="round"
                            />
                          </svg>
                        )}

                        <div
                          className={`relative flex w-full flex-1 flex-col justify-between gap-2 rounded-[22px] border-[3px] bg-white p-3 shadow-[0_6px_0_rgba(30,41,59,0.22)] transition-all ${
                            isPreviewing
                              ? 'border-[#F97316] bg-[#FFF7ED] ring-2 ring-[#FDBA74]'
                              : isEquipped
                                ? 'border-[#0284C7] bg-[#F0F9FF] ring-2 ring-[#FACC15]'
                                : 'border-[#1e293b]'
                          }`}
                        >
                          {/* 상점 미리보기 뱃지 / 옷장 입는 중 리본 뱃지 */}
                          {panelMode === 'shop' && isPreviewing && (
                            <span className="animate-pop-in absolute -top-3 left-1/2 z-20 -translate-x-1/2 rounded-full border-2 border-[#1e293b] bg-[#F97316] px-2.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-white shadow-[0_2px_0_#1e293b]">
                              미리 입어보는 중!
                            </span>
                          )}
                          {panelMode === 'wardrobe' && isEquipped && (
                            <span className="animate-pop-in absolute -top-3 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-2.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-[#1e293b] shadow-[0_2px_0_#1e293b]">
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              <span>입는 중!</span>
                            </span>
                          )}

                          {/* 상단 클릭 영역 (상점: 체험 미리보기 / 내 옷장: 원터치 즉시 착탈) */}
                          <button
                            type="button"
                            onClick={() => {
                              if (panelMode === 'wardrobe') {
                                if (isEquipped && !isDefault) {
                                  handleUnequipSlot(item.slot);
                                } else {
                                  handleEquipItem(item);
                                }
                              } else {
                                handleSelectPreview(item);
                              }
                            }}
                            className="flex flex-col items-center gap-1.5 text-center"
                          >
                            {/* 등급 별 아이콘 + 보유 중 뱃지 */}
                            <div className="flex w-full items-center justify-between gap-1">
                              <span
                                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 ${rv.badgeBg}`}
                                aria-label={`등급 별 ${rv.stars}개`}
                              >
                                {Array.from({ length: rv.stars }).map((_, sIdx) => (
                                  <Star
                                    key={sIdx}
                                    className={`h-3.5 w-3.5 ${
                                      item.rarity === 'legend'
                                        ? 'fill-[#F59E0B] text-[#B45309]'
                                        : item.rarity === 'hero'
                                          ? 'fill-[#A855F7] text-[#6B21A8]'
                                          : item.rarity === 'cute'
                                            ? 'fill-[#38BDF8] text-[#0369A1]'
                                            : 'fill-[#94A3B8] text-[#475569]'
                                    }`}
                                    aria-hidden="true"
                                  />
                                ))}
                              </span>

                              {panelMode === 'shop' && isOwned && (
                                <span className="rounded-full border border-[#10B981] bg-[#D1FAE5] px-2 py-0.5 text-[10px] font-extrabold text-[#065F46]">
                                  보유 중
                                </span>
                              )}
                            </div>

                            {/* 2.5배 대형 아이템 비주얼 + 등급별 파스텔 원형 후광 */}
                            <div
                              className="relative my-1 flex h-28 w-full items-center justify-center rounded-2xl sm:h-32"
                              style={{ background: rv.glow }}
                            >
                              <ShopItemPreviewSvg
                                itemId={item.id}
                                shirtColor={student.shirtColor}
                                size={104}
                              />
                            </div>

                            <p className="w-full truncate text-sm font-extrabold text-[#1e293b] sm:text-base">
                              {item.name}
                            </p>
                          </button>

                          {/* 하단 액션 버튼 (상점: 노란 가격표 스티커 / 내 옷장: 입기·벗기) */}
                          {panelMode === 'wardrobe' ? (
                            isEquipped ? (
                              !isDefault ? (
                                <button
                                  type="button"
                                  onClick={() => handleUnequipSlot(item.slot)}
                                  className="toy-block-hud inline-flex h-11 w-full items-center justify-center gap-1 bg-[#FEE2E2] text-sm font-bold text-[#DC2626]"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                  <span>벗기</span>
                                </button>
                              ) : (
                                <div className="inline-flex h-11 w-full items-center justify-center gap-1 rounded-2xl border-2 border-[#CBD5E1] bg-[#F8FAFC] text-xs font-bold text-[#64748B]">
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                  <span>기본 착용</span>
                                </div>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleEquipItem(item)}
                                className="toy-block-hud h-11 w-full bg-gradient-to-b from-[#34D399] to-[#059669] text-sm font-bold text-white"
                              >
                                입기!
                              </button>
                            )
                          ) : isEquipped ? (
                            <div className="inline-flex h-11 w-full items-center justify-center gap-1 rounded-2xl border-2 border-[#10B981] bg-[#D1FAE5] text-sm font-bold text-[#065F46]">
                              <Check className="h-4 w-4" aria-hidden="true" />
                              <span>입는 중!</span>
                            </div>
                          ) : isOwned ? (
                            <button
                              type="button"
                              onClick={() => handleEquipItem(item)}
                              className="toy-block-hud h-11 w-full bg-[#38BDF8] text-sm font-bold text-white"
                            >
                              입기!
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                canAfford ? handleBuyItem(item) : handleSelectPreview(item)
                              }
                              className={`toy-block-hud font-hud inline-flex h-11 w-full items-center justify-center gap-1.5 text-base ${
                                canAfford
                                  ? 'bg-gradient-to-b from-[#FEF08A] to-[#FACC15] text-[#1e293b]'
                                  : 'bg-[#F1F5F9] text-[#64748B]'
                              }`}
                            >
                              <CoinSvg size={18} />
                              <span>{item.price}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 상점 모드: 두툼한 3D 원목 진열대 선반 + 양쪽 나무 받침대 */}
                {panelMode === 'shop' && (
                  <div className="relative" aria-hidden="true">
                    <div className="h-3 w-full rounded-t-lg border-x-[3px] border-t-[3px] border-[#1e293b] bg-[#E6B882]" />
                    <div className="h-4 w-full rounded-b-lg border-[3px] border-[#1e293b] bg-gradient-to-b from-[#C5894B] to-[#9A6332] shadow-[0_5px_0_rgba(30,41,59,0.22)]" />
                    <div className="flex justify-between px-8">
                      <div className="h-3 w-7 rounded-b-md border-x-[3px] border-b-[3px] border-[#1e293b] bg-[#854D27]" />
                      <div className="h-3 w-7 rounded-b-md border-x-[3px] border-b-[3px] border-[#1e293b] bg-[#854D27]" />
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
