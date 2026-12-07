import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Plus, Sparkles } from 'lucide-react';
import {
  equipShopItem,
  getShopItemById,
  getStudentCoins,
  getStudentEquipment,
  getStudentOwnedItems,
  purchaseShopItem,
  SHOP_ITEMS,
  SHOP_SLOT_META,
} from '../domain/shopCatalog';
import { playSoundEffect } from '../domain/sound';
import type { ShopItem, ShopSlot, StudentId, StudentProfile } from '../domain/types';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { CoinSvg, ShopItemPreviewSvg } from '../components/ShopItemArt';
import { NeonNameTag, StudentAvatar } from '../components/StudentAvatar';

interface ShopPageProps {
  students: StudentProfile[];
  onUpdateStudents: (next: StudentProfile[]) => void;
  onNavigate: (path: string) => void;
}

const SLOTS_ORDER: ShopSlot[] = ['hat', 'top', 'bottom', 'rightHand', 'leftHand'];

const RARITY_LABEL: Record<ShopItem['rarity'], string> = {
  basic: '기본',
  cute: '귀염',
  hero: '영웅',
  legend: '전설',
};

/**
 * 우리반 아바타 상점 (/shop)
 * - 3명 학생 전환 + 선생님 "+10 코인 칭찬"
 * - 좌측 피팅룸(150px 초대형 아바타 + 신나게 점프해보기 + 5슬롯 착용 요약)
 * - 우측 5개 카테고리 39종 아이템 진열대 (구매·즉시 장착·입어보기)
 */
