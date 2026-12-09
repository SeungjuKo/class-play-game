import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Heart, Star } from 'lucide-react';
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
import { disposeObject3D, makeStandardMat } from '../avatar3d/avatarBuilder';
import {
  attachResponsiveResize,
  CinemachineRig,
  createManagedTimerBag,
  createRescueHeartMesh,
  HitFlashManager,
  RigidBodyWorld,
  setupToyEnvironment,
  ToyParticleSystem,
  triggerHaptic,
} from '../gameEngine/toyEngine3d';
import { SoloFeverBar } from './SoloFeverBar';
import { getDifficultyTuning, type SoloGameProps } from './SoloRunner3D';
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';

type FruitKind =
  | 'watermelon'
  | 'pineapple'
  | 'strawberry'
  | 'rainbow-star'
  | 'bomb'
  | 'rescue-heart';

interface FlyingFruit {
  kind: FruitKind;
  mesh: THREE.Group;
  vx: number;
  vy: number;
  rx: number;
  ry: number;
  sliced: boolean;
  juiceColor: string;
  points: number;
}

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

interface FruitPopup {
  id: number;
  text: string;
  xPct: number;
  isHit?: boolean;
}

const TOTAL_SEC = 50;

function createFruitMesh(kind: FruitKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'watermelon') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 18, 14),
      makeStandardMat('#16A34A', { roughness: 0.38 }),
    );
    g.add(body);
    for (let i = 0; i < 3; i += 1) {
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.66, 0.055, 8, 22),
        makeStandardMat('#14532D', { roughness: 0.5 }),
      );
      stripe.rotation.y = (i / 3) * Math.PI;
      g.add(stripe);
    }
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 0.22, 8),
      makeStandardMat('#15803D'),
    );
    stem.position.y = 0.74;
    g.add(stem);
    return g;
  }
  if (kind === 'pineapple') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 16, 12),
      makeStandardMat('#FACC15', { roughness: 0.42 }),
    );
    body.scale.set(0.88, 1.25, 0.88);
    g.add(body);
    for (let i = -1; i <= 1; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.035, 6, 16),
        makeStandardMat('#D97706'),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = i * 0.26;
      g.add(ring);
    }
    for (let i = 0; i < 5; i += 1) {
      const ang = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.52, 6),
        makeStandardMat('#22C55E'),
      );
      leaf.position.set(Math.cos(ang) * 0.16, 0.78, Math.sin(ang) * 0.16);
      leaf.rotation.z = -Math.cos(ang) * 0.42;
      leaf.rotation.x = Math.sin(ang) * 0.42;
      g.add(leaf);
    }
    return g;
  }
  if (kind === 'strawberry') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 16, 14),
      makeStandardMat('#EF4444', { roughness: 0.28 }),
    );
    body.scale.set(0.95, 1.15, 0.95);
    g.add(body);
    // 노란 딸기 씨앗 점
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const seed = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 6, 6),
        makeStandardMat('#FEF08A'),
      );
      seed.position.set(Math.cos(ang) * 0.48, (i % 2 === 0 ? 0.14 : -0.14), Math.sin(ang) * 0.48);
      g.add(seed);
    }
    for (let i = 0; i < 4; i += 1) {
      const ang = (i / 4) * Math.PI * 2;
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.28, 6),
        makeStandardMat('#4ADE80'),
      );
      leaf.position.set(Math.cos(ang) * 0.2, 0.56, Math.sin(ang) * 0.2);
      leaf.rotation.z = -Math.cos(ang) * 0.9;
      leaf.rotation.x = Math.sin(ang) * 0.9;
      g.add(leaf);
    }
    return g;
  }
  if (kind === 'rainbow-star') {
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.58),
      makeStandardMat('#FACC15', {
        emissive: '#F472B6',
        emissiveIntensity: 0.65,
        roughness: 0.18,
      }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.07, 8, 22),
      makeStandardMat('#38BDF8', { emissive: '#38BDF8', emissiveIntensity: 0.5 }),
    );
    g.add(star, halo);
    return g;
  }
  // 폭탄 (심지 + 반짝 불꽃)
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 16, 12),
    makeStandardMat('#1E293B', { roughness: 0.35 }),
  );
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.16, 10),
    makeStandardMat('#64748B'),
  );
  cap.position.y = 0.52;
  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22),
    makeStandardMat('#EF4444', { emissive: '#FACC15', emissiveIntensity: 1.0 }),
  );
  spark.position.y = 0.78;
  g.add(body, cap, spark);
  return g;
}

