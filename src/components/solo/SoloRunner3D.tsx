import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, ArrowRight, ArrowUp, Clock, Heart, Star } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
  playGameOverSfx,
  playHitSfx,
  playJumpSfx,
  playSoundEffect,
} from '../../domain/sound';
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

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
}

interface FloatingPopup {
  id: number;
  text: string;
  tone: 'coin' | 'star' | 'hit';
  xPct: number;
}

const LANE_X = [-1.75, 0, 1.75];
const LANE_XPCT = [26, 50, 74];
const TOTAL_DURATION_SEC = 60;
const BASE_SCALE = 0.76;

function enableCastShadow(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
    }
  });
}

/**
 * S1 · 3D 황금 달리기 (Three.js 60fps Game Feel / Juice 풀버전)
 * - 실시간 PCFSoftShadowMap 그림자 + Hemisphere/Directional 조명
 * - 캔버스 어디든 클릭/터치 또는 스페이스바 점프 + 좌/우 3레인 이동
 * - 40ms Hit-stop + 지수 감쇠 Camera Shake + Vector3.lerp 카메라 추적
 * - Squash & Stretch 탄성 변형 + 16개 3D Particle Burst + 다중 Floating Text
 * - Forgiving Hitbox(시각 크기 대비 15% 축소) + Procedural Web Audio SFX
 */
