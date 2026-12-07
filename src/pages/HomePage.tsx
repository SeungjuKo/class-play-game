import { useEffect, useState } from 'react';
import { ArrowRight, Monitor, Music, Settings2, Tablet } from 'lucide-react';
import {
  resumeBgmIfSuspended,
  setBgmMuted,
  startBgm,
  stopBgm,
} from '../domain/sound';
import type { QuizSet, StudentProfile } from '../domain/types';
import { StudentAvatar } from '../components/StudentAvatar';

interface HomePageProps {
  students: StudentProfile[];
  quizSets: QuizSet[];
  onNavigate: (path: string) => void;
}

const GAME_PREVIEWS = [
  { num: '01', name: '우주 로켓 협동 탐험', desc: '정답을 모으면 3명 얼굴 우주선이 달 기지로 날아가요' },
  { num: '02', name: '보물섬 얼굴 보드게임', desc: '정답 후 태블릿 주사위를 굴려 12칸 보물섬을 탐험해요' },
  { num: '03', name: '얼굴 요리사 케이크 쌓기', desc: '요리사 모자를 쓰고 함께 높은 케이크 타워를 쌓아요' },
  { num: '04', name: '통통 점프 정답 잡기', desc: '정답 풍선을 향해 통통 점프하며 끝까지 도전해요' },
];

/**
 * 홈 화면 — 비대칭 2단 페이퍼 에디토리얼 레이아웃
 * ① 전자칠판 수업 시작 (/host)
 * ② 학생 태블릿 입장 (/play, 방 코드 바로 입력)
 * ③ 선생님 준비실 (/teacher, 학생 3명 얼굴 + 문제 편집기)
 */
