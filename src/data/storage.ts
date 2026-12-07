import type {
  QuestionItem,
  QuestionType,
  QuizSet,
  StudentId,
  StudentProfile,
} from '../domain/types';

/**
 * 로컬 저장소 계층
 * - 학생 얼굴 사진 등 민감한 초상권 데이터는 외부 서버로 전송하지 않고
 *   브라우저 localStorage에만 안전하게 보관한다.
 */

const STUDENTS_STORAGE_KEY = 'classplay.students.v1';
const QUIZ_SETS_STORAGE_KEY = 'classplay.quizSets.v1';

const STUDENT_IDS: readonly StudentId[] = ['s1', 's2', 's3'];
const VALID_QUESTION_TYPES: readonly QuestionType[] = [
  'ox',
  'multiple',
  'image',
  'number',
];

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

function cloneDefaultStudents(): StudentProfile[] {
  return DEFAULT_STUDENTS.map((student) => ({ ...student }));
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
    if (!Array.isArray(parsed)) {
      return cloneDefaultStudents();
    }

    const byId = new Map<StudentId, StudentProfile>();
    for (const item of parsed) {
      if (!isPlainObject(item)) continue;
      const id = item.id;
      if (typeof id !== 'string' || !STUDENT_IDS.includes(id as StudentId)) {
        continue;
      }

      const fallback = DEFAULT_STUDENTS.find((s) => s.id === id)!;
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

      byId.set(id as StudentId, {
        id: id as StudentId,
        name,
        photoDataUrl,
        shirtColor,
      });
    }

    return DEFAULT_STUDENTS.map((fallback) => {
      const saved = byId.get(fallback.id);
      return saved ? { ...saved } : { ...fallback };
    });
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

    return validSets;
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
