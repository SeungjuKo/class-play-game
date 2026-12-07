import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BatteryCharging,
  Delete,
  Fish,
  Footprints,
  Shield,
  UtensilsCrossed,
  Volume2,
  Zap,
} from 'lucide-react';
import { speakKorean } from '../domain/tts';
import type {
  ClientMessage,
  QuestionItem,
  RoomState,
  StudentId,
  StudentProfile,
} from '../domain/types';
import { ConfettiBurst } from './ConfettiBurst';
import { CafeFoodSvg } from './games/CafeStage';
import { ShapeMarker } from './ShapeMarker';
import { StudentAvatar } from './StudentAvatar';

interface ArcadeTabletControllerProps {
  roomState: RoomState;
  studentId: StudentId;
  myProfile: StudentProfile;
  onSend: (msg: ClientMessage) => void;
}

function formatTimer(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * 자기주도 아케이드(gold-quest, fishing, sky-jump) 공통 개인 문제 풀이 패드
 */
function PersonalQuestionPad({
  question,
  questionNumber,
  totalQuestions,
  goalText,
  onSubmit,
}: {
  question: QuestionItem;
  questionNumber: number;
  totalQuestions: number;
  goalText: string;
  onSubmit: (value: string) => void;
}) {
  const [numberDraft, setNumberDraft] = useState<string>('');

  useEffect(() => {
    setNumberDraft('');
  }, [question.id, questionNumber]);

  const handleNumberKey = (digit: string) => {
    setNumberDraft((prev) => (prev.length >= 4 ? prev : prev + digit));
  };

  return (
    <section
      key={`${question.id}-${questionNumber}`}
      className="animate-stage-enter flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
    >
      <div className="space-y-2.5 border-b border-[var(--border)] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded border border-[#18181B] bg-[#18181B] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white">
            내 문제 {questionNumber} / {totalQuestions}
          </span>
          <span className="text-xs font-extrabold text-[var(--accent)]">
            {goalText}
          </span>
        </div>

        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg font-extrabold leading-snug tracking-tight text-[var(--text)] sm:text-xl">
            {question.prompt}
          </h2>
          <button
            type="button"
            onClick={() => speakKorean(question.prompt)}
            aria-label="문제 읽어주기"
            className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-extrabold text-[var(--text)] active:scale-95 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>듣기</span>
          </button>
        </div>

        {question.imageDataUrl && (
          <div className="flex items-center justify-center overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-2">
            <img
              src={question.imageDataUrl}
              alt="문제 그림"
              className="max-h-44 w-auto object-contain"
            />
          </div>
        )}
      </div>

      {/* O / X */}
      {question.type === 'ox' && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSubmit('O')}
            className="flex min-h-[120px] flex-col items-center justify-center gap-1 rounded border-2 border-[#18181B] bg-[var(--bg)] text-[var(--text)] transition-all active:scale-95 active:border-[var(--accent)] active:bg-[var(--accent)] active:text-white hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            <span className="text-5xl font-extrabold leading-none">O</span>
            <span className="text-sm font-bold">맞아요</span>
          </button>
          <button
            type="button"
            onClick={() => onSubmit('X')}
            className="flex min-h-[120px] flex-col items-center justify-center gap-1 rounded border-2 border-[#18181B] bg-[var(--bg)] text-[var(--text)] transition-all active:scale-95 active:border-[var(--accent)] active:bg-[var(--accent)] active:text-white hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            <span className="text-5xl font-extrabold leading-none">X</span>
            <span className="text-sm font-bold">아니에요</span>
          </button>
        </div>
      )}

      {/* 객관식 / 그림 */}
      {(question.type === 'multiple' || question.type === 'image') && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {question.options.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSubmit(String(idx))}
              className="flex min-h-[84px] items-center gap-3 rounded border-2 border-[#18181B] bg-[var(--bg)] px-4 py-3 text-left text-base font-extrabold text-[var(--text)] transition-all active:scale-95 active:border-[var(--accent)] active:bg-[var(--accent)] active:text-white hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              <ShapeMarker index={idx} size={24} />
              <span className="min-w-0 flex-1 leading-snug">{opt}</span>
            </button>
          ))}
        </div>
      )}

      {/* 숫자 패드 */}
      {question.type === 'number' && (
        <div className="space-y-2.5">
          <div className="flex min-h-[60px] items-center justify-center rounded border-2 border-[#18181B] bg-[var(--bg)] px-4 text-center text-3xl font-extrabold tracking-widest tabular-nums text-[var(--text)]">
            {numberDraft || (
              <span className="text-base font-bold tracking-normal text-[var(--muted)]">
                숫자를 눌러 입력해요
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleNumberKey(digit)}
                className="min-h-[60px] rounded border border-[#18181B] bg-[var(--surface)] text-2xl font-extrabold tabular-nums text-[var(--text)] transition-transform active:scale-95 active:bg-[var(--accent)] active:text-white"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setNumberDraft((prev) => prev.slice(0, -1))}
              className="inline-flex min-h-[60px] items-center justify-center gap-1 rounded border border-[var(--border)] bg-[var(--surface-subtle)] text-sm font-extrabold text-[var(--text)] active:scale-95"
            >
              <Delete className="h-5 w-5" aria-hidden="true" />
              <span>지우기</span>
            </button>
            <button
              type="button"
              onClick={() => handleNumberKey('0')}
              className="min-h-[60px] rounded border border-[#18181B] bg-[var(--surface)] text-2xl font-extrabold tabular-nums text-[var(--text)] transition-transform active:scale-95 active:bg-[var(--accent)] active:text-white"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => {
                if (numberDraft.trim()) onSubmit(numberDraft.trim());
              }}
              disabled={numberDraft.length === 0}
              className="min-h-[60px] rounded border border-[var(--accent)] bg-[var(--accent)] text-base font-extrabold text-[var(--accent-text)] transition-transform active:scale-95 disabled:opacity-40"
            >
              제출
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * 낚시왕 전용 실시간 좌우 타이밍 바 컨트롤러
 */
function FishingTimingCastPanel({
  castsLeft,
  rodLevel,
  onCatch,
}: {
  castsLeft: number;
  rodLevel: number;
  onCatch: (timingBonus: boolean) => void;
}) {
  const [cursorPos, setCursorPos] = useState<number>(50);
  const posRef = useRef<number>(50);
  const [burstKey, setBurstKey] = useState<number>(0);

  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();
    const animate = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      // 1.35초 주기로 부드럽게 4% ~ 96% 왕복
      const wave = (Math.sin(elapsed * 4.6) + 1) / 2;
      const nextPos = 4 + wave * 92;
      posRef.current = nextPos;
      setCursorPos(nextPos);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const inGoldenZone = cursorPos >= 38 && cursorPos <= 62;

  const handlePull = () => {
    const bonus = posRef.current >= 38 && posRef.current <= 62;
    if (bonus) setBurstKey((k) => k + 1);
    onCatch(bonus);
  };

  return (
    <section className="animate-stage-enter relative flex flex-col gap-5 overflow-hidden rounded border-2 border-[var(--accent)] bg-[var(--surface)] p-5 text-center">
      <ConfettiBurst triggerKey={burstKey} />
      <div className="flex items-center justify-between text-xs font-extrabold">
        <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-[var(--accent)]">
          남은 낚시 기회 {castsLeft}회
        </span>
        <span className="tabular-nums text-[var(--muted)]">
          내 낚싯대 Lv.{rodLevel}
        </span>
      </div>

      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text)]">
          가운데 황금 구간에 맞춰 당겨요!
        </h2>
        <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
          황금 구간(38~62%)에 맞추면 전설의 대어 확률이 크게 올라가요!
        </p>
      </div>

      {/* 실시간 좌우 이동 타이밍 바 */}
      <div className="relative h-14 w-full overflow-hidden rounded border-2 border-[#18181B] bg-[var(--bg)]">
        {/* 중앙 황금 구간 (38% ~ 62%) */}
        <div
          className="absolute inset-y-0 border-x-2 border-[#18181B] bg-[#FDE047]"
          style={{ left: '38%', width: '24%' }}
        />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-extrabold text-[#18181B]">
          대어 구간
        </span>

        {/* 이동 바늘 */}
        <div
          className="absolute inset-y-0 w-3 -translate-x-1/2 border-x border-[#18181B] bg-[var(--accent)]"
          style={{ left: `${cursorPos}%` }}
        />
      </div>

      <button
        type="button"
        onClick={handlePull}
        className={`inline-flex min-h-[96px] w-full items-center justify-center gap-3 rounded border-2 border-[#18181B] px-6 py-5 text-2xl font-extrabold transition-transform active:scale-95 ${
          inGoldenZone
            ? 'bg-[var(--accent)] text-[var(--accent-text)]'
            : 'bg-[#18181B] text-white'
        }`}
      >
        <Fish className="h-8 w-8" aria-hidden="true" />
        <span>낚싯대 당기기!</span>
      </button>
    </section>
  );
}

