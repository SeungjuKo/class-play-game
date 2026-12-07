import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Delete,
  Dices,
  Layers,
  Pause,
  RefreshCw,
  ShoppingBag,
  Volume2,
} from 'lucide-react';
import { isArcadeGameType } from '../domain/arcadeEngine';
import { getStudentCoins } from '../domain/shopCatalog';
import { speakKorean } from '../domain/tts';
import {
  loadLastStudentSession,
  saveLastStudentSession,
} from '../data/storage';
import type {
  ClientMessage,
  HostMessage,
  RoomState,
  StudentId,
  StudentProfile,
  TransportStatus,
} from '../domain/types';
import {
  createClientTransport,
  type ClientTransport,
} from '../transport/roomTransport';
import { ArcadeTabletController } from '../components/ArcadeTabletController';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { ShapeMarker } from '../components/ShapeMarker';
import { ShopBoutiquePanel } from '../components/ShopBoutiquePanel';
import { CoinSvg } from '../components/ShopItemArt';
import { StageCurtainTransition } from '../components/StageCurtainTransition';
import { StudentAvatar } from '../components/StudentAvatar';

interface StudentPageProps {
  students: StudentProfile[];
  initialRoomCode: string;
  initialStudentId: StudentId | null;
  onNavigate: (path: string) => void;
}

const VALID_STUDENT_IDS: StudentId[] = ['s1', 's2', 's3'];

const GAME_TITLES: Record<RoomState['gameType'], string> = {
  'gold-quest': 'A1 · 황금 보물상자 쟁탈전',
  fishing: 'A2 · 황금 바다 낚시왕',
  'sky-jump': 'A3 · 하늘 계단 점프',
  'zep-ox': 'A4 · ZEP Quiz 운동장 달리기',
  cafe: 'A5 · 우리반 카페 서빙',
  'tower-defense': 'A6 · 협동 타워 디펜스',
  'red-light': 'A7 · 무궁화 꽃이 피었습니다',
  rocket: '01 · 우주 로켓 협동 탐험',
  board: '02 · 보물섬 얼굴 보드게임',
  cake: '03 · 얼굴 요리사 케이크 쌓기',
  jump: '04 · 통통 점프 정답 잡기',
};

function getConnectionText(status: TransportStatus): string {
  switch (status) {
    case 'online':
      return '칠판과 연결됨';
    case 'local-only':
      return '같은 기기 연결';
    case 'connecting':
      return '칠판 찾는 중';
    case 'error':
      return '연결 확인 필요';
    default:
      return '대기 중';
  }
}

/**
 * 학생 태블릿 컨트롤러 화면 (/play)
 * - 375px 모바일 ~ 태블릿 한 손/두 손 대형 터치 최적화
 */
