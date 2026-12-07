import Peer, { type DataConnection } from 'peerjs';
import type {
  ClientMessage,
  HostMessage,
  StudentId,
  TransportStatus,
} from '../domain/types';

/**
 * 하이브리드 실시간 방 동기화 계층 (BroadcastChannel + PeerJS WebRTC)
 * - 같은 기기·브라우저 탭 간에는 BroadcastChannel('classplay-' + roomCode)로 지연 없이 동기화한다.
 * - 다른 기기(실제 태블릿 등) 간에는 PeerJS('classplay-host-' + roomCode) WebRTC DataChannel로 연결한다.
 * - PeerJS 서버가 오프라인이거나 방화벽에 막혀도 BroadcastChannel 기반 'local-only'로 자동 폴백하여
 *   수업 진행이 절대 중단되지 않도록 설계했다.
 */

const CHANNEL_PREFIX = 'classplay-';
const PEER_HOST_PREFIX = 'classplay-host-';
const PEER_CONNECT_TIMEOUT_MS = 15000;
const MAX_PENDING_MESSAGES = 10;

const PEER_OPTIONS = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ],
  },
};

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

function canUseWebRTC(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof RTCPeerConnection !== 'undefined'
  );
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
  let peer: Peer | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | null = null;
  const connections = new Set<DataConnection>();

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

  // 2) 다른 기기(태블릿 등) 접속을 위해 PeerJS 호스트를 연다.
  if (!canUseWebRTC()) {
    emitStatus(channel ? 'local-only' : 'idle');
  } else {
    emitStatus('connecting');

    connectTimer = setTimeout(() => {
      if (!destroyed && currentStatus === 'connecting') {
        emitStatus('local-only');
      }
    }, PEER_CONNECT_TIMEOUT_MS);

    try {
      peer = new Peer(`${PEER_HOST_PREFIX}${roomCode}`, PEER_OPTIONS);

      peer.on('open', () => {
        if (connectTimer) {
          clearTimeout(connectTimer);
          connectTimer = null;
        }
        emitStatus('online');
      });

      peer.on('connection', (conn: DataConnection) => {
        if (destroyed) {
          try {
            conn.close();
          } catch {
            // 무시
          }
          return;
        }

        connections.add(conn);

        const requestInitialSync = () => {
          if (destroyed) return;
          emitClientMessage({ type: 'REQUEST_STATE' });
        };

        if (conn.open) {
          requestInitialSync();
        } else {
          conn.on('open', requestInitialSync);
        }

        conn.on('data', (raw: unknown) => {
          if (isClientMessage(raw)) {
            emitClientMessage(raw);
          }
        });

        const cleanupConn = () => {
          connections.delete(conn);
        };

        conn.on('close', cleanupConn);
        conn.on('error', cleanupConn);
      });

      peer.on('disconnected', () => {
        // PeerJS 시그널링 연결이 끊겨도 BroadcastChannel은 계속 동작한다.
        emitStatus('local-only');
      });

      peer.on('error', () => {
        if (connectTimer) {
          clearTimeout(connectTimer);
          connectTimer = null;
        }
        emitStatus('local-only');
      });

      peer.on('close', () => {
        emitStatus('local-only');
      });
    } catch {
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
      emitStatus('local-only');
    }
  }

  return {
    broadcast(msg: HostMessage): void {
      if (destroyed) return;

      // 같은 기기 탭(BroadcastChannel) 전송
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

      // 원격 기기(PeerJS DataConnection) 전송
      for (const conn of connections) {
        if (!conn.open) continue;
        try {
          conn.send(msg);
        } catch {
          connections.delete(conn);
        }
      }
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;

      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }

      if (channel) {
        try {
          channel.close();
        } catch {
          // 무시
        }
      }

      for (const conn of connections) {
        try {
          conn.close();
        } catch {
          // 무시
        }
      }
      connections.clear();

      if (peer) {
        try {
          peer.destroy();
        } catch {
          // 무시
        }
        peer = null;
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
  let peer: Peer | null = null;
  let dataConn: DataConnection | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | null = null;
  let receivedViaBroadcast = false;
  const pendingMessages: ClientMessage[] = [];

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

  const fallbackStatus = (): TransportStatus =>
    receivedViaBroadcast ? 'local-only' : 'error';

  const clearPeerResources = () => {
    if (connectTimer) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }

    if (dataConn) {
      try {
        dataConn.close();
      } catch {
        // 무시
      }
      dataConn = null;
    }

    if (peer) {
      try {
        peer.destroy();
      } catch {
        // 무시
      }
      peer = null;
    }
  };

  // 1) 같은 기기 탭용 BroadcastChannel 연결
  const channel = openBroadcastChannel(roomCode);
  if (channel) {
    channel.onmessage = (event: MessageEvent) => {
      const data: unknown = event.data;
      if (isBroadcastEnvelope(data) && data.__sender === 'host') {
        receivedViaBroadcast = true;
        // 이미 로컬 BroadcastChannel로 호스트 응답을 받았으므로 대기열을 비워 중복 전송을 방지한다.
        pendingMessages.length = 0;
        if (!dataConn || !dataConn.open) {
          emitStatus('local-only');
        }
        emitHostMessage(data.payload);
      }
    };
  }

  // 2) 원격 호스트용 PeerJS 연결 시도 (초기 연결 및 reconnect에서 공용 사용)
  const connectPeer = () => {
    if (destroyed) return;
    clearPeerResources();

    if (!canUseWebRTC()) {
      emitStatus(fallbackStatus());
      return;
    }

    emitStatus('connecting');

    connectTimer = setTimeout(() => {
      if (!destroyed && currentStatus === 'connecting') {
        emitStatus(fallbackStatus());
      }
    }, PEER_CONNECT_TIMEOUT_MS);

    try {
      const nextPeer = new Peer(PEER_OPTIONS);
      peer = nextPeer;

      nextPeer.on('open', () => {
        if (destroyed || peer !== nextPeer) return;
        try {
          const conn = nextPeer.connect(`${PEER_HOST_PREFIX}${roomCode}`, {
            reliable: true,
            serialization: 'json',
          });
          dataConn = conn;

          conn.on('open', () => {
            if (destroyed || dataConn !== conn) return;
            if (connectTimer) {
              clearTimeout(connectTimer);
              connectTimer = null;
            }
            emitStatus('online');

            // 원격 기기에서 Peer 연결 완료 전 호출된 입장/상태 요청 메시지를 플러시한다.
            if (!receivedViaBroadcast && pendingMessages.length > 0) {
              const queued = pendingMessages.splice(0, pendingMessages.length);
              for (const queuedMsg of queued) {
                try {
                  conn.send(queuedMsg);
                } catch {
                  break;
                }
              }
            }
          });

          conn.on('data', (raw: unknown) => {
            if (dataConn !== conn) return;
            if (isHostMessage(raw)) {
              emitHostMessage(raw);
            }
          });

          conn.on('close', () => {
            if (dataConn !== conn) return;
            dataConn = null;
            emitStatus(fallbackStatus());
          });

          conn.on('error', () => {
            if (dataConn !== conn) return;
            dataConn = null;
            emitStatus(fallbackStatus());
          });
        } catch {
          emitStatus(fallbackStatus());
        }
      });

      nextPeer.on('error', () => {
        if (peer !== nextPeer) return;
        if (connectTimer) {
          clearTimeout(connectTimer);
          connectTimer = null;
        }
        emitStatus(fallbackStatus());
      });

      nextPeer.on('disconnected', () => {
        if (peer !== nextPeer) return;
        if (!dataConn || !dataConn.open) {
          emitStatus(fallbackStatus());
        }
      });

      nextPeer.on('close', () => {
        if (peer !== nextPeer) return;
        dataConn = null;
        emitStatus(fallbackStatus());
      });
    } catch {
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
      emitStatus(fallbackStatus());
    }
  };

  connectPeer();

  return {
    send(msg: ClientMessage): void {
      if (destroyed) return;

      // 중복 방지를 위해 Peer DataConnection이 열려 있으면 Peer 우선 전송
      if (dataConn && dataConn.open) {
        try {
          dataConn.send(msg);
          return;
        } catch {
          dataConn = null;
        }
      }

      // Peer 미연결 시 BroadcastChannel로 전송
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

      // 원격 Peer 연결 진행 중이고 아직 로컬 응답이 없다면 연결 직후 재전송할 수 있도록 보관
      if (!receivedViaBroadcast && currentStatus === 'connecting') {
        if (pendingMessages.length >= MAX_PENDING_MESSAGES) {
          pendingMessages.shift();
        }
        pendingMessages.push(msg);
      }
    },

    reconnect(): void {
      if (destroyed) return;
      connectPeer();
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      pendingMessages.length = 0;

      clearPeerResources();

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
