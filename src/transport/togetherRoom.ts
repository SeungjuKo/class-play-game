import { getStudentEquipment } from '../domain/shopCatalog';
import type {
  AvatarEquipment,
  ParametricAvatarTraits,
  StudentProfile,
} from '../domain/types';

export type TogetherGameId =
  | 'snowman'
  | 'tug'
  | 'redlight'
  | 'bomb'
  | 'obstacle'
  | 'territory'
  | 'boss'
  | 'bridge';

export interface TogetherGameOption {
  id: TogetherGameId;
  title: string;
  shortTitle: string;
  modeTag: string;
  isCoop: boolean;
  gradient: string;
}

export const TOGETHER_GAMES: readonly TogetherGameOption[] = [
  {
    id: 'snowman',
    title: '우리 반 거대 눈사람 만들기',
    shortTitle: '거대 눈사람',
    modeTag: '반 전체 협동',
    isCoop: true,
    gradient: 'from-[#BAE6FD] to-[#0284C7]',
  },
  {
    id: 'tug',
    title: '청팀 백팀 3D 줄다리기',
    shortTitle: '3D 줄다리기',
    modeTag: '팀 대항전',
    isCoop: false,
    gradient: 'from-[#93C5FD] to-[#2563EB]',
  },
  {
    id: 'redlight',
    title: '무궁화 꽃이 피었습니다 3D',
    shortTitle: '무궁화 3D',
    modeTag: '개인 경쟁',
    isCoop: false,
    gradient: 'from-[#FDA4AF] to-[#E11D48]',
  },
  {
    id: 'bomb',
    title: '폭탄 돌리기 팡팡!',
    shortTitle: '폭탄 돌리기',
    modeTag: '서바이벌',
    isCoop: false,
    gradient: 'from-[#FDBA74] to-[#EA580C]',
  },
  {
    id: 'obstacle',
    title: '우당탕탕 장애물 경주',
    shortTitle: '장애물 경주',
    modeTag: '3D 레이스',
    isCoop: false,
    gradient: 'from-[#FDE047] to-[#F59E0B]',
  },
  {
    id: 'territory',
    title: '보물섬 색깔 땅따먹기',
    shortTitle: '색깔 땅따먹기',
    modeTag: '개인 대전',
    isCoop: false,
    gradient: 'from-[#86EFAC] to-[#16A34A]',
  },
  {
    id: 'boss',
    title: '우주 운석 막아라!',
    shortTitle: '우주 운석 보스',
    modeTag: '협동 보스전',
    isCoop: true,
    gradient: 'from-[#C4B5FD] to-[#7C3AED]',
  },
  {
    id: 'bridge',
    title: '무지개 징검다리 생존',
    shortTitle: '무지개 생존',
    modeTag: '라운드 서바이벌',
    isCoop: false,
    gradient: 'from-[#5EEAD4] to-[#0D9488]',
  },
];

export interface TogetherPlayer {
  id: string;
  name: string;
  isAi: boolean;
  shirtColor: string;
  equipment: AvatarEquipment;
  avatarTraits?: ParametricAvatarTraits;
  photoDataUrl: string | null;
  score: number;
  team?: 'blue' | 'white';
  eliminated?: boolean;
  joinedAt: number;
}

export type TogetherRoomPhase = 'lobby' | 'playing' | 'finished';

export interface TogetherLiveMeta {
  timeLeft: number;
  /** 협동전 진행도(눈사람 0~100%, 보스전 남은 체력 100~0%) */
  coopProgress?: number;
  /** 줄다리기 중앙 깃발 위치 (-100 청팀 승 ~ +100 백팀 승) */
  tugOffset?: number;
  /** 무궁화 로봇 상태 */
  redLightState?: 'green' | 'warning' | 'red';
  /** 폭탄 돌리기 현재 보유자 ID & 남은 시간 */
  bombHolderId?: string | null;
  bombTimer?: number;
  /** 무지개 징검다리 안전 구역(0~3) & 라운드 카운트다운 */
  safeZone?: number;
  bridgeCountdown?: number;
  bridgeRound?: number;
  /** 게임 종료 시 우승/성공 안내 및 코인 보상 */
  winnerLabel?: string;
  isCoopVictory?: boolean;
  rewardCoins?: number;
}

