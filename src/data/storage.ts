import type {
  AvatarEquipment,
  AvatarEyeStyle,
  AvatarFaceShape,
  AvatarHairStyle,
  AvatarMouthStyle,
  AvatarNoseStyle,
  GameType,
  ParametricAvatarTraits,
  PlayHistoryEntry,
  QuestionItem,
  QuestionType,
  QuizSet,
  StudentHat,
  StudentId,
  StudentProfile,
} from '../domain/types';
import { getDefaultAvatarTraits } from './avatarAnalyzer';

/**
 * 로컬 저장소 계층
 * - 학생 얼굴 사진 등 민감한 초상권 데이터는 외부 서버로 전송하지 않고
 *   브라우저 localStorage에만 안전하게 보관한다.
 */

const STUDENTS_STORAGE_KEY = 'classplay.students.v1';
const QUIZ_SETS_STORAGE_KEY = 'classplay.quizSets.v1';
const FIXED_ROOM_CODE_STORAGE_KEY = 'classplay.fixedRoomCode.v1';
const LAST_STUDENT_SESSION_STORAGE_KEY = 'classplay.lastStudentSession.v1';
const LOGGED_IN_STUDENT_ID_STORAGE_KEY = 'classplay.loggedInStudentId.v1';
const PLAY_HISTORY_STORAGE_KEY = 'classplay.playHistory.v1';
const PRAISE_STARS_STORAGE_KEY = 'classplay.praiseStars.v1';

const ROSTER_API_ENDPOINT = '/api/roster';
const ROOM_CODE_REGEX = /^\d{4}$/;
const PIN_REGEX = /^\d{4}$/;
const MAX_PLAY_HISTORY_ENTRIES = 30;
const DEFAULT_PRAISE_STARS = { count: 0, goal: 20 } as const;
const DEFAULT_STARTING_COINS = 30;
const DEFAULT_STUDENT_PINS: Record<StudentId, string> = {
  s1: '1111',
  s2: '2222',
  s3: '3333',
};
const DEFAULT_OWNED_ITEM_IDS: readonly string[] = [
  'hat-none',
  'top-hoodie',
  'bottom-shorts',
  'rh-none',
  'lh-none',
];

const STUDENT_IDS: readonly StudentId[] = ['s1', 's2', 's3'];
const VALID_STUDENT_HATS: readonly StudentHat[] = [
  'none',
  'crown',
  'cat',
  'glasses',
  'wizard',
  'ribbon',
  'pirate',
  'astronaut-helmet',
  'dino',
];
const VALID_GAME_TYPES: readonly GameType[] = [
  'rocket',
  'board',
  'cake',
  'jump',
  'gold-quest',
  'fishing',
  'sky-jump',
  'zep-ox',
  'cafe',
  'tower-defense',
  'red-light',
];
const VALID_QUESTION_TYPES: readonly QuestionType[] = [
  'ox',
  'multiple',
  'image',
  'number',
];
const VALID_AVATAR_FACE_SHAPES: readonly AvatarFaceShape[] = [
  'round',
  'oval',
  'chubby',
];
const VALID_AVATAR_HAIR_STYLES: readonly AvatarHairStyle[] = [
  'short',
  'bob',
  'curly',
  'pigtails',
  'spiky',
  'bangs',
];
const VALID_AVATAR_EYE_STYLES: readonly AvatarEyeStyle[] = [
  'round',
  'happy',
  'sparkle',
  'wide',
];
const VALID_AVATAR_NOSE_STYLES: readonly AvatarNoseStyle[] = [
  'button',
  'round',
  'tiny',
];
const VALID_AVATAR_MOUTH_STYLES: readonly AvatarMouthStyle[] = [
  'smile',
  'grin',
  'cat',
  'open',
];
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$/;

const DEFAULT_STUDENTS: readonly StudentProfile[] = [
  { id: 's1', name: '민수', photoDataUrl: null, shirtColor: '#2563EB' },
  { id: 's2', name: '서연', photoDataUrl: null, shirtColor: '#059669' },
  { id: 's3', name: '지호', photoDataUrl: null, shirtColor: '#7C3AED' },
];

/**
 * SSR·시크릿 모드 등에서도 예외 없이 localStorage 참조를 가져온다.
 */
function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * SSR·시크릿 모드 등에서도 예외 없이 sessionStorage 참조를 가져온다.
 */
function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const SAFE_RASTER_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const UTF8_SVG_DATA_URL_PREFIX = /^data:image\/svg\+xml;utf8,/i;
const DANGEROUS_SVG_PATTERN =
  /<script|javascript:|<foreignObject|\bon[a-z]+\s*=/i;

/**
 * Data URL 이미지 형식이 안전한지 검증한다.
 * - 래스터 이미지(png/jpeg/jpg/webp/gif)의 base64 Data URL 허용
 * - UTF-8 인코딩 SVG Data URL은 XSS 위험 요소가 없는 경우에만 허용
 * - base64 인코딩 SVG(svg+xml;base64) 및 기타 스킴(javascript: 등)은 차단
 */
function isSafeImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }

  if (SAFE_RASTER_DATA_URL_REGEX.test(value)) {
    return true;
  }

  if (UTF8_SVG_DATA_URL_PREFIX.test(value)) {
    const rawSvg = value.replace(UTF8_SVG_DATA_URL_PREFIX, '');
    try {
      const decoded = decodeURIComponent(rawSvg);
      return !DANGEROUS_SVG_PATTERN.test(decoded);
    } catch {
      return false;
    }
  }

  return false;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function createDefaultEquipment(hat?: StudentHat): AvatarEquipment {
  return {
    hat: hat ? `hat-${hat}` : 'hat-none',
    top: 'top-hoodie',
    bottom: 'bottom-shorts',
    rightHand: 'rh-none',
    leftHand: 'lh-none',
  };
}

function normalizeEquipment(
  raw: unknown,
  legacyHat?: StudentHat,
): AvatarEquipment {
  const fallback = createDefaultEquipment(legacyHat);
  if (!isPlainObject(raw)) {
    return fallback;
  }

  const pick = (key: keyof AvatarEquipment): string => {
    const val = raw[key];
    return typeof val === 'string' && val.trim().length > 0
      ? val.trim()
      : fallback[key] ?? 'face-none';
  };

  return {
    hat: pick('hat'),
    face: pick('face'),
    top: pick('top'),
    bottom: pick('bottom'),
    rightHand: pick('rightHand'),
    leftHand: pick('leftHand'),
  };
}

function normalizeOwnedItemIds(raw: unknown): string[] {
  const base = new Set<string>(DEFAULT_OWNED_ITEM_IDS);
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (typeof id === 'string' && id.trim().length > 0) {
        base.add(id.trim());
      }
    }
  }
  return Array.from(base);
}

function normalizeAvatarTraits(
  raw: unknown,
  studentId: StudentId,
): ParametricAvatarTraits {
  const fallback = getDefaultAvatarTraits(studentId);
  if (!isPlainObject(raw)) {
    return fallback;
  }

  const pickHex = (value: unknown, def: string): string =>
    typeof value === 'string' && HEX_COLOR_REGEX.test(value.trim())
      ? value.trim()
      : def;

  const pickRange = (
    value: unknown,
    min: number,
    max: number,
    def: number,
  ): number =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(max, Math.max(min, value))
      : def;

  return {
    skinColor: pickHex(raw.skinColor, fallback.skinColor),
    hairColor: pickHex(raw.hairColor, fallback.hairColor),
    hairStyle:
      typeof raw.hairStyle === 'string' &&
      VALID_AVATAR_HAIR_STYLES.includes(raw.hairStyle as AvatarHairStyle)
        ? (raw.hairStyle as AvatarHairStyle)
        : fallback.hairStyle,
    faceShape:
      typeof raw.faceShape === 'string' &&
      VALID_AVATAR_FACE_SHAPES.includes(raw.faceShape as AvatarFaceShape)
        ? (raw.faceShape as AvatarFaceShape)
        : fallback.faceShape,
    eyeStyle:
      typeof raw.eyeStyle === 'string' &&
      VALID_AVATAR_EYE_STYLES.includes(raw.eyeStyle as AvatarEyeStyle)
        ? (raw.eyeStyle as AvatarEyeStyle)
        : fallback.eyeStyle,
    eyeScale: pickRange(raw.eyeScale, 0.7, 1.4, fallback.eyeScale),
    eyeSpacing: pickRange(raw.eyeSpacing, 0.7, 1.4, fallback.eyeSpacing),
    noseStyle:
      typeof raw.noseStyle === 'string' &&
      VALID_AVATAR_NOSE_STYLES.includes(raw.noseStyle as AvatarNoseStyle)
        ? (raw.noseStyle as AvatarNoseStyle)
        : fallback.noseStyle,
    mouthStyle:
      typeof raw.mouthStyle === 'string' &&
      VALID_AVATAR_MOUTH_STYLES.includes(raw.mouthStyle as AvatarMouthStyle)
        ? (raw.mouthStyle as AvatarMouthStyle)
        : fallback.mouthStyle,
    cheekBlush:
      typeof raw.cheekBlush === 'boolean'
        ? raw.cheekBlush
        : fallback.cheekBlush,
    hasGlasses:
      typeof raw.hasGlasses === 'boolean'
        ? raw.hasGlasses
        : fallback.hasGlasses,
    glassesColor: pickHex(raw.glassesColor, fallback.glassesColor),
  };
}

function cloneDefaultStudents(): StudentProfile[] {
  return DEFAULT_STUDENTS.map((student) => ({
    ...student,
    pin: DEFAULT_STUDENT_PINS[student.id],
    coins: DEFAULT_STARTING_COINS,
    ownedItemIds: [...DEFAULT_OWNED_ITEM_IDS],
    equipment: createDefaultEquipment(student.hat),
    avatarTraits: getDefaultAvatarTraits(student.id),
  }));
}

