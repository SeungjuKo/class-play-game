import { useState } from 'react';
import { ArrowLeft, Gamepad2, Monitor, Settings2 } from 'lucide-react';
import { playSoundEffect } from '../domain/sound';
import type { QuizSet, StudentProfile } from '../domain/types';
import { TogetherLobbyHub } from '../components/together/TogetherLobbyHub';
import { HostPage } from './HostPage';
import { TeacherPage } from './TeacherPage';

export type TeacherHubTab = 'party' | 'host' | 'teacher';

interface TeacherHubPageProps {
  initialTab: TeacherHubTab;
  students: StudentProfile[];
  quizSets: QuizSet[];
  onUpdateStudents: (next: StudentProfile[]) => void;
  onUpdateQuizSets: (next: QuizSet[]) => void;
  onNavigate: (path: string) => void;
}

/**
 * 선생님 통합 화면 (/host & /teacher 통합)
 * - 학생 화면(StudentPage)과 동일한 하늘 도트 배경 + 장난감 블록(Toy Block) 플로팅 HUD
 * - 3개 장난감 블록 탭:
 *   1) 전자칠판 방 만들기 (3D 파티 게임 8종 실시간 호스트)
 *   2) 퀴즈 수업 방 (문제 세트 기반 수업·아케이드 호스트)
 *   3) 우리반 관리 (학생 3명 이름·PIN·코인 초기화·3D 아바타·문제 세트·수업 기록)
 */
export function TeacherHubPage({
  initialTab,
  students,
  quizSets,
  onUpdateStudents,
  onUpdateQuizSets,
  onNavigate,
}: TeacherHubPageProps) {
  const [activeTab, setActiveTab] = useState<TeacherHubTab>(initialTab);
  const [reviewQuizSetId, setReviewQuizSetId] = useState<string | null>(null);

  const handleSwitchTab = (next: TeacherHubTab, preserveReviewId = false) => {
    if (!preserveReviewId && next !== 'host') {
      setReviewQuizSetId(null);
    }
    if (next === activeTab) return;
    playSoundEffect('pop', false);
    setActiveTab(next);
    if (typeof window !== 'undefined') {
      const targetPath = next === 'teacher' ? '/teacher' : '/host';
      if (window.location.pathname !== targetPath) {
        window.history.replaceState({}, '', targetPath);
      }
    }
  };

  return (
    <div className="toy-sky-bg flex min-h-[100dvh] flex-col text-[#1e293b]">
      {/* 학생 화면과 동일한 투명 플로팅 Toy Block 상단 HUD */}
      <header className="sticky top-0 z-30 shrink-0 px-3 pt-3 pb-2 sm:px-6 sm:pt-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
          {/* 좌측: 홈으로 + 원촌게임방 선생님 타이틀 */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                playSoundEffect('pop', false);
                onNavigate('/');
              }}
              className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#FACC15] px-4 text-sm font-bold text-[#1e293b] hover:bg-[#FDE047] sm:h-12 sm:px-5 sm:text-base"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              <span>홈으로</span>
            </button>

            <h1
              className="font-jua leading-none tracking-wide text-white"
              style={{
                fontSize: 'clamp(22px, 2.5vw, 32px)',
                paintOrder: 'stroke fill',
                WebkitTextStroke: '5px #1e293b',
                textShadow: '0 4px 0 #1e293b',
              }}
            >
              원촌게임방 선생님
            </h1>
          </div>

          {/* 우측: 통합 장난감 블록 탭 3종 */}
          <div
            role="tablist"
            aria-label="선생님 기능 전환"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'party'}
              onClick={() => handleSwitchTab('party')}
              className={`toy-block-hud inline-flex h-11 items-center gap-1.5 px-3.5 text-sm font-bold transition-transform sm:h-12 sm:px-4 sm:text-base ${
                activeTab === 'party'
                  ? 'bg-gradient-to-b from-[#C4B5FD] to-[#7C3AED] text-white'
                  : 'bg-white/95 text-[#475569] hover:bg-white'
              }`}
            >
              <Gamepad2 className="h-5 w-5" aria-hidden="true" />
              <span>전자칠판 방 만들기</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'host'}
              onClick={() => handleSwitchTab('host')}
              className={`toy-block-hud inline-flex h-11 items-center gap-1.5 px-3.5 text-sm font-bold transition-transform sm:h-12 sm:px-4 sm:text-base ${
                activeTab === 'host'
                  ? 'bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-[#1e293b]'
                  : 'bg-white/95 text-[#475569] hover:bg-white'
              }`}
            >
              <Monitor className="h-5 w-5" aria-hidden="true" />
              <span>퀴즈 수업 방</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'teacher'}
              onClick={() => handleSwitchTab('teacher')}
              className={`toy-block-hud inline-flex h-11 items-center gap-1.5 px-3.5 text-sm font-bold transition-transform sm:h-12 sm:px-4 sm:text-base ${
                activeTab === 'teacher'
                  ? 'bg-gradient-to-b from-[#86EFAC] to-[#22C55E] text-[#1e293b]'
                  : 'bg-white/95 text-[#475569] hover:bg-white'
              }`}
            >
              <Settings2 className="h-5 w-5" aria-hidden="true" />
              <span>우리반 관리</span>
            </button>
          </div>
        </div>
      </header>

      {/* 선택된 탭 본문 */}
      {activeTab === 'party' ? (
        <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-3 pb-4 sm:px-6">
          <TogetherLobbyHub
            role="teacher"
            muted={false}
            onBackToLobby={() => onNavigate('/')}
          />
        </div>
      ) : activeTab === 'host' ? (
        <HostPage
          embedded
          students={students}
          quizSets={quizSets}
          onUpdateStudents={onUpdateStudents}
          onNavigate={onNavigate}
          initialQuizSetId={reviewQuizSetId}
        />
      ) : (
        <TeacherPage
          embedded
          students={students}
          quizSets={quizSets}
          onUpdateStudents={onUpdateStudents}
          onUpdateQuizSets={onUpdateQuizSets}
          onNavigate={onNavigate}
          onOpenHost={() => handleSwitchTab('party')}
          onStartReviewQuizSet={(quizId) => {
            setReviewQuizSetId(quizId);
            handleSwitchTab('host', true);
          }}
        />
      )}
    </div>
  );
}
