import type {
  ClientMessage,
  HostMessage,
  RoomState,
  StudentId,
  TransportStatus,
} from '../domain/types';

/**
 * 하이브리드 실시간 방 동기화 계층 (HTTPS /api/room 중계 + BroadcastChannel)
 * - 같은 기기·브라우저 탭 간에는 BroadcastChannel('classplay-' + roomCode)로 지연 없이 동기화한다.
 * - 다른 기기(태블릿 등) 간에는 방화벽을 100% 통과하는 HTTPS /api/room Serverless Function으로 동기화한다.
 * - 로컬 Vite dev 환경(/api/room 미제공)이나 오프라인에서도 BroadcastChannel 기반으로 안전하게 폴백한다.
 */

const CHANNEL_PREFIX = 'classplay-';
const API_ENDPOINT = '/api/room';
const HOST_POLL_INTERVAL_MS = 300;
const HOST_HEARTBEAT_INTERVAL_MS = 4 * 60 * 1000; // 4분(240초)마다 TTL 갱신 하트비트
const CLIENT_POLL_INTERVAL_MS = 350;
const CLIENT_MAX_CONSECUTIVE_MISSES = 10;

const VALID_STUDENT_IDS: readonly StudentId[] = ['s1', 's2', 's3'];

export interface HostTransport {
  broadcast(msg: HostMessage): void;
  destroy(): void;
}

export interface ClientTransport {
  send(msg: ClientMessage): void;
  destroy(): void;
  reconnect?: () => void;
}

type BroadcastEnvelope =
  | { __sender: 'host'; payload: HostMessage }
  | { __sender: 'client'; payload: ClientMessage };

interface ApiQueueItem {
  seq: number;
  message: unknown;
}

interface ApiStudentQueue {
  items: ApiQueueItem[];
}

interface ApiHostResponse {
  ok: boolean;
  updatedAt?: number;
  studentQueues?: Partial<Record<StudentId, ApiStudentQueue>>;
}

interface ApiClientGetResponse {
  ok: boolean;
  found?: boolean;
  state?: unknown;
  updatedAt?: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidStudentId(value: unknown): value is StudentId {
  return (
    typeof value === 'string' &&
    VALID_STUDENT_IDS.includes(value as StudentId)
  );
}

/**
 * 수신된 데이터가 유효한 ClientMessage인지 검증한다.
 */
function isClientMessage(value: unknown): value is ClientMessage {
  if (!isPlainObject(value) || typeof value.type !== 'string') {
    return false;
  }

  switch (value.type) {
    case 'JOIN':
      return isValidStudentId(value.studentId);
    case 'SUBMIT_ANSWER':
      return isValidStudentId(value.studentId) && typeof value.value === 'string';
    case 'TRIGGER_ACTION':
      return (
        isValidStudentId(value.studentId) &&
        (value.action === 'ROLL_DICE' || value.action === 'THROW_CAKE')
      );
    case 'ARCADE_ANSWER':
      return isValidStudentId(value.studentId) && typeof value.value === 'string';
    case 'GOLD_PICK_CHEST':
      return (
        isValidStudentId(value.studentId) &&
        typeof value.chestIndex === 'number' &&
        Number.isInteger(value.chestIndex) &&
        value.chestIndex >= 0
      );
    case 'FISH_CATCH':
      return (
        isValidStudentId(value.studentId) &&
        typeof value.timingBonus === 'boolean'
      );
    case 'SKY_JUMP':
      return (
        isValidStudentId(value.studentId) &&
        (value.lane === 0 || value.lane === 1 || value.lane === 2)
      );
    case 'ZEP_MOVE':
      return (
        isValidStudentId(value.studentId) &&
        typeof value.x === 'number' &&
        Number.isFinite(value.x) &&
        typeof value.y === 'number' &&
        Number.isFinite(value.y)
      );
    case 'CAFE_SERVE':
      return isValidStudentId(value.studentId);
    case 'TOWER_ACTION':
      return (
        isValidStudentId(value.studentId) &&
        (value.action === 'build' || value.action === 'beam')
      );
    case 'RED_LIGHT_STEP':
      return isValidStudentId(value.studentId);
    case 'SHOP_BUY':
    case 'SHOP_EQUIP':
      return (
        isValidStudentId(value.studentId) &&
        typeof value.itemId === 'string' &&
        value.itemId.length > 0
      );
    case 'REQUEST_STATE':
      return value.studentId === undefined || isValidStudentId(value.studentId);
    default:
      return false;
  }
}

/**
 * 수신된 데이터가 유효한 HostMessage인지 검증한다.
 */
function isHostMessage(value: unknown): value is HostMessage {
  return (
    isPlainObject(value) &&
    value.type === 'STATE_SYNC' &&
    isPlainObject(value.state)
  );
}

function isBroadcastEnvelope(value: unknown): value is BroadcastEnvelope {
  if (!isPlainObject(value)) return false;
  if (value.__sender === 'host') return isHostMessage(value.payload);
  if (value.__sender === 'client') return isClientMessage(value.payload);
  return false;
}

function openBroadcastChannel(roomCode: string): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null;
  }
  try {
    return new BroadcastChannel(`${CHANNEL_PREFIX}${roomCode}`);
  } catch {
    return null;
  }
}

