import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Delete,
  Dices,
  Download,
  Gamepad2,
  Gift,
  KeyRound,
  Layers,
  LogOut,
  Music,
  Pause,
  Pencil,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  claimDailyMissionReward,
  DAILY_MISSIONS,
  getClaimableMissionCount,
  loadDailyMissions,
  recordSoloFinishMission,
  recordTogetherJoinMission,
  type DailyMissionId,
  type DailyMissionState,
} from '../data/dailyMissions';
import { isArcadeGameType } from '../domain/arcadeEngine';
import {
  equipShopItem,
  getStudentCoins,
  purchaseShopItem,
} from '../domain/shopCatalog';
import { playLobbyEnterSound, playSoundEffect, SoundManager } from '../domain/sound';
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
import { AttentionFreezeOverlay } from '../components/AttentionFreezeOverlay';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { ShapeMarker } from '../components/ShapeMarker';
import { ShopBoutiquePanel } from '../components/ShopBoutiquePanel';
import { CoinSvg } from '../components/ShopItemArt';
import { SoloArcadePanel } from '../components/SoloArcadePanel';
import { StageCurtainTransition } from '../components/StageCurtainTransition';
import { StudentAvatar, type AvatarMood } from '../components/StudentAvatar';

const TogetherLobbyHub = lazy(() =>
  import('../components/together/TogetherLobbyHub').then((m) => ({
    default: m.TogetherLobbyHub,
  })),
);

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

const TODAY_MOOD_OPTIONS = [
  { id: 'best', label: '최고야!', badge: '★ 최고야!', color: '#FACC15' },
  { id: 'excited', label: '신나요!', badge: '♪ 신나요!', color: '#F472B6' },
  { id: 'good', label: '좋아요', badge: '♥ 좋아요', color: '#4ADE80' },
  { id: 'cool', label: '멋져요', badge: '◆ 멋져요', color: '#38BDF8' },
  { id: 'curious', label: '궁금해요', badge: '? 궁금해요', color: '#A78BFA' },
  { id: 'sleepy', label: '졸려요', badge: 'Z 졸려요', color: '#94A3B8' },
] as const;

const LOBBY_STATUS_PRESETS = [
  '기분 최고!',
  '오늘 1등 도전!',
  '신나게 놀자!',
  '같이 게임하자!',
  '열심히 할게요!',
  '화이팅!',
] as const;

function getMoodOption(moodId?: string) {
  return TODAY_MOOD_OPTIONS.find((m) => m.id === moodId) ?? null;
}

