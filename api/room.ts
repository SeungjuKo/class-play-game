import { getCache } from '@vercel/functions';

/**
 * Vercel Serverless Function + Runtime Cache 기반 실시간 방 중계 API
 * - 학교/모바일 Wi-Fi 방화벽에서 차단되는 WebRTC/PeerJS 대신 순수 HTTPS로 동작한다.
 * - 모든 방 데이터는 TTL 1시간(3600초) 후 자동 만료되어 학생 초상권을 보호한다.
 */

const ROOM_TTL_SECONDS = 3600;
const MAX_QUEUE_ITEMS = 15;
const ROOM_CODE_REGEX = /^\d{4}$/;
const STUDENT_IDS = ['s1', 's2', 's3'] as const;

type StudentId = (typeof STUDENT_IDS)[number];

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

function isStudentId(value: unknown): value is StudentId {
  return (
    typeof value === 'string' &&
    (STUDENT_IDS as readonly string[]).includes(value)
  );
}

function stateKey(code: string): string {
  return `room:${code}:state`;
}

function studentMsgKey(code: string, studentId: StudentId): string {
  return `room:${code}:msg:${studentId}`;
}

async function readAllStudentQueues(
  code: string,
): Promise<Record<StudentId, StudentQueueRecord>> {
  const [q1, q2, q3] = await Promise.all(
    STUDENT_IDS.map((studentId) =>
      cacheGet<StudentQueueRecord>(studentMsgKey(code, studentId)),
    ),
  );

  return {
    s1: q1 && Array.isArray(q1.items) ? q1 : { items: [] },
    s2: q2 && Array.isArray(q2.items) ? q2 : { items: [] },
    s3: q3 && Array.isArray(q3.items) ? q3 : { items: [] },
  };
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
            error: 'studentId(s1~s3), seq, message 형식이 올바르지 않습니다.',
          },
          400,
        );
      }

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
