import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Dices,
  DoorOpen,
  Eye,
  Footprints,
  RotateCcw,
  Shield,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  Sword,
  X,
} from 'lucide-react';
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
import { NeonNameTag } from './StudentAvatar';

interface ShopBoutiquePanelProps {
  student: StudentProfile;
  onBuy: (itemId: string) => void;
  onEquip: (itemId: string) => void;
  onChangeStatusMessage?: (message: string) => void;
  compact?: boolean;
}

const STATUS_PRESETS = [
  '기분 최고!',
  '오늘 1등 도전!',
  '신나게 놀자!',
  '같이 게임하자!',
];

const SLOTS_ORDER: ShopSlot[] = ['hat', 'top', 'bottom', 'rightHand', 'leftHand'];

function SlotCategoryIcon({ slot, className = 'h-5 w-5' }: { slot: ShopSlot; className?: string }) {
  switch (slot) {
    case 'hat':
      return <Crown className={className} aria-hidden="true" />;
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
  onChangeStatusMessage,
  compact = false,
}: ShopBoutiquePanelProps) {
  const [panelMode, setPanelMode] = useState<'shop' | 'wardrobe'>('shop');
  const [activeSlot, setActiveSlot] = useState<ShopSlot>('hat');
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [jumpTrigger, setJumpTrigger] = useState<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [statusDraft, setStatusDraft] = useState<string>(student.statusMessage ?? '');
  const [statusSavedToast, setStatusSavedToast] = useState<boolean>(false);

  useEffect(() => {
    setPreviewItemId(null);
    setStatusDraft(student.statusMessage ?? '');
  }, [student.id, student.statusMessage]);

  const handleSaveStatusMessage = (nextText?: string) => {
    const cleaned = (nextText ?? statusDraft).trim().slice(0, 22);
    setStatusDraft(cleaned);
    onChangeStatusMessage?.(cleaned);
    playSoundEffect('pop', false);
    setStatusSavedToast(true);
    window.setTimeout(() => setStatusSavedToast(false), 1400);
  };

  const coins = getStudentCoins(student);
  const ownedSet = useMemo(() => new Set(getStudentOwnedItems(student)), [student]);
  const equipped = useMemo(() => getStudentEquipment(student), [student]);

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
    onBuy(item.id);
    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('boost', false);
  };

  const handleEquipItem = (item: ShopItem) => {
    onEquip(item.id);
    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('pop', false);
  };

  const handleUnequipSlot = (slot: ShopSlot) => {
    const defaultId = DEFAULT_EQUIPMENT[slot];
    if (equipped[slot] === defaultId) return;
    onEquip(defaultId);
    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('pop', false);
  };

  /** 내 옷장: 보유 중인 아이템을 5개 슬롯에 무작위 코디! */
  const handleRandomCoordi = () => {
    for (const slot of SLOTS_ORDER) {
      const ownedInSlot = SHOP_ITEMS.filter(
        (item) => item.slot === slot && ownedSet.has(item.id),
      );
      if (ownedInSlot.length > 0) {
        const pick = ownedInSlot[Math.floor(Math.random() * ownedInSlot.length)];
        onEquip(pick.id);
      }
    }
    setPreviewItemId(null);
    setBurstKey((k) => k + 1);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('boost', false);
  };

  const isPreviewUnowned =
    previewItem !== null && !ownedSet.has(previewItem.id);

  /** 대형 5슬롯 장비칸 (장착 중인 슬롯 터치 시 즉시 벗기기 + 파티클 + '뽁!') */
  const renderPaperDollSlot = (slot: ShopSlot) => {
    const equippedId = equipped[slot];
    const defaultId = DEFAULT_EQUIPMENT[slot];
    const item = getShopItemById(equippedId);
    const isDefault = equippedId === defaultId;
    const isActiveTab = activeSlot === slot;

    return (
      <div
        className={`relative flex flex-col items-center rounded-2xl border-[3px] p-2 transition-all ${
          isActiveTab
            ? 'border-[var(--accent)] bg-[#FFF7ED] shadow-[0_4px_0_#1e293b]'
            : 'border-[#1e293b] bg-white shadow-[0_4px_0_rgba(30,41,59,0.22)] hover:border-[var(--accent)]'
        }`}
      >
        {!isDefault && (
          <span
            className="pointer-events-none absolute -top-2 -right-2 z-20 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#1e293b] bg-[var(--accent)] text-white shadow-[0_2px_0_#1e293b]"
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
          <span className="text-[11px] font-extrabold text-[#475569]">
            {SHOP_SLOT_META[slot].shortLabel}
          </span>
          <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#F8FAFC]">
            {isDefault ? (
              <SlotCategoryIcon slot={slot} className="h-8 w-8 text-[#CBD5E1]" />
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
      {/* ======================== 왼쪽: 3D 피팅룸 + 대형 5슬롯 장비창 ======================== */}
      <aside className="toy-block relative flex flex-col gap-3 bg-[#FFFDF9] p-4 lg:sticky lg:top-20">
        <ConfettiBurst triggerKey={burstKey} />

        {/* 미리보기 중 배지 */}
        {previewItem && (
          <div className="animate-pop-in flex items-center justify-between gap-2 rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF08A] px-3 py-2 text-xs font-extrabold text-[#1e293b]">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">체험 중: {previewItem.name}</span>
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

        {/* 이름표 + 신나게 점프 */}
        <div className="flex items-center justify-between gap-2">
          <NeonNameTag student={student} size="md" />
          <button
            type="button"
            onClick={() => {
              setJumpTrigger((n) => n + 1);
              playSoundEffect('pop', false);
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#FACC15] px-4 text-sm font-bold text-[#1e293b]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>점프!</span>
          </button>
        </div>

        {/* 오늘의 상태 말풍선 설정 (로그인 캐릭터 선택 화면에 표시!) */}
        {onChangeStatusMessage && (
          <div className="rounded-[20px] border-[3px] border-[#1e293b] bg-[#FEF9C3] p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#1e293b]">
                오늘의 말풍선
              </span>
              {statusSavedToast && (
                <span className="animate-pop-in text-[11px] font-extrabold text-[#059669]">
                  저장 완료!
                </span>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveStatusMessage();
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                maxLength={22}
                value={statusDraft}
                onChange={(e) => setStatusDraft(e.target.value)}
                placeholder="오늘 기분을 써 봐요!"
                className="h-10 min-w-0 flex-1 rounded-xl border-2 border-[#1e293b] bg-white px-2.5 text-sm font-bold text-[#1e293b] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                className="toy-block-hud h-10 shrink-0 bg-[#38BDF8] px-3 text-xs font-bold text-white"
              >
                저장
              </button>
            </form>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {STATUS_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleSaveStatusMessage(preset)}
                  className="rounded-full border-2 border-[#1e293b]/30 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#334155] hover:border-[#1e293b] hover:bg-[#FEF08A]"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 대형 5슬롯 장비창 (터치 시 즉시 벗기기 + 파티클) */}
        <div className="rounded-[22px] border-[3px] border-[#1e293b] bg-[#F6EFE2] p-3">
          <div className="relative mx-auto max-w-[310px] py-1">
            {/* 배경 캐릭터 몸통 실루엣 SVG */}
            <svg
              viewBox="0 0 220 240"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-30"
              aria-hidden="true"
            >
              <circle cx="110" cy="42" r="24" fill="#94A3B8" stroke="#475569" strokeWidth="3" />
              <rect x="102" y="64" width="16" height="12" rx="4" fill="#94A3B8" />
              <rect x="74" y="74" width="72" height="76" rx="18" fill="#94A3B8" stroke="#475569" strokeWidth="3" />
              <path d="M74 88 L38 118 L48 132 L76 108 Z" fill="#94A3B8" stroke="#475569" strokeWidth="3" strokeLinejoin="round" />
              <path d="M146 88 L182 118 L172 132 L144 108 Z" fill="#94A3B8" stroke="#475569" strokeWidth="3" strokeLinejoin="round" />
              <rect x="80" y="150" width="24" height="66" rx="10" fill="#94A3B8" stroke="#475569" strokeWidth="3" />
              <rect x="116" y="150" width="24" height="66" rx="10" fill="#94A3B8" stroke="#475569" strokeWidth="3" />
            </svg>

            <div className="relative z-10 grid grid-cols-3 items-center gap-2.5">
              <div />
              {renderPaperDollSlot('hat')}
              <div />

              {renderPaperDollSlot('leftHand')}
              {renderPaperDollSlot('top')}
              {renderPaperDollSlot('rightHand')}

              <div />
              {renderPaperDollSlot('bottom')}
              <div />
            </div>
          </div>
        </div>
      </aside>

      {/* ======================== 오른쪽: '상점' / '내 옷장' 2단 모드 패널 ======================== */}
      <section className="toy-block flex flex-col overflow-hidden bg-[#FFFDF9]">
        {/* 1) 최상단 2단 모드 전환 장난감 블록 탭: 상점 | 내 옷장 */}
        <div className="grid grid-cols-2 gap-3 border-b-[4px] border-[#1e293b] bg-[#E0F2FE] p-3">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', false);
              setPanelMode('shop');
            }}
            className={`toy-block-hud flex h-14 items-center justify-center gap-2 text-lg font-bold sm:text-xl ${
              panelMode === 'shop'
                ? 'bg-gradient-to-b from-[#FB7185] to-[#E25432] text-white'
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
            className={`toy-block-hud flex h-14 items-center justify-center gap-2 text-lg font-bold sm:text-xl ${
              panelMode === 'wardrobe'
                ? 'bg-gradient-to-b from-[#6EE7B7] to-[#10B981] text-white'
                : 'bg-white text-[#475569]'
            }`}
          >
            <DoorOpen className="h-6 w-6" aria-hidden="true" />
            <span>내 옷장 ({ownedSet.size})</span>
          </button>
        </div>

        {/* 2) 모드별 상단 테마 헤더 (상점: 빨간 줄무늬 차양막 / 내 옷장: 파스텔 민트 옷장 + 랜덤 코디) */}
        {panelMode === 'shop' ? (
          <div className="relative bg-[#FFF8EC]">
            <div className="flex items-center justify-between border-b-2 border-[#1e293b] bg-[#3B302A] px-4 py-2 text-white">
              <span className="text-base font-bold">보물 상점 ({SHOP_ITEMS.length}종)</span>
              <span className="font-hud text-xs text-[#FACC15]">눌러서 미리 입어보기!</span>
            </div>
            <svg
              viewBox="0 0 800 38"
              preserveAspectRatio="none"
              className="block h-7 w-full sm:h-8"
              aria-hidden="true"
            >
              {Array.from({ length: 10 }).map((_, idx) => {
                const x = idx * 80;
                return (
                  <path
                    key={idx}
                    d={`M${x} 0 H${x + 80} V18 A40 18 0 0 1 ${x} 18 Z`}
                    fill={idx % 2 === 0 ? '#E25432' : '#FFFDF9'}
                    stroke="#1e293b"
                    strokeWidth="2.4"
                  />
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#1e293b] bg-gradient-to-r from-[#D1FAE5] to-[#A7F3D0] px-4 py-3">
            <div className="flex items-center gap-2">
              <DoorOpen className="h-6 w-6 text-[#065F46]" aria-hidden="true" />
              <span className="text-lg font-bold text-[#065F46]">
                내 옷장 · 누르면 바로 갈아입어요!
              </span>
            </div>
            <button
              type="button"
              onClick={handleRandomCoordi}
              className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#FACC15] px-4 text-sm font-bold text-[#1e293b]"
            >
              <Dices className="h-5 w-5" aria-hidden="true" />
              <span>랜덤 코디</span>
            </button>
          </div>
        )}

        {/* 3) 아이콘 중심 5개 카테고리 장난감 탭 */}
        <div className="border-b-[3px] border-[#1e293b] bg-white px-3 py-3">
          <div className="grid grid-cols-5 gap-2">
            {SLOTS_ORDER.map((slot) => {
              const active = activeSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    playSoundEffect('pop', false);
                    setActiveSlot(slot);
                  }}
                  className={`toy-block-hud flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-bold sm:flex-row sm:gap-1.5 sm:text-sm ${
                    active
                      ? 'bg-[#1e293b] text-[#FACC15]'
                      : 'bg-[#F8FAFC] text-[#334155] hover:bg-[#FEF9C3]'
                  }`}
                >
                  <SlotCategoryIcon slot={slot} className="h-5 w-5 shrink-0" />
                  <span>{SHOP_SLOT_META[slot].shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4) 스크롤 가능한 입체 선반 / 옷장 목록 (하단 32px 여유 공간) */}
        <div
          className={`space-y-6 p-4 pb-8 sm:p-5 sm:pb-10 ${
            panelMode === 'wardrobe' ? 'bg-[#F0FDF4]' : 'bg-[#FBF9F4]'
          }`}
        >
          {shelfRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#94A3B8] bg-white/80 py-14 text-center">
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
                <div
                  className={`grid gap-3.5 px-1 pb-2.5 ${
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
                      <div
                        key={item.id}
                        className={`flex flex-col justify-between gap-2 rounded-[22px] border-[3px] bg-white p-3 shadow-[0_5px_0_rgba(30,41,59,0.18)] transition-all ${
                          isPreviewing
                            ? 'border-[var(--accent)] bg-[#FFF7ED]'
                            : isEquipped
                              ? 'border-[#1e293b] ring-2 ring-[#FACC15]'
                              : rv.border
                        }`}
                      >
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
                          {/* 등급 별(⭐) 아이콘 + 보유 중 뱃지 */}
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

                        {/* 하단 액션 버튼 */}
                        {panelMode === 'wardrobe' ? (
                          isEquipped ? (
                            !isDefault ? (
                              <button
                                type="button"
                                onClick={() => handleUnequipSlot(item.slot)}
                                className="toy-block-hud inline-flex h-11 w-full items-center justify-center gap-1 bg-[#FEE2E2] text-sm font-bold text-[#DC2626]"
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
                                <span>착용 중 · 벗기</span>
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
                              className="toy-block-hud h-11 w-full bg-[#10B981] text-sm font-bold text-white"
                            >
                              입기!
                            </button>
                          )
                        ) : isEquipped ? (
                          <div className="inline-flex h-11 w-full items-center justify-center gap-1 rounded-2xl border-2 border-[#10B981] bg-[#D1FAE5] text-sm font-bold text-[#065F46]">
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>착용 중</span>
                          </div>
                        ) : isOwned ? (
                          <button
                            type="button"
                            onClick={() => handleEquipItem(item)}
                            className="toy-block-hud h-11 w-full bg-[#1e293b] text-sm font-bold text-white"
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
                                ? 'bg-[#FACC15] text-[#1e293b]'
                                : 'bg-[#F1F5F9] text-[#64748B]'
                            }`}
                          >
                            <CoinSvg size={18} />
                            <span>{item.price}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 입체 나무 선반 (상점: 원목 브라운 / 내 옷장: 파스텔 민트-우드) */}
                <div className="relative">
                  <div
                    className={`h-2.5 w-full rounded-t border-x-[3px] border-t-[3px] border-[#1e293b] ${
                      panelMode === 'wardrobe' ? 'bg-[#6EE7B7]' : 'bg-[#D9A773]'
                    }`}
                  />
                  <div
                    className={`h-3 w-full rounded-b border-[3px] border-[#1e293b] ${
                      panelMode === 'wardrobe' ? 'bg-[#34D399]' : 'bg-[#A67546]'
                    }`}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
