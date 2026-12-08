import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  ShoppingBag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { loadLoggedInStudentId } from '../data/storage';
import { getStudentCoins } from '../domain/shopCatalog';
import {
  resumeBgmIfSuspended,
  setBgmMuted,
  startBgm,
  stopBgm,
} from '../domain/sound';
import type { StudentId, StudentProfile } from '../domain/types';
import { CoinSvg } from '../components/ShopItemArt';
import { SoloArcadePanel } from '../components/SoloArcadePanel';
import { StudentAvatar } from '../components/StudentAvatar';

interface SoloArcadePageProps {
  students: StudentProfile[];
  onUpdateStudents: (next: StudentProfile[]) => void;
  onNavigate: (path: string) => void;
}

/**
 * 혼자 놀기 3D 오락실 독립 페이지 (/solo)
 * - 공용 SoloArcadePanel을 재사용하며 상단에 우리반 3명 선택 탭과 소리 토글 제공
 */
export function SoloArcadePage({
  students,
  onUpdateStudents,
  onNavigate,
}: SoloArcadePageProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<StudentId>(
    () => loadLoggedInStudentId() ?? students[0]?.id ?? 's1',
  );
  const [muted, setMuted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const selectedStudent =
    students.find((s) => s.id === selectedStudentId) ?? students[0];

  // BGM 관리
  useEffect(() => {
    startBgm(isPlaying ? 'gold-quest' : 'lobby', muted);
    const handlePointer = () => {
      resumeBgmIfSuspended();
    };
    window.addEventListener('pointerdown', handlePointer, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointer);
      stopBgm();
    };
  }, [isPlaying, muted]);

  const handleToggleMuted = () => {
    setMuted((prev) => {
      const next = !prev;
      setBgmMuted(next);
      if (!next) {
        startBgm(isPlaying ? 'gold-quest' : 'lobby', false);
        resumeBgmIfSuspended();
      }
      return next;
    });
  };

  const handleEarnCoins = useCallback(
    (earnedCoins: number) => {
      if (!selectedStudent) return;
      const nextStudents = students.map((s) =>
        s.id === selectedStudent.id
          ? { ...s, coins: getStudentCoins(s) + earnedCoins }
          : s,
      );
      onUpdateStudents(nextStudents);
    },
    [onUpdateStudents, selectedStudent, students],
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 상단 바 */}
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>홈으로</span>
            </button>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#18181B] bg-[var(--accent)] text-white">
                <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-sm font-extrabold tracking-tight sm:text-base">
                  혼자 놀기 3D 오락실
                </h1>
                <p className="hidden text-xs text-[var(--muted)] sm:block">
                  3D 미니게임 5종으로 코인을 모아 아바타 상점에서 꾸며요
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMuted}
              aria-label={muted ? '소리 켜기' : '소리 끄기'}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-bold transition-colors ${
                muted
                  ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                  : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              {muted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {muted ? '소리 꺼짐' : '소리 켜짐'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded border border-[#18181B] bg-[#18181B] px-3 py-1.5 text-xs font-extrabold text-white transition-opacity hover:opacity-90 sm:text-sm"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>아바타 상점</span>
            </button>
          </div>
        </div>

        {/* 학생 3명 선택 탭 */}
        <div className="border-t border-[var(--border)] bg-[var(--bg)]">
          <div className="mx-auto grid max-w-6xl grid-cols-3 gap-2 px-4 py-2.5 sm:px-6">
            {students.map((student) => {
              const isSelected = student.id === selectedStudent?.id;
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => setSelectedStudentId(student.id)}
                  className={`flex items-center gap-2 rounded border px-2.5 py-2 text-left transition-colors sm:px-3 ${
                    isSelected
                      ? 'border-2 border-[var(--accent)] bg-[var(--surface)]'
                      : 'border-[var(--border)] bg-[var(--surface)]/70 hover:bg-[var(--surface)]'
                  }`}
                >
                  <div className="shrink-0">
                    <StudentAvatar student={student} size={38} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-extrabold text-[var(--text)] sm:text-sm">
                      {student.name}
                    </p>
                    <p className="inline-flex items-center gap-1 text-[11px] font-extrabold tabular-nums text-[var(--accent)] sm:text-xs">
                      <CoinSvg size={13} />
                      <span>{getStudentCoins(student)}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
        {selectedStudent && (
          <SoloArcadePanel
            student={selectedStudent}
            muted={muted}
            onEarnCoins={handleEarnCoins}
            onOpenShop={() => onNavigate('/shop')}
            onPlayingChange={setIsPlaying}
          />
        )}
      </main>
    </div>
  );
}
