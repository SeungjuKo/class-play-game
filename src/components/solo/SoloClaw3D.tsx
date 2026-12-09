import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Flame, Star } from 'lucide-react';
import {
  playCollectSfx,
  playFeverStingerSfx,
  playJumpSfx,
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
  HitFlashManager,
  RigidBodyWorld,
  setupToyEnvironment,
  SpringScalar,
  ToyParticleSystem,
  triggerHaptic,
} from '../gameEngine/toyEngine3d';
import { SoloFeverBar } from './SoloFeverBar';
import { getDifficultyTuning, type SoloGameProps } from './SoloRunner3D';
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';

type PrizeKind = 'capsule' | 'bear' | 'crown';

interface ClawPrize {
  id: number;
  kind: PrizeKind;
  points: number;
  mesh: THREE.Group;
  x: number;
  z: number;
  grabbed: boolean;
  delivered: boolean;
}

interface ClawPopup {
  id: number;
  text: string;
  xPct: number;
  isFever?: boolean;
}

const TOTAL_SEC = 55;
const CABINET_HALF_X = 2.7;
const CABINET_HALF_Z = 2.0;
const CHUTE_X = -2.2;
const CHUTE_Z = 1.5;
const FEVER_COMBO_THRESHOLD = 3;

function createPrizeMesh(kind: PrizeKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'capsule') {
    const colors = ['#38BDF8', '#F472B6', '#4ADE80', '#A78BFA'];
    const c = colors[Math.floor(Math.random() * colors.length)];
    const bot = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      makeStandardMat(c, { roughness: 0.25 }),
    );
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      makeStandardMat('#FFFFFF', { roughness: 0.2, transparent: true, opacity: 0.85 }),
    );
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.04, 8, 20),
      makeStandardMat('#FACC15', { roughness: 0.3 }),
    );
    band.rotation.x = Math.PI / 2;
    g.add(bot, top, band);
    g.position.y = 0.42;
    return g;
  }

  if (kind === 'bear') {
    // 황금 곰인형
    const mat = makeStandardMat('#F59E0B', { roughness: 0.35, metalness: 0.15 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), mat);
    body.scale.set(1, 1.05, 0.92);
    body.position.y = 0.42;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), mat);
    head.position.y = 0.92;
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), mat);
      ear.position.set(s * 0.24, 1.18, 0);
      g.add(ear);
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        makeStandardMat('#1e293b'),
      );
      eye.position.set(s * 0.11, 0.96, 0.28);
      g.add(eye);
    }
    const belly = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      makeStandardMat('#FEF3C7', { roughness: 0.5 }),
    );
    belly.position.set(0, 0.42, 0.26);
    g.add(body, head, belly);
    return g;
  }

  // 보석 왕관
  const crownMat = makeStandardMat('#FACC15', {
    roughness: 0.2,
    metalness: 0.5,
    emissive: '#F59E0B',
    emissiveIntensity: 0.2,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.36, 0.36, 12), crownMat);
  base.position.y = 0.24;
  g.add(base);
  for (let i = 0; i < 5; i += 1) {
    const ang = (i / 5) * Math.PI * 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), crownMat);
    tip.position.set(Math.cos(ang) * 0.32, 0.52, Math.sin(ang) * 0.32);
    g.add(tip);
  }
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16),
    makeStandardMat('#38BDF8', { emissive: '#0284C7', emissiveIntensity: 0.45 }),
  );
  gem.position.set(0, 0.32, 0.38);
  g.add(gem);
  return g;
}

/**
 * S9 · 3D 장난감 인형뽑기 (Toy Claw Master)
 * - 투명 유리 박스 안의 3D 크레인 집게를 드래그로 X/Z 이동 + 탭으로 내리기
 * - 집기 성공 및 출구 획득 시 38ms Hit-Stop + SpringScalar(340, 14) 탄성 스쿼시 + 백색 Hit-Flash + 햅틱
 * - 3콤보 무지개 피버 x2 + 피버 스팅어 사운드
 */
