import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Delete,
  Droplets,
  Flame,
  Maximize2,
  MessageCircle,
  Minimize2,
  Monitor,
  Play,
  RotateCw,
  Smartphone,
  Smile,
  Snowflake,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { loadPraiseStars, savePraiseStars } from '../../data/storage';
import { playSoundEffect, setBgmTempoMultiplier } from '../../domain/sound';
import type { StudentProfile } from '../../domain/types';
import {
  createAiFriends6,
  createRandomRoomCode,
  createTogetherHostChannel,
  createTogetherStudentChannel,
  LOBBY_QUICK_CHATS,
  profileToTogetherPlayer,
  TOGETHER_GAMES,
  type LobbyEmoteKind,
  type LobbyQuickChatKind,
  type PartyActionPayload,
  type TogetherGameId,
  type TogetherLiveMeta,
  type TogetherPlayer,
  type TogetherRoomState,
} from '../../transport/togetherRoom';
import { AttentionFreezeOverlay } from '../AttentionFreezeOverlay';
import { triggerHaptic } from '../gameEngine/toyEngine3d';
import { CoinSvg } from '../ShopItemArt';
import { StudentAvatar } from '../StudentAvatar';
import { PartyCeremony3D } from './PartyCeremony3D';
import { PartyHostStage3D, type QueuedPartyAction } from './PartyHostStage3D';
import { PartyStudentController } from './PartyStudentController';
import { TogetherPlayground3D } from './TogetherPlayground3D';

interface TogetherLobbyHubProps {
  /** 'student': 바로 방 번호 4자리 입력 키패드(선생님 방 만들기 숨김) / 'teacher': 바로 전자칠판 방 열기 */
  role?: 'student' | 'teacher';
  student?: StudentProfile;
  muted: boolean;
  onBackToLobby: () => void;
  onEarnCoins?: (earnedCoins: number) => void;
}

type TogetherMode = 'choose' | 'student-keypad' | 'student-room' | 'host-room';

/**
 * '함께 게임하기' 역할 분리 허브
 * - 학생 모드(role='student'): 방 번호 4자리 초대형 키패드 → 대기실(조이스틱·감정표현·빠른 말풍선 4종) → 8종 실시간 터치 컨트롤러 → 코인 보상
 * - 교사 모드(role='teacher'): 전자칠판 방 열기(4자리 전광판 · 집중 얼음 토글 · 단체사진 포토부스 · 3D 운동장 꿈나무 · 8종 3D 경기장 중계 · 3D 시상식)
 */