/**
 * 김킷 · 블루킷 · ZEP 4종 아케이드 전용 태블릿 컨트롤러
 */
export function ArcadeTabletController({
  roomState,
  studentId,
  myProfile,
  onSend,
}: ArcadeTabletControllerProps) {
  const { arcade } = roomState.gameState;
  const [skyQuizMode, setSkyQuizMode] = useState<boolean>(false);
  const [cafeQuizMode, setCafeQuizMode] = useState<boolean>(false);
  const [towerQuizMode, setTowerQuizMode] = useState<boolean>(false);
  const holdTimerRef = useRef<number | null>(null);
  const localZepPosRef = useRef<{ x: number; y: number }>(
    arcade.zepOx.positions[studentId] ?? { x: 50, y: 50 },
  );

  // 호스트 ZEP 위치 동기화
  useEffect(() => {
    const pos = arcade.zepOx.positions[studentId];
    if (pos) {
      localZepPosRef.current = { ...pos };
    }
  }, [arcade.zepOx.positions, studentId]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearInterval(holdTimerRef.current);
      }
    };
  }, []);

  const totalQuestions = Math.max(1, roomState.questions.length);

  /* ======================== 1. GOLD QUEST ======================== */
  if (roomState.gameType === 'gold-quest') {
    const { goldQuest } = arcade;
    const myGold = goldQuest.gold[studentId] ?? 0;
    const pendingChests = goldQuest.pendingChests[studentId];
    const myIdx = (goldQuest.questionIndex[studentId] ?? 0) % totalQuestions;
    const myQuestion = roomState.questions[myIdx];

    return (
      <div className="flex flex-col gap-4">
        {/* 상단 미니 상태 바 */}
        <div className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <span className="tabular-nums text-[var(--accent)]">
            내 금화 {myGold}개
          </span>
          <span className="tabular-nums text-[var(--muted)]">
            남은 시간 {formatTimer(arcade.timeLeftSec)}
          </span>
        </div>

        {pendingChests && pendingChests.length > 0 ? (
          <section className="animate-stage-enter flex flex-col gap-4 rounded border-2 border-[var(--accent)] bg-[var(--surface)] p-5 text-center">
            <div>
              <span className="inline-flex rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-0.5 text-xs font-extrabold text-[var(--accent)]">
                정답 보상!
              </span>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[var(--text)]">
                보물상자 1개를 골라 열어 보세요!
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {pendingChests.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    onSend({
                      type: 'GOLD_PICK_CHEST',
                      studentId,
                      chestIndex: idx,
                    })
                  }
                  className="flex min-h-[132px] flex-col items-center justify-center gap-2 rounded border-2 border-[#18181B] bg-[var(--bg)] p-3 transition-all active:scale-95 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  <svg
                    width="54"
                    height="48"
                    viewBox="0 0 64 56"
                    className="animate-chest-wiggle"
                    style={{ animationDelay: `${idx * 200}ms` }}
                    aria-hidden="true"
                  >
                    <path
                      d="M10 24 C10 10 54 10 54 24 Z"
                      fill="#B45309"
                      stroke="#18181B"
                      strokeWidth="2.6"
                    />
                    <rect
                      x="10"
                      y="24"
                      width="44"
                      height="25"
                      rx="3"
                      fill="#D97706"
                      stroke="#18181B"
                      strokeWidth="2.6"
                    />
                    <rect x="10" y="28" width="44" height="5" fill="#FACC15" />
                    <rect
                      x="26"
                      y="24"
                      width="12"
                      height="13"
                      rx="2"
                      fill="#FFFFFF"
                      stroke="#18181B"
                      strokeWidth="2.2"
                    />
                    <circle cx="32" cy="30.5" r="2.2" fill="#D94826" />
                  </svg>
                  <span className="text-sm font-extrabold tabular-nums text-[var(--text)]">
                    상자 {idx + 1}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : myQuestion ? (
          <PersonalQuestionPad
            question={myQuestion}
            questionNumber={myIdx + 1}
            totalQuestions={totalQuestions}
            goalText="맞히면 보물상자 3개 오픈!"
            onSubmit={(value) =>
              onSend({ type: 'ARCADE_ANSWER', studentId, value })
            }
          />
        ) : null}
      </div>
    );
  }

  /* ======================== 2. FISHING ======================== */
  if (roomState.gameType === 'fishing') {
    const { fishing } = arcade;
    const myWeight = fishing.totalWeight[studentId] ?? 0;
    const myRod = fishing.rodLevel[studentId] ?? 1;
    const myCasts = fishing.pendingCasts[studentId] ?? 0;
    const myIdx = (fishing.questionIndex[studentId] ?? 0) % totalQuestions;
    const myQuestion = roomState.questions[myIdx];

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <span className="tabular-nums text-[var(--accent)]">
            내 어획량 {myWeight} kg (Lv.{myRod})
          </span>
          <span className="tabular-nums text-[var(--muted)]">
            {formatTimer(arcade.timeLeftSec)}
          </span>
        </div>

        {myCasts > 0 ? (
          <FishingTimingCastPanel
            castsLeft={myCasts}
            rodLevel={myRod}
            onCatch={(timingBonus) =>
              onSend({ type: 'FISH_CATCH', studentId, timingBonus })
            }
          />
        ) : myQuestion ? (
          <PersonalQuestionPad
            question={myQuestion}
            questionNumber={myIdx + 1}
            totalQuestions={totalQuestions}
            goalText="맞히면 낚시 기회 +1!"
            onSubmit={(value) =>
              onSend({ type: 'ARCADE_ANSWER', studentId, value })
            }
          />
        ) : null}
      </div>
    );
  }

  /* ======================== 3. SKY JUMP ======================== */
  if (roomState.gameType === 'sky-jump') {
    const { skyJump } = arcade;
    const myHeight = skyJump.height[studentId] ?? 0;
    const myEnergy = skyJump.energy[studentId] ?? 0;
    const myIdx = (skyJump.questionIndex[studentId] ?? 0) % totalQuestions;
    const myQuestion = roomState.questions[myIdx];
    const nextLevel = Math.min(skyJump.platforms.length - 1, myHeight + 1);
    const nextPlatform = skyJump.platforms[nextLevel];

    const showJumpControls = myEnergy > 0 && !skyQuizMode;

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <span className="tabular-nums text-[var(--accent)]">
            현재 {myHeight}층 · 에너지 {myEnergy}칸
          </span>
          <span className="tabular-nums text-[var(--muted)]">
            {formatTimer(arcade.timeLeftSec)}
          </span>
        </div>

        {showJumpControls ? (
          <section className="animate-stage-enter flex flex-col gap-4 rounded border-2 border-[var(--accent)] bg-[var(--surface)] p-5">
            {/* 바로 위층 안전 발판 힌트 미리보기 */}
            {nextPlatform && (
              <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-3.5 text-center">
                <p className="text-xs font-extrabold text-[var(--muted)]">
                  바로 위 <span className="tabular-nums text-[var(--accent)]">{nextLevel}층</span> 안전 발판 위치!
                </p>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {(['왼쪽', '가운데', '오른쪽'] as const).map((label, idx) => {
                    const isSafe = nextPlatform.safeLane === idx;
                    return (
                      <div
                        key={label}
                        className={`flex min-h-[44px] flex-col items-center justify-center rounded border-2 text-xs font-extrabold ${
                          isSafe
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-dashed border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]/50'
                        }`}
                      >
                        <span>
                          {isSafe
                            ? nextPlatform.kind === 'spring'
                              ? '스프링 +2층!'
                              : '안전 발판'
                            : '빈 하늘'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 초대형 3방향 점프 버튼 */}
            <div className="grid grid-cols-3 gap-2.5">
              {([0, 1, 2] as const).map((laneIdx) => {
                const labels = ['왼쪽 점프', '가운데 점프', '오른쪽 점프'];
                return (
                  <button
                    key={laneIdx}
                    type="button"
                    onClick={() =>
                      onSend({ type: 'SKY_JUMP', studentId, lane: laneIdx })
                    }
                    className="flex min-h-[108px] flex-col items-center justify-center gap-1.5 rounded border-2 border-[#18181B] bg-[var(--accent)] px-2 py-4 text-center text-base font-extrabold text-[var(--accent-text)] transition-transform active:scale-95 hover:opacity-95"
                  >
                    <ArrowUp className="h-6 w-6" aria-hidden="true" />
                    <span>{labels[laneIdx]}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setSkyQuizMode(true)}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded border border-[var(--border)] bg-[var(--bg)] px-4 text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <BatteryCharging className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <span>문제 풀고 에너지 더 모으기</span>
            </button>
          </section>
        ) : myQuestion ? (
          <div className="space-y-3">
            {myEnergy > 0 && (
              <button
                type="button"
                onClick={() => setSkyQuizMode(false)}
                className="min-h-[48px] w-full rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-4 text-sm font-extrabold text-[var(--accent)]"
              >
                점프 화면으로 돌아가기 (에너지 {myEnergy}칸)
              </button>
            )}
            <PersonalQuestionPad
              question={myQuestion}
              questionNumber={myIdx + 1}
              totalQuestions={totalQuestions}
              goalText="맞히면 점프 에너지 +3!"
              onSubmit={(value) => {
                onSend({ type: 'ARCADE_ANSWER', studentId, value });
                setSkyQuizMode(false);
              }}
            />
          </div>
        ) : null}
      </div>
    );
  }

  /* ======================== 5. CAFE SERVING ======================== */
  if (roomState.gameType === 'cafe') {
    const { cafe } = arcade;
    const myServed = cafe.served[studentId] ?? 0;
    const myStock = cafe.stock[studentId] ?? 0;
    const myOrder = cafe.customerOrder[studentId] ?? 'bread';
    const myIdx = (cafe.questionIndex[studentId] ?? 0) % totalQuestions;
    const myQuestion = roomState.questions[myIdx];
    const showServe = myStock > 0 && !cafeQuizMode;

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <span className="tabular-nums text-[var(--accent)]">
            서빙 {myServed}회 · 재료 {myStock}개
          </span>
          <span className="tabular-nums text-[var(--muted)]">
            {formatTimer(arcade.timeLeftSec)}
          </span>
        </div>

        {showServe ? (
          <section className="animate-stage-enter flex flex-col items-center gap-4 rounded border-2 border-[var(--accent)] bg-[var(--surface)] p-5 text-center">
            <div className="flex flex-col items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-6 py-4">
              <CafeFoodSvg food={myOrder} size={56} />
              <p className="text-sm font-extrabold text-[var(--text)]">
                손님 주문 도착!
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSend({ type: 'CAFE_SERVE', studentId })}
              className="animate-action-pulse inline-flex min-h-[96px] w-full items-center justify-center gap-3 rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-6 py-5 text-2xl font-extrabold text-white transition-transform active:scale-95"
            >
              <UtensilsCrossed className="h-7 w-7" aria-hidden="true" />
              <span>서빙하기! (재료 {myStock}개)</span>
            </button>

            <button
              type="button"
              onClick={() => setCafeQuizMode(true)}
              className="min-h-[46px] w-full rounded border border-[var(--border)] bg-[var(--bg)] text-sm font-bold text-[var(--text)]"
            >
              문제 풀고 재료 더 채우기
            </button>
          </section>
        ) : myQuestion ? (
          <div className="space-y-3">
            {myStock > 0 && (
              <button
                type="button"
                onClick={() => setCafeQuizMode(false)}
                className="min-h-[48px] w-full rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-4 text-sm font-extrabold text-[var(--accent)]"
              >
                서빙 화면으로 돌아가기 (재료 {myStock}개)
              </button>
            )}
            <PersonalQuestionPad
              question={myQuestion}
              questionNumber={myIdx + 1}
              totalQuestions={totalQuestions}
              goalText="맞히면 카페 재료 +2 충전!"
              onSubmit={(value) => {
                onSend({ type: 'ARCADE_ANSWER', studentId, value });
                setCafeQuizMode(false);
              }}
            />
          </div>
        ) : null}
      </div>
    );
  }

  /* ======================== 6. TOWER DEFENSE ======================== */
  if (roomState.gameType === 'tower-defense') {
    const { towerDefense } = arcade;
    const myEnergy = towerDefense.energy[studentId] ?? 0;
    const myIdx = (towerDefense.questionIndex[studentId] ?? 0) % totalQuestions;
    const myQuestion = roomState.questions[myIdx];
    const showAction = myEnergy > 0 && !towerQuizMode;

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <span className="tabular-nums text-[var(--accent)]">
            WAVE {towerDefense.wave} · 에너지 {myEnergy}
          </span>
          <span className="tabular-nums text-[var(--muted)]">
            {formatTimer(arcade.timeLeftSec)}
          </span>
        </div>

        {showAction ? (
          <section className="animate-stage-enter flex flex-col gap-4 rounded border-2 border-[var(--accent)] bg-[var(--surface)] p-5 text-center">
            <h2 className="text-xl font-extrabold text-[var(--text)]">
              성벽을 지킬 행동을 골라요! (에너지 {myEnergy})
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  onSend({ type: 'TOWER_ACTION', studentId, action: 'build' })
                }
                className="flex min-h-[104px] flex-col items-center justify-center gap-2 rounded border-2 border-[#18181B] bg-[var(--bg)] p-4 text-lg font-extrabold text-[var(--text)] transition-transform active:scale-95 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              >
                <Shield className="h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
                <span>타워 짓기 (+성벽)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onSend({ type: 'TOWER_ACTION', studentId, action: 'beam' })
                }
                className="flex min-h-[104px] flex-col items-center justify-center gap-2 rounded border-2 border-[var(--accent)] bg-[var(--accent)] p-4 text-lg font-extrabold text-white transition-transform active:scale-95"
              >
                <Zap className="h-7 w-7" aria-hidden="true" />
                <span>슬라임 빔 발사!</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTowerQuizMode(true)}
              className="min-h-[46px] w-full rounded border border-[var(--border)] bg-[var(--bg)] text-sm font-bold text-[var(--text)]"
            >
              문제 풀고 에너지 더 충전하기
            </button>
          </section>
        ) : myQuestion ? (
          <div className="space-y-3">
            {myEnergy > 0 && (
              <button
                type="button"
                onClick={() => setTowerQuizMode(false)}
                className="min-h-[48px] w-full rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-4 text-sm font-extrabold text-[var(--accent)]"
              >
                방어 액션 화면으로 돌아가기 (에너지 {myEnergy})
              </button>
            )}
            <PersonalQuestionPad
              question={myQuestion}
              questionNumber={myIdx + 1}
              totalQuestions={totalQuestions}
              goalText="맞히면 수호 에너지 +2!"
              onSubmit={(value) => {
                onSend({ type: 'ARCADE_ANSWER', studentId, value });
                setTowerQuizMode(false);
              }}
            />
          </div>
        ) : null}
      </div>
    );
  }

  /* ======================== 7. RED LIGHT GREEN LIGHT ======================== */
  if (roomState.gameType === 'red-light') {
    const { redLight } = arcade;
    const isRed = redLight.light === 'red';
    const isFrozen = Boolean(redLight.frozen[studentId]);
    const myProgress = redLight.progress[studentId] ?? 0;
    const myIdx = (redLight.questionIndex[studentId] ?? 0) % totalQuestions;
    const myQuestion = roomState.questions[myIdx];

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-extrabold">
          <span className="tabular-nums text-[var(--accent)]">
            달리기 {myProgress}%
          </span>
          <span className="tabular-nums text-[var(--muted)]">
            {formatTimer(arcade.timeLeftSec)}
          </span>
        </div>

        {isFrozen && myQuestion ? (
          <div className="space-y-3">
            <div className="rounded border-2 border-[#2563EB] bg-[#DBEAFE] px-4 py-3 text-center text-sm font-extrabold text-[#1E3A8A]">
              얼음이 되었어요! 문제를 맞히면 얼음이 바로 풀려요!
            </div>
            <PersonalQuestionPad
              question={myQuestion}
              questionNumber={myIdx + 1}
              totalQuestions={totalQuestions}
              goalText="맞히면 얼음 해제!"
              onSubmit={(value) =>
                onSend({ type: 'ARCADE_ANSWER', studentId, value })
              }
            />
          </div>
        ) : (
          <section className="animate-stage-enter flex flex-col gap-5 rounded border border-[var(--border)] bg-[var(--surface)] p-5 text-center">
            <div
              className={`rounded border-2 px-4 py-4 text-xl font-extrabold ${
                isRed
                  ? 'animate-action-pulse border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[#16A34A] bg-[#DCFCE7] text-[#18181B]'
              }`}
            >
              {isRed
                ? `빨간불! 멈춰요! (${redLight.switchInSec}초)`
                : `초록불! 지금 달려요! (${redLight.switchInSec}초)`}
            </div>

            <button
              type="button"
              onClick={() => onSend({ type: 'RED_LIGHT_STEP', studentId })}
              className={`inline-flex min-h-[120px] w-full items-center justify-center gap-3 rounded border-2 border-[#18181B] px-6 py-6 text-2xl font-extrabold transition-transform active:scale-95 ${
                isRed
                  ? 'bg-[var(--surface-subtle)] text-[var(--muted)]'
                  : 'bg-[var(--accent)] text-white'
              }`}
            >
              <Footprints className="h-8 w-8" aria-hidden="true" />
              <span>앞으로 달리기!</span>
            </button>
          </section>
        )}
      </div>
    );
  }

  /* ======================== 4. ZEP OX ======================== */
  const { zepOx } = arcade;
  const currentQuestion = roomState.questions[roomState.currentQuestionIndex];
  const myPos = zepOx.positions[studentId] ?? { x: 50, y: 50 };
  const isEliminated =
    zepOx.roundSolved && zepOx.eliminatedIds.includes(studentId);
  const isSurvivor = zepOx.roundSolved && !isEliminated;

  const moveBy = (dx: number, dy: number) => {
    if (zepOx.roundSolved) return;
    const nextX = Math.max(6, Math.min(94, localZepPosRef.current.x + dx));
    const nextY = Math.max(6, Math.min(94, localZepPosRef.current.y + dy));
    localZepPosRef.current = { x: nextX, y: nextY };
    onSend({ type: 'ZEP_MOVE', studentId, x: nextX, y: nextY });
  };

  const startHoldMove = (dx: number, dy: number) => {
    moveBy(dx, dy);
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
    }
    holdTimerRef.current = window.setInterval(() => {
      moveBy(dx, dy);
    }, 140);
  };

  const stopHoldMove = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const jumpToZoneCenter = (zoneIndex: number, totalZones: number) => {
    if (zepOx.roundSolved) return;
    let x = 50;
    let y = 50;
    if (totalZones <= 2) {
      x = zoneIndex === 0 ? 25 : 75;
      y = 50;
    } else if (totalZones === 3) {
      x = zoneIndex === 0 ? 17 : zoneIndex === 1 ? 50 : 83;
      y = 50;
    } else {
      x = zoneIndex % 2 === 0 ? 25 : 75;
      y = zoneIndex < 2 ? 25 : 75;
    }
    localZepPosRef.current = { x, y };
    onSend({ type: 'ZEP_MOVE', studentId, x, y });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 상단 문제 + 카운트다운 */}
      <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded border border-[#18181B] bg-[#18181B] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white">
            문제 {roomState.currentQuestionIndex + 1} / {totalQuestions}
          </span>
          <span
            className={`rounded border px-2.5 py-0.5 text-sm font-extrabold tabular-nums ${
              zepOx.roundSecondsLeft <= 3 && !zepOx.roundSolved
                ? 'animate-action-pulse border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)]'
            }`}
          >
            {zepOx.roundSolved ? '판정 완료' : `${zepOx.roundSecondsLeft}초`}
          </span>
        </div>

        {currentQuestion && (
          <div className="mt-2.5 flex items-start justify-between gap-2">
            <h2 className="text-lg font-extrabold leading-snug text-[var(--text)]">
              {currentQuestion.prompt}
            </h2>
            <button
              type="button"
              onClick={() => speakKorean(currentQuestion.prompt)}
              aria-label="문제 읽어주기"
              className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-extrabold text-[var(--text)] active:scale-95 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>듣기</span>
            </button>
          </div>
        )}
      </section>

      {zepOx.roundSolved ? (
        <section className="animate-stage-enter relative flex flex-col items-center gap-3 overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center">
          {isSurvivor && (
            <ConfettiBurst triggerKey={roomState.currentQuestionIndex + 1} />
          )}
          <StudentAvatar
            student={myProfile}
            size={84}
            mood={isSurvivor ? 'excited' : 'oops'}
            highlighted={isSurvivor}
          />
          <span
            className={`rounded border px-3 py-1 text-xs font-extrabold ${
              isSurvivor
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]'
            }`}
          >
            {isSurvivor ? '정답 구역 생존! +20점' : '아쉬워요! 바닥이 열렸어요'}
          </span>
          <p className="text-lg font-extrabold text-[var(--text)]">
            {isSurvivor
              ? `${myProfile.name} 친구, 정확하게 달려갔어요!`
              : '다음 문제에서 정답 구역으로 달려가 봐요!'}
          </p>
        </section>
      ) : (
        <section className="flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4">
          {/* 구역 빠른 이동 버튼 (저학년 배려) */}
          <div>
            <p className="mb-2 text-xs font-extrabold text-[var(--muted)]">
              정답 구역으로 바로 뛰어갈 수 있어요!
            </p>
            <div className="grid grid-cols-2 gap-2">
              {zepOx.zones.map((zone) => (
                <button
                  key={zone.index}
                  type="button"
                  onClick={() => jumpToZoneCenter(zone.index, zepOx.zones.length)}
                  className="flex min-h-[60px] items-center justify-center gap-2 rounded border-2 border-[#18181B] bg-[var(--bg)] px-3 py-2 text-base font-extrabold text-[var(--text)] transition-all active:scale-95 active:border-[var(--accent)] active:bg-[var(--accent)] active:text-white hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  {zepOx.zones.length > 2 && (
                    <ShapeMarker index={zone.index} size={18} />
                  )}
                  <span className="truncate">{zone.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 초대형 4방향 조이스틱/방향 패드 */}
          <div className="border-t border-[var(--border)] pt-3">
            <div className="mb-2 flex items-center justify-between text-xs font-bold text-[var(--muted)]">
              <span>방향 패드로 자유롭게 달리기 (꾹 누르면 연속 이동)</span>
              <span className="tabular-nums">
                위치 ({Math.round(myPos.x)}, {Math.round(myPos.y)})
              </span>
            </div>

            <div className="mx-auto grid max-w-[260px] grid-cols-3 gap-2">
              <div />
              <button
                type="button"
                onPointerDown={() => startHoldMove(0, -14)}
                onPointerUp={stopHoldMove}
                onPointerLeave={stopHoldMove}
                onPointerCancel={stopHoldMove}
                aria-label="위로 이동"
                className="flex min-h-[68px] items-center justify-center rounded border-2 border-[#18181B] bg-[var(--surface-subtle)] text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
              >
                <ArrowUp className="h-7 w-7" aria-hidden="true" />
              </button>
              <div />

              <button
                type="button"
                onPointerDown={() => startHoldMove(-14, 0)}
                onPointerUp={stopHoldMove}
                onPointerLeave={stopHoldMove}
                onPointerCancel={stopHoldMove}
                aria-label="왼쪽으로 이동"
                className="flex min-h-[68px] items-center justify-center rounded border-2 border-[#18181B] bg-[var(--surface-subtle)] text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
              >
                <ArrowLeft className="h-7 w-7" aria-hidden="true" />
              </button>

              <div className="flex items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)]">
                <StudentAvatar student={myProfile} size={42} />
              </div>

              <button
                type="button"
                onPointerDown={() => startHoldMove(14, 0)}
                onPointerUp={stopHoldMove}
                onPointerLeave={stopHoldMove}
                onPointerCancel={stopHoldMove}
                aria-label="오른쪽으로 이동"
                className="flex min-h-[68px] items-center justify-center rounded border-2 border-[#18181B] bg-[var(--surface-subtle)] text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
              >
                <ArrowRight className="h-7 w-7" aria-hidden="true" />
              </button>

              <div />
              <button
                type="button"
                onPointerDown={() => startHoldMove(0, 14)}
                onPointerUp={stopHoldMove}
                onPointerLeave={stopHoldMove}
                onPointerCancel={stopHoldMove}
                aria-label="아래로 이동"
                className="flex min-h-[68px] items-center justify-center rounded border-2 border-[#18181B] bg-[var(--surface-subtle)] text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
              >
                <ArrowDown className="h-7 w-7" aria-hidden="true" />
              </button>
              <div />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
