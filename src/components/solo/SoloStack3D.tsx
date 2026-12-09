import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Sparkles } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
  playFeverStingerSfx,
  playGameOverSfx,
  playHitSfx,
  playSoundEffect,
  setBgmTempoMultiplier,
  startBgm,
  stopBgm,
} from '../../domain/sound';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
} from '../avatar3d/avatarBuilder';
import {
  attachResponsiveResize,
  createManagedTimerBag,
  HitFlashManager,
  ToyParticleSystem,
  triggerHaptic,
} from '../gameEngine/toyEngine3d';
import { SoloFeverBar } from './SoloFeverBar';
import { getDifficultyTuning, type SoloGameProps } from './soloDifficulty';
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';

const BLOCK_HEIGHT = 0.44;
const BASE_SIZE = 3.2;
const MAX_LEVEL = 25;
const PERFECT_TOLERANCE = 0.18;
const SWING_LIMIT = 3.3;
const FEVER_COMBO_THRESHOLD = 5;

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

/**
 * S4 · 3D 무지개 블록 쌓기 (Three.js 60fps + toyEngine3d 통합)
 * - X축·Z축을 번갈아 미끄러지는 입체 3D 블록을 터치/스페이스로 정지·적층
 * - 오차가 0.18 미만이면 퍼펙트! 35ms Hit-Stop + 백색 Hit-Flash + 황금/무지개 충격파 링 & 별 파편 폭발
 * - 5연속 퍼펙트 달성 시 무지개 피버 진입 (점수 x2 + 피버 스팅어 사운드)
 * - 내 3D 풀바디 아바타(build3DAvatarRig)가 맨 꼭대기 블록 위로 깡총 점프
 */