export function StudentPage({
  students: localStudents,
  initialRoomCode,
  initialStudentId,
  onNavigate,
}: StudentPageProps) {
  const cleanedInitialCode = initialRoomCode.replace(/\D/g, '').slice(0, 4);
  const [roomInput, setRoomInput] = useState<string>(cleanedInitialCode);
  const [activeRoomCode, setActiveRoomCode] = useState<string>(
    cleanedInitialCode.length === 4 ? cleanedInitialCode : '',
  );
  const [selectedStudentId, setSelectedStudentId] = useState<StudentId | null>(
    initialStudentId && VALID_STUDENT_IDS.includes(initialStudentId)
      ? initialStudentId
      : null,
  );
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [transportStatus, setTransportStatus] = useState<TransportStatus>('idle');
  const [reconnectNonce, setReconnectNonce] = useState<number>(0);
  const [numberDraft, setNumberDraft] = useState<string>('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [feedbackBurstKey, setFeedbackBurstKey] = useState<number>(0);
  const [curtainKey, setCurtainKey] = useState<number>(0);
  const [curtainTitle, setCurtainTitle] = useState<string>('');
  const [shopCornerOpen, setShopCornerOpen] = useState<boolean>(false);
  const [lastSession] = useState<{
    roomCode: string;
    studentId: StudentId;
  } | null>(() => loadLastStudentSession());
  const prevPhaseRef = useRef<RoomState['phase'] | null>(null);

  const transportRef = useRef<ClientTransport | null>(null);
  const studentIdRef = useRef<StudentId | null>(selectedStudentId);
  studentIdRef.current = selectedStudentId;
  const lastJoinSentKeyRef = useRef<string | null>(null);

  // 방 코드가 확정되거나 재연결이 요청되면 전송 계층 연결
  useEffect(() => {
    if (activeRoomCode.length !== 4) {
      setRoomState(null);
      setTransportStatus('idle');
      lastJoinSentKeyRef.current = null;
      return;
    }

    const handleHostMessage = (msg: HostMessage) => {
      if (msg.type === 'STATE_SYNC') {
        setRoomState(msg.state);
      }
    };

    const transport = createClientTransport(
      activeRoomCode,
      handleHostMessage,
      setTransportStatus,
    );
    transportRef.current = transport;
    lastJoinSentKeyRef.current = null;

    // 초기 상태 요청 (URL에 student가 이미 있으면 JOIN도 1회만 전송)
    const currentId = studentIdRef.current;
    if (currentId) {
      lastJoinSentKeyRef.current = `${activeRoomCode}-${reconnectNonce}-${currentId}`;
      transport.send({ type: 'JOIN', studentId: currentId });
      transport.send({ type: 'REQUEST_STATE', studentId: currentId });
    } else {
      transport.send({ type: 'REQUEST_STATE' });
    }

    return () => {
      transport.destroy();
      transportRef.current = null;
    };
  }, [activeRoomCode, reconnectNonce]);

  // 학생을 나중에 선택했을 때 JOIN + 상태 요청 전송 (초기 마운트 중복 전송 방지) + 마지막 입장 세션 저장
  useEffect(() => {
    if (!selectedStudentId || activeRoomCode.length !== 4) {
      return;
    }
    saveLastStudentSession({
      roomCode: activeRoomCode,
      studentId: selectedStudentId,
    });

    if (!transportRef.current) {
      return;
    }
    const joinKey = `${activeRoomCode}-${reconnectNonce}-${selectedStudentId}`;
    if (lastJoinSentKeyRef.current === joinKey) {
      return;
    }
    lastJoinSentKeyRef.current = joinKey;
    transportRef.current.send({ type: 'JOIN', studentId: selectedStudentId });
    transportRef.current.send({
      type: 'REQUEST_STATE',
      studentId: selectedStudentId,
    });
  }, [selectedStudentId, activeRoomCode, reconnectNonce]);

  // 문항이 바뀌면 숫자 패드 입력값 초기화
  useEffect(() => {
    setNumberDraft('');
  }, [roomState?.currentQuestionIndex, roomState?.phase]);

  // 로비 -> 문제 시작 시 짧은 천막 열림 연출 발동 + 열려 있던 상점 코너 자동 닫기
  useEffect(() => {
    const nextPhase = roomState?.phase ?? null;
    if (nextPhase === 'question') {
      setShopCornerOpen(false);
    }
    if (
      prevPhaseRef.current === 'lobby' &&
      nextPhase === 'question' &&
      roomState
    ) {
      setCurtainTitle(GAME_TITLES[roomState.gameType]);
      setCurtainKey((k) => k + 1);
    }
    prevPhaseRef.current = nextPhase;
  }, [roomState?.phase, roomState?.gameType, roomState]);

  const availableStudents = useMemo(
    () => (roomState?.students && roomState.students.length > 0 ? roomState.students : localStudents),
    [roomState?.students, localStudents],
  );

  const myProfile = useMemo(
    () => availableStudents.find((s) => s.id === selectedStudentId) ?? null,
    [availableStudents, selectedStudentId],
  );

  const handleRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) {
      setCodeError('전자칠판에 보이는 4자리 숫자 코드를 입력해 주세요.');
      return;
    }
    setCodeError(null);
    setActiveRoomCode(cleaned);
  };

  const handleSelectStudent = (studentId: StudentId) => {
    setSelectedStudentId(studentId);
  };

  const handleResetRoomCode = () => {
    setActiveRoomCode('');
    setSelectedStudentId(null);
    setRoomState(null);
    setCodeError(null);
  };

  const handleRefreshState = () => {
    if (!roomState || transportStatus === 'error') {
      setReconnectNonce((n) => n + 1);
      return;
    }
    if (!transportRef.current) return;
    if (selectedStudentId) {
      transportRef.current.send({ type: 'JOIN', studentId: selectedStudentId });
      transportRef.current.send({
        type: 'REQUEST_STATE',
        studentId: selectedStudentId,
      });
    } else {
      transportRef.current.send({ type: 'REQUEST_STATE' });
    }
  };

  const handleSendMessage = (msg: ClientMessage) => {
    transportRef.current?.send(msg);
  };

  const handleSubmitAnswer = (value: string) => {
    if (!selectedStudentId || !transportRef.current) return;
    transportRef.current.send({
      type: 'SUBMIT_ANSWER',
      studentId: selectedStudentId,
      value,
    });
  };

  const handleTriggerAction = (action: 'ROLL_DICE' | 'THROW_CAKE') => {
    if (!selectedStudentId || !transportRef.current) return;
    setFeedbackBurstKey((k) => k + 1);
    transportRef.current.send({
      type: 'TRIGGER_ACTION',
      studentId: selectedStudentId,
      action,
    });
  };

  const handleNumberKey = (digit: string) => {
    setNumberDraft((prev) => (prev.length >= 4 ? prev : prev + digit));
  };

  const handleNumberBackspace = () => {
    setNumberDraft((prev) => prev.slice(0, -1));
  };

  const handleNumberSubmit = () => {
    if (numberDraft.trim().length === 0) return;
    handleSubmitAnswer(numberDraft.trim());
  };

  // 현재 문항 및 내 응답 상태 계산
  const currentQuestion = roomState?.questions[roomState.currentQuestionIndex];
  const myAnswer =
    selectedStudentId && roomState ? roomState.answers[selectedStudentId] : undefined;
  const myScore =
    selectedStudentId && roomState ? roomState.studentScores[selectedStudentId] ?? 0 : 0;

  const canAnswerCurrent =
    roomState?.phase === 'question' &&
    Boolean(currentQuestion) &&
    (roomState.gameType === 'jump' ? !myAnswer?.isCorrect : !myAnswer);

  const isPendingRoll =
    roomState?.phase === 'action' &&
    roomState.gameType === 'board' &&
    selectedStudentId !== null &&
    roomState.gameState.board.pendingRollIds.includes(selectedStudentId);

  const isPendingThrow =
    roomState?.phase === 'action' &&
    roomState.gameType === 'cake' &&
    selectedStudentId !== null &&
    roomState.gameState.cake.pendingThrowIds.includes(selectedStudentId);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 상단 콤팩트 헤더 */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex h-10 items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>나가기</span>
          </button>

          <div className="flex items-center gap-2">
            {activeRoomCode && (
              <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[var(--text)]">
                방 {activeRoomCode}
              </span>
            )}
            {myProfile && (
              <div className="flex items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1">
                <span className="text-xs font-extrabold text-[var(--text)]">
                  {myProfile.name}
                </span>
                {roomState && (
                  <span className="text-xs font-bold tabular-nums text-[var(--accent)]">
                    {myScore}점
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main
        className={`mx-auto flex flex-col gap-5 px-4 py-6 ${
          shopCornerOpen ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        {/* ======================== 단계 1: 방 코드 입력 ======================== */}
        {activeRoomCode.length !== 4 && (
          <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              STEP 01 · 방 입장
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--text)]">
              전자칠판 방 코드를 입력해요
            </h1>
            <p className="mt-1.5 text-sm text-[var(--muted)]">
              교실 앞 화면에 적힌 숫자 4자리를 입력해 주세요.
            </p>

            <form onSubmit={handleRoomSubmit} className="mt-6 space-y-4">
              {lastSession && (
                <button
                  type="button"
                  onClick={() => {
                    setRoomInput(lastSession.roomCode);
                    setActiveRoomCode(lastSession.roomCode);
                    setSelectedStudentId(lastSession.studentId);
                  }}
                  className="flex min-h-[68px] w-full flex-col items-center justify-center gap-0.5 rounded border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-center transition-transform active:scale-95 hover:bg-[var(--accent)] hover:text-white"
                >
                  <span className="text-xs font-extrabold opacity-80">
                    방금 들어갔던 교실로 원클릭 복귀
                  </span>
                  <span className="text-lg font-extrabold tabular-nums">
                    방 {lastSession.roomCode} ·{' '}
                    {localStudents.find((s) => s.id === lastSession.studentId)?.name ??
                      lastSession.studentId}
                    (이)로 바로 다시 들어가기
                  </span>
                </button>
              )}

              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={roomInput}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setRoomInput(next);
                  if (codeError) setCodeError(null);
                }}
                placeholder="4자리 숫자"
                aria-label="4자리 방 코드"
                className="h-16 w-full rounded border-2 border-[var(--border)] bg-[var(--bg)] px-4 text-center text-3xl font-extrabold tracking-[0.28em] tabular-nums text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
              {codeError && (
                <p className="text-xs font-bold text-[var(--accent)]">{codeError}</p>
              )}

              <button
                type="submit"
                className="min-h-[64px] w-full rounded border border-[var(--accent)] bg-[var(--accent)] px-6 py-4 text-lg font-extrabold text-[var(--accent-text)] transition-colors hover:opacity-95"
              >
                방 들어가기
              </button>
            </form>
          </section>
        )}

        {/* ======================== 단계 2: 내 얼굴 선택 ======================== */}
        {activeRoomCode.length === 4 && !selectedStudentId && (
          <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                STEP 02 · 내 캐릭터 고르기
              </p>
              <span className="text-xs font-semibold text-[var(--muted)]">
                {getConnectionText(transportStatus)}
              </span>
            </div>

            {/* 호스트 상태를 수신하기 전에는 태블릿 로컬 기본값 대신 로딩/오류 안내만 표시 */}
            {!roomState ? (
              <div className="mt-6 flex flex-col items-center gap-4 rounded border border-[var(--border)] bg-[var(--bg)] px-5 py-8 text-center">
                {transportStatus === 'error' ? (
                  <>
                    <span className="inline-flex rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-extrabold tabular-nums text-[var(--accent)]">
                      연결 실패 · 방 {activeRoomCode}
                    </span>
                    <h1 className="text-xl font-extrabold tracking-tight text-[var(--text)]">
                      전자칠판 방(코드{' '}
                      <span className="tabular-nums">{activeRoomCode}</span>)에
                      연결할 수 없어요.
                    </h1>
                    <p className="text-sm font-medium text-[var(--muted)]">
                      전자칠판 화면이 열려 있는지 확인해 주세요.
                    </p>
                  </>
                ) : (
                  <>
                    <span className="inline-flex rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-extrabold tabular-nums text-[var(--muted)]">
                      방 {activeRoomCode} 연결 중
                    </span>
                    <h1 className="text-xl font-extrabold tracking-tight text-[var(--text)]">
                      전자칠판에서 우리반 친구들을 불러오는 중...
                    </h1>
                    <p className="text-sm font-medium text-[var(--muted)]">
                      선생님 기기에 등록된 우리반 얼굴과 이름을 가져오고 있어요.
                    </p>
                  </>
                )}

                <div className="mt-2 flex w-full max-w-sm flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleRefreshState}
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-4 py-3 text-sm font-extrabold text-[var(--accent-text)] transition-transform active:scale-95 hover:opacity-95"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>다시 연결</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetRoomCode}
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                  >
                    방 코드 다시 입력
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--text)]">
                  내 얼굴과 이름을 눌러 주세요
                </h1>

                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {roomState.students.map((student) => (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => handleSelectStudent(student.id)}
                      className="flex min-h-[120px] flex-row items-center gap-4 rounded border-2 border-[var(--border)] bg-[var(--bg)] p-4 text-left transition-all active:scale-95 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] sm:flex-col sm:justify-center sm:py-6 sm:text-center"
                    >
                      <StudentAvatar student={student} size={72} />
                      <div>
                        <p className="text-xl font-extrabold text-[var(--text)]">
                          {student.name}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-[var(--muted)]">
                          눌러서 입장하기
                        </p>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="mt-5 flex justify-between border-t border-[var(--border)] pt-4">
                  <button
                    type="button"
                    onClick={handleResetRoomCode}
                    className="text-xs font-bold text-[var(--muted)] underline underline-offset-4"
                  >
                    다른 방 코드 입력
                  </button>
                  <button
                    type="button"
                    onClick={handleRefreshState}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>칠판 다시 연결</span>
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {/* ======================== 단계 3: 입장 완료 후 게임 화면 ======================== */}
        {activeRoomCode.length === 4 && selectedStudentId && myProfile && (
          <>
            {/* 호스트 상태를 아직 수신하지 못한 경우 (연결 중 / 오류 / 방 응답 대기) */}
            {!roomState && (
              <section className="flex flex-col items-center gap-5 rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-10 text-center">
                <StudentAvatar student={myProfile} size={88} />

                {transportStatus === 'error' ? (
                  <div className="space-y-2">
                    <span className="inline-flex rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-extrabold text-[var(--accent)]">
                      연결 실패 · 방 {activeRoomCode}
                    </span>
                    <h1 className="text-xl font-extrabold tracking-tight text-[var(--text)] sm:text-2xl">
                      전자칠판 방에 연결할 수 없어요.
                    </h1>
                    <p className="text-sm font-medium text-[var(--muted)]">
                      방 코드를 다시 확인해 주세요.
                    </p>
                  </div>
                ) : transportStatus === 'connecting' ? (
                  <div className="space-y-2">
                    <span className="inline-flex rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-extrabold text-[var(--muted)]">
                      방 {activeRoomCode} 연결 중
                    </span>
                    <h1 className="text-xl font-extrabold tracking-tight text-[var(--text)] sm:text-2xl">
                      전자칠판에 연결하는 중...
                    </h1>
                    <p className="text-sm font-medium text-[var(--muted)]">
                      잠시만 기다리면 교실 앞 화면과 자동으로 연결돼요.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <span className="inline-flex rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-extrabold text-[var(--muted)]">
                      응답 대기 · 방 {activeRoomCode}
                    </span>
                    <h1 className="text-xl font-extrabold tracking-tight text-[var(--text)] sm:text-2xl">
                      전자칠판 방 응답을 기다리고 있어요
                    </h1>
                    <p className="text-sm font-medium text-[var(--muted)]">
                      방 코드가 맞는지 확인하거나 다시 연결해 주세요.
                    </p>
                  </div>
                )}

                <div className="flex w-full max-w-sm flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleRefreshState}
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-4 py-3 text-sm font-extrabold text-[var(--accent-text)] transition-colors hover:opacity-95"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>다시 연결</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetRoomCode}
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    방 코드 다시 입력
                  </button>
                </div>
              </section>
            )}

            {/* 호스트 연결 완료 후 로비 대기 중 (상점 코너 전환 지원) */}
            {roomState && roomState.phase === 'lobby' && (
              shopCornerOpen ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                      <span className="text-sm font-extrabold text-[var(--text)]">
                        {myProfile.name}의 3D 아바타 상점 코너
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShopCornerOpen(false)}
                      className="inline-flex h-9 items-center gap-1 rounded border border-[#18181B] bg-[#18181B] px-3 text-xs font-extrabold text-white"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>대기실로 돌아가기</span>
                    </button>
                  </div>
                  <ShopBoutiquePanel
                    student={myProfile}
                    compact
                    onBuy={(itemId) =>
                      handleSendMessage({
                        type: 'SHOP_BUY',
                        studentId: selectedStudentId,
                        itemId,
                      })
                    }
                    onEquip={(itemId) =>
                      handleSendMessage({
                        type: 'SHOP_EQUIP',
                        studentId: selectedStudentId,
                        itemId,
                      })
                    }
                  />
                </div>
              ) : (
                <section className="flex flex-col items-center gap-5 rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center">
                  <StudentAvatar student={myProfile} size={104} highlighted />
                  <div>
                    <span className="inline-flex rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-extrabold text-[var(--accent)]">
                      입장 완료 · {getConnectionText(transportStatus)}
                    </span>
                    <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[var(--text)]">
                      {myProfile.name} 친구, 반가워요!
                    </h1>
                    <p className="mt-1.5 text-sm font-medium text-[var(--muted)]">
                      선생님이 게임을 시작할 때까지 기다리거나, 상점에서 3D 캐릭터를 꾸며 보아요!
                    </p>
                  </div>

                  {/* 우리반 아바타 상점 전용 코너 진입 버튼 */}
                  <button
                    type="button"
                    onClick={() => setShopCornerOpen(true)}
                    className="inline-flex min-h-[64px] w-full max-w-md items-center justify-center gap-2.5 rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-5 py-3.5 text-base font-extrabold text-white transition-transform active:scale-95"
                  >
                    <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                    <span>우리반 아바타 상점 들어가기</span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#18181B]/25 px-2 py-0.5 text-xs tabular-nums">
                      <CoinSvg size={14} />
                      {getStudentCoins(myProfile)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRefreshState}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded border border-[var(--border)] bg-[var(--bg)] px-4 py-2 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>화면 새로고침</span>
                  </button>
                </section>
              )
            )}

            {/* 실시간 아케이드 4종 전용 컨트롤러 (gold-quest, fishing, sky-jump, zep-ox) */}
            {roomState &&
              isArcadeGameType(roomState.gameType) &&
              (roomState.phase === 'question' ||
                (roomState.gameType === 'zep-ox' && roomState.phase === 'reveal')) && (
                <ArcadeTabletController
                  roomState={roomState}
                  studentId={selectedStudentId}
                  myProfile={myProfile}
                  onSend={handleSendMessage}
                />
              )}

            {/* 일반 협동 게임 문제 풀이 화면 */}
            {roomState &&
              !isArcadeGameType(roomState.gameType) &&
              roomState.phase === 'question' &&
              currentQuestion && (
              <section
                key={currentQuestion.id}
                className="animate-stage-enter flex flex-col gap-5 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6"
              >
                {/* 문항 번호 + 문제 텍스트 */}
                <div className="space-y-3 border-b border-[var(--border)] pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded border border-[#18181B] bg-[#18181B] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white">
                      문제 {roomState.currentQuestionIndex + 1} / {roomState.questions.length}
                    </span>
                    <span className="text-xs font-bold text-[var(--muted)]">
                      {roomState.gameType === 'jump'
                        ? '틀려도 다시 도전 가능!'
                        : '정답을 골라 눌러요'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2.5">
                    <h2 className="text-xl font-extrabold leading-snug tracking-tight text-[var(--text)] sm:text-2xl">
                      {currentQuestion.prompt}
                    </h2>
                    <button
                      type="button"
                      onClick={() => speakKorean(currentQuestion.prompt)}
                      aria-label="문제 읽어주기"
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-xs font-extrabold text-[var(--text)] active:scale-95 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>듣기</span>
                    </button>
                  </div>

                  {currentQuestion.imageDataUrl && (
                    <div className="flex items-center justify-center overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-2.5">
                      <img
                        src={currentQuestion.imageDataUrl}
                        alt="문제 그림"
                        className="max-h-48 w-auto object-contain"
                      />
                    </div>
                  )}
                </div>

                {/* 점프 게임 오답 재도전 안내 */}
                {roomState.gameType === 'jump' && myAnswer && !myAnswer.isCorrect && (
                  <div className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-center text-sm font-extrabold text-[var(--accent)]">
                    아쉬워요! 다른 답을 눌러서 다시 점프해 봐요!
                  </div>
                )}

                {/* 이미 제출 완료 상태 */}
                {!canAnswerCurrent ? (
                  <div className="flex flex-col items-center gap-3 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-5 py-8 text-center">
                    <CheckCircle2 className="h-10 w-10 text-[var(--accent)]" aria-hidden="true" />
                    <p className="text-xl font-extrabold text-[var(--text)]">
                      {roomState.gameType === 'jump' && myAnswer?.isCorrect
                        ? '정답 풍선을 터뜨렸어요!'
                        : '정답을 보냈어요!'}
                    </p>
                    <p className="text-sm font-medium text-[var(--muted)]">
                      전자칠판과 친구들을 함께 봐요.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* 유형 1: O / X 초대형 2분할 버튼 */}
                    {currentQuestion.type === 'ox' && (
                      <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        <button
                          type="button"
                          onClick={() => handleSubmitAnswer('O')}
                          className="flex min-h-[132px] flex-col items-center justify-center gap-1 rounded border-2 border-[#18181B] bg-[var(--bg)] text-[var(--text)] transition-all active:scale-95 active:border-[var(--accent)] active:bg-[var(--accent)] active:text-white hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                        >
                          <span className="text-5xl font-extrabold leading-none">O</span>
                          <span className="text-sm font-bold">맞아요</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSubmitAnswer('X')}
                          className="flex min-h-[132px] flex-col items-center justify-center gap-1 rounded border-2 border-[#18181B] bg-[var(--bg)] text-[var(--text)] transition-all active:scale-95 active:border-[var(--accent)] active:bg-[var(--accent)] active:text-white hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                        >
                          <span className="text-5xl font-extrabold leading-none">X</span>
                          <span className="text-sm font-bold">아니에요</span>
                        </button>
                      </div>
                    )}

                    {/* 유형 2 & 3: 객관식 / 그림 첨부 2x2 대형 버튼 */}
                    {(currentQuestion.type === 'multiple' ||
                      currentQuestion.type === 'image') && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {currentQuestion.options.map((opt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSubmitAnswer(String(idx))}
                            className="flex min-h-[92px] items-center gap-3.5 rounded border-2 border-[#18181B] bg-[var(--bg)] px-4 py-4 text-left text-lg font-extrabold text-[var(--text)] transition-all active:scale-95 active:border-[var(--accent)] active:bg-[var(--accent)] active:text-white hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                          >
                            <ShapeMarker index={idx} size={26} />
                            <span className="min-w-0 flex-1 leading-snug">{opt}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* 유형 4: 0~9 대형 숫자 패드 */}
                    {currentQuestion.type === 'number' && (
                      <div className="space-y-3">
                        <div className="flex min-h-[68px] items-center justify-center rounded border-2 border-[#18181B] bg-[var(--bg)] px-4 text-center text-4xl font-extrabold tracking-widest tabular-nums text-[var(--text)]">
                          {numberDraft || (
                            <span className="text-lg font-bold tracking-normal text-[var(--muted)]">
                              숫자를 눌러 입력해요
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2.5">
                          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                            <button
                              key={digit}
                              type="button"
                              onClick={() => handleNumberKey(digit)}
                              className="min-h-[64px] rounded border border-[#18181B] bg-[var(--surface)] text-2xl font-extrabold tabular-nums text-[var(--text)] transition-all hover:bg-[var(--surface-subtle)] active:scale-95 active:bg-[var(--accent)] active:text-white"
                            >
                              {digit}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={handleNumberBackspace}
                            aria-label="한 글자 지우기"
                            className="inline-flex min-h-[64px] items-center justify-center gap-1 rounded border border-[var(--border)] bg-[var(--surface-subtle)] text-sm font-extrabold text-[var(--text)] transition-transform active:scale-95 hover:bg-[var(--border)]/40"
                          >
                            <Delete className="h-5 w-5" aria-hidden="true" />
                            <span>지우기</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNumberKey('0')}
                            className="min-h-[64px] rounded border border-[#18181B] bg-[var(--surface)] text-2xl font-extrabold tabular-nums text-[var(--text)] transition-all hover:bg-[var(--surface-subtle)] active:scale-95 active:bg-[var(--accent)] active:text-white"
                          >
                            0
                          </button>
                          <button
                            type="button"
                            onClick={handleNumberSubmit}
                            disabled={numberDraft.length === 0}
                            className="min-h-[64px] rounded border border-[var(--accent)] bg-[var(--accent)] text-base font-extrabold text-[var(--accent-text)] transition-all active:scale-95 hover:opacity-95 disabled:opacity-40"
                          >
                            제출
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {/* 액션 단계: 주사위 굴리기 / 케이크 층 올리기 */}
            {roomState && roomState.phase === 'action' && (
              <section className="animate-stage-enter relative flex flex-col items-center gap-5 overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center">
                <ConfettiBurst triggerKey={feedbackBurstKey} />
                {isPendingRoll ? (
                  <>
                    <StudentAvatar
                      student={myProfile}
                      size={80}
                      costume="board"
                      mood="excited"
                      highlighted
                    />
                    <div>
                      <p className="text-xs font-extrabold text-[var(--accent)]">
                        정답 보너스 액션!
                      </p>
                      <h2 className="mt-1 text-2xl font-extrabold text-[var(--text)]">
                        주사위를 굴려 보물섬을 이동해요!
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTriggerAction('ROLL_DICE')}
                      className="animate-action-pulse inline-flex min-h-[96px] w-full items-center justify-center gap-3 rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-6 py-5 text-2xl font-extrabold text-[var(--accent-text)] transition-transform active:scale-95 hover:opacity-95"
                    >
                      <Dices className="h-8 w-8" aria-hidden="true" />
                      <span>주사위 굴리기</span>
                    </button>
                  </>
                ) : isPendingThrow ? (
                  <>
                    <StudentAvatar
                      student={myProfile}
                      size={80}
                      costume="chef"
                      mood="excited"
                      highlighted
                    />
                    <div>
                      <p className="text-xs font-extrabold text-[var(--accent)]">
                        정답 보너스 액션!
                      </p>
                      <h2 className="mt-1 text-2xl font-extrabold text-[var(--text)]">
                        맛있는 케이크 층을 올려 봐요!
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTriggerAction('THROW_CAKE')}
                      className="animate-action-pulse inline-flex min-h-[96px] w-full items-center justify-center gap-3 rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-6 py-5 text-2xl font-extrabold text-[var(--accent-text)] transition-transform active:scale-95 hover:opacity-95"
                    >
                      <Layers className="h-8 w-8" aria-hidden="true" />
                      <span>케이크 층 올리기</span>
                    </button>
                  </>
                ) : (
                  <>
                    <StudentAvatar student={myProfile} size={76} mood="idle" />
                    <div>
                      <h2 className="text-xl font-extrabold text-[var(--text)]">
                        {roomState.gameType === 'board'
                          ? '친구가 주사위를 굴리고 있어요!'
                          : '친구가 케이크를 쌓고 있어요!'}
                      </h2>
                      <p className="mt-1 text-sm text-[var(--muted)]">
                        교실 앞 전자칠판을 함께 보며 응원해요.
                      </p>
                    </div>
                  </>
                )}
              </section>
            )}

            {/* 정답 공개 화면 (ZEP OX는 ArcadeTabletController 내부에서 결과 표시) */}
            {roomState &&
              roomState.phase === 'reveal' &&
              roomState.gameType !== 'zep-ox' && (
              <section className="animate-stage-enter relative flex flex-col items-center gap-4 overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-9 text-center">
                {myAnswer?.isCorrect && (
                  <ConfettiBurst triggerKey={roomState.currentQuestionIndex + 1} />
                )}
                <StudentAvatar
                  student={myProfile}
                  size={84}
                  mood={myAnswer?.isCorrect ? 'excited' : 'idle'}
                  highlighted={Boolean(myAnswer?.isCorrect)}
                />
                <span
                  className={`rounded border px-3 py-1 text-xs font-extrabold ${
                    myAnswer?.isCorrect
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                  }`}
                >
                  {myAnswer?.isCorrect ? '정답이에요! +10점' : '멋진 도전이었어요!'}
                </span>
                <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text)]">
                  {myAnswer?.isCorrect
                    ? `${myProfile.name} 친구, 정말 잘했어요!`
                    : `다음 문제에서 꼭 맞혀 봐요!`}
                </h2>
                <p className="text-sm font-bold tabular-nums text-[var(--muted)]">
                  내 점수 {myScore}점 · 우리반 팀 점수 {roomState.teamScore}점
                </p>
                <p className="text-xs text-[var(--muted)]">
                  선생님이 다음 문제를 누를 때까지 기다려요.
                </p>
              </section>
            )}

            {/* 게임 종료 화면 (상점 코너 바로 진입 지원) */}
            {roomState && roomState.phase === 'finished' && (
              shopCornerOpen ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                      <span className="text-sm font-extrabold text-[var(--text)]">
                        {myProfile.name}의 3D 아바타 상점 코너
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShopCornerOpen(false)}
                      className="inline-flex h-9 items-center gap-1 rounded border border-[#18181B] bg-[#18181B] px-3 text-xs font-extrabold text-white"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>결과 화면으로</span>
                    </button>
                  </div>
                  <ShopBoutiquePanel
                    student={myProfile}
                    compact
                    onBuy={(itemId) =>
                      handleSendMessage({
                        type: 'SHOP_BUY',
                        studentId: selectedStudentId,
                        itemId,
                      })
                    }
                    onEquip={(itemId) =>
                      handleSendMessage({
                        type: 'SHOP_EQUIP',
                        studentId: selectedStudentId,
                        itemId,
                      })
                    }
                  />
                </div>
              ) : (
                <section className="animate-stage-enter relative flex flex-col items-center gap-4 overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-9 text-center">
                  <ConfettiBurst triggerKey={999} />
                  <StudentAvatar student={myProfile} size={104} mood="excited" highlighted />
                  <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-extrabold text-[var(--accent)]">
                    게임 완료
                  </span>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text)]">
                    {myProfile.name} 친구, 끝까지 정말 최고예요!
                  </h2>
                  <div className="mt-1 flex items-center gap-4 rounded border border-[var(--border)] bg-[var(--bg)] px-5 py-3 text-sm font-bold">
                    <span>
                      내 점수{' '}
                      <strong className="tabular-nums text-[var(--accent)]">
                        {myScore}점
                      </strong>
                    </span>
                    <span className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />
                    <span className="inline-flex items-center gap-1">
                      <CoinSvg size={15} />
                      <strong className="tabular-nums text-[var(--text)]">
                        {getStudentCoins(myProfile)} 코인
                      </strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShopCornerOpen(true)}
                    className="inline-flex min-h-[60px] w-full max-w-md items-center justify-center gap-2 rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-5 py-3 text-base font-extrabold text-white transition-transform active:scale-95"
                  >
                    <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                    <span>방금 받은 코인으로 아바타 상점 가기!</span>
                  </button>

                  <p className="text-xs text-[var(--muted)]">
                    선생님이 다음 게임을 시작하면 자동으로 화면이 바뀌어요.
                  </p>
                </section>
              )
            )}
          </>
        )}
      </main>

      {/* 일시정지 집중 잠금 오버레이 */}
      {roomState?.paused && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-[#18181B]/90 px-6 text-center text-white select-none"
          role="alertdialog"
          aria-modal="true"
          aria-label="수업 일시정지"
        >
          <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[var(--accent)] bg-[var(--accent)] text-white">
            <Pause className="h-10 w-10" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              잠깐! 선생님을 봐 주세요!
            </h2>
            <p className="text-base font-bold text-white/80 sm:text-lg">
              곧 이어서 게임이 시작돼요
            </p>
          </div>
        </div>
      )}

      {/* 태블릿 게임 시작 시 짧은 천막 열림 연출 */}
      <StageCurtainTransition
        openKey={curtainKey}
        gameTitle={curtainTitle}
        subtitle="게임이 시작돼요!"
        compact
      />
    </div>
  );
}