/**
 * S12 · 3D 과일 닌자 팡팡 (Fruit Splash 3D)
 * - 아래에서 3D 수박·파인애플·딸기·무지개 별이 포물선으로 솟구침
 * - 화면을 그으면 무지개 칼날 궤적(Trail)이 그려지며 과일이 두 조각으로 갈라져 과즙 파티클 폭발!
 */
export function SoloFruit3D({
  student,
  muted,
  difficulty = 'normal',
  onFinish,
}: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trailCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [openingHook, setOpeningHook] = useState(true);
  const [rescueHint, setRescueHint] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<FruitPopup[]>([]);
  const { showGuide, dismissGuide } = useTouchFeedback(true);

  const timersRef = useRef(createManagedTimerBag());
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const dismissGuideRef = useRef(dismissGuide);
  dismissGuideRef.current = dismissGuide;
  const finishedRef = useRef(false);
  const popupIdRef = useRef(1);

  const pushPopup = (text: string, worldX: number, isHit = false) => {
    const id = popupIdRef.current++;
    const xPct = Math.max(16, Math.min(84, ((worldX + 4.5) / 9) * 100));
    setPopups((prev) => [...prev.slice(-5), { id, text, xPct, isHit }]);
    timersRef.current.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 760);
  };

  useEffect(() => {
    const container = containerRef.current;
    const trailCanvas = trailCanvasRef.current;
    if (!container || !trailCanvas) return;

    const timers = createManagedTimerBag();
    timersRef.current = timers;
    finishedRef.current = false;
    setOpeningHook(true);
    setRescueHint(false);
    startBgm('cake', mutedRef.current);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    const width = Math.max(300, container.clientWidth || 640);
    const height = Math.max(320, container.clientHeight || 480);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const syncTrailSize = () => {
      trailCanvas.width = Math.max(300, container.clientWidth || 640);
      trailCanvas.height = Math.max(320, container.clientHeight || 480);
    };
    syncTrailSize();

    const scene = new THREE.Scene();
    setupToyEnvironment(scene, {
      topColor: '#0EA5E9',
      midColor: '#BAE6FD',
      horizonColor: '#FEF3C7',
      fogColor: '#FEF9C3',
      fogDensity: 0.008,
    });

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 80);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 2.2, 9.8),
      new THREE.Vector3(0, 2.0, 0),
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();

    const fruits: FlyingFruit[] = [];
    const trail: TrailPoint[] = [];
    let isSlicing = false;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let slicedCount = 0;
    let isFever = false;
    let isOpeningHook = true;
    let openingTrioSpawned = false;
    let rescueCount = 0;
    let rescueCooldown = 0;
    let hasActiveRescue = false;
    let spawnTimer = 0.4;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;

    const spawnOpeningTrio = () => {
      const trioSpecs: Array<{
        kind: Exclude<FruitKind, 'bomb' | 'rescue-heart'>;
        startX: number;
        vx: number;
        vy: number;
        juiceColor: string;
        points: number;
      }> = [
        { kind: 'watermelon', startX: -1.85, vx: 0.62, vy: 11.5, juiceColor: '#EF4444', points: 15 },
        { kind: 'rainbow-star', startX: 0, vx: 0, vy: 12.0, juiceColor: '#38BDF8', points: 40 },
        { kind: 'pineapple', startX: 1.85, vx: -0.62, vy: 11.5, juiceColor: '#FACC15', points: 15 },
      ];
      for (const spec of trioSpecs) {
        const mesh = createFruitMesh(spec.kind);
        mesh.scale.setScalar(1.18);
        mesh.position.set(spec.startX, -1.8, 0);
        scene.add(mesh);
        fruits.push({
          kind: spec.kind,
          mesh,
          vx: spec.vx,
          vy: spec.vy,
          rx: (Math.random() - 0.5) * 3.2,
          ry: (Math.random() - 0.5) * 3.2,
          sliced: false,
          juiceColor: spec.juiceColor,
          points: spec.points,
        });
      }
    };

    const spawnRescueHeart = () => {
      const mesh = createRescueHeartMesh();
      mesh.scale.setScalar(1.25);
      const startX = (Math.random() - 0.5) * 2.2;
      mesh.position.set(startX, -1.8, 0.25);
      scene.add(mesh);
      fruits.push({
        kind: 'rescue-heart',
        mesh,
        vx: -startX * 0.25,
        vy: 11.4,
        rx: 0,
        ry: 3.4,
        sliced: false,
        juiceColor: '#FB7185',
        points: 0,
      });
      hasActiveRescue = true;
      rescueCount += 1;
      rescueCooldown = 9.5;
      setRescueHint(true);
    };

    const spawnFruit = () => {
      const inOpening = elapsedTotal < 4.8;
      const roll = Math.random();
      const kind: FruitKind =
        !inOpening && roll < 0.13
          ? 'bomb'
          : roll < (inOpening ? 0.28 : 0.25)
            ? 'rainbow-star'
            : roll < 0.52
              ? 'watermelon'
              : roll < 0.76
                ? 'pineapple'
                : 'strawberry';
      const juiceColor =
        kind === 'watermelon'
          ? '#EF4444'
          : kind === 'pineapple'
            ? '#FACC15'
            : kind === 'strawberry'
              ? '#FB7185'
              : '#38BDF8';
      const points = kind === 'rainbow-star' ? 40 : 15;
      const mesh = createFruitMesh(kind);
      if (inOpening) {
        mesh.scale.setScalar(1.12);
      }
      const spread = inOpening ? 2.6 : 3.4;
      const startX = -spread + Math.random() * (spread * 2);
      mesh.position.set(startX, -1.8, (Math.random() - 0.5) * 0.8);
      scene.add(mesh);

      fruits.push({
        kind,
        mesh,
        vx: -startX * (0.28 + Math.random() * 0.22),
        vy: 10.6 + Math.random() * 2.6,
        rx: (Math.random() - 0.5) * 4,
        ry: (Math.random() - 0.5) * 4,
        sliced: false,
        juiceColor,
        points,
      });
    };

    const projVec = new THREE.Vector3();
    let prevSliceX: number | null = null;
    let prevSliceY: number | null = null;
    let swipeMultiCount = 0;
    let hitStopSec = 0;

    // 선분 (x1,y1)-(x2,y2)와 점 (px,py) 사이의 최단 거리 (빠른 스와이프 터널링 100% 방지!)
    const distToSegment = (
      px: number,
      py: number,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) return Math.hypot(px - x1, py - y1);
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    };

    const checkSliceAt = (clientX: number, clientY: number) => {
      const rect = trailCanvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const ax = prevSliceX ?? sx;
      const ay = prevSliceY ?? sy;
      prevSliceX = sx;
      prevSliceY = sy;

      trail.push({ x: sx, y: sy, age: 0 });
      if (trail.length > 30) trail.shift();

      let slicedInThisMove = 0;
      for (let i = fruits.length - 1; i >= 0; i -= 1) {
        const f = fruits[i];
        if (f.sliced) continue;
        projVec.copy(f.mesh.position).project(camera);
        const fx = (projVec.x * 0.5 + 0.5) * rect.width;
        const fy = (-projVec.y * 0.5 + 0.5) * rect.height;
        const hitRadius = f.kind === 'bomb' ? 52 : f.kind === 'rescue-heart' ? 94 : 82;
        if (distToSegment(fx, fy, ax, ay, sx, sy) < hitRadius) {
          f.sliced = true;

          if (f.kind === 'rescue-heart') {
            hasActiveRescue = false;
            setRescueHint(false);
            currentHearts = Math.min(3, currentHearts + 1);
            setHearts(currentHearts);
            hitStopSec = Math.max(hitStopSec, 0.032);
            cinemachine.addTrauma(0.32);
            particles.spawnBurst(
              f.mesh.position.clone(),
              ['#FB7185', '#FACC15', '#FFFFFF'],
              22,
            );
            pushPopup('하트 회복!', f.mesh.position.x);
            playSoundEffect('correct', mutedRef.current);
            triggerHaptic('fever');
            scene.remove(f.mesh);
            disposeObject3D(f.mesh);
            fruits.splice(i, 1);
            continue;
          }

          if (f.kind === 'bomb') {
            currentHearts -= 1;
            currentCombo = 0;
            swipeMultiCount = 0;
            isFever = false;
            setFever(false);
            setCombo(0);
            setHearts(currentHearts);
            if (currentHearts === 1 && rescueCount < 2 && rescueCooldown <= 0) {
              rescueCooldown = 0.9;
            }
            setBgmTempoMultiplier(1.0);
            cinemachine.addTrauma(0.88);
            hitStopSec = 0.05;
            particles.spawnBurst(f.mesh.position.clone(), ['#EF4444', '#1E293B', '#FACC15'], 24);
            pushPopup('앗! 폭탄! 하트 -1', f.mesh.position.x, true);
            playHitSfx(mutedRef.current);
            triggerHaptic('hit');
            scene.remove(f.mesh);
            disposeObject3D(f.mesh);
            fruits.splice(i, 1);

            if (currentHearts <= 0 && !finishedRef.current) {
              finishedRef.current = true;
              setBgmTempoMultiplier(1.0);
              stopBgm();
              playGameOverSfx(mutedRef.current);
              timers.setTimeout(() => {
                onFinishRef.current({
                  score: currentScore,
                  summary: `과일 ${slicedCount}개 싹둑 베기 성공! · ${currentScore}점`,
                });
              }, 420);
            }
            continue;
          }

          // 과일이 두 조각으로 갈라지며 튕겨 나감!
          currentCombo += 1;
          slicedCount += 1;
          slicedInThisMove += 1;
          swipeMultiCount += 1;
          setCombo(currentCombo);
          const enteredFever = currentCombo >= 5 && !isFever;
          if (enteredFever) {
            isFever = true;
            setFever(true);
            setBgmTempoMultiplier(1.16);
            playFeverStingerSfx(mutedRef.current);
            triggerHaptic('fever');
          } else {
            triggerHaptic('collect');
          }
          const multiBonus = swipeMultiCount >= 2 ? swipeMultiCount * 10 : 0;
          const gained = (f.points + multiBonus) * (isFever ? 2 : 1);
          currentScore += gained;
          setScore(currentScore);
          hitStopSec = Math.max(hitStopSec, 0.032);
          cinemachine.addTrauma(f.kind === 'rainbow-star' ? 0.5 : 0.26);

          for (const side of [-1, 1]) {
            const halfMesh = new THREE.Mesh(
              new THREE.SphereGeometry(0.48, 12, 10, 0, Math.PI),
              makeStandardMat(f.juiceColor, { roughness: 0.3 }),
            );
            halfMesh.position.copy(f.mesh.position);
            scene.add(halfMesh);
            hitFlash.trigger(halfMesh, 0.07);
            physicsWorld.launchKnockback(halfMesh, {
              vx: side * (3.5 + Math.random() * 2.4),
              vy: 4.8 + Math.random() * 2,
              vz: (Math.random() - 0.5) * 2,
            });
          }

          particles.spawnBurst(
            f.mesh.position.clone(),
            [f.juiceColor, '#FACC15', '#FFFFFF'],
            22,
          );
          pushPopup(
            enteredFever
              ? `피버 x2! +${gained}`
              : f.kind === 'rainbow-star'
                ? `스타 베기! +${gained}`
                : swipeMultiCount >= 2
                  ? `${swipeMultiCount}연속 싹둑! +${gained}`
                  : `싹둑! +${gained}`,
            f.mesh.position.x,
          );
          playCollectSfx(currentCombo, mutedRef.current);
          scene.remove(f.mesh);
          disposeObject3D(f.mesh);
          fruits.splice(i, 1);
        }
      }
      if (slicedInThisMove >= 2) {
        cinemachine.addTrauma(0.45);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      dismissGuideRef.current();
      isSlicing = true;
      prevSliceX = null;
      prevSliceY = null;
      swipeMultiCount = 0;
      checkSliceAt(e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isSlicing) return;
      e.preventDefault();
      checkSliceAt(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      isSlicing = false;
      prevSliceX = null;
      prevSliceY = null;
      swipeMultiCount = 0;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', syncTrailSize);

    const detachResize = attachResponsiveResize(container, camera, renderer);
    const ctx2d = trailCanvas.getContext('2d');

    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      hitFlash.update(rawDt);
      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        cinemachine.update(rawDt, { x: 0, y: 0 });
        renderer.render(scene, camera);
        return;
      }
      const dt = rawDt;

      elapsedTotal += dt;
      if (isOpeningHook && elapsedTotal >= 4.8) {
        isOpeningHook = false;
        setOpeningHook(false);
      }
      if (rescueCooldown > 0) {
        rescueCooldown = Math.max(0, rescueCooldown - dt);
      }
      if (currentHearts === 1 && !hasActiveRescue && rescueCount < 2 && rescueCooldown <= 0) {
        spawnRescueHeart();
      }
      const remain = Math.max(0, Math.ceil(TOTAL_SEC - elapsedTotal));
      if (remain !== lastSecReported) {
        lastSecReported = remain;
        setTimeLeft(remain);
      }
      if (elapsedTotal >= TOTAL_SEC && !finishedRef.current) {
        finishedRef.current = true;
        setBgmTempoMultiplier(1.0);
        stopBgm();
        playSoundEffect('finish', mutedRef.current);
        onFinishRef.current({
          score: currentScore,
          summary: `과일 ${slicedCount}개 싹둑 베기 성공! · ${currentScore}점`,
        });
        return;
      }

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        if (!openingTrioSpawned) {
          openingTrioSpawned = true;
          spawnOpeningTrio();
          spawnTimer = 1.05;
        } else {
          // 피버 타임에는 과일 분수 웨이브(3~4개 동시 솟구침)!
          const count = isFever
            ? Math.random() < 0.5
              ? 4
              : 3
            : elapsedTotal < 4.8
              ? 2
              : Math.random() < 0.55
                ? 2
                : 1;
          for (let k = 0; k < count; k += 1) spawnFruit();
          spawnTimer = Math.max(
            isFever ? 0.42 : 0.34,
            (isFever ? 0.62 : 0.82 - elapsedTotal * 0.006) * tuning.spawnMult,
          );
        }
      }

      for (let i = fruits.length - 1; i >= 0; i -= 1) {
        const f = fruits[i];
        f.vy -= 13.5 * dt;
        f.mesh.position.x += f.vx * dt;
        f.mesh.position.y += f.vy * dt;
        f.mesh.rotation.x += f.rx * dt;
        f.mesh.rotation.y += f.ry * dt;

        if (f.mesh.position.y < -3.2) {
          if (f.kind === 'rescue-heart') {
            hasActiveRescue = false;
            setRescueHint(false);
          }
          scene.remove(f.mesh);
          disposeObject3D(f.mesh);
          fruits.splice(i, 1);
        }
      }

      // 무지개 칼날 궤적(Trail) 그리기
      if (ctx2d) {
        ctx2d.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
        for (let i = trail.length - 1; i >= 0; i -= 1) {
          trail[i].age += dt;
          if (trail[i].age > 0.22) trail.splice(i, 1);
        }
        if (trail.length >= 2) {
          for (let i = 1; i < trail.length; i += 1) {
            const p0 = trail[i - 1];
            const p1 = trail[i];
            const alpha = Math.max(0, 1 - p1.age / 0.22);
            const hue = (i * 22 + now * 0.4) % 360;
            ctx2d.strokeStyle = `hsla(${hue}, 95%, 60%, ${alpha})`;
            ctx2d.lineWidth = Math.max(3, alpha * 14);
            ctx2d.lineCap = 'round';
            ctx2d.beginPath();
            ctx2d.moveTo(p0.x, p0.y);
            ctx2d.lineTo(p1.x, p1.y);
            ctx2d.stroke();
          }
        }
      }

      physicsWorld.step(dt);
      particles.update(dt);
      cinemachine.setTargetFov(isFever ? 54 : 48);
      cinemachine.update(dt, { x: 0, y: 0 });
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      timers.clearAll();
      window.cancelAnimationFrame(rafId);
      setBgmTempoMultiplier(1.0);
      stopBgm();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', syncTrailSize);
      particles.dispose();
      detachResize();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student, tuning.spawnMult]);

  return (
    <div
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#BAE6FD] select-none ${
        fever ? 'fever-rainbow-frame' : ''
      }`}
    >
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 rounded-full border-2 border-[#1e293b] bg-white/85 px-3 py-1">
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-6 w-6 ${i < hearts ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[#CBD5E1]'}`}
              aria-hidden="true"
            />
          ))}
        </div>

        <SoloFeverBar
          combo={combo}
          feverActive={fever}
          openingHookActive={openingHook}
          rescueHint={rescueHint}
        />
        <div className="flex items-center gap-2 tabular-nums">
          {combo >= 2 && (
            <span className="animate-pop-in font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#F472B6] px-3 py-0.5 text-sm text-white">
              COMBO x{combo}
            </span>
          )}
          <span className="font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-white/85 px-3 py-0.5 text-2xl text-[#FACC15]">
            <Star className="h-5 w-5 fill-[#FACC15] text-[#1e293b]" aria-hidden="true" />
            <span>{score}</span>
          </span>
          <span className="font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#38BDF8] px-3 py-0.5 text-xl text-white">
            <Clock className="h-4 w-4 text-white" aria-hidden="true" />
            <span>{timeLeft}</span>
          </span>
        </div>
      </div>

      <div
        ref={containerRef}
        className="h-full w-full cursor-crosshair touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 과일 닌자 팡팡 — 손가락으로 화면을 그어 과일을 싹둑 베어요"
      />
      <canvas
        ref={trailCanvasRef}
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      />

      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 z-20 -translate-x-1/2 whitespace-nowrap ${
            popup.isHit ? 'text-xl text-[#FB7185]' : 'text-xl text-[#FACC15]'
          }`}
          style={{ left: `${popup.xPct}%` }}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={showGuide}
        mode="drag-x"
        label="손가락으로 쓱쓱! 과일을 싹둑!"
      />
    </div>
  );
}
