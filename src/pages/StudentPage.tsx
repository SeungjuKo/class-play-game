import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Delete,
  Dices,
  Download,
  Gamepad2,
  KeyRound,
  Layers,
  LogOut,
  Pause,
  RefreshCw,
  ShoppingBag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { isArcadeGameType } from '../domain/arcadeEngine';
import {
  equipShopItem,
  getStudentCoins,
  purchaseShopItem,
} from '../domain/shopCatalog';
import { playSoundEffect } from '../domain/sound';
import { speakKorean } from '../domain/tts';
import {
  fetchRosterFromServer,
  loadLastStudentSession,
  loadLoggedInStudentId,
  patchStudentProgressToServer,
  saveLastStudentSession,
  saveLoggedInStudentId,
  saveStudents,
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
import { SoloArcadePanel } from '../components/SoloArcadePanel';
import { StageCurtainTransition } from '../components/StageCurtainTransition';
import { NeonNameTag, StudentAvatar } from '../components/StudentAvatar';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface StudentPageProps {
  students: StudentProfile[];
  initialRoomCode: string;
  initialStudentId: StudentId | null;
  onUpdateStudents: (next: StudentProfile[]) => void;
  onNavigate: (path: string) => void;
}

const VALID_STUDENT_IDS: StudentId[] = ['s1', 's2', 's3'];

const DEFAULT_PIN_BY_ID: Record<StudentId, string> = {
  s1: '1111',
  s2: '2222',
  s3: '3333',
};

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
  onUpdateStudents: _onUpdateStudents,
}: StudentPageProps) {
  void _onUpdateStudents;
  const cleanedInitialCode = initialRoomCode.replace(/\D/g, '').slice(0, 4);
  const directSimStudentId =
    initialStudentId && VALID_STUDENT_IDS.includes(initialStudentId)
      ? initialStudentId
      : null;

  // 서버 최신 로스터 반영 (실패 시 localStudents 폴백 — 절대 로컬 기본값으로 덮어쓰지 않음)
  const [rosterStudents, setRosterStudents] = useState<StudentProfile[]>(localStudents);
  const [rosterLoaded, setRosterLoaded] = useState<boolean>(
    Boolean(directSimStudentId),
  );

  useEffect(() => {
    let cancelled = false;
    void fetchRosterFromServer()
      .then((remote) => {
        if (!cancelled && remote && remote.length > 0) {
          setRosterStudents(remote);
          // 로컬 캐시만 조용히 최신화 (전체 서버 덮어쓰기 syncRosterToServer 절대 호출 금지)
          saveStudents(remote);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setRosterLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 로그인된 학생 ID (교사 시뮬레이션 directSimStudentId는 자동 로그인)
  const [loggedInStudentId, setLoggedInStudentId] = useState<StudentId | null>(
    () => directSimStudentId ?? loadLoggedInStudentId(),
  );
  const [pendingLoginId, setPendingLoginId] = useState<StudentId | null>(null);
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinShakeKey, setPinShakeKey] = useState<number>(0);
  const [homeTab, setHomeTab] = useState<'solo' | 'shop'>('solo');
  const [soloMuted, setSoloMuted] = useState<boolean>(false);
  const [soloPlaying, setSoloPlaying] = useState<boolean>(false);

  // 원촌게임방 PWA 홈 화면 설치 상태
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    const mqlStandalone =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    return iosStandalone || mqlStandalone;
  });
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsStandalone(true);
      setDeferredInstallPrompt(null);
      setInstallGuideOpen(false);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstallAppClick = async () => {
    if (deferredInstallPrompt) {
      try {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsStandalone(true);
        }
        setDeferredInstallPrompt(null);
      } catch {
        setInstallGuideOpen((prev) => !prev);
      }
      return;
    }
    setInstallGuideOpen((prev) => !prev);
  };

  const [roomInput, setRoomInput] = useState<string>(cleanedInitialCode);
  const [activeRoomCode, setActiveRoomCode] = useState<string>(() => {
    const initLoggedIn = directSimStudentId ?? loadLoggedInStudentId();
    return cleanedInitialCode.length === 4 && initLoggedIn ? cleanedInitialCode : '';
  });
  const [selectedStudentId, setSelectedStudentId] = useState<StudentId | null>(
    () => directSimStudentId ?? loadLoggedInStudentId(),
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
  const [lastSession, setLastSession] = useState<{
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
        if (msg.state.students && msg.state.students.length > 0) {
          setRosterStudents(msg.state.students);
          saveStudents(msg.state.students);
        }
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

  // loggedInStudentId가 있으면 방 입장 시 항상 selectedStudentId === loggedInStudentId 정합성 보장
  useEffect(() => {
    if (loggedInStudentId && selectedStudentId !== loggedInStudentId) {
      setSelectedStudentId(loggedInStudentId);
    }
  }, [loggedInStudentId, selectedStudentId]);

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
    () =>
      roomState?.students && roomState.students.length > 0
        ? roomState.students
        : rosterStudents,
    [roomState?.students, rosterStudents],
  );

  const myProfile = useMemo(
    () => availableStudents.find((s) => s.id === (selectedStudentId ?? loggedInStudentId)) ?? null,
    [availableStudents, selectedStudentId, loggedInStudentId],
  );

  const loggedInProfile = useMemo(
    () => rosterStudents.find((s) => s.id === loggedInStudentId) ?? null,
    [rosterStudents, loggedInStudentId],
  );

  const pendingLoginStudent = useMemo(
    () => rosterStudents.find((s) => s.id === pendingLoginId) ?? null,
    [rosterStudents, pendingLoginId],
  );

  // PIN 숫자 키 입력 (4자리 입력 즉시 자동 검증)
  const handlePinDigit = (digit: string) => {
    if (!pendingLoginStudent || pinInput.length >= 4) return;
    const nextPin = pinInput + digit;
    setPinInput(nextPin);
    setPinError(null);
    playSoundEffect('pop', false);

    if (nextPin.length === 4) {
      const expectedPin =
        pendingLoginStudent.pin && pendingLoginStudent.pin.length === 4
          ? pendingLoginStudent.pin
          : DEFAULT_PIN_BY_ID[pendingLoginStudent.id];

      if (nextPin === expectedPin) {
        playSoundEffect('boost', false);
        saveLoggedInStudentId(pendingLoginStudent.id);
        setLoggedInStudentId(pendingLoginStudent.id);
        setSelectedStudentId(pendingLoginStudent.id);
        setPendingLoginId(null);
        setPinInput('');
        setPinError(null);
        // URL에 방 코드가 있었다면 로그인 직후 바로 입장!
        if (cleanedInitialCode.length === 4) {
          setActiveRoomCode(cleanedInitialCode);
        }
      } else {
        playSoundEffect('wrong', false);
        setPinShakeKey((k) => k + 1);
        setPinError('비밀번호가 달라요! 다시 4자리를 눌러 볼까요?');
        window.setTimeout(() => {
          setPinInput('');
        }, 360);
      }
    }
  };

  const handlePinBackspace = () => {
    setPinInput((prev) => prev.slice(0, -1));
    setPinError(null);
  };

  const handleLogoutStudent = () => {
    saveLoggedInStudentId(null);
    saveLastStudentSession(null);
    setLastSession(null);
    setLoggedInStudentId(null);
    setSelectedStudentId(null);
    setActiveRoomCode('');
    setRoomState(null);
    setPendingLoginId(null);
    setPinInput('');
    setPinError(null);
    setHomeTab('solo');
    setSoloPlaying(false);
  };

  // 마이홈 혼자 놀기 3D 오락실 코인 획득 (내 슬롯만 PATCH — 다른 학생 이름/PIN 덮어쓰기 원천 차단)
  const handleHomeEarnCoins = (earnedCoins: number) => {
    if (!loggedInProfile) return;
    const updatedStudent: StudentProfile = {
      ...loggedInProfile,
      coins: getStudentCoins(loggedInProfile) + earnedCoins,
    };
    const next = rosterStudents.map((s) =>
      s.id === loggedInProfile.id ? updatedStudent : s,
    );
    setRosterStudents(next);
    saveStudents(next);
    void patchStudentProgressToServer(updatedStudent);
  };

  // 마이홈(방 미입장) 3D 상점 구매/착용 핸들러 (내 슬롯만 PATCH)
  const handleHomeShopBuy = (itemId: string) => {
    if (!loggedInProfile) return;
    const res = purchaseShopItem(loggedInProfile, itemId);
    if (!res.ok) return;
    const next = rosterStudents.map((s) =>
      s.id === loggedInProfile.id ? res.student : s,
    );
    setRosterStudents(next);
    saveStudents(next);
    void patchStudentProgressToServer(res.student);
  };

  const handleHomeShopEquip = (itemId: string) => {
    if (!loggedInProfile) return;
    const res = equipShopItem(loggedInProfile, itemId);
    if (!res.ok) return;
    const next = rosterStudents.map((s) =>
      s.id === loggedInProfile.id ? res.student : s,
    );
    setRosterStudents(next);
    saveStudents(next);
    void patchStudentProgressToServer(res.student);
  };

  const handleRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) {
      setCodeError('전자칠판에 보이는 4자리 숫자 코드를 입력해 주세요.');
      return;
    }
    setCodeError(null);
    if (loggedInStudentId) {
      setSelectedStudentId(loggedInStudentId);
    }
    setSoloPlaying(false);
    setActiveRoomCode(cleaned);
  };

  const handleSelectStudent = (studentId: StudentId) => {
    setSelectedStudentId(studentId);
  };

  const handleResetRoomCode = () => {
    setActiveRoomCode('');
    setSelectedStudentId(loggedInStudentId);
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
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            {activeRoomCode.length === 4 && (
              <button
                type="button"
                onClick={handleResetRoomCode}
                className="inline-flex h-10 items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>놀이터로</span>
              </button>
            )}
            <span className="text-sm font-extrabold tracking-tight text-[var(--text)]">
              원촌게임방
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isStandalone && (
              <button
                type="button"
                onClick={() => void handleInstallAppClick()}
                className="inline-flex h-10 items-center gap-1.5 rounded border border-[#18181B] bg-[var(--accent-soft)] px-2.5 text-xs font-extrabold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>앱 설치</span>
              </button>
            )}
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

        {/* iOS Safari 등 홈 화면 추가 인라인 안내 배너 */}
        {installGuideOpen && !isStandalone && (
          <div className="border-t border-[var(--border)] bg-[var(--accent-soft)] px-4 py-2.5">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 text-xs font-extrabold text-[var(--text)]">
              <span>
                아이패드·아이폰: 공유 버튼 → &apos;홈 화면에 추가&apos;를 누르면 &apos;원촌게임방&apos; 앱이 생겨요!
              </span>
              <button
                type="button"
                onClick={() => setInstallGuideOpen(false)}
                className="shrink-0 rounded border border-[#18181B] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--text)]"
              >
                닫기
              </button>
            </div>
          </div>
        )}
      </header>

      <main
        className={`mx-auto flex flex-col gap-4 px-4 py-5 ${
          shopCornerOpen || activeRoomCode.length !== 4
            ? 'max-w-5xl'
            : 'max-w-2xl'
        }`}
      >
        {/* ======================== 단계 0: 학생 로그인 (태블릿 풀스크린 느낌의 대형 캐릭터 선택 + 4자리 PIN 패드) ======================== */}
        {!loggedInStudentId && activeRoomCode.length !== 4 && (
          <section className="toy-card flex min-h-[calc(100vh-110px)] flex-col justify-center p-6 sm:p-10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-base font-black tracking-tight text-[var(--accent)] sm:text-lg">
                원촌게임방
              </p>
              {cleanedInitialCode.length === 4 && (
                <span className="rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-extrabold tabular-nums text-[var(--accent)] sm:text-sm">
                  로그인 후 방 {cleanedInitialCode} 자동 입장
                </span>
              )}
            </div>

            {!rosterLoaded ? (
              <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-5 py-14 text-center">
                <RefreshCw
                  className="h-9 w-9 animate-spin text-[var(--accent)]"
                  aria-hidden="true"
                />
                <p className="text-xl font-extrabold text-[var(--text)]">
                  우리반 친구들을 불러오는 중...
                </p>
              </div>
            ) : !pendingLoginStudent ? (
              <div className="flex flex-1 flex-col justify-center py-4 sm:py-6">
                <div className="text-center">
                  <h1 className="text-3xl font-black tracking-tight text-[var(--text)] sm:text-5xl">
                    원촌게임방에 오신 걸 환영해요!
                  </h1>
                  <p className="mt-2.5 text-base font-bold text-[var(--muted)] sm:text-lg">
                    내 캐릭터를 눌러 들어가요!
                  </p>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-6">
                  {rosterStudents.map((student) => (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => {
                        setPendingLoginId(student.id);
                        setPinInput('');
                        setPinError(null);
                      }}
                      className="toy-btn flex min-h-[160px] flex-row items-center gap-5 bg-[var(--bg)] p-6 text-left hover:bg-[var(--accent-soft)] sm:min-h-[310px] sm:flex-col sm:justify-center sm:gap-3 sm:p-7 sm:text-center"
                    >
                      <StudentAvatar student={student} size={114} />
                      <div className="flex flex-col items-start gap-2 sm:items-center">
                        <NeonNameTag student={student} size="lg" />
                        <p className="font-hud inline-flex items-center gap-1.5 rounded-full border-2 border-[#1e293b] bg-[var(--surface)] px-3 py-0.5 text-sm text-[var(--accent)]">
                          <CoinSvg size={15} />
                          <span>{getStudentCoins(student)} 코인</span>
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div
                key={pinShakeKey > 0 ? `pin-shake-${pinShakeKey}` : 'pin-panel'}
                className={`mt-4 flex flex-1 flex-col items-center justify-center gap-5 ${
                  pinShakeKey > 0 ? 'animate-screen-shake' : ''
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingLoginId(null);
                      setPinInput('');
                      setPinError(null);
                    }}
                    className="toy-btn inline-flex h-12 items-center gap-1.5 bg-[var(--bg)] px-4 text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>캐릭터 다시 고르기</span>
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--muted)]">
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>비밀번호 4자리</span>
                  </span>
                </div>

                <div className="flex flex-col items-center gap-2">
                  <StudentAvatar student={pendingLoginStudent} size={104} />
                  <NeonNameTag student={pendingLoginStudent} size="lg" />
                  <p className="text-base font-bold text-[var(--muted)]">
                    {pendingLoginStudent.name}의 비밀번호 4자리를 눌러 주세요!
                  </p>
                </div>

                {/* 4자리 PIN 표시 점 */}
                <div className="flex items-center justify-center gap-4 py-1">
                  {[0, 1, 2, 3].map((slot) => {
                    const filled = slot < pinInput.length;
                    return (
                      <div
                        key={slot}
                        className={`flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] text-2xl font-extrabold tabular-nums transition-colors ${
                          filled
                            ? 'border-[#1e293b] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                        }`}
                      >
                        {filled ? '●' : ''}
                      </div>
                    );
                  })}
                </div>

                {pinError && (
                  <p className="animate-pop-in rounded-2xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2 text-sm font-extrabold text-[var(--accent)]">
                    {pinError}
                  </p>
                )}

                {/* 초1~2학년용 대형 0~9 숫자 PIN 패드 */}
                <div className="grid w-full max-w-sm grid-cols-3 gap-3">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => handlePinDigit(digit)}
                      className="toy-btn font-hud flex h-16 items-center justify-center bg-[var(--surface)] text-3xl text-[var(--text)] hover:bg-[var(--accent-soft)] sm:h-[72px]"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setPinInput('');
                      setPinError(null);
                    }}
                    className="toy-btn flex h-16 items-center justify-center bg-[var(--surface-subtle)] text-sm font-bold text-[var(--muted)] sm:h-[72px]"
                  >
                    전체 지우기
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePinDigit('0')}
                    className="toy-btn font-hud flex h-16 items-center justify-center bg-[var(--surface)] text-3xl text-[var(--text)] hover:bg-[var(--accent-soft)] sm:h-[72px]"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handlePinBackspace}
                    aria-label="한 글자 지우기"
                    className="toy-btn flex h-16 items-center justify-center bg-[var(--surface-subtle)] text-[var(--text)] sm:h-[72px]"
                  >
                    <Delete className="h-7 w-7" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ======================== 단계 1: 로그인 후 한 화면 통합 (수업 방 입구 + 게임 + 내 아바타 꾸미기 상점) ======================== */}
        {loggedInStudentId && loggedInProfile && activeRoomCode.length !== 4 && (
          <div className="flex flex-col gap-4">
            {/* 1) 상단 내 프로필 바 */}
            <section className="toy-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <StudentAvatar student={loggedInProfile} size={62} />
                <div className="flex flex-wrap items-center gap-2.5">
                  <NeonNameTag student={loggedInProfile} size="md" />
                  <span className="font-hud inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[var(--accent-soft)] px-3 py-0.5 text-sm text-[var(--accent)]">
                    <CoinSvg size={15} />
                    <span>{getStudentCoins(loggedInProfile)} 코인</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSoloMuted((prev) => !prev)}
                  aria-label={soloMuted ? '효과음 켜기' : '효과음 끄기'}
                  className={`toy-btn inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold ${
                    soloMuted
                      ? 'bg-[var(--bg)] text-[var(--muted)]'
                      : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  }`}
                >
                  {soloMuted ? (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {soloMuted ? '소리 꺼짐' : '소리 켜짐'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleLogoutStudent}
                  className="toy-btn inline-flex min-h-[42px] items-center gap-1.5 bg-[var(--surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>로그아웃</span>
                </button>
              </div>
            </section>

            {/* 2) 실제 교실 문 일러스트 — 수업 방 입구 */}
            <section className="toy-card relative overflow-hidden bg-[#FFF8EC] p-0">
              {soloPlaying ? (
                <form
                  onSubmit={handleRoomSubmit}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-xl border-2 border-[#1e293b] bg-[#B45309] px-2.5 py-0.5 text-xs font-bold text-[#FEF3C7]">
                      수업 방 입구
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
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
                      placeholder="4자리"
                      aria-label="4자리 방 코드"
                      className="font-hud h-10 w-24 rounded-xl border-2 border-[#1e293b] bg-white px-2 text-center text-lg tracking-[0.2em] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="toy-btn toy-btn-accent inline-flex h-10 items-center justify-center px-4 text-xs font-bold"
                    >
                      들어가기!
                    </button>
                  </div>
                </form>
              ) : (
                <div className="relative">
                  {/* 상단 줄무늬 입구 어닝 차양 */}
                  <svg
                    viewBox="0 0 800 32"
                    preserveAspectRatio="none"
                    className="block h-6 w-full sm:h-7"
                    aria-hidden="true"
                  >
                    {Array.from({ length: 12 }).map((_, idx) => {
                      const w = 800 / 12;
                      const x = idx * w;
                      return (
                        <path
                          key={idx}
                          d={`M${x} 0 H${x + w} V16 A${w / 2} 14 0 0 1 ${x} 16 Z`}
                          fill={idx % 2 === 0 ? '#E25432' : '#FFFDF9'}
                          stroke="#1e293b"
                          strokeWidth="2.2"
                        />
                      );
                    })}
                  </svg>

                  <form
                    onSubmit={handleRoomSubmit}
                    className="flex flex-col items-center justify-between gap-4 px-5 py-4 sm:flex-row sm:px-6 sm:py-5"
                  >
                    {/* 왼쪽: 실제 교실/게임방 아치형 입구 문 일러스트 SVG */}
                    <div className="flex items-center gap-4">
                      <svg
                        viewBox="0 0 112 112"
                        className="h-24 w-24 shrink-0 sm:h-28 sm:w-28"
                        aria-hidden="true"
                      >
                        {/* 바닥 환영 매트 */}
                        <ellipse cx="56" cy="105" rx="44" ry="6" fill="#E6D5BE" />
                        <path
                          d="M28 102 L84 102 L90 109 L22 109 Z"
                          fill="#F59E0B"
                          stroke="#1e293b"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                        />
                        {/* 아치형 나무 문틀 */}
                        <path
                          d="M22 102 V46 A34 34 0 0 1 90 46 V102 Z"
                          fill="#92400E"
                          stroke="#1e293b"
                          strokeWidth="3"
                          strokeLinejoin="round"
                        />
                        {/* 안쪽 밝은 교실 불빛 */}
                        <path
                          d="M29 102 V47 A27 27 0 0 1 83 47 V102 Z"
                          fill="#FEF08A"
                        />
                        {/* 살짝 열린 나무 문짝 (원근감) */}
                        <path
                          d="M29 102 V47 A27 27 0 0 1 68 23 L68 95 L29 102 Z"
                          fill="#D97706"
                          stroke="#1e293b"
                          strokeWidth="2.6"
                          strokeLinejoin="round"
                        />
                        {/* 문짝 창문 */}
                        <path
                          d="M37 46 A12 12 0 0 1 60 40 V57 L37 60 Z"
                          fill="#BAE6FD"
                          stroke="#1e293b"
                          strokeWidth="2.2"
                          strokeLinejoin="round"
                        />
                        {/* 창문 반짝이 선 */}
                        <line
                          x1="42"
                          y1="52"
                          x2="51"
                          y2="43"
                          stroke="#FFFFFF"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                        {/* 황금 문손잡이 */}
                        <circle
                          cx="61"
                          cy="71"
                          r="4.2"
                          fill="#FACC15"
                          stroke="#1e293b"
                          strokeWidth="2"
                        />
                        {/* 문 위 매달린 나무 간판 */}
                        <rect
                          x="20"
                          y="4"
                          width="72"
                          height="20"
                          rx="8"
                          fill="#FFFDF9"
                          stroke="#1e293b"
                          strokeWidth="2.6"
                        />
                        <text
                          x="56"
                          y="17.5"
                          textAnchor="middle"
                          fill="#1e293b"
                          fontSize="11"
                          fontWeight="900"
                        >
                          OPEN
                        </text>
                        {/* 문 옆 반짝이 별 */}
                        <polygon
                          points="96,24 98,29 103,30 99,33 100,38 96,35 92,38 93,33 89,30 94,29"
                          fill="#FACC15"
                          stroke="#1e293b"
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                        />
                      </svg>

                      <div className="space-y-1">
                        <h2 className="game-text-3d-sm font-jua text-2xl tracking-tight text-[#FACC15] sm:text-3xl">
                          수업 방 입구
                        </h2>
                        <p className="text-sm font-bold text-[var(--muted)]">
                          방 번호 4자리를 눌러 문을 열어요!
                        </p>
                      </div>
                    </div>

                    {/* 오른쪽: 4자리 방 번호 입력 + 들어가기 버튼 */}
                    <div className="flex w-full flex-wrap items-center justify-end gap-2.5 sm:w-auto">
                      {lastSession && lastSession.studentId === loggedInProfile.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setRoomInput(lastSession.roomCode);
                            setSelectedStudentId(loggedInProfile.id);
                            setActiveRoomCode(lastSession.roomCode);
                          }}
                          className="toy-btn inline-flex h-13 items-center bg-[var(--accent-soft)] px-4 text-sm font-bold tabular-nums text-[var(--accent)]"
                        >
                          방 {lastSession.roomCode} 재입장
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
                        placeholder="4자리"
                        aria-label="4자리 방 코드"
                        className="font-hud h-14 w-32 rounded-[20px] border-[3px] border-[#1e293b] bg-white px-3 text-center text-2xl tracking-[0.22em] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none sm:w-36"
                      />
                      <button
                        type="submit"
                        className="toy-btn toy-btn-accent inline-flex h-14 flex-1 items-center justify-center px-6 text-lg font-bold sm:flex-none"
                      >
                        들어가기!
                      </button>
                    </div>
                  </form>
                </div>
              )}
              {codeError && (
                <p className="px-5 pb-3 text-xs font-bold text-[var(--accent)]">
                  {codeError}
                </p>
              )}
            </section>

            {/* 3) 하단 메인 코너 탭 2개: 게임 | 내 아바타 꾸미기 상점 */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setHomeTab('solo')}
                className={`toy-btn inline-flex min-h-[58px] items-center justify-center gap-2 px-3 py-2.5 text-base font-bold sm:text-lg ${
                  homeTab === 'solo'
                    ? 'toy-btn-cocoa'
                    : 'bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                <span>게임</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSoloPlaying(false);
                  setHomeTab('shop');
                }}
                className={`toy-btn inline-flex min-h-[58px] items-center justify-center gap-2 px-3 py-2.5 text-base font-bold sm:text-lg ${
                  homeTab === 'shop'
                    ? 'toy-btn-accent'
                    : 'bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                <span>내 아바타 꾸미기 상점</span>
              </button>
            </div>

            {/* 탭 본문 */}
            {homeTab === 'solo' ? (
              <SoloArcadePanel
                student={loggedInProfile}
                muted={soloMuted}
                onEarnCoins={handleHomeEarnCoins}
                onOpenShop={() => {
                  setSoloPlaying(false);
                  setHomeTab('shop');
                }}
                onPlayingChange={setSoloPlaying}
              />
            ) : (
              <ShopBoutiquePanel
                student={loggedInProfile}
                onBuy={handleHomeShopBuy}
                onEquip={handleHomeShopEquip}
              />
            )}
          </div>
        )}

        {/* ======================== 단계 2: 내 얼굴 선택 ======================== */}
        {activeRoomCode.length === 4 && !selectedStudentId && (
          <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[var(--muted)]">
                내 캐릭터 고르기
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