export function TogetherLobbyHub({
  role = 'student',
  student,
  muted,
  onBackToLobby,
  onEarnCoins,
}: TogetherLobbyHubProps) {
  const [mode, setMode] = useState<TogetherMode>(() =>
    role === 'teacher' ? 'host-room' : 'student-keypad',
  );

  // --- 학생 태블릿(입구 A) 상태 ---
  const [codeDraft, setCodeDraft] = useState<string>('');
  const [joinedCode, setJoinedCode] = useState<string>('');
  const [studentRoomState, setStudentRoomState] = useState<TogetherRoomState | null>(null);
  const rewardedMatchRef = useRef<number | null>(null);
  const studentChannelRef = useRef<ReturnType<typeof createTogetherStudentChannel> | null>(null);

  // --- 선생님 전자칠판(입구 B) 상태 ---
  const [hostState, setHostState] = useState<TogetherRoomState>(() => ({
    roomCode: createRandomRoomCode(),
    phase: 'lobby',
    selectedGameId: 'snowman',
    players: [],
    startedAt: null,
    updatedAt: Date.now(),
    attentionFrozen: false,
    praiseStarsCount: loadPraiseStars().count,
  }));
  const hostChannelRef = useRef<ReturnType<typeof createTogetherHostChannel> | null>(null);
  const hostStateRef = useRef<TogetherRoomState>(hostState);
  hostStateRef.current = hostState;
  const hostActionQueueRef = useRef<QueuedPartyAction[]>([]);
  const hostStageRef = useRef<HTMLDivElement | null>(null);
  const [isHostFullscreen, setIsHostFullscreen] = useState(false);

  // --- 호스트 3D 단체 포토부스 상태 ---
  const [photoCountdown, setPhotoCountdown] = useState<number | null>(null);
  const [photoCaptureTrigger, setPhotoCaptureTrigger] = useState<number>(0);
  const [photoFlashActive, setPhotoFlashActive] = useState<boolean>(false);
  const [photoToastVisible, setPhotoToastVisible] = useState<boolean>(false);
  const photoTimersRef = useRef<number[]>([]);
  const photoToastTimerRef = useRef<number | null>(null);

  const clearPhotoTimers = useCallback(() => {
    for (const timerId of photoTimersRef.current) {
      window.clearTimeout(timerId);
    }
    photoTimersRef.current = [];
  }, []);

  // 학생 대기실 가상 조이스틱 & 감정표현 상태
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [lastEmoteLabel, setLastEmoteLabel] = useState<string>(
    '조이스틱으로 뛰어다니고 말풍선과 버튼을 눌러봐요!',
  );
  const [avatarEmoteAnim, setAvatarEmoteAnim] = useState<LobbyEmoteKind | null>(null);
  const emoteTimerRef = useRef<number | null>(null);
  const joyDragRef = useRef<{ active: boolean; cx: number; cy: number; lastSentAt: number }>({
    active: false,
    cx: 0,
    cy: 0,
    lastSentAt: 0,
  });

  useEffect(() => {
    return () => {
      if (emoteTimerRef.current !== null) {
        window.clearTimeout(emoteTimerRef.current);
        emoteTimerRef.current = null;
      }
      clearPhotoTimers();
      if (photoToastTimerRef.current !== null) {
        window.clearTimeout(photoToastTimerRef.current);
        photoToastTimerRef.current = null;
      }
      setBgmTempoMultiplier(1.0);
    };
  }, [clearPhotoTimers]);

  useEffect(() => {
    const onFsChange = () => {
      setIsHostFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleHostFullscreen = async () => {
    playSoundEffect('pop', muted);
    const el = hostStageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // 일부 모바일 Safari 미지원 시 무시
    }
  };

  const studentRef = useRef(student);
  studentRef.current = student;
  const onEarnCoinsRef = useRef(onEarnCoins);
  onEarnCoinsRef.current = onEarnCoins;

  // 학생 채널 연결 (입구 A 입장 시 — mode/joinedCode가 바뀔 때만 재연결해 의도치 않은 PLAYER_LEAVE 방지)
  useEffect(() => {
    const activeStudent = studentRef.current;
    if (mode !== 'student-room' || joinedCode.length !== 4 || !activeStudent) {
      return;
    }

    const myPlayer = profileToTogetherPlayer(activeStudent);
    const channel = createTogetherStudentChannel(joinedCode, (nextState) => {
      setStudentRoomState(nextState);
      // 경기 종료 시 참여 학생 코인 보상 1회 자동 지급
      if (
        nextState.phase === 'finished' &&
        nextState.startedAt &&
        rewardedMatchRef.current !== nextState.startedAt
      ) {
        rewardedMatchRef.current = nextState.startedAt;
        onEarnCoinsRef.current?.(nextState.liveMeta?.rewardCoins ?? 35);
      }
    });
    studentChannelRef.current = channel;

    channel.sendEvent({
      type: 'PLAYER_JOIN',
      roomCode: joinedCode,
      player: myPlayer,
    });

    const retryTimer = window.setInterval(() => {
      const latest = studentRef.current;
      if (!latest) return;
      channel.sendEvent({
        type: 'PLAYER_JOIN',
        roomCode: joinedCode,
        player: profileToTogetherPlayer(latest),
      });
    }, 2200);

    return () => {
      window.clearInterval(retryTimer);
      channel.sendEvent({
        type: 'PLAYER_LEAVE',
        roomCode: joinedCode,
        playerId: activeStudent.id,
      });
      channel.destroy();
      studentChannelRef.current = null;
    };
  }, [mode, joinedCode]);

  // 호스트 채널 연결 (입구 B 진입 시)
  useEffect(() => {
    if (mode !== 'host-room') {
      return;
    }

    const roomCode = hostState.roomCode;
    const channel = createTogetherHostChannel(roomCode, (event) => {
      if (event.type === 'PLAYER_JOIN') {
        let isNewJoin = false;
        setHostState((prev) => {
          const exists = prev.players.some((p) => p.id === event.player.id);
          isNewJoin = !exists;
          const nextPlayers = exists
            ? prev.players.map((p) =>
                p.id === event.player.id ? { ...event.player, score: p.score } : p,
              )
            : [...prev.players, event.player];
          const next: TogetherRoomState = {
            ...prev,
            players: nextPlayers,
            updatedAt: Date.now(),
          };
          channel.publishState(next);
          return next;
        });
        if (isNewJoin) {
          playSoundEffect('pop', muted);
        }
      } else if (event.type === 'PLAYER_LEAVE') {
        setHostState((prev) => {
          const next: TogetherRoomState = {
            ...prev,
            players: prev.players.filter((p) => p.id !== event.playerId),
            updatedAt: Date.now(),
          };
          channel.publishState(next);
          return next;
        });
      } else if (event.type === 'PARTY_ACTION') {
        hostActionQueueRef.current.push({
          playerId: event.playerId,
          action: event.action,
        });
      }
    });

    hostChannelRef.current = channel;
    channel.publishState(hostStateRef.current);

    return () => {
      // 호스트 탭 전환·방 변경·이탈 시 학생 태블릿이 '얼음'에 영구 고착되지 않도록 즉시 해제 발행
      if (hostStateRef.current.attentionFrozen && hostStateRef.current.roomCode === roomCode) {
        const unfrozenState: TogetherRoomState = {
          ...hostStateRef.current,
          attentionFrozen: false,
          updatedAt: Date.now(),
        };
        channel.publishState(unfrozenState);
        if (typeof fetch === 'function') {
          void fetch(`/api/room?code=${encodeURIComponent(roomCode)}&role=host`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: unfrozenState }),
            keepalive: true,
          }).catch(() => {});
        }
      }
      channel.destroy();
      hostChannelRef.current = null;
    };
  }, [mode, muted, hostState.roomCode]);

  const updateAndPublishHost = useCallback(
    (updater: (prev: TogetherRoomState) => TogetherRoomState) => {
      setHostState((prev) => {
        const next = updater(prev);
        hostChannelRef.current?.publishState(next);
        return next;
      });
    },
    [],
  );

  const handleOpenHostRoom = () => {
    playSoundEffect('boost', muted);
    clearPhotoTimers();
    setPhotoCountdown(null);
    setPhotoFlashActive(false);
    if (hostStateRef.current.attentionFrozen) {
      hostChannelRef.current?.publishState({
        ...hostStateRef.current,
        attentionFrozen: false,
        updatedAt: Date.now(),
      });
    }
    const freshCode = createRandomRoomCode();
    hostActionQueueRef.current = [];
    setHostState({
      roomCode: freshCode,
      phase: 'lobby',
      selectedGameId: 'snowman',
      players: [],
      startedAt: null,
      updatedAt: Date.now(),
      attentionFrozen: false,
      praiseStarsCount: loadPraiseStars().count,
    });
    setMode('host-room');
  };

  const handleToggleAttentionFreeze = () => {
    triggerHaptic('tap');
    const nextFrozen = !hostState.attentionFrozen;
    playSoundEffect(nextFrozen ? 'boost' : 'pop', muted);
    updateAndPublishHost((prev) => ({
      ...prev,
      attentionFrozen: !prev.attentionFrozen,
      updatedAt: Date.now(),
    }));
  };

  const handleStartGroupPhoto = () => {
    if (photoCountdown !== null || hostState.phase !== 'lobby') return;
    triggerHaptic('tap');
    clearPhotoTimers();
    playSoundEffect('pop', muted);
    setPhotoCountdown(3);

    const t1 = window.setTimeout(() => {
      playSoundEffect('pop', muted);
      setPhotoCountdown(2);
    }, 950);

    const t2 = window.setTimeout(() => {
      playSoundEffect('pop', muted);
      setPhotoCountdown(1);
    }, 1900);

    const t3 = window.setTimeout(() => {
      playSoundEffect('finish', muted);
      setPhotoCountdown(null);
      setPhotoFlashActive(true);
      setPhotoCaptureTrigger((prev) => prev + 1);
    }, 2850);

    const t4 = window.setTimeout(() => {
      setPhotoFlashActive(false);
      photoTimersRef.current = [];
    }, 3120);

    photoTimersRef.current = [t1, t2, t3, t4];
  };

  const handlePhotoCaptured = useCallback(() => {
    setPhotoToastVisible(true);
    if (photoToastTimerRef.current !== null) {
      window.clearTimeout(photoToastTimerRef.current);
    }
    photoToastTimerRef.current = window.setTimeout(() => {
      photoToastTimerRef.current = null;
      setPhotoToastVisible(false);
    }, 2200);
  }, []);

  const hasAiFriends = useMemo(
    () => hostState.players.some((p) => p.isAi),
    [hostState.players],
  );

  const handleToggleAiFriends = () => {
    playSoundEffect('boost', muted);
    updateAndPublishHost((prev) => {
      if (prev.players.some((p) => p.isAi)) {
        return {
          ...prev,
          players: prev.players.filter((p) => !p.isAi),
          updatedAt: Date.now(),
        };
      }
      const realOnly = prev.players.filter((p) => !p.isAi);
      return {
        ...prev,
        players: [...realOnly, ...createAiFriends6()],
        updatedAt: Date.now(),
      };
    });
  };

  const handleHostStartGame = () => {
    playSoundEffect('boost', muted);
    clearPhotoTimers();
    setPhotoCountdown(null);
    setPhotoFlashActive(false);
    hostActionQueueRef.current = [];
    updateAndPublishHost((prev) => {
      // 입장한 학생이 없으면 바로 테스트할 수 있도록 AI 친구 6명 자동 추가
      const roster = prev.players.length > 0 ? prev.players : createAiFriends6();
      return {
        ...prev,
        phase: 'playing',
        attentionFrozen: false,
        startedAt: Date.now(),
        players: roster.map((p) => ({ ...p, score: 0, eliminated: false })),
        liveMeta: undefined,
        updatedAt: Date.now(),
      };
    });
  };

  const handleHostSyncLive = useCallback(
    (liveMeta: TogetherLiveMeta, updatedPlayers: TogetherPlayer[]) => {
      updateAndPublishHost((prev) => {
        if (prev.phase !== 'playing') return prev;
        return {
          ...prev,
          players: updatedPlayers,
          liveMeta,
          updatedAt: Date.now(),
        };
      });
    },
    [updateAndPublishHost],
  );

  const handleHostFinishMatch = useCallback(
    (liveMeta: TogetherLiveMeta, finalPlayers: TogetherPlayer[]) => {
      setBgmTempoMultiplier(1.0);
      let nextPraiseStarsCount: number | undefined;
      if (liveMeta.isCoopVictory === true) {
        const currentPraise = loadPraiseStars();
        const grownCount = currentPraise.count + 1;
        savePraiseStars({ count: grownCount, goal: currentPraise.goal });
        nextPraiseStarsCount = grownCount;
      }

      updateAndPublishHost((prev) => ({
        ...prev,
        phase: 'finished',
        attentionFrozen: false,
        players: finalPlayers,
        liveMeta,
        praiseStarsCount:
          nextPraiseStarsCount ?? prev.praiseStarsCount ?? loadPraiseStars().count,
        updatedAt: Date.now(),
      }));
    },
    [updateAndPublishHost],
  );

  const handleHostBackToWaiting = () => {
    playSoundEffect('pop', muted);
    setBgmTempoMultiplier(1.0);
    hostActionQueueRef.current = [];
    updateAndPublishHost((prev) => ({
      ...prev,
      phase: 'lobby',
      attentionFrozen: false,
      startedAt: null,
      liveMeta: undefined,
      praiseStarsCount: prev.praiseStarsCount ?? loadPraiseStars().count,
      players: prev.players.map((p) => ({ ...p, score: 0, eliminated: false })),
      updatedAt: Date.now(),
    }));
  };

  const handleSelectGame = (gameId: TogetherGameId) => {
    playSoundEffect('pop', muted);
    updateAndPublishHost((prev) => ({
      ...prev,
      selectedGameId: gameId,
      updatedAt: Date.now(),
    }));
  };

  const handleKeypadDigit = (digit: string) => {
    if (codeDraft.length >= 4) return;
    playSoundEffect('pop', muted);
    setCodeDraft((prev) => prev + digit);
  };

  const handleStudentEnterRoom = () => {
    if (codeDraft.length !== 4) return;
    playSoundEffect('boost', muted);
    setJoinedCode(codeDraft);
    setStudentRoomState(null);
    setMode('student-room');
  };

  const handleStudentSendAction = useCallback(
    (action: PartyActionPayload) => {
      const currentStudent = studentRef.current;
      if (!currentStudent) return;
      studentChannelRef.current?.sendEvent({
        type: 'PARTY_ACTION',
        roomCode: joinedCode,
        playerId: currentStudent.id,
        action,
      });
    },
    [joinedCode],
  );

  const triggerStudentLobbyEmote = (emote: LobbyEmoteKind, label: string) => {
    playSoundEffect(emote === 'backflip' || emote === 'jump' ? 'boost' : 'pop', muted);
    setLastEmoteLabel(label);
    setAvatarEmoteAnim(emote);
    handleStudentSendAction({ kind: 'LOBBY_EMOTE', emote });
    if (emoteTimerRef.current !== null) {
      window.clearTimeout(emoteTimerRef.current);
    }
    emoteTimerRef.current = window.setTimeout(() => {
      emoteTimerRef.current = null;
      setAvatarEmoteAnim((prev) => (prev === emote ? null : prev));
    }, 900);
  };

  const triggerStudentQuickChat = (chatId: LobbyQuickChatKind, text: string) => {
    triggerHaptic('tap');
    playSoundEffect('pop', muted);
    setLastEmoteLabel(text);
    setAvatarEmoteAnim('jump');
    handleStudentSendAction({ kind: 'LOBBY_CHAT', chat: chatId });
    if (emoteTimerRef.current !== null) {
      window.clearTimeout(emoteTimerRef.current);
    }
    emoteTimerRef.current = window.setTimeout(() => {
      emoteTimerRef.current = null;
      setAvatarEmoteAnim((prev) => (prev === 'jump' ? null : prev));
    }, 650);
  };

  const updateJoystickFromPointer = (clientX: number, clientY: number, forceSend = false) => {
    const st = joyDragRef.current;
    const maxR = 46;
    const rawDx = clientX - st.cx;
    const rawDy = clientY - st.cy;
    const dist = Math.hypot(rawDx, rawDy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(rawDy, rawDx);
    const kx = dist > 1 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 1 ? Math.sin(ang) * clamped : 0;
    setJoyKnob({ x: kx, y: ky });

    const now = performance.now();
    if (forceSend || now - st.lastSentAt >= 120) {
      st.lastSentAt = now;
      handleStudentSendAction({
        kind: 'LOBBY_MOVE',
        dx: Number((kx / maxR).toFixed(2)),
        dz: Number((ky / maxR).toFixed(2)),
      });
    }
  };

  // ======================== 1) 듀얼 입구 선택 화면 ========================
  if (mode === 'choose') {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              onBackToLobby();
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 justify-self-start bg-[#FACC15] px-4 text-base font-bold text-[#1e293b] sm:h-12 sm:px-5 sm:text-lg"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>로비로</span>
          </button>

          <h1
            className="toy-block-title pointer-events-none justify-self-center overflow-visible px-2 py-1 text-center leading-snug whitespace-nowrap text-white"
            style={{ fontSize: 'clamp(24px, 3.6vw, 44px)' }}
          >
            함께 게임하기
          </h1>
          <div />
        </header>

        <div className="mx-auto grid min-h-0 w-full max-w-5xl flex-1 grid-cols-1 gap-4 py-2 md:grid-cols-2 md:gap-6">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              setCodeDraft('');
              setMode('student-keypad');
            }}
            className="toy-block flex min-h-[240px] flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] p-6 text-center md:h-full"
          >
            <span className="rounded-full border-[3px] border-[#1e293b] bg-[#FEF08A] px-4 py-1 text-sm font-extrabold text-[#1e293b] shadow-[0_3px_0_#1e293b]">
              학생 태블릿용
            </span>
            <div className="flex h-28 w-28 items-center justify-center rounded-[28px] border-[4px] border-[#1e293b] bg-white shadow-[0_6px_0_#1e293b] sm:h-32 sm:w-32">
              <Smartphone className="h-16 w-16 text-[#0284C7] sm:h-20 sm:w-20" strokeWidth={2.3} aria-hidden="true" />
            </div>
            <span
              className="font-jua leading-tight text-white"
              style={{
                fontSize: 'clamp(30px, 3.6vw, 46px)',
                paintOrder: 'stroke fill',
                WebkitTextStroke: '5px #1e293b',
                textShadow: '0 5px 0 #1e293b',
              }}
            >
              방 번호로 들어가기
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenHostRoom}
            className="toy-block flex min-h-[240px] flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#C084FC] via-[#A855F7] to-[#7C3AED] p-6 text-center md:h-full"
          >
            <span className="rounded-full border-[3px] border-[#1e293b] bg-[#FEF08A] px-4 py-1 text-sm font-extrabold text-[#1e293b] shadow-[0_3px_0_#1e293b]">
              선생님 전자칠판용
            </span>
            <div className="flex h-28 w-28 items-center justify-center rounded-[28px] border-[4px] border-[#1e293b] bg-white shadow-[0_6px_0_#1e293b] sm:h-32 sm:w-32">
              <Monitor className="h-16 w-16 text-[#7C3AED] sm:h-20 sm:w-20" strokeWidth={2.3} aria-hidden="true" />
            </div>
            <span
              className="font-jua leading-tight text-white"
              style={{
                fontSize: 'clamp(30px, 3.6vw, 46px)',
                paintOrder: 'stroke fill',
                WebkitTextStroke: '5px #1e293b',
                textShadow: '0 5px 0 #1e293b',
              }}
            >
              전자칠판 방 만들기
            </span>
          </button>
        </div>
      </div>
    );
  }

  // ======================== 2) 입구 A: 학생 초대형 키패드 ========================
  if (mode === 'student-keypad' && student) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              setStudentRoomState(null);
              if (role === 'student') {
                onBackToLobby();
              } else {
                setMode('choose');
              }
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 justify-self-start bg-[#FACC15] px-4 text-base font-bold text-[#1e293b]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>{role === 'student' ? '로비로' : '뒤로'}</span>
          </button>
          <h1
            className="toy-block-title pointer-events-none justify-self-center whitespace-nowrap text-white"
            style={{ fontSize: 'clamp(22px, 3.2vw, 38px)' }}
          >
            방 번호 4자리 입력!
          </h1>
          <div />
        </header>

        <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col items-center justify-center gap-5 md:flex-row">
          <div className="toy-block hidden flex-col items-center justify-center gap-2 bg-gradient-to-b from-[#E0F2FE] to-[#FEF9C3] px-8 py-6 md:flex">
            <StudentAvatar student={student} size={170} mood="idle" highlighted hideShadow />
            <span
              className="font-jua text-3xl text-white"
              style={{
                paintOrder: 'stroke fill',
                WebkitTextStroke: '4px #1e293b',
                textShadow: '0 4px 0 #1e293b',
              }}
            >
              {student.name}
            </span>
          </div>

          <div className="toy-block flex w-full max-w-md flex-col items-center gap-3.5 bg-white p-5">
            <div className="grid w-full grid-cols-4 gap-2.5">
              {[0, 1, 2, 3].map((slot) => {
                const digit = codeDraft[slot] ?? '';
                return (
                  <div
                    key={slot}
                    className={`font-hud flex h-16 items-center justify-center rounded-2xl border-[4px] border-[#1e293b] text-4xl sm:h-18 ${
                      digit ? 'bg-[#FEF08A] text-[#1e293b]' : 'bg-[#F1F5F9] text-[#CBD5E1]'
                    }`}
                  >
                    {digit || '•'}
                  </div>
                );
              })}
            </div>

            <div className="grid w-full grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeypadDigit(digit)}
                  className="toy-block-hud font-hud flex h-14 items-center justify-center bg-[#F8FAFC] text-3xl text-[#1e293b] hover:bg-[#FEF9C3] sm:h-16"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('pop', muted);
                  setCodeDraft('');
                }}
                className="toy-block-hud flex h-14 items-center justify-center bg-[#E2E8F0] text-base font-bold text-[#475569] sm:h-16"
              >
                지우기
              </button>
              <button
                type="button"
                onClick={() => handleKeypadDigit('0')}
                className="toy-block-hud font-hud flex h-14 items-center justify-center bg-[#F8FAFC] text-3xl text-[#1e293b] hover:bg-[#FEF9C3] sm:h-16"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('pop', muted);
                  setCodeDraft((prev) => prev.slice(0, -1));
                }}
                aria-label="한 글자 지우기"
                className="toy-block-hud flex h-14 items-center justify-center bg-[#E2E8F0] text-[#1e293b] sm:h-16"
              >
                <Delete className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              disabled={codeDraft.length !== 4}
              onClick={handleStudentEnterRoom}
              className="toy-block h-15 w-full bg-gradient-to-b from-[#4ADE80] to-[#16A34A] disabled:opacity-45"
            >
              <span className="toy-block-title text-2xl text-white">입장!</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ======================== 3) 입구 A: 학생 대기실 · 8종 컨트롤러 · 시상식 보상 ========================
  if (mode === 'student-room' && student) {
    const remoteState = studentRoomState;
    const isFrozen = Boolean(remoteState?.attentionFrozen);
    const phase = remoteState?.phase ?? 'lobby';
    const activeGameId = remoteState?.selectedGameId ?? 'snowman';
    const activeGameMeta = TOGETHER_GAMES.find((g) => g.id === activeGameId);

    const handleExitStudentRoom = () => {
      playSoundEffect('pop', muted);
      setCodeDraft('');
      setStudentRoomState(null);
      setMode(role === 'student' ? 'student-keypad' : 'choose');
    };

    if (phase === 'playing' && remoteState) {
      const remainSec = remoteState.liveMeta?.timeLeft ?? 0;
      const isGolden = remainSec <= 10 && remainSec > 0;
      return (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          {isFrozen && (
            <AttentionFreezeOverlay
              active={true}
              muted={muted}
              onEmergencyExit={handleExitStudentRoom}
            />
          )}
          <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border-[3px] border-[#1e293b] bg-white px-4 py-2 shadow-[0_4px_0_#1e293b]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 rounded-full border-2 border-[#1e293b] bg-[#A855F7] px-3 py-0.5 text-xs font-extrabold tabular-nums text-white">
                방 {joinedCode}
              </span>
              <span className="font-jua truncate text-lg text-[#1e293b]">
                {activeGameMeta?.title}
              </span>
            </div>
            <span
              className={`font-hud inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-0.5 text-xl tabular-nums ${
                isGolden
                  ? 'animate-pulse border-2 border-[#1e293b] bg-[#FACC15] text-[#1e293b]'
                  : 'text-[#0284C7]'
              }`}
            >
              {isGolden && <Flame className="h-4 w-4 fill-[#DC2626] text-[#1e293b]" aria-hidden="true" />}
              <span>{remainSec}초</span>
            </span>
          </div>

          <PartyStudentController
            gameId={activeGameId}
            student={student}
            roomState={remoteState}
            muted={muted}
            onSendAction={handleStudentSendAction}
          />
        </div>
      );
    }

    if (phase === 'finished' && remoteState) {
      return (
        <>
          {isFrozen && (
            <AttentionFreezeOverlay
              active={true}
              muted={muted}
              onEmergencyExit={handleExitStudentRoom}
            />
          )}
          <div className="toy-block mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#FEF08A] via-[#FFFBEB] to-[#FFFFFF] p-6 text-center">
            <Trophy className="h-16 w-16 text-[#F59E0B]" aria-hidden="true" />
            <h2 className="toy-block-title text-3xl text-[#F59E0B] sm:text-4xl">
              {remoteState.liveMeta?.winnerLabel || '경기 완료!'}
            </h2>
            <StudentAvatar student={student} size={170} mood="excited" highlighted hideShadow />
            <div className="inline-flex items-center gap-2 rounded-full border-[3px] border-[#1e293b] bg-[#FEF08A] px-6 py-2 font-hud text-2xl text-[#B45309] shadow-[0_4px_0_#1e293b]">
              <CoinSvg size={24} />
              <span>+{remoteState.liveMeta?.rewardCoins ?? 35} 코인 획득!</span>
            </div>
            <p className="font-jua text-base text-[#475569]">
              선생님이 다음 게임을 준비하면 자동으로 대기실로 돌아가요!
            </p>
          </div>
        </>
      );
    }

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {isFrozen && (
          <AttentionFreezeOverlay
            active={true}
            muted={muted}
            onEmergencyExit={handleExitStudentRoom}
          />
        )}
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={handleExitStudentRoom}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 justify-self-start bg-[#FACC15] px-4 text-base font-bold text-[#1e293b]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>방 나가기</span>
          </button>

          <span className="toy-block-hud font-hud justify-self-center bg-white px-5 py-1.5 text-xl text-[#7C3AED] sm:text-2xl">
            방 {joinedCode}
          </span>
          <div />
        </header>

        <div className="toy-block mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col justify-between gap-3 bg-gradient-to-b from-[#E0F2FE] via-[#FFFFFF] to-[#FEF9C3] p-3.5 sm:p-5">
          {/* 상단 안내 말풍선 + 내 캐릭터 미니 상태 */}
          <div className="flex flex-col items-center gap-1.5 text-center">
            <div className="animate-bubble-gentle-float rounded-[22px] border-[3.5px] border-[#1e293b] bg-[#FEF08A] px-5 py-1.5 shadow-[0_4px_0_#1e293b]">
              <p className="font-jua text-lg text-[#1e293b] sm:text-2xl">
                {lastEmoteLabel}
              </p>
            </div>
            <p className="text-xs font-extrabold text-[#475569]">
              전자칠판 운동장을 보며 친구들과 인사하고 신나게 뛰어놀아요!
            </p>
          </div>

          {/* 원터치 빠른 소셜 말풍선 4종 (LOBBY_QUICK_CHATS · 이모지 0개) */}
          <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
            {LOBBY_QUICK_CHATS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => triggerStudentQuickChat(item.id, item.text)}
                style={{ backgroundColor: item.color }}
                className="toy-block-hud flex h-11 items-center justify-center gap-1.5 px-2.5 text-sm font-black text-[#1e293b] shadow-[0_4px_0_#1e293b] sm:h-12 sm:text-base"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-[#1e293b]" strokeWidth={2.5} aria-hidden="true" />
                <span className="truncate">{item.text}</span>
              </button>
            ))}
          </div>

          {/* 3단 실시간 조종 컨트롤러: 좌측 360° 조이스틱 | 중앙 내 캐릭터 | 우측 5종 액션 버튼 */}
          <div className="grid min-h-0 flex-1 grid-cols-1 items-center gap-3.5 md:grid-cols-[1fr_auto_1.2fr]">
            {/* 좌측: 360도 가상 조이스틱 (앞·뒤·좌·우 자유 이동) */}
            <div className="flex flex-col items-center justify-center gap-2">
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const rect = e.currentTarget.getBoundingClientRect();
                  joyDragRef.current = {
                    active: true,
                    cx: rect.left + rect.width / 2,
                    cy: rect.top + rect.height / 2,
                    lastSentAt: 0,
                  };
                  updateJoystickFromPointer(e.clientX, e.clientY, true);
                }}
                onPointerMove={(e) => {
                  if (!joyDragRef.current.active) return;
                  e.preventDefault();
                  updateJoystickFromPointer(e.clientX, e.clientY, false);
                }}
                onPointerUp={() => {
                  if (!joyDragRef.current.active) return;
                  joyDragRef.current.active = false;
                  setJoyKnob({ x: 0, y: 0 });
                  handleStudentSendAction({ kind: 'LOBBY_MOVE', dx: 0, dz: 0 });
                }}
                onPointerCancel={() => {
                  joyDragRef.current.active = false;
                  setJoyKnob({ x: 0, y: 0 });
                  handleStudentSendAction({ kind: 'LOBBY_MOVE', dx: 0, dz: 0 });
                }}
                style={{ touchAction: 'none', userSelect: 'none' }}
                className="relative flex h-36 w-36 cursor-grab items-center justify-center rounded-full border-[5px] border-[#1e293b] bg-gradient-to-b from-[#BAE6FD] to-[#7DD3FC] shadow-[0_7px_0_#1e293b] active:cursor-grabbing sm:h-42 sm:w-42"
                aria-label="캐릭터 이동 조이스틱"
              >
                <ChevronUp className="pointer-events-none absolute top-1.5 h-4 w-4 text-[#0369A1]" strokeWidth={3} aria-hidden="true" />
                <ChevronDown className="pointer-events-none absolute bottom-1.5 h-4 w-4 text-[#0369A1]" strokeWidth={3} aria-hidden="true" />
                <ChevronLeft className="pointer-events-none absolute left-1.5 h-4 w-4 text-[#0369A1]" strokeWidth={3} aria-hidden="true" />
                <ChevronRight className="pointer-events-none absolute right-1.5 h-4 w-4 text-[#0369A1]" strokeWidth={3} aria-hidden="true" />
                <div
                  className="pointer-events-none flex h-15 w-15 items-center justify-center rounded-full border-[4px] border-[#1e293b] bg-gradient-to-b from-[#FEF08A] to-[#F59E0B] shadow-[0_5px_0_#1e293b]"
                  style={{
                    transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                  }}
                >
                  <span className="font-jua text-sm text-[#1e293b]">이동</span>
                </div>
              </div>
              <span className="rounded-full border-2 border-[#1e293b] bg-white px-3 py-0.5 text-xs font-extrabold text-[#1e293b]">
                앞 · 뒤 · 좌 · 우 이동
              </span>
            </div>

            {/* 중앙: 내 3D 아바타 리액션 */}
            <div className="hidden flex-col items-center justify-center gap-1 md:flex">
              <div
                className={`transition-transform duration-300 ${
                  avatarEmoteAnim === 'backflip'
                    ? '-rotate-180 scale-110'
                    : avatarEmoteAnim === 'jump'
                      ? '-translate-y-6 scale-105'
                      : avatarEmoteAnim === 'laugh' || avatarEmoteAnim === 'cheer'
                        ? 'scale-110'
                        : ''
                }`}
              >
                <StudentAvatar
                  student={student}
                  size={150}
                  mood={
                    avatarEmoteAnim === 'cry'
                      ? 'oops'
                      : avatarEmoteAnim
                        ? 'excited'
                        : 'idle'
                  }
                  highlighted
                  hideShadow
                />
              </div>
              <span
                className="font-jua text-2xl text-white"
                style={{
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '4px #1e293b',
                  textShadow: '0 3px 0 #1e293b',
                }}
              >
                {student.name}
              </span>
            </div>

            {/* 우측: 5종 대형 액션·감정표현 장난감 버튼 (이모지 금지 — Lucide 벡터 아이콘 사용) */}
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => triggerStudentLobbyEmote('jump', '점프! 높이 뛰어오르기!')}
                className="toy-block-hud flex h-14 items-center justify-center gap-1.5 bg-gradient-to-b from-[#86EFAC] to-[#22C55E] text-lg font-black text-white shadow-[0_5px_0_#1e293b] sm:h-16 sm:text-xl"
              >
                <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>점프!</span>
              </button>
              <button
                type="button"
                onClick={() => triggerStudentLobbyEmote('backflip', '백덤블링! 공중 회전!')}
                className="toy-block-hud flex h-14 items-center justify-center gap-1.5 bg-gradient-to-b from-[#C4B5FD] to-[#7C3AED] text-lg font-black text-white shadow-[0_5px_0_#1e293b] sm:h-16 sm:text-xl"
              >
                <RotateCw className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>백덤블링!</span>
              </button>
              <button
                type="button"
                onClick={() => triggerStudentLobbyEmote('laugh', '하하하! 신난다!')}
                className="toy-block-hud flex h-14 items-center justify-center gap-1.5 bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-lg font-black text-[#1e293b] shadow-[0_5px_0_#1e293b] sm:h-16 sm:text-xl"
              >
                <Smile className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>웃음</span>
              </button>
              <button
                type="button"
                onClick={() => triggerStudentLobbyEmote('cry', '으앙! 눈물 뚝뚝!')}
                className="toy-block-hud flex h-14 items-center justify-center gap-1.5 bg-gradient-to-b from-[#7DD3FC] to-[#0284C7] text-lg font-black text-white shadow-[0_5px_0_#1e293b] sm:h-16 sm:text-xl"
              >
                <Droplets className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>눈물</span>
              </button>
              <button
                type="button"
                onClick={() => triggerStudentLobbyEmote('cheer', '만세! 다 같이 화이팅!')}
                className="toy-block-hud col-span-2 flex h-13 items-center justify-center gap-1.5 bg-gradient-to-b from-[#FDA4AF] to-[#EC4899] text-lg font-black text-white shadow-[0_5px_0_#1e293b] sm:text-xl"
              >
                <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>만세 흔들기!</span>
              </button>
            </div>
          </div>

          {remoteState && remoteState.players.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {remoteState.players.map((p) => (
                <span
                  key={p.id}
                  className="rounded-full border-2 border-[#1e293b] bg-white px-3 py-0.5 text-xs font-extrabold text-[#1e293b] shadow-[0_2px_0_#1e293b]"
                >
                  {p.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ======================== 4) 입구 B: 선생님 전자칠판 방 (전체화면 지원) ========================
  return (
    <div
      ref={hostStageRef}
      className={`relative flex min-h-0 flex-1 flex-col gap-3 ${
        isHostFullscreen ? 'toy-sky-bg h-screen w-screen p-3 sm:p-4' : ''
      }`}
    >
      {/* 기념사진 저장 완료 토스트 배너 (2.2초) */}
      {photoToastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="animate-pop-in pointer-events-none fixed top-5 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-2 rounded-full border-[4px] border-[#1e293b] bg-[#BBF7D0] px-6 py-2.5 shadow-[0_6px_0_#1e293b]"
        >
          <CheckCircle2 className="h-6 w-6 text-[#15803D]" strokeWidth={2.8} aria-hidden="true" />
          <span className="font-jua text-xl text-[#1e293b] sm:text-2xl">
            기념사진 저장 완료!
          </span>
        </div>
      )}

      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[24px] border-[4px] border-[#1e293b] bg-white/95 px-3 py-2 shadow-[0_6px_0_#1e293b] sm:px-4">
        <div className="flex items-center gap-2">
          {role === 'teacher' ? (
            <button
              type="button"
              onClick={handleOpenHostRoom}
              className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#FACC15] px-3.5 text-sm font-bold text-[#1e293b] hover:bg-[#FDE047]"
            >
              <span>새 방 번호</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                playSoundEffect('pop', muted);
                clearPhotoTimers();
                setPhotoCountdown(null);
                if (hostStateRef.current.attentionFrozen) {
                  updateAndPublishHost((prev) => ({
                    ...prev,
                    attentionFrozen: false,
                    updatedAt: Date.now(),
                  }));
                }
                setMode('choose');
              }}
              className="toy-block-hud inline-flex h-11 items-center gap-1 bg-[#FACC15] px-3.5 text-sm font-bold text-[#1e293b]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>나가기</span>
            </button>
          )}

          <div className="flex items-center gap-2 rounded-2xl border-[3px] border-[#1e293b] bg-[#1e293b] px-4 py-1 text-white">
            <span className="text-xs font-extrabold text-[#94A3B8]">방 번호</span>
            <span className="font-hud text-2xl tracking-[0.22em] text-[#FACC15] sm:text-3xl">
              {hostState.roomCode}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#E0F2FE] px-3.5 text-sm font-extrabold text-[#0369A1]">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>{hostState.players.length}명</span>
          </span>

          {/* 선생님 원클릭 '집중! 얼음!' / '얼음 해제!' 토글 (대기실 · 경기 중 모두 접근 가능) */}
          <button
            type="button"
            onClick={handleToggleAttentionFreeze}
            className={`toy-block-hud inline-flex h-11 items-center gap-1.5 px-3.5 text-sm font-black ${
              hostState.attentionFrozen
                ? 'bg-gradient-to-b from-[#38BDF8] to-[#0284C7] text-white ring-2 ring-[#1e293b]'
                : 'bg-gradient-to-b from-[#BAE6FD] to-[#7DD3FC] text-[#1e293b]'
            }`}
          >
            <Snowflake
              className={`h-4 w-4 shrink-0 ${hostState.attentionFrozen ? 'animate-spin' : ''}`}
              style={hostState.attentionFrozen ? { animationDuration: '6s' } : undefined}
              strokeWidth={2.5}
              aria-hidden="true"
            />
            <span>{hostState.attentionFrozen ? '얼음 해제!' : '집중! 얼음!'}</span>
          </button>

          {hostState.phase === 'lobby' && (
            <>
              <button
                type="button"
                disabled={photoCountdown !== null}
                onClick={handleStartGroupPhoto}
                className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-gradient-to-b from-[#FDA4AF] to-[#EC4899] px-3.5 text-sm font-black text-white disabled:opacity-60"
              >
                <Camera className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span>단체사진 찰칵!</span>
              </button>

              <button
                type="button"
                onClick={handleToggleAiFriends}
                className={`toy-block-hud inline-flex h-11 items-center gap-1.5 px-3.5 text-sm font-bold ${
                  hasAiFriends
                    ? 'bg-[#DDD6FE] text-[#5B21B6]'
                    : 'bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-[#1e293b]'
                }`}
              >
                <Bot className="h-5 w-5" aria-hidden="true" />
                <span>{hasAiFriends ? 'AI 친구 비우기' : 'AI 친구 6명 채우기'}</span>
              </button>
            </>
          )}

          {hostState.phase === 'playing' && (
            <button
              type="button"
              onClick={handleHostBackToWaiting}
              className="toy-block-hud h-11 bg-[#FB7185] px-4 text-sm font-bold text-white"
            >
              경기 중단
            </button>
          )}

          {typeof document !== 'undefined' &&
            typeof document.documentElement.requestFullscreen === 'function' && (
              <button
                type="button"
                onClick={() => void toggleHostFullscreen()}
                aria-label={isHostFullscreen ? '전체화면 나가기' : '전자칠판 전체화면'}
                className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#E0F2FE] px-3.5 text-sm font-bold text-[#0369A1] hover:bg-[#BAE6FD]"
              >
                {isHostFullscreen ? (
                  <Minimize2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {isHostFullscreen ? '창 크기' : '전체화면'}
                </span>
              </button>
            )}
        </div>
      </header>

      {/* 상태별 전자칠판 메인 무대: 대기실(3D 운동장) / 경기 중(8종 3D 중계) / 종료(3D 시상식) */}
      {hostState.phase === 'playing' ? (
        <PartyHostStage3D
          key={`${hostState.selectedGameId}-${hostState.startedAt}`}
          gameId={hostState.selectedGameId}
          players={hostState.players}
          actionQueueRef={hostActionQueueRef}
          muted={muted}
          frozen={Boolean(hostState.attentionFrozen)}
          onSyncState={handleHostSyncLive}
          onFinishMatch={handleHostFinishMatch}
        />
      ) : hostState.phase === 'finished' ? (
        <PartyCeremony3D
          players={hostState.players}
          liveMeta={hostState.liveMeta}
          onReturnToLobby={handleHostBackToWaiting}
        />
      ) : (
        <>
          <div className="relative min-h-[210px] flex-1">
            <TogetherPlayground3D
              players={hostState.players}
              actionQueueRef={hostActionQueueRef}
              praiseStarsCount={hostState.praiseStarsCount ?? 0}
              photoPoseActive={photoCountdown !== null || photoFlashActive}
              captureTrigger={photoCaptureTrigger}
              onPhotoCaptured={handlePhotoCaptured}
            />

            {/* 3 → 2 → 1 포토부스 카운트다운 오버레이 */}
            {photoCountdown !== null && (
              <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#1e293b]/15">
                <span className="animate-pop-in inline-flex items-center gap-1.5 rounded-full border-[3.5px] border-[#1e293b] bg-[#FEF08A] px-5 py-1.5 font-jua text-lg text-[#1e293b] shadow-[0_4px_0_#1e293b] sm:text-xl">
                  <Camera className="h-5 w-5 text-[#1e293b]" strokeWidth={2.5} aria-hidden="true" />
                  <span>다 같이 카메라 보고 만세!</span>
                </span>
                <span
                  key={photoCountdown}
                  className="animate-pop-in font-hud leading-none text-white"
                  style={{
                    fontSize: 'clamp(76px, 11vw, 132px)',
                    paintOrder: 'stroke fill',
                    WebkitTextStroke: '8px #1e293b',
                    textShadow: '0 8px 0 #1e293b',
                  }}
                >
                  {photoCountdown}
                </span>
              </div>
            )}

            {/* 셔터 플래시 효과 */}
            {photoFlashActive && (
              <div className="pointer-events-none absolute inset-0 z-30 rounded-[24px] bg-white/85 transition-opacity" />
            )}
          </div>

          <div className="toy-block flex shrink-0 flex-col gap-2.5 bg-white p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TOGETHER_GAMES.map((game) => {
                const selected = hostState.selectedGameId === game.id;
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => handleSelectGame(game.id)}
                    className={`toy-block-hud flex h-13 flex-col items-center justify-center px-2 text-center leading-tight ${
                      selected
                        ? `bg-gradient-to-b ${game.gradient} text-[#1e293b] ring-2 ring-[#1e293b]`
                        : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#FEF9C3]'
                    }`}
                  >
                    <span className="truncate text-xs font-extrabold sm:text-sm">
                      {game.shortTitle}
                    </span>
                    <span className="text-[10px] font-bold opacity-80">
                      {game.modeTag}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleHostStartGame}
              className="toy-block inline-flex h-14 w-full items-center justify-center gap-2 bg-gradient-to-b from-[#4ADE80] to-[#16A34A]"
            >
              <Play className="h-6 w-6 fill-white text-white" aria-hidden="true" />
              <span className="toy-block-title text-2xl text-white">
                게임 시작!
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
