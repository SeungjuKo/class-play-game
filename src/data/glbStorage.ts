/**
 * 학생별 커스텀 .glb 3D 아바타 로컬 IndexedDB 저장소
 * - 외부 API 키가 없거나 교사가 Tripo3D/Meshy 등에서 제작한 .glb 파일을
 *   드래그 앤 드롭으로 업로드했을 때 브라우저 IndexedDB에 영구 보관한다.
 * - 원격 HTTPS URL은 그대로 통과시키고, 'idb://<key>' 형식만 IndexedDB에서 ObjectURL로 해석한다.
 */

const DB_NAME = 'wonchon-avatar-glb-db';
const DB_VERSION = 1;
const STORE_NAME = 'glb_blobs';
const IDB_PREFIX = 'idb://';

const MAX_OBJECT_URL_CACHE = 12;
const objectUrlCache = new Map<string, string>();

function rememberObjectUrl(idbUrl: string, objUrl: string): void {
  const prev = objectUrlCache.get(idbUrl);
  if (prev && prev !== objUrl) {
    URL.revokeObjectURL(prev);
  }
  objectUrlCache.delete(idbUrl);
  if (objectUrlCache.size >= MAX_OBJECT_URL_CACHE) {
    const oldestKey = objectUrlCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evictedUrl = objectUrlCache.get(oldestKey);
      objectUrlCache.delete(oldestKey);
      if (evictedUrl) URL.revokeObjectURL(evictedUrl);
    }
  }
  objectUrlCache.set(idbUrl, objUrl);
}

function openGlbDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB를 지원하지 않는 환경입니다.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 열기 실패'));
  });
}

export function isIdbGlbUrl(url: string | undefined): boolean {
  return typeof url === 'string' && url.startsWith(IDB_PREFIX);
}

/**
 * 학생별 .glb 파일(Blob)을 IndexedDB에 저장하고 'idb://...' 식별자 URL을 반환한다.
 */
export async function saveStudentGlbBlob(
  studentId: string,
  blob: Blob,
): Promise<string> {
  const key = `avatar-${studentId}-${Date.now()}`;
  const db = await openGlbDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('GLB 저장 실패'));
    });
  } finally {
    db.close();
  }

  const idbUrl = `${IDB_PREFIX}${key}`;
  const objUrl = URL.createObjectURL(blob);
  rememberObjectUrl(idbUrl, objUrl);
  return idbUrl;
}

/**
 * 'idb://...' URL 또는 원격 HTTPS URL을 Three.js GLTFLoader가 로드할 수 있는 URL로 해석한다.
 */
export async function resolveGlbFetchUrl(glbUrl: string): Promise<string | null> {
  if (!glbUrl) return null;
  if (!isIdbGlbUrl(glbUrl)) {
    return glbUrl;
  }

  const cached = objectUrlCache.get(glbUrl);
  if (cached) {
    objectUrlCache.delete(glbUrl);
    objectUrlCache.set(glbUrl, cached);
    return cached;
  }

  const key = glbUrl.slice(IDB_PREFIX.length);
  try {
    const db = await openGlbDb();
    let blob: Blob | null = null;
    try {
      blob = await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
        req.onerror = () => reject(req.error ?? new Error('GLB 조회 실패'));
      });
    } finally {
      db.close();
    }
    if (!blob) return null;

    const objUrl = URL.createObjectURL(blob);
    rememberObjectUrl(glbUrl, objUrl);
    return objUrl;
  } catch {
    return null;
  }
}

export async function deleteStudentGlbBlob(glbUrl: string | undefined): Promise<void> {
  if (!glbUrl || !isIdbGlbUrl(glbUrl)) return;
  const cached = objectUrlCache.get(glbUrl);
  if (cached) {
    URL.revokeObjectURL(cached);
    objectUrlCache.delete(glbUrl);
  }
  const key = glbUrl.slice(IDB_PREFIX.length);
  try {
    const db = await openGlbDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('GLB 삭제 실패'));
      });
    } finally {
      db.close();
    }
  } catch {
    // 무시
  }
}