function normalizeStudentsList(raw: unknown): StudentProfile[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }

  const byId = new Map<StudentId, StudentProfile>();
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = item.id;
    if (typeof id !== 'string' || !STUDENT_IDS.includes(id as StudentId)) {
      continue;
    }
    const studentId = id as StudentId;

    const fallback = DEFAULT_STUDENTS.find((s) => s.id === studentId)!;
    const name =
      typeof item.name === 'string' && item.name.trim().length > 0
        ? item.name.trim()
        : fallback.name;
    const shirtColor =
      typeof item.shirtColor === 'string' && item.shirtColor.trim().length > 0
        ? item.shirtColor.trim()
        : fallback.shirtColor;
    const photoDataUrl =
      item.photoDataUrl === null || item.photoDataUrl === undefined
        ? null
        : isSafeImageDataUrl(item.photoDataUrl)
          ? item.photoDataUrl
          : null;
    const hat =
      typeof item.hat === 'string' &&
      VALID_STUDENT_HATS.includes(item.hat as StudentHat)
        ? (item.hat as StudentHat)
        : undefined;
    const pin =
      typeof item.pin === 'string' && PIN_REGEX.test(item.pin.trim())
        ? item.pin.trim()
        : DEFAULT_STUDENT_PINS[studentId];
    const coins =
      typeof item.coins === 'number' &&
      Number.isFinite(item.coins) &&
      item.coins >= 0
        ? Math.floor(item.coins)
        : DEFAULT_STARTING_COINS;
    const ownedItemIds = normalizeOwnedItemIds(item.ownedItemIds);
    const equipment = normalizeEquipment(item.equipment, hat);
    const avatarTraits = normalizeAvatarTraits(item.avatarTraits, studentId);
    const statusMessage =
      typeof item.statusMessage === 'string' && item.statusMessage.trim().length > 0
        ? item.statusMessage.trim().slice(0, 24)
        : undefined;
    const todayMood =
      typeof item.todayMood === 'string' && item.todayMood.trim().length > 0
        ? item.todayMood.trim().slice(0, 16)
        : undefined;

    byId.set(studentId, {
      id: studentId,
      name,
      photoDataUrl,
      shirtColor,
      ...(hat !== undefined ? { hat } : {}),
      pin,
      coins,
      ownedItemIds,
      equipment,
      avatarTraits,
      ...(statusMessage !== undefined ? { statusMessage } : {}),
      ...(todayMood !== undefined ? { todayMood } : {}),
    });
  }

  return DEFAULT_STUDENTS.map((fallback) => {
    const saved = byId.get(fallback.id);
    if (saved) {
      return {
        ...saved,
        pin:
          typeof saved.pin === 'string' && PIN_REGEX.test(saved.pin)
            ? saved.pin
            : DEFAULT_STUDENT_PINS[fallback.id],
        ownedItemIds: saved.ownedItemIds
          ? [...saved.ownedItemIds]
          : [...DEFAULT_OWNED_ITEM_IDS],
        equipment: saved.equipment
          ? { ...saved.equipment }
          : createDefaultEquipment(saved.hat),
        avatarTraits: saved.avatarTraits
          ? { ...saved.avatarTraits }
          : getDefaultAvatarTraits(fallback.id),
      };
    }
    return {
      ...fallback,
      pin: DEFAULT_STUDENT_PINS[fallback.id],
      coins: DEFAULT_STARTING_COINS,
      ownedItemIds: [...DEFAULT_OWNED_ITEM_IDS],
      equipment: createDefaultEquipment(fallback.hat),
      avatarTraits: getDefaultAvatarTraits(fallback.id),
    };
  });
}

function cloneQuizSets(sets: QuizSet[]): QuizSet[] {
  return sets.map((set) => ({
    ...set,
    questions: set.questions.map((q) => ({
      ...q,
      options: [...q.options],
    })),
  }));
}

/**
 * 저장된 학생 프로필 목록을 불러온다.
 * 데이터가 없거나 손상된 경우 기본 3명(민수, 서연, 지호)으로 안전하게 복원한다.
 */
export function loadStudents(): StudentProfile[] {
  const storage = getSafeStorage();
  if (!storage) {
    return cloneDefaultStudents();
  }

  try {
    const raw = storage.getItem(STUDENTS_STORAGE_KEY);
    if (!raw) {
      return cloneDefaultStudents();
    }

    const parsed: unknown = JSON.parse(raw);
    return normalizeStudentsList(parsed) ?? cloneDefaultStudents();
  } catch {
    return cloneDefaultStudents();
  }
}

/**
 * 학생 프로필 목록을 브라우저 localStorage에 저장한다.
 */
export function saveStudents(students: StudentProfile[]): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    storage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(students));
  } catch (error) {
    console.warn('학생 프로필을 저장하지 못했습니다(저장 공간 부족 또는 권한 제한).', error);
  }
}

/**
 * 단일 문제 항목의 구조를 검증하고 정규화된 QuestionItem을 반환한다.
 */
