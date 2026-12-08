import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Flame, Heart, Star } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
  playGameOverSfx,
  playHitSfx,
  playJumpSfx,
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
  CinemachineRig,
  RigidBodyWorld,
  setupToyEnvironment,
  SpringScalar,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
import { getDifficultyTuning, type SoloGameProps } from './SoloRunner3D';
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';

type PlatformKind = 'log' | 'lily' | 'duck';

interface RiverPlatform {
  kind: PlatformKind;
  mesh: THREE.Group;
  x: number;
  halfWidth: number;
}

interface RiverRow {
  rowIndex: number;
  isSafeBank: boolean;
  speed: number;
  dir: 1 | -1;
  mesh: THREE.Mesh;
  platforms: RiverPlatform[];
}

interface FroggyPopup {
  id: number;
  text: string;
  isHit?: boolean;
}

const TOTAL_SEC = 55;
const ROW_STEP = 2.0;
const HALF_LANE_X = 5.4;

function createPlatformMesh(kind: PlatformKind): { mesh: THREE.Group; halfWidth: number } {
  const g = new THREE.Group();
  if (kind === 'log') {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 2.5, 12),
      makeStandardMat('#92400E', { roughness: 0.7 }),
    );
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.08;
    g.add(log);
    return { mesh: g, halfWidth: 1.4 };
  }
  if (kind === 'lily') {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.92, 0.16, 16),
      makeStandardMat('#22C55E', { roughness: 0.45 }),
    );
    pad.position.y = 0.08;
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      makeStandardMat('#F472B6'),
    );
    flower.position.set(0.45, 0.24, -0.3);
    g.add(pad, flower);
    return { mesh: g, halfWidth: 1.05 };
  }
  // 귀여운 둥근 장난감 오리 배
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.75, 16, 12),
    makeStandardMat('#FACC15', { roughness: 0.35 }),
  );
  body.scale.set(1.45, 0.62, 0.88);
  body.position.y = 0.22;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 14, 12),
    makeStandardMat('#FACC15', { roughness: 0.35 }),
  );
  head.position.set(0.86, 0.68, 0);
  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.34, 10),
    makeStandardMat('#F97316'),
  );
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(1.28, 0.65, 0);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      makeStandardMat('#1E293B'),
    );
    eye.position.set(1.06, 0.78, side * 0.24);
    g.add(eye);
  }
  g.add(body, head, beak);
  return { mesh: g, halfWidth: 1.32 };
}

/**
 * S13 · 3D 개구리 징검다리 (Froggy River Hop)
 * - 통나무·연잎·장난감 오리 배를 밟고 강물을 건너는 복셀/장난감 스타일 아케이드
 * - 짧은 4방향 스와이프(또는 탭 전진)로 한 칸씩 통통 점프 + 물에 빠지면 코믹 튜브 연출!
 */