export function ShopPage({
  students,
  onUpdateStudents,
  onNavigate,
}: ShopPageProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<StudentId>('s1');
  const [activeSlot, setActiveSlot] = useState<ShopSlot>('hat');
  const [jumpingPreview, setJumpingPreview] = useState<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [toastText, setToastText] = useState<string | null>(null);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? students[0],
    [students, selectedStudentId],
  );

  const coins = getStudentCoins(selectedStudent);
  const ownedItems = useMemo(
    () => new Set(getStudentOwnedItems(selectedStudent)),
    [selectedStudent],
  );
  const equipment = useMemo(
    () => getStudentEquipment(selectedStudent),
    [selectedStudent],
  );

  const slotItems = useMemo(
    () => SHOP_ITEMS.filter((item) => item.slot === activeSlot),
    [activeSlot],
  );

  const triggerPreviewJump = () => {
    setJumpingPreview(true);
    playSoundEffect('pop', false);
    window.setTimeout(() => {
      setJumpingPreview(false);
    }, 1200);
  };

  const showToast = (msg: string) => {
    setToastText(msg);
    window.setTimeout(() => {
      setToastText((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const replaceStudent = (updated: StudentProfile) => {
    onUpdateStudents(
      students.map((s) => (s.id === updated.id ? updated : s)),
    );
  };

  const handlePraiseBonusCoins = () => {
    const updated: StudentProfile = {
      ...selectedStudent,
      coins: getStudentCoins(selectedStudent) + 10,
      ownedItemIds: getStudentOwnedItems(selectedStudent),
      equipment: getStudentEquipment(selectedStudent),
    };
    replaceStudent(updated);
    playSoundEffect('correct', false);
    setBurstKey((k) => k + 1);
    showToast(`${selectedStudent.name} 친구에게 칭찬 +10 코인을 선물했어요!`);
  };

  const handleBuyOrEquip = (item: ShopItem) => {
    const isOwned = ownedItems.has(item.id);
    if (isOwned) {
      const res = equipShopItem(selectedStudent, item.id);
      if (res.ok) {
        replaceStudent(res.student);
        playSoundEffect('pop', false);
        setJumpingPreview(true);
        window.setTimeout(() => setJumpingPreview(false), 900);
        showToast(`"${item.name}"을(를) 멋지게 입어 봤어요!`);
      }
      return;
    }

    const res = purchaseShopItem(selectedStudent, item.id);
    if (res.ok) {
      replaceStudent(res.student);
      playSoundEffect('boost', false);
      setBurstKey((k) => k + 1);
      setJumpingPreview(true);
      window.setTimeout(() => setJumpingPreview(false), 1200);
      showToast(`축하해요! "${item.name}"을(를) 사서 바로 착용했어요!`);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 상단 바 */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex h-10 items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>홈</span>
            </button>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[var(--text)] sm:text-lg">
                우리반 아바타 상점
              </h1>
              <p className="text-xs text-[var(--muted)]">
                게임으로 모은 코인으로 나만의 캐릭터를 꾸며 보아요!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/host')}
            className="inline-flex h-10 items-center rounded border border-[var(--accent)] bg-[var(--accent)] px-4 text-xs font-extrabold text-white hover:opacity-95"
          >
            전자칠판 수업 가기
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {/* 상단: 학생 3명 선택 탭 + 선생님용 "+10 코인 칭찬" */}
        <section className="flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid flex-1 grid-cols-3 gap-2">
            {students.map((student) => {
              const active = student.id === selectedStudent.id;
              const sCoins = getStudentCoins(student);
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => setSelectedStudentId(student.id)}
                  className={`flex items-center justify-center gap-2 rounded border-2 px-2.5 py-2 transition-colors sm:justify-start sm:px-3.5 ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <StudentAvatar student={student} size={42} />
                  <div className="min-w-0 text-left">
                    <p className="truncate text-sm font-extrabold text-[var(--text)]">
                      {student.name}
                    </p>
                    <p className="flex items-center gap-1 text-xs font-extrabold tabular-nums text-[var(--accent)]">
                      <CoinSvg size={14} />
                      <span>{sCoins}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handlePraiseBonusCoins}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded border border-[#18181B] bg-[#18181B] px-4 text-xs font-extrabold text-white transition-transform active:scale-95"
          >
            <Plus className="h-4 w-4 text-[#FACC15]" aria-hidden="true" />
            <span>{selectedStudent.name}에게 +10 코인 칭찬</span>
          </button>
        </section>

        {/* 구매/착용 토스트 안내 */}
        {toastText && (
          <div className="animate-stage-enter rounded border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-center text-sm font-extrabold text-[var(--accent)]">
            {toastText}
          </div>
        )}

        {/* 본문 2단: 좌측 피팅룸(sticky) + 우측 39종 아이템 진열대 */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
          {/* 좌측: 초대형 아바타 피팅룸 */}
          <aside className="relative overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] p-5 text-center lg:sticky lg:top-20">
            <ConfettiBurst triggerKey={burstKey} />

            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                FITTING ROOM
              </span>
              <span className="inline-flex items-center gap-1.5 rounded border border-[#18181B] bg-[var(--bg)] px-2.5 py-1 text-sm font-extrabold tabular-nums text-[var(--text)]">
                <CoinSvg size={16} />
                <span>{coins} 코인</span>
              </span>
            </div>

            {/* 초대형 150px 아바타 무대 */}
            <div className="my-5 flex min-h-[265px] flex-col items-center justify-center gap-4 rounded border border-[var(--border)] bg-[var(--bg)] px-4 pt-10 pb-5">
              <StudentAvatar
                student={selectedStudent}
                size={150}
                mood={jumpingPreview ? 'excited' : 'idle'}
                highlighted={jumpingPreview}
              />
              <NeonNameTag student={selectedStudent} size="lg" />
            </div>

            <button
              type="button"
              onClick={triggerPreviewJump}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-4 text-sm font-extrabold text-white transition-transform active:scale-95"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>신나게 점프해보기!</span>
            </button>

            {/* 현재 5슬롯 착용 아이템 요약 */}
            <div className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-4 text-left">
              <p className="text-xs font-extrabold text-[var(--muted)]">
                현재 착용 중인 아이템 (5슬롯)
              </p>
              <ul className="divide-y divide-[var(--border)] text-xs">
                {SLOTS_ORDER.map((slot) => {
                  const equippedId = equipment[slot];
                  const item = getShopItemById(equippedId);
                  return (
                    <li
                      key={slot}
                      className="flex items-center justify-between gap-2 py-1.5"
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
          </aside>

          {/* 우측: 5개 카테고리 탭 + 39종 진열대 */}
          <section className="space-y-4">
            {/* 카테고리 탭 */}
            <div className="flex flex-wrap gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] p-1.5">
              {SLOTS_ORDER.map((slot) => {
                const active = activeSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setActiveSlot(slot)}
                    className={`min-h-[42px] flex-1 rounded px-3 text-xs font-extrabold whitespace-nowrap transition-colors sm:text-sm ${
                      active
                        ? 'bg-[#18181B] text-white'
                        : 'text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]'
                    }`}
                  >
                    {SHOP_SLOT_META[slot].label}
                  </button>
                );
              })}
            </div>

            {/* 아이템 카드 그리드 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {slotItems.map((item) => {
                const isEquipped = equipment[item.slot] === item.id;
                const isOwned = ownedItems.has(item.id);
                const canAfford = coins >= item.price;
                const shortage = Math.max(0, item.price - coins);

                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between gap-3 rounded border-2 p-4 transition-colors ${
                      isEquipped
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-extrabold ${
                            item.rarity === 'legend'
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                              : item.rarity === 'hero'
                                ? 'border-[#18181B] bg-[#18181B] text-white'
                                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                          }`}
                        >
                          {RARITY_LABEL[item.rarity]}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold tabular-nums text-[var(--text)]">
                          <CoinSvg size={15} />
                          <span>{item.price === 0 ? '무료' : `${item.price}`}</span>
                        </span>
                      </div>

                      {/* 64px 커스텀 SVG 미리보기 */}
                      <div className="my-3 flex h-24 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)]">
                        <ShopItemPreviewSvg
                          itemId={item.id}
                          shirtColor={selectedStudent.shirtColor}
                          size={68}
                        />
                      </div>

                      <h3 className="text-base font-extrabold text-[var(--text)]">
                        {item.name}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--muted)]">
                        {item.description}
                      </p>
                    </div>

                    {/* 상태별 액션 버튼 */}
                    {isEquipped ? (
                      <div className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded border border-[var(--accent)] bg-[var(--surface)] text-xs font-extrabold text-[var(--accent)]">
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>착용 중</span>
                      </div>
                    ) : isOwned ? (
                      <button
                        type="button"
                        onClick={() => handleBuyOrEquip(item)}
                        className="min-h-[44px] w-full rounded border border-[#18181B] bg-[#18181B] px-3 text-xs font-extrabold text-white transition-transform active:scale-95"
                      >
                        입어보기
                      </button>
                    ) : canAfford ? (
                      <button
                        type="button"
                        onClick={() => handleBuyOrEquip(item)}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded border border-[var(--accent)] bg-[var(--accent)] px-3 text-xs font-extrabold text-white transition-transform active:scale-95"
                      >
                        <CoinSvg size={15} />
                        <span className="tabular-nums">{item.price} 코인으로 사기!</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs font-bold tabular-nums text-[var(--muted)] opacity-75"
                      >
                        {shortage} 코인 더 필요해요
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