function validateAndNormalizeQuestion(
  raw: unknown,
  index: number,
): QuestionItem {
  const label = `${index + 1}번 문제`;

  if (!isPlainObject(raw)) {
    throw new Error(`${label}의 형식이 올바르지 않습니다.`);
  }

  const type = raw.type;
  if (
    typeof type !== 'string' ||
    !VALID_QUESTION_TYPES.includes(type as QuestionType)
  ) {
    throw new Error(
      `${label}의 유형이 올바르지 않습니다(ox, multiple, image, number 중 하나여야 합니다).`,
    );
  }
  const questionType = type as QuestionType;

  if (typeof raw.prompt !== 'string' || raw.prompt.trim().length === 0) {
    throw new Error(`${label}의 문제 내용이 비어 있습니다.`);
  }
  const prompt = raw.prompt.trim();

  let imageDataUrl: string | null | undefined;
  if (raw.imageDataUrl === undefined) {
    imageDataUrl = undefined;
  } else if (raw.imageDataUrl === null || raw.imageDataUrl === '') {
    imageDataUrl = null;
  } else if (isSafeImageDataUrl(raw.imageDataUrl)) {
    imageDataUrl = raw.imageDataUrl;
  } else {
    throw new Error(`${label}의 이미지 데이터 형식이 올바르지 않습니다.`);
  }

  if (!Array.isArray(raw.options)) {
    throw new Error(`${label}의 보기(options)는 배열이어야 합니다.`);
  }
  if (!raw.options.every((opt) => typeof opt === 'string')) {
    throw new Error(`${label}의 보기 항목은 모두 문자열이어야 합니다.`);
  }
  const options = raw.options.map((opt) => opt.trim());

  if (
    typeof raw.correctAnswer !== 'string' ||
    raw.correctAnswer.trim().length === 0
  ) {
    throw new Error(`${label}의 정답이 비어 있습니다.`);
  }
  const correctAnswer = raw.correctAnswer.trim();

  if (questionType === 'ox') {
    if (correctAnswer !== 'O' && correctAnswer !== 'X') {
      throw new Error(`${label}(OX 유형)의 정답은 'O' 또는 'X'여야 합니다.`);
    }
  } else if (questionType === 'multiple' || questionType === 'image') {
    if (options.length < 2 || options.length > 4) {
      throw new Error(
        `${label}(객관식/그림 유형)의 보기는 2개 이상 4개 이하여야 합니다.`,
      );
    }
    const answerIndex = Number(correctAnswer);
    if (
      !Number.isInteger(answerIndex) ||
      answerIndex < 0 ||
      answerIndex >= options.length
    ) {
      throw new Error(
        `${label}의 정답 인덱스('${correctAnswer}')가 보기 범위를 벗어났습니다.`,
      );
    }
  } else if (questionType === 'number') {
    if (Number.isNaN(Number(correctAnswer))) {
      throw new Error(`${label}(숫자 유형)의 정답은 숫자 형식이어야 합니다.`);
    }
  }

  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim()
      : `q-${Date.now()}-${index + 1}`;

  return {
    id,
    type: questionType,
    prompt,
    ...(imageDataUrl !== undefined ? { imageDataUrl } : {}),
    options: questionType === 'ox' && options.length === 0 ? ['O', 'X'] : options,
    correctAnswer,
  };
}

/**
 * QuizSet 객체 구조를 검증하고 정규화된 QuizSet을 반환한다.
 */
function validateAndNormalizeQuizSet(raw: unknown): QuizSet {
  if (!isPlainObject(raw)) {
    throw new Error('퀴즈 세트 JSON은 객체 형식이어야 합니다.');
  }

  if (typeof raw.title !== 'string' || raw.title.trim().length === 0) {
    throw new Error('퀴즈 세트의 제목(title)이 비어 있거나 올바르지 않습니다.');
  }

  if (typeof raw.subject !== 'string' || raw.subject.trim().length === 0) {
    throw new Error('퀴즈 세트의 과목(subject) 정보가 올바르지 않습니다.');
  }

  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    throw new Error('문제가 1개 이상 포함된 퀴즈 세트만 가져올 수 있습니다.');
  }

  const questions = raw.questions.map((item, idx) =>
    validateAndNormalizeQuestion(item, idx),
  );

  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim()
      : `quiz-${Date.now()}`;

  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : Date.now();

  return {
    id,
    title: raw.title.trim(),
    subject: raw.subject.trim(),
    questions,
    updatedAt,
  };
}

/**
 * 저장된 퀴즈 세트 목록을 불러온다.
 * 저장된 데이터가 없거나 유효하지 않으면 defaultSets의 복사본을 반환한다.
 */
export function loadQuizSets(defaultSets: QuizSet[]): QuizSet[] {
  const storage = getSafeStorage();
  if (!storage) {
    return cloneQuizSets(defaultSets);
  }

  try {
    const raw = storage.getItem(QUIZ_SETS_STORAGE_KEY);
    if (!raw) {
      return cloneQuizSets(defaultSets);
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return cloneQuizSets(defaultSets);
    }

    const validSets: QuizSet[] = [];
    for (const item of parsed) {
      try {
        validSets.push(validateAndNormalizeQuizSet(item));
      } catch {
        // 손상된 개별 세트는 건너뛰고 정상 세트만 복원한다.
      }
    }

    if (validSets.length === 0) {
      return cloneQuizSets(defaultSets);
    }

    // 기존 저장 세트를 보존하면서 신규 1학년 2학기 수학 기본 세트('g1s2-') 누락분만 자동 합류시킨다.
    const existingIds = new Set(validSets.map((set) => set.id));
    const missingG1s2Sets = cloneQuizSets(
      defaultSets.filter(
        (set) => set.id.startsWith('g1s2-') && !existingIds.has(set.id),
      ),
    );

    return missingG1s2Sets.length > 0
      ? [...validSets, ...missingG1s2Sets]
      : validSets;
  } catch {
    return cloneQuizSets(defaultSets);
  }
}

