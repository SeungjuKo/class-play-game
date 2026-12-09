import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { resolveGlbFetchUrl } from '../../data/glbStorage';

export type GlbMotionState = 'idle' | 'walk' | 'jump' | 'happy' | 'wave' | 'speaking';

export interface NormalizedGlbAvatar {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  hasNativeClips: boolean;
  /** 현재 모션 상태에 맞춰 애니메이션 클립 또는 폴백 프로시저럴 모션을 1프레임 갱신 */
  updateMotion: (dt: number, state: GlbMotionState) => void;
  setMotionState: (state: GlbMotionState) => void;
}

const TARGET_AVATAR_HEIGHT = 2.18; // 원촌게임방 기본 3D 아바타 키(발 0 ~ 머리 ~2.2)와 동일
const MAX_GLTF_CACHE = 8;
const loader = new GLTFLoader();
const gltfCache = new Map<string, Promise<GLTF | null>>();

function disposeRawGltf(gltf: GLTF | null): void {
  if (!gltf?.scene) return;
  gltf.scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || typeof m !== 'object') continue;
        for (const val of Object.values(m as unknown as Record<string, unknown>)) {
          if (val instanceof THREE.Texture) {
            val.dispose();
          }
        }
        if (typeof m.dispose === 'function') m.dispose();
      }
    }
  });
}

function loadRawGltf(glbUrl: string): Promise<GLTF | null> {
  const existing = gltfCache.get(glbUrl);
  if (existing) {
    // LRU 갱신
    gltfCache.delete(glbUrl);
    gltfCache.set(glbUrl, existing);
    return existing;
  }

  // LRU 상한 초과 시 가장 오래된 캐시 축출 및 GPU 리소스 해제
  if (gltfCache.size >= MAX_GLTF_CACHE) {
    const oldestKey = gltfCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = gltfCache.get(oldestKey);
      gltfCache.delete(oldestKey);
      evicted?.then(disposeRawGltf).catch(() => {});
    }
  }

  const task = (async (): Promise<GLTF | null> => {
    const resolved = await resolveGlbFetchUrl(glbUrl);
    if (!resolved) return null;
    try {
      return await loader.loadAsync(resolved);
    } catch {
      return null;
    }
  })();

  gltfCache.set(glbUrl, task);
  // 로드 실패 시 캐시에서 제거해 재시도 가능하게 함
  task.then((res) => {
    if (!res) gltfCache.delete(glbUrl);
  });
  return task;
}

/**
 * .glb 3D 모델을 학생별로 안전하게 복제(SkeletonUtils.clone)하고,
 * 바운딩 박스를 자동 계산해 키(약 2.18유닛) 및 바닥 접지(y=0)로 정규화한다.
 * - 내부 애니메이션 클립(Idle/Walk/Jump 등)이 있으면 AnimationMixer로 자동 매핑
 * - 정적 메시(.glb)여도 idle/walk/jump/happy/wave/speaking 폴백 모션을 부드럽게 적용
 */
