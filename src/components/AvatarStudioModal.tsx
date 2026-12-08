import { useEffect, useRef, useState, type DragEvent } from 'react';
import * as THREE from 'three';
import {
  Box,
  Camera,
  Check,
  Loader2,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { analyzePhotoToAvatarTraits } from '../data/avatarAnalyzer';
import { saveStudentGlbBlob } from '../data/glbStorage';
import { readImageFileAsDataUrl } from '../data/imageUtils';
import { getStudentEquipment } from '../domain/shopCatalog';
import type {
  AvatarMode,
  ParametricAvatarTraits,
  StudentProfile,
} from '../domain/types';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
} from './avatar3d/avatarBuilder';
import type { GlbMotionState } from './avatar3d/glbAvatarLoader';

export interface AvatarStudioResult {
  avatarMode: AvatarMode;
  glbUrl?: string;
  thumbnailUrl?: string;
  avatarTraits?: ParametricAvatarTraits;
}

interface AvatarStudioModalProps {
  student: StudentProfile;
  onConfirm: (result: AvatarStudioResult) => void;
  onClose: () => void;
}

type StudioTab = 'photo' | 'glb';
type PreviewMotion = 'idle' | 'walk' | 'jump' | 'wave';

const CAMERA_CHECKLIST = [
  '눈높이 수평 맞추기',
  '얼굴에 균일한 밝은 빛',
  '깔끔한 단색 배경',
  '가벼운 자연 미소',
] as const;

const MOTION_BUTTONS: Array<{ id: PreviewMotion; label: string }> = [
  { id: 'idle', label: '대기' },
  { id: 'walk', label: '걷기' },
  { id: 'jump', label: '점프' },
  { id: 'wave', label: '손들기' },
];

/**
 * 교사·학생용 '3D 아바타 스튜디오' 모달
 * - 탭 1: 사진으로 3D 아바타 만들기 (웹캠/태블릿 카메라 가이드 오버레이 + 2단계 AI API + 폴백 특징 추출)
 * - 탭 2: .glb 파일 직접 드래그 앤 드롭 업로드 (IndexedDB 저장 + 자동 정규화)
 * - 우측 실시간 360도 회전 3D 검증 뷰어 ([대기] [걷기] [점프] [손들기] 모션 테스트)
 * - 초상권 보호: 원본 사진은 변환 직후 메모리에서 즉시 폐기(DB/스토리지 저장 금지)
 */