/**
 * 퀴즈 세트 목록을 브라우저 localStorage에 저장한다.
 */
export function saveQuizSets(sets: QuizSet[]): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    storage.setItem(QUIZ_SETS_STORAGE_KEY, JSON.stringify(sets));
  } catch (error) {
    console.warn('퀴즈 세트를 저장하지 못했습니다(저장 공간 부족 또는 권한 제한).', error);
  }
}

/**
 * 단일 퀴즈 세트를 공유·백업용 JSON 문자열로 직렬화한다.
 */
export function exportQuizSetJson(set: QuizSet): string {
  return JSON.stringify(set, null, 2);
}

/**
 * JSON 문자열을 파싱하고 구조를 검증하여 QuizSet으로 반환한다.
 * 잘못된 JSON이거나 스키마가 일치하지 않으면 한국어 Error를 throw한다.
 */
export function importQuizSetJson(jsonText: string): QuizSet {
  if (typeof jsonText !== 'string' || jsonText.trim().length === 0) {
    throw new Error('가져올 퀴즈 JSON 내용이 비어 있습니다.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('올바른 JSON 형식이 아닙니다. 파일 내용을 다시 확인해 주세요.');
  }

  return validateAndNormalizeQuizSet(parsed);
}

/**
 * 교실 고정 방 코드(4자리 숫자)를 불러온다.
 */
export function loadFixedRoomCode(): string | null {
  const storage = getSafeStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(FIXED_ROOM_CODE_STORAGE_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    return ROOM_CODE_REGEX.test(trimmed) ? trimmed : null;
  } catch {
    return null;
  }
}

/**
 * 교실 고정 방 코드(4자리 숫자)를 저장하거나 해제(null/빈 값)한다.
 */
export function saveFixedRoomCode(code: string | null): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    if (code === null || code.trim().length === 0) {
      storage.removeItem(FIXED_ROOM_CODE_STORAGE_KEY);
      return;
    }
    const trimmed = code.trim();
    if (!ROOM_CODE_REGEX.test(trimmed)) {
      return;
    }
    storage.setItem(FIXED_ROOM_CODE_STORAGE_KEY, trimmed);
  } catch (error) {
    console.warn('고정 방 코드를 저장하지 못했습니다.', error);
  }
}

/**
 * 학생 태블릿의 마지막 접속 세션(방 코드 + 학생 ID)을 불러온다.
 */
export function loadLastStudentSession(): {
  roomCode: string;
  studentId: StudentId;
} | null {
  const storage = getSafeStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(LAST_STUDENT_SESSION_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;

    const roomCode =
      typeof parsed.roomCode === 'string' ? parsed.roomCode.trim() : '';
    const studentId = parsed.studentId;

    if (
      !ROOM_CODE_REGEX.test(roomCode) ||
      typeof studentId !== 'string' ||
      !STUDENT_IDS.includes(studentId as StudentId)
    ) {
      return null;
    }

    return {
      roomCode,
      studentId: studentId as StudentId,
    };
  } catch {
    return null;
  }
}

/**
 * 학생 태블릿의 마지막 접속 세션을 저장하거나 초기화(null)한다.
 */
export function saveLastStudentSession(
  session: { roomCode: string; studentId: StudentId } | null,
): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    if (session === null) {
      storage.removeItem(LAST_STUDENT_SESSION_STORAGE_KEY);
      return;
    }

    const roomCode = session.roomCode.trim();
    if (
      !ROOM_CODE_REGEX.test(roomCode) ||
      !STUDENT_IDS.includes(session.studentId)
    ) {
      return;
    }

    storage.setItem(
      LAST_STUDENT_SESSION_STORAGE_KEY,
      JSON.stringify({ roomCode, studentId: session.studentId }),
    );
  } catch (error) {
    console.warn('학생 세션 정보를 저장하지 못했습니다.', error);
  }
}

