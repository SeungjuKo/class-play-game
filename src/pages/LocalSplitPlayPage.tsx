import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Delete,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { checkAnswer } from '../domain/gameEngine';
import { playSoundEffect } from '../domain/sound';
import { speakKorean } from '../domain/tts';
import type {
  QuestionItem,
  QuizSet,
  StudentId,
  StudentProfile,
} from '../domain/types';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { ShapeMarker } from '../components/ShapeMarker';
import { StudentAvatar } from '../components/StudentAvatar';

interface LocalSplitPlayPageProps {
  students: StudentProfile[];
  quizSets: QuizSet[];
  onNavigate: (path: string) => void;
}

type LocalPhase = 'setup' | 'playing' | 'finished';

/**
 * 태블릿 없이 전자칠판 한 화면에서 아이 3명이 나란히 서서 직접 터치로 푸는
 * 3분할 오프라인 터치 모드 (/local-play)
 */
export function LocalSplitPlayPage({
  students,
  quizSets,
  onNavigate,
}: LocalSplitPlayPageProps) {
  const [selectedQuizId, setSelectedQuizId] = useState<string>(
    () => quizSets[0]?.id ?? '',
  );
  const [phase, setPhase] = useState<LocalPhase>('setup');
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [scores, setScores] = useState<Record<StudentId, number>>({
    s1: 0,
    s2: 0,
    s3: 0,
  });
  const [answers, setAnswers] = useState<
    Partial<Record<StudentId, { value: string; isCorrect: boolean }>>
  >({});
  const [numberDrafts, setNumberDrafts] = useState<Record<StudentId, string>>({
    s1: '',
    s2: '',
    s3: '',
  });
  const [burstKey, setBurstKey] = useState<number>(0);

  const activeSet = useMemo<QuizSet | null>(
    () => quizSets.find((s) => s.id === selectedQuizId) ?? quizSets[0] ?? null,
    [quizSets, selectedQuizId],
  );

  const questions = activeSet?.questions ?? [];
  const currentQuestion: QuestionItem | undefined = questions[questionIndex];

  const handleStart = () => {
    if (questions.length === 0) return;
    setQuestionIndex(0);
    setScores({ s1: 0, s2: 0, s3: 0 });
    setAnswers({});
    setNumberDrafts({ s1: '', s2: '', s3: '' });
    setPhase('playing');
  };

  const handleSubmit = (studentId: StudentId, value: string) => {
    if (!currentQuestion || answers[studentId]) return;
    const isCorrect = checkAnswer(currentQuestion, value);

    setAnswers((prev) => ({
      ...prev,
      [studentId]: { value, isCorrect },
    }));

    if (isCorrect) {
      setScores((prev) => ({
        ...prev,
        [studentId]: prev[studentId] + 10,
      }));
      setBurstKey((k) => k + 1);
      playSoundEffect('correct', false);
    } else {
      playSoundEffect('wrong', false);
    }
  };

  const handleNext = () => {
    if (questionIndex + 1 >= questions.length) {
      setPhase('finished');
      setBurstKey((k) => k + 1);
      playSoundEffect('finish', false);
      return;
    }
    setQuestionIndex((prev) => prev + 1);
    setAnswers({});
    setNumberDrafts({ s1: '', s2: '', s3: '' });
  };

  const teamScore = scores.s1 + scores.s2 + scores.s3;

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
                전자칠판 3분할 오프라인 터치 모드
              </h1>
              <p className="text-xs text-[var(--muted)]">
                태블릿 없이 전자칠판 한 화면에서 3명이 함께 터치로 풀어요
              </p>
            </div>
          </div>

          {phase === 'playing' && (
            <div className="flex items-center gap-2">
              <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-extrabold tabular-nums text-[var(--accent)]">
                팀 점수 {teamScore}점
              </span>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex h-10 items-center gap-1.5 rounded border border-[var(--accent)] bg-[var(--accent)] px-4 text-xs font-extrabold text-white"
              >
                <span>
                  {questionIndex + 1 >= questions.length ? '결과 보기' : '다음 문제'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl px-4 py-5 sm:px-6">
        <ConfettiBurst triggerKey={burstKey} />

        {/* ======================== 1. 시작 전 설정 ======================== */}
        {phase === 'setup' && (
          <section className="mx-auto max-w-2xl space-y-6 rounded border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
            <div>
              <span className="inline-flex rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--accent)]">
                OFFLINE 3-SPLIT
              </span>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[var(--text)]">
                태블릿 없이 바로 시작하는 3분할 퀴즈
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                전자칠판 앞에 3명의 친구가 나란히 서서 각자 자기 칸을 직접 눌러 문제를 풉니다.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {students.map((student) => (
                <div
                  key={student.id}
                  className="flex flex-col items-center gap-2 rounded border border-[var(--border)] bg-[var(--bg)] p-4 text-center"
                >
                  <StudentAvatar student={student} size={64} />
                  <span className="text-sm font-extrabold text-[var(--text)]">
                    {student.name}
                  </span>
                </div>
              ))}
            </div>

            <div>
              <label
                htmlFor="local-quiz-select"
                className="mb-1.5 block text-xs font-extrabold text-[var(--muted)]"
              >
                수업할 문제 세트 선택
              </label>
              <select
                id="local-quiz-select"
                value={activeSet?.id ?? ''}
                onChange={(e) => setSelectedQuizId(e.target.value)}
                className="h-12 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm font-bold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              >
                {quizSets.map((set) => (
                  <option key={set.id} value={set.id}>
                    [{set.subject}] {set.title} ({set.questions.length}문항)
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleStart}
              disabled={questions.length === 0}
              className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-6 text-lg font-extrabold text-white transition-transform active:scale-95 disabled:opacity-40"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>3분할 수업 시작하기</span>
            </button>
          </section>
        )}

        {/* ======================== 2. 진행 화면 ======================== */}
        {phase === 'playing' && currentQuestion && (
          <div className="space-y-5">
            {/* 상단 큰 문제 표시 영역 */}
            <section
              key={currentQuestion.id}
              className="animate-stage-enter rounded border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded border border-[#18181B] bg-[#18181B] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white">
                  Q{questionIndex + 1} / {questions.length}
                </span>
                <button
                  type="button"
                  onClick={() => speakKorean(currentQuestion.prompt)}
                  className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-extrabold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>문제 읽어주기</span>
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <h2 className="text-2xl font-extrabold leading-snug tracking-tight text-[var(--text)] sm:text-3xl">
                  {currentQuestion.prompt}
                </h2>
                {currentQuestion.imageDataUrl && (
                  <div className="flex shrink-0 justify-center rounded border border-[var(--border)] bg-[var(--bg)] p-2">
                    <img
                      src={currentQuestion.imageDataUrl}
                      alt="문제 그림"
                      className="max-h-44 w-auto object-contain"
                    />
                  </div>
                )}
              </div>
            </section>

            {/* 하단 3명 독립 터치 컬럼 */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {students.map((student) => {
                const ans = answers[student.id];
                const draft = numberDrafts[student.id] ?? '';

                return (
                  <section
                    key={student.id}
                    className={`flex flex-col gap-3 rounded border-2 p-4 ${
                      ans?.isCorrect
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    {/* 학생 헤더 */}
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                      <div className="flex items-center gap-2.5">
                        <StudentAvatar
                          student={student}
                          size={46}
                          mood={
                            ans
                              ? ans.isCorrect
                                ? 'excited'
                                : 'oops'
                              : 'idle'
                          }
                          highlighted={Boolean(ans?.isCorrect)}
                        />
                        <span className="text-base font-extrabold text-[var(--text)]">
                          {student.name}
                        </span>
                      </div>
                      <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-sm font-extrabold tabular-nums text-[var(--accent)]">
                        {scores[student.id]}점
                      </span>
                    </div>

                    {/* 응답 결과 또는 터치 입력 패드 */}
                    {ans ? (
                      <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
                        <CheckCircle2
                          className={`h-9 w-9 ${
                            ans.isCorrect ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                          }`}
                          aria-hidden="true"
                        />
                        <p className="text-lg font-extrabold text-[var(--text)]">
                          {ans.isCorrect ? '정답! +10점!' : '아쉬워요! 다음엔 성공!'}
                        </p>
                      </div>
                    ) : (
                      <>
                        {currentQuestion.type === 'ox' && (
                          <div className="grid grid-cols-2 gap-2.5">
                            {(['O', 'X'] as const).map((val) => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => handleSubmit(student.id, val)}
                                className="min-h-[130px] rounded border-2 border-[#18181B] bg-[var(--bg)] text-5xl font-extrabold text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
                              >
                                {val}
                              </button>
                            ))}
                          </div>
                        )}

                        {(currentQuestion.type === 'multiple' ||
                          currentQuestion.type === 'image') && (
                          <div className="grid grid-cols-1 gap-2">
                            {currentQuestion.options.map((opt, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => handleSubmit(student.id, String(idx))}
                                className="flex min-h-[60px] items-center gap-2.5 rounded border-2 border-[#18181B] bg-[var(--bg)] px-3.5 py-2.5 text-left text-base font-extrabold text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
                              >
                                <ShapeMarker index={idx} size={20} />
                                <span className="min-w-0 flex-1">{opt}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {currentQuestion.type === 'number' && (
                          <div className="space-y-2">
                            <div className="flex h-12 items-center justify-center rounded border-2 border-[#18181B] bg-[var(--bg)] text-2xl font-extrabold tabular-nums">
                              {draft || '숫자 입력'}
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(
                                (d) => (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() =>
                                      setNumberDrafts((prev) => ({
                                        ...prev,
                                        [student.id]:
                                          prev[student.id].length >= 4
                                            ? prev[student.id]
                                            : prev[student.id] + d,
                                      }))
                                    }
                                    className="min-h-[48px] rounded border border-[#18181B] bg-[var(--bg)] text-xl font-extrabold tabular-nums active:scale-95"
                                  >
                                    {d}
                                  </button>
                                ),
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setNumberDrafts((prev) => ({
                                    ...prev,
                                    [student.id]: prev[student.id].slice(0, -1),
                                  }))
                                }
                                aria-label="지우기"
                                className="inline-flex min-h-[48px] items-center justify-center rounded border border-[var(--border)] bg-[var(--surface-subtle)]"
                              >
                                <Delete className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setNumberDrafts((prev) => ({
                                    ...prev,
                                    [student.id]:
                                      prev[student.id].length >= 4
                                        ? prev[student.id]
                                        : prev[student.id] + '0',
                                  }))
                                }
                                className="min-h-[48px] rounded border border-[#18181B] bg-[var(--bg)] text-xl font-extrabold tabular-nums active:scale-95"
                              >
                                0
                              </button>
                              <button
                                type="button"
                                disabled={draft.length === 0}
                                onClick={() => handleSubmit(student.id, draft)}
                                className="min-h-[48px] rounded border border-[var(--accent)] bg-[var(--accent)] text-sm font-extrabold text-white disabled:opacity-40"
                              >
                                제출
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================== 3. 종료 시상대 ======================== */}
        {phase === 'finished' && (
          <section className="mx-auto max-w-3xl rounded border border-[var(--border)] bg-[var(--surface)] p-6 text-center sm:p-8">
            <span className="inline-flex rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-extrabold text-[var(--accent)]">
              3분할 수업 완료
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--text)]">
              우리반 모두 정말 잘했어요!
            </h2>
            <p className="mt-2 text-lg font-extrabold tabular-nums text-[var(--accent)]">
              우리반 합계 점수 {teamScore}점
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {students.map((student) => (
                <div
                  key={student.id}
                  className="flex flex-col items-center gap-2 rounded border border-[var(--border)] bg-[var(--bg)] p-5"
                >
                  <StudentAvatar student={student} size={76} mood="excited" highlighted />
                  <p className="text-lg font-extrabold text-[var(--text)]">
                    {student.name}
                  </p>
                  <p className="text-sm font-bold tabular-nums text-[var(--muted)]">
                    {scores[student.id]}점
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-7 flex justify-center gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex min-h-[48px] items-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-6 text-sm font-extrabold text-white"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>한 번 더 풀기</span>
              </button>
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="inline-flex min-h-[48px] items-center rounded border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-bold text-[var(--text)]"
              >
                문제 세트 바꾸기
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