export function SoloRunner3D({ student, muted, onFinish }: SoloGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState<number>(0);
  const [hearts, setHearts] = useState<number>(3);
  const [combo, setCombo] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(TOTAL_DURATION_SEC);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);

  const laneRef = useRef<number>(1);
  const jumpVelRef = useRef<number>(0);
  const jumpYRef = useRef<number>(0);
  const wasAirborneRef = useRef<boolean>(false);
  const scaleRef = useRef<THREE.Vector3>(
    new THREE.Vector3(BASE_SCALE, BASE_SCALE, BASE_SCALE),
  );
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef<boolean>(false);
  const popupIdRef = useRef<number>(1);

  const pushPopup = (text: string, tone: FloatingPopup['tone'], laneIndex: number) => {
    const id = popupIdRef.current++;
    const xPct = LANE_XPCT[laneIndex] ?? 50;
    setPopups((prev) => [...prev.slice(-5), { id, text, tone, xPct }]);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 780);
  };

  const moveLeft = () => {
    laneRef.current = Math.max(0, laneRef.current - 1);
  };

  const moveRight = () => {
    laneRef.current = Math.min(2, laneRef.current + 1);
  };

  const triggerJump = () => {
    if (finishedRef.current) return;
    if (jumpYRef.current <= 0.02) {
      jumpVelRef.current = 11.4;
      wasAirborneRef.current = true;
      // Squash & Stretch: 점프 이륙 시 세로로 늘림
      scaleRef.current.set(0.82, 1.24, 0.82);
      playJumpSfx(mutedRef.current);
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
      } else if (
        e.key === 'ArrowUp' ||
        e.key === ' ' ||
        e.key === 'w' ||
        e.key === 'W'
      ) {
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

    finishedRef.current = false;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const canvasHeight = 360;
    const width = Math.max(300, container.clientWidth || 640);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, canvasHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#F7F5F0', 18, 42);

    const camera = new THREE.PerspectiveCamera(48, width / canvasHeight, 0.1, 60);
    const cameraBasePos = new THREE.Vector3(0, 4.2, 6.2);
    const cameraTargetPos = new THREE.Vector3(0, 4.2, 6.2);
    camera.position.copy(cameraBasePos);
    camera.lookAt(0, 1.3, -6);

    // 조명 + 실시간 그림자
    scene.add(new THREE.HemisphereLight('#FFFDF8', '#86EFAC', 1.15));
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.25);
    sun.position.set(6, 13, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 42;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -22;
    scene.add(sun);

    // 3레인 입체 도로 + 양옆 초록 잔디 (receiveShadow = true)
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.3, 65),
      makeStandardMat('#EFECE4', { roughness: 0.82 }),
    );
    road.position.set(0, -0.15, -24);
    road.receiveShadow = true;
    scene.add(road);

    for (const divX of [-0.9, 0.9]) {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.02, 65),
        makeStandardMat('#DDD7CC'),
      );
      line.position.set(divX, 0.01, -24);
      line.receiveShadow = true;
      scene.add(line);
    }

    for (const side of [-1, 1]) {
      const grass = new THREE.Mesh(
        new THREE.BoxGeometry(10, 0.25, 65),
        makeStandardMat('#BBF7D0', { roughness: 0.88 }),
      );
      grass.position.set(side * 8.1, -0.18, -24);
      grass.receiveShadow = true;
      scene.add(grass);
    }

    // 스크롤되는 양옆 3D 나무들 (castShadow = true)
    const sceneryTrees: THREE.Group[] = [];
    for (let i = 0; i < 14; i += 1) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8),
        makeStandardMat('#92400E'),
      );
      trunk.position.y = 0.45;
      trunk.castShadow = true;
      tree.add(trunk);

      const foliage = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 1.7, 10),
        makeStandardMat(i % 2 === 0 ? '#16A34A' : '#22C55E'),
      );
      foliage.position.y = 1.55;
      foliage.castShadow = true;
      tree.add(foliage);

      const side = i % 2 === 0 ? -1 : 1;
      tree.position.set(side * (4.3 + (i % 3) * 0.7), 0, -i * 4.2);
      scene.add(tree);
      sceneryTrees.push(tree);
    }

    // 내 3D 풀바디 캐릭터
    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    enableCastShadow(rig.root);
    rig.root.scale.setScalar(BASE_SCALE);
    rig.root.rotation.y = Math.PI; // 도로 앞쪽(-Z)을 향해 질주
    rig.root.position.set(0, 0, 1.2);
    scene.add(rig.root);

    // 3D 파티클 버스트 풀
    const particles: BurstParticle[] = [];
    const octaGeo = new THREE.OctahedronGeometry(0.14);
    const boxGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);

    const spawnBurst = (pos: THREE.Vector3, colors: string[], count = 16) => {
      for (let i = 0; i < count; i += 1) {
        const mat = makeStandardMat(colors[i % colors.length], {
          roughness: 0.35,
          metalness: 0.2,
        });
        const mesh = new THREE.Mesh(i % 2 === 0 ? octaGeo : boxGeo, mat);
        mesh.castShadow = true;
        mesh.position.copy(pos);
        scene.add(mesh);

        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 2.4 + Math.random() * 3.4;
        particles.push({
          mesh,
          vx: Math.cos(angle) * spd,
          vy: 3.2 + Math.random() * 3.8,
          vz: Math.sin(angle) * spd,
          rx: (Math.random() - 0.5) * 10,
          ry: (Math.random() - 0.5) * 10,
          life: 0,
          maxLife: 0.52 + Math.random() * 0.24,
        });
      }
    };

    // 동적 엔티티(장애물/코인/별)
    const entities: RunnerEntity[] = [];
    let spawnCooldown = 0.7;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let coinsCollected = 0;
    let invulnSec = 0;
    let hitStopSec = 0;
    let shake = 0;
    let exprTimer = 0;
    let activeExpr: 'happy' | 'hit' = 'happy';
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_DURATION_SEC;

    const restScale = new THREE.Vector3(BASE_SCALE, BASE_SCALE, BASE_SCALE);

    const spawnRow = () => {
      const obstacleLane = Math.floor(Math.random() * 3);
      const obsGroup = new THREE.Group();
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 1.32, 12),
        makeStandardMat('#92400E', { roughness: 0.75 }),
      );
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.36;
      log.castShadow = true;
      obsGroup.add(log);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 0.14, 0.14),
        makeStandardMat('#D94826'),
      );
      stripe.position.set(0, 0.56, 0.28);
      stripe.castShadow = true;
      obsGroup.add(stripe);

      obsGroup.position.set(LANE_X[obstacleLane], 0, -34);
      scene.add(obsGroup);
      entities.push({
        kind: 'obstacle',
        lane: obstacleLane,
        mesh: obsGroup,
        collected: false,
      });

      const rewardLane = (obstacleLane + 1 + Math.floor(Math.random() * 2)) % 3;
      const isStar = Math.random() < 0.26;
      const rewardMesh = isStar
        ? new THREE.Mesh(
            new THREE.OctahedronGeometry(0.42),
            makeStandardMat('#D94826', { metalness: 0.35, roughness: 0.2 }),
          )
        : new THREE.Mesh(
            new THREE.CylinderGeometry(0.36, 0.36, 0.1, 18),
            makeStandardMat('#FACC15', { metalness: 0.5, roughness: 0.25 }),
          );
      rewardMesh.castShadow = true;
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
      if (completed) {
        playSoundEffect('finish', mutedRef.current);
      } else {
        playGameOverSfx(mutedRef.current);
      }
      onFinishRef.current({
        score: currentScore,
        summary: completed
          ? `60초 완주 성공! 코인·별 ${coinsCollected}개를 모았어요!`
          : `멋지게 달렸어요! 코인·별 ${coinsCollected}개를 모았어요!`,
      });
    };

    const animate = (now: number) => {
      if (finishedRef.current) return;
      const rawDt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;

      // 40ms Hit-stop: 물리 업데이트 일시 정지 (카메라 쉐이크·렌더만 유지)
      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        shake *= Math.exp(-10 * rawDt);
        camera.position.set(
          cameraBasePos.x + (Math.random() - 0.5) * shake,
          cameraBasePos.y + (Math.random() - 0.5) * shake,
          cameraBasePos.z,
        );
        camera.lookAt(rig.root.position.x * 0.25, 1.3, -6);
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
        return;
      }

      const dt = rawDt;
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

      const speed = 11.5 + Math.min(8.5, elapsedTotal * 0.15);

      // 캐릭터 좌우 레인 부드럽게 보간 + 중력 점프 + 착지 Squash
      const targetX = LANE_X[laneRef.current];
      rig.root.position.x += (targetX - rig.root.position.x) * Math.min(1, dt * 15);

      if (jumpYRef.current > 0 || jumpVelRef.current > 0) {
        jumpYRef.current += jumpVelRef.current * dt;
        jumpVelRef.current -= 28 * dt;
        if (jumpYRef.current <= 0) {
          jumpYRef.current = 0;
          jumpVelRef.current = 0;
          if (wasAirborneRef.current) {
            wasAirborneRef.current = false;
            // Squash & Stretch: 착지 순간 납작하게 눌림
            scaleRef.current.set(1.26, 0.74, 1.26);
          }
        }
      }
      rig.root.position.y = jumpYRef.current;

      // Squash & Stretch 탄성 복원
      scaleRef.current.lerp(restScale, Math.min(1, dt * 14));
      rig.root.scale.copy(scaleRef.current);

      // 전력 질주 팔·다리 스윙
      const stride = Math.sin(elapsedTotal * 14);
      rig.leftLegGroup.rotation.x = stride * 0.72;
      rig.rightLegGroup.rotation.x = -stride * 0.72;
      rig.rightArmPivot.rotation.x = -stride * 0.62;
      rig.leftArmPivot.rotation.x = stride * 0.62;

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
          ent.mesh.rotation.y += dt * 4.2;
        }

        const dz = Math.abs(ent.mesh.position.z - rig.root.position.z);
        const dx = Math.abs(ent.mesh.position.x - rig.root.position.x);

        if (!ent.collected) {
          if (ent.kind === 'obstacle') {
            // Forgiving Hitbox (시각 크기 대비 15% 축소)
            if (dx < 0.56 && dz < 0.55 && jumpYRef.current < 0.61 && invulnSec <= 0) {
              ent.collected = true;
              currentHearts -= 1;
              currentCombo = 0;
              invulnSec = 1.2;
              hitStopSec = 0.04;
              shake = 0.42;
              exprTimer = 0.65;
              activeExpr = 'hit';
              scaleRef.current.set(1.32, 0.68, 1.32);
              setHearts(currentHearts);
              setCombo(0);
              pushPopup('앗!', 'hit', laneRef.current);
              spawnBurst(
                new THREE.Vector3(rig.root.position.x, 0.7, rig.root.position.z),
                ['#D94826', '#92400E', '#FACC15'],
                16,
              );
              playHitSfx(mutedRef.current);
              if (currentHearts <= 0) {
                finishGame(false);
                return;
              }
            }
          } else if (dz < 0.95 && dx < 0.92) {
            ent.collected = true;
            ent.mesh.visible = false;
            currentCombo += 1;
            const isStar = ent.kind === 'star';
            const gain = isStar ? 30 : 10;
            currentScore += gain;
            coinsCollected += 1;
            hitStopSec = 0.04;
            shake = isStar ? 0.16 : 0.06;
            exprTimer = 0.55;
            activeExpr = 'happy';
            setScore(currentScore);
            setCombo(currentCombo);
            pushPopup(
              isStar
                ? 'STAR +30!'
                : currentCombo >= 3
                  ? `${currentCombo} COMBO!`
                  : '+10',
              isStar ? 'star' : 'coin',
              laneRef.current,
            );
            spawnBurst(
              ent.mesh.position.clone(),
              isStar
                ? ['#D94826', '#FACC15', '#38BDF8', '#22C55E']
                : ['#FACC15', '#FDE047', '#FFFFFF'],
              16,
            );
            playCollectSfx(currentCombo, mutedRef.current);
          }
        }

        if (ent.mesh.position.z > 6 || (ent.collected && ent.kind !== 'obstacle')) {
          scene.remove(ent.mesh);
          disposeObject3D(ent.mesh);
          entities.splice(i, 1);
        }
      }

      // 3D Particle Burst 물리 업데이트
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const pt = particles[i];
        pt.life += dt;
        pt.vy -= 14 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.rotation.x += pt.rx * dt;
        pt.mesh.rotation.y += pt.ry * dt;
        const p = pt.life / pt.maxLife;
        pt.mesh.scale.setScalar(Math.max(0.05, 1 - p));
        if (pt.life >= pt.maxLife) {
          scene.remove(pt.mesh);
          (pt.mesh.material as THREE.Material).dispose();
          particles.splice(i, 1);
        }
      }

      // Vector3.lerp 카메라 추적 + 지수 감쇠 Camera Shake
      cameraTargetPos.set(
        rig.root.position.x * 0.45,
        4.2 + jumpYRef.current * 0.35,
        6.2,
      );
      cameraBasePos.lerp(cameraTargetPos, Math.min(1, dt * 7));
      shake *= Math.exp(-12 * dt);
      camera.position.set(
        cameraBasePos.x + (Math.random() - 0.5) * shake,
        cameraBasePos.y + (Math.random() - 0.5) * shake,
        cameraBasePos.z,
      );
      camera.lookAt(rig.root.position.x * 0.25, 1.3, -6);

      // 실시간 표정 애니메이션 (피격/획득/점프/자동 눈 깜빡임)
      if (exprTimer > 0) {
        exprTimer = Math.max(0, exprTimer - dt);
        rig.setExpression(activeExpr);
      } else if (jumpYRef.current > 0.05) {
        rig.setExpression('jump');
      } else if (elapsedTotal % 3.2 < 0.13) {
        rig.setExpression('blink');
      } else {
        rig.setExpression('idle');
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      rig.cancelFaceLoad();
      window.removeEventListener('resize', handleResize);
      octaGeo.dispose();
      boxGeo.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student]);

  return (
    <div className="flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-4">
      {/* 간결한 아이콘 + 큰 숫자 HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
        <div className="flex items-center gap-1.5" aria-label={`남은 하트 ${hearts}개`}>
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-6 w-6 transition-transform ${
                i < hearts
                  ? 'scale-100 fill-[var(--accent)] text-[var(--accent)]'
                  : 'scale-90 text-[var(--border)]'
              }`}
              aria-hidden="true"
            />
          ))}
        </div>

        <div className="flex items-center gap-3 font-extrabold tabular-nums">
          {combo >= 2 && (
            <span className="rounded border border-[#18181B] bg-[#FACC15] px-2 py-0.5 text-xs text-[#18181B]">
              {combo} COMBO
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-xl text-[var(--accent)]">
            <Star className="h-5 w-5 fill-current" aria-hidden="true" />
            <span>{score}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-[#18181B] bg-[var(--bg)] px-2.5 py-0.5 text-base text-[var(--text)]">
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>{timeLeft}</span>
          </span>
        </div>
      </div>

      {/* 3D 러너 캔버스 (어디든 터치/클릭 시 즉각 점프!) */}
      <div className="relative overflow-hidden rounded border-2 border-[#18181B] bg-[var(--bg)]">
        <div
          ref={containerRef}
          onPointerDown={triggerJump}
          className="h-[360px] w-full cursor-pointer touch-none"
          aria-label="3D 황금 달리기 화면 — 터치하면 점프합니다"
        />

        {/* 다중 Floating Text 콤보 팝업 */}
        {popups.map((popup) => (
          <div
            key={popup.id}
            className={`pointer-events-none absolute top-1/3 -translate-x-1/2 animate-bounce rounded border border-[#18181B] px-2.5 py-1 text-sm font-extrabold tabular-nums ${
              popup.tone === 'hit'
                ? 'bg-[#18181B] text-white'
                : popup.tone === 'star'
                  ? 'bg-[#FACC15] text-[#18181B]'
                  : 'bg-[var(--surface)] text-[var(--accent)]'
            }`}
            style={{ left: `${popup.xPct}%` }}
          >
            {popup.text}
          </div>
        ))}
      </div>

      {/* 하단 대형 터치 컨트롤러 */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            moveLeft();
          }}
          className="inline-flex min-h-[72px] touch-none items-center justify-center gap-1.5 rounded border-2 border-[#18181B] bg-[var(--bg)] text-base font-extrabold text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
        >
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          <span>왼쪽</span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            triggerJump();
          }}
          className="inline-flex min-h-[72px] touch-none items-center justify-center gap-1.5 rounded border-2 border-[var(--accent)] bg-[var(--accent)] text-base font-extrabold text-white active:scale-95"
        >
          <ArrowUp className="h-6 w-6" aria-hidden="true" />
          <span>점프!</span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            moveRight();
          }}
          className="inline-flex min-h-[72px] touch-none items-center justify-center gap-1.5 rounded border-2 border-[#18181B] bg-[var(--bg)] text-base font-extrabold text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
        >
          <span>오른쪽</span>
          <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