export interface TogetherRoomState {
  roomCode: string;
  phase: TogetherRoomPhase;
  selectedGameId: TogetherGameId;
  players: TogetherPlayer[];
  startedAt: number | null;
  updatedAt: number;
  liveMeta?: TogetherLiveMeta;
}

export type PartyActionPayload =
  | { kind: 'SNOWBALL_THROW'; power: number }
  | { kind: 'TUG_PULL'; power: number }
  | { kind: 'REDLIGHT_MOVE'; moving: boolean }
  | { kind: 'BOMB_PASS'; targetId: string }
  | { kind: 'OBSTACLE_MOVE'; x: number; jump?: boolean }
  | { kind: 'TERRITORY_PAINT'; x: number; z: number }
  | { kind: 'BOSS_LASER'; x: number; y: number; superShot?: boolean }
  | { kind: 'BRIDGE_MOVE'; zone: number };

export type TogetherClientEvent =
  | { type: 'PLAYER_JOIN'; roomCode: string; player: TogetherPlayer }
  | { type: 'PLAYER_SCORE'; roomCode: string; playerId: string; score: number }
  | { type: 'PLAYER_LEAVE'; roomCode: string; playerId: string }
  | { type: 'PARTY_ACTION'; roomCode: string; playerId: string; action: PartyActionPayload };

const STORAGE_STATE_PREFIX = 'wonchon.together.state.';
const STORAGE_EVENT_PREFIX = 'wonchon.together.event.';
const CHANNEL_PREFIX = 'wonchon-together-';

export function createRandomRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function profileToTogetherPlayer(profile: StudentProfile): TogetherPlayer {
  return {
    id: profile.id,
    name: profile.name,
    isAi: false,
    shirtColor: profile.shirtColor,
    equipment: getStudentEquipment(profile),
    avatarTraits: profile.avatarTraits,
    photoDataUrl: profile.photoDataUrl,
    score: 0,
    joinedAt: Date.now(),
  };
}

/**
 * 태블릿 1대만으로도 8종 멀티플레이를 즉시 테스트할 수 있는 AI 친구 6명 생성
 */