function normalizePlayHistoryEntry(raw: unknown): PlayHistoryEntry | null {
  if (!isPlainObject(raw)) return null;

  if (
    typeof raw.id !== 'string' ||
    raw.id.trim().length === 0 ||
    typeof raw.playedAt !== 'number' ||
    !Number.isFinite(raw.playedAt) ||
    typeof raw.gameType !== 'string' ||
    !VALID_GAME_TYPES.includes(raw.gameType as GameType) ||
    typeof raw.quizTitle !== 'string' ||
    typeof raw.teamScore !== 'number' ||
    !Number.isFinite(raw.teamScore) ||
    !isPlainObject(raw.studentScores) ||
    !isPlainObject(raw.studentNames)
  ) {
    return null;
  }

  const studentScores: Record<StudentId, number> = {
    s1:
      typeof raw.studentScores.s1 === 'number' &&
      Number.isFinite(raw.studentScores.s1)
        ? raw.studentScores.s1
        : 0,
    s2:
      typeof raw.studentScores.s2 === 'number' &&
      Number.isFinite(raw.studentScores.s2)
        ? raw.studentScores.s2
        : 0,
    s3:
      typeof raw.studentScores.s3 === 'number' &&
      Number.isFinite(raw.studentScores.s3)
        ? raw.studentScores.s3
        : 0,
  };

  const studentNames: Record<StudentId, string> = {
    s1:
      typeof raw.studentNames.s1 === 'string' &&
      raw.studentNames.s1.trim().length > 0
        ? raw.studentNames.s1.trim()
        : '민수',
    s2:
      typeof raw.studentNames.s2 === 'string' &&
      raw.studentNames.s2.trim().length > 0
        ? raw.studentNames.s2.trim()
        : '서연',
    s3:
      typeof raw.studentNames.s3 === 'string' &&
      raw.studentNames.s3.trim().length > 0
        ? raw.studentNames.s3.trim()
        : '지호',
  };

  const mistakes: Array<{ prompt: string; wrongCount: number }> = [];
  if (Array.isArray(raw.mistakes)) {
    for (const item of raw.mistakes) {
      if (
        isPlainObject(item) &&
        typeof item.prompt === 'string' &&
        typeof item.wrongCount === 'number' &&
        Number.isFinite(item.wrongCount) &&
        item.wrongCount >= 0
      ) {
        mistakes.push({
          prompt: item.prompt,
          wrongCount: Math.floor(item.wrongCount),
        });
      }
    }
  }

  return {
    id: raw.id.trim(),
    playedAt: raw.playedAt,
    gameType: raw.gameType as GameType,
    quizTitle: raw.quizTitle,
    teamScore: raw.teamScore,
    studentScores,
    studentNames,
    mistakes,
  };
}

/**
 * 저장된 플레이 기록을 최신순(최대 30건)으로 불러온다.
 */