function canUseFetch(): boolean {
  return typeof fetch === 'function';
}

function buildApiUrl(roomCode: string, role: 'host' | 'client'): string {
  return `${API_ENDPOINT}?code=${encodeURIComponent(roomCode)}&role=${role}`;
}

/**
 * 4자리 숫자 방 코드(1000 ~ 9999)를 생성한다.
 */
export function generateRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return String(num);
}

/**
 * 교사(호스트)용 하이브리드 전송 계층을 생성한다.
 */
export function createHostTransport(
  roomCode: string,
  onClientMessage: (msg: ClientMessage) => void,
  onStatusChange: (status: TransportStatus) => void,
): HostTransport {
  let destroyed = false;
  let currentStatus: TransportStatus = 'idle';
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let isPolling = false;
  let isUploading = false;
  let pendingState: RoomState | null = null;
  let lastBroadcastState: RoomState | null = null;

  const lastProcessedSeq: Record<StudentId, number> = {
    s1: 0,
    s2: 0,
    s3: 0,
  };

  const emitStatus = (next: TransportStatus) => {
    if (destroyed || currentStatus === next) return;
    currentStatus = next;
    try {
      onStatusChange(next);
    } catch {
      // 상태 콜백 오류가 전송 계층을 중단시키지 않도록 방어한다.
    }
  };

  const emitClientMessage = (msg: ClientMessage) => {
    if (destroyed) return;
    try {
      onClientMessage(msg);
    } catch {
      // 메시지 핸들러 오류 방어
    }
  };

  const processStudentQueues = (
    queues?: Partial<Record<StudentId, ApiStudentQueue>>,
  ) => {
    if (destroyed || !queues) return;

    for (const studentId of VALID_STUDENT_IDS) {
      const queue = queues[studentId];
      if (!queue || !Array.isArray(queue.items) || queue.items.length === 0) {
        continue;
      }

      const sorted = [...queue.items].sort((a, b) => a.seq - b.seq);
      for (const item of sorted) {
        if (
          typeof item.seq !== 'number' ||
          !Number.isFinite(item.seq) ||
          item.seq <= lastProcessedSeq[studentId]
        ) {
          continue;
        }
        lastProcessedSeq[studentId] = item.seq;
        if (isClientMessage(item.message)) {
          emitClientMessage(item.message);
        }
      }
    }
  };

  const flushUpload = async () => {
    if (destroyed || isUploading || !pendingState || !canUseFetch()) return;

    const stateToUpload = pendingState;
    pendingState = null;
    isUploading = true;

    try {
      const response = await fetch(buildApiUrl(roomCode, 'host'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ state: stateToUpload }),
      });

      if (!response.ok) {
        emitStatus('local-only');
        return;
      }

      const data = (await response.json()) as ApiHostResponse;
      if (destroyed) return;

      if (data && data.ok) {
        emitStatus('online');
        processStudentQueues(data.studentQueues);
      } else {
        emitStatus('local-only');
      }
    } catch {
      emitStatus('local-only');
    } finally {
      isUploading = false;
      if (!destroyed && pendingState) {
        void flushUpload();
      }
    }
  };

  const pollStudentQueues = async () => {
    if (destroyed || isPolling || !canUseFetch()) return;
    isPolling = true;

    try {
      const response = await fetch(buildApiUrl(roomCode, 'host'), {
        method: 'GET',
        cache: 'no-store',
      });

      if (!response.ok) {
        emitStatus('local-only');
        return;
      }

      const data = (await response.json()) as ApiHostResponse;
      if (destroyed) return;

      if (data && data.ok) {
        emitStatus('online');
        processStudentQueues(data.studentQueues);
      } else {
        emitStatus('local-only');
      }
    } catch {
      emitStatus('local-only');
    } finally {
      isPolling = false;
    }
  };

  // 1) 같은 기기 탭 간 지연 없는 동기화를 위해 BroadcastChannel을 항상 연다.
  const channel = openBroadcastChannel(roomCode);
  if (channel) {
    channel.onmessage = (event: MessageEvent) => {
      const data: unknown = event.data;
      if (isBroadcastEnvelope(data) && data.__sender === 'client') {
        emitClientMessage(data.payload);
      }
    };
  }

  // 2) HTTPS /api/room 폴링 및 4분 하트비트 시작
  if (!canUseFetch()) {
    emitStatus(channel ? 'local-only' : 'idle');
  } else {
    emitStatus('connecting');
    void pollStudentQueues();
    pollTimer = setInterval(() => {
      void pollStudentQueues();
    }, HOST_POLL_INTERVAL_MS);

    heartbeatTimer = setInterval(() => {
      if (destroyed || !lastBroadcastState) return;
      pendingState = lastBroadcastState;
      void flushUpload();
    }, HOST_HEARTBEAT_INTERVAL_MS);
  }

  return {
    broadcast(msg: HostMessage): void {
      if (destroyed) return;
      lastBroadcastState = msg.state;

      // 같은 기기 탭(BroadcastChannel) 즉시 전송
      if (channel) {
        try {
          const envelope: BroadcastEnvelope = {
            __sender: 'host',
            payload: msg,
          };
          channel.postMessage(envelope);
        } catch {
          // 채널이 이미 닫힌 경우 무시
        }
      }

      // 원격 기기용 HTTPS 상태 업로드
      if (canUseFetch()) {
        pendingState = msg.state;
        void flushUpload();
      }
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      pendingState = null;
      lastBroadcastState = null;

      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }

      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }

      if (channel) {
        try {
          channel.close();
        } catch {
          // 무시
        }
      }
    },
  };
}

