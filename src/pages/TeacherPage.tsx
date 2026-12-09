import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PRESET_QUIZ_BANK } from '../domain/presetBank';
import { DEFAULT_QUIZ_SETS } from '../domain/sampleQuizzes';
import { getStudentCoins } from '../domain/shopCatalog';
import type {
  GameType,
  ParametricAvatarTraits,
  PlayHistoryEntry,
  QuestionItem,
  QuestionType,
  QuizSet,
  StudentHat,
  StudentProfile,
} from '../domain/types';
import { compressQuestionImage } from '../data/imageUtils';
import {
  exportQuizSetJson,
  fetchRosterFromServer,
  importQuizSetJson,
  loadPlayHistory,
  parseBulkQuestionsText,
  syncRosterToServer,
} from '../data/storage';
import { deleteStudentGlbBlob } from '../data/glbStorage';
import {
  AvatarStudioModal,
  type AvatarStudioResult,
} from '../components/AvatarStudioModal';
import { FaceCropModal } from '../components/FaceCropModal';
import { CoinSvg } from '../components/ShopItemArt';
import { StudentAvatar } from '../components/StudentAvatar';

interface TeacherPageProps {
  students: StudentProfile[];
  quizSets: QuizSet[];
  onUpdateStudents: (next: StudentProfile[]) => void;
  onUpdateQuizSets: (next: QuizSet[]) => void;
  onNavigate: (path: string) => void;
  embedded?: boolean;
  onOpenHost?: () => void;
  onStartReviewQuizSet?: (quizSetId: string) => void;
}

type ActiveTab = 'students' | 'quizzes' | 'history';

const GAME_NAME_MAP: Record<GameType, string> = {
  'gold-quest': '황금 보물상자 쟁탈전',
  fishing: '황금 바다 낚시왕',
  'sky-jump': '하늘 계단 점프',
  'zep-ox': 'ZEP Quiz 운동장 달리기',
  cafe: '우리반 카페 서빙',
  'tower-defense': '협동 타워 디펜스',
  'red-light': '무궁화 꽃이 피었습니다',
  rocket: '우주 로켓 협동 탐험',
  board: '보물섬 얼굴 보드게임',
  cake: '얼굴 요리사 케이크 쌓기',
  jump: '통통 점프 정답 잡기',
};