export function SoloStack3D({ student, muted, difficulty = 'normal', onFinish }: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState<number>(0);
  const [level, setLevel] = useState<number>(0);
  const [perfectStreak, setPerfectStreak] = useState<number>(0);
  const [fever, setFever] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(true);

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
    startBgm('sky-jump', muted);
    return () => {
      setBgmTempoMultiplier(1.0);
      stopBgm();
    };
  }, [muted]);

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
    const timers = createManagedTimerBag();
    let rafId = 0;

    const width = Math.max(300, container.clientWidth || 640);
    const height = Math.max(340, container.clientHeight || 480);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#DFF1FA');
    scene.fog = new THREE.Fog('#DFF1FA', 16, 36);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(5.6, 5.2, 5.6);
    camera.lookAt(0, 1.4, 0);

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const detachResize = attachResponsiveResize(container, camera, renderer);
    const particles = new ToyParticleSystem(scene);
    const hitFlash = new HitFlashManager();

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
    let isFever = false;
    let hitStopSec = 0;
    let shake = 0;
    let exprTimer = 0;
    let activeExpr: 'happy' | 'hit' = 'happy';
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
      const nextIdx = stack.length;
      activeAxis = nextIdx % 2 === 1 ? 'x' : 'z';
      activeDir = nextIdx % 2 === 1 ? 1 : -1;
      activeSpeed = (2.15 + Math.min(2.4, nextIdx * 0.1)) * tuning.speedMult;
      activeW = top.w;
      activeD = top.d;
      activeColor = RAINBOW_COLORS[(nextIdx - 1) % RAINBOW_COLORS.length];

      const mat = makeStandardMat(activeColor, {
        roughness: 0.42,
        metalness: 0.08,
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
      timers.setTimeout(() => {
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
        hitStopSec = 0.035;
        shake = 0.36;
        exprTimer = 0.8;
        activeExpr = 'hit';
        triggerHaptic('heavy');
        playHitSfx(mutedRef.current);
        finishGame(false);
        return;
      }

      const y = curMesh.position.y;
      let placedX = top.x;
      let placedZ = top.z;
      let placedW = top.w;
      let placedD = top.d;

      // 퍼펙트 착지 판정
      if (absDelta < PERFECT_TOLERANCE) {
        curMesh.position.set(top.x, y, top.z);
        streak += 1;
        perfectCount += 1;

        let enteredFever = false;
        if (streak >= FEVER_COMBO_THRESHOLD && !isFever) {
          isFever = true;
          enteredFever = true;
          setFever(true);
        }

        const baseGained = 25 + Math.min(25, (streak - 1) * 5);
        const gained = baseGained * (isFever ? 2 : 1);
        currentScore += gained;
        setPerfectStreak(streak);
        setScore(currentScore);

        hitStopSec = 0.035;
        shake = isFever ? 0.24 : 0.18;
        exprTimer = 0.65;
        activeExpr = 'happy';

        hitFlash.trigger(curMesh, 0.08);
        const impactPos = new THREE.Vector3(top.x, y + BLOCK_HEIGHT * 0.5, top.z);
        particles.spawnJumpTrail(
          impactPos,
          isFever ? RAINBOW_COLORS[streak % RAINBOW_COLORS.length] : '#FACC15',
        );
        particles.spawnBurst(
          impactPos,
          isFever
            ? ['#F43F5E', '#FACC15', '#4ADE80', '#38BDF8', '#C084FC']
            : ['#FACC15', '#FEF08A', '#38BDF8', '#FFFFFF'],
          isFever ? 24 : 18,
        );

        playCollectSfx(streak + 2, mutedRef.current);
        if (enteredFever) {
          playFeverStingerSfx(mutedRef.current);
          setBgmTempoMultiplier(1.15);
          triggerHaptic('fever');
          showFeedback(`무지개 피버 x2! +${gained}`);
        } else {
          triggerHaptic('tap');
          showFeedback(
            isFever
              ? `피버 퍼펙트 x${streak}! +${gained}`
              : streak >= 2
                ? `퍼펙트 x${streak}! +${gained}`
                : `퍼펙트! +${gained}`,
          );
        }
      } else {
        // 부분 적층 + 잘려나가는 3D 조각
        streak = 0;
        setPerfectStreak(0);
        if (isFever) {
          isFever = false;
          setFever(false);
          setBgmTempoMultiplier(1.0);
        }

        const overlap = prevSize - absDelta;
        const newCenter = prevPos + delta * 0.5;
        const cutSize = absDelta;
        const cutCenter =
          newCenter + Math.sign(delta) * (overlap * 0.5 + cutSize * 0.5);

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

        const placedMat = makeStandardMat(activeColor, {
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
        hitStopSec = 0.02;
        shake = 0.08;
        triggerHaptic('tap');
        particles.spawnDustPuff(
          new THREE.Vector3(placedX, y + BLOCK_HEIGHT * 0.4, placedZ),
          false,
        );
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

      // 퍼펙트 분기 마무리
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

      hitFlash.update(dt);
      particles.update(dt);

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

    return () => {
      dropHandlerRef.current = null;
      window.cancelAnimationFrame(rafId);
      timers.clearAll();
      setBgmTempoMultiplier(1.0);
      detachResize();
      particles.dispose();
      rig.cancelFaceLoad();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student, tuning.speedMult]);

  return (
    <div
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#DFF1FA] select-none ${
        fever ? 'fever-rainbow-frame' : ''
      }`}
    >
      {/* 상단 반투명 오버레이 HUD + 무지개 피버 게이지 */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-col items-center gap-2">
        <div className="grid w-full grid-cols-3 gap-2 rounded-2xl border-2 border-[#1e293b] bg-white/85 px-3 py-1.5 text-center backdrop-blur-xs">
          <div>
            <p className="text-[11px] font-extrabold text-[#64748B]">점수</p>
            <p className="font-hud game-text-3d-sm text-2xl tabular-nums text-[#FACC15]">
              {score}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-extrabold text-[#64748B]">쌓은 층</p>
            <p className="font-hud game-text-3d-sm text-2xl tabular-nums text-white">
              {level} / {MAX_LEVEL}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-extrabold text-[#64748B]">연속 퍼펙트</p>
            <p className="font-hud game-text-3d-sm inline-flex items-center justify-center gap-1 text-2xl tabular-nums text-[#38BDF8]">
              <Sparkles className="h-4 w-4 text-[#FACC15]" aria-hidden="true" />
              <span>{perfectStreak}</span>
            </p>
          </div>
        </div>
        <SoloFeverBar
          combo={perfectStreak}
          threshold={FEVER_COMBO_THRESHOLD}
          feverActive={fever}
        />
      </div>

      {/* 풀스크린 3D 캔버스 (화면 어느 곳이나 톡 눌러 즉시 쌓기) */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          e.preventDefault();
          triggerDrop();
          spawnRipple(e.clientX, e.clientY, containerRef.current);
        }}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 무지개 블록 쌓기 화면 — 아무 곳이나 터치하면 블록을 쌓습니다"
      />

      {feedback && (
        <div
          key={feedback}
          className="animate-pop-in font-hud game-text-3d pointer-events-none absolute top-32 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap text-2xl text-[#FACC15] sm:text-3xl"
        >
          {feedback}
        </div>
      )}

      <TouchGuideOverlay
        visible={showGuide}
        mode="tap"
        label="화면을 톡톡 눌러 쌓아요!"
        ripples={ripples}
      />
    </div>
  );
}
