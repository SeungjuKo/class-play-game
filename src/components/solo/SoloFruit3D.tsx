import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Flame, Heart, Star } from 'lucide-react';
import {
  playCollectSfx,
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
  RigidBodyWorld,
  setupToyEnvironment,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
import { getDifficultyTuning, type SoloGameProps } from './SoloRunner3D';
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';

type FruitKind = 'watermelon' | 'pineapple' | 'strawberry' | 'rainbow-star' | 'bomb';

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
      new THREE.SphereGeometry(0.62, 16, 14),
      makeStandardMat('#16A34A', { roughness: 0.35 }),
    );
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.61, 0.05, 8, 20),
      makeStandardMat('#14532D'),
    );
    g.add(body, stripe);
    return g;
  }
  if (kind === 'pineapple') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.46, 0.85, 12),
      makeStandardMat('#FACC15', { roughness: 0.4 }),
    );
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.55, 7),
      makeStandardMat('#22C55E'),
    );
    leaf.position.y = 0.65;
    g.add(body, leaf);
    return g;
  }
  if (kind === 'strawberry') {
    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.46, 0.84, 14),
      makeStandardMat('#EF4444', { roughness: 0.3 }),
    );
    body.rotation.x = Math.PI;
    const leaf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.1, 0.14, 8),
      makeStandardMat('#4ADE80'),
    );
    leaf.position.y = 0.44;
    g.add(body, leaf);
    return g;
  }
  if (kind === 'rainbow-star') {
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62),
      makeStandardMat('#FACC15', {
        emissive: '#F472B6',
        emissiveIntensity: 0.55,
        roughness: 0.2,
      }),
    );
    g.add(star);
    return g;
  }
  // 폭탄
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 14, 12),
    makeStandardMat('#1E293B', { roughness: 0.35 }),
  );
  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18),
    makeStandardMat('#EF4444', { emissive: '#F97316', emissiveIntensity: 0.9 }),
  );
  spark.position.y = 0.66;
  g.add(body, spark);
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
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<FruitPopup[]>([]);
  const { showGuide, dismissGuide } = useTouchFeedback(true);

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
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 760);
  };

  useEffect(() => {
    const container = containerRef.current;
    const trailCanvas = trailCanvasRef.current;
    if (!container || !trailCanvas) return;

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

    const fruits: FlyingFruit[] = [];
    const trail: TrailPoint[] = [];
    let isSlicing = false;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let slicedCount = 0;
    let isFever = false;
    let spawnTimer = 0.35;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;

    const spawnFruit = () => {
      const roll = Math.random();
      const kind: FruitKind =
        roll < 0.13
          ? 'bomb'
          : roll < 0.25
            ? 'rainbow-star'
            : roll < 0.5
              ? 'watermelon'
              : roll < 0.75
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
      const startX = -3.4 + Math.random() * 6.8;
      mesh.position.set(startX, -1.8, (Math.random() - 0.5) * 0.8);
      scene.add(mesh);

      fruits.push({
        kind,
        mesh,
        vx: -startX * (0.28 + Math.random() * 0.22),
        vy: 10.6 + Math.random() * 2.8,
        rx: (Math.random() - 0.5) * 4,
        ry: (Math.random() - 0.5) * 4,
        sliced: false,
        juiceColor,
        points,
      });
    };

    const projVec = new THREE.Vector3();

    const checkSliceAt = (clientX: number, clientY: number) => {
      const rect = trailCanvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      trail.push({ x: sx, y: sy, age: 0 });
      if (trail.length > 26) trail.shift();

      for (let i = fruits.length - 1; i >= 0; i -= 1) {
        const f = fruits[i];
        if (f.sliced) continue;
        projVec.copy(f.mesh.position).project(camera);
        const fx = (projVec.x * 0.5 + 0.5) * rect.width;
        const fy = (-projVec.y * 0.5 + 0.5) * rect.height;
        if (Math.hypot(fx - sx, fy - sy) < 62) {
          f.sliced = true;

          if (f.kind === 'bomb') {
            currentHearts -= 1;
            currentCombo = 0;
            isFever = false;
            setFever(false);
            setCombo(0);
            setHearts(currentHearts);
            setBgmTempoMultiplier(1.0);
            cinemachine.addTrauma(0.88);
            particles.spawnBurst(f.mesh.position.clone(), ['#EF4444', '#1E293B', '#FACC15'], 24);
            pushPopup('앗! 폭탄! -1♥', f.mesh.position.x, true);
            playHitSfx(mutedRef.current);
            scene.remove(f.mesh);
            disposeObject3D(f.mesh);
            fruits.splice(i, 1);

            if (currentHearts <= 0 && !finishedRef.current) {
              finishedRef.current = true;
              setBgmTempoMultiplier(1.0);
              stopBgm();
              playGameOverSfx(mutedRef.current);
              window.setTimeout(() => {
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
          setCombo(currentCombo);
          if (currentCombo >= 5 && !isFever) {
            isFever = true;
            setFever(true);
            setBgmTempoMultiplier(1.15);
          }
          const gained = f.points * (isFever ? 2 : 1);
          currentScore += gained;
          setScore(currentScore);
          cinemachine.addTrauma(f.kind === 'rainbow-star' ? 0.45 : 0.24);

          for (const side of [-1, 1]) {
            const half = new THREE.Mesh(
              new THREE.SphereGeometry(0.48, 12, 10, 0, Math.PI),
              makeStandardMat(f.juiceColor, { roughness: 0.3 }),
            );
            half.position.copy(f.mesh.position);
            scene.add(half);
            physicsWorld.launchKnockback(half, {
              vx: side * (3.2 + Math.random() * 2.2),
              vy: 4.5 + Math.random() * 2,
              vz: (Math.random() - 0.5) * 2,
            });
          }

          particles.spawnBurst(
            f.mesh.position.clone(),
            [f.juiceColor, '#FACC15', '#FFFFFF'],
            20,
          );
          pushPopup(
            f.kind === 'rainbow-star' ? `STAR SLASH! +${gained}` : `싹둑! +${gained}`,
            f.mesh.position.x,
          );
          playCollectSfx(currentCombo, mutedRef.current);
          scene.remove(f.mesh);
          disposeObject3D(f.mesh);
          fruits.splice(i, 1);
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      dismissGuideRef.current();
      isSlicing = true;
      checkSliceAt(e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isSlicing) return;
      e.preventDefault();
      checkSliceAt(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      isSlicing = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', syncTrailSize);

    const detachResize = attachResponsiveResize(container, camera, renderer);
    const ctx2d = trailCanvas.getContext('2d');

    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;

      elapsedTotal += dt;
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
        const count = Math.random() < 0.45 ? 2 : 1;
        for (let k = 0; k < count; k += 1) spawnFruit();
        spawnTimer = Math.max(0.36, (0.88 - elapsedTotal * 0.006) * tuning.spawnMult);
      }

      for (let i = fruits.length - 1; i >= 0; i -= 1) {
        const f = fruits[i];
        f.vy -= 13.5 * dt;
        f.mesh.position.x += f.vx * dt;
        f.mesh.position.y += f.vy * dt;
        f.mesh.rotation.x += f.rx * dt;
        f.mesh.rotation.y += f.ry * dt;

        if (f.mesh.position.y < -3.2) {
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
      window.cancelAnimationFrame(rafId);
      setBgmTempoMultiplier(1.0);
      stopBgm();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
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
          {fever && (
            <span className="animate-pop-in font-hud game-text-3d-sm ml-1 inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-2.5 py-0.5 text-xs text-white">
              <Flame className="h-4 w-4 fill-[#EF4444] text-[#1e293b]" aria-hidden="true" />
              <span>FEVER x2!</span>
            </span>
          )}
        </div>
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