export function HomePage({ students, quizSets, onNavigate }: HomePageProps) {
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [bgmMuted, setBgmMutedState] = useState<boolean>(false);

  // 홈 대기화면 진입 시 평화로운 대기 BGM 재생 + 첫 클릭/터치 시 자동 resume
  useEffect(() => {
    startBgm('lobby', false);

    const handleFirstInteraction = () => {
      resumeBgmIfSuspended();
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { once: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      stopBgm();
    };
  }, []);

  const handleToggleBgm = () => {
    setBgmMutedState((prev) => {
      const next = !prev;
      setBgmMuted(next);
      if (!next) {
        startBgm('lobby', false);
        resumeBgmIfSuspended();
      }
      return next;
    });
  };

  const totalQuestions = quizSets.reduce((sum, s) => sum + s.questions.length, 0);
  const photoCount = students.filter((s) => Boolean(s.photoDataUrl)).length;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCodeInput.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) {
      setCodeError('전자칠판에 보이는 4자리 숫자 방 코드를 입력해 주세요.');
      return;
    }
    setCodeError(null);
    onNavigate(`/play?room=${cleaned}`);
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 상단 내비게이션 바 */}
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#18181B] bg-[var(--accent)] text-sm font-extrabold text-[var(--accent-text)]">
              CP
            </span>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[var(--text)] sm:text-lg">
                우리반 얼굴 놀이터
              </h1>
              <p className="text-xs text-[var(--muted)]">
                초등 1~2학년 전자칠판 · 태블릿 협동 퀴즈
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleBgm}
              aria-label={bgmMuted ? '대기 음악 켜기' : '대기 음악 끄기'}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded border px-3 py-2 text-xs font-bold transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm ${
                bgmMuted
                  ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                  : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              <Music className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {bgmMuted ? '대기 음악 꺼짐' : '대기 음악 켜짐'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/teacher')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              <span>선생님 준비실</span>
            </button>
          </div>
        </div>
      </header>

      {/* 메인 비대칭 2단 본문 */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.95fr] lg:gap-8">
          {/* 좌측: 메인 교실 수업 시작 섹션 */}
          <section className="flex flex-col justify-between gap-6 rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <span className="text-xs font-bold tracking-wider text-[var(--muted)]">
                  CLASSROOM HOST
                </span>
                <span className="text-xs font-semibold tabular-nums text-[var(--muted)]">
                  준비된 문제 세트 {quizSets.length}개 · 총 {totalQuestions}문항
                </span>
              </div>

              <h2 className="text-2xl font-extrabold leading-snug tracking-tight text-[var(--text)] sm:text-4xl">
                우리반 3명의 얼굴이
                <br />
                교실 앞 주인공이 되는 수업
              </h2>

              <p className="max-w-xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                전자칠판에서 방을 열면 학생들이 태블릿으로 방 코드를 입력해 바로
                입장합니다. 우주 로켓, 보물섬 보드게임, 케이크 쌓기, 통통 점프까지
                네 가지 협동 놀이를 수업 문제 그대로 즐길 수 있습니다.
              </p>

              {/* 등록된 학생 3명 미니 프리뷰 */}
              <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text)]">
                    현재 등록된 우리반 학생 (3명)
                  </span>
                  <span className="text-xs tabular-nums text-[var(--muted)]">
                    얼굴 사진 등록 {photoCount}/3
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {students.map((student) => (
                    <div
                      key={student.id}
                      className="flex flex-col items-center gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-3 text-center"
                    >
                      <StudentAvatar student={student} size={52} />
                      <span className="truncate text-sm font-bold text-[var(--text)]">
                        {student.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => onNavigate('/host')}
                className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-5 py-3 text-base font-extrabold text-[var(--accent-text)] transition-colors hover:opacity-95"
              >
                <Monitor className="h-5 w-5" aria-hidden="true" />
                <span>전자칠판 수업 시작</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/teacher')}
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                <span>얼굴 · 문제 편집</span>
              </button>
            </div>
          </section>

          {/* 우측: 학생 태블릿 빠른 입장 + 준비실 안내 */}
          <div className="flex flex-col gap-6">
            {/* 학생 태블릿 입장 카드 */}
            <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
                <div className="flex items-center gap-2">
                  <Tablet className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                  <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
                    학생 태블릿 입장
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[var(--muted)]">
                  STUDENT
                </span>
              </div>

              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="home-room-code"
                    className="mb-1.5 block text-xs font-bold text-[var(--muted)]"
                  >
                    전자칠판에 표시된 4자리 방 코드
                  </label>
                  <input
                    id="home-room-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="예: 4821"
                    value={roomCodeInput}
                    onChange={(e) => {
                      const next = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setRoomCodeInput(next);
                      if (codeError) setCodeError(null);
                    }}
                    className="h-14 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-4 text-center text-2xl font-extrabold tracking-[0.28em] tabular-nums text-[var(--text)] placeholder:tracking-normal placeholder:font-medium placeholder:text-base placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                  />
                  {codeError && (
                    <p className="mt-1.5 text-xs font-semibold text-[var(--accent)]">
                      {codeError}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="submit"
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded border border-[#18181B] bg-[#18181B] px-4 py-3 text-sm font-extrabold text-white transition-colors hover:opacity-90"
                  >
                    <span>방 코드로 입장</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/play')}
                    className="inline-flex min-h-[52px] items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    입장 화면 열기
                  </button>
                </div>
              </form>
            </section>

            {/* 4가지 게임 카탈로그 리스트 (헤어라인 디바이더) */}
            <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-extrabold tracking-tight text-[var(--text)]">
                  수업에서 바로 고르는 4가지 협동 게임
                </h3>
                <span className="text-xs font-semibold tabular-nums text-[var(--muted)]">
                  01 — 04
                </span>
              </div>
              <ul className="divide-y divide-[var(--border)]">
                {GAME_PREVIEWS.map((game) => (
                  <li key={game.num} className="flex items-start gap-3 py-2.5 first:pt-1 last:pb-0">
                    <span className="mt-0.5 inline-flex h-6 w-7 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-bold tabular-nums text-[var(--muted)]">
                      {game.num}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text)]">
                        {game.name}
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--muted)]">
                        {game.desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