export function createAiFriends6(): TogetherPlayer[] {
  const now = Date.now();
  const presets: Array<{
    id: string;
    name: string;
    shirtColor: string;
    equipment: AvatarEquipment;
  }> = [
    {
      id: 'ai-1',
      name: '호랑이',
      shirtColor: '#F97316',
      equipment: { hat: 'hat-crown', top: 'top-hero', bottom: 'bottom-shorts', rightHand: 'rh-sword', leftHand: 'lh-shield' },
    },
    {
      id: 'ai-2',
      name: '토끼',
      shirtColor: '#EC4899',
      equipment: { hat: 'hat-ribbon', top: 'top-princess', bottom: 'bottom-skirt', rightHand: 'rh-wand', leftHand: 'lh-heart' },
    },
    {
      id: 'ai-3',
      name: '공룡',
      shirtColor: '#16A34A',
      equipment: { hat: 'hat-dino', top: 'top-dino', bottom: 'bottom-jeans', rightHand: 'rh-bat', leftHand: 'lh-none' },
    },
    {
      id: 'ai-4',
      name: '우주인',
      shirtColor: '#2563EB',
      equipment: { hat: 'hat-astronaut-helmet', top: 'top-space', bottom: 'bottom-space', rightHand: 'rh-laser', leftHand: 'lh-shield' },
    },
    {
      id: 'ai-5',
      name: '마법사',
      shirtColor: '#7C3AED',
      equipment: { hat: 'hat-wizard', top: 'top-wizard', bottom: 'bottom-shorts', rightHand: 'rh-staff', leftHand: 'lh-book' },
    },
    {
      id: 'ai-6',
      name: '고양이',
      shirtColor: '#0EA5E9',
      equipment: { hat: 'hat-cat', top: 'top-hoodie', bottom: 'bottom-jeans', rightHand: 'rh-star', leftHand: 'lh-balloon' },
    },
  ];

  return presets.map((p, idx) => ({
    id: p.id,
    name: p.name,
    isAi: true,
    shirtColor: p.shirtColor,
    equipment: p.equipment,
    photoDataUrl: null,
    score: 0,
    joinedAt: now + idx * 140,
  }));
}

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadTogetherRoomState(roomCode: string): TogetherRoomState | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_STATE_PREFIX + roomCode);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TogetherRoomState;
    if (parsed && parsed.roomCode === roomCode && Array.isArray(parsed.players)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function createTogetherHostChannel(
  roomCode: string,
  onClientEvent: (event: TogetherClientEvent) => void,
) {
  const channelName = CHANNEL_PREFIX + roomCode;
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(channelName) : null;

  const handleMessage = (ev: MessageEvent) => {
    const data = ev.data as { kind?: string; event?: TogetherClientEvent } | null;
    if (data?.kind === 'CLIENT_EVENT' && data.event && data.event.roomCode === roomCode) {
      onClientEvent(data.event);
    }
  };
  if (bc) {
    bc.addEventListener('message', handleMessage);
  }

  const handleStorage = (ev: StorageEvent) => {
    if (ev.key !== STORAGE_EVENT_PREFIX + roomCode || !ev.newValue) return;
    try {
      const parsed = JSON.parse(ev.newValue) as TogetherClientEvent;
      if (parsed && parsed.roomCode === roomCode) {
        onClientEvent(parsed);
      }
    } catch {
      // 무시
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }

  const publishState = (state: TogetherRoomState) => {
    const storage = getSafeStorage();
    if (storage) {
      try {
        storage.setItem(STORAGE_STATE_PREFIX + roomCode, JSON.stringify(state));
      } catch {
        // 무시
      }
    }
    try {
      bc?.postMessage({ kind: 'HOST_STATE', state });
    } catch {
      // 무시
    }
    if (typeof fetch === 'function') {
      void fetch(`/api/room?code=${encodeURIComponent(roomCode)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'host', state }),
      }).catch(() => {});
    }
  };

  const destroy = () => {
    if (bc) {
      bc.removeEventListener('message', handleMessage);
      bc.close();
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };

  return { publishState, destroy };
}

export function createTogetherStudentChannel(
  roomCode: string,
  onHostState: (state: TogetherRoomState) => void,
) {
  const channelName = CHANNEL_PREFIX + roomCode;
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(channelName) : null;

  const handleMessage = (ev: MessageEvent) => {
    const data = ev.data as { kind?: string; state?: TogetherRoomState } | null;
    if (data?.kind === 'HOST_STATE' && data.state && data.state.roomCode === roomCode) {
      onHostState(data.state);
    }
  };
  if (bc) {
    bc.addEventListener('message', handleMessage);
  }

  const handleStorage = (ev: StorageEvent) => {
    if (ev.key !== STORAGE_STATE_PREFIX + roomCode || !ev.newValue) return;
    try {
      const parsed = JSON.parse(ev.newValue) as TogetherRoomState;
      if (parsed && parsed.roomCode === roomCode) {
        onHostState(parsed);
      }
    } catch {
      // 무시
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }

  const cached = loadTogetherRoomState(roomCode);
  if (cached) {
    onHostState(cached);
  }

  let pollTimer: number | null = null;
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    pollTimer = window.setInterval(() => {
      void fetch(`/api/room?code=${encodeURIComponent(roomCode)}&role=client`, {
        cache: 'no-store',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { ok?: boolean; found?: boolean; state?: TogetherRoomState } | null) => {
          if (
            json?.ok &&
            json.found &&
            json.state &&
            json.state.roomCode === roomCode &&
            Array.isArray(json.state.players)
          ) {
            onHostState(json.state);
          }
        })
        .catch(() => {});
    }, 850);
  }

  const sendEvent = (event: TogetherClientEvent) => {
    const storage = getSafeStorage();
    if (storage) {
      try {
        storage.setItem(
          STORAGE_EVENT_PREFIX + roomCode,
          JSON.stringify({ ...event, __ts: Date.now() }),
        );
      } catch {
        // 무시
      }
    }
    try {
      bc?.postMessage({ kind: 'CLIENT_EVENT', event });
    } catch {
      // 무시
    }
  };

  const destroy = () => {
    if (bc) {
      bc.removeEventListener('message', handleMessage);
      bc.close();
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
    }
  };

  return { sendEvent, destroy };
}
