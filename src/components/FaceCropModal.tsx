import { useEffect, useMemo, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  analyzePhotoToAvatarTraits,
  getDefaultAvatarTraits,
  HAIR_PALETTE,
  SKIN_PALETTE,
} from '../data/avatarAnalyzer';
import { getStudentEquipment } from '../domain/shopCatalog';
import type {
  AvatarEyeStyle,
  AvatarFaceShape,
  AvatarHairStyle,
  AvatarMouthStyle,
  ParametricAvatarTraits,
  StudentProfile,
} from '../domain/types';
import { Avatar3DViewer } from './Avatar3DViewer';

interface FaceCropModalProps {
  student: StudentProfile;
  imageDataUrl?: string | null;
  onCancel: () => void;
  onConfirmTraits: (traits: ParametricAvatarTraits) => void;
}

const FACE_SHAPES: Array<{ value: AvatarFaceShape; label: string }> = [
  { value: 'round', label: '둥근형' },
  { value: 'oval', label: '계란형' },
  { value: 'chubby', label: '통통형' },
];

const HAIR_STYLES: Array<{ value: AvatarHairStyle; label: string }> = [
  { value: 'short', label: '숏컷' },
  { value: 'bob', label: '단발' },
  { value: 'curly', label: '곱슬' },
  { value: 'pigtails', label: '양갈래' },
  { value: 'spiky', label: '스파이크' },
  { value: 'bangs', label: '앞머리' },
];

const EYE_STYLES: Array<{ value: AvatarEyeStyle; label: string }> = [
  { value: 'round', label: '동글' },
  { value: 'happy', label: '웃음' },
  { value: 'sparkle', label: '반짝' },
  { value: 'wide', label: '큰눈' },
];

const MOUTH_STYLES: Array<{ value: AvatarMouthStyle; label: string }> = [
  { value: 'smile', label: '미소' },
  { value: 'grin', label: '활짝' },
  { value: 'cat', label: '고양이' },
  { value: 'open', label: '오~' },
];

/**
 * 사진 → Parametric 3D Mii 아바타 생성 및 미세 커스터마이징 모달
 * - 사진이 전달되면 브라우저 내에서 특징(피부색·머리색·헤어·얼굴형·안경)만 추출하고 원본 사진은 저장하지 않음(초상권 보호)
 * - 왼쪽: 실시간 360° 3D Mii 미리보기 / 오른쪽: 원클릭 미세 조정
 */