export function loadPlayHistory(): PlayHistoryEntry[] {
  const storage = getSafeStorage();
  if (!storage) return [];

  try {
    const raw = storage.getItem(PLAY_HISTORY_STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const entries: PlayHistoryEntry[] = [];
    for (const item of parsed) {
      const normalized = normalizePlayHistoryEntry(item);
      if (normalized) {
        entries.push(normalized);
      }
    }

    return entries
      .sort((a, b) => b.playedAt - a.playedAt)
      .slice(0, MAX_PLAY_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

/**
 * 새 플레이 기록을 추가하고 최신순 최대 30건을 유지해 저장한 뒤 전체 목록을 반환한다.
 */
export function appendPlayHistory(entry: PlayHistoryEntry): PlayHistoryEntry[] {
  const normalized = normalizePlayHistoryEntry(entry);
  const current = loadPlayHistory();
  if (!normalized) {
    return current;
  }

  const next = [
    normalized,
    ...current.filter((item) => item.id !== normalized.id),
  ]
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, MAX_PLAY_HISTORY_ENTRIES);

  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(PLAY_HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      console.warn('플레이 기록을 저장하지 못했습니다.', error);
    }
  }

  return next;
}

/**
 * 학급 칭찬 별 현황을 불러온다(기본 { count: 0, goal: 20 }).
 */
export function loadPraiseStars(): { count: number; goal: number } {
  const storage = getSafeStorage();
  if (!storage) {
    return { ...DEFAULT_PRAISE_STARS };
  }

  try {
    const raw = storage.getItem(PRAISE_STARS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_PRAISE_STARS };
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return { ...DEFAULT_PRAISE_STARS };
    }

    const count =
      typeof parsed.count === 'number' &&
      Number.isFinite(parsed.count) &&
      parsed.count >= 0
        ? Math.floor(parsed.count)
        : DEFAULT_PRAISE_STARS.count;

    const goal =
      typeof parsed.goal === 'number' &&
      Number.isFinite(parsed.goal) &&
      parsed.goal >= 1
        ? Math.floor(parsed.goal)
        : DEFAULT_PRAISE_STARS.goal;

    return { count, goal };
  } catch {
    return { ...DEFAULT_PRAISE_STARS };
  }
}

/**
 * 학급 칭찬 별 현황을 저장한다.
 */
export function savePraiseStars(data: { count: number; goal: number }): void {
  const storage = getSafeStorage();
  if (!storage) return;

  const safeCount =
    Number.isFinite(data.count) && data.count >= 0 ? Math.floor(data.count) : 0;
  const safeGoal =
    Number.isFinite(data.goal) && data.goal >= 1
      ? Math.floor(data.goal)
      : DEFAULT_PRAISE_STARS.goal;

  try {
    storage.setItem(
      PRAISE_STARS_STORAGE_KEY,
      JSON.stringify({ count: safeCount, goal: safeGoal }),
    );
  } catch (error) {
    console.warn('칭찬 별 현황을 저장하지 못했습니다.', error);
  }
}

/**
 * 텍스트 일괄 입력(줄바꿈으로 문항 구분, 탭 또는 파이프로 컬럼 구분)을 파싱해
 * 유효한 QuestionItem 목록과 줄별 한국어 에러 메시지를 반환한다.
 */
export function parseBulkQuestionsText(rawText: string): {
  questions: QuestionItem[];
  errors: string[];
} {
  const questions: QuestionItem[] = [];
  const errors: string[] = [];

  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return { questions, errors };
  }

  const lines = rawText.split(/\r?\n/);
  const baseTimestamp = Date.now();

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const trimmedLine = lines[i].trim();

    if (trimmedLine.length === 0 || trimmedLine.startsWith('#')) {
      continue;
    }

    const delimiter = trimmedLine.includes('\t') ? '\t' : '|';
    const cols = trimmedLine.split(delimiter).map((col) => col.trim());
    const typeToken = (cols[0] ?? '').toLowerCase();

    if (typeToken === 'ox' || typeToken === 'o/x') {
      if (cols.length < 3) {
        errors.push(
          `${lineNo}번째 줄: OX 문항은 'OX | 문제내용 | O(또는 X)' 형식으로 입력해 주세요.`,
        );
        continue;
      }

      const prompt = cols[1];
      const answer = cols[2].toUpperCase();

      if (!prompt) {
        errors.push(`${lineNo}번째 줄: 문제 내용이 비어 있습니다.`);
        continue;
      }
      if (answer !== 'O' && answer !== 'X') {
        errors.push(
          `${lineNo}번째 줄: OX 문항의 정답은 'O' 또는 'X'여야 합니다.`,
        );
        continue;
      }

      questions.push({
        id: `bulk-${baseTimestamp}-${lineNo}`,
        type: 'ox',
        prompt,
        options: ['O', 'X'],
        correctAnswer: answer,
      });
      continue;
    }

    if (typeToken === '객관식' || typeToken === 'multiple') {
      if (cols.length < 4) {
        errors.push(
          `${lineNo}번째 줄: 객관식 문항은 '객관식 | 문제내용 | 보기1, 보기2, ... | 정답번호(1~4)' 형식으로 입력해 주세요.`,
        );
        continue;
      }

      const prompt = cols[1];
      const options = cols[2]
        .split(',')
        .map((opt) => opt.trim())
        .filter((opt) => opt.length > 0);
      const answerNum = Number(cols[3]);

      if (!prompt) {
        errors.push(`${lineNo}번째 줄: 문제 내용이 비어 있습니다.`);
        continue;
      }
      if (options.length < 2 || options.length > 4) {
        errors.push(
          `${lineNo}번째 줄: 객관식 보기는 쉼표(,)로 구분해 2개 이상 4개 이하로 입력해 주세요.`,
        );
        continue;
      }
      if (
        !Number.isInteger(answerNum) ||
        answerNum < 1 ||
        answerNum > options.length
      ) {
        errors.push(
          `${lineNo}번째 줄: 정답 번호는 1부터 ${options.length} 사이의 숫자여야 합니다.`,
        );
        continue;
      }

      questions.push({
        id: `bulk-${baseTimestamp}-${lineNo}`,
        type: 'multiple',
        prompt,
        options,
        correctAnswer: String(answerNum - 1),
      });
      continue;
    }

    if (typeToken === '숫자' || typeToken === 'number') {
      if (cols.length < 3) {
        errors.push(
          `${lineNo}번째 줄: 숫자 문항은 '숫자 | 문제내용 | 정답숫자' 형식으로 입력해 주세요.`,
        );
        continue;
      }

      const prompt = cols[1];
      const answer = cols[2];

      if (!prompt) {
        errors.push(`${lineNo}번째 줄: 문제 내용이 비어 있습니다.`);
        continue;
      }
      if (!answer || Number.isNaN(Number(answer))) {
        errors.push(
          `${lineNo}번째 줄: 숫자 문항의 정답('${answer}')이 올바른 숫자가 아닙니다.`,
        );
        continue;
      }

      questions.push({
        id: `bulk-${baseTimestamp}-${lineNo}`,
        type: 'number',
        prompt,
        options: [],
        correctAnswer: answer,
      });
      continue;
    }

    errors.push(
      `${lineNo}번째 줄: 지원하지 않는 문항 유형('${cols[0]}')입니다. OX, 객관식, 숫자 중 하나를 입력해 주세요.`,
    );
  }

  return { questions, errors };
}

export type SoloGameId =
  | 'runner'
  | 'whack'
  | 'catch'
  | 'stack'
  | 'memory'
  | 'meteor'
  | 'bumper'
  | 'slide'
  | 'claw'
  | 'coaster'
  | 'mole'
  | 'fruit'
  | 'froggy';

const SOLO_HIGH_SCORES_STORAGE_KEY = 'classplay.soloHighScores.v1';
const SOLO_GAME_IDS: readonly SoloGameId[] = [
  'runner',
  'whack',
  'catch',
  'stack',
  'memory',
  'meteor',
  'bumper',
  'slide',
  'claw',
  'coaster',
  'mole',
  'fruit',
  'froggy',
];

function createDefaultSoloHighScores(): Record<SoloGameId, number> {
  return {
    runner: 0,
    whack: 0,
    catch: 0,
    stack: 0,
    memory: 0,
    meteor: 0,
    bumper: 0,
    slide: 0,
    claw: 0,
    coaster: 0,
    mole: 0,
    fruit: 0,
    froggy: 0,
  };
}

/**
 * 혼자 놀기 3D 오락실(/solo) 5종 게임의 최고 기록을 불러온다(기본 모두 0, 손상 방어).
 */