export function AvatarStudioModal({
  student,
  onConfirm,
  onClose,
}: AvatarStudioModalProps) {
  const [tab, setTab] = useState<StudioTab>('photo');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [dragOverGlb, setDragOverGlb] = useState(false);

  // 실시간 3D 검증 뷰어 대상 드래프트
  const [draftMode, setDraftMode] = useState<AvatarMode>(
    student.avatarMode ?? 'procedural',
  );
  const [draftGlbUrl, setDraftGlbUrl] = useState<string | undefined>(
    student.glbUrl,
  );
  const [draftThumbnailUrl, setDraftThumbnailUrl] = useState<string | undefined>(
    student.thumbnailUrl,
  );
  const [draftTraits, setDraftTraits] = useState<ParametricAvatarTraits | undefined>(
    student.avatarTraits,
  );
  const [motion, setMotion] = useState<PreviewMotion>('idle');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const motionRef = useRef<PreviewMotion>(motion);
  motionRef.current = motion;
  const yawRef = useRef<number>(0.2);

  // 웹캠 스트림 안전 종료
  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleStartCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('이 브라우저는 카메라 직접 촬영을 지원하지 않습니다. 사진 파일을 올려 주세요.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setCapturedPhoto(null);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError('카메라 권한이 거부되었거나 카메라를 찾을 수 없습니다. 사진 파일 업로드를 이용해 주세요.');
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth < 20) return;
    const canvas = document.createElement('canvas');
    const size = Math.min(720, Math.max(video.videoWidth, video.videoHeight));
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const minDim = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - minDim) / 2;
    const sy = (video.videoHeight - minDim) / 2;
    ctx.drawImage(video, sx, sy, minDim, minDim, 0, 0, size, size);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setCapturedPhoto(dataUrl);
    stopCamera();
  };

  const handlePickPhotoFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorNotice(null);
    stopCamera();
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setCapturedPhoto(dataUrl);
    } catch {
      setErrorNotice('사진 파일을 읽을 수 없습니다. JPG 또는 PNG 이미지를 선택해 주세요.');
    }
  };

  const runLocalProceduralFallback = async (photoDataUrl: string, notice: string) => {
    setProgressPct(70);
    const analyzed = await analyzePhotoToAvatarTraits(photoDataUrl);
    setDraftMode('procedural');
    setDraftGlbUrl(undefined);
    setDraftTraits(analyzed);
    setProgressPct(100);
    setStatusNotice(notice);
    // 초상권 보호: 변환 완료 직후 메모리 내 원본 사진 즉시 폐기
    setCapturedPhoto(null);
  };

  const handleGenerate3DAvatar = async () => {
    if (!capturedPhoto || generating) return;
    setGenerating(true);
    setErrorNotice(null);
    setStatusNotice('1단계: 학생 사진에서 3D 아바타 특징을 분석하는 중...');
    setProgressPct(22);

    try {
      const res = await fetch('/api/avatar/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: capturedPhoto,
          studentName: student.name,
        }),
      });

      if (!res.ok) {
        await runLocalProceduralFallback(
          capturedPhoto,
          '사진의 피부톤·헤어·안경 특징을 자동 추출해 3D 아바타에 반영했습니다! (원본 사진 즉시 삭제됨)',
        );
        return;
      }

      const json = (await res.json()) as {
        ok?: boolean;
        mode?: 'remote' | 'fallback';
        provider?: 'tripo' | 'meshy';
        taskId?: string;
        message?: string;
      };

      if (json.mode === 'remote' && json.provider && json.taskId) {
        // 2단계: Tripo/Meshy .glb 생성 상태 폴링 (원본 사진은 이미 메모리에서 폐기)
        setCapturedPhoto(null);
        setStatusNotice('2단계: 닮은꼴 3D 모델(.glb)과 자동 리깅을 생성하는 중...');
        setProgressPct(45);

        for (let attempt = 0; attempt < 40; attempt += 1) {
          await new Promise((r) => window.setTimeout(r, 2500));
          const stRes = await fetch(
            `/api/avatar/status?provider=${encodeURIComponent(json.provider)}&taskId=${encodeURIComponent(json.taskId)}`,
            { cache: 'no-store' },
          );
          if (!stRes.ok) continue;
          const stJson = (await stRes.json()) as {
            ok?: boolean;
            status?: 'running' | 'succeeded' | 'failed';
            progress?: number;
            glbUrl?: string | null;
            thumbnailUrl?: string | null;
          };

          if (typeof stJson.progress === 'number') {
            setProgressPct(Math.max(45, Math.min(99, stJson.progress)));
          }
          if (stJson.status === 'succeeded' && stJson.glbUrl) {
            setDraftMode('glb');
            setDraftGlbUrl(stJson.glbUrl);
            setDraftThumbnailUrl(stJson.thumbnailUrl ?? undefined);
            setProgressPct(100);
            setStatusNotice('닮은꼴 3D 아바타(.glb)가 완성되었습니다! 360도 뷰어에서 모션을 확인해 보세요.');
            return;
          }
          if (stJson.status === 'failed') {
            setErrorNotice('3D 모델 생성에 실패했습니다. 밝은 정면 사진으로 다시 시도하거나 .glb 파일을 직접 올려 주세요.');
            return;
          }
        }
        setErrorNotice('생성이 지연되고 있습니다. 잠시 후 다시 시도하거나 .glb 파일을 직접 업로드해 주세요.');
      } else {
        await runLocalProceduralFallback(
          capturedPhoto,
          json.message ||
            '외부 3D API 키 미설정 상태: 사진 색감·특징을 추출해 닮은꼴 3D 아바타로 자동 적용했습니다! (원본 사진 즉시 삭제됨)',
        );
      }
    } catch {
      await runLocalProceduralFallback(
        capturedPhoto,
        '사진의 색감과 특징을 자동 추출해 3D 아바타를 완성했습니다! (원본 사진 즉시 삭제됨)',
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleGlbFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.glb')) {
      setErrorNotice('.glb 형식의 3D 모델 파일만 업로드할 수 있습니다.');
      return;
    }
    setErrorNotice(null);
    setGenerating(true);
    setStatusNotice(`${file.name} 파일을 저장하고 자동 정규화하는 중...`);
    try {
      const idbUrl = await saveStudentGlbBlob(student.id, file);
      setDraftMode('glb');
      setDraftGlbUrl(idbUrl);
      setDraftThumbnailUrl(undefined);
      setStatusNotice(`"${file.name}" 3D 아바타가 로드되었습니다! 우측 360도 뷰어에서 확인 후 확정해 주세요.`);
    } catch {
      setErrorNotice('.glb 파일 저장 중 오류가 발생했습니다. 파일 크기를 확인해 주세요.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDropGlb = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOverGlb(false);
    void handleGlbFile(e.dataTransfer.files?.[0]);
  };

  // ======================== 실시간 360도 3D 검증 뷰어 ========================
  useEffect(() => {
    const container = viewerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    const width = Math.max(260, container.clientWidth || 320);
    const height = Math.max(280, container.clientHeight || 340);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 1.45, 4.6);
    camera.lookAt(0, 1.1, 0);

    const hemi = new THREE.HemisphereLight('#FFFFFF', '#BAE6FD', 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#FFFFFF', 1.2);
    key.position.set(3, 5, 4);
    key.castShadow = true;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#FEF08A', 0.5);
    rim.position.set(-3, 3, -3);
    scene.add(rim);

    // 턴테이블 초록 잔디 원형 발판
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.28, 0.24, 32),
      makeStandardMat('#4ADE80', { roughness: 0.6 }),
    );
    base.position.y = -0.12;
    base.receiveShadow = true;
    scene.add(base);

    const previewStudent: StudentProfile = {
      ...student,
      photoDataUrl: null,
      avatarMode: draftMode,
      glbUrl: draftGlbUrl,
      thumbnailUrl: draftThumbnailUrl,
      avatarTraits: draftTraits,
    };

    const rig = build3DAvatarRig({
      student: previewStudent,
      equipment: getStudentEquipment(previewStudent),
    });
    scene.add(rig.root);

    // 360도 마우스/터치 드래그 회전
    let dragging = false;
    let lastX = 0;
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yawRef.current += dx * 0.014;
    };
    const onPointerUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    let prevNow = performance.now();
    let t = 0;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      t += dt;

      const m = motionRef.current;
      if (!dragging && m === 'idle') {
        yawRef.current += dt * 0.35;
      }
      rig.root.rotation.y = yawRef.current;

      if (rig.isGlb) {
        rig.updateGlbMotion(dt, m as GlbMotionState);
      } else {
        // 프로시저럴 아바타 모션 미리보기 (대기/걷기/점프/손들기)
        rig.root.position.y = 0;
        rig.leftArmPivot.rotation.set(0, 0, -0.14);
        rig.rightArmPivot.rotation.set(0, 0, 0.14);
        rig.leftLegGroup.rotation.set(0, 0, 0);
        rig.rightLegGroup.rotation.set(0, 0, 0);
        rig.headGroup.rotation.set(0, 0, 0);

        if (m === 'idle') {
          rig.root.position.y = Math.sin(t * 3) * 0.04;
          rig.setExpression(t % 3.2 < 0.14 ? 'blink' : 'idle');
        } else if (m === 'walk') {
          const swing = Math.sin(t * 8.5);
          rig.root.position.y = Math.abs(swing) * 0.14;
          rig.leftLegGroup.rotation.x = swing * 0.65;
          rig.rightLegGroup.rotation.x = -swing * 0.65;
          rig.leftArmPivot.rotation.x = -swing * 0.55;
          rig.rightArmPivot.rotation.x = swing * 0.55;
          rig.setExpression('happy');
        } else if (m === 'jump') {
          const cycle = (t * 2.1) % 1;
          const arc = Math.sin(cycle * Math.PI);
          rig.root.position.y = arc * 0.68;
          rig.leftArmPivot.rotation.z = -0.75 - arc * 0.5;
          rig.rightArmPivot.rotation.z = 0.75 + arc * 0.5;
          rig.setExpression('jump');
        } else if (m === 'wave') {
          rig.root.position.y = Math.abs(Math.sin(t * 5)) * 0.1;
          rig.rightArmPivot.rotation.z = 2.55 + Math.sin(t * 11) * 0.35;
          rig.headGroup.rotation.z = Math.sin(t * 5) * 0.12;
          rig.setExpression('happy');
        }
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      rig.cancelFaceLoad();
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [student, draftMode, draftGlbUrl, draftThumbnailUrl, draftTraits]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0F172A]/60 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${student.name} 3D 아바타 스튜디오`}
    >
      <div className="toy-block relative flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden bg-white">
        {/* 상단 헤더 */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#1e293b] bg-gradient-to-r from-[#38BDF8] to-[#7DD3FC] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border-[3px] border-[#1e293b] bg-[#FACC15] text-[#1e293b] shadow-[0_3px_0_#1e293b]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                className="font-jua text-xl leading-none text-white sm:text-2xl"
                style={{
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '4px #1e293b',
                  textShadow: '0 3px 0 #1e293b',
                }}
              >
                {student.name} · 3D 아바타 스튜디오
              </h2>
              <p className="mt-0.5 text-xs font-extrabold text-[#0F172A]">
                사진으로 닮은꼴 3D 아바타 생성 · .glb 직접 업로드
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="스튜디오 닫기"
            className="toy-block-hud inline-flex h-10 w-10 items-center justify-center bg-white text-[#1e293b]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 초상권 보호 강제 안내 배너 */}
        <div className="flex shrink-0 items-center gap-2 border-b-2 border-[#1e293b] bg-[#DCFCE7] px-4 py-2 text-xs font-extrabold text-[#166534] sm:px-6">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
          <span>
            초상권 보호: 원본 사진은 3D 아바타 변환 직후 즉시 삭제되며, 서버·DB·스토리지 어디에도 저장되지 않습니다.
          </span>
        </div>

        {/* 본문: 좌측(촬영/업로드) + 우측(360도 실시간 3D 검증 뷰어) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[1.1fr_0.9fr] sm:p-6">
          {/* 좌측 패널 */}
          <div className="flex flex-col gap-3.5">
            {/* 탭 전환 */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTab('photo')}
                className={`toy-block-hud inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 text-xs font-bold sm:text-sm ${
                  tab === 'photo'
                    ? 'bg-[#FACC15] text-[#1e293b]'
                    : 'bg-[#F8FAFC] text-[#475569]'
                }`}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>사진으로 3D 만들기</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setTab('glb');
                }}
                className={`toy-block-hud inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 text-xs font-bold sm:text-sm ${
                  tab === 'glb'
                    ? 'bg-[#A78BFA] text-white'
                    : 'bg-[#F8FAFC] text-[#475569]'
                }`}
              >
                <Box className="h-4 w-4" aria-hidden="true" />
                <span>.glb 직접 업로드</span>
              </button>
            </div>

            {tab === 'photo' ? (
              <div className="flex flex-col gap-3">
                {/* 촬영 가이드 오버레이 영역 */}
                <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-[22px] border-[3.5px] border-[#1e293b] bg-[#0F172A]">
                  {cameraActive ? (
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="h-full w-full scale-x-[-1] object-cover"
                    />
                  ) : capturedPhoto ? (
                    <img
                      src={capturedPhoto}
                      alt="촬영된 사진 미리보기"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 px-4 text-center text-white/85">
                      <Camera className="h-10 w-10 text-[#38BDF8]" aria-hidden="true" />
                      <p className="font-jua text-lg">
                        카메라로 촬영하거나 정면 사진을 올려 주세요
                      </p>
                      <p className="text-xs text-white/70">
                        가이드 실루엣 안에 얼굴과 어깨를 맞추면 가장 닮게 만들어져요
                      </p>
                    </div>
                  )}

                  {/* 정면 얼굴·어깨선 가이드 실루엣 SVG 오버레이 */}
                  <svg
                    viewBox="0 0 320 240"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    aria-hidden="true"
                  >
                    <ellipse
                      cx="160"
                      cy="96"
                      rx="52"
                      ry="64"
                      fill="none"
                      stroke="#FACC15"
                      strokeWidth="3"
                      strokeDasharray="8 6"
                      opacity="0.9"
                    />
                    <path
                      d="M 74 236 C 82 184, 118 166, 160 166 C 202 166, 238 184, 246 236"
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="3"
                      strokeDasharray="8 6"
                      opacity="0.9"
                    />
                    <line
                      x1="120"
                      y1="92"
                      x2="200"
                      y2="92"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                      opacity="0.65"
                    />
                  </svg>
                </div>

                {/* 4대 촬영 체크리스트 */}
                <div className="grid grid-cols-2 gap-1.5">
                  {CAMERA_CHECKLIST.map((item) => (
                    <div
                      key={item}
                      className="flex items-center gap-1.5 rounded-xl border-2 border-[#CBD5E1] bg-[#F0F9FF] px-2.5 py-1.5 text-xs font-extrabold text-[#1e293b]"
                    >
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#0284C7]" aria-hidden="true" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>

                {cameraError && (
                  <p className="rounded-xl border-2 border-[#FB7185] bg-[#FFF1F2] px-3 py-2 text-xs font-bold text-[#BE123C]">
                    {cameraError}
                  </p>
                )}

                {/* 촬영 / 파일 선택 액션 */}
                <div className="flex flex-wrap gap-2">
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      className="toy-block-hud inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 bg-[#22C55E] px-4 text-sm font-bold text-white"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>찰칵! 촬영하기</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleStartCamera()}
                      className="toy-block-hud inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 bg-[#38BDF8] px-4 text-sm font-bold text-white"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>카메라 켜기</span>
                    </button>
                  )}

                  <label className="toy-block-hud inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-1.5 bg-white px-4 text-sm font-bold text-[#1e293b] hover:bg-[#FEF9C3]">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>사진 파일 올리기</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handlePickPhotoFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {/* 닮은꼴 3D 아바타 변환 실행 버튼 */}
                <button
                  type="button"
                  disabled={!capturedPhoto || generating}
                  onClick={() => void handleGenerate3DAvatar()}
                  className="toy-block inline-flex min-h-[54px] w-full items-center justify-center gap-2 bg-gradient-to-b from-[#FDE047] to-[#F59E0B] px-5 text-base font-black text-[#1e293b] disabled:opacity-45"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      <span>3D 아바타 변환 중... ({progressPct}%)</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-5 w-5" aria-hidden="true" />
                      <span>닮은꼴 3D 아바타 만들기</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              /* 탭 2: .glb 드래그 앤 드롭 직접 업로드 */
              <div className="flex flex-1 flex-col gap-3">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverGlb(true);
                  }}
                  onDragLeave={() => setDragOverGlb(false)}
                  onDrop={handleDropGlb}
                  className={`flex min-h-[240px] flex-1 flex-col items-center justify-center gap-3 rounded-[24px] border-[3.5px] border-dashed p-6 text-center transition-colors ${
                    dragOverGlb
                      ? 'border-[#7C3AED] bg-[#F5F3FF]'
                      : 'border-[#1e293b] bg-[#F0F9FF]'
                  }`}
                >
                  <Box className="h-12 w-12 text-[#7C3AED]" aria-hidden="true" />
                  <p className="font-jua text-xl text-[#1e293b]">
                    .glb 3D 파일을 여기에 끌어다 놓으세요
                  </p>
                  <p className="max-w-xs text-xs font-bold text-[#475569]">
                    Tripo3D, Meshy 등에서 만든 .glb 모델을 올리면 키와 바닥 높이가 자동으로 맞춰져 모든 3D 게임에 적용됩니다.
                  </p>
                  <label className="toy-block-hud mt-1 inline-flex h-11 cursor-pointer items-center gap-1.5 bg-[#A78BFA] px-5 text-sm font-bold text-white">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>.glb 파일 선택</span>
                    <input
                      type="file"
                      accept=".glb,model/gltf-binary"
                      className="hidden"
                      onChange={(e) => {
                        void handleGlbFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {draftMode === 'glb' && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftMode('procedural');
                      setDraftGlbUrl(undefined);
                      setStatusNotice('기본 3D 블록 아바타로 전환했습니다.');
                    }}
                    className="toy-block-hud inline-flex h-10 items-center justify-center bg-white px-4 text-xs font-bold text-[#475569]"
                  >
                    기본 3D 블록 아바타로 되돌리기
                  </button>
                )}
              </div>
            )}

            {/* 상태 / 에러 피드백 */}
            {statusNotice && (
              <p className="rounded-2xl border-2 border-[#38BDF8] bg-[#E0F2FE] px-3.5 py-2.5 text-xs font-extrabold text-[#0369A1]">
                {statusNotice}
              </p>
            )}
            {errorNotice && (
              <p className="rounded-2xl border-2 border-[#FB7185] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-extrabold text-[#BE123C]">
                {errorNotice}
              </p>
            )}
          </div>

          {/* 우측 패널: 실시간 360도 3D 검증 뷰어 */}
          <div className="flex flex-col gap-3">
            <div className="relative flex min-h-[300px] flex-1 flex-col overflow-hidden rounded-[24px] border-[3.5px] border-[#1e293b] bg-gradient-to-b from-[#7DD3FC] via-[#E0F2FE] to-[#FEF9C3]">
              <div className="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-white/95 px-3 py-1 text-xs font-extrabold text-[#1e293b]">
                <RotateCw className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
                <span>드래그해서 360도 회전</span>
              </div>

              <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-full border-2 border-[#1e293b] bg-[#FEF08A] px-2.5 py-1 text-[11px] font-extrabold text-[#1e293b]">
                {draftMode === 'glb' ? '커스텀 .GLB' : '3D 블록 아바타'}
              </div>

              <div
                ref={viewerRef}
                className="h-full min-h-[290px] w-full flex-1 cursor-grab touch-none active:cursor-grabbing"
              />
            </div>

            {/* 4종 모션 테스트 버튼 */}
            <div className="grid grid-cols-4 gap-2">
              {MOTION_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setMotion(btn.id)}
                  className={`toy-block-hud h-10 text-xs font-bold sm:text-sm ${
                    motion === btn.id
                      ? 'bg-[#38BDF8] text-white'
                      : 'bg-white text-[#1e293b]'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* 확정 저장 버튼 */}
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onConfirm({
                  avatarMode: draftMode,
                  glbUrl: draftGlbUrl,
                  thumbnailUrl: draftThumbnailUrl,
                  avatarTraits: draftTraits,
                });
              }}
              className="toy-block inline-flex min-h-[56px] w-full items-center justify-center gap-2 bg-gradient-to-b from-[#4ADE80] to-[#16A34A] px-5 text-base font-black text-white"
            >
              <Check className="h-5 w-5" aria-hidden="true" />
              <span>이 학생 아바타로 확정</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
