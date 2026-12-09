import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  Flame,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Pin,
  Play,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
  Snowflake,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyCoinRewardsToStudents,
  calculateCoinRewards,
  equipShopItem,
  purchaseShopItem,
} from '../domain/shopCatalog';
import {
  handleArcadeAnswer,
  handleCafeServe,
  handleFishCatch,
  handleGoldPickChest,
  handleRedLightStep,
  handleSkyJump,
  handleTowerAction,
  handleZepMove,
  isArcadeGameType,
  isSelfPacedArcade,
  resolveZepOxRound,
  tickArcadeTimer,
} from '../domain/arcadeEngine';
import {
  connectStudent,
  createInitialRoomState,
  nextQuestion,
  resetGame,
  revealQuestion,
  startGame,
  submitStudentAnswer,
  togglePause,
  triggerStudentAction,
} from '../domain/gameEngine';
import {
  getBgmVolume,
  getSfxVolume,
  playCurtainSound,
  playSoundEffect,
  resumeBgmIfSuspended,
  setBgmMuted,
  setBgmTempoMultiplier,
  setBgmVolume,
  setSfxVolume,
  startBgm,
  stopBgm,
} from '../domain/sound';
import { speakKorean, stopSpeaking } from '../domain/tts';
import {
  appendPlayHistory,
  fetchRosterFromServer,
  loadFixedRoomCode,
  loadPraiseStars,
  patchStudentProgressToServer,
  saveFixedRoomCode,
  savePraiseStars,
} from '../data/storage';
import type {
  ClientMessage,
  GameType,
  QuestionItem,
  QuizSet,
  RoomOptions,
  RoomState,
  StudentProfile,
  TransportStatus,
} from '../domain/types';
import {
  createHostTransport,
  generateRoomCode,
  type HostTransport,
} from '../transport/roomTransport';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { PodiumCeremony } from '../components/PodiumCeremony';
import { ShapeMarker } from '../components/ShapeMarker';
import { StageCurtainTransition } from '../components/StageCurtainTransition';
import { StudentAvatar } from '../components/StudentAvatar';
import { BoardStage } from '../components/games/BoardStage';
import { CafeStage } from '../components/games/CafeStage';
import { CakeStage } from '../components/games/CakeStage';
import { FishingStage } from '../components/games/FishingStage';
import { GoldQuestStage } from '../components/games/GoldQuestStage';
import { JumpStage } from '../components/games/JumpStage';
import { RedLightStage } from '../components/games/RedLightStage';
import { RocketStage } from '../components/games/RocketStage';
import { SkyJumpStage } from '../components/games/SkyJumpStage';
import { TowerDefenseStage } from '../components/games/TowerDefenseStage';
import { ZepOxStage } from '../components/games/ZepOxStage';

interface HostPageProps {
  students: StudentProfile[];
  quizSets: QuizSet[];
  onUpdateStudents: (next: StudentProfile[]) => void;
  onNavigate: (path: string) => void;
  embedded?: boolean;
  initialQuizSetId?: string | null;
}

const ARCADE_GAME_OPTIONS: {
  type: GameType;
  num: string;
  title: string;
  summary: string;
}[] = [
  {
    type: 'gold-quest',
    num: 'A1',
    title: '황금 보물상자 쟁탈전',
    summary: '블루킷 스타일 · 문제 맞히고 보물상자 역전',
  },
  {
    type: 'fishing',
    num: 'A2',
    title: '황금 바다 낚시왕',
    summary: '블루킷·김킷 스타일 · 타이밍 바 대어 낚시',
  },
  {
    type: 'sky-jump',
    num: 'A3',
    title: '하늘 계단 점프',
    summary: '김킷 스타일 · 에너지 충전 후 20층 하늘 성 도약',
  },
  {
    type: 'zep-ox',
    num: 'A4',
    title: 'ZEP Quiz 운동장 달리기',
    summary: 'ZEP 스타일 · 방향 패드로 정답 구역 달리기',
  },
  {
    type: 'cafe',
    num: 'A5',
    title: '우리반 카페 서빙',
    summary: '동물 손님 주문 보고 재료 채워 서빙하기',
  },
  {
    type: 'tower-defense',
    num: 'A6',
    title: '협동 타워 디펜스',
    summary: '타워 짓고 빔 쏘아 거대 슬라임 막아내기',
  },
  {
    type: 'red-light',
    num: 'A7',
    title: '무궁화 꽃이 피었습니다',
    summary: '초록불에 달리고 빨간불에 멈추기 · 얼음 퀴즈',
  },
];

const CLASSIC_GAME_OPTIONS: {
  type: GameType;
  num: string;
  title: string;
  summary: string;
}[] = [
  { type: 'rocket', num: '01', title: '우주 로켓 협동 탐험', summary: '전원 정답 시 슈퍼 부스터' },
  { type: 'board', num: '02', title: '보물섬 얼굴 보드게임', summary: '정답 후 주사위 굴리기' },
  { type: 'cake', num: '03', title: '얼굴 요리사 케이크 쌓기', summary: '정답 후 케이크 층 올리기' },
  { type: 'jump', num: '04', title: '통통 점프 정답 잡기', summary: '풍선 팝 · 재도전 가능' },
];

const GAME_OPTIONS = [...ARCADE_GAME_OPTIONS, ...CLASSIC_GAME_OPTIONS];