export function loadSoloHighScores(): Record<SoloGameId, number> {
  const defaults = createDefaultSoloHighScores();
  const storage = getSafeStorage();
  if (!storage) return defaults;

  try {
    const raw = storage.getItem(SOLO_HIGH_SCORES_STORAGE_KEY);
    if (!raw) return defaults;

    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return defaults;

    for (const id of SOLO_GAME_IDS) {
      const val = parsed[id];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        defaults[id] = Math.floor(val);
      }
    }

    return defaults;
  } catch {
    return defaults;
  }
}

/**
 * 혼자 놀기 3D 오락실 최고 기록을 기존 기록보다 클 때만 갱신 저장하고 전체 맵을 반환한다.
 */
export function saveSoloHighScore(
  gameId: SoloGameId,
  score: number,
): Record<SoloGameId, number> {
  const current = loadSoloHighScores();
  if (!SOLO_GAME_IDS.includes(gameId)) {
    return current;
  }

  const safeScore =
    typeof score === 'number' && Number.isFinite(score) && score >= 0
      ? Math.floor(score)
      : 0;

  if (safeScore <= current[gameId]) {
    return current;
  }

  const next: Record<SoloGameId, number> = {
    ...current,
    [gameId]: safeScore,
  };

  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(SOLO_HIGH_SCORES_STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      console.warn('혼자 놀기 최고 기록을 저장하지 못했습니다.', error);
    }
  }

  return next;
}

/**
 * 현재 탭/세션에 로그인된 학생 ID(s1 | s2 | s3)를 sessionStorage에서 불러온다.
 * 공용 태블릿에서 브라우저를 새로 열면 항상 로그인 화면부터 시작하도록 sessionStorage를 사용한다.
 */
export function loadLoggedInStudentId(): StudentId | null {
  const storage = getSafeSessionStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(LOGGED_IN_STUDENT_ID_STORAGE_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    return STUDENT_IDS.includes(trimmed as StudentId)
      ? (trimmed as StudentId)
      : null;
  } catch {
    return null;
  }
}

/**
 * 현재 탭/세션의 로그인 학생 ID를 sessionStorage에 저장하거나 로그아웃(null) 처리한다.
 */
export function saveLoggedInStudentId(id: StudentId | null): void {
  const storage = getSafeSessionStorage();
  if (!storage) return;

  try {
    if (id === null) {
      storage.removeItem(LOGGED_IN_STUDENT_ID_STORAGE_KEY);
      return;
    }
    if (!STUDENT_IDS.includes(id)) {
      return;
    }
    storage.setItem(LOGGED_IN_STUDENT_ID_STORAGE_KEY, id);
  } catch (error) {
    console.warn('로그인 학생 정보를 저장하지 못했습니다.', error);
  }
}

/**
 * 단일 학생의 진행도(코인·보유 아이템·장비·모자)만 서버(/api/roster)에 부분 업데이트(PATCH)한다.
 * 다른 학생의 이름·PIN·아바타·진행도를 절대 덮어쓰지 않는다.
 */
export async function patchStudentProgressToServer(
  student: Pick<
    StudentProfile,
    'id' | 'coins' | 'ownedItemIds' | 'equipment' | 'hat' | 'statusMessage' | 'todayMood'
  >,
): Promise<boolean> {
  if (typeof fetch !== 'function') {
    return false;
  }

  try {
    const response = await fetch(ROSTER_API_ENDPOINT, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        studentId: student.id,
        coins: student.coins,
        ownedItemIds: student.ownedItemIds,
        equipment: student.equipment,
        hat: student.hat,
        statusMessage: student.statusMessage,
        todayMood: student.todayMood,
      }),
    });

    if (!response.ok) {
      return false;
    }

    const data: unknown = await response.json();
    return isPlainObject(data) && data.ok === true;
  } catch {
    return false;
  }
}

/**
 * 학생 3명 로스터(이름·얼굴·아바타·PIN)를 서버(/api/roster)에 동기화한다.
 * 네트워크 오류나 로컬 개발 환경에서도 예외 없이 false를 반환한다.
 */
export async function syncRosterToServer(
  students: StudentProfile[],
): Promise<boolean> {
  if (typeof fetch !== 'function') {
    return false;
  }

  try {
    const response = await fetch(ROSTER_API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ students }),
    });

    if (!response.ok) {
      return false;
    }

    const data: unknown = await response.json();
    return isPlainObject(data) && data.ok === true;
  } catch {
    return false;
  }
}

/**
 * 서버(/api/roster)에 저장된 학생 3명 로스터를 불러와 유효성 보정 후 반환한다.
 * 서버에 없거나 네트워크 실패 시 null을 반환한다.
 */
export async function fetchRosterFromServer(): Promise<StudentProfile[] | null> {
  if (typeof fetch !== 'function') {
    return null;
  }

  try {
    const response = await fetch(ROSTER_API_ENDPOINT, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    const data: unknown = await response.json();
    if (
      !isPlainObject(data) ||
      data.ok !== true ||
      data.found !== true ||
      !Array.isArray(data.students)
    ) {
      return null;
    }

    return normalizeStudentsList(data.students);
  } catch {
    return null;
  }
}