function resolveAvatarMoodFromTodayMood(todayMood?: string): AvatarMood {
  switch (todayMood) {
    case 'best':
      return 'excited';
    case 'excited':
      return 'jumping';
    case 'good':
      return 'happy';
    case 'cool':
    case 'curious':
    case 'sleepy':
    default:
      return 'idle';
  }
}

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
  const [lobbyView, setLobbyView] = useState<'hub' | 'solo' | 'shop' | 'together'>('hub');
  const [roomDoorOpen, setRoomDoorOpen] = useState<boolean>(false);
  const [avatarBubble, setAvatarBubble] = useState<string>('안녕! 오늘도 신나게 놀자!');
  const [avatarJumping, setAvatarJumping] = useState<boolean>(false);
  const [moodSavedReaction, setMoodSavedReaction] = useState<boolean>(false);
  const avatarJumpTimerRef = useRef<number | null>(null);
  const moodSavedTimerRef = useRef<number | null>(null);
  const pinResetTimerRef = useRef<number | null>(null);
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(() => SoundManager.isBgmEnabled());
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => SoundManager.isSfxEnabled());
  const [soloPlaying, setSoloPlaying] = useState<boolean>(false);
  const soloMuted = !sfxEnabled;

  const handleToggleBgm = () => {
    const next = !bgmEnabled;
    setBgmEnabled(next);
    SoundManager.setBgmEnabled(next);
    if (next) {
      playSoundEffect('pop', !sfxEnabled);
    }
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    SoundManager.setSfxEnabled(next);
    if (next) {
      playSoundEffect('pop', false);
    }
  };

  const AVATAR_GREETINGS = [
    '안녕! 오늘도 신나게 놀자!',
    '점프! 기분 최고야!',
    '같이 게임하러 갈까?',
    '멋진 옷도 입어보자!',
    '우와! 반가워!',
  ];

  const handleTapLobbyAvatar = () => {
    if (lobbyTransition) return;
    playSoundEffect('pop', soloMuted);
    setAvatarJumping(true);
    const pick = AVATAR_GREETINGS[Math.floor(Math.random() * AVATAR_GREETINGS.length)];
    setAvatarBubble(pick);
    bubblePopKeyRef.current += 1;
    setBubblePopKey(bubblePopKeyRef.current);
    if (avatarJumpTimerRef.current !== null) {
      window.clearTimeout(avatarJumpTimerRef.current);
    }
    avatarJumpTimerRef.current = window.setTimeout(() => {
      setAvatarJumping(false);
    }, 650);
  };

  // 메인 로비 말풍선 & 오늘의 기분 편집 모달 상태
  const [statusModalOpen, setStatusModalOpen] = useState<boolean>(false);
  const [statusDraft, setStatusDraft] = useState<string>('');
  const [moodDraft, setMoodDraft] = useState<string>('best');

  // 오늘의 미션 3종 상태 (학생별 · 날짜별 자동 갱신)
  const [missionModalOpen, setMissionModalOpen] = useState<boolean>(false);
  const [missionConfettiKey, setMissionConfettiKey] = useState<number>(0);
  const [dailyMissions, setDailyMissions] = useState<DailyMissionState | null>(() => {
    const initId = directSimStudentId ?? loadLoggedInStudentId();
    return initId ? loadDailyMissions(initId) : null;
  });

  useEffect(() => {
    if (loggedInStudentId) {
      setDailyMissions(loadDailyMissions(loggedInStudentId));
    } else {
      setDailyMissions(null);
      setMissionModalOpen(false);
    }
  }, [loggedInStudentId]);

  const claimableMissionCount = dailyMissions ? getClaimableMissionCount(dailyMissions) : 0;

  const handleClaimDailyMission = (missionId: DailyMissionId) => {
    if (!loggedInStudentId) return;
    const res = claimDailyMissionReward(loggedInStudentId, missionId);
    setDailyMissions(res.state);
    if (res.claimed && res.rewardCoins > 0) {
      playSoundEffect('boost', soloMuted);
      handleHomeEarnCoins(res.rewardCoins);
      setMissionConfettiKey((k) => k + 1);
    }
  };

  // 메인 로비 말풍선 — 3D 캐릭터 머리 움직임을 부드럽게 따라가는 스프링 추적 (lerp 0.14)
  const lobbyAvatarAnchorRef = useRef<HTMLButtonElement | null>(null);
  const lobbyBubbleFollowRef = useRef<HTMLDivElement | null>(null);
  const bubblePopKeyRef = useRef<number>(1);
  const [bubblePopKey, setBubblePopKey] = useState<number>(1);

  // 메인 로비 3개 메뉴 테마 입장 애니메이션 상태 (중복 터치 방지)
  const [lobbyTransition, setLobbyTransition] = useState<{
    target: 'solo' | 'shop' | 'room';
    phase: 'react' | 'cover' | 'reveal';
  } | null>(null);
  const transitionTimersRef = useRef<number[]>([]);

  const clearTransitionTimers = () => {
    for (const id of transitionTimersRef.current) {
      window.clearTimeout(id);
    }
    transitionTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearTransitionTimers();
      if (avatarJumpTimerRef.current !== null) {
        window.clearTimeout(avatarJumpTimerRef.current);
      }
      if (moodSavedTimerRef.current !== null) {
        window.clearTimeout(moodSavedTimerRef.current);
      }
      if (pinResetTimerRef.current !== null) {
        window.clearTimeout(pinResetTimerRef.current);
      }
    };
  }, []);

  const triggerLobbyTransition = (target: 'solo' | 'shop' | 'room') => {
    if (lobbyTransition !== null) return;
    clearTransitionTimers();
    playLobbyEnterSound(target, soloMuted);
    setLobbyTransition({ target, phase: 'react' });

    const t1 = window.setTimeout(() => {
      setLobbyTransition({ target, phase: 'cover' });
    }, 220);

    const coverMs = target === 'shop' ? 820 : 560;
    const totalMs = target === 'shop' ? 1080 : 840;

    const t2 = window.setTimeout(() => {
      if (target === 'solo') {
        setLobbyView('solo');
      } else if (target === 'shop') {
        setSoloPlaying(false);
        setLobbyView('shop');
      } else {
        setSoloPlaying(false);
        setLobbyView('together');
        if (loggedInStudentId) {
          setDailyMissions(recordTogetherJoinMission(loggedInStudentId));
        }
      }
      setLobbyTransition({ target, phase: 'reveal' });
    }, coverMs);

    const t3 = window.setTimeout(() => {
      setLobbyTransition(null);
      transitionTimersRef.current = [];
    }, totalMs);

    transitionTimersRef.current = [t1, t2, t3];
  };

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

  // 로비 / 아바타 상점 / 게임 선택 화면에서 110 BPM 장난감 상자 BGM 자동 크로스페이드
  useEffect(() => {
    if (activeRoomCode.length === 4) {
      SoundManager.stopBgm();
      return;
    }
    if (!soloPlaying) {
      SoundManager.setFeverMode(false);
      SoundManager.startBgm('lobby', !bgmEnabled);
    }
  }, [activeRoomCode, soloPlaying, bgmEnabled, lobbyView]);

  // 메인 로비 말풍선 — 3D 캐릭터 머리 움직임을 부드럽게 따라가는 스프링 추적 (lerp 0.14)
  useEffect(() => {
    if (activeRoomCode.length === 4 || !loggedInStudentId || lobbyView !== 'hub') {
      return;
    }
    let rafId = 0;
    let baselineTop: number | null = null;
    let currentY = 0;

    const tick = () => {
      const anchor = lobbyAvatarAnchorRef.current;
      const follower = lobbyBubbleFollowRef.current;
      if (anchor && follower) {
        const innerAnimated = anchor.querySelector(
          '.animate-cutout-bounce-sway, .animate-celebrate-jump, .animate-jump-hop',
        ) as HTMLElement | null;
        const targetEl = innerAnimated ?? anchor;
        const rect = targetEl.getBoundingClientRect();
        if (baselineTop === null) {
          baselineTop = rect.top;
        }
        const rawDelta = Math.max(-36, Math.min(18, rect.top - baselineTop));
        currentY += (rawDelta - currentY) * 0.14;
        follower.style.transform = `translate3d(0, ${currentY.toFixed(2)}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeRoomCode, loggedInStudentId, lobbyView]);

  useEffect(() => {
    return () => {
      SoundManager.stopBgm();
    };
  }, []);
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
        if (pinResetTimerRef.current !== null) {
          window.clearTimeout(pinResetTimerRef.current);
        }
        pinResetTimerRef.current = window.setTimeout(() => {
          pinResetTimerRef.current = null;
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
    setLobbyView('hub');
    setRoomDoorOpen(false);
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

  const handleUpdateStatusAndMood = (message: string, moodId?: string) => {
    if (!loggedInProfile) return;
    const cleaned = message.trim().slice(0, 22);
    const nextMood = moodId !== undefined ? moodId : loggedInProfile.todayMood;
    const moodMeta = getMoodOption(nextMood);
    if (cleaned) {
      setAvatarBubble(cleaned);
    } else if (moodMeta) {
      setAvatarBubble(moodMeta.label);
    }
    bubblePopKeyRef.current += 1;
    setBubblePopKey(bubblePopKeyRef.current);

    // 기분/말풍선 저장 직후 3D 캐릭터가 통통 튀어 오르며 신나게 반응
    setAvatarJumping(true);
    setMoodSavedReaction(true);
    if (avatarJumpTimerRef.current !== null) {
      window.clearTimeout(avatarJumpTimerRef.current);
    }
    avatarJumpTimerRef.current = window.setTimeout(() => {
      avatarJumpTimerRef.current = null;
      setAvatarJumping(false);
    }, 700);
    if (moodSavedTimerRef.current !== null) {
      window.clearTimeout(moodSavedTimerRef.current);
    }
    moodSavedTimerRef.current = window.setTimeout(() => {
      moodSavedTimerRef.current = null;
      setMoodSavedReaction(false);
    }, 1800);

    const updatedStudent: StudentProfile = {
      ...loggedInProfile,
      statusMessage: cleaned,
      todayMood: nextMood,
    };
    const next = rosterStudents.map((s) =>
      s.id === loggedInProfile.id ? updatedStudent : s,
    );
    setRosterStudents(next);
    saveStudents(next);
    void patchStudentProgressToServer(updatedStudent);
  };

  const openStatusMoodModal = () => {
    if (!loggedInProfile || lobbyTransition) return;
    playSoundEffect('pop', soloMuted);
    setStatusDraft(loggedInProfile.statusMessage ?? '');
    setMoodDraft(loggedInProfile.todayMood ?? 'best');
    setStatusModalOpen(true);
  };

  // 3개 메뉴 테마 입장 전환 풀스크린 오버레이 (뷰 전환 순간에도 끊김 없이 유지)
  const renderLobbyTransitionOverlay = () => {
    if (!lobbyTransition || lobbyTransition.phase === 'react') {
      return null;
    }

    const { target, phase } = lobbyTransition;
    const isReveal = phase === 'reveal';

    if (target === 'solo') {
      return (
        <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center overflow-hidden">
          <div
            className={`relative flex items-center justify-center ${
              isReveal ? 'animate-lobby-star-out' : 'animate-lobby-star-in'
            }`}
            style={{ width: '165vmax', height: '165vmax' }}
          >
            <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true">
              <polygon
                points="100,4 126,68 196,74 142,118 158,188 100,150 42,188 58,118 4,74 74,68"
                fill="#FACC15"
                stroke="#1e293b"
                strokeWidth="4"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          {!isReveal && (
            <div className="animate-lobby-go-pop absolute inset-0 flex flex-col items-center justify-center gap-2">
              <span
                className="font-jua text-white"
                style={{
                  fontSize: 'clamp(56px, 9vw, 96px)',
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '7px #1e293b',
                  textShadow: '0 8px 0 #1e293b',
                }}
              >
                출발!
              </span>
            </div>
          )}
        </div>
      );
    }

    if (target === 'shop') {
      return (
        <div
          className={`toy-sky-bg pointer-events-none fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden px-4 ${
            isReveal ? 'animate-lobby-overlay-fade-out' : ''
          }`}
        >
          {/* 우리 앱 분위기의 장난감 보물 상점 건물 + 간판 + 뛰어 들어가는 내 캐릭터 */}
          <div className="animate-pop-in relative flex w-full max-w-md flex-col items-center">
            {/* 상단 장난감 간판: '장난감 보물 상점' */}
            <div className="relative z-20 -mb-3 rounded-[22px] border-[4px] border-[#1e293b] bg-gradient-to-b from-[#FDE047] to-[#F59E0B] px-6 py-2 shadow-[0_6px_0_#1e293b]">
              <span
                className="font-jua tracking-wide text-white"
                style={{
                  fontSize: 'clamp(24px, 3.6vw, 34px)',
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '5px #1e293b',
                  textShadow: '0 4px 0 #1e293b',
                }}
              >
                장난감 보물 상점
              </span>
            </div>

            {/* 빨간·흰색 줄무늬 물결 차양막 */}
            <svg
              viewBox="0 0 400 46"
              className="relative z-20 block h-11 w-full drop-shadow-[0_4px_0_rgba(30,41,59,0.28)]"
              aria-hidden="true"
            >
              {Array.from({ length: 8 }).map((_, idx) => {
                const x = idx * 50;
                return (
                  <path
                    key={idx}
                    d={`M${x} 0 H${x + 50} V22 A25 20 0 0 1 ${x} 22 Z`}
                    fill={idx % 2 === 0 ? '#EF4444' : '#FFFFFF'}
                    stroke="#1e293b"
                    strokeWidth="3.2"
                  />
                );
              })}
            </svg>

            {/* 상점 건물 외벽 + 아치형 입구 문 + 반짝이는 실내 */}
            <div className="relative -mt-3 flex h-56 w-[92%] items-end justify-center overflow-hidden rounded-b-[28px] border-[4px] border-t-0 border-[#1e293b] bg-gradient-to-b from-[#FFFFFF] to-[#E0F2FE] shadow-[0_10px_0_#1e293b] sm:h-64">
              {/* 좌우 쇼윈도 창문 */}
              <div className="absolute top-9 left-5 h-16 w-14 rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF08A] sm:left-7 sm:w-16" />
              <div className="absolute top-9 right-5 h-16 w-14 rounded-2xl border-[3px] border-[#1e293b] bg-[#A7F3D0] sm:right-7 sm:w-16" />

              {/* 중앙 아치형 상점 입구 */}
              <div className="relative flex h-44 w-36 items-end justify-center overflow-hidden rounded-t-[999px] border-[4px] border-b-0 border-[#1e293b] bg-gradient-to-b from-[#FEF08A] via-[#FFFBEB] to-[#FDE68A] sm:h-48 sm:w-40">
                <Sparkles className="absolute top-6 left-5 h-6 w-6 text-[#F59E0B]" />
                <Sparkles className="absolute top-10 right-5 h-5 w-5 text-[#EC4899]" />
              </div>

              {/* 내 3D 캐릭터가 왼쪽에서 상점 입구 안으로 통통 뛰어 들어가는 애니메이션! */}
              {loggedInProfile && (
                <div className="animate-run-into-shop absolute bottom-1 left-1/2 z-30 -translate-x-1/2">
                  <StudentAvatar
                    student={loggedInProfile}
                    size={124}
                    mood="jumping"
                    highlighted
                    hideShadow
                  />
                </div>
              )}
            </div>

            {/* 바닥 초록 잔디 */}
            <div className="-mt-2 h-6 w-[108%] rounded-full border-[4px] border-[#1e293b] bg-[#4ADE80] shadow-[0_5px_0_#1e293b]" />
          </div>
        </div>
      );
    }

    // target === 'room': 교실 문 줌인 + 3D 문 열림 + 따뜻한 빛 번짐
    return (
      <div
        className={`pointer-events-none fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-[#7C3AED]/95 ${
          isReveal ? 'animate-lobby-overlay-fade-out' : ''
        }`}
      >
        <div
          className="animate-lobby-door-light-flood absolute h-72 w-72 rounded-full"
          style={{
            background:
              'radial-gradient(circle, #FFFBEB 0%, #FEF08A 42%, rgba(254,240,138,0) 75%)',
          }}
        />
        <div className="animate-lobby-door-zoom relative flex h-64 w-52 items-end justify-center sm:h-80 sm:w-64">
          {/* 아치형 문틀 + 안쪽 밝은 빛 */}
          <div className="relative h-full w-full overflow-hidden rounded-t-[999px] border-[6px] border-[#1e293b] bg-[#FEF08A] shadow-[0_12px_0_#1e293b]">
            {/* 3D 원근감으로 활짝 열리는 나무 문짝 */}
            <div className="animate-lobby-door-leaf-open absolute inset-0 rounded-t-[999px] border-r-[5px] border-[#1e293b] bg-gradient-to-b from-[#FB923C] to-[#EA580C]">
              <div className="mx-auto mt-10 h-20 w-20 rounded-t-[999px] border-[4px] border-[#1e293b] bg-[#BAE6FD]" />
              <div className="absolute top-1/2 right-4 h-5 w-5 rounded-full border-[3px] border-[#1e293b] bg-[#FACC15]" />
            </div>
          </div>
        </div>
      </div>
    );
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

  // ======================== 아이패드·갤럭시탭 풀-뷰포트 + 폰 스크롤 반응형 로비 & 로그인 ========================
  if (activeRoomCode.length !== 4 && (!loggedInStudentId || lobbyView === 'hub')) {
    return (
      <div className="toy-sky-bg relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden overflow-y-auto text-[var(--text)] select-none md:h-[100dvh] md:overflow-hidden">
        {/* 천천히 떠다니는 둥근 구름 배경 SVG */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <svg
            viewBox="0 0 180 80"
            className="animate-toy-cloud absolute top-4 left-[4%] w-36 opacity-85 sm:w-48"
          >
            <path
              d="M36 64 H144 A22 22 0 0 0 144 22 A28 28 0 0 0 94 14 A30 30 0 0 0 42 26 A20 20 0 0 0 36 64 Z"
              fill="#FFFFFF"
            />
          </svg>
          <svg
            viewBox="0 0 180 80"
            className="animate-toy-cloud absolute top-10 right-[6%] w-40 opacity-80 sm:w-56"
            style={{ animationDelay: '-5s' }}
          >
            <path
              d="M36 64 H144 A22 22 0 0 0 144 22 A28 28 0 0 0 94 14 A30 30 0 0 0 42 26 A20 20 0 0 0 36 64 Z"
              fill="#FFFFFF"
            />
          </svg>
          <svg
            viewBox="0 0 180 80"
            className="animate-toy-cloud absolute bottom-12 left-[28%] w-32 opacity-65 sm:w-44"
            style={{ animationDelay: '-10s' }}
          >
            <path
              d="M36 64 H144 A22 22 0 0 0 144 22 A28 28 0 0 0 94 14 A30 30 0 0 0 42 26 A20 20 0 0 0 36 64 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>

        {/* -------------------- 단계 0: 로그인 전 (풀-뷰포트 3명 캐릭터 장난감 블록 선택 / PIN) -------------------- */}
        {!loggedInStudentId ? (
          <div
            className="relative z-10 flex h-full w-full flex-col gap-3 px-4 pt-3 sm:px-6 sm:pt-4"
            style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom))' }}
          >
            {/* 상단 타이틀 강조 바 (정중앙 타이틀 + 우측 소리 버튼, 폰에서도 깨짐 없음) */}
            <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 md:grid md:grid-cols-[1fr_auto_1fr]">
              <div className="flex items-center gap-2 justify-self-start">
                {cleanedInitialCode.length === 4 && (
                  <span className="toy-block-hud bg-white px-3 py-1.5 text-xs font-bold tabular-nums text-[var(--accent)] sm:px-3.5 sm:text-sm">
                    방 {cleanedInitialCode} 자동 입장
                  </span>
                )}
              </div>

              {!pendingLoginStudent ? (
                <h1
                  className="toy-block-title pointer-events-none order-last w-full text-center leading-snug text-white md:order-none md:w-auto md:justify-self-center"
                  style={{ fontSize: 'clamp(22px, 3.6vw, 44px)' }}
                >
                  원촌게임방에 오신 걸 환영해요!
                </h1>
              ) : (
                <div className="hidden md:block" />
              )}

              <div className="ml-auto flex shrink-0 items-center gap-1.5 justify-self-end sm:gap-2">
                {!isStandalone && (
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('pop', soloMuted);
                      void handleInstallAppClick();
                    }}
                    className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-white px-3.5 text-xs font-bold text-[#1e293b] sm:text-sm"
                  >
                    <Download className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <span className="hidden sm:inline">앱 설치</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleBgm}
                  aria-label={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
                  className={`toy-block-hud flex h-11 items-center gap-1 px-3 text-xs font-bold sm:text-sm ${
                    bgmEnabled ? 'bg-[#A78BFA] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  <Music className="h-5 w-5" aria-hidden="true" />
                  <span className="hidden sm:inline">BGM</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleSfx}
                  aria-label={sfxEnabled ? '효과음 끄기' : '효과음 켜기'}
                  className={`toy-block-hud flex h-11 w-11 items-center justify-center ${
                    sfxEnabled ? 'bg-[#38BDF8] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {sfxEnabled ? (
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {!rosterLoaded ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3">
                <RefreshCw className="h-12 w-12 animate-spin text-white" aria-hidden="true" />
                <p className="toy-block-title text-2xl text-white sm:text-3xl">
                  우리반 친구들을 불러오는 중...
                </p>
              </div>
            ) : !pendingLoginStudent ? (
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 pt-1 md:grid-cols-3 md:gap-5">
                {rosterStudents.map((student, idx) => {
                  const cardColors = [
                    'bg-gradient-to-b from-[#FEF08A] to-[#FACC15]',
                    'bg-gradient-to-b from-[#A7F3D0] to-[#34D399]',
                    'bg-gradient-to-b from-[#FBCFE8] to-[#F472B6]',
                  ];
                  const btnAccents = [
                    'text-[#B45309]',
                    'text-[#047857]',
                    'text-[#BE185D]',
                  ];
                  return (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => {
                        playSoundEffect('pop', soloMuted);
                        setPendingLoginId(student.id);
                        setPinInput('');
                        setPinError(null);
                      }}
                      className={`toy-block flex min-h-[340px] flex-col items-center justify-between px-4 py-3 sm:px-5 sm:py-4 md:h-full md:min-h-0 ${cardColors[idx % cardColors.length]}`}
                    >
                      {/* 1) 캐릭터 무대 영역 (말풍선 + 초대형 3D 캐릭터 + 원형 후광, 밑 선반/그림자 완전 제거) */}
                      <div className="relative flex min-h-0 w-full flex-[66] flex-col items-center justify-center overflow-visible">
                        <div
                          className="pointer-events-none absolute h-56 w-56 rounded-full md:h-72 md:w-72"
                          style={{
                            background:
                              'radial-gradient(circle, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.28) 54%, transparent 74%)',
                          }}
                          aria-hidden="true"
                        />
                        {(student.statusMessage || student.todayMood) && (
                          <div
                            className="animate-bubble-gentle-float relative z-20 mb-2 max-w-[94%]"
                            style={{ animationDelay: `${idx * 0.45}s` }}
                          >
                            <div className="animate-bubble-elastic-pop relative flex flex-wrap items-center justify-center gap-1.5 rounded-[22px] border-[3px] border-[#1e293b] bg-gradient-to-b from-[#FFFFFF] via-[#FFFDF2] to-[#FEF9C3] px-3.5 py-1.5 text-sm font-bold text-[#1e293b] shadow-[0_4px_0_#1e293b,inset_0_2px_0_rgba(255,255,255,0.95)] sm:text-base">
                              {getMoodOption(student.todayMood) && (
                                <span
                                  className="rounded-full border-2 border-[#1e293b] px-2 py-0.5 text-xs font-extrabold text-[#1e293b]"
                                  style={{ backgroundColor: getMoodOption(student.todayMood)!.color }}
                                >
                                  {getMoodOption(student.todayMood)!.badge}
                                </span>
                              )}
                              {student.statusMessage && (
                                <span className="font-jua truncate">{student.statusMessage}</span>
                              )}
                              <svg
                                viewBox="0 0 28 18"
                                className="pointer-events-none absolute -bottom-[14px] left-1/2 h-3.5 w-6 -translate-x-1/2"
                                aria-hidden="true"
                              >
                                <path
                                  d="M 4 0 Q 10 12 20 15 Q 15 8 19 0 Z"
                                  fill="#FEF9C3"
                                  stroke="#1e293b"
                                  strokeWidth="3.2"
                                  strokeLinejoin="round"
                                />
                                <line x1="6" y1="0" x2="18" y2="0" stroke="#FEF9C3" strokeWidth="4" />
                              </svg>
                            </div>
                          </div>
                        )}
                        <div className="relative z-10 flex flex-1 items-center justify-center">
                          <StudentAvatar
                            student={student}
                            size={250}
                            mood={resolveAvatarMoodFromTodayMood(student.todayMood)}
                            highlighted
                            hideShadow
                            className="[&>div]:!h-[clamp(210px,38dvh,330px)] [&>div]:!w-auto [&>div]:aspect-[108/132]"
                          />
                        </div>
                      </div>

                      {/* 2) 대형 순백색 이름표 + 굵은 진남색 외곽선 & 대형 알약 코인 뱃지 */}
                      <div className="relative z-10 flex shrink-0 flex-col items-center gap-1.5 py-0.5">
                        <span
                          className="font-jua leading-none tracking-wide text-white"
                          style={{
                            fontSize: 'clamp(28px, 3.4vw, 42px)',
                            paintOrder: 'stroke fill',
                            WebkitTextStroke: '5px #1e293b',
                            textShadow: '0 4px 0 #1e293b',
                          }}
                        >
                          {student.name}
                        </span>

                        <span className="font-hud inline-flex items-center gap-1.5 rounded-full border-[3px] border-[#1e293b] bg-white px-4 py-1 text-[20px] leading-none text-[#D97706] shadow-[0_4px_0_#1e293b] sm:px-5 sm:text-[24px]">
                          <CoinSvg size={22} />
                          <span>{getStudentCoins(student)}</span>
                        </span>
                      </div>

                      {/* 3) 카드 하단 직관적인 '들어가기!' 장난감 버튼 */}
                      <span
                        className={`relative z-10 mt-1.5 inline-flex h-12 w-full shrink-0 items-center justify-center rounded-[20px] border-[3px] border-[#1e293b] bg-white text-lg font-bold shadow-[0_5px_0_#1e293b] sm:h-14 sm:text-2xl ${btnAccents[idx % btnAccents.length]}`}
                      >
                        들어가기!
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                key={pinShakeKey > 0 ? `pin-shake-${pinShakeKey}` : 'pin-panel'}
                className={`flex min-h-0 flex-1 items-center justify-center gap-6 ${
                  pinShakeKey > 0 ? 'animate-screen-shake' : ''
                }`}
              >
                {/* 좌측: 선택한 캐릭터 */}
                <div className="hidden flex-col items-center gap-3 md:flex">
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('pop', soloMuted);
                      setPendingLoginId(null);
                      setPinInput('');
                      setPinError(null);
                    }}
                    className="toy-block-hud inline-flex h-12 items-center gap-1.5 bg-white px-4 text-sm font-bold text-[#1e293b]"
                  >
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                    <span>캐릭터 다시 고르기</span>
                  </button>
                  <div className="toy-block flex flex-col items-center gap-2 bg-white px-8 py-6">
                    <StudentAvatar
                      student={pendingLoginStudent}
                      size={136}
                      mood={resolveAvatarMoodFromTodayMood(pendingLoginStudent.todayMood)}
                      hideShadow
                    />
                    <span
                      className="font-jua leading-none tracking-wide text-white"
                      style={{
                        fontSize: 'clamp(28px, 2.8vw, 36px)',
                        paintOrder: 'stroke fill',
                        WebkitTextStroke: '5px #1e293b',
                        textShadow: '0 4px 0 #1e293b',
                      }}
                    >
                      {pendingLoginStudent.name}
                    </span>
                  </div>
                </div>

                {/* 우측: 대형 장난감 PIN 패드 */}
                <div className="toy-block flex w-full max-w-md flex-col items-center gap-3 bg-white p-5">
                  <div className="flex w-full items-center justify-between md:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        playSoundEffect('pop', soloMuted);
                        setPendingLoginId(null);
                        setPinInput('');
                        setPinError(null);
                      }}
                      className="toy-block-hud inline-flex h-10 items-center gap-1 bg-white px-3 text-xs font-bold text-[#1e293b]"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>다시 고르기</span>
                    </button>
                    <span
                      className="font-jua text-2xl leading-none tracking-wide text-white"
                      style={{
                        paintOrder: 'stroke fill',
                        WebkitTextStroke: '4px #1e293b',
                        textShadow: '0 3px 0 #1e293b',
                      }}
                    >
                      {pendingLoginStudent.name}
                    </span>
                  </div>

                  <p className="inline-flex items-center gap-1.5 text-lg font-bold text-[#1e293b]">
                    <KeyRound className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                    <span>비밀번호 4자리</span>
                  </p>

                  {/* 4자리 PIN 점 */}
                  <div className="flex items-center justify-center gap-3">
                    {[0, 1, 2, 3].map((slot) => {
                      const filled = slot < pinInput.length;
                      return (
                        <div
                          key={slot}
                          className={`flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] border-[#1e293b] text-2xl font-extrabold ${
                            filled
                              ? 'bg-[#FACC15] text-[#1e293b]'
                              : 'bg-[#F1F5F9] text-transparent'
                          }`}
                        >
                          ●
                        </div>
                      );
                    })}
                  </div>

                  {pinError && (
                    <p className="animate-pop-in rounded-xl border-2 border-[#1e293b] bg-[#FEE2E2] px-3 py-1 text-xs font-bold text-[#DC2626]">
                      {pinError}
                    </p>
                  )}

                  <div className="grid w-full grid-cols-3 gap-2.5">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                      <button
                        key={digit}
                        type="button"
                        onClick={() => handlePinDigit(digit)}
                        className="toy-block-hud font-hud flex h-14 items-center justify-center bg-white text-3xl text-[#1e293b] hover:bg-[#FEF9C3]"
                      >
                        {digit}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        playSoundEffect('pop', soloMuted);
                        setPinInput('');
                        setPinError(null);
                      }}
                      className="toy-block-hud flex h-14 items-center justify-center bg-[#E2E8F0] text-sm font-bold text-[#475569]"
                    >
                      지우기
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePinDigit('0')}
                      className="toy-block-hud font-hud flex h-14 items-center justify-center bg-white text-3xl text-[#1e293b] hover:bg-[#FEF9C3]"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      onClick={handlePinBackspace}
                      aria-label="한 글자 지우기"
                      className="toy-block-hud flex h-14 items-center justify-center bg-[#E2E8F0] text-[#1e293b]"
                    >
                      <Delete className="h-6 w-6" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : loggedInProfile ? (
          /* -------------------- 단계 1: 로그인 후 태블릿 가로 100% 꽉 찬 장난감 블록형 메인 로비 -------------------- */
          <div
            className="relative z-10 flex h-full w-full flex-col gap-3 px-3 pt-3 sm:px-4 sm:pt-4"
            style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
          >
            {/* 상단 컴팩트 HUD 바 (아이패드·갤럭시탭·폰 모두 깨짐 없이 적응) */}
            <header className="flex min-h-[58px] shrink-0 items-center justify-between gap-2 rounded-[22px] border-[4px] border-[#1e293b] bg-white/95 px-3 py-1.5 shadow-[0_6px_0_#1e293b] sm:h-[13%] sm:max-h-[82px] sm:gap-3 sm:rounded-[24px] sm:px-4">
              {/* 좌측: 미니 캐릭터 뱃지 + 환영 문구 */}
              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border-[3px] border-[#1e293b] bg-[#FEF08A] sm:h-12 sm:w-12 sm:rounded-2xl">
                  <StudentAvatar student={loggedInProfile} size={38} hideShadow />
                </div>
                <h1 className="toy-block-title truncate text-base text-[#FACC15] sm:text-2xl lg:text-3xl">
                  <span className="sm:hidden">원촌게임방</span>
                  <span className="hidden sm:inline">원촌게임방에 오신 걸 환영해요!</span>
                </h1>
              </div>

              {/* 우측: 오늘의 미션 · 코인 카운터 · BGM 토글 · 효과음 토글 · 로그아웃 */}
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('pop', soloMuted);
                    if (loggedInStudentId) {
                      setDailyMissions(loadDailyMissions(loggedInStudentId));
                    }
                    setMissionModalOpen(true);
                  }}
                  aria-label="오늘의 미션 열기"
                  className="toy-block-hud relative flex h-10 items-center gap-1.5 bg-[#FFEDD5] px-2.5 text-xs font-extrabold text-[#C2410C] hover:bg-[#FED7AA] sm:h-12 sm:px-3.5 sm:text-sm"
                >
                  <Gift className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
                  <span className="hidden sm:inline">미션</span>
                  {claimableMissionCount > 0 && (
                    <span className="animate-pop-in font-hud absolute -top-2 -right-2 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[#1e293b] bg-[#EF4444] px-1 text-xs leading-none text-white shadow-[0_2px_0_#1e293b]">
                      {claimableMissionCount}
                    </span>
                  )}
                </button>

                <div className="toy-block-hud font-hud flex h-10 items-center gap-1 bg-[#FEF08A] px-2.5 text-base text-[#1e293b] sm:h-12 sm:gap-1.5 sm:px-3.5 sm:text-xl">
                  <CoinSvg size={18} />
                  <span>{getStudentCoins(loggedInProfile)}</span>
                </div>

                <button
                  type="button"
                  onClick={handleToggleBgm}
                  aria-label={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
                  title={bgmEnabled ? '배경음악 켜짐' : '배경음악 꺼짐'}
                  className={`toy-block-hud flex h-10 items-center gap-1 px-2.5 text-xs font-bold sm:h-12 sm:px-3 sm:text-sm ${
                    bgmEnabled ? 'bg-[#A78BFA] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  <Music className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  <span className="hidden md:inline">{bgmEnabled ? 'BGM' : 'BGM 끔'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleSfx}
                  aria-label={sfxEnabled ? '효과음 끄기' : '효과음 켜기'}
                  title={sfxEnabled ? '효과음 켜짐' : '효과음 꺼짐'}
                  className={`toy-block-hud flex h-10 w-10 items-center justify-center sm:h-12 sm:w-12 ${
                    sfxEnabled ? 'bg-[#38BDF8] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {sfxEnabled ? (
                    <Volume2 className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('pop', soloMuted);
                    handleLogoutStudent();
                  }}
                  aria-label="로그아웃"
                  className="toy-block-hud inline-flex h-10 items-center gap-1 bg-[#FB7185] px-3 text-xs font-bold text-white sm:h-12 sm:gap-1.5 sm:px-4 sm:text-base"
                >
                  <LogOut className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  <span className="hidden sm:inline">로그아웃</span>
                </button>
              </div>
            </header>

            {/* 메인 콘텐츠 영역 (태블릿 100% 꽉 채움 + 폰 세로 스택) */}
            <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row md:gap-4">
              {/* 좌측(태블릿 38%): 초대형 캐릭터 쇼케이스 무대 + 말풍선·기분 편집 */}
              <div className="toy-block relative flex min-h-[340px] w-full shrink-0 flex-col items-center justify-between overflow-hidden bg-gradient-to-b from-[#7DD3FC] via-[#E0F2FE] to-[#FEF9C3] px-3 py-3 sm:px-4 sm:py-4 md:h-full md:min-h-0 md:w-[38%]">
                {/* 무대 스포트라이트 원형 광선 */}
                <div
                  className="pointer-events-none absolute top-1/2 left-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-96 sm:w-96"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.28) 54%, transparent 76%)',
                  }}
                  aria-hidden="true"
                />

                {/* 커진 캐릭터에 맞춘 넓고 두툼한 바닥 초록 잔디 언덕 발판 */}
                <div
                  className="pointer-events-none absolute -bottom-10 left-[-20%] h-40 w-[140%] rounded-t-[100%] border-t-[5px] border-[#1e293b] bg-gradient-to-b from-[#4ADE80] to-[#16A34A] sm:h-48"
                  aria-hidden="true"
                />

                {/* 상점 입장 리액션 반짝이 파티클 */}
                {lobbyTransition?.target === 'shop' && lobbyTransition.phase === 'react' && (
                  <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
                    <Sparkles className="animate-pop-in absolute top-[24%] left-[18%] h-9 w-9 text-[#FACC15]" />
                    <Sparkles className="animate-pop-in absolute top-[20%] right-[18%] h-10 w-10 text-[#F472B6]" />
                    <Star className="animate-pop-in absolute bottom-[34%] left-[16%] h-8 w-8 fill-[#38BDF8] text-[#1e293b]" />
                    <Star className="animate-pop-in absolute bottom-[36%] right-[16%] h-8 w-8 fill-[#FACC15] text-[#1e293b]" />
                  </div>
                )}

                {/* 캐릭터 머리 위 안전 높이 확보 + 스프링 추적 + 몽글몽글 곡선 꼬리 말풍선 */}
                <div className="relative z-20 flex min-h-0 flex-1 flex-col items-center justify-end pt-1">
                  <div
                    ref={lobbyBubbleFollowRef}
                    className="relative z-30 mb-5 flex w-full justify-center will-change-transform sm:mb-7"
                  >
                    <div className="animate-bubble-gentle-float w-full max-w-[98%] px-1">
                      <button
                        key={bubblePopKey}
                        type="button"
                        onClick={openStatusMoodModal}
                        className="animate-bubble-elastic-pop relative mx-auto flex w-full max-w-[420px] flex-wrap items-center justify-center gap-2.5 rounded-[30px] border-[4px] border-[#1e293b] bg-white px-5 py-3.5 text-[#0F172A] shadow-[0_7px_0_#1e293b,inset_0_4px_0_rgba(255,255,255,1)] transition-transform active:translate-y-0.5 sm:px-7 sm:py-4"
                        aria-label="오늘의 말풍선과 기분 바꾸기"
                      >
                        {getMoodOption(loggedInProfile.todayMood) && (
                          <span
                            className="shrink-0 rounded-full border-[2.5px] border-[#1e293b] px-3 py-1 text-sm font-extrabold text-[#1e293b] shadow-[0_2px_0_#1e293b] sm:text-base"
                            style={{
                              backgroundColor: getMoodOption(loggedInProfile.todayMood)!.color,
                            }}
                          >
                            {getMoodOption(loggedInProfile.todayMood)!.badge}
                          </span>
                        )}
                        <span
                          className="font-jua leading-snug tracking-wide text-[#0F172A]"
                          style={{ fontSize: 'clamp(22px, 2.3vw, 29px)' }}
                        >
                          {avatarJumping
                            ? avatarBubble
                            : loggedInProfile.statusMessage || avatarBubble}
                        </span>
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-[2.5px] border-[#1e293b] bg-[#FEF08A] text-[#1e293b] shadow-[0_2px_0_#1e293b]">
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </span>
                        {/* 캐릭터 쪽으로 귀엽게 휘어진 곡선 꼬리 SVG */}
                        <svg
                          viewBox="0 0 32 20"
                          className="pointer-events-none absolute -bottom-[17px] left-1/2 h-5 w-8 -translate-x-1/2"
                          aria-hidden="true"
                        >
                          <path
                            d="M 4 0 Q 11 14 23 17 Q 17 9 22 0 Z"
                            fill="#FFFFFF"
                            stroke="#1e293b"
                            strokeWidth="3.6"
                            strokeLinejoin="round"
                          />
                          <line x1="6" y1="0" x2="21" y2="0" stroke="#FFFFFF" strokeWidth="5" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* 좌측 카드 세로 높이의 65~75%를 꽉 채우는 초대형 3D 캐릭터 (모자/왕관 가림 방지) */}
                  <button
                    ref={lobbyAvatarAnchorRef}
                    type="button"
                    onClick={handleTapLobbyAvatar}
                    className={`relative z-10 flex items-center justify-center transition-transform duration-300 focus:outline-none ${
                      lobbyTransition?.phase === 'react'
                        ? lobbyTransition.target === 'solo'
                          ? 'animate-lobby-char-game'
                          : lobbyTransition.target === 'shop'
                            ? 'animate-lobby-char-shop'
                            : 'animate-lobby-char-room'
                        : moodSavedReaction
                          ? 'scale-105'
                          : ''
                    }`}
                    aria-label={`${loggedInProfile.name} 캐릭터 터치`}
                  >
                    <StudentAvatar
                      student={loggedInProfile}
                      size={270}
                      mood={
                        avatarJumping
                          ? 'jumping'
                          : moodSavedReaction
                            ? 'excited'
                            : resolveAvatarMoodFromTodayMood(loggedInProfile.todayMood)
                      }
                      highlighted
                      hideShadow
                      className="[&>div]:!h-[clamp(220px,48dvh,420px)] [&>div]:!w-auto [&>div]:aspect-[108/132]"
                    />
                  </button>
                </div>

                {/* 캐릭터 발밑 대형 순백색 이름 (28px 이상) */}
                <span
                  className="font-jua relative z-20 -mt-2 shrink-0 leading-none tracking-wide text-white"
                  style={{
                    fontSize: 'clamp(30px, 3.6vw, 44px)',
                    paintOrder: 'stroke fill',
                    WebkitTextStroke: '5px #1e293b',
                    textShadow: '0 5px 0 #1e293b',
                  }}
                >
                  {loggedInProfile.name}
                </span>
              </div>

              {/* 우측(약 62%): 큼직한 장난감 블록 버튼 3개 (상단 좌 혼자 / 상단 우 함께 / 하단 와이드 상점) */}
              <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-[1.22fr_1fr] gap-4">
                {/* 1. 상단 좌측 대형 블록 — 혼자 게임하기 (선명한 노랑/주황 햇살 배경 + 게임패드) */}
                <button
                  type="button"
                  disabled={lobbyTransition !== null}
                  onClick={() => triggerLobbyTransition('solo')}
                  className="toy-block relative flex flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-b from-[#FDE047] via-[#FACC15] to-[#FB923C] p-4"
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-22"
                    style={{
                      background:
                        'repeating-conic-gradient(from 0deg at 50% 50%, #FFFFFF 0deg 15deg, transparent 15deg 30deg)',
                    }}
                    aria-hidden="true"
                  />

                  <div className="relative z-10 flex items-center justify-center">
                    <Gamepad2
                      className="h-22 w-22 text-white drop-shadow-[0_6px_0_#1e293b] sm:h-28 sm:w-28"
                      strokeWidth={2.3}
                      aria-hidden="true"
                    />
                    <Star
                      className="absolute -top-2 -right-4 h-10 w-10 fill-[#FFFBEB] text-[#1e293b] drop-shadow-[0_4px_0_#1e293b] sm:h-11 sm:w-11"
                      strokeWidth={2.4}
                      aria-hidden="true"
                    />
                  </div>
                  <span
                    className="font-jua relative z-10 text-center leading-tight text-white"
                    style={{
                      fontSize: 'clamp(26px, 3vw, 40px)',
                      paintOrder: 'stroke fill',
                      WebkitTextStroke: '5px #1e293b',
                      textShadow: '0 5px 0 #1e293b',
                    }}
                  >
                    혼자 게임하기
                  </span>
                </button>

                {/* 2. 상단 우측 대형 블록 — 함께 게임하기 (선명한 보라/코랄 + 교실 문·전자칠판 + '방 번호 입장' 뱃지) */}
                <button
                  type="button"
                  disabled={lobbyTransition !== null}
                  onClick={() => triggerLobbyTransition('room')}
                  className="toy-block relative flex flex-col items-center justify-center gap-1.5 overflow-hidden bg-gradient-to-b from-[#C084FC] via-[#A855F7] to-[#FB7185] p-4"
                >
                  <span className="relative z-10 rounded-full border-[2.5px] border-[#1e293b] bg-[#FEF08A] px-3 py-0.5 text-xs font-extrabold text-[#1e293b] shadow-[0_3px_0_#1e293b] sm:text-sm">
                    방 번호 입장
                  </span>
                  <svg
                    viewBox="0 0 140 112"
                    className="relative z-10 h-22 w-26 drop-shadow-[0_5px_0_rgba(30,41,59,0.45)] sm:h-26 sm:w-32"
                    aria-hidden="true"
                  >
                    {/* 전자칠판 프레임 (오른쪽) */}
                    <rect x="64" y="16" width="66" height="48" rx="10" fill="#1E293B" stroke="#1e293b" strokeWidth="3.5" />
                    <rect x="70" y="22" width="54" height="36" rx="5" fill="#10B981" />
                    <text x="97" y="46" textAnchor="middle" fill="#FEF08A" fontSize="15" fontWeight="900">1234</text>
                    {/* 아치형 교실 문 (왼쪽) */}
                    <path d="M12 102 V48 A30 30 0 0 1 72 48 V102 Z" fill="#92400E" stroke="#1e293b" strokeWidth="4" strokeLinejoin="round" />
                    <path d="M18 102 V49 A24 24 0 0 1 66 49 V102 Z" fill="#FEF08A" />
                    <path d="M18 102 V49 A24 24 0 0 1 52 28 L52 94 L18 102 Z" fill="#F97316" stroke="#1e293b" strokeWidth="3.4" strokeLinejoin="round" />
                    <circle cx="46" cy="72" r="4.2" fill="#FACC15" stroke="#1e293b" strokeWidth="2.4" />
                  </svg>
                  <span
                    className="font-jua relative z-10 text-center leading-tight text-white"
                    style={{
                      fontSize: 'clamp(26px, 3vw, 40px)',
                      paintOrder: 'stroke fill',
                      WebkitTextStroke: '5px #1e293b',
                      textShadow: '0 5px 0 #1e293b',
                    }}
                  >
                    함께 게임하기
                  </span>
                </button>

                {/* 3. 하단 와이드 블록 — 내 아바타 꾸미기 상점 (선명한 민트/초록 + 옷장·왕관) */}
                <button
                  type="button"
                  disabled={lobbyTransition !== null}
                  onClick={() => triggerLobbyTransition('shop')}
                  className="toy-block col-span-2 flex flex-row items-center justify-center gap-4 bg-gradient-to-b from-[#6EE7B7] to-[#10B981] px-6 py-4 sm:gap-6"
                >
                  <div className="relative z-10 flex shrink-0 items-center justify-center">
                    <ShoppingBag
                      className="h-20 w-20 text-white drop-shadow-[0_5px_0_#1e293b] sm:h-24 sm:w-24"
                      strokeWidth={2.3}
                      aria-hidden="true"
                    />
                    <Crown
                      className="absolute -top-3.5 -right-3.5 h-11 w-11 fill-[#FACC15] text-[#1e293b] drop-shadow-[0_3px_0_#1e293b]"
                      strokeWidth={2.4}
                      aria-hidden="true"
                    />
                  </div>
                  <span
                    className="font-jua relative z-10 text-center leading-tight text-white"
                    style={{
                      fontSize: 'clamp(28px, 3.4vw, 44px)',
                      paintOrder: 'stroke fill',
                      WebkitTextStroke: '5px #1e293b',
                      textShadow: '0 5px 0 #1e293b',
                    }}
                  >
                    내 아바타 꾸미기 상점
                  </span>
                </button>
              </div>
            </div>

            {/* 오늘의 미션 3종 모달 (장난감 블록 스타일) */}
            {missionModalOpen && dailyMissions && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 p-4 backdrop-blur-xs">
                <div className="toy-block animate-pop-in relative w-full max-w-lg overflow-hidden bg-white p-5 sm:p-6">
                  {missionConfettiKey > 0 && <ConfettiBurst triggerKey={missionConfettiKey} />}
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('pop', soloMuted);
                      setMissionModalOpen(false);
                    }}
                    aria-label="닫기"
                    className="toy-block-hud absolute top-4 right-4 flex h-10 w-10 items-center justify-center bg-[#F1F5F9] text-[#1e293b]"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-2.5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF08A] text-[#D97706] shadow-[0_3px_0_#1e293b]">
                      <Gift className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="toy-block-title text-2xl text-[#F59E0B] sm:text-3xl">
                        오늘의 미션
                      </h2>
                      <p className="text-xs font-extrabold text-[#475569]">
                        미션을 깨고 보너스 코인을 모아요!
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3">
                    {DAILY_MISSIONS.map((spec) => {
                      const entry = dailyMissions.items[spec.id];
                      const completed = entry.progress >= spec.target;
                      const ratio = Math.min(100, Math.round((entry.progress / spec.target) * 100));

                      return (
                        <div
                          key={spec.id}
                          className={`rounded-2xl border-[3px] border-[#1e293b] p-3.5 shadow-[0_4px_0_#1e293b] ${
                            entry.claimed
                              ? 'bg-[#F8FAFC]'
                              : completed
                                ? 'bg-[#FEF9C3]'
                                : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="font-jua text-lg leading-tight text-[#1e293b]">
                                {spec.title}
                              </p>
                              <p className="mt-0.5 text-xs font-bold text-[#64748B]">
                                {spec.description}
                              </p>
                            </div>

                            {entry.claimed ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#E2E8F0] px-3 py-1.5 text-xs font-black text-[#475569]">
                                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                                <span>완료!</span>
                              </span>
                            ) : completed ? (
                              <button
                                type="button"
                                onClick={() => handleClaimDailyMission(spec.id)}
                                className="toy-block-hud font-hud inline-flex shrink-0 items-center gap-1 bg-[#22C55E] px-3.5 py-2 text-sm text-white hover:bg-[#16A34A]"
                              >
                                <CoinSvg size={16} />
                                <span>+{spec.rewardCoins} 받기!</span>
                              </button>
                            ) : (
                              <span className="font-hud inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FEF08A] px-3 py-1 text-sm text-[#B45309]">
                                <CoinSvg size={15} />
                                <span>+{spec.rewardCoins}</span>
                              </span>
                            )}
                          </div>

                          {/* 진행도 게이지 */}
                          <div className="mt-2.5 flex items-center gap-2">
                            <div className="h-3.5 flex-1 overflow-hidden rounded-full border-2 border-[#1e293b] bg-[#E2E8F0]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${ratio}%`,
                                  backgroundColor: entry.claimed ? '#94A3B8' : spec.accentColor,
                                }}
                              />
                            </div>
                            <span className="font-hud text-xs tabular-nums text-[#334155]">
                              {entry.progress}/{spec.target}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 말풍선 & 오늘의 기분 설정 모달 (메인 로비에서 바로 편집) */}
            {statusModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 p-4 backdrop-blur-xs">
                <div className="toy-block animate-pop-in relative w-full max-w-lg bg-white p-5 sm:p-6">
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('pop', soloMuted);
                      setStatusModalOpen(false);
                    }}
                    aria-label="닫기"
                    className="toy-block-hud absolute top-4 right-4 flex h-10 w-10 items-center justify-center bg-[#F1F5F9] text-[#1e293b]"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-visible rounded-2xl border-[3px] border-[#1e293b] bg-[#E0F2FE]">
                      <StudentAvatar
                        student={loggedInProfile}
                        size={52}
                        mood={resolveAvatarMoodFromTodayMood(moodDraft)}
                        hideShadow
                      />
                    </div>
                    <h2 className="toy-block-title text-2xl text-[#F59E0B] sm:text-3xl">
                      오늘의 기분 &amp; 말풍선
                    </h2>
                  </div>

                  {/* 1) 오늘의 기분 선택 */}
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-extrabold text-[#1e293b]">
                      오늘의 기분을 골라 보세요!
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {TODAY_MOOD_OPTIONS.map((mood) => {
                        const selected = moodDraft === mood.id;
                        return (
                          <button
                            key={mood.id}
                            type="button"
                            onClick={() => {
                              playSoundEffect('pop', soloMuted);
                              setMoodDraft(mood.id);
                            }}
                            className={`rounded-2xl border-[3px] px-2.5 py-2 text-sm font-extrabold transition-transform active:translate-y-0.5 ${
                              selected
                                ? 'border-[#1e293b] shadow-[0_4px_0_#1e293b]'
                                : 'border-[#1e293b]/30 bg-white text-[#475569] hover:border-[#1e293b]'
                            }`}
                            style={
                              selected
                                ? { backgroundColor: mood.color, color: '#1e293b' }
                                : undefined
                            }
                          >
                            {mood.badge}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2) 추천 말풍선 선택 */}
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-extrabold text-[#1e293b]">
                      말풍선 고르기 또는 직접 쓰기
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {LOBBY_STATUS_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            playSoundEffect('pop', soloMuted);
                            setStatusDraft(preset);
                          }}
                          className={`rounded-full border-2 px-3 py-1 text-xs font-extrabold transition-colors sm:text-sm ${
                            statusDraft === preset
                              ? 'border-[#1e293b] bg-[#FEF08A] text-[#1e293b]'
                              : 'border-[#1e293b]/30 bg-white text-[#334155] hover:border-[#1e293b]'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3) 직접 입력 + 저장 */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      playSoundEffect('boost', soloMuted);
                      handleUpdateStatusAndMood(statusDraft, moodDraft);
                      setStatusModalOpen(false);
                    }}
                    className="mt-4 flex flex-col gap-3"
                  >
                    <input
                      type="text"
                      maxLength={22}
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value)}
                      placeholder="하고 싶은 말을 직접 써 보세요!"
                      className="h-12 w-full rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF9C3] px-4 text-base font-bold text-[#1e293b] focus:border-[var(--accent)] focus:outline-none"
                    />

                    <button
                      type="submit"
                      className="toy-block h-14 w-full bg-gradient-to-b from-[#38BDF8] to-[#0284C7]"
                    >
                      <span className="toy-block-title text-xl text-white">
                        저장하기!
                      </span>
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* 수업 방 입구 장난감 블록 모달 (4자리 방 번호 입력) */}
            {roomDoorOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 p-4 backdrop-blur-xs">
                <div className="toy-block animate-pop-in relative w-full max-w-md bg-white p-6 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('pop', soloMuted);
                      setRoomDoorOpen(false);
                    }}
                    aria-label="닫기"
                    className="toy-block-hud absolute top-4 right-4 flex h-11 w-11 items-center justify-center bg-[#F1F5F9] text-[#1e293b]"
                  >
                    <X className="h-6 w-6" aria-hidden="true" />
                  </button>

                  <h2 className="toy-block-title text-3xl text-[#A855F7]">
                    수업 방 입구
                  </h2>

                  <form onSubmit={handleRoomSubmit} className="mt-5 flex flex-col gap-4">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      autoFocus
                      value={roomInput}
                      onChange={(e) => {
                        const next = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setRoomInput(next);
                        if (codeError) setCodeError(null);
                      }}
                      placeholder="4자리"
                      aria-label="4자리 방 코드"
                      className="font-hud h-16 w-full rounded-[22px] border-[4px] border-[#1e293b] bg-[#FEF9C3] px-4 text-center text-4xl tracking-[0.3em] text-[#1e293b] focus:border-[var(--accent)] focus:outline-none"
                    />

                    {codeError && (
                      <p className="text-sm font-bold text-[#DC2626]">{codeError}</p>
                    )}

                    <button
                      type="submit"
                      className="toy-block h-16 w-full bg-gradient-to-b from-[#FDE047] to-[#FB923C]"
                    >
                      <span className="toy-block-title text-2xl text-white">
                        들어가기!
                      </span>
                    </button>

                    {lastSession && lastSession.studentId === loggedInProfile.id && (
                      <button
                        type="button"
                        onClick={() => {
                          playSoundEffect('pop', soloMuted);
                          setRoomDoorOpen(false);
                          setRoomInput(lastSession.roomCode);
                          setSelectedStudentId(loggedInProfile.id);
                          setActiveRoomCode(lastSession.roomCode);
                        }}
                        className="toy-block-hud h-12 w-full bg-[#E0F2FE] text-base font-bold tabular-nums text-[#0369A1]"
                      >
                        방 {lastSession.roomCode} 바로 재입장
                      </button>
                    )}
                  </form>
                </div>
              </div>
            )}
          </div>
        ) : null}
        {renderLobbyTransitionOverlay()}
      </div>
    );
  }

  // ======================== 게임 팩 선택 화면 (태블릿 4×2 풀-뷰포트 + 폰 2×4 반응형) ========================
  if (
    activeRoomCode.length !== 4 &&
    loggedInStudentId &&
    loggedInProfile &&
    lobbyView === 'solo'
  ) {
    return (
      <div
        className="toy-sky-bg relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden overflow-y-auto px-3 pt-3 text-[var(--text)] select-none sm:px-5 sm:pt-4 md:h-[100dvh] md:overflow-hidden"
        style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
      >
        {/* 천천히 떠다니는 둥근 구름 배경 SVG */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <svg
            viewBox="0 0 180 80"
            className="animate-toy-cloud absolute top-4 left-[4%] w-36 opacity-80 sm:w-48"
          >
            <path
              d="M36 64 H144 A22 22 0 0 0 144 22 A28 28 0 0 0 94 14 A30 30 0 0 0 42 26 A20 20 0 0 0 36 64 Z"
              fill="#FFFFFF"
            />
          </svg>
          <svg
            viewBox="0 0 180 80"
            className="animate-toy-cloud absolute top-10 right-[6%] w-40 opacity-75 sm:w-56"
            style={{ animationDelay: '-6s' }}
          >
            <path
              d="M36 64 H144 A22 22 0 0 0 144 22 A28 28 0 0 0 94 14 A30 30 0 0 0 42 26 A20 20 0 0 0 36 64 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>

        {/* 상단 바: 3열 균형 그리드로 '{이름}의 게임'을 항상 정중앙에 배치 */}
        <header className="relative z-10 mb-3 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', soloMuted);
              setLobbyView('hub');
            }}
            className="toy-block-hud inline-flex h-10 items-center gap-1 justify-self-start bg-[#FACC15] px-3 text-sm font-bold text-[#1e293b] sm:h-12 sm:gap-1.5 sm:px-5 sm:text-lg"
          >
            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            <span>로비로</span>
          </button>

          <h1
            className="toy-block-title pointer-events-none justify-self-center overflow-visible px-2 py-1.5 text-center leading-snug whitespace-nowrap text-white"
            style={{ fontSize: 'clamp(22px, 3.6vw, 44px)' }}
          >
            {loggedInProfile.name}의 게임
          </h1>

          <div className="flex shrink-0 items-center gap-1.5 justify-self-end sm:gap-2">
            <span className="toy-block-hud font-hud hidden h-12 items-center gap-1.5 bg-[#FEF08A] px-3.5 text-lg text-[#1e293b] md:inline-flex">
              <CoinSvg size={19} />
              <span>{getStudentCoins(loggedInProfile)}</span>
            </span>
            <button
              type="button"
              onClick={handleToggleBgm}
              aria-label={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
              className={`toy-block-hud flex h-10 items-center gap-1 px-2.5 text-xs font-bold sm:h-12 sm:px-3 sm:text-sm ${
                bgmEnabled ? 'bg-[#A78BFA] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
              }`}
            >
              <Music className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              <span className="hidden lg:inline">BGM</span>
            </button>
            <button
              type="button"
              onClick={handleToggleSfx}
              aria-label={sfxEnabled ? '효과음 끄기' : '효과음 켜기'}
              className={`toy-block-hud flex h-10 w-10 items-center justify-center sm:h-12 sm:w-12 ${
                sfxEnabled ? 'bg-[#38BDF8] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
              }`}
            >
              {sfxEnabled ? (
                <Volume2 className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                playSoundEffect('pop', soloMuted);
                handleLogoutStudent();
              }}
              aria-label="로그아웃"
              className="toy-block-hud inline-flex h-10 items-center gap-1 bg-[#FB7185] px-2.5 text-xs font-bold text-white sm:h-12 sm:px-3.5 sm:text-sm"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">로그아웃</span>
            </button>
          </div>
        </header>

        {/* 4×2 풀-뷰포트 게임 팩 그리드 */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          <SoloArcadePanel
            student={loggedInProfile}
            muted={soloMuted}
            onEarnCoins={handleHomeEarnCoins}
            onOpenShop={() => {
              setSoloPlaying(false);
              setLobbyView('shop');
            }}
            onPlayingChange={setSoloPlaying}
            onSoloGameFinished={({ score }) => {
              if (loggedInStudentId) {
                setDailyMissions(recordSoloFinishMission(loggedInStudentId, score));
              }
            }}
          />
        </div>
        {renderLobbyTransitionOverlay()}
      </div>
    );
  }

  // ======================== 아바타 꾸미기 상점 화면 (맑은 하늘 도트 배경 + 투명 플로팅 Toy Block HUD) ========================
  if (
    activeRoomCode.length !== 4 &&
    loggedInStudentId &&
    loggedInProfile &&
    lobbyView === 'shop'
  ) {
    return (
      <div
        className="toy-sky-bg relative min-h-[100dvh] w-full overflow-x-hidden px-3 pt-3 text-[var(--text)] select-none sm:px-5 sm:pt-4"
        style={{ paddingBottom: 'max(36px, env(safe-area-inset-bottom))' }}
      >
        {/* 천천히 떠다니는 둥근 구름 배경 SVG */}
        <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
          <svg
            viewBox="0 0 180 80"
            className="animate-toy-cloud absolute top-4 left-[4%] w-36 opacity-80 sm:w-48"
          >
            <path
              d="M36 64 H144 A22 22 0 0 0 144 22 A28 28 0 0 0 94 14 A30 30 0 0 0 42 26 A20 20 0 0 0 36 64 Z"
              fill="#FFFFFF"
            />
          </svg>
          <svg
            viewBox="0 0 180 80"
            className="animate-toy-cloud absolute top-12 right-[6%] w-40 opacity-75 sm:w-56"
            style={{ animationDelay: '-6s' }}
          >
            <path
              d="M36 64 H144 A22 22 0 0 0 144 22 A28 28 0 0 0 94 14 A30 30 0 0 0 42 26 A20 20 0 0 0 36 64 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>

        {/* 투명 플로팅 장난감 HUD 상단 바 (베이지 띠 완전 제거) */}
        <header className="relative z-10 mx-auto mb-4 grid max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', soloMuted);
              setLobbyView('hub');
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 justify-self-start bg-[#FACC15] px-3.5 text-sm font-bold text-[#1e293b] sm:h-12 sm:px-5 sm:text-lg"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>로비로</span>
          </button>

          <h1
            className="toy-block-title pointer-events-none justify-self-center overflow-visible px-2 py-1 text-center leading-snug whitespace-nowrap text-white"
            style={{ fontSize: 'clamp(20px, 3.2vw, 38px)' }}
          >
            {loggedInProfile.name}의 아바타 상점
          </h1>

          <div className="flex shrink-0 items-center gap-1.5 justify-self-end sm:gap-2">
            <span className="toy-block-hud font-hud inline-flex h-11 items-center gap-1.5 bg-[#FEF08A] px-3 text-base text-[#1e293b] sm:h-12 sm:px-3.5 sm:text-lg">
              <CoinSvg size={18} />
              <span>{getStudentCoins(loggedInProfile)}</span>
            </span>
            <button
              type="button"
              onClick={handleToggleBgm}
              aria-label={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
              className={`toy-block-hud flex h-11 items-center gap-1 px-2.5 text-xs font-bold sm:h-12 sm:px-3 sm:text-sm ${
                bgmEnabled ? 'bg-[#A78BFA] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
              }`}
            >
              <Music className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              <span className="hidden lg:inline">BGM</span>
            </button>
            <button
              type="button"
              onClick={handleToggleSfx}
              aria-label={sfxEnabled ? '효과음 끄기' : '효과음 켜기'}
              className={`toy-block-hud flex h-11 w-11 items-center justify-center sm:h-12 sm:w-12 ${
                sfxEnabled ? 'bg-[#38BDF8] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
              }`}
            >
              {sfxEnabled ? (
                <Volume2 className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                playSoundEffect('pop', soloMuted);
                handleLogoutStudent();
              }}
              aria-label="로그아웃"
              className="toy-block-hud inline-flex h-11 items-center gap-1 bg-[#FB7185] px-2.5 text-xs font-bold text-white sm:h-12 sm:px-3.5 sm:text-sm"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">로그아웃</span>
            </button>
          </div>
        </header>

        <main className="relative z-10 mx-auto max-w-6xl">
          <ShopBoutiquePanel
            student={loggedInProfile}
            onBuy={handleHomeShopBuy}
            onEquip={handleHomeShopEquip}
          />
        </main>
        {renderLobbyTransitionOverlay()}
      </div>
    );
  }

  // ======================== 함께 게임하기 듀얼 모드 허브 (학생 태블릿 방 입장 & 선생님 전자칠판 방) ========================
  if (
    activeRoomCode.length !== 4 &&
    loggedInStudentId &&
    loggedInProfile &&
    lobbyView === 'together'
  ) {
    return (
      <div
        className="toy-sky-bg relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden overflow-y-auto px-3 pt-3 text-[var(--text)] select-none sm:px-5 sm:pt-4 md:h-[100dvh] md:overflow-hidden"
        style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
      >
        <Suspense
          fallback={
            <div className="flex flex-1 flex-col items-center justify-center gap-3">
              <RefreshCw className="h-12 w-12 animate-spin text-white drop-shadow-[0_4px_0_#1e293b]" aria-hidden="true" />
              <p className="toy-block-title text-2xl text-white sm:text-3xl">
                함께 게임하기 방을 여는 중...
              </p>
            </div>
          }
        >
          <TogetherLobbyHub
            role="student"
            student={loggedInProfile}
            muted={soloMuted}
            onBackToLobby={() => setLobbyView('hub')}
            onEarnCoins={handleHomeEarnCoins}
          />
        </Suspense>
        {renderLobbyTransitionOverlay()}
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen text-[var(--text)] ${
        activeRoomCode.length !== 4 ? 'toy-sky-bg' : 'bg-[var(--bg)]'
      }`}
      style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom))' }}
    >
      {/* 상단 콤팩트 헤더 */}
      <header className="sticky top-0 z-20 border-b-[3px] border-[#1e293b] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2">
            {activeRoomCode.length === 4 ? (
              <button
                type="button"
                onClick={handleResetRoomCode}
                className="toy-block-hud inline-flex h-10 items-center gap-1.5 bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>로비로</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('pop', soloMuted);
                  setLobbyView('hub');
                }}
                className="toy-block-hud inline-flex h-10 items-center gap-1.5 bg-[#FEF08A] px-3.5 text-sm font-bold text-[#1e293b]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>로비로</span>
              </button>
            )}
            <span className="text-base font-bold tracking-tight text-[var(--text)]">
              {activeRoomCode.length === 4
                ? '원촌게임방'
                : lobbyView === 'solo'
                  ? '게임'
                  : '내 아바타 꾸미기 상점'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {loggedInProfile && activeRoomCode.length !== 4 && (
              <>
                <span className="toy-block-hud font-hud inline-flex h-10 items-center gap-1 bg-[#FEF08A] px-3 text-sm text-[#1e293b]">
                  <CoinSvg size={15} />
                  <span>{getStudentCoins(loggedInProfile)}</span>
                </span>
                <button
                  type="button"
                  onClick={handleToggleBgm}
                  aria-label={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
                  className={`toy-block-hud flex h-10 items-center gap-1 px-2.5 text-xs font-bold ${
                    bgmEnabled ? 'bg-[#A78BFA] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  <Music className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">BGM</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleSfx}
                  aria-label={sfxEnabled ? '효과음 끄기' : '효과음 켜기'}
                  className={`toy-block-hud flex h-10 w-10 items-center justify-center ${
                    sfxEnabled ? 'bg-[#38BDF8] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {sfxEnabled ? (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('pop', soloMuted);
                    handleLogoutStudent();
                  }}
                  className="toy-block-hud inline-flex h-10 items-center gap-1 bg-[#FB7185] px-3 text-xs font-bold text-white"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>로그아웃</span>
                </button>
              </>
            )}
            {activeRoomCode && (
              <span className="rounded-xl border-2 border-[#1e293b] bg-[var(--bg)] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[var(--text)]">
                방 {activeRoomCode}
              </span>
            )}
            {myProfile && activeRoomCode.length === 4 && (
              <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#1e293b] bg-[var(--surface-subtle)] px-2.5 py-1">
                <span className="text-xs font-extrabold text-[var(--text)]">
                  {myProfile.name}
                </span>
                {roomState && (
                  <span className="font-hud text-xs text-[var(--accent)]">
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
        className={`mx-auto flex flex-col gap-4 px-4 py-4 ${
          shopCornerOpen || activeRoomCode.length !== 4
            ? 'max-w-5xl'
            : 'max-w-2xl'
        }`}
      >
        {/* ======================== 단계 1-B: 게임 / 내 아바타 꾸미기 상점 서브 화면 ======================== */}
        {loggedInStudentId && loggedInProfile && activeRoomCode.length !== 4 && (
          <div className="flex flex-col gap-4">
            {lobbyView === 'solo' ? (
              <SoloArcadePanel
                student={loggedInProfile}
                muted={soloMuted}
                onEarnCoins={handleHomeEarnCoins}
                onOpenShop={() => {
                  setSoloPlaying(false);
                  setLobbyView('shop');
                }}
                onPlayingChange={setSoloPlaying}
              />
            ) : (
              <>
                <ShopBoutiquePanel
                  student={loggedInProfile}
                  onBuy={handleHomeShopBuy}
                  onEquip={handleHomeShopEquip}
                />
                {renderLobbyTransitionOverlay()}
              </>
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

      {/* 선생님 원클릭 '집중! 얼음!' 일시 잠금 오버레이 */}
      {activeRoomCode.length === 4 && Boolean(roomState?.attentionFrozen) && (
        <AttentionFreezeOverlay
          active={true}
          muted={soloMuted}
          onEmergencyExit={handleResetRoomCode}
        />
      )}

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
