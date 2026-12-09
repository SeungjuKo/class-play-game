import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Flame, Heart, Star } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
  playFeverStingerSfx,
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
  createManagedTimerBag,
  createRescueHeartMesh,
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

interface RailSegment {
  mesh: THREE.Group;
  z: number;
  length: number;
  isGap: boolean;
}

interface StarRing {
  mesh: THREE.Mesh;
  y: number;
  isWelcomeCoin?: boolean;
  collected: boolean;
}

interface ActiveRescueHeart {
  mesh: THREE.Group;
  y: number;
  z: number;
}

interface CoasterPopup {
  id: number;
  text: string;
  isHit?: boolean;
}

const TOTAL_SEC = 55;
const OPENING_HOOK_SEC = 4.8;
const FEVER_COMBO_THRESHOLD = 5;
const RESCUE_HEART_COOLDOWN_SEC = 10;
const MAX_RESCUE_HEARTS_PER_RUN = 2;
const RAINBOW = ['#FB7185', '#FB923C', '#FACC15', '#4ADE80', '#38BDF8', '#A78BFA'];

/**
 * S10 · 3D 무지개 코스터 점프 (Rainbow Coaster Jump)
 * - 초반 4.8초 오프닝 훅: 끊어진 구멍 없이 황금 코인·별 고리 환영 트랙 제공!
 * - 별 고리/코인 획득 시 35ms Hit-Stop + 카트 SpringScalar(340, 14) 스쿼시 + 백색 Hit-Flash + 햅틱
 * - 하트 1개 위기 시 10초 쿨다운(판당 최대 2회) DDA 회복 하트 스폰
 */