function formatMinutesSeconds(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getTransportLabel(status: TransportStatus): string {
  switch (status) {
    case 'online':
      return '실시간 연결됨';
    case 'local-only':
      return '같은 기기 모드';
    case 'connecting':
      return '연결 준비 중';
    case 'error':
      return '연결 확인 필요';
    default:
      return '대기 중';
  }
}

function getGameTitle(gameType: GameType): string {
  return GAME_OPTIONS.find((g) => g.type === gameType)?.title ?? '협동 게임';
}

function formatQuestionCorrectAnswer(q: QuestionItem | undefined): string {
  if (!q) return '';
  if (q.type === 'ox') return q.correctAnswer;
  if (q.type === 'number') return q.correctAnswer;
  const idx = Number(q.correctAnswer);
  if (Number.isInteger(idx) && q.options[idx] !== undefined) {
    return `${idx + 1}번 · ${q.options[idx]}`;
  }
  return q.correctAnswer;
}

function formatCorrectAnswer(state: RoomState): string {
  return formatQuestionCorrectAnswer(state.questions[state.currentQuestionIndex]);
}

const DEFAULT_HOST_OPTIONS: RoomOptions = {
  arcadeDurationSec: 180,
  zepRoundDurationSec: 12,
  shuffleQuestions: false,
  untimedMode: false,
  autoReadTts: false,
};

/**
 * WebRTC DataChannel 페이로드를 가볍게 유지하기 위해
 * 현재 필요한 문항 외 다른 문항의 imageDataUrl을 비운 경량 사본을 만든다.
 * - 자기주도 아케이드(gold-quest, fishing, sky-jump)에서는 3명 학생 각각의 현재 문항 이미지를 모두 유지한다.
 * - 학생 얼굴 사진 3장은 항상 100% 유지된다.
 */
function buildLightweightSyncState(state: RoomState): RoomState {
  const total = state.questions.length;
  if (total === 0) return state;

  const keepIndices = new Set<number>([state.currentQuestionIndex]);
  if (isSelfPacedArcade(state.gameType)) {
    const { arcade } = state.gameState;
    const indexMap =
      state.gameType === 'gold-quest'
        ? arcade.goldQuest.questionIndex
        : state.gameType === 'fishing'
          ? arcade.fishing.questionIndex
          : state.gameType === 'sky-jump'
            ? arcade.skyJump.questionIndex
            : state.gameType === 'cafe'
              ? arcade.cafe.questionIndex
              : state.gameType === 'tower-defense'
                ? arcade.towerDefense.questionIndex
                : arcade.redLight.questionIndex;
    keepIndices.add(indexMap.s1 % total);
    keepIndices.add(indexMap.s2 % total);
    keepIndices.add(indexMap.s3 % total);
  }

  const hasOtherImages = state.questions.some(
    (q, idx) => !keepIndices.has(idx) && Boolean(q.imageDataUrl),
  );
  if (!hasOtherImages) {
    return state;
  }
  return {
    ...state,
    questions: state.questions.map((q, idx) =>
      keepIndices.has(idx) ? q : { ...q, imageDataUrl: null },
    ),
  };
}

/**
 * 교실 앞 전자칠판 호스트 화면 (/host)
 */
export function HostPage({
  students,
  quizSets,
  onUpdateStudents,
  onNavigate,
  embedded = false,
  initialQuizSetId = null,
}: HostPageProps) {
  const [fixedCode, setFixedCode] = useState<string | null>(() => loadFixedRoomCode());
  const [roomCode, setRoomCode] = useState<string>(
    () => loadFixedRoomCode() ?? generateRoomCode(),
  );
  const [editingFixedCode, setEditingFixedCode] = useState<boolean>(false);
  const [fixedCodeInput, setFixedCodeInput] = useState<string>(
    () => loadFixedRoomCode() ?? '',
  );
  const [selectedGame, setSelectedGame] = useState<GameType>('gold-quest');
  const [selectedQuizId, setSelectedQuizId] = useState<string>(() => {
    if (initialQuizSetId && quizSets.some((s) => s.id === initialQuizSetId)) {
      return initialQuizSetId;
    }
    return quizSets[0]?.id ?? '';
  });
  const [roomOptions, setRoomOptions] = useState<RoomOptions>(DEFAULT_HOST_OPTIONS);
  const [transportStatus, setTransportStatus] = useState<TransportStatus>('idle');
  const [muted, setMuted] = useState<boolean>(false);
  const [bgmMuted, setBgmMutedState] = useState<boolean>(false);
  const [bgmVol, setBgmVol] = useState<number>(() => Math.round(getBgmVolume() * 100));
  const [sfxVol, setSfxVol] = useState<number>(() => Math.round(getSfxVolume() * 100));
  const [volumeOpen, setVolumeOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [curtainKey, setCurtainKey] = useState<number>(0);
  const [curtainTitle, setCurtainTitle] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [revealBurstKey, setRevealBurstKey] = useState<number>(0);
  const [finishBurstKey, setFinishBurstKey] = useState<number>(0);
  const [praiseStars, setPraiseStars] = useState<{ count: number; goal: number }>(() =>
    loadPraiseStars(),
  );
  const [earnedRewards, setEarnedRewards] = useState<
    Record<'s1' | 's2' | 's3', { coins: number; rank: 1 | 2 | 3 }> | null
  >(null);
  const prevPhaseRef = useRef<RoomState['phase']>('lobby');
  const historySavedForFinishRef = useRef<boolean>(false);

  const activeQuizSet = useMemo<QuizSet>(() => {
    return (
      quizSets.find((s) => s.id === selectedQuizId) ??
      quizSets[0] ?? {
        id: 'empty',
        title: '문제가 없습니다',
        subject: '기본',
        questions: [],
        updatedAt: 0,
      }
    );
  }, [quizSets, selectedQuizId]);

  const [roomState, setRoomState] = useState<RoomState>(() => ({
    ...createInitialRoomState({
      roomCode,
      gameType: 'gold-quest',
      students,
      quizSet: activeQuizSet,
    }),
    attentionFrozen: false,
  }));

  const lastAppliedInitialQuizRef = useRef<string>('');

  // 외부에서 전달된 initialQuizSetId(예: 오답 모음 복습 세트)가 존재하면 자동 선택
  useEffect(() => {
    if (!initialQuizSetId) return;
    const matched = quizSets.find((s) => s.id === initialQuizSetId);
    if (!matched) return;
    const token = `${matched.id}:${matched.updatedAt}`;
    if (lastAppliedInitialQuizRef.current === token) return;
    lastAppliedInitialQuizRef.current = token;
    setSelectedQuizId(matched.id);
    setRoomState((prev) =>
      prev.phase === 'lobby'
        ? { ...resetGame(prev, prev.gameType, matched), attentionFrozen: false }
        : prev,
    );
  }, [initialQuizSetId, quizSets]);

  const stateRef = useRef<RoomState>(roomState);
  stateRef.current = roomState;

  const studentsRef = useRef<StudentProfile[]>(students);
  studentsRef.current = students;

  const onUpdateStudentsRef = useRef(onUpdateStudents);
  onUpdateStudentsRef.current = onUpdateStudents;

  const transportRef = useRef<HostTransport | null>(null);
  const lastSoundSeqRef = useRef<number>(0);

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/play?room=${roomCode}`;
    return `${window.location.origin}/play?room=${roomCode}`;
  }, [roomCode]);

  // 학생 프로필 및 방 코드 변경 반영
  useEffect(() => {
    setRoomState((prev) => ({
      ...prev,
      roomCode,
      students,
    }));
  }, [roomCode, students]);

  // 호스트 진입 시 서버 로스터에서 아이들이 태블릿 상점에서 사서 입은 최신 장비·코인 병합
  const mergeServerProgress = () => {
    void fetchRosterFromServer().then((remote) => {
      if (!remote || remote.length === 0) return;
      const current = studentsRef.current;
      let changed = false;
      const merged = current.map((localStu) => {
        const rem = remote.find((r) => r.id === localStu.id);
        if (!rem) return localStu;
        const nextCoins = rem.coins ?? localStu.coins;
        const nextOwned = rem.ownedItemIds ?? localStu.ownedItemIds;
        const nextEquip = rem.equipment ?? localStu.equipment;
        const nextHat = rem.hat ?? localStu.hat;
        if (
          nextCoins !== localStu.coins ||
          JSON.stringify(nextOwned) !== JSON.stringify(localStu.ownedItemIds) ||
          JSON.stringify(nextEquip) !== JSON.stringify(localStu.equipment) ||
          nextHat !== localStu.hat
        ) {
          changed = true;
          return {
            ...localStu,
            coins: nextCoins,
            ownedItemIds: nextOwned,
            equipment: nextEquip,
            hat: nextHat,
          };
        }
        return localStu;
      });
      if (changed) {
        studentsRef.current = merged;
        onUpdateStudentsRef.current(merged);
        setRoomState((prev) => ({ ...prev, students: merged }));
      }
    });
  };

  useEffect(() => {
    mergeServerProgress();
  }, []);

  // 전체화면 상태 감지
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // QR코드 생성
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(joinUrl, {
      width: 184,
      margin: 1,
      color: {
        dark: '#18181B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  // 실시간 호스트 전송 계층 연결
  useEffect(() => {
    const handleClientMessage = (msg: ClientMessage) => {
      if (msg.type === 'REQUEST_STATE') {
        if (msg.studentId) {
          setRoomState((prev) => connectStudent(prev, msg.studentId!));
        }
        // 즉시 현재 상태 응답 (경량 사본)
        transportRef.current?.broadcast({
          type: 'STATE_SYNC',
          state: buildLightweightSyncState(stateRef.current),
        });
        return;
      }

      if (msg.type === 'JOIN') {
        setRoomState((prev) => connectStudent(prev, msg.studentId));
        mergeServerProgress();
        return;
      }

      if (msg.type === 'SUBMIT_ANSWER') {
        setRoomState((prev) => submitStudentAnswer(prev, msg.studentId, msg.value));
        return;
      }

      if (msg.type === 'TRIGGER_ACTION') {
        setRoomState((prev) =>
          triggerStudentAction(prev, msg.studentId, msg.action),
        );
        return;
      }

      if (msg.type === 'ARCADE_ANSWER') {
        setRoomState((prev) => handleArcadeAnswer(prev, msg.studentId, msg.value));
        return;
      }

      if (msg.type === 'GOLD_PICK_CHEST') {
        setRoomState((prev) =>
          handleGoldPickChest(prev, msg.studentId, msg.chestIndex),
        );
        return;
      }

      if (msg.type === 'FISH_CATCH') {
        setRoomState((prev) =>
          handleFishCatch(prev, msg.studentId, msg.timingBonus),
        );
        return;
      }

      if (msg.type === 'SKY_JUMP') {
        setRoomState((prev) => handleSkyJump(prev, msg.studentId, msg.lane));
        return;
      }

      if (msg.type === 'ZEP_MOVE') {
        setRoomState((prev) => handleZepMove(prev, msg.studentId, msg.x, msg.y));
        return;
      }

      if (msg.type === 'CAFE_SERVE') {
        setRoomState((prev) => handleCafeServe(prev, msg.studentId));
        return;
      }

      if (msg.type === 'TOWER_ACTION') {
        setRoomState((prev) =>
          handleTowerAction(prev, msg.studentId, msg.action),
        );
        return;
      }

      if (msg.type === 'RED_LIGHT_STEP') {
        setRoomState((prev) => handleRedLightStep(prev, msg.studentId));
        return;
      }

      if (msg.type === 'SHOP_BUY') {
        const currentStudents = studentsRef.current;
        const target = currentStudents.find((s) => s.id === msg.studentId);
        if (!target) return;
        const res = purchaseShopItem(target, msg.itemId);
        if (res.ok) {
          const nextStudents = currentStudents.map((s) =>
            s.id === res.student.id ? res.student : s,
          );
          studentsRef.current = nextStudents;
          onUpdateStudentsRef.current(nextStudents);
          void patchStudentProgressToServer(res.student);
          setRoomState((prev) => ({ ...prev, students: nextStudents }));
        }
        return;
      }

      if (msg.type === 'SHOP_EQUIP') {
        const currentStudents = studentsRef.current;
        const target = currentStudents.find((s) => s.id === msg.studentId);
        if (!target) return;
        const res = equipShopItem(target, msg.itemId);
        if (res.ok) {
          const nextStudents = currentStudents.map((s) =>
            s.id === res.student.id ? res.student : s,
          );
          studentsRef.current = nextStudents;
          onUpdateStudentsRef.current(nextStudents);
          void patchStudentProgressToServer(res.student);
          setRoomState((prev) => ({ ...prev, students: nextStudents }));
        }
      }
    };

    const transport = createHostTransport(
      roomCode,
      handleClientMessage,
      setTransportStatus,
    );
    transportRef.current = transport;

    return () => {
      // 호스트 방 코드 변경·탭 전환·언마운트 시 기존 방 학생 태블릿의 '집중! 얼음!' 고착을 즉시 해제
      if (stateRef.current.attentionFrozen && stateRef.current.roomCode === roomCode) {
        const unfrozen = buildLightweightSyncState({
          ...stateRef.current,
          attentionFrozen: false,
        });
        transport.broadcast({ type: 'STATE_SYNC', state: unfrozen });
        if (typeof fetch === 'function') {
          void fetch(`/api/room?code=${encodeURIComponent(roomCode)}&role=host`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: unfrozen }),
            keepalive: true,
          }).catch(() => {});
        }
      }
      transport.destroy();
      transportRef.current = null;
    };
  }, [roomCode]);

  // 방 상태 변경 시 모든 학생 태블릿으로 경량 사본 동기화
  useEffect(() => {
    transportRef.current?.broadcast({
      type: 'STATE_SYNC',
      state: buildLightweightSyncState(roomState),
    });
  }, [roomState]);

  // 효과음 이벤트 재생
  useEffect(() => {
    const evt = roomState.soundEvent;
    if (!evt) return;
    if (evt.seq === lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = evt.seq;
    playSoundEffect(evt.type, muted);
  }, [roomState.soundEvent, muted]);

  // 호스트 로비 진입 시 평화로운 'lobby' BGM 재생 + 첫 클릭 시 자동 resume + 언마운트 시 정리
  useEffect(() => {
    startBgm('lobby', bgmMuted);

    const handleFirstInteraction = () => {
      resumeBgmIfSuspended();
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { once: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      setBgmTempoMultiplier(1.0);
      stopSpeaking();
      stopBgm();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 피버 타임 BGM 템포 연동
  useEffect(() => {
    const isFever =
      Boolean(roomState.feverActive) &&
      roomState.phase !== 'lobby' &&
      roomState.phase !== 'finished';
    setBgmTempoMultiplier(isFever ? 1.16 : 1.0);
  }, [roomState.feverActive, roomState.phase]);

  // 자동 문제 읽어주기 (TTS)
  useEffect(() => {
    if (
      roomState.phase !== 'question' ||
      roomState.paused ||
      !roomOptions.autoReadTts ||
      isSelfPacedArcade(roomState.gameType)
    ) {
      return;
    }
    const q = roomState.questions[roomState.currentQuestionIndex];
    if (q?.prompt) {
      speakKorean(q.prompt);
    }
  }, [
    roomState.phase,
    roomState.paused,
    roomState.currentQuestionIndex,
    roomState.gameType,
    roomState.questions,
    roomOptions.autoReadTts,
  ]);

  // 정답 공개 / 종료 시상대 / 로비 전환 시 컨페티, BGM, 수업 기록 + 칭찬 별 자동 저장
  useEffect(() => {
    if (roomState.phase !== prevPhaseRef.current) {
      if (roomState.phase === 'reveal') {
        setRevealBurstKey((k) => k + 1);
      } else if (roomState.phase === 'finished') {
        if (roomState.attentionFrozen) {
          setRoomState((prev) =>
            prev.attentionFrozen ? { ...prev, attentionFrozen: false } : prev,
          );
        }
        setFinishBurstKey((k) => k + 1);
        setBgmTempoMultiplier(1.0);
        stopSpeaking();
        stopBgm();

        if (!historySavedForFinishRef.current) {
          historySavedForFinishRef.current = true;
          const mistakeStats = roomState.mistakeStats ?? {};
          const mistakes = roomState.questions
            .map((q) => ({
              prompt: q.prompt,
              wrongCount: mistakeStats[q.id]?.wrong ?? 0,
            }))
            .filter((item) => item.wrongCount > 0)
            .sort((a, b) => b.wrongCount - a.wrongCount);

          const studentNames = {
            s1: roomState.students.find((s) => s.id === 's1')?.name ?? '민수',
            s2: roomState.students.find((s) => s.id === 's2')?.name ?? '서연',
            s3: roomState.students.find((s) => s.id === 's3')?.name ?? '지호',
          };

          appendPlayHistory({
            id: `play-${Date.now()}`,
            playedAt: Date.now(),
            gameType: roomState.gameType,
            quizTitle: roomState.quizTitle,
            teamScore: roomState.teamScore,
            studentScores: { ...roomState.studentScores },
            studentNames,
            mistakes,
          });

          const currentStars = loadPraiseStars();
          const nextStars = {
            count: currentStars.count + 1,
            goal: currentStars.goal,
          };
          savePraiseStars(nextStars);
          setPraiseStars(nextStars);

          // 등수별 차등 코인 보상 계산 및 학생 프로필에 자동 적립
          const rewards = calculateCoinRewards(roomState.studentScores);
          setEarnedRewards(rewards);
          onUpdateStudents(applyCoinRewardsToStudents(students, rewards));
        }
      } else if (roomState.phase === 'lobby') {
        historySavedForFinishRef.current = false;
        setEarnedRewards(null);
        setBgmTempoMultiplier(1.0);
        stopSpeaking();
        startBgm('lobby', bgmMuted);
      } else if (roomState.phase === 'question') {
        historySavedForFinishRef.current = false;
        setEarnedRewards(null);
      }
      prevPhaseRef.current = roomState.phase;
    }
  }, [
    roomState.phase,
    roomState.gameType,
    roomState.quizTitle,
    roomState.teamScore,
    roomState.studentScores,
    roomState.students,
    roomState.questions,
    roomState.mistakeStats,
    students,
    onUpdateStudents,
    bgmMuted,
  ]);

  // 아케이드 게임 실시간 1초 타이머 틱
  useEffect(() => {
    if (roomState.phase !== 'question' || !isArcadeGameType(roomState.gameType)) {
      return;
    }
    const intervalId = window.setInterval(() => {
      setRoomState((prev) => tickArcadeTimer(prev));
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [roomState.phase, roomState.gameType]);

  const handleToggleBgm = () => {
    setBgmMutedState((prev) => {
      const next = !prev;
      setBgmMuted(next);
      if (!next && roomState.phase !== 'finished') {
        startBgm(
          roomState.phase === 'lobby' ? 'lobby' : roomState.gameType,
          false,
        );
        resumeBgmIfSuspended();
      }
      return next;
    });
  };

  const handleSelectGame = (gameType: GameType) => {
    setSelectedGame(gameType);
    setRoomState((prev) => ({
      ...resetGame(prev, gameType, activeQuizSet),
      attentionFrozen: false,
    }));
  };

  const handleSelectQuiz = (quizId: string) => {
    setSelectedQuizId(quizId);
    const nextQuiz = quizSets.find((s) => s.id === quizId);
    if (nextQuiz) {
      setRoomState((prev) => ({
        ...resetGame(prev, selectedGame, nextQuiz),
        attentionFrozen: false,
      }));
    }
  };

  const triggerCurtainAndBgm = (gameType: GameType) => {
    const info = GAME_OPTIONS.find((g) => g.type === gameType);
    setCurtainTitle(info ? `${info.num} · ${info.title}` : getGameTitle(gameType));
    setCurtainKey((k) => k + 1);
    playCurtainSound(muted);
    startBgm(gameType, bgmMuted);
  };

  const handleStartGame = () => {
    triggerCurtainAndBgm(selectedGame);
    setRoomState((prev) => startGame(prev, roomOptions));
  };

  const handleTogglePause = () => {
    setRoomState((prev) => togglePause(prev));
  };

  const handleToggleAttentionFreeze = () => {
    playSoundEffect('pop', muted);
    setRoomState((prev) => ({
      ...prev,
      attentionFrozen: !prev.attentionFrozen,
    }));
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // 브라우저 전체화면 권한 거부 시 무시
    }
  };

  const handleSaveFixedCode = () => {
    const cleaned = fixedCodeInput.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) return;
    setRoomState((prev) => ({ ...prev, attentionFrozen: false }));
    saveFixedRoomCode(cleaned);
    setFixedCode(cleaned);
    setRoomCode(cleaned);
    setEditingFixedCode(false);
  };

  const handleClearFixedCode = () => {
    setRoomState((prev) => ({ ...prev, attentionFrozen: false }));
    saveFixedRoomCode(null);
    setFixedCode(null);
    setFixedCodeInput('');
    setRoomCode(generateRoomCode());
    setEditingFixedCode(false);
  };

  const handleReveal = () => {
    if (roomState.gameType === 'zep-ox') {
      setRoomState((prev) => resolveZepOxRound(prev));
      return;
    }
    setRoomState((prev) => revealQuestion(prev));
  };

  const handleFinishArcadeNow = () => {
    setRoomState((prev) => ({
      ...prev,
      phase: 'finished',
      attentionFrozen: false,
      soundEvent: { type: 'finish', seq: (prev.soundEvent?.seq ?? 0) + 1 },
    }));
  };

  const handleNext = () => {
    setRoomState((prev) => nextQuestion(prev));
  };

  const handleReturnLobby = () => {
    startBgm('lobby', bgmMuted);
    setRoomState((prev) => ({
      ...resetGame(prev, selectedGame, activeQuizSet),
      attentionFrozen: false,
    }));
  };

  const handleQuickSwitchGame = (gameType: GameType) => {
    setSelectedGame(gameType);
    triggerCurtainAndBgm(gameType);
    setRoomState((prev) => ({
      ...startGame(resetGame(prev, gameType, activeQuizSet), roomOptions),
      attentionFrozen: false,
    }));
  };

  const openSimulatorTab = (studentId: StudentProfile['id']) => {
    window.open(
      `/play?room=${roomCode}&student=${studentId}`,
      `_blank`,
      'noopener,noreferrer',
    );
  };

  const currentQuestion = roomState.questions[roomState.currentQuestionIndex];
  const isLastQuestion =
    roomState.currentQuestionIndex >= Math.max(0, roomState.questions.length - 1);

  return (
    <div className={embedded ? 'text-[#1e293b]' : 'toy-sky-bg min-h-screen text-[#1e293b]'}>
      {/* 학생 화면 스타일의 플로팅 Toy Block 수업 컨트롤 바 */}
      <div className={embedded ? 'mx-auto max-w-7xl px-3 pt-1 pb-2 sm:px-6' : 'sticky top-0 z-20 px-3 pt-3 pb-2 sm:px-6'}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 rounded-[22px] border-[3.5px] border-[#1e293b] bg-white/95 px-3.5 py-2.5 shadow-[0_5px_0_#1e293b] sm:px-5">
          <div className="flex flex-wrap items-center gap-2.5">
            {!embedded && (
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="toy-block-hud inline-flex h-10 items-center gap-1.5 bg-[#FACC15] px-3.5 text-xs font-bold text-[#1e293b] hover:bg-[#FDE047]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>홈으로</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#475569]">방 코드</span>
              <span className="font-hud rounded-xl border-[3px] border-[#1e293b] bg-[#FEF08A] px-3 py-1 text-lg tracking-[0.16em] tabular-nums text-[#1e293b] shadow-[0_3px_0_#1e293b]">
                {roomCode}
              </span>
            </div>

            <span className="hidden items-center gap-1.5 rounded-full border-2 border-[#1e293b] bg-[#E0F2FE] px-3 py-1 text-xs font-extrabold text-[#0369A1] sm:inline-flex">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  transportStatus === 'online'
                    ? 'bg-[#22C55E]'
                    : 'bg-[#94A3B8]'
                }`}
                aria-hidden="true"
              />
              {getTransportLabel(transportStatus)}
            </span>
          </div>

          {/* 진행 중 요약 지표 + 음소거/로비 버튼 */}
          <div className="flex flex-wrap items-center gap-2">
            {roomState.phase !== 'lobby' && (
              <>
                <div className="hidden items-center gap-3 rounded-xl border-2 border-[#1e293b] bg-[#F0F9FF] px-3 py-1.5 text-xs font-extrabold md:flex">
                  <span className="text-[#0369A1]">
                    {getGameTitle(roomState.gameType)}
                  </span>
                  <span className="h-3 w-px bg-[#94A3B8]" aria-hidden="true" />
                  <span className="tabular-nums text-[#1e293b]">
                    문항 {Math.min(roomState.currentQuestionIndex + 1, roomState.questions.length)} /{' '}
                    {roomState.questions.length}
                  </span>
                  <span className="h-3 w-px bg-[#94A3B8]" aria-hidden="true" />
                  <span className="tabular-nums text-[#EA580C]">
                    팀 점수 {roomState.teamScore}점
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleTogglePause}
                  className={`toy-block-hud inline-flex h-10 items-center gap-1.5 px-3 text-xs font-bold ${
                    roomState.paused
                      ? 'bg-[#FB7185] text-white'
                      : 'bg-[#FACC15] text-[#1e293b]'
                  }`}
                >
                  {roomState.paused ? (
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{roomState.paused ? '계속하기' : '일시정지'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleReturnLobby}
                  className="toy-block-hud inline-flex h-10 items-center gap-1.5 bg-white px-3 text-xs font-bold text-[#1e293b] hover:bg-[#F0F9FF]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>대기실로</span>
                </button>
              </>
            )}

            {/* 선생님 원클릭 집중! 얼음! 토글 (대기실/수업 진행 중 언제든 조작 가능) */}
            {roomState.phase !== 'finished' && (
              <button
                type="button"
                aria-pressed={Boolean(roomState.attentionFrozen)}
                onClick={handleToggleAttentionFreeze}
                className={`toy-block-hud inline-flex h-10 items-center gap-1.5 px-3.5 text-xs font-extrabold transition-all ${
                  roomState.attentionFrozen
                    ? 'bg-gradient-to-b from-[#38BDF8] to-[#0284C7] text-white ring-2 ring-[#7DD3FC]'
                    : 'bg-[#E0F2FE] text-[#0369A1] hover:bg-[#BAE6FD]'
                }`}
              >
                <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {roomState.attentionFrozen ? '얼음 해제!' : '집중! 얼음!'}
                </span>
              </button>
            )}

            {/* 볼륨 조절 팝오버 */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setVolumeOpen((prev) => !prev)}
                aria-label="볼륨 조절"
                className="toy-block-hud inline-flex h-10 items-center gap-1.5 bg-[#E0F2FE] px-3 text-xs font-bold text-[#0369A1]"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span className="hidden lg:inline">볼륨</span>
              </button>

              {volumeOpen && (
                <div className="toy-block absolute top-12 right-0 z-30 w-60 space-y-3 bg-white p-4">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className="text-[#1e293b]">BGM 볼륨</span>
                    <span className="tabular-nums text-[#0284C7]">{bgmVol}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={bgmVol}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setBgmVol(v);
                      setBgmVolume(v / 100);
                    }}
                    className="h-2 w-full accent-[#38BDF8]"
                  />

                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className="text-[#1e293b]">효과음 볼륨</span>
                    <span className="tabular-nums text-[#0284C7]">{sfxVol}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sfxVol}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSfxVol(v);
                      setSfxVolume(v / 100);
                    }}
                    className="h-2 w-full accent-[#38BDF8]"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleBgm}
              aria-label={bgmMuted ? '배경음악 켜기' : '배경음악 끄기'}
              className={`toy-block-hud inline-flex h-10 items-center gap-1.5 px-3 text-xs font-bold ${
                bgmMuted
                  ? 'bg-[#E2E8F0] text-[#64748B]'
                  : 'bg-[#A78BFA] text-white'
              }`}
            >
              <Music className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {bgmMuted ? 'BGM 끔' : 'BGM'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
              className={`toy-block-hud inline-flex h-10 items-center gap-1.5 px-3 text-xs font-bold ${
                muted
                  ? 'bg-[#E2E8F0] text-[#64748B]'
                  : 'bg-[#38BDF8] text-white'
              }`}
            >
              {muted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{muted ? '소리 끔' : '소리'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              aria-label={isFullscreen ? '전체화면 나가기' : '전체화면'}
              className="toy-block-hud inline-flex h-10 w-10 items-center justify-center bg-[#FEF08A] text-[#1e293b]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">
        {/* 집중! 얼음! 발동 중 상태 알림 배너 */}
        {roomState.attentionFrozen && roomState.phase !== 'finished' && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border-[3.5px] border-[#1e293b] bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#0284C7] px-5 py-3.5 text-white shadow-[0_5px_0_#1e293b]">
            <div className="flex items-center gap-2.5">
              <Snowflake className="h-5 w-5 shrink-0 text-[#E0F2FE]" aria-hidden="true" />
              <span className="text-sm font-extrabold sm:text-base">
                집중! 얼음! 작동 중 — 학생 태블릿 화면이 선생님 보기 모드로 잠겼습니다
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleAttentionFreeze}
              className="toy-block-hud inline-flex h-9 items-center gap-1.5 bg-[#FEF08A] px-3.5 text-xs font-extrabold text-[#1e293b] hover:bg-[#FDE047]"
            >
              <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
              <span>얼음 해제!</span>
            </button>
          </div>
        )}

        {/* ======================== 1. 로비 화면 ======================== */}
        {roomState.phase === 'lobby' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[0.95fr_1.35fr]">
            {/* 좌측: 방 코드 + QR + 학생 접속 상태 + 시뮬레이션 */}
            <section className="toy-card flex flex-col gap-5 p-5 sm:p-6">
              <div className="border-b border-[var(--border)] pb-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  학생 태블릿 입장 안내
                </p>
                <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-[var(--muted)]">
                        방 코드 4자리
                      </p>
                      {fixedCode && (
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent)]">
                          <Pin className="h-3 w-3" aria-hidden="true" />
                          우리반 고정
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-5xl font-extrabold tracking-[0.16em] tabular-nums text-[var(--text)]">
                      {roomCode}
                    </p>
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      태블릿으로 QR을 찍거나 방 코드를 입력하세요.
                    </p>

                    {/* 고정 학급 방 코드 인라인 설정/해제 */}
                    <div className="mt-3">
                      {!editingFixedCode ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setFixedCodeInput(fixedCode ?? roomCode);
                              setEditingFixedCode(true);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                          >
                            <Pin className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                            <span>{fixedCode ? '고정 코드 변경' : '고정 코드 설정'}</span>
                          </button>
                          {fixedCode && (
                            <button
                              type="button"
                              onClick={handleClearFixedCode}
                              className="text-xs font-bold text-[var(--muted)] underline underline-offset-4 hover:text-[var(--accent)]"
                            >
                              고정 해제
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={fixedCodeInput}
                            onChange={(e) =>
                              setFixedCodeInput(
                                e.target.value.replace(/\D/g, '').slice(0, 4),
                              )
                            }
                            placeholder="4자리 숫자"
                            aria-label="우리반 고정 방 코드"
                            className="h-8 w-24 rounded border border-[#18181B] bg-[var(--bg)] px-2 text-center text-sm font-extrabold tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={handleSaveFixedCode}
                            disabled={fixedCodeInput.length !== 4}
                            className="h-8 rounded border border-[var(--accent)] bg-[var(--accent)] px-2.5 text-xs font-extrabold text-white disabled:opacity-40"
                          >
                            저장
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFixedCode(false)}
                            className="h-8 rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-bold text-[var(--muted)]"
                          >
                            취소
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {qrDataUrl ? (
                    <div className="shrink-0 rounded border border-[var(--border)] bg-white p-2">
                      <img
                        src={qrDataUrl}
                        alt={`방 코드 ${roomCode} 입장 QR코드`}
                        className="h-32 w-32 sm:h-36 sm:w-36"
                      />
                    </div>
                  ) : (
                    <div className="flex h-32 w-32 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--muted)]">
                      QR 생성 중
                    </div>
                  )}
                </div>
              </div>

              {/* 학생 3명 접속 현황 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[var(--text)]">
                    우리반 접속 상태
                  </h2>
                  <span className="text-xs font-bold tabular-nums text-[var(--accent)]">
                    {roomState.connectedStudentIds.length} / {roomState.students.length}명 입장
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {roomState.students.map((student) => {
                    const isJoined = roomState.connectedStudentIds.includes(student.id);
                    return (
                      <div
                        key={student.id}
                        className={`flex flex-col items-center gap-2 rounded border p-3 text-center ${
                          isJoined
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border)] bg-[var(--bg)]'
                        }`}
                      >
                        <StudentAvatar
                          student={student}
                          size={76}
                          highlighted={isJoined}
                        />
                        <span
                          className="font-jua text-lg leading-none text-white sm:text-xl"
                          style={{
                            paintOrder: 'stroke fill',
                            WebkitTextStroke: '3.5px #1e293b',
                            textShadow: '0 3px 0 #1e293b',
                          }}
                        >
                          {student.name}
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            isJoined ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                          }`}
                        >
                          {isJoined ? '입장 완료' : '대기 중'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 수업 전 혼자 테스트용 태블릿 시뮬레이션 */}
              <div className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <p className="text-xs font-bold text-[var(--text)]">
                  수업 전 혼자 테스트하기 (태블릿 시뮬레이션 새 탭)
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  같은 브라우저에서 학생 태블릿 화면을 바로 열어 동작을 확인할 수 있습니다.
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {roomState.students.map((student) => (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => openSimulatorTab(student.id)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-xs font-bold text-[var(--text)] transition-colors hover:border-[#18181B] hover:bg-[var(--bg)]"
                    >
                      <span className="truncate">{student.name}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 우측: 게임 선택 + 문제 세트 선택 + 게임 시작 CTA */}
            <section className="flex flex-col justify-between gap-6 rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <div className="space-y-6">
                {/* 게임 선택 (상단: 실시간 아케이드 4종 / 하단: 협동 퀴즈 무대 4종) */}
                <div className="space-y-4">
                  <div>
                    <div className="mb-2.5 flex items-center justify-between">
                      <h2 className="text-base font-extrabold tracking-tight text-[var(--text)]">
                        1. 실시간 아케이드 (김킷 · 블루킷 · ZEP 스타일)
                      </h2>
                      <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--accent)]">
                        인기 7종
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {ARCADE_GAME_OPTIONS.map((game) => {
                        const active = selectedGame === game.type;
                        return (
                          <button
                            key={game.type}
                            type="button"
                            onClick={() => handleSelectGame(game.type)}
                            className={`flex min-h-[82px] flex-col items-start justify-between rounded border-2 p-3.5 text-left transition-colors ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between">
                              <span
                                className={`text-xs font-extrabold tabular-nums ${
                                  active ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                                }`}
                              >
                                {game.num}
                              </span>
                              {active && (
                                <span className="text-xs font-extrabold text-[var(--accent)]">
                                  선택됨
                                </span>
                              )}
                            </div>
                            <div className="mt-1">
                              <p className="text-sm font-extrabold text-[var(--text)]">
                                {game.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--muted)]">
                                {game.summary}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-sm font-extrabold tracking-tight text-[var(--muted)]">
                        협동 퀴즈 무대 (함께 풀기 4종)
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {CLASSIC_GAME_OPTIONS.map((game) => {
                        const active = selectedGame === game.type;
                        return (
                          <button
                            key={game.type}
                            type="button"
                            onClick={() => handleSelectGame(game.type)}
                            className={`flex min-h-[72px] flex-col items-start justify-between rounded border p-3 text-left transition-colors ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between">
                              <span
                                className={`text-xs font-extrabold tabular-nums ${
                                  active ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                                }`}
                              >
                                {game.num}
                              </span>
                              {active && (
                                <span className="text-xs font-bold text-[var(--accent)]">
                                  선택됨
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5">
                              <p className="text-sm font-extrabold text-[var(--text)]">
                                {game.title}
                              </p>
                              <p className="text-[11px] text-[var(--muted)]">
                                {game.summary}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 문제 세트 선택 */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="host-quiz-select"
                      className="text-base font-extrabold tracking-tight text-[var(--text)]"
                    >
                      2. 문제 세트 선택
                    </label>
                    <button
                      type="button"
                      onClick={() => onNavigate('/teacher')}
                      className="text-xs font-bold text-[var(--accent)] underline underline-offset-4"
                    >
                      문제 편집하기
                    </button>
                  </div>

                  {/* 1학년 2학기 수학 단원 바로 열기 (원클릭 7종) */}
                  {(() => {
                    const g1s2Sets = quizSets.filter((s) => s.id.startsWith('g1s2-'));
                    if (g1s2Sets.length === 0) return null;
                    const shortUnitLabel: Record<string, string> = {
                      'g1s2-u1': '1단원 · 100까지의 수',
                      'g1s2-u2': '2단원 · 덧셈과 뺄셈(1)',
                      'g1s2-u3': '3단원 · 모양과 시각',
                      'g1s2-u4': '4단원 · 덧셈과 뺄셈(2)',
                      'g1s2-u5': '5단원 · 규칙 찾기',
                      'g1s2-u6': '6단원 · 덧셈과 뺄셈(3)',
                      'g1s2-all': '전 단원 종합',
                    };
                    return (
                      <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[var(--text)]">
                            1학년 2학기 수학 단원 바로 열기
                          </span>
                          <span className="text-[11px] font-bold tabular-nums text-[var(--muted)]">
                            원클릭 {g1s2Sets.length}종
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
                          {g1s2Sets.map((set) => {
                            const active = activeQuizSet.id === set.id;
                            return (
                              <button
                                key={set.id}
                                type="button"
                                onClick={() => handleSelectQuiz(set.id)}
                                className={`flex min-h-[44px] flex-col items-start justify-center rounded border px-2.5 py-1.5 text-left transition-colors ${
                                  active
                                    ? 'border-[#18181B] bg-[var(--accent)] text-white'
                                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
                                }`}
                              >
                                <span className="text-xs font-extrabold leading-tight">
                                  {shortUnitLabel[set.id] ?? set.title}
                                </span>
                                <span
                                  className={`mt-0.5 text-[10px] font-bold tabular-nums ${
                                    active ? 'text-white/85' : 'text-[var(--muted)]'
                                  }`}
                                >
                                  {set.questions.length}문항
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <select
                    id="host-quiz-select"
                    value={activeQuizSet.id}
                    onChange={(e) => handleSelectQuiz(e.target.value)}
                    className="h-12 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm font-bold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {quizSets.map((set) => (
                      <option key={set.id} value={set.id}>
                        [{set.subject}] {set.title} ({set.questions.length}문항)
                      </option>
                    ))}
                  </select>

                  <p className="text-xs tabular-nums text-[var(--muted)]">
                    선택된 세트: {activeQuizSet.title} · 총 {activeQuizSet.questions.length}문항
                  </p>
                </div>

                {/* 3. 수업 옵션 설정 바 */}
                <div className="space-y-3 rounded border border-[var(--border)] bg-[var(--bg)] p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                    3. 수업 옵션 (느린 학습자 · 시간 · 읽기 지원)
                  </h3>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* 아케이드 제한 시간 */}
                    <div>
                      <p className="mb-1.5 text-xs font-bold text-[var(--text)]">
                        아케이드 제한 시간
                      </p>
                      <div className="grid grid-cols-4 gap-1">
                        {[60, 120, 180, 300].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              setRoomOptions((prev) => ({
                                ...prev,
                                arcadeDurationSec: sec,
                              }))
                            }
                            className={`h-8 rounded border text-xs font-extrabold tabular-nums ${
                              roomOptions.arcadeDurationSec === sec
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                            }`}
                          >
                            {sec}초
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* ZEP 이동 시간 */}
                    <div>
                      <p className="mb-1.5 text-xs font-bold text-[var(--text)]">
                        ZEP 이동 시간
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {[10, 15, 20].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              setRoomOptions((prev) => ({
                                ...prev,
                                zepRoundDurationSec: sec,
                              }))
                            }
                            className={`h-8 rounded border text-xs font-extrabold tabular-nums ${
                              roomOptions.zepRoundDurationSec === sec
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                            }`}
                          >
                            {sec}초
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 토글 3종 */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(
                      [
                        { key: 'shuffleQuestions', label: '문제 순서 섞기' },
                        { key: 'untimedMode', label: '시간 제한 없음' },
                        { key: 'autoReadTts', label: '문제 자동 읽어주기 (TTS)' },
                      ] as const
                    ).map((item) => {
                      const active = roomOptions[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setRoomOptions((prev) => ({
                              ...prev,
                              [item.key]: !prev[item.key],
                            }))
                          }
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                          }`}
                        >
                          <span
                            className={`h-2.5 w-2.5 rounded-full border ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)]'
                                : 'border-[var(--border)] bg-transparent'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 시작 CTA */}
              <div className="border-t border-[var(--border)] pt-5">
                <button
                  type="button"
                  onClick={handleStartGame}
                  disabled={activeQuizSet.questions.length === 0}
                  className="inline-flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded border border-[var(--accent)] bg-[var(--accent)] px-6 py-4 text-lg font-extrabold text-[var(--accent-text)] transition-colors hover:opacity-95 disabled:opacity-40"
                >
                  <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                  <span>게임 시작하기</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ======================== 2. 게임 진행 화면 ======================== */}
        {(roomState.phase === 'question' ||
          roomState.phase === 'action' ||
          roomState.phase === 'reveal') &&
          currentQuestion && (
            <div
              key={curtainKey > 0 ? `stage-${curtainKey}` : 'stage'}
              className={`flex flex-col gap-5 rounded ${
                curtainKey > 0 ? 'animate-stage-zoom-enter' : ''
              } ${
                roomState.feverActive
                  ? 'ring-2 ring-[var(--accent)] ring-offset-4 ring-offset-[var(--bg)]'
                  : ''
              }`}
            >
              {/* 수업 일시정지 배너 */}
              {roomState.paused && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded border-2 border-[#18181B] bg-[#18181B] px-5 py-3.5 text-white">
                  <div className="flex items-center gap-2.5">
                    <Pause className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                    <span className="text-sm font-extrabold sm:text-base">
                      수업 일시정지 — 아이들 태블릿 잠금됨
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="rounded border border-[var(--accent)] bg-[var(--accent)] px-4 py-1.5 text-xs font-extrabold text-white"
                  >
                    수업 계속하기
                  </button>
                </div>
              )}

              {/* 피버 타임 배지 */}
              {roomState.feverActive && !roomState.paused && (
                <div className="animate-action-pulse flex items-center justify-between rounded border-2 border-[var(--accent)] bg-[var(--accent)] px-4 py-2 text-white">
                  <div className="flex items-center gap-2">
                    <Flame className="h-5 w-5" aria-hidden="true" />
                    <span className="text-sm font-extrabold tracking-wider">
                      FEVER TIME! 연속 정답 폭발로 음악과 점수가 신나게 빨라져요!
                    </span>
                  </div>
                  <span className="text-xs font-extrabold">TEMPO UP</span>
                </div>
              )}
              {/* 자기주도 아케이드(gold-quest, fishing, sky-jump): 상단 타이머 바 + 즉시 종료 버튼 */}
              {isSelfPacedArcade(roomState.gameType) ? (
                <section className="flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--accent)]">
                      실시간 아케이드 진행 중
                    </span>
                    <p className="text-sm font-bold text-[var(--muted)]">
                      학생들이 각자 태블릿으로 문제를 풀며 실시간 대결을 펼치고 있어요!
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`flex items-center gap-2 rounded border-2 px-4 py-1.5 ${
                        roomState.gameState.arcade.timeLeftSec <= 15
                          ? 'animate-action-pulse border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[#18181B] bg-[var(--bg)] text-[var(--text)]'
                      }`}
                    >
                      <span className="text-xs font-bold">남은 시간</span>
                      <span className="text-2xl font-extrabold leading-none tabular-nums">
                        {formatMinutesSeconds(roomState.gameState.arcade.timeLeftSec)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleFinishArcadeNow}
                      className="inline-flex min-h-[46px] items-center justify-center rounded border border-[#18181B] bg-[#18181B] px-4 py-2 text-xs font-extrabold text-white transition-colors hover:opacity-90"
                    >
                      수업 마무리 (결과 보기)
                    </button>
                  </div>
                </section>
              ) : (
                /* 일반 협동 4종 + ZEP OX: 상단 문제 표시 영역 */
                <section
                  key={currentQuestion.id}
                  className="animate-stage-enter relative overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
                >
                  {roomState.phase === 'reveal' && (
                    <ConfettiBurst triggerKey={revealBurstKey} />
                  )}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-[#18181B] bg-[#18181B] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white">
                        Q{roomState.currentQuestionIndex + 1} / {roomState.questions.length}
                      </span>
                      <span className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--muted)]">
                        {currentQuestion.type === 'ox'
                          ? 'O / X 퀴즈'
                          : currentQuestion.type === 'number'
                            ? '숫자 입력'
                            : currentQuestion.type === 'image'
                              ? '그림 퀴즈'
                              : '객관식 퀴즈'}
                      </span>
                    </div>

                    <span className="text-sm font-extrabold tabular-nums text-[var(--accent)] md:hidden">
                      팀 점수 {roomState.teamScore}점
                    </span>
                  </div>

                  {/* 문제 텍스트 + 첨부 이미지 */}
                  <div
                    className={`grid grid-cols-1 gap-5 ${
                      currentQuestion.imageDataUrl ? 'lg:grid-cols-[1.25fr_0.85fr] lg:items-center' : ''
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="text-2xl font-extrabold leading-snug tracking-tight text-[var(--text)] sm:text-3xl lg:text-4xl">
                          {currentQuestion.prompt}
                        </h2>
                        <button
                          type="button"
                          onClick={() => speakKorean(currentQuestion.prompt)}
                          aria-label="문제 읽어주기"
                          className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-extrabold text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                          <span className="hidden sm:inline">읽어주기</span>
                        </button>
                      </div>

                      {/* 객관식 / 그림 문제일 때 보기 목록 (ZEP OX는 운동장 구역에 크게 표시되므로 중복 생략) */}
                      {roomState.gameType !== 'zep-ox' &&
                        (currentQuestion.type === 'multiple' ||
                          currentQuestion.type === 'image') &&
                        currentQuestion.options.length > 0 && (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {currentQuestion.options.map((opt, idx) => {
                              const isCorrectOpt =
                                roomState.phase === 'reveal' &&
                                Number(currentQuestion.correctAnswer) === idx;
                              return (
                                <div
                                  key={idx}
                                  className={`flex items-center gap-3 rounded border px-4 py-3 text-base font-bold sm:text-lg ${
                                    isCorrectOpt
                                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)]'
                                  }`}
                                >
                                  <ShapeMarker
                                    index={idx}
                                    size={22}
                                    active={isCorrectOpt}
                                  />
                                  <span className="min-w-0 flex-1">{opt}</span>
                                  {isCorrectOpt && (
                                    <span className="shrink-0 text-xs font-extrabold">
                                      정답
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {/* 정답 공개 배너 */}
                      {roomState.phase === 'reveal' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3">
                          <div className="flex items-center gap-2 text-base font-extrabold text-[var(--accent)] sm:text-lg">
                            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                            <span>정답: {formatCorrectAnswer(roomState)}</span>
                          </div>
                          <span className="text-xs font-bold text-[var(--text)]">
                            모두 멋지게 도전했어요!
                          </span>
                        </div>
                      )}

                      {/* 액션 대기 안내 */}
                      {roomState.phase === 'action' && (
                        <div className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-sm font-extrabold text-[var(--accent)] sm:text-base">
                          {roomState.gameType === 'board'
                            ? '정답을 맞힌 친구가 태블릿에서 주사위 굴리기 버튼을 눌러 주세요!'
                            : '정답을 맞힌 친구가 태블릿에서 케이크 층 올리기 버튼을 눌러 주세요!'}
                        </div>
                      )}
                    </div>

                    {/* 문제 첨부 그림 */}
                    {currentQuestion.imageDataUrl && (
                      <div className="flex items-center justify-center overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] p-3">
                        <img
                          src={currentQuestion.imageDataUrl}
                          alt="문제 첨부 그림"
                          className="max-h-60 w-auto object-contain sm:max-h-72"
                        />
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* 중앙 11종 게임 무대 */}
              {roomState.gameType === 'gold-quest' && <GoldQuestStage state={roomState} />}
              {roomState.gameType === 'fishing' && <FishingStage state={roomState} />}
              {roomState.gameType === 'sky-jump' && <SkyJumpStage state={roomState} />}
              {roomState.gameType === 'zep-ox' && <ZepOxStage state={roomState} />}
              {roomState.gameType === 'cafe' && <CafeStage state={roomState} />}
              {roomState.gameType === 'tower-defense' && <TowerDefenseStage state={roomState} />}
              {roomState.gameType === 'red-light' && <RedLightStage state={roomState} />}
              {roomState.gameType === 'rocket' && <RocketStage state={roomState} />}
              {roomState.gameType === 'board' && <BoardStage state={roomState} />}
              {roomState.gameType === 'cake' && <CakeStage state={roomState} />}
              {roomState.gameType === 'jump' && <JumpStage state={roomState} />}

              {/* 하단: 학생 3명 실시간 응답 상태 스트립 + 교사 컨트롤 (자기주도 아케이드 제외) */}
              {!isSelfPacedArcade(roomState.gameType) && (
                <section className="flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                  {/* 학생 3명 상태 (실시간 1등/2등/3등 순위 배지 포함) */}
                  <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {(() => {
                      const sortedScores = [...roomState.students]
                        .map((s) => roomState.studentScores[s.id] ?? 0)
                        .sort((a, b) => b - a);
                      return roomState.students.map((student) => {
                        const ans = roomState.answers[student.id];
                        const score = roomState.studentScores[student.id] ?? 0;
                        const rank = (sortedScores.indexOf(score) + 1) as 1 | 2 | 3;
                        const rankStyle =
                          rank === 1
                            ? 'border-[#18181B] bg-[#FACC15] text-[#18181B]'
                            : rank === 2
                              ? 'border-[#18181B] bg-[#E2E8F0] text-[#1E293B]'
                              : 'border-[#18181B] bg-[#E2A777] text-[#451A03]';
                        const showResult =
                          roomState.phase === 'reveal' ||
                          roomState.phase === 'action' ||
                          roomState.gameType === 'jump';

                        let statusText =
                          roomState.gameType === 'zep-ox'
                            ? '운동장 달리는 중'
                            : '생각하는 중';
                        let highlight = false;
                        if (roomState.gameType === 'zep-ox' && roomState.phase === 'reveal') {
                          const eliminated =
                            roomState.gameState.arcade.zepOx.eliminatedIds.includes(
                              student.id,
                            );
                          statusText = eliminated ? '바닥 열림!' : '정답 구역 생존! (+20점)';
                          highlight = !eliminated;
                        } else if (ans) {
                          if (showResult) {
                            statusText = ans.isCorrect ? '정답! (+10점)' : '아쉬워요, 다음엔 성공!';
                            highlight = ans.isCorrect;
                          } else {
                            statusText = '응답 완료';
                            highlight = true;
                          }
                        }

                        return (
                          <div
                            key={student.id}
                            className={`flex items-center gap-3 rounded border px-3 py-2.5 ${
                              highlight
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border)] bg-[var(--bg)]'
                            }`}
                          >
                            <StudentAvatar
                              student={student}
                              size={60}
                              mood={
                                showResult && highlight
                                  ? 'excited'
                                  : showResult && ans && !ans.isCorrect
                                    ? 'oops'
                                    : ans
                                      ? 'happy'
                                      : 'idle'
                              }
                              highlighted={highlight}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`inline-flex h-5 items-center rounded border px-1.5 text-[10px] font-black tabular-nums ${rankStyle}`}
                                  >
                                    {rank}등
                                  </span>
                                  <span
                                    className="font-jua text-base leading-none text-white"
                                    style={{
                                      paintOrder: 'stroke fill',
                                      WebkitTextStroke: '3px #1e293b',
                                      textShadow: '0 2px 0 #1e293b',
                                    }}
                                  >
                                    {student.name}
                                  </span>
                                </div>
                                <span className="text-xs font-bold tabular-nums text-[var(--muted)]">
                                  {score}점
                                </span>
                              </div>
                              <p
                                className={`truncate text-xs font-semibold ${
                                  highlight ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                                }`}
                              >
                                {statusText}
                              </p>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>

                  {/* 교사 진행 컨트롤 */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                    {roomState.phase !== 'reveal' && (
                      <button
                        type="button"
                        onClick={handleReveal}
                        className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded border border-[#18181B] bg-[#18181B] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:opacity-90 sm:flex-none"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {roomState.gameType === 'zep-ox'
                            ? '바로 판정하기'
                            : '정답 공개'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded border border-[var(--accent)] bg-[var(--accent)] px-6 py-3 text-sm font-extrabold text-[var(--accent-text)] transition-colors hover:opacity-95 sm:flex-none"
                    >
                      <span>{isLastQuestion ? '결과 보기' : '다음 문제'}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}

        {/* ======================== 3. 게임 종료 시상대 화면 ======================== */}
        {roomState.phase === 'finished' && (
          <div className="mx-auto max-w-4xl space-y-6">
            <section className="toy-card animate-stage-enter relative overflow-hidden p-6 text-center sm:p-8">
              <ConfettiBurst triggerKey={finishBurstKey} />
              <span className="inline-flex rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-1 text-xs font-black text-[var(--accent)]">
                원촌게임방 시상식
              </span>
              <h2 className="mt-3 text-3xl font-black tracking-tight text-[var(--text)] sm:text-4xl">
                우리반 모두 정말 잘했어요!
              </h2>
              <p className="mt-2 text-sm text-[var(--muted)] sm:text-base">
                {getGameTitle(roomState.gameType)} · {roomState.quizTitle} 완료
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <div className="inline-flex items-baseline gap-2 rounded border border-[#18181B] bg-[var(--bg)] px-6 py-3">
                  <span className="text-xs font-bold text-[var(--muted)]">우리반 협동 점수</span>
                  <span className="text-3xl font-extrabold tabular-nums text-[var(--accent)]">
                    {roomState.teamScore}점
                  </span>
                </div>
                <div className="inline-flex items-baseline gap-2 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-5 py-3">
                  <span className="text-xs font-bold text-[var(--accent)]">우리반 칭찬 별 +1</span>
                  <span className="text-2xl font-extrabold tabular-nums text-[var(--text)]">
                    {praiseStars.count} / {praiseStars.goal}
                  </span>
                </div>
              </div>

              {/* 1등·2등·3등 입체 포디움 시상대 */}
              <PodiumCeremony
                students={roomState.students}
                studentScores={roomState.studentScores}
                earnedRewards={earnedRewards}
                burstKey={finishBurstKey}
              />

              {/* 우리반 아바타 상점 바로 가기 CTA */}
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={() => onNavigate('/shop')}
                  className="inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded border-2 border-[#18181B] bg-[#18181B] px-7 py-3 text-base font-extrabold text-white transition-transform active:scale-95 hover:opacity-90"
                >
                  <ShoppingBag className="h-5 w-5 text-[#FACC15]" aria-hidden="true" />
                  <span>모은 코인으로 우리반 아바타 상점 가기</span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {/* 오늘 함께 다시 볼 문제 (오답 1회 이상 문항 모음) */}
              {(() => {
                const stats = roomState.mistakeStats ?? {};
                const reviewItems = roomState.questions
                  .map((q) => ({
                    question: q,
                    wrongCount: stats[q.id]?.wrong ?? 0,
                  }))
                  .filter((item) => item.wrongCount > 0)
                  .sort((a, b) => b.wrongCount - a.wrongCount);

                if (reviewItems.length === 0) return null;

                return (
                  <div className="mt-7 rounded border border-[var(--border)] bg-[var(--bg)] p-5 text-left">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-[var(--text)]">
                        오늘 함께 다시 볼 문제 ({reviewItems.length}문항)
                      </h3>
                      <span className="text-xs font-bold text-[var(--muted)]">
                        선생님과 함께 한 번 더 확인해요
                      </span>
                    </div>
                    <ul className="divide-y divide-[var(--border)]">
                      {reviewItems.map(({ question, wrongCount }) => (
                        <li
                          key={question.id}
                          className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--text)]">
                              {question.prompt}
                            </p>
                            <p className="mt-0.5 text-xs font-extrabold text-[var(--accent)]">
                              정답: {formatQuestionCorrectAnswer(question)}
                            </p>
                          </div>
                          <span className="shrink-0 self-start rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[var(--accent)] sm:self-center">
                            오답 {wrongCount}회
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}

              {/* 다시 하기 & 다른 게임으로 바로 이어하기 */}
              <div className="mt-8 border-t border-[var(--border)] pt-6 text-left">
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  다른 게임으로 바로 이어하기
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {GAME_OPTIONS.map((game) => (
                    <button
                      key={game.type}
                      type="button"
                      onClick={() => handleQuickSwitchGame(game.type)}
                      className={`flex min-h-[56px] flex-col items-start justify-center rounded border px-3.5 py-2.5 text-left transition-colors ${
                        game.type === roomState.gameType
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <span className="text-[11px] font-bold tabular-nums opacity-80">
                        {game.num}
                      </span>
                      <span className="text-xs font-extrabold">{game.title}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleReturnLobby}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>로비로 돌아가기</span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* 페이퍼 인형극장 천막 열림 전환 오버레이 */}
      <StageCurtainTransition
        openKey={curtainKey}
        gameTitle={curtainTitle}
        subtitle="천막이 열려요!"
      />
    </div>
  );
}
