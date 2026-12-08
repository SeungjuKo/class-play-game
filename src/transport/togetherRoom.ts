import { getStudentEquipment } from '../domain/shopCatalog';
import type {
  AvatarEquipment,
  ParametricAvatarTraits,
  StudentProfile,
} from '../domain/types';
import type { SoloGameId } from '../data/storage';

export type TogetherGameId = SoloGameId;

export interface TogetherGameOption {
  id: TogetherGameId;
  title: string;
  shortTitle: string;
  gradient: string;
}

export const TOGETHER_GAMES: readonly TogetherGameOption[] = [
  { id: 'runner', title: '3D 황금 달리기', shortTitle: '황금 달리기', gradient: 'from-[#FDE047] to-[#F59E0B]' },
  { id: 'whack', title: '슬라임 팡팡', shortTitle: '슬라임 팡팡', gradient: 'from-[#86EFAC] to-[#16A34A]' },
  { id: 'catch', title: '하늘 별 받기', shortTitle: '하늘 별 받기', gradient: 'from-[#7DD3FC] to-[#0284C7]' },
  { id: 'stack', title: '무지개 블록 쌓기', shortTitle: '블록 쌓기', gradient: 'from-[#C4B5FD] to-[#7C3AED]' },
  { id: 'memory', title: '보물 카드 짝찾기', shortTitle: '보물 카드', gradient: 'from-[#FDBA74] to-[#EA580C]' },
  { id: 'meteor', title: '로켓 부스터 슈터', shortTitle: '로켓 슈터', gradient: 'from-[#A5B4FC] to-[#4F46E5]' },
  { id: 'bumper', title: '범퍼 아레나 팡팡', shortTitle: '범퍼 아레나', gradient: 'from-[#F9A8D4] to-[#DB2777]' },
  { id: 'slide', title: '무지개 터보 슬라이드', shortTitle: '터보 슬라이드', gradient: 'from-[#5EEAD4] to-[#0D9488]' },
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
  joinedAt: number;
}

export type TogetherRoomPhase = 'lobby' | 'playing' | 'finished';

export interface TogetherRoomState {
  roomCode: string;
  phase: TogetherRoomPhase;
  selectedGameId: TogetherGameId;
  players: TogetherPlayer[];
  startedAt: number | null;
  updatedAt: number;
}

export type TogetherClientEvent =
  | { type: 'PLAYER_JOIN'; roomCode: string; player: TogetherPlayer }
  | { type: 'PLAYER_SCORE'; roomCode: string; playerId: string; score: number }
  | { type: 'PLAYER_LEAVE'; roomCode: string; playerId: string };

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

/**
 * 선생님 전자칠판(호스트) 실시간 방 채널 생성
 * - BroadcastChannel + localStorage 동기화로 같은 브라우저 탭 간 0ms 실시간 연동
 * - HTTPS /api/room 중계도 함께 호출해 타 기기(아이패드·갤럭시탭) 간 통신도 병행 지원
 */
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
      // 손상된 이벤트 무시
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
    // 원격 기기 간 동기화를 위한 /api/room 비동기 중계 (실패해도 로컬 채널은 정상 동작)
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

/**
 * 학생 태블릿(클라이언트) 실시간 방 채널 생성
 */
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

  // 초기 캐시 상태 즉시 반영
  const cached = loadTogetherRoomState(roomCode);
  if (cached) {
    onHostState(cached);
  }

  // 원격 서버 폴링(타 기기 간 방 상태 수신)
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
    }, 900);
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