/**
 * 학생(클라이언트)용 하이브리드 전송 계층을 생성한다.
 */
export function createClientTransport(
  roomCode: string,
  onHostMessage: (msg: HostMessage) => void,
  onStatusChange: (status: TransportStatus) => void,
): ClientTransport {
  let destroyed = false;
  let currentStatus: TransportStatus = 'idle';
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let isPolling = false;
  let receivedViaBroadcast = false;
  let consecutiveMissCount = 0;
  let lastStateUpdatedAt = -1;
  let seqCounter = 0;
  let lastSeq = 0;

  const emitStatus = (next: TransportStatus) => {
    if (destroyed || currentStatus === next) return;
    currentStatus = next;
    try {
      onStatusChange(next);
    } catch {
      // 상태 콜백 오류 방어
    }
  };

  const emitHostMessage = (msg: HostMessage) => {
    if (destroyed) return;
    try {
      onHostMessage(msg);
    } catch {
      // 메시지 핸들러 오류 방어
    }
  };

  const nextMonotonicSeq = (): number => {
    seqCounter = (seqCounter + 1) % 100;
    const candidate = Date.now() * 100 + seqCounter;
    lastSeq = candidate > lastSeq ? candidate : lastSeq + 1;
    return lastSeq;
  };

  const handleMiss = () => {
    consecutiveMissCount += 1;
    if (consecutiveMissCount >= CLIENT_MAX_CONSECUTIVE_MISSES) {
      emitStatus(receivedViaBroadcast ? 'local-only' : 'error');
    }
  };

  const pollHostState = async () => {
    if (destroyed || isPolling || !canUseFetch()) return;
    isPolling = true;

    try {
      const response = await fetch(buildApiUrl(roomCode, 'client'), {
        method: 'GET',
        cache: 'no-store',
      });

      if (!response.ok) {
        handleMiss();
        return;
      }

      const data = (await response.json()) as ApiClientGetResponse;
      if (destroyed) return;

      if (data && data.ok && data.found && isPlainObject(data.state)) {
        consecutiveMissCount = 0;
        emitStatus('online');

        const updatedAt =
          typeof data.updatedAt === 'number' ? data.updatedAt : Date.now();
        if (updatedAt !== lastStateUpdatedAt) {
          lastStateUpdatedAt = updatedAt;
          emitHostMessage({
            type: 'STATE_SYNC',
            state: data.state as unknown as RoomState,
          });
        }
      } else {
        handleMiss();
      }
    } catch {
      handleMiss();
    } finally {
      isPolling = false;
    }
  };

  const startPolling = () => {
    if (destroyed) return;

    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }

    if (!canUseFetch()) {
      emitStatus(receivedViaBroadcast ? 'local-only' : 'error');
      return;
    }

    emitStatus('connecting');
    void pollHostState();
    pollTimer = setInterval(() => {
      void pollHostState();
    }, CLIENT_POLL_INTERVAL_MS);
  };

  // 1) 같은 기기 탭용 BroadcastChannel 연결
  const channel = openBroadcastChannel(roomCode);
  if (channel) {
    channel.onmessage = (event: MessageEvent) => {
      const data: unknown = event.data;
      if (isBroadcastEnvelope(data) && data.__sender === 'host') {
        receivedViaBroadcast = true;
        if (currentStatus !== 'online') {
          emitStatus('local-only');
        }
        emitHostMessage(data.payload);
      }
    };
  }

  // 2) HTTPS /api/room 폴링 시작
  startPolling();

  return {
    send(msg: ClientMessage): void {
      if (destroyed) return;

      // 같은 기기 탭용 BroadcastChannel 전송
      if (channel) {
        try {
          const envelope: BroadcastEnvelope = {
            __sender: 'client',
            payload: msg,
          };
          channel.postMessage(envelope);
        } catch {
          // 무시
        }
      }

      if (!canUseFetch()) return;

      // REQUEST_STATE는 즉시 상태 폴링 트리거
      if (msg.type === 'REQUEST_STATE') {
        void pollHostState();
        return;
      }

      // JOIN, SUBMIT_ANSWER, TRIGGER_ACTION 및 아케이드(ARCADE_ANSWER, GOLD_PICK_CHEST, FISH_CATCH, SKY_JUMP, ZEP_MOVE) 메시지 POST 전송
      const seq = nextMonotonicSeq();
      void fetch(buildApiUrl(roomCode, 'client'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          studentId: msg.studentId,
          seq,
          message: msg,
        }),
      }).catch(() => {
        // 네트워크 오류 시 예외가 밖으로 새지 않도록 방어
      });
    },

    reconnect(): void {
      if (destroyed) return;
      consecutiveMissCount = 0;
      lastStateUpdatedAt = -1;
      startPolling();
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;

      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }

      if (channel) {
        try {
          channel.close();
        } catch {
          // 무시
        }
      }
    },
  };
}