export function SoloFroggy3D({
  student,
  muted,
  difficulty = 'normal',
  onFinish,
}: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<FroggyPopup[]>([]);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(true);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef(false);
  const popupIdRef = useRef(1);
  const hopActionRef = useRef<((dx: number, dRow: number) => void) | null>(null);
  const swipeRef = useRef<{ active: boolean; sx: number; sy: number; swiped: boolean }>({
    active: false,
    sx: 0,
    sy: 0,
    swiped: false,
  });

  const pushPopup = (text: string, isHit = false) => {
    const id = popupIdRef.current++;
    setPopups((prev) => [...prev.slice(-4), { id, text, isHit }]);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 820);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    startBgm('jump', mutedRef.current);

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
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    setupToyEnvironment(scene, {
      topColor: '#38BDF8',
      midColor: '#BAE6FD',
      horizonColor: '#D1FAE5',
      fogColor: '#E0F2FE',
      fogDensity: 0.012,
    });

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 6.8, 7.2),
      new THREE.Vector3(0, 0.4, -2.5),
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);

    // 내 커스텀 3D 아바타 + 코믹 튜브(물에 빠졌을 때 표시)
    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    rig.root.scale.setScalar(0.72);
    rig.root.rotation.y = Math.PI;
    scene.add(rig.root);

    const swimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.2, 10, 22),
      makeStandardMat('#F472B6', { roughness: 0.25 }),
    );
    swimRing.rotation.x = Math.PI / 2;
    swimRing.position.y = 0.55;
    swimRing.visible = false;
    rig.root.add(swimRing);

    const rows = new Map<number, RiverRow>();
    const ensureRow = (rowIndex: number) => {
      if (rows.has(rowIndex)) return;
      const isSafeBank = rowIndex <= 0 || rowIndex % 4 === 0;
      const z = -rowIndex * ROW_STEP;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(16, 0.3, ROW_STEP),
        makeStandardMat(isSafeBank ? '#4ADE80' : '#0EA5E9', {
          roughness: isSafeBank ? 0.78 : 0.88,
          metalness: 0,
        }),
      );
      strip.position.set(0, isSafeBank ? -0.05 : -0.18, z);
      strip.receiveShadow = true;
      scene.add(strip);

      const platforms: RiverPlatform[] = [];
      const dir: 1 | -1 = rowIndex % 2 === 0 ? 1 : -1;
      const speed = isSafeBank ? 0 : (1.7 + (rowIndex % 3) * 0.55) * tuning.speedMult;

      if (!isSafeBank) {
        const kinds: PlatformKind[] = ['log', 'lily', 'duck'];
        const kind = kinds[rowIndex % kinds.length];
        const count = kind === 'lily' ? 4 : 3;
        const spacing = (HALF_LANE_X * 2) / count;
        for (let i = 0; i < count; i += 1) {
          const { mesh, halfWidth } = createPlatformMesh(kind);
          const x = -HALF_LANE_X + i * spacing + (rowIndex % 2) * 0.8;
          mesh.position.set(x, 0, z);
          if (dir === -1) mesh.rotation.y = Math.PI;
          scene.add(mesh);
          platforms.push({ kind, mesh, x, halfWidth });
        }
      }

      rows.set(rowIndex, { rowIndex, isSafeBank, speed, dir, mesh: strip, platforms });
    };

    for (let r = -1; r <= 12; r += 1) {
      ensureRow(r);
    }

    let playerRow = 0;
    let maxRowReached = 0;
    let playerX = 0;
    let hopProgress = 1;
    let hopStartX = 0;
    let hopStartZ = 0;
    let hopTargetX = 0;
    let hopTargetZ = 0;
    let splashRecoverySec = 0;
    let queuedHop: { dx: number; dRow: number } | null = null;

    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let isFever = false;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;
    const scaleSpring = new SpringScalar(0.72, 300, 15);

    const doHop = (dx: number, dRow: number) => {
      if (finishedRef.current || splashRecoverySec > 0) return;
      if (hopProgress < 0.78) {
        // 점프 도중 입력은 1회 선입력 큐에 저장 → 착지 즉시 끊김 없이 통통통!
        if (hopProgress >= 0.25) {
          queuedHop = { dx, dRow };
        }
        return;
      }
      queuedHop = null;
      const nextRow = Math.max(0, playerRow + dRow);
      const nextX = Math.max(-4.5, Math.min(4.5, playerX + dx * 1.55));
      hopStartX = playerX;
      hopStartZ = -playerRow * ROW_STEP;
      playerRow = nextRow;
      playerX = nextX;
      hopTargetX = nextX;
      hopTargetZ = -nextRow * ROW_STEP;
      hopProgress = 0;

      if (dx < 0) rig.root.rotation.y = -Math.PI / 2;
      else if (dx > 0) rig.root.rotation.y = Math.PI / 2;
      else if (dRow < 0) rig.root.rotation.y = 0;
      else rig.root.rotation.y = Math.PI;

      scaleSpring.impulse(2.0);
      playJumpSfx(mutedRef.current);

      // 앞쪽 새 강줄 미리 생성
      for (let r = playerRow; r <= playerRow + 10; r += 1) {
        ensureRow(r);
      }

      if (playerRow > maxRowReached) {
        maxRowReached = playerRow;
        currentCombo += 1;
        setCombo(currentCombo);
        if (currentCombo >= 5 && !isFever) {
          isFever = true;
          setFever(true);
          setBgmTempoMultiplier(1.15);
        }
        const gained = 15 * (isFever ? 2 : 1);
        currentScore += gained;
        setScore(currentScore);
        if (currentCombo % 4 === 0) {
          pushPopup(isFever ? `FEVER HOP! +${gained}` : `통통 점프! +${gained}`);
          playCollectSfx(currentCombo, mutedRef.current);
        }
      }
    };
    hopActionRef.current = doHop;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === ' ') {
        e.preventDefault();
        doHop(0, 1);
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        doHop(0, -1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        doHop(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        doHop(1, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const detachResize = attachResponsiveResize(container, camera, renderer);
    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      const t = now / 1000;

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
          summary: `징검다리 ${maxRowReached}칸 건너기 성공! · ${currentScore}점`,
        });
        return;
      }

      // 통나무·연잎·오리 배 이동
      for (const row of rows.values()) {
        if (row.isSafeBank) continue;
        for (const p of row.platforms) {
          p.x += row.dir * row.speed * dt;
          if (p.x > HALF_LANE_X + 1.5) p.x = -HALF_LANE_X - 1.5;
          if (p.x < -HALF_LANE_X - 1.5) p.x = HALF_LANE_X + 1.5;
          p.mesh.position.x = p.x;
          p.mesh.position.y = Math.sin(t * 4 + p.x) * 0.05;
        }
      }

      // 물에 빠진 코믹 튜브 복귀 타이머
      if (splashRecoverySec > 0) {
        splashRecoverySec = Math.max(0, splashRecoverySec - dt);
        swimRing.visible = true;
        rig.root.position.y = -0.15 + Math.sin(t * 14) * 0.12;
        rig.root.rotation.y += dt * 8;
        if (splashRecoverySec === 0) {
          swimRing.visible = false;
          // 가장 가까운 안전 잔디둑으로 복귀
          playerRow = Math.floor(playerRow / 4) * 4;
          playerX = 0;
          hopTargetX = 0;
          hopTargetZ = -playerRow * ROW_STEP;
          rig.root.position.set(0, 0.1, hopTargetZ);
          rig.root.rotation.y = Math.PI;
        }
      } else if (hopProgress < 1) {
        hopProgress = Math.min(1, hopProgress + dt * 7.8);
        const curX = THREE.MathUtils.lerp(hopStartX, hopTargetX, hopProgress);
        const curZ = THREE.MathUtils.lerp(hopStartZ, hopTargetZ, hopProgress);
        const arcY = Math.sin(hopProgress * Math.PI) * 1.15;
        rig.root.position.set(curX, 0.1 + arcY, curZ);
      } else {
        // 착지 상태: 강물 위라면 발판 위에 있는지 확인 (넉넉한 착지 보정 +0.52)
        const currentRowObj = rows.get(playerRow);
        if (currentRowObj && !currentRowObj.isSafeBank) {
          const riding = currentRowObj.platforms.find(
            (p) => Math.abs(p.x - playerX) <= p.halfWidth + 0.52,
          );
          if (riding) {
            playerX += currentRowObj.dir * currentRowObj.speed * dt;
            playerX = Math.max(-5.0, Math.min(5.0, playerX));
            rig.root.position.set(playerX, 0.25, -playerRow * ROW_STEP);
            if (queuedHop) {
              const next = queuedHop;
              queuedHop = null;
              doHop(next.dx, next.dRow);
            }
          } else {
            // 풍덩! 코믹 튜브 물방울 연출 + 하트 -1
            splashRecoverySec = 0.72;
            currentHearts -= 1;
            currentCombo = 0;
            isFever = false;
            setFever(false);
            setCombo(0);
            setHearts(currentHearts);
            setBgmTempoMultiplier(1.0);
            cinemachine.addTrauma(0.65);
            particles.spawnBurst(
              new THREE.Vector3(playerX, 0.2, -playerRow * ROW_STEP),
              ['#38BDF8', '#BAE6FD', '#FFFFFF'],
              22,
            );
            pushPopup('풍덩! 튜브 출동!', true);
            playHitSfx(mutedRef.current);

            if (currentHearts <= 0 && !finishedRef.current) {
              finishedRef.current = true;
              setBgmTempoMultiplier(1.0);
              stopBgm();
              playGameOverSfx(mutedRef.current);
              window.setTimeout(() => {
                onFinishRef.current({
                  score: currentScore,
                  summary: `징검다리 ${maxRowReached}칸 건너기 성공! · ${currentScore}점`,
                });
              }, 450);
              return;
            }
          }
        } else {
          rig.root.position.set(playerX, 0.1, -playerRow * ROW_STEP);
          if (queuedHop) {
            const next = queuedHop;
            queuedHop = null;
            doHop(next.dx, next.dRow);
          }
        }
      }

      rig.root.scale.setScalar(Math.max(0.45, scaleSpring.step(dt)));
      rig.setExpression(t % 3.2 < 0.14 ? 'blink' : 'happy');
      physicsWorld.step(dt);
      particles.update(dt);

      const camZ = -playerRow * ROW_STEP;
      cinemachine.setTargetFov(isFever ? 54 : 48);
      cinemachine.update(
        dt,
        { x: playerX * 0.35, y: 0, z: camZ },
        { x: playerX * 0.25, y: 0, z: camZ },
      );
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      hopActionRef.current = null;
      window.cancelAnimationFrame(rafId);
      setBgmTempoMultiplier(1.0);
      stopBgm();
      window.removeEventListener('keydown', onKeyDown);
      rig.cancelFaceLoad();
      particles.dispose();
      detachResize();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student, tuning.speedMult]);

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
        onPointerDown={(e) => {
          e.preventDefault();
          swipeRef.current = { active: true, sx: e.clientX, sy: e.clientY, swiped: false };
          spawnRipple(e.clientX, e.clientY, containerRef.current);
        }}
        onPointerMove={(e) => {
          const st = swipeRef.current;
          if (!st.active || st.swiped) return;
          const dx = e.clientX - st.sx;
          const dy = e.clientY - st.sy;
          if (Math.hypot(dx, dy) > 26) {
            st.swiped = true;
            if (Math.abs(dx) > Math.abs(dy)) {
              hopActionRef.current?.(dx > 0 ? 1 : -1, 0);
            } else {
              hopActionRef.current?.(0, dy < 0 ? 1 : -1);
            }
          }
        }}
        onPointerUp={() => {
          const st = swipeRef.current;
          if (st.active && !st.swiped) {
            hopActionRef.current?.(0, 1);
          }
          st.active = false;
        }}
        onPointerCancel={() => {
          swipeRef.current.active = false;
        }}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 개구리 징검다리 — 스와이프 또는 탭으로 통통 건너가요"
      />

      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap ${
            popup.isHit ? 'text-xl text-[#FB7185]' : 'text-xl text-[#FACC15]'
          }`}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={showGuide}
        mode="swipe-jump"
        label="스와이프 · 탭으로 통통 건너요!"
        ripples={ripples}
      />
    </div>
  );
}
