import { getCache } from '@vercel/functions';

/**
 * Vercel Serverless Function + Runtime Cache 기반 학생 로스터 동기화 API
 * - 전자칠판(교사)에서 등록한 학생 3명의 이름·누끼 얼굴·아바타·PIN 정보를
 *   태블릿 로그인 화면에서 방 코드 입력 없이 자동으로 불러올 수 있도록 중계한다.
 * - TTL 7일(604800초) 후 자동 만료된다.
 */

const ROSTER_CACHE_KEY = 'classplay:roster:default';
const ROSTER_TTL_SECONDS = 604800; // 7일
const STUDENT_IDS = ['s1', 's2', 's3'] as const;
const VALID_STUDENT_HATS = [
  'none',
  'crown',
  'cat',
  'glasses',
  'wizard',
  'ribbon',
  'pirate',
  'astronaut-helmet',
  'dino',
] as const;
const EQUIPMENT_KEYS = [
  'hat',
  'face',
  'top',
  'bottom',
  'rightHand',
  'leftHand',
] as const;

interface StoredRosterRecord {
  students: unknown[];
  updatedAt: number;
}

interface MemoryCacheEntry {
  value: unknown;
  expiresAt: number;
}

const globalForFallback = globalThis as typeof globalThis & {
  __classplayRosterMemoryCache?: Map<string, MemoryCacheEntry>;
};

function getMemoryFallbackMap(): Map<string, MemoryCacheEntry> {
  if (!globalForFallback.__classplayRosterMemoryCache) {
    globalForFallback.__classplayRosterMemoryCache = new Map();
  }
  return globalForFallback.__classplayRosterMemoryCache;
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

function isValidRosterArray(value: unknown): value is unknown[] {
  if (!Array.isArray(value) || value.length !== 3) {
    return false;
  }
  return value.every(
    (item) =>
      isPlainObject(item) &&
      typeof item.id === 'string' &&
      (STUDENT_IDS as readonly string[]).includes(item.id),
  );
}

export default {
  async fetch(request: Request): Promise<Response> {
    const method = request.method.toUpperCase();

    if (method === 'GET') {
      const record = await cacheGet<StoredRosterRecord>(ROSTER_CACHE_KEY);
      if (!record || !isValidRosterArray(record.students)) {
        return jsonResponse({
          ok: true,
          found: false,
        });
      }

      return jsonResponse({
        ok: true,
        found: true,
        students: record.students,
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

      if (!isPlainObject(body) || !isValidRosterArray(body.students)) {
        return jsonResponse(
          { ok: false, error: '학생 3명(s1~s3) 배열이 필요합니다.' },
          400,
        );
      }

      const updatedAt = Date.now();
      const record: StoredRosterRecord = {
        students: body.students,
        updatedAt,
      };

      await cacheSet(ROSTER_CACHE_KEY, record, ROSTER_TTL_SECONDS);

      return jsonResponse({
        ok: true,
        updatedAt,
      });
    }

    if (method === 'PATCH') {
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
        typeof body.studentId !== 'string' ||
        !(STUDENT_IDS as readonly string[]).includes(body.studentId)
      ) {
        return jsonResponse(
          { ok: false, error: '올바른 studentId(s1~s3)가 필요합니다.' },
          400,
        );
      }

      const record = await cacheGet<StoredRosterRecord>(ROSTER_CACHE_KEY);
      if (!record || !isValidRosterArray(record.students)) {
        return jsonResponse({
          ok: true,
          skipped: true,
        });
      }

      const targetId = body.studentId;
      const nextStudents = record.students.map((entry) => {
        if (!isPlainObject(entry) || entry.id !== targetId) {
          // 다른 학생 2명의 데이터는 절대 건드리지 않는다.
          return entry;
        }

        const updated: Record<string, unknown> = { ...entry };

        if (
          typeof body.coins === 'number' &&
          Number.isFinite(body.coins) &&
          body.coins >= 0
        ) {
          updated.coins = Math.floor(body.coins);
        }

        if (Array.isArray(body.ownedItemIds)) {
          const sanitized = Array.from(
            new Set(
              body.ownedItemIds
                .filter(
                  (id): id is string =>
                    typeof id === 'string' && id.trim().length > 0,
                )
                .map((id) => id.trim()),
            ),
          );
          if (sanitized.length > 0) {
            updated.ownedItemIds = sanitized;
          }
        }

        if (isPlainObject(body.equipment)) {
          const prevEquipment = isPlainObject(entry.equipment)
            ? { ...entry.equipment }
            : {};
          for (const key of EQUIPMENT_KEYS) {
            const val = body.equipment[key];
            if (typeof val === 'string' && val.trim().length > 0) {
              prevEquipment[key] = val.trim();
            }
          }
          updated.equipment = prevEquipment;
        }

        if (
          typeof body.hat === 'string' &&
          (VALID_STUDENT_HATS as readonly string[]).includes(body.hat)
        ) {
          updated.hat = body.hat;
        }

        if (typeof body.statusMessage === 'string') {
          updated.statusMessage = body.statusMessage.trim().slice(0, 28);
        }

        if (typeof body.todayMood === 'string') {
          updated.todayMood = body.todayMood.trim().slice(0, 16);
        }

        return updated;
      });

      const updatedAt = Date.now();
      await cacheSet(
        ROSTER_CACHE_KEY,
        { students: nextStudents, updatedAt },
        ROSTER_TTL_SECONDS,
      );

      return jsonResponse({
        ok: true,
        updatedAt,
      });
    }

    return jsonResponse(
      { ok: false, error: '지원하지 않는 HTTP 메서드입니다.' },
      405,
    );
  },
};