export async function loadNormalizedGlbAvatar(
  glbUrl: string,
): Promise<NormalizedGlbAvatar | null> {
  const gltf = await loadRawGltf(glbUrl);
  if (!gltf || !gltf.scene) return null;

  const cloned = SkeletonUtils.clone(gltf.scene);
  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      // gltfCache 원본과 공유되는 지오메트리·텍스처가 개별 씬 언마운트 시 조기 해제되지 않도록 보호
      obj.userData.sharedGlbAsset = true;
    }
  });

  // 1) 바운딩 박스 자동 정규화 (Auto-Normalize: 키 통일 + 바닥 y=0 접지 + 중앙 정렬)
  const rawBox = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  rawBox.getSize(size);
  rawBox.getCenter(center);

  const height = Math.max(0.001, size.y);
  const scale = TARGET_AVATAR_HEIGHT / height;
  cloned.scale.multiplyScalar(scale);

  const scaledBox = new THREE.Box3().setFromObject(cloned);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  cloned.position.x -= scaledCenter.x;
  cloned.position.z -= scaledCenter.z;
  cloned.position.y -= scaledBox.min.y;

  const wrapper = new THREE.Group();
  wrapper.add(cloned);

  // 2) 애니메이션 클립 매핑 (있으면 AnimationMixer 연결)
  const clips = gltf.animations ?? [];
  const hasNativeClips = clips.length > 0;
  let mixer: THREE.AnimationMixer | null = null;
  const actions = new Map<GlbMotionState, THREE.AnimationAction>();

  if (hasNativeClips) {
    mixer = new THREE.AnimationMixer(cloned);
    const findClip = (patterns: RegExp[]) =>
      clips.find((c) => patterns.some((re) => re.test(c.name)));

    const idleClip = findClip([/idle/i, /stand/i, /breath/i]) ?? clips[0];
    const walkClip = findClip([/walk/i, /run/i, /move/i]) ?? idleClip;
    const jumpClip = findClip([/jump/i, /hop/i, /air/i]) ?? walkClip;
    const happyClip = findClip([/happy/i, /cheer/i, /dance/i, /victory/i]) ?? jumpClip;
    const waveClip = findClip([/wave/i, /hello/i, /hand/i, /raise/i]) ?? happyClip;

    actions.set('idle', mixer.clipAction(idleClip));
    actions.set('walk', mixer.clipAction(walkClip));
    actions.set('jump', mixer.clipAction(jumpClip));
    actions.set('happy', mixer.clipAction(happyClip));
    actions.set('wave', mixer.clipAction(waveClip));
    actions.set('speaking', mixer.clipAction(idleClip));
  }

  let currentState: GlbMotionState = 'idle';
  let elapsed = 0;

  const setMotionState = (next: GlbMotionState) => {
    if (next === currentState && hasNativeClips) return;
    const prevAction = actions.get(currentState);
    const nextAction = actions.get(next);
    currentState = next;
    if (nextAction && prevAction !== nextAction) {
      prevAction?.fadeOut(0.18);
      nextAction.reset().fadeIn(0.18).play();
    }
  };

  if (hasNativeClips) {
    actions.get('idle')?.play();
  }

  const updateMotion = (dt: number, state: GlbMotionState) => {
    elapsed += dt;
    if (state !== currentState) {
      setMotionState(state);
    }

    if (mixer && hasNativeClips) {
      mixer.update(dt);
      return;
    }

    // 애니메이션 클립이 없는 정적 .glb용 자연스러운 폴백 상태 머신
    if (state === 'idle') {
      wrapper.position.y = Math.sin(elapsed * 2.8) * 0.04;
      wrapper.rotation.set(0, Math.sin(elapsed * 1.1) * 0.06, 0);
      wrapper.scale.set(1, 1 + Math.sin(elapsed * 2.8) * 0.018, 1);
    } else if (state === 'walk') {
      const bounce = Math.abs(Math.sin(elapsed * 8.5));
      wrapper.position.y = bounce * 0.16;
      wrapper.rotation.set(0.06, Math.sin(elapsed * 4.25) * 0.12, Math.sin(elapsed * 8.5) * 0.08);
      wrapper.scale.set(1 + (1 - bounce) * 0.04, 1 + bounce * 0.05, 1);
    } else if (state === 'jump') {
      const cycle = (elapsed * 2.1) % 1;
      const arc = Math.sin(cycle * Math.PI);
      wrapper.position.y = arc * 0.62;
      wrapper.rotation.set(0, cycle * Math.PI * 2, 0);
      wrapper.scale.set(1 - arc * 0.06, 1 + arc * 0.09, 1 - arc * 0.06);
    } else if (state === 'happy' || state === 'wave') {
      const hop = Math.abs(Math.sin(elapsed * 6.5));
      wrapper.position.y = hop * 0.28;
      wrapper.rotation.set(0, Math.sin(elapsed * 4.5) * 0.22, Math.sin(elapsed * 7.5) * 0.14);
      wrapper.scale.set(1 + hop * 0.04, 1 + hop * 0.06, 1);
    } else if (state === 'speaking') {
      wrapper.position.y = Math.abs(Math.sin(elapsed * 5)) * 0.05;
      wrapper.rotation.set(Math.sin(elapsed * 7.5) * 0.12, 0, 0);
      wrapper.scale.set(1, 1, 1);
    }
  };

  return {
    group: wrapper,
    mixer,
    hasNativeClips,
    updateMotion,
    setMotionState,
  };
}