function formatPlayedAt(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}.${m}.${day} ${hh}:${mm}`;
}

const HAT_OPTIONS: { value: StudentHat; label: string }[] = [
  { value: 'none', label: '없음' },
  { value: 'crown', label: '왕관' },
  { value: 'cat', label: '고양이 귀' },
  { value: 'glasses', label: '안경' },
  { value: 'wizard', label: '마법사' },
  { value: 'ribbon', label: '리본' },
];

const QUESTION_TYPE_OPTIONS: { value: QuestionType; label: string }[] = [
  { value: 'ox', label: 'O / X' },
  { value: 'multiple', label: '객관식' },
  { value: 'image', label: '그림 첨부' },
  { value: 'number', label: '숫자 패드' },
];

function createEmptyQuestion(index: number): QuestionItem {
  return {
    id: `q-${Date.now()}-${index}`,
    type: 'multiple',
    prompt: '새 문제를 입력해 주세요.',
    options: ['보기 1', '보기 2', '보기 3', '보기 4'],
    correctAnswer: '0',
  };
}

/**
 * 선생님 준비실 (/teacher)
 * - 탭 1: 우리반 3명 얼굴 및 이름 관리
 * - 탭 2: 문제 세트 편집기 (4가지 문제 유형 + 그림 첨부 + JSON 내보내기/불러오기)
 */
export function TeacherPage({
  students,
  quizSets,
  onUpdateStudents,
  onUpdateQuizSets,
  onNavigate,
  embedded = false,
  onOpenHost,
  onStartReviewQuizSet,
}: TeacherPageProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('students');
  const [selectedSetId, setSelectedSetId] = useState<string>(
    () => quizSets[0]?.id ?? '',
  );
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(
    () => quizSets[0]?.questions[0]?.id ?? '',
  );
  const [statusMessage, setStatusMessage] = useState<string>('자동 저장됨');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cropDraft, setCropDraft] = useState<{
    studentId: StudentProfile['id'];
    imageDataUrl: string | null;
  } | null>(null);
  const [studioStudentId, setStudioStudentId] = useState<StudentProfile['id'] | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState<boolean>(false);
  const [bulkText, setBulkText] = useState<string>('');
  const [presetModalOpen, setPresetModalOpen] = useState<boolean>(false);
  const [playHistory, setPlayHistory] = useState<PlayHistoryEntry[]>(() =>
    loadPlayHistory(),
  );
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'done' | 'error'>('idle');
  const [syncMessage, setSyncMessage] = useState<string>(
    '선생님 PC의 이름·비밀번호·3D 아바타를 아이들 태블릿 서버에 동기화합니다.',
  );
  const autoSyncedStudentsRef = useRef<boolean>(false);

  // 탭 1(우리반 3명 관리) 진입 시 서버의 최신 학생 코인·아바타를 먼저 불러와 동기화
  useEffect(() => {
    if (activeTab !== 'students' || autoSyncedStudentsRef.current) return;
    autoSyncedStudentsRef.current = true;
    setSyncState('syncing');
    void fetchRosterFromServer().then((remote) => {
      if (remote && remote.length === students.length) {
        onUpdateStudents(remote);
        setSyncState('done');
        setSyncMessage('서버에서 최신 학생 코인과 3D 아바타를 불러왔습니다.');
        return;
      }
      void syncRosterToServer(students).then((ok) => {
        if (ok) {
          setSyncState('done');
          setSyncMessage('서버와 자동 동기화됨 · 아이들 태블릿에 최신 비밀번호와 3D 아바타가 적용 중입니다.');
        } else {
          setSyncState('idle');
          setSyncMessage('이 기기에 자동 저장됨 · 배포 환경에서는 "태블릿에 즉시 동기화"를 눌러 서버에 반영할 수 있어요.');
        }
      });
    });
  }, [activeTab, students, onUpdateStudents]);

  const handleManualSyncRoster = async () => {
    setSyncState('syncing');
    setSyncMessage('아이들 태블릿 서버로 전송하는 중...');
    const ok = await syncRosterToServer(students);
    if (ok) {
      setSyncState('done');
      setSyncMessage('동기화 완료! 이제 아이들 태블릿에서 새로고침하면 바로 적용됩니다');
      markSaved('태블릿 서버 동기화가 완료되었습니다.');
    } else {
      setSyncState('error');
      setSyncMessage('서버 동기화에 실패했어요. 인터넷 연결을 확인한 뒤 다시 눌러 주세요.');
    }
  };

  const bulkPreview = useMemo(() => parseBulkQuestionsText(bulkText), [bulkText]);

  // 전체 수업 기록의 오답을 문항 prompt 기준으로 합산·정렬하고 복습 가능한 실제 문항 추출
  const mistakeReport = useMemo(() => {
    const countByPrompt = new Map<string, { prompt: string; wrongCount: number }>();

    for (const entry of playHistory) {
      for (const m of entry.mistakes) {
        const key = m.prompt.trim();
        if (!key || m.wrongCount <= 0) continue;
        const prev = countByPrompt.get(key);
        if (prev) {
          prev.wrongCount += m.wrongCount;
        } else {
          countByPrompt.set(key, { prompt: m.prompt, wrongCount: m.wrongCount });
        }
      }
    }

    const sortedAll = Array.from(countByPrompt.values()).sort(
      (a, b) => b.wrongCount - a.wrongCount,
    );
    const topFive = sortedAll.slice(0, 5);

    // 현재 보유 세트 -> 기본 샘플 세트 -> 프리셋 문제 은행 순서로 문항 원본 매칭
    const questionByPrompt = new Map<string, QuestionItem>();
    const allSources: readonly QuizSet[] = [
      ...quizSets.filter((s) => s.id !== 'quiz-mistake-review'),
      ...DEFAULT_QUIZ_SETS,
      ...PRESET_QUIZ_BANK,
    ];
    for (const set of allSources) {
      for (const q of set.questions) {
        const key = q.prompt.trim();
        if (key && !questionByPrompt.has(key)) {
          questionByPrompt.set(key, q);
        }
      }
    }

    const reviewQuestions: QuestionItem[] = [];
    const seenPrompts = new Set<string>();
    for (const item of sortedAll) {
      if (reviewQuestions.length >= 10) break;
      const key = item.prompt.trim();
      if (seenPrompts.has(key)) continue;
      const matched = questionByPrompt.get(key);
      if (matched) {
        seenPrompts.add(key);
        reviewQuestions.push({
          ...matched,
          id: `review-q-${reviewQuestions.length + 1}`,
          options: [...matched.options],
        });
      }
    }

    return {
      topFive,
      totalUniqueMistakes: sortedAll.length,
      reviewQuestions,
    };
  }, [playHistory, quizSets]);

  const handleOpenMistakeReviewGame = () => {
    if (mistakeReport.reviewQuestions.length === 0) return;
    const REVIEW_SET_ID = 'quiz-mistake-review';
    const reviewQuizSet: QuizSet = {
      id: REVIEW_SET_ID,
      title: '우리반 오답 쏙쏙 복습',
      subject: '오답 복습',
      questions: mistakeReport.reviewQuestions,
      updatedAt: Date.now(),
    };

    const exists = quizSets.some((s) => s.id === REVIEW_SET_ID);
    const nextQuizSets = exists
      ? quizSets.map((s) => (s.id === REVIEW_SET_ID ? reviewQuizSet : s))
      : [reviewQuizSet, ...quizSets];

    onUpdateQuizSets(nextQuizSets);
    setSelectedSetId(REVIEW_SET_ID);
    setSelectedQuestionId(reviewQuizSet.questions[0]?.id ?? '');
    markSaved(`오답 복습 세트(${reviewQuizSet.questions.length}문항)를 준비했습니다.`);

    if (onStartReviewQuizSet) {
      onStartReviewQuizSet(REVIEW_SET_ID);
    } else if (onOpenHost) {
      onOpenHost();
    } else {
      onNavigate('/host');
    }
  };

  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const activeSet =
    quizSets.find((s) => s.id === selectedSetId) ?? quizSets[0] ?? null;
  const activeQuestion =
    activeSet?.questions.find((q) => q.id === selectedQuestionId) ??
    activeSet?.questions[0] ??
    null;

  const markSaved = (msg = '변경 사항이 자동 저장되었습니다.') => {
    setErrorMessage(null);
    setStatusMessage(msg);
  };

  // ======================== 학생 얼굴 관리 핸들러 ========================
  const handleStudentNameChange = (id: StudentProfile['id'], name: string) => {
    const next = students.map((s) => (s.id === id ? { ...s, name } : s));
    onUpdateStudents(next);
    markSaved('학생 이름이 자동 저장되었습니다.');
  };

  const handleStudentPinChange = (id: StudentProfile['id'], rawPin: string) => {
    const cleaned = rawPin.replace(/\D/g, '').slice(0, 4);
    const next = students.map((s) => (s.id === id ? { ...s, pin: cleaned } : s));
    onUpdateStudents(next);
    markSaved('로그인 비밀번호가 자동 저장되었습니다.');
  };

  const handleOpenManual3D = (id: StudentProfile['id']) => {
    setCropDraft({
      studentId: id,
      imageDataUrl: null,
    });
  };

  const handleConfirmTraits = (traits: ParametricAvatarTraits) => {
    if (!cropDraft) return;
    const next = students.map((s) =>
      s.id === cropDraft.studentId
        ? { ...s, avatarTraits: traits, photoDataUrl: null }
        : s,
    );
    onUpdateStudents(next);
    setCropDraft(null);
    markSaved('3D Mii 아바타가 저장되었습니다(원본 사진은 저장되지 않습니다).');
  };

  const handleClearFace = (id: StudentProfile['id']) => {
    const target = students.find((s) => s.id === id);
    if (target?.glbUrl) {
      void deleteStudentGlbBlob(target.glbUrl);
    }
    const next = students.map((s) =>
      s.id === id
        ? {
            ...s,
            photoDataUrl: null,
            avatarTraits: undefined,
            avatarMode: 'procedural' as const,
            glbUrl: undefined,
            thumbnailUrl: undefined,
          }
        : s,
    );
    onUpdateStudents(next);
    markSaved('기본 3D 캐릭터로 초기화되었습니다.');
  };

  const handleConfirmStudioAvatar = (
    studentId: StudentProfile['id'],
    result: AvatarStudioResult,
  ) => {
    const next = students.map((s) =>
      s.id === studentId
        ? {
            ...s,
            photoDataUrl: null,
            avatarMode: result.avatarMode,
            glbUrl: result.glbUrl,
            thumbnailUrl: result.thumbnailUrl,
            avatarTraits: result.avatarTraits ?? s.avatarTraits,
          }
        : s,
    );
    onUpdateStudents(next);
    setStudioStudentId(null);
    markSaved(
      result.avatarMode === 'glb'
        ? '커스텀 3D 아바타(.glb)가 저장되었습니다.'
        : '사진 기반 3D 아바타가 저장되었습니다(원본 사진 즉시 삭제됨).',
    );
  };

  const handleStudentHatChange = (
    id: StudentProfile['id'],
    hat: StudentHat,
  ) => {
    const next = students.map((s) => (s.id === id ? { ...s, hat } : s));
    onUpdateStudents(next);
    markSaved('얼굴 꾸미기 코스튬이 저장되었습니다.');
  };

  const handleResetStudentCoins = async (target: StudentProfile) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`${target.name} 학생의 보유 코인(${getStudentCoins(target)}코인)을 0으로 초기화할까요?`)
    ) {
      return;
    }
    const next = students.map((s) =>
      s.id === target.id ? { ...s, coins: 0 } : s,
    );
    onUpdateStudents(next);
    setSyncState('syncing');
    const ok = await syncRosterToServer(next);
    setSyncState(ok ? 'done' : 'idle');
    setSyncMessage(
      ok
        ? `${target.name} 학생의 코인을 0으로 초기화하고 태블릿 서버에 반영했습니다.`
        : `${target.name} 학생의 코인을 0으로 초기화했습니다.`,
    );
    markSaved(`${target.name} 학생 코인이 0으로 초기화되었습니다.`);
  };

  const handleResetAllCoins = async () => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('우리반 학생 전체의 보유 코인을 모두 0으로 초기화할까요?')
    ) {
      return;
    }
    const next = students.map((s) => ({ ...s, coins: 0 }));
    onUpdateStudents(next);
    setSyncState('syncing');
    const ok = await syncRosterToServer(next);
    setSyncState(ok ? 'done' : 'idle');
    setSyncMessage(
      ok
        ? '우리반 전체 학생의 코인을 0으로 초기화하고 태블릿 서버에 반영했습니다.'
        : '우리반 전체 학생의 코인을 0으로 초기화했습니다.',
    );
    markSaved('우리반 전체 코인이 0으로 초기화되었습니다.');
  };

  const handleCopyPresetSet = (preset: QuizSet) => {
    const cloned: QuizSet = {
      ...preset,
      id: `${preset.id}-${Date.now()}`,
      updatedAt: Date.now(),
      questions: preset.questions.map((q, idx) => ({
        ...q,
        id: `${q.id}-${Date.now()}-${idx}`,
        options: [...q.options],
      })),
    };
    onUpdateQuizSets([...quizSets, cloned]);
    setSelectedSetId(cloned.id);
    setSelectedQuestionId(cloned.questions[0]?.id ?? '');
    setPresetModalOpen(false);
    markSaved(`"${preset.title}" 문제 세트를 내 목록에 복사했습니다.`);
  };

  // ======================== 문제 세트 편집기 핸들러 ========================
  const updateActiveSet = (updater: (set: QuizSet) => QuizSet, note?: string) => {
    if (!activeSet) return;
    const next = quizSets.map((s) =>
      s.id === activeSet.id ? { ...updater(s), updatedAt: Date.now() } : s,
    );
    onUpdateQuizSets(next);
    markSaved(note);
  };

  const handleAddQuizSet = () => {
    const newQuestion = createEmptyQuestion(1);
    const newSet: QuizSet = {
      id: `quiz-${Date.now()}`,
      title: `새 수업 퀴즈 ${quizSets.length + 1}`,
      subject: '수학 · 통합',
      questions: [newQuestion],
      updatedAt: Date.now(),
    };
    onUpdateQuizSets([...quizSets, newSet]);
    setSelectedSetId(newSet.id);
    setSelectedQuestionId(newQuestion.id);
    markSaved('새 문제 세트를 만들었습니다.');
  };

  const handleDeleteQuizSet = () => {
    if (!activeSet) return;
    if (quizSets.length <= 1) {
      setErrorMessage('최소 1개의 문제 세트는 유지되어야 합니다.');
      return;
    }
    const next = quizSets.filter((s) => s.id !== activeSet.id);
    onUpdateQuizSets(next);
    setSelectedSetId(next[0].id);
    setSelectedQuestionId(next[0].questions[0]?.id ?? '');
    markSaved('문제 세트를 삭제했습니다.');
  };

  const handleExportJson = () => {
    if (!activeSet) return;
    const json = exportQuizSetJson(activeSet);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeSet.title.replace(/\s+/g, '_')}.json`;
    link.click();
    URL.revokeObjectURL(url);
    markSaved('JSON 파일로 내보냈습니다.');
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importQuizSetJson(text);
      const uniqueSet: QuizSet = {
        ...imported,
        id: quizSets.some((s) => s.id === imported.id)
          ? `${imported.id}-${Date.now()}`
          : imported.id,
      };
      onUpdateQuizSets([...quizSets, uniqueSet]);
      setSelectedSetId(uniqueSet.id);
      setSelectedQuestionId(uniqueSet.questions[0]?.id ?? '');
      markSaved(`"${uniqueSet.title}" 세트를 불러왔습니다.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'JSON 파일을 불러오지 못했습니다.',
      );
    } finally {
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  const handleAddQuestion = () => {
    if (!activeSet) return;
    const newQ = createEmptyQuestion(activeSet.questions.length + 1);
    updateActiveSet(
      (set) => ({
        ...set,
        questions: [...set.questions, newQ],
      }),
      '새 문제를 추가했습니다.',
    );
    setSelectedQuestionId(newQ.id);
  };

  const handleBulkAppend = () => {
    if (!activeSet || bulkPreview.questions.length === 0) return;
    const added = bulkPreview.questions;
    updateActiveSet(
      (set) => ({
        ...set,
        questions: [...set.questions, ...added],
      }),
      `${added.length}개 문제를 한 번에 추가했습니다.`,
    );
    setSelectedQuestionId(added[0].id);
    setBulkText('');
    setBulkModalOpen(false);
  };

  const handleDeleteQuestion = (questionId: string) => {
    if (!activeSet) return;
    if (activeSet.questions.length <= 1) {
      setErrorMessage('문제 세트에는 최소 1개의 문제가 있어야 합니다.');
      return;
    }
    const nextQuestions = activeSet.questions.filter((q) => q.id !== questionId);
    updateActiveSet(
      (set) => ({ ...set, questions: nextQuestions }),
      '문제를 삭제했습니다.',
    );
    if (selectedQuestionId === questionId) {
      setSelectedQuestionId(nextQuestions[0]?.id ?? '');
    }
  };

  const handleMoveQuestion = (index: number, direction: -1 | 1) => {
    if (!activeSet) return;
    const target = index + direction;
    if (target < 0 || target >= activeSet.questions.length) return;
    const nextQuestions = [...activeSet.questions];
    const [moved] = nextQuestions.splice(index, 1);
    nextQuestions.splice(target, 0, moved);
    updateActiveSet(
      (set) => ({ ...set, questions: nextQuestions }),
      '문제 순서를 변경했습니다.',
    );
  };

  const updateActiveQuestion = (
    updater: (q: QuestionItem) => QuestionItem,
    note?: string,
  ) => {
    if (!activeQuestion) return;
    updateActiveSet(
      (set) => ({
        ...set,
        questions: set.questions.map((q) =>
          q.id === activeQuestion.id ? updater(q) : q,
        ),
      }),
      note,
    );
  };

  const handleQuestionTypeChange = (nextType: QuestionType) => {
    updateActiveQuestion((q) => {
      if (nextType === 'ox') {
        return {
          ...q,
          type: 'ox',
          options: ['O', 'X'],
          correctAnswer: q.correctAnswer === 'X' ? 'X' : 'O',
        };
      }
      if (nextType === 'number') {
        return {
          ...q,
          type: 'number',
          options: [],
          correctAnswer: /^\d+$/.test(q.correctAnswer) ? q.correctAnswer : '1',
        };
      }
      const baseOptions =
        q.options.length >= 2 && q.type !== 'ox'
          ? q.options.slice(0, 4)
          : ['보기 1', '보기 2', '보기 3', '보기 4'];
      const currentIdx = Number(q.correctAnswer);
      const validIdx =
        Number.isInteger(currentIdx) &&
        currentIdx >= 0 &&
        currentIdx < baseOptions.length
          ? String(currentIdx)
          : '0';
      return {
        ...q,
        type: nextType,
        options: baseOptions,
        correctAnswer: validIdx,
      };
    }, '문제 유형을 변경했습니다.');
  };

  const handleQuestionImageUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      setStatusMessage('문제 그림을 압축하고 있어요...');
      const dataUrl = await compressQuestionImage(file);
      updateActiveQuestion(
        (q) => ({ ...q, imageDataUrl: dataUrl }),
        '문제 그림을 첨부했습니다.',
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '그림을 불러오지 못했습니다.',
      );
    }
  };

  const handleOptionChange = (idx: number, value: string) => {
    updateActiveQuestion((q) => {
      const nextOptions = [...q.options];
      nextOptions[idx] = value;
      return { ...q, options: nextOptions };
    });
  };

  const handleAddOption = () => {
    if (!activeQuestion || activeQuestion.options.length >= 4) return;
    updateActiveQuestion((q) => ({
      ...q,
      options: [...q.options, `보기 ${q.options.length + 1}`],
    }));
  };

  const handleRemoveOption = (idx: number) => {
    if (!activeQuestion || activeQuestion.options.length <= 2) return;
    updateActiveQuestion((q) => {
      const nextOptions = q.options.filter((_, i) => i !== idx);
      const prevCorrect = Number(q.correctAnswer);
      const nextCorrect =
        prevCorrect >= nextOptions.length ? String(nextOptions.length - 1) : String(Math.max(0, prevCorrect));
      return {
        ...q,
        options: nextOptions,
        correctAnswer: nextCorrect,
      };
    });
  };

  return (
    <div className={embedded ? 'text-[#1e293b]' : 'toy-sky-bg min-h-screen text-[#1e293b]'}>
      {/* 단독 진입 시 상단 바 (통합 허브 embedded 모드에서는 숨김) */}
      {!embedded && (
        <header className="px-4 pt-3 pb-1 sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#FACC15] px-4 text-sm font-bold text-[#1e293b]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>홈으로</span>
              </button>
              <h1
                className="font-jua text-2xl leading-none text-white sm:text-3xl"
                style={{
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '5px #1e293b',
                  textShadow: '0 4px 0 #1e293b',
                }}
              >
                선생님 준비실
              </h1>
            </div>

            <button
              type="button"
              onClick={() => (onOpenHost ? onOpenHost() : onNavigate('/host'))}
              className="toy-block-hud inline-flex h-11 items-center bg-gradient-to-b from-[#FDE047] to-[#F59E0B] px-5 text-sm font-bold text-[#1e293b]"
            >
              전자칠판 수업 시작
            </button>
          </div>
        </header>
      )}

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-4 sm:px-6 sm:py-5">
        {/* 장난감 블록 서브탭 전환 바 (학생 상점·옷장 탭과 동일 스타일) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className={`toy-block-hud inline-flex min-h-[44px] items-center px-4 text-sm font-bold transition-transform sm:px-5 sm:text-base ${
                activeTab === 'students'
                  ? 'bg-[#38BDF8] text-white'
                  : 'bg-white/95 text-[#475569] hover:bg-white'
              }`}
            >
              우리반 3명 관리
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quizzes')}
              className={`toy-block-hud inline-flex min-h-[44px] items-center px-4 text-sm font-bold transition-transform sm:px-5 sm:text-base ${
                activeTab === 'quizzes'
                  ? 'bg-[#A78BFA] text-white'
                  : 'bg-white/95 text-[#475569] hover:bg-white'
              }`}
            >
              문제 세트 편집
            </button>
            <button
              type="button"
              onClick={() => {
                setPlayHistory(loadPlayHistory());
                setActiveTab('history');
              }}
              className={`toy-block-hud inline-flex min-h-[44px] items-center px-4 text-sm font-bold transition-transform sm:px-5 sm:text-base ${
                activeTab === 'history'
                  ? 'bg-[#FB923C] text-white'
                  : 'bg-white/95 text-[#475569] hover:bg-white'
              }`}
            >
              수업 기록 ({playHistory.length})
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border-[2.5px] border-[#1e293b] bg-white/95 px-3.5 py-1.5 text-xs font-extrabold text-[#1e293b] shadow-[0_3px_0_#1e293b]">
            <Check className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
            <span>{statusMessage}</span>
          </span>
        </div>

        {/* 오류 알림 */}
        {errorMessage && (
          <div className="flex items-center justify-between gap-3 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-sm font-bold text-[var(--accent)]">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs underline"
            >
              닫기
            </button>
          </div>
        )}

        {/* ======================== 탭 1: 학생 3명 얼굴 관리 ======================== */}
        {activeTab === 'students' && (
          <section className="space-y-5">
            {/* 선생님 PC ↔ 아이들 태블릿 서버 동기화 상태 바 */}
            <div
              className={`toy-card flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                syncState === 'done'
                  ? '!border-[#16A34A] !bg-[#DCFCE7]'
                  : syncState === 'error'
                    ? '!border-[var(--accent)] !bg-[var(--accent-soft)]'
                    : ''
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-black text-[var(--text)] sm:text-sm">
                  선생님 PC ↔ 아이들 태블릿 동기화
                </p>
                <p className="text-xs font-semibold text-[var(--muted)]">
                  {syncMessage}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncState === 'syncing'}
                  onClick={() => void handleResetAllCoins()}
                  className="toy-block-hud inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 bg-[#FB7185] px-4 py-2 text-xs font-bold text-white hover:bg-[#F43F5E] disabled:opacity-60 sm:text-sm"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>전체 코인 초기화</span>
                </button>
                <button
                  type="button"
                  disabled={syncState === 'syncing'}
                  onClick={() => void handleManualSyncRoster()}
                  className="toy-block-hud inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#1e293b] hover:bg-[#FDE047] disabled:opacity-60 sm:text-sm"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {syncState === 'syncing' ? '동기화 중...' : '태블릿에 즉시 동기화'}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {students.map((student, idx) => (
                <div
                  key={student.id}
                  className="toy-card flex flex-col gap-4 p-5"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <span className="text-xs font-extrabold tabular-nums text-[var(--muted)]">
                      학생 0{idx + 1} ({student.id.toUpperCase()})
                    </span>
                    <span className="text-xs font-semibold text-[var(--muted)]">
                      {student.avatarMode === 'glb' && student.glbUrl
                        ? '커스텀 .GLB 3D'
                        : student.avatarTraits
                          ? '3D 커스텀 완료'
                          : '기본 3D 캐릭터'}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-3 py-2">
                    <StudentAvatar student={student} size={96} hideShadow />
                    {/* 보유 코인 + 개별 코인 초기화 버튼 */}
                    <div className="flex w-full items-center justify-between gap-2 rounded-2xl border-[2.5px] border-[#1e293b] bg-[#FEF9C3] px-3 py-2 shadow-[0_3px_0_#1e293b]">
                      <span className="font-hud inline-flex items-center gap-1.5 text-base tabular-nums text-[#1e293b]">
                        <CoinSvg size={18} />
                        <span>{getStudentCoins(student)} 코인</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleResetStudentCoins(student)}
                        disabled={getStudentCoins(student) === 0}
                        className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[#1e293b] bg-white px-2.5 text-xs font-extrabold text-[#E11D48] shadow-[0_2px_0_#1e293b] transition-transform active:translate-y-0.5 hover:bg-[#FFF1F2] disabled:opacity-45"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>0 초기화</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`student-name-${student.id}`}
                      className="mb-1 block text-xs font-bold text-[var(--muted)]"
                    >
                      학생 이름
                    </label>
                    <input
                      id={`student-name-${student.id}`}
                      type="text"
                      maxLength={10}
                      value={student.name}
                      onChange={(e) =>
                        handleStudentNameChange(student.id, e.target.value)
                      }
                      className="h-11 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 text-sm font-bold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  {/* 로그인 비밀번호 (4자리 숫자) */}
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label
                        htmlFor={`student-pin-${student.id}`}
                        className="text-xs font-bold text-[var(--muted)]"
                      >
                        로그인 비밀번호 (4자리 숫자)
                      </label>
                      <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[var(--accent)]">
                        현재 비밀번호:{' '}
                        {student.pin && student.pin.length === 4
                          ? student.pin
                          : idx === 0
                            ? '1111'
                            : idx === 1
                              ? '2222'
                              : '3333'}
                      </span>
                    </div>
                    <input
                      id={`student-pin-${student.id}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder={idx === 0 ? '1111' : idx === 1 ? '2222' : '3333'}
                      value={student.pin ?? (idx === 0 ? '1111' : idx === 1 ? '2222' : '3333')}
                      onChange={(e) =>
                        handleStudentPinChange(student.id, e.target.value)
                      }
                      className="h-11 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 text-center text-base font-extrabold tracking-[0.28em] tabular-nums text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  {/* 얼굴 꾸미기 코스튬 6종 */}
                  <div>
                    <p className="mb-1.5 text-xs font-bold text-[var(--muted)]">
                      얼굴 꾸미기 코스튬
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {HAT_OPTIONS.map((opt) => {
                        const active = (student.hat ?? 'none') === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              handleStudentHatChange(student.id, opt.value)
                            }
                            className={`h-8 rounded border text-xs font-extrabold transition-colors ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-auto flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setStudioStudentId(student.id)}
                      className="toy-block-hud inline-flex min-h-[46px] w-full items-center justify-center gap-1.5 bg-gradient-to-b from-[#C4B5FD] to-[#7C3AED] px-3 py-2 text-xs font-extrabold text-white hover:brightness-105"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>사진·GLB 3D 아바타 스튜디오</span>
                    </button>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenManual3D(student.id)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-extrabold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
                      >
                        <span>3D 얼굴 직접 꾸미기</span>
                      </button>

                      {(student.avatarTraits ||
                        student.photoDataUrl ||
                        student.avatarMode === 'glb') && (
                        <button
                          type="button"
                          onClick={() => handleClearFace(student.id)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>초기화</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ======================== 탭 2: 문제 세트 편집기 ======================== */}
        {activeTab === 'quizzes' && activeSet && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
            {/* 좌측: 세트 선택 + JSON 입출력 + 문항 목록 */}
            <aside className="flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4">
              {/* 세트 선택 및 관리 */}
              <div className="space-y-3 border-b border-[var(--border)] pb-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label
                    htmlFor="teacher-set-select"
                    className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]"
                  >
                    문제 세트 ({quizSets.length})
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPresetModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded border border-[#18181B] bg-[var(--bg)] px-2 py-0.5 text-xs font-extrabold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                    >
                      <BookOpen className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                      <span>초1~2 문제 은행</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddQuizSet}
                      className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>새 세트</span>
                    </button>
                  </div>
                </div>

                <select
                  id="teacher-set-select"
                  value={activeSet.id}
                  onChange={(e) => {
                    const nextSet = quizSets.find((s) => s.id === e.target.value);
                    setSelectedSetId(e.target.value);
                    setSelectedQuestionId(nextSet?.questions[0]?.id ?? '');
                  }}
                  className="h-11 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 text-sm font-bold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                >
                  {quizSets.map((set) => (
                    <option key={set.id} value={set.id}>
                      {set.title} ({set.questions.length}문항)
                    </option>
                  ))}
                </select>

                {/* 세트 제목 & 과목 편집 */}
                <div className="grid grid-cols-1 gap-2">
                  <input
                    type="text"
                    value={activeSet.title}
                    onChange={(e) =>
                      updateActiveSet((set) => ({ ...set, title: e.target.value }))
                    }
                    placeholder="세트 제목"
                    aria-label="문제 세트 제목"
                    className="h-10 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-bold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={activeSet.subject}
                    onChange={(e) =>
                      updateActiveSet((set) => ({ ...set, subject: e.target.value }))
                    }
                    placeholder="과목 (예: 수학 · 국어)"
                    aria-label="문제 세트 과목"
                    className="h-10 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                {/* JSON 내보내기 / 불러오기 / 세트 삭제 */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>내보내기</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>불러오기</span>
                  </button>
                  <input
                    ref={jsonInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => void handleImportJson(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={handleDeleteQuizSet}
                    aria-label="현재 문제 세트 삭제"
                    className="inline-flex h-9 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-bold text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* 문항 목록 */}
              <div className="flex flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-extrabold text-[var(--muted)]">
                    문항 목록 ({activeSet.questions.length}개)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBulkModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded border border-[#18181B] bg-[var(--surface)] px-2 py-1 text-xs font-extrabold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                      <span>일괄 추가</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddQuestion}
                      className="inline-flex items-center gap-1 rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--accent)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>문제 추가</span>
                    </button>
                  </div>
                </div>

                <ul className="max-h-[420px] space-y-1.5 overflow-y-auto pr-0.5">
                  {activeSet.questions.map((q, idx) => {
                    const isSelected = activeQuestion?.id === q.id;
                    return (
                      <li
                        key={q.id}
                        className={`flex items-center gap-1.5 rounded border p-2 ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border)] bg-[var(--bg)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedQuestionId(q.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold tabular-nums text-[var(--accent)]">
                              Q{idx + 1}
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--muted)]">
                              {QUESTION_TYPE_OPTIONS.find((t) => t.value === q.type)?.label}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs font-bold text-[var(--text)]">
                            {q.prompt || '(내용 없음)'}
                          </p>
                        </button>

                        <div className="flex shrink-0 flex-col gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleMoveQuestion(idx, -1)}
                            disabled={idx === 0}
                            aria-label="위로 이동"
                            className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface)] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveQuestion(idx, 1)}
                            disabled={idx === activeSet.questions.length - 1}
                            aria-label="아래로 이동"
                            className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface)] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          aria-label={`${idx + 1}번 문제 삭제`}
                          className="rounded p-1.5 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--accent)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </aside>

            {/* 우측: 선택된 문항 편집 폼 */}
            <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              {activeQuestion ? (
                <div className="space-y-6">
                  {/* 문제 유형 전환 */}
                  <div>
                    <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      문제 유형
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {QUESTION_TYPE_OPTIONS.map((opt) => {
                        const active = activeQuestion.type === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleQuestionTypeChange(opt.value)}
                            className={`min-h-[44px] rounded border px-3 text-sm font-extrabold transition-colors ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 문제 텍스트 */}
                  <div>
                    <label
                      htmlFor="question-prompt"
                      className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]"
                    >
                      문제 내용
                    </label>
                    <textarea
                      id="question-prompt"
                      rows={3}
                      value={activeQuestion.prompt}
                      onChange={(e) =>
                        updateActiveQuestion((q) => ({
                          ...q,
                          prompt: e.target.value,
                        }))
                      }
                      placeholder="전자칠판에 크게 보여줄 문제를 입력하세요."
                      className="w-full rounded border border-[var(--border)] bg-[var(--bg)] p-3.5 text-base font-bold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  {/* 그림 첨부 영역 (모든 유형에서 선택 첨부 가능, 그림 첨부 유형에서 강조) */}
                  <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[var(--text)]">
                          문제 그림 첨부{' '}
                          {activeQuestion.type === 'image' ? '(권장)' : '(선택)'}
                        </p>
                        <p className="text-xs text-[var(--muted)]">
                          사진이나 교과서 그림을 올리면 자동으로 가볍게 압축됩니다.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded border border-[#18181B] bg-[#18181B] px-3 text-xs font-extrabold text-white hover:opacity-90">
                          <ImagePlus className="h-4 w-4" aria-hidden="true" />
                          <span>그림 올리기</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              void handleQuestionImageUpload(e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {activeQuestion.imageDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveQuestion(
                                (q) => ({ ...q, imageDataUrl: null }),
                                '첨부 그림을 삭제했습니다.',
                              )
                            }
                            className="inline-flex h-10 items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--muted)] hover:text-[var(--accent)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>삭제</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {activeQuestion.imageDataUrl && (
                      <div className="mt-3 flex justify-center rounded border border-[var(--border)] bg-[var(--surface)] p-3">
                        <img
                          src={activeQuestion.imageDataUrl}
                          alt="첨부된 문제 그림 미리보기"
                          className="max-h-48 w-auto object-contain"
                        />
                      </div>
                    )}
                  </div>

                  {/* 유형별 정답 및 보기 설정 */}
                  {activeQuestion.type === 'ox' && (
                    <div>
                      <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                        정답 선택
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        {(['O', 'X'] as const).map((val) => {
                          const isCorrect = activeQuestion.correctAnswer === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() =>
                                updateActiveQuestion((q) => ({
                                  ...q,
                                  correctAnswer: val,
                                }))
                              }
                              className={`min-h-[60px] rounded border-2 text-2xl font-extrabold transition-colors ${
                                isCorrect
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                              }`}
                            >
                              {val} {isCorrect ? '(정답)' : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(activeQuestion.type === 'multiple' ||
                    activeQuestion.type === 'image') && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                          보기 편집 (2~4개) 및 정답 라디오 선택
                        </p>
                        {activeQuestion.options.length < 4 && (
                          <button
                            type="button"
                            onClick={handleAddOption}
                            className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent)]"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>보기 추가</span>
                          </button>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        {activeQuestion.options.map((opt, idx) => {
                          const isCorrect =
                            activeQuestion.correctAnswer === String(idx);
                          return (
                            <div
                              key={idx}
                              className={`flex items-center gap-2.5 rounded border p-2.5 ${
                                isCorrect
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)]'
                              }`}
                            >
                              <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-extrabold text-[var(--text)]">
                                <input
                                  type="radio"
                                  name={`correct-${activeQuestion.id}`}
                                  checked={isCorrect}
                                  onChange={() =>
                                    updateActiveQuestion((q) => ({
                                      ...q,
                                      correctAnswer: String(idx),
                                    }))
                                  }
                                  className="h-4 w-4 accent-[var(--accent)]"
                                />
                                <span className="tabular-nums">{idx + 1}번</span>
                              </label>

                              <input
                                type="text"
                                value={opt}
                                onChange={(e) =>
                                  handleOptionChange(idx, e.target.value)
                                }
                                placeholder={`보기 ${idx + 1} 내용`}
                                className="h-10 min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-bold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                              />

                              {activeQuestion.options.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOption(idx)}
                                  aria-label={`보기 ${idx + 1} 삭제`}
                                  className="rounded p-2 text-[var(--muted)] hover:text-[var(--accent)]"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activeQuestion.type === 'number' && (
                    <div>
                      <label
                        htmlFor="number-correct-answer"
                        className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]"
                      >
                        숫자 패드 정답
                      </label>
                      <input
                        id="number-correct-answer"
                        type="text"
                        inputMode="numeric"
                        value={activeQuestion.correctAnswer}
                        onChange={(e) => {
                          const rawDigits = e.target.value.replace(/\D/g, '').slice(0, 6);
                          const normalized =
                            rawDigits.length === 0 ? '0' : String(Number(rawDigits));
                          updateActiveQuestion((q) => ({
                            ...q,
                            correctAnswer: normalized,
                          }));
                        }}
                        placeholder="예: 12"
                        className="h-12 w-full max-w-xs rounded border border-[var(--border)] bg-[var(--bg)] px-4 text-xl font-extrabold tabular-nums text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[var(--muted)]">
                  좌측에서 편집할 문항을 선택해 주세요.
                </p>
              )}
            </section>
          </div>
        )}
        {/* ======================== 탭 3: 수업 기록 ======================== */}
        {activeTab === 'history' && (
          <section className="space-y-4">
            {/* 자주 틀린 문제 Top 5 리포트 & 1클릭 오답 복습 게임 열기 */}
            {mistakeReport.topFive.length > 0 && (
              <div className="toy-card space-y-4 border-[3.5px] border-[#1e293b] bg-white p-4 shadow-[0_6px_0_#1e293b] sm:p-5">
                <div className="flex flex-col gap-3 border-b-[2.5px] border-dashed border-[#CBD5E1] pb-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-[2.5px] border-[#1e293b] bg-[#FEF08A] text-[#1e293b] shadow-[0_3px_0_#1e293b]">
                      <Sparkles className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-black tracking-tight text-[#1e293b] sm:text-lg">
                        자주 틀린 문제 Top 5 리포트
                      </h2>
                      <p className="mt-0.5 text-xs font-bold tabular-nums text-[#475569]">
                        누적 오답 문항 총 {mistakeReport.totalUniqueMistakes}개 중 가장 많이 헷갈린 문제예요
                      </p>
                    </div>
                  </div>

                  {mistakeReport.reviewQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleOpenMistakeReviewGame}
                      className="toy-block-hud inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 bg-gradient-to-b from-[#FDE047] to-[#F59E0B] px-4 py-2 text-xs font-extrabold text-[#1e293b] hover:brightness-105 sm:text-sm"
                    >
                      <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">
                        오답 모음 복습 게임 바로 열기 ({mistakeReport.reviewQuestions.length}문항)
                      </span>
                    </button>
                  )}
                </div>

                <ol className="space-y-2">
                  {mistakeReport.topFive.map((item, idx) => {
                    const rank = idx + 1;
                    const rankBadgeClass =
                      rank === 1
                        ? 'bg-[#FB7185] text-white'
                        : rank === 2
                          ? 'bg-[#FACC15] text-[#1e293b]'
                          : rank === 3
                            ? 'bg-[#38BDF8] text-white'
                            : 'bg-[#E2E8F0] text-[#1e293b]';
                    return (
                      <li
                        key={item.prompt}
                        className="flex items-center justify-between gap-2.5 rounded-2xl border-[2.5px] border-[#1e293b] bg-[#F8FAFC] px-3 py-2.5 shadow-[0_3px_0_rgba(30,41,59,0.18)]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border-2 border-[#1e293b] text-xs font-black tabular-nums shadow-[0_2px_0_#1e293b] ${rankBadgeClass}`}
                          >
                            {rank}
                          </span>
                          <p className="min-w-0 break-keep text-xs font-extrabold text-[#1e293b] sm:text-sm">
                            {item.prompt}
                          </p>
                        </div>

                        <span className="shrink-0 rounded-xl border-2 border-[#1e293b] bg-[#FFE4E6] px-2.5 py-1 text-xs font-black tabular-nums text-[#E11D48] shadow-[0_2px_0_#1e293b]">
                          {item.wrongCount}회 오답
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-xs font-semibold text-[var(--text)] sm:text-sm">
              <span>최근 진행한 수업 기록이 최신순(최대 30건)으로 자동 저장됩니다.</span>
              <span className="tabular-nums font-extrabold text-[var(--accent)]">
                총 {playHistory.length}건
              </span>
            </div>

            {playHistory.length === 0 ? (
              <div className="rounded border border-[var(--border)] bg-[var(--surface)] px-6 py-12 text-center">
                <p className="text-base font-extrabold text-[var(--text)]">
                  아직 저장된 수업 기록이 없어요.
                </p>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  전자칠판에서 게임을 끝까지 마치면 이곳에 점수 및 오답 기록이 자동으로 쌓입니다.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {playHistory.map((entry) => (
                  <article
                    key={entry.id}
                    className="rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--accent)]">
                          {GAME_NAME_MAP[entry.gameType] ?? entry.gameType}
                        </span>
                        <h3 className="text-sm font-extrabold text-[var(--text)] sm:text-base">
                          {entry.quizTitle}
                        </h3>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-[var(--muted)]">
                        {formatPlayedAt(entry.playedAt)}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded border border-[#18181B] bg-[var(--bg)] px-3 py-2">
                        <p className="text-[11px] font-bold text-[var(--muted)]">우리반 팀 점수</p>
                        <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[var(--accent)]">
                          {entry.teamScore}점
                        </p>
                      </div>
                      {(['s1', 's2', 's3'] as const).map((sid) => (
                        <div
                          key={sid}
                          className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
                        >
                          <p className="truncate text-[11px] font-bold text-[var(--muted)]">
                            {entry.studentNames[sid]}
                          </p>
                          <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[var(--text)]">
                            {entry.studentScores[sid]}점
                          </p>
                        </div>
                      ))}
                    </div>

                    {entry.mistakes.length > 0 && (
                      <div className="mt-3 rounded border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                        <p className="mb-1.5 text-xs font-extrabold text-[var(--text)]">
                          다시 볼 문제 ({entry.mistakes.length}문항)
                        </p>
                        <ul className="space-y-1 text-xs">
                          {entry.mistakes.slice(0, 4).map((m, idx) => (
                            <li
                              key={idx}
                              className="flex items-center justify-between gap-2 text-[var(--muted)]"
                            >
                              <span className="truncate">{m.prompt}</span>
                              <span className="shrink-0 font-extrabold tabular-nums text-[var(--accent)]">
                                오답 {m.wrongCount}회
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* 초1~2 문제 은행 모달 */}
      {presetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preset-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded border border-[#18181B] bg-[var(--surface)] p-5">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  PRESET QUIZ BANK
                </p>
                <h2
                  id="preset-modal-title"
                  className="mt-0.5 text-lg font-extrabold text-[var(--text)]"
                >
                  초등 1~2학년 바로 쓰는 문제 은행 ({PRESET_QUIZ_BANK.length}종)
                </h2>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  원하는 단원을 누르면 내 문제 세트 목록에 복사되어 자유롭게 수정할 수 있습니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPresetModalOpen(false)}
                aria-label="닫기"
                className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PRESET_QUIZ_BANK.map((preset) => (
                <div
                  key={preset.id}
                  className="flex flex-col justify-between gap-3 rounded border border-[var(--border)] bg-[var(--bg)] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--muted)]">
                        {preset.subject}
                      </span>
                      <span className="text-xs font-extrabold tabular-nums text-[var(--accent)]">
                        {preset.questions.length}문항
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-extrabold text-[var(--text)]">
                      {preset.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyPresetSet(preset)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded border border-[var(--accent)] bg-[var(--accent)] px-3 text-xs font-extrabold text-white transition-colors hover:opacity-95"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>내 문제 목록에 추가</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 엑셀 / 텍스트 일괄 문제 추가 모달 */}
      {bulkModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded border border-[#18181B] bg-[var(--surface)] p-5">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  BULK IMPORT
                </p>
                <h2
                  id="bulk-modal-title"
                  className="mt-0.5 text-lg font-extrabold text-[var(--text)]"
                >
                  엑셀 · 텍스트로 문제 한 번에 추가
                </h2>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  한 줄에 한 문제씩 붙여넣으세요. 엑셀·구글시트 복사(탭 구분) 또는 파이프(|) 구분 모두 지원합니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                aria-label="닫기"
                className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-3 text-xs leading-relaxed text-[var(--muted)]">
              <p className="font-extrabold text-[var(--text)]">입력 예시:</p>
              <pre className="mt-1 overflow-x-auto font-mono text-[11px] text-[var(--text)]">
{`OX | 5 + 3은 8이에요 | O
객관식 | 사과 4개와 배 3개는 모두 몇 개? | 5개, 6개, 7개, 8개 | 3
숫자 | 9 + 4는 얼마일까요? | 13`}
              </pre>
            </div>

            <textarea
              rows={7}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="여기에 엑셀이나 텍스트를 붙여넣으세요..."
              className="w-full rounded border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
            />

            {/* 실시간 미리보기 & 오류 안내 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-[var(--text)]">
                  인식된 문항:{' '}
                  <strong className="tabular-nums text-[var(--accent)]">
                    {bulkPreview.questions.length}개
                  </strong>
                </span>
                {bulkPreview.errors.length > 0 && (
                  <span className="tabular-nums text-[var(--accent)]">
                    오류 {bulkPreview.errors.length}줄
                  </span>
                )}
              </div>

              {bulkPreview.errors.length > 0 && (
                <ul className="max-h-28 space-y-1 overflow-y-auto rounded border border-[var(--accent)] bg-[var(--accent-soft)] p-2.5 text-xs font-bold text-[var(--accent)]">
                  {bulkPreview.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex gap-2 border-t border-[var(--border)] pt-3">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="min-h-[44px] flex-1 rounded border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-bold text-[var(--text)]"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleBulkAppend}
                disabled={bulkPreview.questions.length === 0}
                className="min-h-[44px] flex-1 rounded border border-[var(--accent)] bg-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent-text)] disabled:opacity-40"
              >
                {bulkPreview.questions.length}문항 한 번에 추가
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 사진·GLB 3D 아바타 스튜디오 모달 */}
      {studioStudentId && (() => {
        const targetStudent = students.find((s) => s.id === studioStudentId);
        if (!targetStudent) return null;
        return (
          <AvatarStudioModal
            student={targetStudent}
            onClose={() => setStudioStudentId(null)}
            onConfirm={(result) => handleConfirmStudioAvatar(targetStudent.id, result)}
          />
        );
      })()}

      {/* 사진 → 3D Mii 아바타 생성 및 직접 꾸미기 모달 */}
      {cropDraft && (() => {
        const draftStudent = students.find((s) => s.id === cropDraft.studentId);
        if (!draftStudent) return null;
        return (
          <FaceCropModal
            student={draftStudent}
            imageDataUrl={cropDraft.imageDataUrl}
            onCancel={() => {
              setCropDraft(null);
              setStatusMessage('자동 저장됨');
            }}
            onConfirmTraits={handleConfirmTraits}
          />
        );
      })()}
    </div>
  );
}
