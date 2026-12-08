import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, ArrowRight, ArrowUp, Heart } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import { playSoundEffect } from '../../domain/sound';
import type { StudentProfile } from '../../domain/types';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
} from '../avatar3d/avatarBuilder';

export interface SoloGameProps {
  student: StudentProfile;
  muted: boolean;
  onFinish: (result: { score: number; summary: string }) => void;
}

type RunnerEntityKind = 'obstacle' | 'coin' | 'star';

interface RunnerEntity {
  kind: RunnerEntityKind;
  lane: number;
  mesh: THREE.Object3D;
  collected: boolean;
}

const LANE_X = [-1.75, 0, 1.75];
const TOTAL_DURATION_SEC = 60;

/**
 * S1 · 3D 황금 달리기 (Three.js 60fps 3레인 3D 러너)
 * - 내 3D 풀바디 캐릭터(build3DAvatarRig)가 3인칭 시점으로 전력 질주
 * - 좌/우 3레인 이동 + 포물선 점프 + 3D 코인(+10)/무지개 별(+30) 수집 + 장애물 회피
 * - 하트 3개(피격 시 1.2초 무적 깜빡임) + 60초 완주
 */
export function SoloRunner3D({ student, muted, onFinish }: SoloGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState<number>(0);
  const [hearts, setHearts] = useState<number>(3);
  const [timeLeft, setTimeLeft] = useState<number>(TOTAL_DURATION_SEC);
  const [comboText, setComboText] = useState<string | null>(null);

  const laneRef = useRef<number>(1);
  const jumpVelRef = useRef<number>(0);
  const jumpYRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef<boolean>(false);

  const moveLeft = () => {
    laneRef.current = Math.max(0, laneRef.current - 1);
  };

  const moveRight = () => {
    laneRef.current = Math.min(2, laneRef.current + 1);
  };

  const triggerJump = () => {
    if (jumpYRef.current <= 0.02) {
      jumpVelRef.current = 11.2;
      playSoundEffect('pop', mutedRef.current);
    }
  };

  // 키보드 조작 (←, →, ↑/Space)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        moveLeft();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        moveRight();
      } else if (e.key === 'ArrowUp' || e.key === ' ' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        triggerJump();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Three.js 3D 러너 씬
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    const canvasHeight = 360;
    const width = Math.max(300, container.clientWidth || 640);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, canvasHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#F7F5F0', 18, 42);

    const camera = new THREE.PerspectiveCamera(48, width / canvasHeight, 0.1, 60);
    camera.position.set(0, 4.3, 6.2);
    camera.lookAt(0, 1.3, -6);

    scene.add(new THREE.HemisphereLight('#FFFDF8', '#86EFAC', 1.25));
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.15);
    sun.position.set(5, 10, 6);
    scene.add(sun);

    // 3레인 입체 도로 + 양옆 초록 잔디
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.3, 65),
      makeStandardMat('#EFECE4', { roughness: 0.8 }),
    );
    road.position.set(0, -0.15, -24);
    scene.add(road);

    for (const divX of [-0.9, 0.9]) {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.02, 65),
        makeStandardMat('#DDD7CC'),
      );
      line.position.set(divX, 0.01, -24);
      scene.add(line);
    }

    for (const side of [-1, 1]) {
      const grass = new THREE.Mesh(
        new THREE.BoxGeometry(10, 0.25, 65),
        makeStandardMat('#BBF7D0', { roughness: 0.85 }),
      );
      grass.position.set(side * 8.1, -0.18, -24);
      scene.add(grass);
    }

    // 스크롤되는 양옆 3D 나무들
    const sceneryTrees: THREE.Group[] = [];
    for (let i = 0; i < 14; i += 1) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8),
        makeStandardMat('#92400E'),
      );
      trunk.position.y = 0.45;
      tree.add(trunk);

      const foliage = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 1.7, 10),
        makeStandardMat(i % 2 === 0 ? '#16A34A' : '#22C55E'),
      );
      foliage.position.y = 1.55;
      tree.add(foliage);

      const side = i % 2 === 0 ? -1 : 1;
      tree.position.set(side * (4.3 + (i % 3) * 0.7), 0, -i * 4.2);
      scene.add(tree);
      sceneryTrees.push(tree);
    }

    // 내 3D 풀바디 캐릭터 (3인칭 시점: 앞을 향해 달림)
    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    rig.root.scale.setScalar(0.76);
    rig.root.rotation.y = Math.PI; // 도로 앞쪽(-Z)을 향해 질주
    rig.root.position.set(0, 0, 1.2);
    scene.add(rig.root);

    // 동적 엔티티(장애물/코인/별)
    const entities: RunnerEntity[] = [];
    let spawnCooldown = 0.7;
    let currentScore = 0;
    let currentHearts = 3;
    let coinsCollected = 0;
    let invulnSec = 0;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_DURATION_SEC;

    const spawnRow = () => {
      const obstacleLane = Math.floor(Math.random() * 3);
      // 나무 통나무 / 돌 블록 장애물
      const obsGroup = new THREE.Group();
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 1.32, 12),
        makeStandardMat('#92400E', { roughness: 0.75 }),
      );
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.36;
      obsGroup.add(log);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 0.14, 0.14),
        makeStandardMat('#D94826'),
      );
      stripe.position.set(0, 0.56, 0.28);
      obsGroup.add(stripe);

      obsGroup.position.set(LANE_X[obstacleLane], 0, -34);
      scene.add(obsGroup);
      entities.push({ kind: 'obstacle', lane: obstacleLane, mesh: obsGroup, collected: false });

      // 다른 레인에 코인 또는 무지개 별 배치
      const rewardLane = (obstacleLane + 1 + Math.floor(Math.random() * 2)) % 3;
      const isStar = Math.random() < 0.24;
      const rewardMesh = isStar
        ? new THREE.Mesh(
            new THREE.OctahedronGeometry(0.42),
            makeStandardMat('#D94826', { metalness: 0.35, roughness: 0.2 }),
          )
        : new THREE.Mesh(
            new THREE.CylinderGeometry(0.36, 0.36, 0.1, 18),
            makeStandardMat('#FACC15', { metalness: 0.5, roughness: 0.25 }),
          );
      if (!isStar) {
        rewardMesh.rotation.x = Math.PI / 2;
      }
      rewardMesh.position.set(LANE_X[rewardLane], isStar ? 1.1 : 0.65, -34);
      scene.add(rewardMesh);
      entities.push({
        kind: isStar ? 'star' : 'coin',
        lane: rewardLane,
        mesh: rewardMesh,
        collected: false,
      });
    };

    const handleResize = () => {
      if (!container) return;
      const nextW = Math.max(300, container.clientWidth || 640);
      camera.aspect = nextW / canvasHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, canvasHeight);
    };
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let prevNow = performance.now();

    const finishGame = (completed: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      playSoundEffect('finish', mutedRef.current);
      onFinishRef.current({
        score: currentScore,
        summary: completed
          ? `60초 완주 성공! 코인·별 ${coinsCollected}개를 모았어요!`
          : `멋지게 달렸어요! 코인·별 ${coinsCollected}개를 모았어요!`,
      });
    };

    const animate = (now: number) => {
      if (finishedRef.current) return;
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      elapsedTotal += dt;

      const remaining = Math.max(0, Math.ceil(TOTAL_DURATION_SEC - elapsedTotal));
      if (remaining !== lastSecReported) {
        lastSecReported = remaining;
        setTimeLeft(remaining);
        if (remaining <= 0) {
          finishGame(true);
          return;
        }
      }

      // 속도가 점진적으로 빨라짐 (초1~2학년이 즐기기 좋은 완만한 가속)
      const speed = 11.5 + Math.min(8.5, elapsedTotal * 0.15);

      // 캐릭터 좌우 레인 부드럽게 보간 + 중력 점프
      const targetX = LANE_X[laneRef.current];
      rig.root.position.x += (targetX - rig.root.position.x) * Math.min(1, dt * 14);

      if (jumpYRef.current > 0 || jumpVelRef.current > 0) {
        jumpYRef.current += jumpVelRef.current * dt;
        jumpVelRef.current -= 28 * dt;
        if (jumpYRef.current <= 0) {
          jumpYRef.current = 0;
          jumpVelRef.current = 0;
        }
      }
      rig.root.position.y = jumpYRef.current;

      // 전력 질주 팔·다리 스윙
      const stride = Math.sin(elapsedTotal * 14);
      rig.leftLegGroup.rotation.x = stride * 0.7;
      rig.rightLegGroup.rotation.x = -stride * 0.7;
      rig.rightArmPivot.rotation.x = -stride * 0.6;
      rig.leftArmPivot.rotation.x = stride * 0.6;

      // 피격 무적 깜빡임
      if (invulnSec > 0) {
        invulnSec = Math.max(0, invulnSec - dt);
        rig.root.visible = Math.floor(invulnSec * 14) % 2 === 0;
      } else {
        rig.root.visible = true;
      }

      // 배경 나무 스크롤
      for (const tree of sceneryTrees) {
        tree.position.z += speed * dt;
        if (tree.position.z > 6) {
          tree.position.z -= 58;
        }
      }

      // 장애물·코인 스폰
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        spawnRow();
        spawnCooldown = Math.max(0.68, 1.25 - elapsedTotal * 0.008);
      }

      // 엔티티 이동 및 충돌 판정
      for (let i = entities.length - 1; i >= 0; i -= 1) {
        const ent = entities[i];
        ent.mesh.position.z += speed * dt;
        if (ent.kind !== 'obstacle') {
          ent.mesh.rotation.y += dt * 3.8;
        }

        const dz = Math.abs(ent.mesh.position.z - rig.root.position.z);
        const dx = Math.abs(ent.mesh.position.x - rig.root.position.x);

        if (!ent.collected && dz < 0.9 && dx < 0.85) {
          if (ent.kind === 'obstacle') {
            if (jumpYRef.current < 0.75 && invulnSec <= 0) {
              ent.collected = true;
              currentHearts -= 1;
              invulnSec = 1.2;
              setHearts(currentHearts);
              setComboText('앗! 조심해요!');
              playSoundEffect('wrong', mutedRef.current);
              if (currentHearts <= 0) {
                finishGame(false);
                return;
              }
            }
          } else {
            ent.collected = true;
            ent.mesh.visible = false;
            const gain = ent.kind === 'star' ? 30 : 10;
            currentScore += gain;
            coinsCollected += 1;
            setScore(currentScore);
            setComboText(ent.kind === 'star' ? '무지개 별 +30점!' : '황금 코인 +10점!');
            playSoundEffect(ent.kind === 'star' ? 'boost' : 'correct', mutedRef.current);
          }
        }

        if (ent.mesh.position.z > 6 || (ent.collected && ent.kind !== 'obstacle')) {
          scene.remove(ent.mesh);
          disposeObject3D(ent.mesh);
          entities.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      rig.cancelFaceLoad();
      window.removeEventListener('resize', handleResize);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student]);

  return (
    <div className="flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-4">
      {/* 상단 HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-5 w-5 ${
                i < hearts
                  ? 'fill-[var(--accent)] text-[var(--accent)]'
                  : 'text-[var(--border)]'
              }`}
              aria-hidden="true"
            />
          ))}
        </div>

        <div className="flex items-center gap-3 text-sm font-extrabold tabular-nums">
          <span className="text-[var(--accent)]">점수 {score}점</span>
          <span className="rounded border border-[#18181B] bg-[var(--bg)] px-2.5 py-0.5 text-[var(--text)]">
            {timeLeft}초
          </span>
        </div>
      </div>

      {/* 3D 러너 캔버스 */}
      <div className="relative overflow-hidden rounded border-2 border-[#18181B] bg-[var(--bg)]">
        <div ref={containerRef} className="h-[360px] w-full" />
        {comboText && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded border border-[#18181B] bg-[var(--surface)]/95 px-3 py-1 text-xs font-extrabold text-[var(--accent)]">
            {comboText}
          </div>
        )}
      </div>

      {/* 하단 대형 터치 컨트롤러 */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={moveLeft}
          className="inline-flex min-h-[72px] items-center justify-center gap-1.5 rounded border-2 border-[#18181B] bg-[var(--bg)] text-base font-extrabold text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
        >
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          <span>왼쪽</span>
        </button>

        <button
          type="button"
          onClick={triggerJump}
          className="inline-flex min-h-[72px] items-center justify-center gap-1.5 rounded border-2 border-[var(--accent)] bg-[var(--accent)] text-base font-extrabold text-white active:scale-95"
        >
          <ArrowUp className="h-6 w-6" aria-hidden="true" />
          <span>점프!</span>
        </button>

        <button
          type="button"
          onClick={moveRight}
          className="inline-flex min-h-[72px] items-center justify-center gap-1.5 rounded border-2 border-[#18181B] bg-[var(--bg)] text-base font-extrabold text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
        >
          <span>오른쪽</span>
          <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
