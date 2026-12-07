import type { QuestionItem, RoomState } from '../../domain/types';
import { ShapeMarker } from '../ShapeMarker';
import { StudentAvatar } from '../StudentAvatar';

interface JumpStageProps {
  state: RoomState;
}

function getBalloonTargets(question: QuestionItem | undefined): {
  label: string;
  index: number;
  showMarker: boolean;
}[] {
  if (!question) return [];

  if (question.type === 'ox') {
    return [
      { label: 'O', index: 0, showMarker: false },
      { label: 'X', index: 1, showMarker: false },
    ];
  }

  if (question.type === 'number') {
    return [
      {
        label: '숫자 정답 풍선',
        index: 0,
        showMarker: false,
      },
    ];
  }

  return question.options.map((opt, index) => ({
    label: opt,
    index,
    showMarker: true,
  }));
}

/**
 * 04 통통 점프 정답 잡기 무대
 * - 상단 풍선/구름 타깃 (O/X, 객관식, 그림, 숫자 모두 대응)
 * - 하단 3명 얼굴 캐릭터가 응답할 때마다 점프 애니메이션 + 정답 풍선 팝
 */
export function JumpStage({ state }: JumpStageProps) {
  const { jump } = state.gameState;
  const currentQuestion = state.questions[state.currentQuestionIndex];
  const targets = getBalloonTargets(currentQuestion);

  const latestJumpByStudent = new Map<
    string,
    { optionIndex: number; isCorrect: boolean; seq: number }
  >();
  for (const action of jump.recentJumps) {
    latestJumpByStudent.set(action.studentId, action);
  }

  return (
    <div className="flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-xs font-semibold tabular-nums text-[var(--muted)]">
            04
          </span>
          <h3 className="text-base font-bold tracking-tight text-[var(--text)]">
            통통 점프 정답 잡기
          </h3>
        </div>
        <span className="text-xs font-medium text-[var(--muted)]">
          틀려도 다시 점프해서 정답 풍선을 터뜨릴 수 있어요
        </span>
      </div>

      {/* 무대 본체 */}
      <div className="flex min-h-[260px] flex-col justify-between gap-6 rounded border border-[var(--border)] bg-[var(--bg)] p-4 sm:p-5">
        {/* 상단 풍선 타깃 영역 */}
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5">
          {targets.map((target) => {
            const isPopped = jump.poppedOptionIndex === target.index;
            const isRevealedCorrect =
              state.phase === 'reveal' &&
              currentQuestion &&
              ((currentQuestion.type === 'ox' &&
                ((target.index === 0 && currentQuestion.correctAnswer === 'O') ||
                  (target.index === 1 && currentQuestion.correctAnswer === 'X'))) ||
                ((currentQuestion.type === 'multiple' ||
                  currentQuestion.type === 'image') &&
                  Number(currentQuestion.correctAnswer) === target.index) ||
                currentQuestion.type === 'number');

            return (
              <div
                key={`${currentQuestion?.id ?? 'q'}-${target.index}`}
                className="flex flex-col items-center"
              >
                <div
                  className={`flex min-h-[78px] min-w-[104px] max-w-[190px] flex-col items-center justify-center gap-1 rounded-full border-2 px-4 py-3 text-center transition-colors ${
                    isPopped
                      ? 'animate-balloon-pop border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : isRevealedCorrect
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                        : 'border-[#18181B] bg-[var(--surface)] text-[var(--text)]'
                  }`}
                >
                  {target.showMarker && (
                    <ShapeMarker
                      index={target.index}
                      size={18}
                      active={Boolean(isRevealedCorrect && !isPopped)}
                    />
                  )}
                  <span className="text-sm font-extrabold leading-tight sm:text-base">
                    {currentQuestion?.type === 'number' &&
                    (isPopped || state.phase === 'reveal')
                      ? `정답 ${currentQuestion.correctAnswer}`
                      : target.label}
                  </span>
                  {isPopped && (
                    <span className="text-[11px] font-bold">터짐!</span>
                  )}
                </div>
                {/* 풍선 끈 */}
                <span
                  className="h-5 w-px bg-[var(--muted)]/60"
                  aria-hidden="true"
                />
              </div>
            );
          })}
        </div>

        {/* 하단 3명 점프 캐릭터 라인 */}
        <div className="grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-4">
          {state.students.map((student) => {
            const ans = state.answers[student.id];
            const lastJump = latestJumpByStudent.get(student.id);
            const jumpKey = lastJump ? `${student.id}-${lastJump.seq}` : student.id;
            const isCorrect = ans?.isCorrect === true;

            return (
              <div
                key={student.id}
                className="flex flex-col items-center justify-end gap-2"
              >
                <div
                  key={jumpKey}
                  className={lastJump ? 'animate-jump-hop' : ''}
                >
                  <StudentAvatar
                    student={student}
                    size={58}
                    costume="jump"
                    highlighted={isCorrect}
                  />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-[var(--text)]">
                    {student.name}
                  </p>
                  <p
                    className={`text-xs font-semibold ${
                      isCorrect
                        ? 'text-[var(--accent)]'
                        : ans
                          ? 'text-[var(--muted)]'
                          : 'text-[var(--muted)]'
                    }`}
                  >
                    {isCorrect
                      ? '정답 잡기 성공!'
                      : ans
                        ? '다시 점프 도전!'
                        : '점프 준비'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
