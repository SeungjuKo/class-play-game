import { getCache } from '@vercel/functions';

/**
 * Vercel Serverless Function + Runtime Cache 기반 실시간 방 중계 API
 * - 학교/모바일 Wi-Fi 방화벽에서 차단되는 WebRTC/PeerJS 대신 순수 HTTPS로 동작한다.
 * - 모든 방 데이터는 TTL 1시간(3600초) 후 자동 만료되어 학생 초상권을 보호한다.
 */

const ROOM_TTL_SECONDS = 3600;
const MAX_QUEUE_ITEMS = 15;
const MAX_ROOM_PLAYERS = 40;
const ROOM_CODE_REGEX = /^\d{4}$/;
const DEFAULT_STUDENT_IDS = ['s1', 's2', 's3'] as const;
const SAFE_STUDENT_ID_REGEX = /^[a-zA-Z0-9_-]{2,32}$/;

type StudentId = string;

interface StoredStateRecord {
  state: unknown;
  updatedAt: number;
}

interface QueueItem {
  seq: number;
  message: unknown;
}

interface StudentQueueRecord {
  items: QueueItem[];
}

interface MemoryCacheEntry {
  value: unknown;
  expiresAt: number;
}

const globalForFallback = globalThis as typeof globalThis & {
  __classplayRoomMemoryCache?: Map<string, MemoryCacheEntry>;
};

function getMemoryFallbackMap(): Map<string, MemoryCacheEntry> {
  if (!globalForFallback.__classplayRoomMemoryCache) {
    globalForFallback.__classplayRoomMemoryCache = new Map();
  }
  return globalForFallback.__classplayRoomMemoryCache;
}

function getMemoryValue<T>(key: string): T | null {
  const map = getMemoryFallbackMap();
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value as T;
}

function setMemoryValue(key: string, value: unknown, ttlSeconds: number): void {
  const map = getMemoryFallbackMap();
  map.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const cache = getCache();
    const value = await cache.get(key);
    if (value !== null && value !== undefined) {
      return value as T;
    }
    return getMemoryValue<T>(key);
  } catch {
    return getMemoryValue<T>(key);
  }
}