export function FaceCropModal({
  student,
  imageDataUrl,
  onCancel,
  onConfirmTraits,
}: FaceCropModalProps) {
  const [traits, setTraits] = useState<ParametricAvatarTraits>(
    () => student.avatarTraits ?? getDefaultAvatarTraits(student.id),
  );
  const [analyzing, setAnalyzing] = useState<boolean>(Boolean(imageDataUrl));
  const [analyzedNote, setAnalyzedNote] = useState<string | null>(null);
  const [jumpTrigger, setJumpTrigger] = useState<number>(0);

  useEffect(() => {
    if (!imageDataUrl) {
      setAnalyzing(false);
      return;
    }
    let cancelled = false;
    setAnalyzing(true);
    void analyzePhotoToAvatarTraits(imageDataUrl)
      .then((extracted) => {
        if (cancelled) return;
        setTraits(extracted);
        setAnalyzing(false);
        setAnalyzedNote(
          '사진에서 얼굴 특징을 자동 추출했어요! 원본 사진은 저장되지 않으며, 아래에서 미세 조정할 수 있어요.',
        );
        setJumpTrigger((n) => n + 1);
      })
      .catch(() => {
        if (cancelled) return;
        setAnalyzing(false);
        setAnalyzedNote('기본 3D 얼굴로 시작했어요. 아래에서 자유롭게 꾸며 주세요!');
      });

    return () => {
      cancelled = true;
    };
  }, [imageDataUrl]);

  const previewStudent = useMemo<StudentProfile>(
    () => ({
      ...student,
      photoDataUrl: null,
      avatarTraits: traits,
    }),
    [student, traits],
  );

  const equipment = useMemo(() => getStudentEquipment(student), [student]);

  const patchTraits = (partial: Partial<ParametricAvatarTraits>) => {
    setTraits((prev) => ({ ...prev, ...partial }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mii-modal-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col gap-4 overflow-y-auto rounded border-2 border-[#18181B] bg-[var(--surface)] p-4 sm:p-6">
        {/* 헤더 */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              3D MII AVATAR CREATOR
            </p>
            <h2
              id="mii-modal-title"
              className="mt-0.5 text-lg font-extrabold tracking-tight text-[var(--text)] sm:text-xl"
            >
              {student.name}의 3D Mii 아바타 만들기
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              {analyzing
                ? '사진에서 피부색·머리색·헤어스타일·얼굴형을 분석하고 있어요...'
                : analyzedNote ??
                  '얼굴형·헤어·눈·입·안경을 골라 나만의 3D 캐릭터를 완성해 보세요!'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="닫기"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 좌우 2단: 왼쪽 3D 실시간 미리보기 / 오른쪽 파라미터 미세 조정 */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
          {/* 왼쪽: 실시간 360° 3D Mii 뷰어 */}
          <div className="flex flex-col gap-2.5">
            <Avatar3DViewer
              student={previewStudent}
              equipment={equipment}
              jumpTrigger={jumpTrigger}
              height={320}
            />
            <button
              type="button"
              onClick={() => setJumpTrigger((n) => n + 1)}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-extrabold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <span>점프 & 표정 테스트</span>
            </button>
          </div>

          {/* 오른쪽: Parametric 미세 수정 컨트롤 */}
          <div className="flex flex-col gap-3.5 rounded border border-[var(--border)] bg-[var(--bg)] p-3.5 sm:p-4">
            {/* 얼굴형 3종 */}
            <div>
              <p className="mb-1.5 text-xs font-extrabold text-[var(--text)]">얼굴형</p>
              <div className="grid grid-cols-3 gap-1.5">
                {FACE_SHAPES.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => patchTraits({ faceShape: opt.value })}
                    className={`h-9 rounded border text-xs font-extrabold transition-colors ${
                      traits.faceShape === opt.value
                        ? 'border-[#18181B] bg-[var(--accent)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 헤어스타일 6종 */}
            <div>
              <p className="mb-1.5 text-xs font-extrabold text-[var(--text)]">헤어스타일</p>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {HAIR_STYLES.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => patchTraits({ hairStyle: opt.value })}
                    className={`h-9 rounded border text-xs font-extrabold transition-colors ${
                      traits.hairStyle === opt.value
                        ? 'border-[#18181B] bg-[var(--accent)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 피부색 6종 & 머리색 6종 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-extrabold text-[var(--text)]">피부색</p>
                <div className="flex flex-wrap gap-2">
                  {SKIN_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => patchTraits({ skinColor: hex })}
                      aria-label={`피부색 ${hex}`}
                      className={`h-8 w-8 rounded-full border-2 transition-transform ${
                        traits.skinColor === hex
                          ? 'scale-110 border-[#18181B] ring-2 ring-[var(--accent)]'
                          : 'border-[#18181B]/30'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-extrabold text-[var(--text)]">머리색</p>
                <div className="flex flex-wrap gap-2">
                  {HAIR_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => patchTraits({ hairColor: hex })}
                      aria-label={`머리색 ${hex}`}
                      className={`h-8 w-8 rounded-full border-2 transition-transform ${
                        traits.hairColor === hex
                          ? 'scale-110 border-[#18181B] ring-2 ring-[var(--accent)]'
                          : 'border-[#18181B]/30'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* 눈 4종 & 입 4종 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-extrabold text-[var(--text)]">눈 모양</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {EYE_STYLES.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => patchTraits({ eyeStyle: opt.value })}
                      className={`h-9 rounded border text-xs font-extrabold transition-colors ${
                        traits.eyeStyle === opt.value
                          ? 'border-[#18181B] bg-[var(--accent)] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-extrabold text-[var(--text)]">입 모양</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {MOUTH_STYLES.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => patchTraits({ mouthStyle: opt.value })}
                      className={`h-9 rounded border text-xs font-extrabold transition-colors ${
                        traits.mouthStyle === opt.value
                          ? 'border-[#18181B] bg-[var(--accent)] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 안경 & 볼터치 토글 */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => patchTraits({ hasGlasses: !traits.hasGlasses })}
                className={`inline-flex h-9 items-center gap-1.5 rounded border px-3 text-xs font-extrabold transition-colors ${
                  traits.hasGlasses
                    ? 'border-[#18181B] bg-[#18181B] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                }`}
              >
                <span>안경 {traits.hasGlasses ? '착용 중' : '없음'}</span>
              </button>

              <button
                type="button"
                onClick={() => patchTraits({ cheekBlush: !traits.cheekBlush })}
                className={`inline-flex h-9 items-center gap-1.5 rounded border px-3 text-xs font-extrabold transition-colors ${
                  traits.cheekBlush
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                }`}
              >
                <span>볼터치 {traits.cheekBlush ? '켜짐' : '꺼짐'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 하단 저장 / 취소 버튼 */}
        <div className="flex gap-2.5 border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] flex-1 rounded border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
          >
            취소
          </button>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => onConfirmTraits(traits)}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded border border-[#18181B] bg-[var(--accent)] px-4 text-sm font-extrabold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>이 3D 아바타로 저장!</span>
          </button>
        </div>
      </div>
    </div>
  );
}
