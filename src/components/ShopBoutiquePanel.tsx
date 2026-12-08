import { useEffect, useMemo, useState } from 'react';
import { Check, Eye, RotateCcw, Sparkles, X } from 'lucide-react';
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
  compact?: boolean;
}

const SLOTS_ORDER: ShopSlot[] = ['hat', 'top', 'bottom', 'rightHand', 'leftHand'];

const RARITY_LABEL: Record<ShopItem['rarity'], string> = {
  basic: '기본',
  cute: '귀염',
  hero: '영웅',
  legend: '전설',
};

/**
 * 배열을 선반 한 줄 크기(itemsPerShelf)씩 묶어 나무 진열대 행으로 분할한다.
 */
function chunkItems<T>(items: T[], perRow: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += perRow) {
    rows.push(items.slice(i, i + perRow));
  }
  return rows;
}

/**
 * 공용 부티크 진열대 상점 패널
 * - 왼쪽: Three.js 3D 피팅룸 (실시간 미리보기 입어보기 + 360° 회전 + 점프 스핀)
 * - 오른쪽: 천막 어닝 지붕 + 입체 나무 진열대 선반 + 가격표 택 + 원클릭 미리보기/구매/착용
 */
export function ShopBoutiquePanel({
  student,
  onBuy,
  onEquip,
  compact = false,
}: ShopBoutiquePanelProps) {
  const [activeSlot, setActiveSlot] = useState<ShopSlot>('hat');
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [jumpTrigger, setJumpTrigger] = useState<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);

  // 학생이 바뀌면 미리보기 초기화
  useEffect(() => {
    setPreviewItemId(null);
  }, [student.id]);

  const coins = getStudentCoins(student);
  const ownedSet = useMemo(() => new Set(getStudentOwnedItems(student)), [student]);
  const equipped = useMemo(() => getStudentEquipment(student), [student]);

  const previewItem = useMemo(
    () => (previewItemId ? getShopItemById(previewItemId) ?? null : null),
    [previewItemId],
  );

  // 3D 피팅룸에 전달할 최종 장비 (실제 장착 + 미리보기 오버라이드)
  const displayEquipment = useMemo<AvatarEquipment>(() => {
    if (!previewItem) return equipped;
    return {
      ...equipped,
      [previewItem.slot]: previewItem.id,
    };
  }, [equipped, previewItem]);

  const slotItems = useMemo(
    () => SHOP_ITEMS.filter((item) => item.slot === activeSlot),
    [activeSlot],
  );

  const shelfRows = useMemo(
    () => chunkItems(slotItems, compact ? 2 : 3),
    [slotItems, compact],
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
    setJumpTrigger((n) => n + 1);
    playSoundEffect('pop', false);
  };

  const handleUnequipSlot = (slot: ShopSlot) => {
    const defaultId = DEFAULT_EQUIPMENT[slot];
    if (equipped[slot] === defaultId) return;
    onEquip(defaultId);
    setPreviewItemId(null);
    setJumpTrigger((n) => n + 1);
    playSoundEffect('pop', false);
  };

  const renderPaperDollSlot = (slot: ShopSlot) => {
    const equippedId = equipped[slot];
    const defaultId = DEFAULT_EQUIPMENT[slot];
    const item = getShopItemById(equippedId);
    const isDefault = equippedId === defaultId;
    const isActiveTab = activeSlot === slot;

    return (
      <div
        className={`relative flex flex-col items-center rounded-2xl border-2 p-1.5 transition-all ${
          isActiveTab
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_3px_0_#1e293b]'
            : 'border-[#1e293b] bg-[var(--surface)] shadow-[0_3px_0_rgba(30,41,59,0.22)] hover:border-[var(--accent)]'
        }`}
      >
        {/* 원터치 벗기 (기본 장비가 아닐 때만 표시) */}
        {!isDefault && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleUnequipSlot(slot);
            }}
            title={`${SHOP_SLOT_META[slot].shortLabel} 벗기`}
            aria-label={`${item?.name ?? SHOP_SLOT_META[slot].shortLabel} 벗기`}
            className="absolute -top-2 -right-2 z-20 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#1e293b] bg-[var(--accent)] text-white shadow-[0_2px_0_#1e293b] transition-transform active:translate-y-0.5"
          >
            <X className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveSlot(slot)}
          className="flex w-full flex-col items-center gap-0.5 text-center"
        >
          <span className="text-[10px] font-bold text-[var(--muted)]">
            {SHOP_SLOT_META[slot].shortLabel}
          </span>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg)]">
            <ShopItemPreviewSvg
              itemId={equippedId}
              shirtColor={student.shirtColor}
              size={42}
            />
          </div>
          <span className="w-full truncate text-[10px] font-extrabold text-[var(--text)]">
            {isDefault ? '비어 있음' : item?.name ?? '기본'}
          </span>
        </button>
      </div>
    );
  };

  const isPreviewUnowned =
    previewItem !== null && !ownedSet.has(previewItem.id);

  return (
    <div
      className={`grid grid-cols-1 gap-5 ${
        compact
          ? 'lg:grid-cols-[310px_1fr]'
          : 'lg:grid-cols-[360px_1fr] lg:items-start'
      }`}
    >
      {/* ======================== 왼쪽: 3D 피팅룸 ======================== */}
      <aside className="toy-card relative flex flex-col gap-3.5 overflow-hidden p-4 lg:sticky lg:top-20">
        <ConfettiBurst triggerKey={burstKey} />

        {/* 피팅룸 헤더 */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--border)] pb-2.5">
          <span className="text-sm font-black text-[var(--text)]">
            내 3D 캐릭터
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-[var(--border)] bg-[var(--bg)] px-3 py-0.5 text-sm font-black tabular-nums text-[var(--text)]">
            <CoinSvg size={15} />
            <span>{coins} 코인</span>
          </span>
        </div>

        {/* 미리보기 중 배지 */}
        {previewItem && (
          <div className="flex items-center justify-between gap-2 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2 text-xs font-extrabold text-[var(--accent)]">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">미리보기 중: {previewItem.name}</span>
            </span>
            <button
              type="button"
              onClick={() => setPreviewItemId(null)}
              className="inline-flex shrink-0 items-center gap-1 underline"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>벗기</span>
            </button>
          </div>
        )}

        {/* Three.js 3D 풀바디 아바타 뷰어 */}
        <Avatar3DViewer
          student={student}
          equipment={displayEquipment}
          jumpTrigger={jumpTrigger}
          height={compact ? 300 : 360}
        />

        {/* 미리보기 중인 미보유 상품 바로 사기 / 보유 시 입기 버튼 */}
        {previewItem && (
          <div className="flex gap-2">
            {isPreviewUnowned ? (
              <button
                type="button"
                disabled={coins < previewItem.price}
                onClick={() => handleBuyItem(previewItem)}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded border border-[var(--accent)] bg-[var(--accent)] px-3 text-xs font-extrabold text-white transition-transform active:scale-95 disabled:opacity-40"
              >
                <CoinSvg size={15} />
                <span className="tabular-nums">
                  {coins >= previewItem.price
                    ? `이 상품 바로 사기 (${previewItem.price} 코인)`
                    : `${previewItem.price - coins} 코인 더 필요해요`}
                </span>
              </button>
            ) : equipped[previewItem.slot] !== previewItem.id ? (
              <button
                type="button"
                onClick={() => handleEquipItem(previewItem)}
                className="min-h-[46px] flex-1 rounded border border-[#18181B] bg-[#18181B] px-3 text-xs font-extrabold text-white active:scale-95"
              >
                이 상품 바로 입기
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setPreviewItemId(null)}
              className="min-h-[46px] rounded border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-bold text-[var(--text)]"
            >
              미리보기 벗기
            </button>
          </div>
        )}

        {/* 하단 네온 이름표 + 신나게 점프 버튼 */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <NeonNameTag student={student} size="md" />
          <button
            type="button"
            onClick={() => {
              setJumpTrigger((n) => n + 1);
              playSoundEffect('pop', false);
            }}
            className="toy-btn toy-btn-accent inline-flex h-10 items-center gap-1.5 px-4 text-xs font-black"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>신나게 점프!</span>
          </button>
        </div>

        {/* 디아블로2 스타일 5슬롯 캐릭터 몸통 장비창 (그림 확인 + 원터치 벗기/이동) */}
        <div className="rounded-2xl border-2 border-[#1e293b] bg-[#F6EFE2] p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-black text-[var(--text)]">
              내 장비창 (5슬롯)
            </p>
            <span className="text-[10px] font-bold text-[var(--muted)]">
              칸 클릭: 갈아입기 · ×: 벗기
            </span>
          </div>

          <div className="relative mx-auto max-w-[268px] py-1">
            {/* 배경 캐릭터 몸통 실루엣 SVG (머리·몸통·양팔·양다리) */}
            <svg
              viewBox="0 0 220 230"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
              aria-hidden="true"
            >
              {/* 머리 */}
              <circle cx="110" cy="42" r="24" fill="#CBD5E1" stroke="#64748B" strokeWidth="3" />
              {/* 목 */}
              <rect x="102" y="64" width="16" height="12" rx="4" fill="#CBD5E1" />
              {/* 몸통 */}
              <rect x="76" y="74" width="68" height="72" rx="18" fill="#CBD5E1" stroke="#64748B" strokeWidth="3" />
              {/* 왼팔 / 오른팔 */}
              <path
                d="M76 86 L42 114 L52 128 L78 106 Z"
                fill="#CBD5E1"
                stroke="#64748B"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path
                d="M144 86 L178 114 L168 128 L142 106 Z"
                fill="#CBD5E1"
                stroke="#64748B"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* 양다리 */}
              <rect x="82" y="146" width="22" height="62" rx="10" fill="#CBD5E1" stroke="#64748B" strokeWidth="3" />
              <rect x="116" y="146" width="22" height="62" rx="10" fill="#CBD5E1" stroke="#64748B" strokeWidth="3" />
            </svg>

            {/* 디아블로2 십자형 5슬롯 배치: 머리 / 왼손-몸통-오른손 / 하의 */}
            <div className="relative z-10 grid grid-cols-3 items-center gap-2">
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

      {/* ======================== 오른쪽: 진짜 상점 나무 진열대 ======================== */}
      <section className="toy-card overflow-hidden">
        {/* 상단 코랄 & 크림 줄무늬 상점 천막 어닝 SVG 지붕 + 간판 */}
        <div className="relative bg-[var(--bg)]">
          <div className="flex items-center justify-between border-b-2 border-[#2A211D] bg-[#3B302A] px-4 py-2.5 text-white">
            <span className="text-sm font-black tracking-tight">
              내 아바타 꾸미기 상점
            </span>
            <span className="hidden text-[11px] font-bold text-white/80 sm:inline">
              누르면 바로 입어볼 수 있어요
            </span>
          </div>

          <svg
            viewBox="0 0 800 44"
            preserveAspectRatio="none"
            className="block h-8 w-full sm:h-10"
            aria-hidden="true"
          >
            {Array.from({ length: 10 }).map((_, idx) => {
              const x = idx * 80;
              return (
                <path
                  key={idx}
                  d={`M${x} 0 H${x + 80} V22 A40 19 0 0 1 ${x} 22 Z`}
                  fill={idx % 2 === 0 ? '#D94826' : '#F7F5F0'}
                  stroke="#18181B"
                  strokeWidth="2.2"
                />
              );
            })}
          </svg>
        </div>

        {/* 5개 카테고리 탭 */}
        <div className="border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 sm:px-4">
          <div className="flex flex-wrap gap-1.5">
            {SLOTS_ORDER.map((slot) => {
              const active = activeSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  className={`min-h-[40px] flex-1 rounded border px-2.5 text-xs font-extrabold whitespace-nowrap transition-colors sm:text-sm ${
                    active
                      ? 'border-[#18181B] bg-[#18181B] text-white'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {compact
                    ? SHOP_SLOT_META[slot].shortLabel
                    : SHOP_SLOT_META[slot].label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 입체 나무 진열대 선반 목록 */}
        <div className="space-y-6 bg-[#FBF9F4] p-4 sm:p-5">
          {shelfRows.map((row, rowIdx) => (
            <div key={rowIdx} className="flex flex-col">
              {/* 선반 위 상품들 */}
              <div
                className={`grid gap-3 px-1 pb-2 ${
                  compact
                    ? 'grid-cols-2'
                    : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                {row.map((item) => {
                  const isEquipped = equipped[item.slot] === item.id;
                  const isOwned = ownedSet.has(item.id);
                  const isPreviewing = previewItemId === item.id;
                  const canAfford = coins >= item.price;

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col justify-between gap-2 rounded border-2 bg-[var(--surface)] p-3 transition-colors ${
                        isPreviewing
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60'
                          : isEquipped
                            ? 'border-[#18181B] bg-[var(--surface)]'
                            : 'border-[var(--border)] hover:border-[#18181B]/60'
                      }`}
                    >
                      {/* 상품 상단 클릭 영역: 왼쪽 3D 미리보기 즉시 착장 */}
                      <button
                        type="button"
                        onClick={() => handleSelectPreview(item)}
                        className="flex flex-col items-center gap-1.5 text-center"
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                              item.rarity === 'legend'
                                ? 'bg-[var(--accent)] text-white'
                                : item.rarity === 'hero'
                                  ? 'bg-[#18181B] text-white'
                                  : 'bg-[var(--surface-subtle)] text-[var(--muted)]'
                            }`}
                          >
                            {RARITY_LABEL[item.rarity]}
                          </span>
                          {/* 가격표 택 (Price Tag) */}
                          <span className="inline-flex items-center gap-0.5 rounded border border-[#18181B]/30 bg-[#FEF9C3] px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#78350F]">
                            <CoinSvg size={12} />
                            <span>{item.price === 0 ? '무료' : item.price}</span>
                          </span>
                        </div>

                        <div className="my-1 flex h-20 w-full items-center justify-center rounded bg-[var(--bg)]">
                          <ShopItemPreviewSvg
                            itemId={item.id}
                            shirtColor={student.shirtColor}
                            size={62}
                          />
                        </div>

                        <p className="w-full truncate text-xs font-extrabold text-[var(--text)] sm:text-sm">
                          {item.name}
                        </p>
                      </button>

                      {/* 하단 상태별 액션 버튼 (착용/벗기 원터치 토글) */}
                      {isEquipped ? (
                        item.id !== DEFAULT_EQUIPMENT[item.slot] ? (
                          <button
                            type="button"
                            onClick={() => handleUnequipSlot(item.slot)}
                            className="toy-btn inline-flex h-10 w-full items-center justify-center gap-1 bg-[var(--accent-soft)] px-2 text-xs font-bold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>착용 중 · 벗기</span>
                          </button>
                        ) : (
                          <div className="inline-flex h-10 w-full items-center justify-center gap-1 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] text-xs font-bold text-[var(--muted)]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>기본 착용 중</span>
                          </div>
                        )
                      ) : isOwned ? (
                        <button
                          type="button"
                          onClick={() => handleEquipItem(item)}
                          className="toy-btn toy-btn-cocoa h-10 w-full px-2 text-xs font-bold text-white"
                        >
                          입기!
                        </button>
                      ) : canAfford ? (
                        <button
                          type="button"
                          onClick={() => handleBuyItem(item)}
                          className="toy-btn toy-btn-accent inline-flex h-10 w-full items-center justify-center gap-1 px-2 text-xs font-bold tabular-nums text-white"
                        >
                          <CoinSvg size={13} />
                          <span>{item.price} 사기</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelectPreview(item)}
                          className="toy-btn h-10 w-full bg-[var(--surface-subtle)] px-2 text-[11px] font-bold text-[var(--muted)]"
                        >
                          미리보기 입어보기
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 입체 나무 진열대 선반 (Warm Wood Shelf) */}
              <div className="relative">
                {/* 선반 상판 */}
                <div className="h-2.5 w-full rounded-t border-x-2 border-t-2 border-[#18181B] bg-[#C89B6E]" />
                {/* 선반 전면 두께 보더 */}
                <div className="h-3 w-full rounded-b border-2 border-[#18181B] bg-[#9C6F44]" />
                {/* 좌우 선반 받침 브래킷 */}
                <div className="flex justify-between px-6">
                  <span className="h-2.5 w-4 rounded-b border-x-2 border-b-2 border-[#18181B] bg-[#7C5532]" />
                  <span className="h-2.5 w-4 rounded-b border-x-2 border-b-2 border-[#18181B] bg-[#7C5532]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