async function cacheSet(
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<void> {
  setMemoryValue(key, value, ttlSeconds);
  try {
    const cache = getCache();
    await cache.set(key, value, { ttl: ttlSeconds });
  } catch {
    // 로컬 개발 환경 등 Runtime Cache 미연결 시 메모리 폴백만 사용
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const FORBIDDEN_STUDENT_IDS = new Set(['__proto__', 'constructor', 'prototype']);

function isStudentId(value: unknown): value is StudentId {
  return (
    typeof value === 'string' &&
    SAFE_STUDENT_ID_REGEX.test(value) &&
    !FORBIDDEN_STUDENT_IDS.has(value)
  );
}

function stateKey(code: string): string {
  return `room:${code}:state`;
}

function playersIndexKey(code: string): string {
  return `room:${code}:players`;
}

function studentMsgKey(code: string, studentId: StudentId): string {
  return `room:${code}:msg:${studentId}`;
}

async function loadRoomPlayerIds(code: string): Promise<string[]> {
  const stored = await cacheGet<string[]>(playersIndexKey(code));
  const merged = new Set<string>(DEFAULT_STUDENT_IDS);
  if (Array.isArray(stored)) {
    for (const id of stored) {
      if (isStudentId(id) && merged.size < MAX_ROOM_PLAYERS) {
        merged.add(id);
      }
    }
  }
  return Array.from(merged);
}

async function registerRoomPlayerId(code: string, studentId: string): Promise<void> {
  if ((DEFAULT_STUDENT_IDS as readonly string[]).includes(studentId)) {
    return;
  }
  const current = await loadRoomPlayerIds(code);
  if (current.includes(studentId) || current.length >= MAX_ROOM_PLAYERS) {
    return;
  }
  const next = [...current, studentId];
  await cacheSet(playersIndexKey(code), next, ROOM_TTL_SECONDS);
}

async function readAllStudentQueues(
  code: string,
): Promise<Record<string, StudentQueueRecord>> {
  const playerIds = await loadRoomPlayerIds(code);
  const records = await Promise.all(
    playerIds.map((studentId) =>
      cacheGet<StudentQueueRecord>(studentMsgKey(code, studentId)),
    ),
  );

  const result: Record<string, StudentQueueRecord> = Object.create(null) as Record<
    string,
    StudentQueueRecord
  >;
  playerIds.forEach((id, idx) => {
    const rec = records[idx];
    result[id] = rec && Array.isArray(rec.items) ? rec : { items: [] };
  });
  return result;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const code = url.searchParams.get('code') ?? '';
    const role = url.searchParams.get('role') ?? '';

    if (!ROOM_CODE_REGEX.test(code)) {
      return jsonResponse(
        { ok: false, error: '올바른 4자리 방 코드가 필요합니다.' },
        400,
      );
    }

    if (role !== 'host' && role !== 'client') {
      return jsonResponse(
        { ok: false, error: 'role 파라미터는 host 또는 client여야 합니다.' },
        400,
      );
    }

    const method = request.method.toUpperCase();

    if (role === 'host') {
      if (method === 'POST') {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return jsonResponse(
            { ok: false, error: '올바른 JSON 요청 본문이 필요합니다.' },
            400,
          );
        }

        if (!isPlainObject(body) || !isPlainObject(body.state)) {
          return jsonResponse(
            { ok: false, error: 'state 객체가 필요합니다.' },
            400,
          );
        }

        // 비동기 POST 역전(Out-of-Order) 방지: 기존 상태의 updatedAt보다 과거 패킷은 무시
        const existingRecord = await cacheGet<StoredStateRecord>(stateKey(code));
        const incomingClientTs =
          typeof body.state.updatedAt === 'number' && Number.isFinite(body.state.updatedAt)
            ? body.state.updatedAt
            : 0;
        const existingClientTs =
          existingRecord &&
          isPlainObject(existingRecord.state) &&
          typeof existingRecord.state.updatedAt === 'number'
            ? existingRecord.state.updatedAt
            : 0;

        const updatedAt = Date.now();
        if (!existingRecord || incomingClientTs === 0 || incomingClientTs >= existingClientTs) {
          const record: StoredStateRecord = {
            state: body.state,
            updatedAt,
          };
          await cacheSet(stateKey(code), record, ROOM_TTL_SECONDS);
        }
        const studentQueues = await readAllStudentQueues(code);

        return jsonResponse({
          ok: true,
          updatedAt,
          studentQueues,
        });
      }

      if (method === 'GET') {
        const studentQueues = await readAllStudentQueues(code);
        return jsonResponse({
          ok: true,
          studentQueues,
        });
      }

      return jsonResponse(
        { ok: false, error: '지원하지 않는 HTTP 메서드입니다.' },
        405,
      );
    }

    // role === 'client'
    if (method === 'GET') {
      const record = await cacheGet<StoredStateRecord>(stateKey(code));
      if (!record || !isPlainObject(record.state)) {
        return jsonResponse({
          ok: true,
          found: false,
        });
      }

      return jsonResponse({
        ok: true,
        found: true,
        state: record.state,
        updatedAt:
          typeof record.updatedAt === 'number' ? record.updatedAt : Date.now(),
      });
    }

    if (method === 'POST') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(
          { ok: false, error: '올바른 JSON 요청 본문이 필요합니다.' },
          400,
        );
      }

      if (
        !isPlainObject(body) ||
        !isStudentId(body.studentId) ||
        typeof body.seq !== 'number' ||
        !Number.isFinite(body.seq) ||
        !isPlainObject(body.message)
      ) {
        return jsonResponse(
          {
            ok: false,
            error: 'studentId, seq, message 형식이 올바르지 않습니다.',
          },
          400,
        );
      }

      await registerRoomPlayerId(code, body.studentId);
      const key = studentMsgKey(code, body.studentId);
      const existing = await cacheGet<StudentQueueRecord>(key);
      const items: QueueItem[] =
        existing && Array.isArray(existing.items) ? [...existing.items] : [];

      if (!items.some((item) => item.seq === body.seq)) {
        items.push({ seq: body.seq, message: body.message });
        items.sort((a, b) => a.seq - b.seq);
      }

      const trimmed =
        items.length > MAX_QUEUE_ITEMS
          ? items.slice(items.length - MAX_QUEUE_ITEMS)
          : items;

      await cacheSet(key, { items: trimmed }, ROOM_TTL_SECONDS);

      return jsonResponse({ ok: true });
    }

    return jsonResponse(
      { ok: false, error: '지원하지 않는 HTTP 메서드입니다.' },
      405,
    );
  },
};