export function SoloCoaster3D({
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
  const [openingHook, setOpeningHook] = useState(true);
  const [rescueHint, setRescueHint] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<CoasterPopup[]>([]);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(true);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef(false);
  const popupIdRef = useRef(1);
  const jumpActionRef = useRef<(() => void) | null>(null);
  const timersRef = useRef<ReturnType<typeof createManagedTimerBag> | null>(null);

  const pushPopup = (text: string, isHit = false) => {
    const id = popupIdRef.current++;
    setPopups((prev) => [...prev.slice(-4), { id, text, isHit }]);
    timersRef.current?.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 800);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    finishedRef.current = false;
    const timers = createManagedTimerBag();
    timersRef.current = timers;

    startBgm('rocket', mutedRef.current);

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
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    setupToyEnvironment(scene, {
      topColor: '#0284C7',
      midColor: '#7DD3FC',
      horizonColor: '#FEF9C3',
      fogColor: '#E0F2FE',
      fogDensity: 0.014,
    });

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 120);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(4.8, 3.8, 7.6),
      new THREE.Vector3(0, 1.4, -3.5),
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();

    // 3D 카트 + 내 커스텀 3D 아바타
    const cartGroup = new THREE.Group();
    const cartBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.65, 2.0),
      makeStandardMat('#EF4444', { roughness: 0.3 }),
    );
    cartBody.position.y = 0.45;
    cartBody.castShadow = true;
    cartGroup.add(cartBody);

    const cartTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.16, 2.06),
      makeStandardMat('#FACC15', { roughness: 0.25 }),
    );
    cartTrim.position.y = 0.72;
    cartGroup.add(cartTrim);

    const boosterFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 1.2, 8),
      makeStandardMat('#F97316', { emissive: '#FACC15', emissiveIntensity: 0.9 }),
    );
    boosterFlame.rotation.x = Math.PI / 2;
    boosterFlame.position.set(0, 0.48, 1.55);
    cartGroup.add(boosterFlame);

    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    rig.root.scale.setScalar(0.64);
    rig.root.position.set(0, 0.45, 0);
    rig.root.rotation.y = Math.PI;
    cartGroup.add(rig.root);
    scene.add(cartGroup);

    // 무지개 레일 세그먼트 & 공중 별 고리/환영 코인 생성
    const segments: RailSegment[] = [];
    const rings: StarRing[] = [];
    let nextZ = 4;
    let colorIdx = 0;
    let prevWasGap = false;
    let spawnedSegmentCount = 0;

    const spawnSegment = (forceSafe = false, welcomeReward = false) => {
      spawnedSegmentCount += 1;
      // 연속 갭(억까) 100% 방지 & 초반 4.8초 환영 구간은 끊어진 구멍 0%!
      const isGap = !forceSafe && !prevWasGap && Math.random() < 0.28;
      prevWasGap = isGap;
      const length = isGap ? 3.1 : 5.5;
      const g = new THREE.Group();
      if (!isGap) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.36, length),
          makeStandardMat(RAINBOW[colorIdx % RAINBOW.length], { roughness: 0.35 }),
        );
        rail.position.y = -0.18;
        rail.receiveShadow = true;
        g.add(rail);
        colorIdx += 1;
      }
      g.position.z = nextZ - length / 2;
      scene.add(g);
      segments.push({ mesh: g, z: g.position.z, length, isGap });

      if (welcomeReward && spawnedSegmentCount >= 2) {
        // 초반 환영 구간: 낮고 먹기 쉬운 황금 코인과 별 고리를 교차 배치!
        const isCoin = spawnedSegmentCount % 2 === 0;
        const ringY = isCoin ? 1.15 : 1.55;
        const rewardMesh = isCoin
          ? new THREE.Mesh(
              new THREE.CylinderGeometry(0.55, 0.55, 0.16, 18),
              makeStandardMat('#FACC15', {
                emissive: '#F59E0B',
                emissiveIntensity: 0.55,
                roughness: 0.2,
                metalness: 0.35,
              }),
            )
          : new THREE.Mesh(
              new THREE.TorusGeometry(0.85, 0.14, 10, 22),
              makeStandardMat('#FACC15', {
                emissive: '#F59E0B',
                emissiveIntensity: 0.45,
                roughness: 0.2,
              }),
            );
        if (isCoin) {
          rewardMesh.rotation.x = Math.PI / 2;
        }
        rewardMesh.position.set(0, ringY, g.position.z);
        scene.add(rewardMesh);
        rings.push({ mesh: rewardMesh, y: ringY, isWelcomeCoin: isCoin, collected: false });
      } else if (Math.random() < 0.65) {
        const ringY = isGap ? 2.6 : 1.5 + Math.random() * 1.7;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.85, 0.14, 10, 22),
          makeStandardMat('#FACC15', {
            emissive: '#F59E0B',
            emissiveIntensity: 0.45,
            roughness: 0.2,
          }),
        );
        ring.position.set(0, ringY, g.position.z);
        scene.add(ring);
        rings.push({ mesh: ring, y: ringY, collected: false });
      }
      nextZ -= length;
    };

    // 처음 14개 세그먼트(~77m)는 초반 4.8초 환영 무결점 트랙!
    for (let i = 0; i < 16; i += 1) {
      spawnSegment(i < 14, i < 10);
    }

    // 배경 둥둥 구름
    for (let i = 0; i < 10; i += 1) {
      const cloud = new THREE.Mesh(
        new THREE.SphereGeometry(1.4 + Math.random() * 1.1, 12, 10),
        makeStandardMat('#FFFFFF', { roughness: 0.9 }),
      );
      cloud.position.set(
        (i % 2 === 0 ? -1 : 1) * (5 + Math.random() * 6),
        -1.5 + Math.random() * 4,
        -i * 7,
      );
      scene.add(cloud);
    }

    let cartY = 0;
    let cartVy = 0;
    let jumpsUsed = 0;
    let coyoteTimer = 0;
    let jumpBufferTimer = 0;
    let flipSpin = 0;
    let boostTimer = 0;
    let invulnSec = 0;
    let hitStopSec = 0;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let ringsPassed = 0;
    let isFever = false;
    let isOpeningHook = true;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;
    const scaleSpring = new SpringScalar(1, 340, 14);

    // DDA 회복 하트 상태 (하트 1개 위기 시 10초 쿨다운, 판당 최대 2회)
    let activeRescueHeart: ActiveRescueHeart | null = null;
    let rescueCooldownSec = 0;
    let rescueSpawnCount = 0;

    const clearRescueHeart = () => {
      if (!activeRescueHeart) return;
      scene.remove(activeRescueHeart.mesh);
      disposeObject3D(activeRescueHeart.mesh);
      activeRescueHeart = null;
      setRescueHint(false);
    };

    const executeJump = (isFirst: boolean) => {
      jumpsUsed = isFirst ? 1 : 2;
      coyoteTimer = 0;
      jumpBufferTimer = 0;
      cartVy = isFirst ? 13.0 : 11.8;
      scaleSpring.impulse(2.4);
      triggerHaptic('tap');
      if (!isFirst) {
        flipSpin = Math.PI * 2;
        particles.spawnBurst(
          new THREE.Vector3(0, cartY + 0.5, 0),
          ['#FACC15', '#38BDF8', '#F472B6'],
          16,
        );
        pushPopup('2단 점프!');
      } else {
        particles.spawnJumpTrail(cartGroup.position, '#38BDF8');
      }
      playJumpSfx(mutedRef.current);
    };

    const doJump = () => {
      if (finishedRef.current) return;
      if (jumpsUsed === 0 || coyoteTimer > 0) {
        executeJump(true);
      } else if (jumpsUsed === 1) {
        executeJump(false);
      } else {
        jumpBufferTimer = 0.16;
      }
    };
    jumpActionRef.current = doJump;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        doJump();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const detachResize = attachResponsiveResize(container, camera, renderer);
    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      const t = now / 1000;

      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        cinemachine.update(rawDt, { x: 0, y: cartY * 0.35 }, { x: 0, y: cartY * 0.25 });
        renderer.render(scene, camera);
        return;
      }

      const dt = rawDt;
      elapsedTotal += dt;

      if (isOpeningHook && elapsedTotal >= OPENING_HOOK_SEC) {
        isOpeningHook = false;
        setOpeningHook(false);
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
        const finalScore = currentScore;
        const finalRings = ringsPassed;
        timers.setTimeout(() => {
          onFinishRef.current({
            score: finalScore,
            summary: `별 고리 ${finalRings}개 통과! · ${finalScore}점`,
          });
        }, 120);
        return;
      }

      if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
      if (invulnSec > 0) invulnSec = Math.max(0, invulnSec - dt);
      if (rescueCooldownSec > 0) rescueCooldownSec = Math.max(0, rescueCooldownSec - dt);

      // 하트 1개 위기 DDA 회복 하트 스폰
      if (
        currentHearts === 1 &&
        !activeRescueHeart &&
        rescueCooldownSec <= 0 &&
        rescueSpawnCount < MAX_RESCUE_HEARTS_PER_RUN &&
        !finishedRef.current
      ) {
        const heartMesh = createRescueHeartMesh();
        heartMesh.scale.setScalar(1.35);
        const spawnY = 1.35;
        const spawnZ = -26;
        heartMesh.position.set(0, spawnY, spawnZ);
        scene.add(heartMesh);
        activeRescueHeart = { mesh: heartMesh, y: spawnY, z: spawnZ };
        rescueSpawnCount += 1;
        rescueCooldownSec = RESCUE_HEART_COOLDOWN_SEC;
        setRescueHint(true);
      }

      const speed =
        (13.5 + Math.min(8, elapsedTotal * 0.14)) *
        tuning.speedMult *
        (boostTimer > 0 ? 1.38 : isFever ? 1.2 : 1);

      // 레일 이동
      let overSolidRail = false;
      for (let i = segments.length - 1; i >= 0; i -= 1) {
        const seg = segments[i];
        seg.z += speed * dt;
        seg.mesh.position.z = seg.z;
        if (!seg.isGap && Math.abs(seg.z) <= seg.length / 2 + 0.45) {
          overSolidRail = true;
        }
        if (seg.z > 10) {
          scene.remove(seg.mesh);
          disposeObject3D(seg.mesh);
          segments.splice(i, 1);
        }
      }
      nextZ += speed * dt;
      while (nextZ > -58) {
        const safeWelcome = elapsedTotal < OPENING_HOOK_SEC;
        spawnSegment(safeWelcome, safeWelcome);
      }

      // 카트 점프 & 중력 + 코요테 타임(140ms) & 입력 버퍼(160ms)
      if (jumpBufferTimer > 0) jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);
      cartVy -= 30 * dt;
      cartY += cartVy * dt;
      if (overSolidRail && cartY <= 0 && cartVy <= 0) {
        cartY = 0;
        cartVy = 0;
        jumpsUsed = 0;
        coyoteTimer = 0.14;
        if (jumpBufferTimer > 0) {
          executeJump(true);
        }
      } else {
        if (coyoteTimer > 0) coyoteTimer = Math.max(0, coyoteTimer - dt);
      }

      if (cartY < -2.2) {
        // 구름 아래로 낙하 -> 하트 -1 & 안전 복귀 (초반 오프닝 구간은 혹시라도 무적 보호)
        cartY = 2.4;
        cartVy = 4;
        jumpsUsed = 0;
        if (invulnSec <= 0 && elapsedTotal >= OPENING_HOOK_SEC) {
          currentHearts -= 1;
          currentCombo = 0;
          isFever = false;
          setFever(false);
          setCombo(0);
          setHearts(currentHearts);
          setBgmTempoMultiplier(1.0);
          invulnSec = 1.4;
          hitStopSec = 0.035;
          cinemachine.addTrauma(0.75);
          triggerHaptic('heavy');
          pushPopup('앗! 구름 점프!', true);
          playHitSfx(mutedRef.current);
          if (currentHearts <= 0 && !finishedRef.current) {
            finishedRef.current = true;
            setBgmTempoMultiplier(1.0);
            stopBgm();
            playGameOverSfx(mutedRef.current);
            const finalScore = currentScore;
            const finalRings = ringsPassed;
            timers.setTimeout(() => {
              onFinishRef.current({
                score: finalScore,
                summary: `별 고리 ${finalRings}개 통과! · ${finalScore}점`,
              });
            }, 400);
            return;
          }
        }
      }

      if (flipSpin > 0) {
        const step = Math.min(flipSpin, dt * 15);
        flipSpin -= step;
        cartGroup.rotation.x = -flipSpin;
      } else {
        cartGroup.rotation.x = THREE.MathUtils.clamp(cartVy * 0.03, -0.25, 0.35);
      }

      const squashVal = Math.max(0.65, scaleSpring.step(dt));
      const invSquash = 1 / Math.sqrt(squashVal);
      cartGroup.position.y = cartY;
      cartGroup.scale.set(invSquash, squashVal, invSquash);
      cartGroup.visible = invulnSec > 0 ? Math.floor(invulnSec * 16) % 2 === 0 : true;
      boosterFlame.scale.set(
        boostTimer > 0 ? 1.5 : 1,
        (boostTimer > 0 ? 1.9 : 0.85) + Math.sin(t * 36) * 0.3,
        boostTimer > 0 ? 1.5 : 1,
      );

      // DDA 회복 하트 이동 & 획득 판정
      if (activeRescueHeart) {
        activeRescueHeart.z += speed * dt;
        activeRescueHeart.mesh.position.z = activeRescueHeart.z;
        activeRescueHeart.mesh.position.y =
          activeRescueHeart.y + Math.sin(t * 5) * 0.16;
        activeRescueHeart.mesh.rotation.y += dt * 3.2;

        if (
          Math.abs(activeRescueHeart.z) < 1.15 &&
          Math.abs(activeRescueHeart.y - (cartY + 0.9)) < 1.5
        ) {
          const healY = activeRescueHeart.y;
          clearRescueHeart();
          currentHearts = Math.min(3, currentHearts + 1);
          setHearts(currentHearts);
          hitStopSec = 0.035;
          scaleSpring.value = 1.26;
          scaleSpring.impulse(2.0);
          hitFlash.trigger(cartGroup, 0.08);
          cinemachine.addTrauma(0.32);
          particles.spawnBurst(
            new THREE.Vector3(0, healY, 0),
            ['#FB7185', '#FACC15', '#FFFFFF'],
            24,
          );
          particles.spawnJumpTrail(new THREE.Vector3(0, healY, 0), '#FB7185');
          triggerHaptic('collect');
          pushPopup('하트 회복!');
          playCollectSfx(currentCombo + 3, mutedRef.current);
        } else if (activeRescueHeart.z > 8) {
          clearRescueHeart();
        }
      }

      // 별 고리 / 환영 코인 통과 판정
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const r = rings[i];
        r.mesh.position.z += speed * dt;
        if (r.isWelcomeCoin) {
          r.mesh.rotation.z += dt * 4.5;
        } else {
          r.mesh.rotation.z += dt * 3.5;
        }
        if (
          !r.collected &&
          Math.abs(r.mesh.position.z) < 1.05 &&
          Math.abs(r.y - (cartY + 1.0)) < 1.4
        ) {
          r.collected = true;
          ringsPassed += 1;
          currentCombo += 1;
          boostTimer = 1.6;
          setCombo(currentCombo);

          let enteredFever = false;
          if (currentCombo >= FEVER_COMBO_THRESHOLD && !isFever) {
            isFever = true;
            enteredFever = true;
            setFever(true);
            setBgmTempoMultiplier(1.15);
          }

          const basePts = r.isWelcomeCoin ? 20 : 25;
          const gained = basePts * (isFever ? 2 : 1);
          currentScore += gained;
          setScore(currentScore);

          hitStopSec = 0.035;
          scaleSpring.value = 1.26;
          scaleSpring.impulse(1.8);
          hitFlash.trigger(cartGroup, 0.08);
          cinemachine.addTrauma(0.32);
          particles.spawnBurst(
            new THREE.Vector3(0, r.y, 0),
            ['#FACC15', '#38BDF8', '#F472B6', '#FFFFFF'],
            20,
          );
          pushPopup(
            isFever
              ? `피버 부스트! +${gained}`
              : r.isWelcomeCoin
                ? `보너스 코인! +${gained}`
                : `부스트! +${gained}`,
          );
          playCollectSfx(currentCombo, mutedRef.current);
          if (enteredFever) {
            playFeverStingerSfx(mutedRef.current);
            triggerHaptic('fever');
          } else {
            triggerHaptic('collect');
          }

          scene.remove(r.mesh);
          disposeObject3D(r.mesh);
          rings.splice(i, 1);
          continue;
        }
        if (r.mesh.position.z > 8) {
          scene.remove(r.mesh);
          disposeObject3D(r.mesh);
          rings.splice(i, 1);
        }
      }

      rig.setExpression(t % 3.2 < 0.14 ? 'blink' : 'happy');
      hitFlash.update(dt);
      physicsWorld.step(dt);
      particles.update(dt);
      cinemachine.setTargetFov(boostTimer > 0 ? 68 : isFever ? 63 : 52);
      cinemachine.update(dt, { x: 0, y: cartY * 0.35 }, { x: 0, y: cartY * 0.25 });
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      jumpActionRef.current = null;
      window.cancelAnimationFrame(rafId);
      timers.clearAll();
      timersRef.current = null;
      clearRescueHeart();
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
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#7DD3FC] select-none ${
        fever ? 'fever-rainbow-frame' : ''
      }`}
    >
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
        <div className="flex justify-center">
          <SoloFeverBar
            combo={combo}
            threshold={FEVER_COMBO_THRESHOLD}
            feverActive={fever}
            openingHookActive={openingHook}
            rescueHint={rescueHint}
          />
        </div>
      </div>

      <div
        ref={containerRef}
        onPointerDown={(e) => {
          e.preventDefault();
          jumpActionRef.current?.();
          spawnRipple(e.clientX, e.clientY, containerRef.current);
        }}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 무지개 코스터 점프 — 화면을 탭하면 점프 및 2단 점프합니다"
      />

      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-28 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap ${
            popup.isHit ? 'text-xl text-[#FB7185]' : 'text-2xl text-[#FACC15]'
          }`}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={showGuide}
        mode="tap"
        label="화면을 톡톡! 공중 2단 점프!"
        ripples={ripples}
      />
    </div>
  );
}
