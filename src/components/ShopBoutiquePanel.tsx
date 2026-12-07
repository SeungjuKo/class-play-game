import { useEffect, useMemo, useState } from 'react';
import { Check, Eye, RotateCcw, Sparkles } from 'lucide-react';
import {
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
      <aside className="relative flex flex-col gap-3.5 overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] p-4 lg:sticky lg:top-20">
        <ConfettiBurst triggerKey={burstKey} />

        {/* 피팅룸 헤더 */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
              3D FITTING ROOM
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded border border-[#18181B] bg-[var(--bg)] px-2.5 py-0.5 text-sm font-extrabold tabular-nums text-[var(--text)]">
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
            className="inline-flex h-10 items-center gap-1.5 rounded border border-[var(--accent)] bg-[var(--accent)] px-3.5 text-xs font-extrabold text-white transition-transform active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>신나게 점프!</span>
          </button>
        </div>

        {/* 현재 5슬롯 착용 요약 */}
        {!compact && (
          <div className="border-t border-[var(--border)] pt-3">
            <p className="mb-1.5 text-[11px] font-extrabold text-[var(--muted)]">
              현재 착용 중인 5슬롯 장비
            </p>
            <ul className="divide-y divide-[var(--border)] text-xs">
              {SLOTS_ORDER.map((slot) => {
                const item = getShopItemById(equipped[slot]);
                return (
                  <li
                    key={slot}
                    className="flex items-center justify-between gap-2 py-1"
                  >
                    <span className="font-bold text-[var(--muted)]">
                      {SHOP_SLOT_META[slot].shortLabel}
                    </span>
                    <span className="truncate font-extrabold text-[var(--text)]">
                      {item?.name ?? '기본'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </aside>

      {/* ======================== 오른쪽: 진짜 상점 나무 진열대 ======================== */}
      <section className="overflow-hidden rounded border border-[#18181B] bg-[var(--surface)]">
        {/* 상단 코랄 & 크림 줄무늬 상점 천막 어닝 SVG 지붕 + 간판 */}
        <div className="relative bg-[var(--bg)]">
          <div className="flex items-center justify-between border-b border-[#18181B] bg-[#18181B] px-4 py-2 text-white">
            <span className="text-sm font-extrabold tracking-tight">
              우리반 보물 상점
            </span>
            <span className="text-[11px] font-bold text-white/75">
              상품을 누르면 왼쪽 3D 아바타에 바로 입어볼 수 있어요!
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

                      {/* 하단 상태별 액션 버튼 */}
                      {isEquipped ? (
                        <div className="inline-flex h-9 w-full items-center justify-center gap-1 rounded border border-[var(--accent)] bg-[var(--accent-soft)] text-xs font-extrabold text-[var(--accent)]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>착용 중</span>
                        </div>
                      ) : isOwned ? (
                        <button
                          type="button"
                          onClick={() => handleEquipItem(item)}
                          className="h-9 w-full rounded border border-[#18181B] bg-[#18181B] px-2 text-xs font-extrabold text-white transition-transform active:scale-95"
                        >
                          입기
                        </button>
                      ) : canAfford ? (
                        <button
                          type="button"
                          onClick={() => handleBuyItem(item)}
                          className="inline-flex h-9 w-full items-center justify-center gap-1 rounded border border-[var(--accent)] bg-[var(--accent)] px-2 text-xs font-extrabold tabular-nums text-white transition-transform active:scale-95"
                        >
                          <CoinSvg size={13} />
                          <span>{item.price} 사기</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelectPreview(item)}
                          className="h-9 w-full rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-[11px] font-bold text-[var(--muted)]"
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
