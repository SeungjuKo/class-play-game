import { useMemo, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import {
  equipShopItem,
  getStudentCoins,
  getStudentEquipment,
  getStudentOwnedItems,
  purchaseShopItem,
} from '../domain/shopCatalog';
import { playSoundEffect } from '../domain/sound';
import type { StudentId, StudentProfile } from '../domain/types';
import { ShopBoutiquePanel } from '../components/ShopBoutiquePanel';
import { CoinSvg } from '../components/ShopItemArt';
import { StudentAvatar } from '../components/StudentAvatar';

interface ShopPageProps {
  students: StudentProfile[];
  onUpdateStudents: (next: StudentProfile[]) => void;
  onNavigate: (path: string) => void;
}

/**
 * 우리반 아바타 상점 (/shop)
 * - 3명 학생 전환 + 선생님 "+10 코인 칭찬"
 * - 3D 피팅룸 + 나무 진열대 부티크 패널(ShopBoutiquePanel)
 */
export function ShopPage({
  students,
  onUpdateStudents,
  onNavigate,
}: ShopPageProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<StudentId>('s1');
  const [toastText, setToastText] = useState<string | null>(null);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? students[0],
    [students, selectedStudentId],
  );

  const showToast = (msg: string) => {
    setToastText(msg);
    window.setTimeout(() => {
      setToastText((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const replaceStudent = (updated: StudentProfile) => {
    onUpdateStudents(students.map((s) => (s.id === updated.id ? updated : s)));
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
    showToast(`${selectedStudent.name} 친구에게 칭찬 +10 코인을 선물했어요!`);
  };

  const handleBuy = (itemId: string) => {
    const res = purchaseShopItem(selectedStudent, itemId);
    if (res.ok) {
      replaceStudent(res.student);
      showToast(`${selectedStudent.name} 친구가 새 아이템을 사서 바로 입었어요!`);
    }
  };

  const handleEquip = (itemId: string) => {
    const res = equipShopItem(selectedStudent, itemId);
    if (res.ok) {
      replaceStudent(res.student);
      showToast(`${selectedStudent.name} 친구가 멋지게 갈아입었어요!`);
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
                3D 아바타를 돌려보며 미리 입어보고 코인으로 사요!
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

        {toastText && (
          <div className="animate-stage-enter rounded border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-center text-sm font-extrabold text-[var(--accent)]">
            {toastText}
          </div>
        )}

        {/* 부티크 3D 피팅룸 + 나무 진열대 */}
        <ShopBoutiquePanel
          student={selectedStudent}
          onBuy={handleBuy}
          onEquip={handleEquip}
        />
      </main>
    </div>
  );
}
