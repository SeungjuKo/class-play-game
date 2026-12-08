import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Layers, Sparkles } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
  playGameOverSfx,
  playHitSfx,
  playSoundEffect,
} from '../../domain/sound';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
} from '../avatar3d/avatarBuilder';
import type { SoloGameProps } from './SoloRunner3D';

const BLOCK_HEIGHT = 0.44;
const BASE_SIZE = 3.2;
const MAX_LEVEL = 25;
const PERFECT_TOLERANCE = 0.18;
const SWING_LIMIT = 3.3;

const RAINBOW_COLORS = [
  '#D94826',
  '#EA580C',
  '#EAB308',
  '#16A34A',
  '#0EA5E9',
  '#2563EB',
  '#7C3AED',
  '#EC4899',
];

interface StackedBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  mesh: THREE.Mesh;
}

interface FallingPiece {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  life: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

/**
 * S4 · 3D 무지개 블록 쌓기 (Three.js 60fps)
 * - X축·Z축을 번갈아 미끄러지는 입체 3D 블록을 터치/스페이스/버튼으로 정지·적층
 * - 오차가 0.18 미만이면 PERFECT! +25점 + 3D 충격파 링 + 블록 번쩍임
 * - 삐져나온 부분은 실제 크기만큼 잘려나가 중력으로 회전 낙하
 * - 내 3D 풀바디 아바타(build3DAvatarRig)가 맨 꼭대기 블록 위로 깡총 점프
 */
export function SoloStack3D({ student, muted, onFinish }: SoloGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState<number>(0);
  const [level, setLevel] = useState<number>(0);
  const [perfectStreak, setPerfectStreak] = useState<number>(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef<boolean>(false);

  const dropHandlerRef = useRef<(() => void) | null>(null);

  const triggerDrop = () => {
    dropHandlerRef.current?.();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault();
        dropHandlerRef.current?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    finishedRef.current = false;
    let rafId = 0;
    let finishTimer = 0;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(340, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#DFF1FA');
    scene.fog = new THREE.Fog('#DFF1FA', 16, 36);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(5.6, 5.2, 5.6);
    camera.lookAt(0, 1.4, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 조명
    scene.add(new THREE.AmbientLight('#FFF9EE', 0.95));
    const dirLight = new THREE.DirectionalLight('#FFFFFF', 1.15);
    dirLight.position.set(7, 14, 6);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.left = -8;
    dirLight.shadow.camera.right = 8;
    dirLight.shadow.camera.top = 12;
    dirLight.shadow.camera.bottom = -8;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight('#FDE68A', 0.4);
    fillLight.position.set(-6, 6, -4);
    scene.add(fillLight);

    // 바닥 잔디 받침대 + 구름 장식
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(8, 8.5, 1.2, 32),
      makeStandardMat('#86C67C', { roughness: 0.85 }),
    );
    ground.position.set(0, -0.6, 0);
    ground.receiveShadow = true;
    scene.add(ground);

    const cloudGroup = new THREE.Group();
    const cloudMat = makeStandardMat('#FFFFFF', { roughness: 0.95 });
    const cloudCoords = [
      [-6.5, 5.5, -5.5],
      [6.5, 8.2, -6.2],
      [-5.5, 11.5, 4.5],
      [5.8, 14.5, -4.5],
    ];
    for (const [cx, cy, cz] of cloudCoords) {
      const c = new THREE.Group();
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), cloudMat);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), cloudMat);
      s2.position.set(0.75, -0.1, 0);
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), cloudMat);
      s3.position.set(-0.7, -0.14, 0.1);
      c.add(s1, s2, s3);
      c.position.set(cx, cy, cz);
      cloudGroup.add(c);
    }
    scene.add(cloudGroup);

    // 0층 고정 토대 블록
    const baseMat = makeStandardMat('#44403C', { roughness: 0.72 });
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_SIZE, BLOCK_HEIGHT, BASE_SIZE),
      baseMat,
    );
    baseMesh.position.set(0, BLOCK_HEIGHT * 0.5, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    scene.add(baseMesh);

    const stack: StackedBlock[] = [
      {
        x: 0,
        z: 0,
        w: BASE_SIZE,
        d: BASE_SIZE,
        y: BLOCK_HEIGHT * 0.5,
        mesh: baseMesh,
      },
    ];

    const fallingPieces: FallingPiece[] = [];
    const shockRings: ShockRing[] = [];

    // 내 3D 풀바디 아바타 (꼭대기 위에서 점프)
    const equipment = getStudentEquipment(student);
    const rig = build3DAvatarRig({ student, equipment });
    rig.root.scale.setScalar(0.68);
    rig.root.position.set(0, BLOCK_HEIGHT, 0);
    rig.root.rotation.y = Math.PI * 0.25;
    scene.add(rig.root);

    let avatarX = 0;
    let avatarZ = 0;
    let avatarBaseY = BLOCK_HEIGHT;
    let avatarJumpY = 0;
    let avatarJumpVel = 0;
    let cheerTimer = 0;

    let currentScore = 0;
    let currentLevel = 0;
    let perfectCount = 0;
    let streak = 0;
    let hitStopSec = 0;
    let shake = 0;
    let exprTimer = 0;
    let activeExpr: 'happy' | 'hit' = 'happy';
    let flashBlock: THREE.Mesh | null = null;
    let flashTimer = 0;
    let feedbackTimer = 0;

    // 현재 슬라이딩 중인 블록 상태
    let activeMesh: THREE.Mesh | null = null;
    let activeAxis: 'x' | 'z' = 'x';
    let activeDir = 1;
    let activeSpeed = 2.5;
    let activeW = BASE_SIZE;
    let activeD = BASE_SIZE;
    let activeColor = RAINBOW_COLORS[0];

    const spawnNextBlock = () => {
      const top = stack[stack.length - 1];
      const nextIdx = stack.length; // 1부터 시작
      activeAxis = nextIdx % 2 === 1 ? 'x' : 'z';
      activeDir = nextIdx % 2 === 1 ? 1 : -1;
      activeSpeed = 2.5 + Math.min(2.6, nextIdx * 0.11);
      activeW = top.w;
      activeD = top.d;
      activeColor = RAINBOW_COLORS[(nextIdx - 1) % RAINBOW_COLORS.length];

      const mat = new THREE.MeshStandardMaterial({
        color: activeColor,
        roughness: 0.48,
        metalness: 0.08,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0,
      });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(activeW, BLOCK_HEIGHT, activeD),
        mat,
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const y = BLOCK_HEIGHT * (nextIdx + 0.5);
      mesh.position.set(
        activeAxis === 'x' ? -SWING_LIMIT : top.x,
        y,
        activeAxis === 'z' ? SWING_LIMIT : top.z,
      );
      scene.add(mesh);
      activeMesh = mesh;
    };

    const spawnShockRing = (x: number, y: number, z: number, radius: number) => {
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#FACC15',
        transparent: true,
        opacity: 0.9,
      });
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(Math.max(0.8, radius * 0.6), 0.07, 10, 28),
        ringMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y, z);
      scene.add(ring);
      shockRings.push({ mesh: ring, life: 0, maxLife: 0.45 });
    };

    const showFeedback = (text: string) => {
      setFeedback(text);
      feedbackTimer = 0.85;
    };

    const finishGame = (completed: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      if (completed) {
        playSoundEffect('finish', mutedRef.current);
      } else {
        playGameOverSfx(mutedRef.current);
      }
      const finalScore = currentScore;
      const summary = completed
        ? `최고 ${MAX_LEVEL}층 완주! 퍼펙트 ${perfectCount}회 · ${finalScore}점`
        : `${currentLevel}층 탑 완성 · 퍼펙트 ${perfectCount}회 · ${finalScore}점`;
      finishTimer = window.setTimeout(() => {
        onFinishRef.current({ score: finalScore, summary });
      }, 650);
    };

    const handleDrop = () => {
      if (finishedRef.current || !activeMesh) return;
      const top = stack[stack.length - 1];
      const curMesh = activeMesh;
      activeMesh = null;

      const curPos = activeAxis === 'x' ? curMesh.position.x : curMesh.position.z;
      const prevPos = activeAxis === 'x' ? top.x : top.z;
      const prevSize = activeAxis === 'x' ? top.w : top.d;
      const delta = curPos - prevPos;
      const absDelta = Math.abs(delta);

      // 완전 빗나감
      if (absDelta >= prevSize) {
        fallingPieces.push({
          mesh: curMesh,
          vx: activeAxis === 'x' ? Math.sign(delta) * 1.4 : 0,
          vy: -0.5,
          vz: activeAxis === 'z' ? Math.sign(delta) * 1.4 : 0,
          rx: activeAxis === 'z' ? Math.sign(delta) * 2.5 : 0.4,
          rz: activeAxis === 'x' ? -Math.sign(delta) * 2.5 : 0.4,
          life: 0,
        });
        showFeedback('앗! 블록이 떨어졌어요');
        hitStopSec = 0.04;
        shake = 0.36;
        exprTimer = 0.8;
        activeExpr = 'hit';
        playHitSfx(mutedRef.current);
        finishGame(false);
        return;
      }

      const y = curMesh.position.y;
      let placedX = top.x;
      let placedZ = top.z;
      let placedW = top.w;
      let placedD = top.d;

      // PERFECT 판정
      if (absDelta < PERFECT_TOLERANCE) {
        curMesh.position.set(top.x, y, top.z);
        streak += 1;
        perfectCount += 1;
        const gained = 25 + Math.min(25, (streak - 1) * 5);
        currentScore += gained;
        setPerfectStreak(streak);
        setScore(currentScore);
        hitStopSec = 0.04;
        shake = 0.18;
        exprTimer = 0.65;
        activeExpr = 'happy';
        playCollectSfx(streak + 2, mutedRef.current);
        spawnShockRing(top.x, y + BLOCK_HEIGHT * 0.5, top.z, Math.max(top.w, top.d));
        flashBlock = curMesh;
        flashTimer = 0.25;
        showFeedback(streak >= 2 ? `PERFECT! x${streak} +${gained}` : `PERFECT! +${gained}`);
      } else {
        // 부분 적층 + 잘려나가는 3D 조각
        streak = 0;
        setPerfectStreak(0);
        const overlap = prevSize - absDelta;
        const newCenter = prevPos + delta * 0.5;
        const cutSize = absDelta;
        const cutCenter =
          newCenter + Math.sign(delta) * (overlap * 0.5 + cutSize * 0.5);

        // 기존 이동 메쉬 제거 후 정확한 크기의 고정 메쉬 + 낙하 조각 생성
        scene.remove(curMesh);
        curMesh.geometry.dispose();
        (curMesh.material as THREE.Material).dispose();

        if (activeAxis === 'x') {
          placedX = newCenter;
          placedW = overlap;
        } else {
          placedZ = newCenter;
          placedD = overlap;
        }

        const placedMat = new THREE.MeshStandardMaterial({
          color: activeColor,
          roughness: 0.48,
          metalness: 0.08,
        });
        const placedMesh = new THREE.Mesh(
          new THREE.BoxGeometry(placedW, BLOCK_HEIGHT, placedD),
          placedMat,
        );
        placedMesh.position.set(placedX, y, placedZ);
        placedMesh.castShadow = true;
        placedMesh.receiveShadow = true;
        scene.add(placedMesh);

        // 잘려나간 조각
        const cutW = activeAxis === 'x' ? cutSize : placedD;
        const cutD = activeAxis === 'z' ? cutSize : placedW;
        const cutMesh = new THREE.Mesh(
          new THREE.BoxGeometry(
            activeAxis === 'x' ? cutW : placedW,
            BLOCK_HEIGHT,
            activeAxis === 'z' ? cutD : placedD,
          ),
          makeStandardMat(activeColor, { roughness: 0.55 }),
        );
        cutMesh.position.set(
          activeAxis === 'x' ? cutCenter : placedX,
          y,
          activeAxis === 'z' ? cutCenter : placedZ,
        );
        cutMesh.castShadow = true;
        scene.add(cutMesh);

        fallingPieces.push({
          mesh: cutMesh,
          vx: activeAxis === 'x' ? Math.sign(delta) * 1.5 : 0,
          vy: 0.4,
          vz: activeAxis === 'z' ? Math.sign(delta) * 1.5 : 0,
          rx: activeAxis === 'z' ? Math.sign(delta) * 3.4 : 0.3,
          rz: activeAxis === 'x' ? -Math.sign(delta) * 3.4 : 0.3,
          life: 0,
        });

        currentScore += 10;
        setScore(currentScore);
        hitStopSec = 0.04;
        shake = 0.08;
        playCollectSfx(1, mutedRef.current);
        showFeedback('척! +10');

        stack.push({
          x: placedX,
          z: placedZ,
          w: placedW,
          d: placedD,
          y,
          mesh: placedMesh,
        });
        currentLevel = stack.length - 1;
        setLevel(currentLevel);

        avatarBaseY = y + BLOCK_HEIGHT * 0.5;
        avatarJumpVel = 4.6;
        cheerTimer = 0.45;

        if (currentLevel >= MAX_LEVEL) {
          currentScore += 100;
          setScore(currentScore);
          showFeedback('25층 완전 정복! +100');
          finishGame(true);
          return;
        }
        spawnNextBlock();
        return;
      }

      // PERFECT 분기 마무리
      stack.push({
        x: placedX,
        z: placedZ,
        w: placedW,
        d: placedD,
        y,
        mesh: curMesh,
      });
      currentLevel = stack.length - 1;
      setLevel(currentLevel);

      avatarBaseY = y + BLOCK_HEIGHT * 0.5;
      avatarJumpVel = 5.2;
      cheerTimer = 0.65;

      if (currentLevel >= MAX_LEVEL) {
        currentScore += 100;
        setScore(currentScore);
        showFeedback('25층 완전 정복! +100');
        finishGame(true);
        return;
      }
      spawnNextBlock();
    };

    dropHandlerRef.current = handleDrop;
    spawnNextBlock();

    let camY = 5.2;
    let targetY = 1.4;
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const t = now / 1000;

      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        shake *= Math.exp(-10 * rawDt);
        camera.position.set(
          5.6 + (Math.random() - 0.5) * shake,
          camY + (Math.random() - 0.5) * shake,
          5.6,
        );
        camera.lookAt(0, targetY, 0);
        renderer.render(scene, camera);
        return;
      }

      const dt = rawDt;

      // 슬라이딩 블록 이동
      if (activeMesh && !finishedRef.current) {
        if (activeAxis === 'x') {
          activeMesh.position.x += activeDir * activeSpeed * dt;
          if (activeMesh.position.x > SWING_LIMIT) {
            activeMesh.position.x = SWING_LIMIT;
            activeDir = -1;
          } else if (activeMesh.position.x < -SWING_LIMIT) {
            activeMesh.position.x = -SWING_LIMIT;
            activeDir = 1;
          }
        } else {
          activeMesh.position.z += activeDir * activeSpeed * dt;
          if (activeMesh.position.z > SWING_LIMIT) {
            activeMesh.position.z = SWING_LIMIT;
            activeDir = -1;
          } else if (activeMesh.position.z < -SWING_LIMIT) {
            activeMesh.position.z = -SWING_LIMIT;
            activeDir = 1;
          }
        }
      }

      // 잘려나간 3D 조각 물리 낙하
      for (let i = fallingPieces.length - 1; i >= 0; i--) {
        const fp = fallingPieces[i];
        fp.life += dt;
        fp.vy -= 14.5 * dt;
        fp.mesh.position.x += fp.vx * dt;
        fp.mesh.position.y += fp.vy * dt;
        fp.mesh.position.z += fp.vz * dt;
        fp.mesh.rotation.x += fp.rx * dt;
        fp.mesh.rotation.z += fp.rz * dt;
        if (fp.life > 1.8) {
          scene.remove(fp.mesh);
          fp.mesh.geometry.dispose();
          (fp.mesh.material as THREE.Material).dispose();
          fallingPieces.splice(i, 1);
        }
      }

      // 퍼펙트 충격파 링
      for (let i = shockRings.length - 1; i >= 0; i--) {
        const sr = shockRings[i];
        sr.life += dt;
        const p = sr.life / sr.maxLife;
        sr.mesh.scale.setScalar(1 + p * 2.1);
        (sr.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - p));
        if (sr.life >= sr.maxLife) {
          scene.remove(sr.mesh);
          sr.mesh.geometry.dispose();
          (sr.mesh.material as THREE.Material).dispose();
          shockRings.splice(i, 1);
        }
      }

      // 퍼펙트 블록 번쩍임
      if (flashTimer > 0 && flashBlock) {
        flashTimer -= dt;
        const mat = flashBlock.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = Math.max(0, flashTimer * 2.8);
        if (flashTimer <= 0) {
          mat.emissiveIntensity = 0;
          flashBlock = null;
        }
      }

      // 피드백 텍스트 자동 소멸
      if (feedbackTimer > 0) {
        feedbackTimer -= dt;
        if (feedbackTimer <= 0) {
          setFeedback(null);
        }
      }

      // 내 3D 아바타 꼭대기 추종 + 점프 + 만세
      const top = stack[stack.length - 1];
      avatarX += (top.x - avatarX) * Math.min(1, dt * 10);
      avatarZ += (top.z - avatarZ) * Math.min(1, dt * 10);
      if (avatarJumpY > 0 || avatarJumpVel > 0) {
        avatarJumpY += avatarJumpVel * dt;
        avatarJumpVel -= 15.5 * dt;
        if (avatarJumpY < 0) {
          avatarJumpY = 0;
          avatarJumpVel = 0;
        }
      }
      rig.root.position.set(avatarX, avatarBaseY + avatarJumpY, avatarZ);
      rig.headGroup.rotation.y = Math.sin(t * 2.2) * 0.14;
      if (cheerTimer > 0) {
        cheerTimer -= dt;
        rig.rightArmPivot.rotation.z = -2.4;
        rig.leftArmPivot.rotation.z = 2.4;
      } else {
        rig.rightArmPivot.rotation.z = -0.3 + Math.sin(t * 4) * 0.12;
        rig.leftArmPivot.rotation.z = 0.3 - Math.sin(t * 4) * 0.12;
      }

      // 실시간 표정 애니메이션
      if (exprTimer > 0) {
        exprTimer = Math.max(0, exprTimer - dt);
        rig.setExpression(activeExpr);
      } else if (avatarJumpY > 0.05) {
        rig.setExpression('jump');
      } else if (t % 3.2 < 0.13) {
        rig.setExpression('blink');
      } else {
        rig.setExpression('idle');
      }

      // 카메라 부드러운 상승
      const desiredTargetY = Math.max(1.4, avatarBaseY + 0.4);
      const desiredCamY = desiredTargetY + 3.8;
      targetY += (desiredTargetY - targetY) * Math.min(1, dt * 4.5);
      camY += (desiredCamY - camY) * Math.min(1, dt * 4.5);
      shake *= Math.exp(-12 * dt);
      camera.position.set(
        5.6 + (Math.random() - 0.5) * shake,
        camY + (Math.random() - 0.5) * shake,
        5.6,
      );
      camera.lookAt(0, targetY, 0);

      // 구름 천천히 회전
      cloudGroup.rotation.y = t * 0.04;

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(340, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      dropHandlerRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(finishTimer);
      window.removeEventListener('resize', handleResize);
      rig.cancelFaceLoad();
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [student]);

  return (
    <div className="toy-card flex min-h-0 flex-1 flex-col gap-2.5 p-3">
      {/* 상단 HUD */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-center">
        <div>
          <p className="text-[11px] font-extrabold text-[var(--muted)]">점수</p>
          <p className="font-hud game-text-3d-sm text-2xl tabular-nums text-[#FACC15]">
            {score}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-extrabold text-[var(--muted)]">쌓은 층</p>
          <p className="font-hud game-text-3d-sm text-2xl tabular-nums text-white">
            {level} / {MAX_LEVEL}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-extrabold text-[var(--muted)]">연속 퍼펙트</p>
          <p className="font-hud game-text-3d-sm inline-flex items-center justify-center gap-1 text-2xl tabular-nums text-[#38BDF8]">
            <Sparkles className="h-4 w-4 text-[#FACC15]" aria-hidden="true" />
            <span>{perfectStreak}</span>
          </p>
        </div>
      </div>

      {/* 3D 캔버스 뷰포트 (터치로 즉시 쌓기) */}
      <div className="relative min-h-[320px] w-full flex-1 overflow-hidden rounded-[20px] border-[3px] border-[#1e293b] bg-[#DFF1FA]">
        <div
          ref={containerRef}
          onPointerDown={triggerDrop}
          className="h-full w-full cursor-pointer touch-none"
          aria-label="3D 무지개 블록 쌓기 화면 — 터치하면 블록을 쌓습니다"
        />

        {feedback && (
          <div
            key={feedback}
            className="animate-pop-in font-hud game-text-3d pointer-events-none absolute left-1/2 top-5 -translate-x-1/2 whitespace-nowrap text-2xl text-[#FACC15] sm:text-3xl"
          >
            {feedback}
          </div>
        )}
      </div>

      {/* 하단 대형 터치 버튼 */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          triggerDrop();
        }}
        className="toy-btn toy-btn-accent inline-flex min-h-[64px] w-full touch-none items-center justify-center gap-2 rounded-[20px] border-[3px] border-[#1e293b] px-6 py-3.5 text-xl font-black text-white"
      >
        <Layers className="h-6 w-6" aria-hidden="true" />
        <span>딱! 쌓기</span>
        <span className="hidden text-xs font-bold opacity-85 sm:inline">
          (스페이스바 / 화면 터치)
        </span>
      </button>
    </div>
  );
}
