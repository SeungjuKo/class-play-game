import { useState } from 'react';
import { ArrowLeft, Monitor, Settings2 } from 'lucide-react';
import { playSoundEffect } from '../domain/sound';
import type { QuizSet, StudentProfile } from '../domain/types';
import { HostPage } from './HostPage';
import { TeacherPage } from './TeacherPage';

export type TeacherHubTab = 'host' | 'teacher';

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
 * - 상단 대형 장난감 블록 탭으로 '수업 방 열기(전자칠판)'와 '우리반 관리(학생·퀴즈·기록)'를 즉시 전환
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

  const handleSwitchTab = (next: TeacherHubTab) => {
    if (next === activeTab) return;
    playSoundEffect('pop', false);
    setActiveTab(next);
    if (typeof window !== 'undefined') {
      const targetPath = next === 'host' ? '/host' : '/teacher';
      if (window.location.pathname !== targetPath) {
        window.history.replaceState({}, '', targetPath);
      }
    }
  };

  return (
    <div className="toy-sky-bg min-h-screen text-[#1e293b]">
      {/* 학생 화면과 동일한 투명 플로팅 Toy Block 상단 HUD */}
      <header className="sticky top-0 z-30 px-3 pt-3 pb-2 sm:px-6 sm:pt-4">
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
                fontSize: 'clamp(22px, 2.6vw, 32px)',
                paintOrder: 'stroke fill',
                WebkitTextStroke: '5px #1e293b',
                textShadow: '0 4px 0 #1e293b',
              }}
            >
              원촌게임방 선생님
            </h1>
          </div>

          {/* 우측: 통합 대형 장난감 블록 탭 (수업 방 열기 / 우리반 관리) */}
          <div
            role="tablist"
            aria-label="선생님 기능 전환"
            className="flex items-center gap-2 sm:gap-2.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'host'}
              onClick={() => handleSwitchTab('host')}
              className={`toy-block-hud inline-flex h-11 items-center gap-2 px-4 text-sm font-bold transition-transform sm:h-12 sm:px-5 sm:text-base ${
                activeTab === 'host'
                  ? 'bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-[#1e293b]'
                  : 'bg-white/95 text-[#475569] hover:bg-white'
              }`}
            >
              <Monitor className="h-5 w-5" aria-hidden="true" />
              <span>수업 방 열기</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'teacher'}
              onClick={() => handleSwitchTab('teacher')}
              className={`toy-block-hud inline-flex h-11 items-center gap-2 px-4 text-sm font-bold transition-transform sm:h-12 sm:px-5 sm:text-base ${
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
      {activeTab === 'host' ? (
        <HostPage
          embedded
          students={students}
          quizSets={quizSets}
          onUpdateStudents={onUpdateStudents}
          onNavigate={onNavigate}
        />
      ) : (
        <TeacherPage
          embedded
          students={students}
          quizSets={quizSets}
          onUpdateStudents={onUpdateStudents}
          onUpdateQuizSets={onUpdateQuizSets}
          onNavigate={onNavigate}
          onOpenHost={() => handleSwitchTab('host')}
        />
      )}
    </div>
  );
}
