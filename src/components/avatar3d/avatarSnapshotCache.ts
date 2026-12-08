import * as THREE from 'three';
import type { AvatarEquipment, StudentProfile } from '../../domain/types';
import { build3DAvatarRig, disposeObject3D } from './avatarBuilder';

const SNAPSHOT_WIDTH = 280;
const SNAPSHOT_HEIGHT = 340;
const MAX_CACHE_ENTRIES = 60;

let sharedRenderer: THREE.WebGLRenderer | null = null;
let webglUnavailable = false;
const snapshotCache = new Map<string, string>();
const inFlightMap = new Map<string, Promise<string | null>>();

function getSharedRenderer(): THREE.WebGLRenderer | null {
  if (webglUnavailable || typeof document === 'undefined') {
    return null;
  }
  if (sharedRenderer) {
    return sharedRenderer;
  }
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    sharedRenderer = renderer;
    return renderer;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

function quickHash(str: string | null): string {
  if (!str) return 'none';
  const len = str.length;
  const head = str.slice(0, 24);
  const mid = str.slice(Math.floor(len / 2), Math.floor(len / 2) + 24);
  const tail = str.slice(-24);
  return `${len}:${head}:${mid}:${tail}`;
}

export function getAvatarSnapshotCacheKey(
  student: StudentProfile,
  equipment: AvatarEquipment,
): string {
  return `${student.id}|${student.avatarMode ?? 'procedural'}|${quickHash(student.glbUrl ?? null)}|${quickHash(student.photoDataUrl)}|${student.shirtColor}|${JSON.stringify(student.avatarTraits ?? null)}|${JSON.stringify(equipment)}`;
}

/**
 * 단 1개의 공유 오프스크린 WebGLRenderer로 3D 풀바디 아바타 투명 PNG 스냅샷을 생성·캐시한다.
 * - WebGL 미지원/테스트 환경에서는 null을 반환해 2D 안전 폴백을 유도한다.
 */
export function render3DAvatarSnapshot(
  student: StudentProfile,
  equipment: AvatarEquipment,
): Promise<string | null> {
  const key = getAvatarSnapshotCacheKey(student, equipment);
  const cached = snapshotCache.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  const pending = inFlightMap.get(key);
  if (pending) {
    return pending;
  }

  const task = (async (): Promise<string | null> => {
    const renderer = getSharedRenderer();
    if (!renderer) {
      return null;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      34,
      SNAPSHOT_WIDTH / SNAPSHOT_HEIGHT,
      0.1,
      40,
    );
    camera.position.set(0, 1.38, 4.7);
    camera.lookAt(0, 1.24, 0);

    const hemiLight = new THREE.HemisphereLight('#FFFDF8', '#DDD7CC', 1.2);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.15);
    keyLight.position.set(2.8, 5, 4.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FBEAE5', 0.55);
    rimLight.position.set(-3, 3, -3);
    scene.add(rimLight);

    const rig = build3DAvatarRig({ student, equipment });
    // 살짝 입체 각도로 포즈 잡기
    rig.root.rotation.y = 0.14;
    rig.rightArmPivot.rotation.z = 0.12;
    rig.leftArmPivot.rotation.z = -0.12;
    scene.add(rig.root);

    try {
      await rig.faceReady;
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');

      if (snapshotCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = snapshotCache.keys().next().value;
        if (firstKey) snapshotCache.delete(firstKey);
      }
      snapshotCache.set(key, dataUrl);
      return dataUrl;
    } catch {
      return null;
    } finally {
      rig.cancelFaceLoad();
      disposeObject3D(scene);
    }
  })();

  inFlightMap.set(key, task);
  task.finally(() => {
    inFlightMap.delete(key);
  });

  return task;
}