export function SoloClaw3D({
  student,
  muted,
  difficulty = 'normal',
  onFinish,
}: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<ClawPopup[]>([]);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(true);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const spawnRippleRef = useRef(spawnRipple);
  spawnRippleRef.current = spawnRipple;
  const finishedRef = useRef(false);
  const popupIdRef = useRef(1);
  const timersRef = useRef<ReturnType<typeof createManagedTimerBag> | null>(null);

  const pushPopup = (text: string, worldX: number, isFever = false) => {
    const id = popupIdRef.current++;
    const xPct = Math.max(18, Math.min(82, ((worldX + 3.2) / 6.4) * 100));
    setPopups((prev) => [...prev.slice(-4), { id, text, xPct, isFever }]);
    timersRef.current?.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 900);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    finishedRef.current = false;
    const timers = createManagedTimerBag();
    timersRef.current = timers;

    startBgm('board', mutedRef.current);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      timers.clearAll();
      return;
    }

    const width = Math.max(300, container.clientWidth || 640);
    const height = Math.max(320, container.clientHeight || 480);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    setupToyEnvironment(scene, {
      topColor: '#F472B6',
      midColor: '#FBCFE8',
      horizonColor: '#FEF9C3',
      fogColor: '#FDF2F8',
      fogDensity: 0.012,
    });

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 5.2, 8.2),
      new THREE.Vector3(0, 1.5, 0),
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();
    const clawSpring = new SpringScalar(1, 340, 14);
    const prizeSpring = new SpringScalar(1, 340, 14);
    const chuteSpring = new SpringScalar(1, 340, 14);

    // 인형뽑기 캐비닛 바닥 + 유리벽 프레임 + 출구 슈트
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.4, 5.2),
      makeStandardMat('#FEF3C7', { roughness: 0.55 }),
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    scene.add(floor);

    const pillarGeo = new THREE.BoxGeometry(0.28, 5.2, 0.28);
    const pillarMat = makeStandardMat('#EF4444', { roughness: 0.3 });
    for (const sx of [-3.2, 3.2]) {
      for (const sz of [-2.5, 2.5]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.position.set(sx, 2.5, sz);
        p.castShadow = true;
        scene.add(p);
      }
    }

    // 반투명 유리 벽
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.1,
    });
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.8, 0.06), glassMat);
    backGlass.position.set(0, 2.4, -2.5);
    scene.add(backGlass);

    // 왼쪽 앞 상품 출구 슈트
    const chute = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.7, 1.45),
      makeStandardMat('#38BDF8', { roughness: 0.35 }),
    );
    chute.position.set(CHUTE_X, 0.35, CHUTE_Z);
    scene.add(chute);

    const chuteHole = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 1.12),
      makeStandardMat('#0F172A', { roughness: 0.9 }),
    );
    chuteHole.rotation.x = -Math.PI / 2;
    chuteHole.position.set(CHUTE_X, 0.71, CHUTE_Z);
    scene.add(chuteHole);

    // 3D 크레인 집게 그룹 (관성 흔들림 피벗 포함)
    const gantryGroup = new THREE.Group();
    gantryGroup.position.set(0, 4.7, 0);
    scene.add(gantryGroup);

    const railBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.3, 0.6),
      makeStandardMat('#FACC15', { roughness: 0.3 }),
    );
    gantryGroup.add(railBox);

    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1, 8),
      makeStandardMat('#475569'),
    );
    gantryGroup.add(cable);

    const clawPivot = new THREE.Group();
    gantryGroup.add(clawPivot);

    const clawHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.3, 0.28, 12),
      makeStandardMat('#EF4444', { roughness: 0.25 }),
    );
    clawPivot.add(clawHead);

    const prongPivots: THREE.Group[] = [];
    for (let i = 0; i < 3; i += 1) {
      const ang = (i / 3) * Math.PI * 2;
      const pGroup = new THREE.Group();
      pGroup.rotation.y = ang;
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.62, 0.11),
        makeStandardMat('#E2E8F0', { metalness: 0.6, roughness: 0.25 }),
      );
      arm.position.set(0.26, -0.34, 0);
      arm.rotation.z = -0.32;
      pGroup.add(arm);
      clawPivot.add(pGroup);
      prongPivots.push(pGroup);
    }

    // 바닥 조준 링
    const aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 28),
      new THREE.MeshBasicMaterial({
        color: '#FACC15',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    aimRing.rotation.x = -Math.PI / 2;
    aimRing.position.y = 0.03;
    scene.add(aimRing);

    // 상품 스폰
    const prizes: ClawPrize[] = [];
    let nextPrizeId = 1;
    const spawnBatch = (count: number) => {
      for (let i = 0; i < count; i += 1) {
        const roll = Math.random();
        const kind: PrizeKind = roll < 0.18 ? 'crown' : roll < 0.48 ? 'bear' : 'capsule';
        const points = kind === 'crown' ? 70 : kind === 'bear' ? 45 : 20;
        let px = 0;
        let pz = 0;
        for (let tries = 0; tries < 10; tries += 1) {
          px = -2.3 + Math.random() * 4.8;
          pz = -1.7 + Math.random() * 3.2;
          if (Math.hypot(px - CHUTE_X, pz - CHUTE_Z) > 1.55) break;
        }
        const mesh = createPrizeMesh(kind);
        mesh.position.set(px, mesh.position.y, pz);
        scene.add(mesh);
        prizes.push({
          id: nextPrizeId++,
          kind,
          points,
          mesh,
          x: px,
          z: pz,
          grabbed: false,
          delivered: false,
        });
      }
    };
    spawnBatch(10);

    // 집게 상태 머신
    type ClawState = 'aim' | 'drop' | 'grab' | 'lift' | 'deliver' | 'release';
    let state: ClawState = 'aim';
    let clawX = 0;
    let clawZ = 0;
    let targetX = 0;
    let targetZ = 0;
    let prevClawX = 0;
    let prevClawZ = 0;
    let swayX = 0;
    let swayZ = 0;
    let cableLen = 0.7;
    let stateTimer = 0;
    let hitStopSec = 0;
    let heldPrize: ClawPrize | null = null;

    let currentScore = 0;
    let currentCombo = 0;
    let caughtCount = 0;
    let isFever = false;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;

    const triggerDrop = () => {
      if (state !== 'aim' || finishedRef.current) return;
      state = 'drop';
      triggerHaptic('tap');
      playJumpSfx(mutedRef.current);
    };

    const dragRef = { active: false, startX: 0, startY: 0, moved: false };
    let autoDropAfterSnap = false;
    const pointerRay = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
    const hitPoint = new THREE.Vector3();

    const projectPointerToCabinet = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      pointerRay.setFromCamera(pointerNdc, camera);
      if (pointerRay.ray.intersectPlane(floorPlane, hitPoint)) {
        return {
          x: Math.max(-CABINET_HALF_X, Math.min(CABINET_HALF_X, hitPoint.x)),
          z: Math.max(-CABINET_HALF_Z, Math.min(CABINET_HALF_Z, hitPoint.z)),
        };
      }
      return {
        x: Math.max(-CABINET_HALF_X, Math.min(CABINET_HALF_X, pointerNdc.x * CABINET_HALF_X)),
        z: Math.max(-CABINET_HALF_Z, Math.min(CABINET_HALF_Z, -pointerNdc.y * CABINET_HALF_Z)),
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      spawnRippleRef.current(e.clientX, e.clientY, container);
      if (state !== 'aim') return;
      dragRef.active = true;
      dragRef.startX = e.clientX;
      dragRef.startY = e.clientY;
      dragRef.moved = false;
      autoDropAfterSnap = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.active || state !== 'aim') return;
      e.preventDefault();
      if (Math.hypot(e.clientX - dragRef.startX, e.clientY - dragRef.startY) > 10) {
        dragRef.moved = true;
      }
      if (dragRef.moved) {
        const pt = projectPointerToCabinet(e.clientX, e.clientY);
        targetX = pt.x;
        targetZ = pt.z;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!dragRef.active) return;
      dragRef.active = false;
      if (state !== 'aim') return;
      if (!dragRef.moved) {
        const pt = projectPointerToCabinet(e.clientX, e.clientY);
        let tappedPrize: ClawPrize | null = null;
        let bestTapDist = 1.05;
        for (const p of prizes) {
          if (p.delivered) continue;
          const d = Math.hypot(p.x - pt.x, p.z - pt.z);
          if (d < bestTapDist) {
            bestTapDist = d;
            tappedPrize = p;
          }
        }
        if (tappedPrize) {
          targetX = tappedPrize.x;
          targetZ = tappedPrize.z;
          autoDropAfterSnap = true;
        } else {
          triggerDrop();
        }
      }
    };

    const keys = { l: false, r: false, u: false, d: false };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = true;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.r = true;
      if (e.key === 'ArrowUp' || e.key === 'w') keys.u = true;
      if (e.key === 'ArrowDown' || e.key === 's') keys.d = true;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        triggerDrop();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = false;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.r = false;
      if (e.key === 'ArrowUp' || e.key === 'w') keys.u = false;
      if (e.key === 'ArrowDown' || e.key === 's') keys.d = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const detachResize = attachResponsiveResize(container, camera, renderer);
    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;

      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        cinemachine.update(rawDt, { x: clawX * 0.2, y: 0 }, { x: clawX * 0.15, y: 0 });
        renderer.render(scene, camera);
        return;
      }

      const dt = rawDt;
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
        const finalScore = currentScore;
        const finalCaught = caughtCount;
        timers.setTimeout(() => {
          onFinishRef.current({
            score: finalScore,
            summary: `장난감 인형 ${finalCaught}개 뽑기 성공! · ${finalScore}점`,
          });
        }, 120);
        return;
      }

      const speed = 6.4 * tuning.speedMult;
      if (state === 'aim') {
        if (keys.l) targetX -= speed * dt;
        if (keys.r) targetX += speed * dt;
        if (keys.u) targetZ -= speed * dt;
        if (keys.d) targetZ += speed * dt;
        targetX = Math.max(-CABINET_HALF_X, Math.min(CABINET_HALF_X, targetX));
        targetZ = Math.max(-CABINET_HALF_Z, Math.min(CABINET_HALF_Z, targetZ));
        clawX += (targetX - clawX) * Math.min(1, dt * 13);
        clawZ += (targetZ - clawZ) * Math.min(1, dt * 13);
        cableLen += (0.7 - cableLen) * Math.min(1, dt * 10);
        if (autoDropAfterSnap && Math.hypot(targetX - clawX, targetZ - clawZ) < 0.12) {
          autoDropAfterSnap = false;
          triggerDrop();
        }
      } else if (state === 'drop') {
        cableLen += 7.8 * tuning.speedMult * dt;
        if (cableLen >= 3.65) {
          cableLen = 3.65;
          state = 'grab';
          stateTimer = 0.16;
          // 넉넉한 자석 판정으로 인형 잡기 성공감 극대화
          let best: ClawPrize | null = null;
          let bestDist = 1.1;
          for (const p of prizes) {
            if (p.delivered) continue;
            const d = Math.hypot(p.x - clawX, p.z - clawZ);
            if (d < bestDist) {
              bestDist = d;
              best = p;
            }
          }
          if (best) {
            best.grabbed = true;
            heldPrize = best;
            hitStopSec = 0.038;
            clawSpring.value = 1.26;
            clawSpring.impulse(1.26);
            prizeSpring.value = 1.26;
            prizeSpring.impulse(1.26);
            hitFlash.trigger(best.mesh, 0.08);
            hitFlash.trigger(clawPivot, 0.08);
            particles.spawnJumpTrail(new THREE.Vector3(best.x, 0.15, best.z), '#FACC15');
            cinemachine.addTrauma(0.28);
            triggerHaptic('collect');
            playSoundEffect('pop', mutedRef.current);
          }
        }
      } else if (state === 'grab') {
        stateTimer -= dt;
        if (stateTimer <= 0) {
          state = 'lift';
        }
      } else if (state === 'lift') {
        cableLen -= 7.2 * dt;
        if (cableLen <= 0.75) {
          cableLen = 0.75;
          if (heldPrize) {
            state = 'deliver';
          } else {
            // 꽝 위로 보너스 (+5점!)
            currentCombo = 0;
            setCombo(0);
            isFever = false;
            setFever(false);
            setBgmTempoMultiplier(1.0);
            currentScore += 5;
            setScore(currentScore);
            pushPopup('아깝다! 위로 +5', clawX);
            state = 'aim';
          }
        }
      } else if (state === 'deliver') {
        const dx = CHUTE_X - clawX;
        const dz = CHUTE_Z - clawZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.16) {
          clawX += (dx / dist) * 7.8 * dt;
          clawZ += (dz / dist) * 7.8 * dt;
        } else {
          state = 'release';
          stateTimer = 0.18;
          if (heldPrize) {
            heldPrize.delivered = true;
            caughtCount += 1;
            currentCombo += 1;
            setCombo(currentCombo);

            let enteredFever = false;
            if (currentCombo >= FEVER_COMBO_THRESHOLD && !isFever) {
              isFever = true;
              enteredFever = true;
              setFever(true);
              setBgmTempoMultiplier(1.15);
            }

            const gained = heldPrize.points * (isFever ? 2 : 1);
            currentScore += gained;
            setScore(currentScore);

            hitStopSec = 0.038;
            clawSpring.value = 1.26;
            clawSpring.impulse(1.26);
            chuteSpring.value = 1.26;
            chuteSpring.impulse(1.26);
            hitFlash.trigger(clawPivot, 0.08);
            hitFlash.trigger(chute, 0.08);

            cinemachine.addTrauma(heldPrize.kind === 'crown' ? 0.55 : 0.35);
            particles.spawnBurst(
              new THREE.Vector3(CHUTE_X, 1.2, CHUTE_Z),
              ['#FACC15', '#F472B6', '#38BDF8', '#FFFFFF'],
              22,
            );
            particles.spawnJumpTrail(
              new THREE.Vector3(CHUTE_X, 0.78, CHUTE_Z),
              isFever ? '#F43F5E' : '#38BDF8',
            );
            pushPopup(
              isFever ? `피버 x2! +${gained}` : `뽑기 성공! +${gained}`,
              CHUTE_X,
              isFever,
            );

            playCollectSfx(currentCombo, mutedRef.current);
            if (enteredFever) {
              playFeverStingerSfx(mutedRef.current);
              triggerHaptic('fever');
            } else {
              triggerHaptic('collect');
            }

            scene.remove(heldPrize.mesh);
            disposeObject3D(heldPrize.mesh);
            heldPrize = null;

            const remainingPrizes = prizes.filter((p) => !p.delivered).length;
            if (remainingPrizes < 4) {
              spawnBatch(6);
            }
          }
        }
      } else if (state === 'release') {
        stateTimer -= dt;
        if (stateTimer <= 0) {
          state = 'aim';
        }
      }

      // 집게 관성 흔들림 물리 + SpringScalar 스쿼시&스트레치
      const vx = (clawX - prevClawX) / Math.max(0.008, dt);
      const vz = (clawZ - prevClawZ) / Math.max(0.008, dt);
      prevClawX = clawX;
      prevClawZ = clawZ;
      swayX +=
        (THREE.MathUtils.clamp(-vx * 0.045, -0.35, 0.35) - swayX) * Math.min(1, dt * 8);
      swayZ +=
        (THREE.MathUtils.clamp(vz * 0.045, -0.35, 0.35) - swayZ) * Math.min(1, dt * 8);

      const clawSquash = Math.max(0.7, clawSpring.step(dt));
      const invClawSquash = 1 / Math.sqrt(clawSquash);
      const chuteSquash = Math.max(0.75, chuteSpring.step(dt));
      const invChuteSquash = 1 / Math.sqrt(chuteSquash);

      gantryGroup.position.set(clawX, 4.7, clawZ);
      cable.scale.set(1, cableLen, 1);
      cable.position.y = -cableLen / 2;
      clawPivot.position.y = -cableLen;
      clawPivot.rotation.set(swayZ, 0, swayX);
      clawPivot.scale.set(invClawSquash, clawSquash, invClawSquash);
      chute.scale.set(invChuteSquash, chuteSquash, invChuteSquash);

      // 집게 발가락 열림/닫힘
      const closed = state === 'grab' || state === 'lift' || state === 'deliver';
      for (const p of prongPivots) {
        p.children[0].rotation.z +=
          ((closed ? 0.18 : -0.32) - p.children[0].rotation.z) * Math.min(1, dt * 12);
      }

      if (heldPrize) {
        const pSquash = Math.max(0.72, prizeSpring.step(dt));
        const invPSquash = 1 / Math.sqrt(pSquash);
        heldPrize.mesh.position.set(clawX, 4.7 - cableLen - 0.65, clawZ);
        heldPrize.mesh.rotation.y += dt * 3;
        heldPrize.mesh.scale.set(invPSquash, pSquash, invPSquash);
      }

      aimRing.position.set(clawX, 0.04, clawZ);
      aimRing.visible = state === 'aim';

      hitFlash.update(dt);
      physicsWorld.step(dt);
      particles.update(dt);
      cinemachine.setTargetFov(isFever ? 52 : 46);
      cinemachine.update(dt, { x: clawX * 0.2, y: 0 }, { x: clawX * 0.15, y: 0 });
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      timers.clearAll();
      timersRef.current = null;
      setBgmTempoMultiplier(1.0);
      stopBgm();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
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
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#FBCFE8] select-none ${
        fever ? 'fever-rainbow-frame' : ''
      }`}
    >
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {fever && (
              <span className="animate-pop-in font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-3 py-0.5 text-sm text-white">
                <Flame className="h-4 w-4 fill-[#EF4444] text-[#1e293b]" aria-hidden="true" />
                <span>FEVER x2!</span>
              </span>
            )}
            {combo >= 2 && (
              <span className="animate-pop-in font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#F472B6] px-3 py-0.5 text-sm text-white">
                {combo}연속 성공!
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 tabular-nums">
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
        <div className="flex justify-center">
          <SoloFeverBar
            combo={combo}
            threshold={FEVER_COMBO_THRESHOLD}
            feverActive={fever}
          />
        </div>
      </div>

      <div
        ref={containerRef}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 장난감 인형뽑기 — 드래그로 이동하고 화면을 톡 눌러 집게를 내립니다"
      />

      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-28 z-20 -translate-x-1/2 whitespace-nowrap ${
            popup.isFever ? 'text-2xl text-[#FACC15]' : 'text-xl text-white'
          }`}
          style={{ left: `${popup.xPct}%` }}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={showGuide}
        mode="drag-x"
        label="드래그로 이동! 화면 톡 집게 내리기!"
        ripples={ripples}
      />
    </div>
  );
}
