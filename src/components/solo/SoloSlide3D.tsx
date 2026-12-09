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
  createDizzyStarsRig,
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

type SlideEntityKind = 'ring' | 'boost' | 'ball' | 'rescue-heart';

interface SlideEntity {
  kind: SlideEntityKind;
  lane: number;
  mesh: THREE.Object3D;
  collected: boolean;
}

interface SlidePopup {
  id: number;
  text: string;
  xPct: number;
  comboLevel: number;
  isHit?: boolean;
}

const LANE_X = [-1.8, 0, 1.8];
const LANE_XPCT = [26, 50, 74];
const TOTAL_SEC = 55;
const BASE_SCALE = 0.78;
const RAINBOW_BANDS = ['#FB7185', '#FB923C', '#FACC15', '#4ADE80', '#38BDF8', '#A78BFA'];

/**
 * S8 · 3D 무지개 터보 슬라이더 (폴가이즈 스타일 초고속 하늘 미끄럼틀!)
 * - 무지개 트랙을 초고속으로 드리프트하며 터보 부스터 패드(Dynamic FOV 68)와 무지개 링을 통과!
 * - 굴러오는 대형 비치볼을 점프·드리프트로 피하고, 5콤보 시 무지개 하이퍼 피버(무적·거대화·2배·BGM 1.15x)!
 */
export function SoloSlide3D({
  student,
  muted,
  difficulty = 'normal',
  onFinish,
}: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [started, setStarted] = useState(false);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [openingHook, setOpeningHook] = useState(true);
  const [rescueHint, setRescueHint] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<SlidePopup[]>([]);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(started);

  const timersRef = useRef(createManagedTimerBag());
  const startedRef = useRef(false);
  const laneRef = useRef(1);
  const pointerTargetXRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startAt: number;
    jumped: boolean;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, startAt: 0, jumped: false, moved: false });
  const jumpYRef = useRef(0);
  const jumpVelRef = useRef(0);
  const jumpTrailTriggerRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef(false);
  const popupIdRef = useRef(1);

  const pushPopup = (text: string, laneIndex: number, comboLevel: number, isHit = false) => {
    const id = popupIdRef.current++;
    const xPct = LANE_XPCT[laneIndex] ?? 50;
    setPopups((prev) => [...prev.slice(-5), { id, text, xPct, comboLevel, isHit }]);
    timersRef.current.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 780);
  };

  const beginPlayNow = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    playSoundEffect('pop', mutedRef.current);
    startBgm('red-light', mutedRef.current);
    setBgmTempoMultiplier(1.0);
  };

  const moveLeft = () => {
    if (!startedRef.current) {
      beginPlayNow();
      return;
    }
    laneRef.current = Math.max(0, laneRef.current - 1);
  };

  const moveRight = () => {
    if (!startedRef.current) {
      beginPlayNow();
      return;
    }
    laneRef.current = Math.min(2, laneRef.current + 1);
  };

  const triggerJump = () => {
    if (finishedRef.current) return;
    if (!startedRef.current) {
      beginPlayNow();
      return;
    }
    if (jumpYRef.current <= 0.02) {
      jumpVelRef.current = 12.6;
      jumpTrailTriggerRef.current = true;
      playJumpSfx(mutedRef.current);
    }
  };

  useEffect(() => {
    return () => {
      setBgmTempoMultiplier(1.0);
      stopBgm();
    };
  }, []);

  useEffect(() => {
    if (startedRef.current) {
      if (muted) stopBgm();
      else startBgm('red-light', false);
    }
  }, [muted]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        moveLeft();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        moveRight();
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        triggerJump();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const timers = createManagedTimerBag();
    timersRef.current = timers;
    finishedRef.current = false;
    setOpeningHook(true);
    setRescueHint(false);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const width = Math.max(300, container.clientWidth || 640);
    const height = Math.max(320, container.clientHeight || 480);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    setupToyEnvironment(scene, {
      topColor: '#0EA5E9',
      midColor: '#7DD3FC',
      horizonColor: '#FDE68A',
      fogColor: '#E0F2FE',
      fogDensity: 0.019,
    });

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 80);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 4.2, 6.2),
      new THREE.Vector3(0, 1.1, -8),
      52,
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();

    // 스크롤되는 무지개 슬라이드 패널들
    const slideSegments: THREE.Mesh[] = [];
    for (let i = 0; i < 18; i += 1) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.35, 3.8),
        makeStandardMat(RAINBOW_BANDS[i % RAINBOW_BANDS.length], { roughness: 0.35 }),
      );
      seg.position.set(0, -0.18, 6 - i * 3.8);
      seg.receiveShadow = true;
      scene.add(seg);
      slideSegments.push(seg);
    }

    // 양옆 흰색 안전 가드레일
    for (const sx of [-3.35, 3.35]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.55, 70),
        makeStandardMat('#FFFFFF', { roughness: 0.4 }),
      );
      rail.position.set(sx, 0.25, -24);
      scene.add(rail);
    }

    // 내 3D 풀바디 아바타 + 코믹 별
    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    rig.root.scale.setScalar(BASE_SCALE);
    rig.root.position.set(0, 0, 1.2);
    rig.root.traverse((c) => {
      if (c instanceof THREE.Mesh) c.castShadow = true;
    });
    scene.add(rig.root);

    const dizzyStars = createDizzyStarsRig();
    dizzyStars.position.set(0, 2.35, 0);
    rig.root.add(dizzyStars);

    const laneXSpring = new SpringScalar(0, 230, 16);
    const tiltSpring = new SpringScalar(0, 180, 14);
    const scaleSpring = new SpringScalar(BASE_SCALE, 260, 16);

    const entities: SlideEntity[] = [];
    let spawnCooldown = 0.72;
    let dustTimer = 0;
    let turboTimer = 0;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let ringsPassed = 0;
    let isFeverActive = false;
    let isOpeningHook = true;
    let rescueCount = 0;
    let rescueCooldown = 0;
    let hasActiveRescue = false;
    let hitStopSec = 0;
    let invulnSec = 0;
    let comicSpinSec = 0;
    let exprTimer = 0;
    let activeExpr: 'happy' | 'hit' = 'happy';
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;

    const createGoldenRing = () => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.14, 10, 24),
        makeStandardMat('#FACC15', {
          emissive: '#FDE047',
          emissiveIntensity: 0.48,
          metalness: 0.35,
        }),
      );
      ring.position.y = 1.05;
      ring.castShadow = true;
      return ring;
    };

    const createBoostPad = () => {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 0.12, 1.6),
        makeStandardMat('#FACC15', { emissive: '#F59E0B', emissiveIntensity: 0.75 }),
      );
      pad.position.y = 0.08;
      return pad;
    };

    // 오프닝 황금 훅(0~4.8초): 중앙 레인에 연속 황금 링 4개 + 터보 부스터 1개 기차 즉시 배치!
    for (let oi = 0; oi < 5; oi += 1) {
      const zPos = -5.5 - oi * 3.1;
      if (oi < 4) {
        const ring = createGoldenRing();
        ring.position.x = LANE_X[1];
        ring.position.z = zPos;
        scene.add(ring);
        entities.push({ kind: 'ring', lane: 1, mesh: ring, collected: false });
      } else {
        const pad = createBoostPad();
        pad.position.x = LANE_X[1];
        pad.position.z = zPos;
        scene.add(pad);
        entities.push({ kind: 'boost', lane: 1, mesh: pad, collected: false });
      }
    }

    const spawnRescueHeart = () => {
      const lane = laneRef.current;
      const heartMesh = createRescueHeartMesh();
      heartMesh.traverse((c) => {
        if (c instanceof THREE.Mesh) c.castShadow = true;
      });
      heartMesh.position.set(LANE_X[lane], 0.9, -26);
      scene.add(heartMesh);
      entities.push({
        kind: 'rescue-heart',
        lane,
        mesh: heartMesh,
        collected: false,
      });
      hasActiveRescue = true;
      rescueCount += 1;
      rescueCooldown = 9.5;
      setRescueHint(true);
    };

    const setFeverState = (nextFever: boolean) => {
      if (isFeverActive === nextFever) return;
      isFeverActive = nextFever;
      setFever(nextFever);
      setBgmTempoMultiplier(nextFever ? 1.15 : 1.0);
      scaleSpring.target = nextFever ? BASE_SCALE * 1.28 : BASE_SCALE;
      if (nextFever) {
        scaleSpring.impulse(2.8);
        cinemachine.addTrauma(0.55);
        particles.spawnBurst(
          rig.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
          ['#FACC15', '#38BDF8', '#F472B6', '#4ADE80'],
          24,
        );
        pushPopup('무지개 피버 x2!', laneRef.current, currentCombo);
        playFeverStingerSfx(mutedRef.current);
        triggerHaptic('fever');
      }
    };

    const spawnEntity = () => {
      const inOpening = elapsedTotal < 4.8;
      const lane = inOpening
        ? Math.random() < 0.65
          ? 1
          : Math.floor(Math.random() * 3)
        : Math.floor(Math.random() * 3);
      const roll = Math.random();
      let kind: SlideEntityKind = 'ring';
      let mesh: THREE.Object3D;

      if (!inOpening && roll < 0.34) {
        kind = 'ball';
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 16, 14),
          makeStandardMat('#EF4444', { roughness: 0.3, emissive: '#FB7185', emissiveIntensity: 0.2 }),
        );
        ball.position.y = 0.62;
        ball.castShadow = true;
        mesh = ball;
      } else if (roll < (inOpening ? 0.32 : 0.56)) {
        kind = 'boost';
        mesh = createBoostPad();
      } else {
        kind = 'ring';
        mesh = createGoldenRing();
      }

      mesh.position.x = LANE_X[lane];
      mesh.position.z = -34;
      scene.add(mesh);
      entities.push({ kind, lane, mesh, collected: false });
    };

    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      const t = now / 1000;

      hitFlash.update(rawDt);

      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        cinemachine.update(rawDt, { x: rig.root.position.x * 0.45, y: 0 });
        renderer.render(scene, camera);
        return;
      }

      const dt = rawDt;

      if (!startedRef.current) {
        rig.root.position.set(0, Math.max(0, Math.sin(t * 4.5)) * 0.25, 1.2);
        rig.root.rotation.y = Math.sin(t * 1.4) * 0.25;
        rig.rightArmPivot.rotation.z = -2.4 + Math.sin(t * 9) * 0.45;
        rig.setExpression(t % 3.2 < 0.14 ? 'blink' : 'happy');
        cinemachine.setTargetFov(48);
        cinemachine.update(dt, { x: 0, y: 0.9, z: 0.6 }, { x: 0, y: -0.5, z: -1.1 });
        renderer.render(scene, camera);
        return;
      }

      if (finishedRef.current) {
        physicsWorld.step(dt);
        particles.update(dt);
        renderer.render(scene, camera);
        return;
      }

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
      if (elapsedTotal >= TOTAL_SEC) {
        finishedRef.current = true;
        setBgmTempoMultiplier(1.0);
        stopBgm();
        playSoundEffect('finish', mutedRef.current);
        onFinishRef.current({
          score: currentScore,
          summary: `무지개 슬라이드 완주! 링·부스터 ${ringsPassed}회 통과 · ${currentScore}점`,
        });
        return;
      }

      if (turboTimer > 0) {
        turboTimer = Math.max(0, turboTimer - dt);
        if (turboTimer === 0) setTurbo(false);
      }

      const baseSpd = (15.5 + Math.min(9.5, elapsedTotal * 0.16)) * tuning.speedMult;
      const slideSpeed = baseSpd * (turboTimer > 0 ? 1.45 : isFeverActive ? 1.26 : 1);

      // 무지개 세그먼트 고속 스크롤
      for (const seg of slideSegments) {
        seg.position.z += slideSpeed * dt;
        if (seg.position.z > 10) {
          seg.position.z -= 18 * 3.8;
        }
      }

      // 2차 스프링 레인/손가락 드리프트 + Banking/Tilt 최대 35°
      laneXSpring.target =
        pointerTargetXRef.current !== null
          ? pointerTargetXRef.current
          : LANE_X[laneRef.current];
      rig.root.position.x = laneXSpring.step(dt);

      if (jumpTrailTriggerRef.current) {
        jumpTrailTriggerRef.current = false;
        scaleSpring.impulse(2.4);
        particles.spawnJumpTrail(rig.root.position, '#FACC15');
      }

      if (jumpYRef.current > 0 || jumpVelRef.current > 0) {
        jumpYRef.current += jumpVelRef.current * dt;
        jumpVelRef.current -= 32 * dt;
        if (jumpYRef.current <= 0) {
          jumpYRef.current = 0;
          jumpVelRef.current = 0;
          scaleSpring.impulse(-2.2);
          particles.spawnDustPuff(rig.root.position, true);
        }
      }

      rig.root.position.y = jumpYRef.current;
      const sc = Math.max(0.5, scaleSpring.step(dt));
      rig.root.scale.setScalar(sc);

      tiltSpring.target = THREE.MathUtils.clamp(-laneXSpring.velocity * 0.06, -0.58, 0.58);
      const bank = tiltSpring.step(dt);

      if (comicSpinSec > 0) {
        comicSpinSec = Math.max(0, comicSpinSec - dt);
        rig.root.rotation.y += dt * 16;
        dizzyStars.visible = true;
        dizzyStars.rotation.y = t * 7.5;
      } else {
        rig.root.rotation.y = Math.PI;
        rig.root.rotation.z = bank;
        rig.root.rotation.x = 0.22; // 앞으로 숙이며 슬라이딩!
        dizzyStars.visible = false;
      }

      rig.leftArmPivot.rotation.z = 1.1;
      rig.rightArmPivot.rotation.z = -1.1;

      if (invulnSec > 0) {
        invulnSec = Math.max(0, invulnSec - dt);
        rig.root.visible = Math.floor(invulnSec * 18) % 2 === 0;
      } else {
        rig.root.visible = true;
      }

      if (jumpYRef.current <= 0.05) {
        dustTimer -= dt;
        if (dustTimer <= 0) {
          dustTimer = turboTimer > 0 || isFeverActive ? 0.05 : 0.11;
          particles.spawnDustPuff(rig.root.position, turboTimer > 0 || isFeverActive);
        }
      }

      // 엔티티 스폰 & 판정
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        spawnEntity();
        spawnCooldown = Math.max(0.2, (0.68 - elapsedTotal * 0.005) * tuning.spawnMult);
      }

      for (let i = entities.length - 1; i >= 0; i -= 1) {
        const ent = entities[i];
        ent.mesh.position.z += slideSpeed * dt;
        if (ent.kind === 'ball') {
          ent.mesh.rotation.x += dt * 6;
        } else if (ent.kind === 'ring') {
          ent.mesh.rotation.z += dt * 3.2;
        } else if (ent.kind === 'rescue-heart') {
          ent.mesh.rotation.y += dt * 3.5;
          ent.mesh.position.y = 0.9 + Math.sin(t * 5.2 + i) * 0.14;
        }

        const dz = Math.abs(ent.mesh.position.z - rig.root.position.z);
        const dx = Math.abs(ent.mesh.position.x - rig.root.position.x);

        if (
          !ent.collected &&
          ent.kind === 'rescue-heart' &&
          dz < 0.95 &&
          dx < 0.95 &&
          jumpYRef.current < 1.65
        ) {
          ent.collected = true;
          hasActiveRescue = false;
          setRescueHint(false);
          currentHearts = Math.min(3, currentHearts + 1);
          setHearts(currentHearts);
          hitFlash.trigger(rig.root, 0.08);
          scaleSpring.impulse(2.2);
          cinemachine.addTrauma(0.32);
          particles.spawnBurst(
            ent.mesh.position.clone(),
            ['#FB7185', '#FACC15', '#FFFFFF'],
            22,
          );
          pushPopup('하트 회복!', ent.lane, currentCombo + 1);
          activeExpr = 'happy';
          exprTimer = 0.65;
          playSoundEffect('correct', mutedRef.current);
          triggerHaptic('fever');
          scene.remove(ent.mesh);
          disposeObject3D(ent.mesh);
          entities.splice(i, 1);
          continue;
        }

        if (!ent.collected && dz < 0.85 && dx < 0.85) {
          if (ent.kind === 'ring') {
            ent.collected = true;
            ringsPassed += 1;
            currentCombo += 1;
            const gained = 20 * (isFeverActive ? 2 : 1);
            currentScore += gained;
            setScore(currentScore);
            setCombo(currentCombo);

            hitFlash.trigger(rig.root, 0.08);
            scaleSpring.impulse(1.8);
            cinemachine.addTrauma(0.24);
            particles.spawnBurst(ent.mesh.position.clone(), ['#FACC15', '#38BDF8', '#F472B6'], 20);
            pushPopup(currentCombo >= 5 ? `COMBO x${currentCombo}! +${gained}` : `링 통과! +${gained}`, ent.lane, currentCombo);
            activeExpr = 'happy';
            exprTimer = 0.45;
            playCollectSfx(currentCombo, mutedRef.current);
            triggerHaptic('collect');
            if (currentCombo >= 5) setFeverState(true);

            scene.remove(ent.mesh);
            disposeObject3D(ent.mesh);
            entities.splice(i, 1);
            continue;
          }

          if (ent.kind === 'boost' && jumpYRef.current < 0.45) {
            ent.collected = true;
            ringsPassed += 1;
            currentCombo += 1;
            turboTimer = 2.0;
            setTurbo(true);
            const gained = 25 * (isFeverActive ? 2 : 1);
            currentScore += gained;
            setScore(currentScore);
            setCombo(currentCombo);

            hitFlash.trigger(rig.root, 0.08);
            cinemachine.addTrauma(0.38);
            particles.spawnJumpTrail(rig.root.position, '#FACC15');
            particles.spawnBurst(ent.mesh.position.clone(), ['#FACC15', '#4ADE80', '#FFFFFF'], 22);
            pushPopup(`터보 부스트! +${gained}`, ent.lane, currentCombo + 1);
            playSoundEffect('boost', mutedRef.current);
            triggerHaptic('collect');
            if (currentCombo >= 5) setFeverState(true);

            scene.remove(ent.mesh);
            disposeObject3D(ent.mesh);
            entities.splice(i, 1);
            continue;
          }

          // 비치볼 충돌 (15% 관대한 판정)
          if (ent.kind === 'ball' && jumpYRef.current < 0.72 && dz < 0.6 && dx < 0.62) {
            ent.collected = true;
            if (isFeverActive || turboTimer > 0) {
              currentScore += 25;
              setScore(currentScore);
              hitStopSec = 0.036;
              cinemachine.addTrauma(0.45);
              physicsWorld.launchKnockback(ent.mesh, {
                vx: (Math.random() > 0.5 ? 1 : -1) * 7,
                vy: 11,
                vz: -15,
              });
              particles.spawnBurst(ent.mesh.position.clone(), ['#EF4444', '#FACC15', '#FFFFFF'], 20);
              pushPopup('돌파! +25', ent.lane, currentCombo);
              playCollectSfx(currentCombo + 2, mutedRef.current);
              triggerHaptic('collect');
              entities.splice(i, 1);
              continue;
            }

            if (invulnSec <= 0) {
              currentHearts -= 1;
              currentCombo = 0;
              setFeverState(false);
              setHearts(currentHearts);
              setCombo(0);
              if (currentHearts === 1 && rescueCount < 2 && rescueCooldown <= 0) {
                rescueCooldown = 0.9;
              }
              invulnSec = 1.4;
              comicSpinSec = 0.85;
              hitStopSec = 0.046;
              hitFlash.trigger(rig.root, 0.08);
              cinemachine.addTrauma(0.82);
              physicsWorld.launchKnockback(ent.mesh, { vx: 6, vy: 9, vz: -9 });
              particles.spawnBurst(ent.mesh.position.clone(), ['#EF4444', '#FACC15', '#38BDF8'], 20);
              pushPopup('통통! 빙글~', ent.lane, 0, true);
              activeExpr = 'hit';
              exprTimer = 0.8;
              playHitSfx(mutedRef.current);
              triggerHaptic('hit');
              entities.splice(i, 1);

              if (currentHearts <= 0) {
                finishedRef.current = true;
                setBgmTempoMultiplier(1.0);
                stopBgm();
                playGameOverSfx(mutedRef.current);
                timers.setTimeout(() => {
                  onFinishRef.current({
                    score: currentScore,
                    summary: `링·부스터 ${ringsPassed}회 통과 · ${currentScore}점`,
                  });
                }, 460);
                return;
              }
              continue;
            }
          }
        }

        if (ent.mesh.position.z > 9) {
          if (ent.kind === 'rescue-heart') {
            hasActiveRescue = false;
            setRescueHint(false);
          }
          scene.remove(ent.mesh);
          disposeObject3D(ent.mesh);
          entities.splice(i, 1);
        }
      }

      if (exprTimer > 0) {
        exprTimer = Math.max(0, exprTimer - dt);
        rig.setExpression(activeExpr);
      } else if (jumpYRef.current > 0.05) {
        rig.setExpression('jump');
      } else if (t % 3.2 < 0.13) {
        rig.setExpression('blink');
      } else {
        rig.setExpression(isFeverActive || turboTimer > 0 ? 'happy' : 'idle');
      }

      physicsWorld.step(dt);
      particles.update(dt);

      // 시네머신 Dynamic FOV (터보 시 68°!)
      cinemachine.setTargetFov(turboTimer > 0 ? 68 : isFeverActive ? 64 : 53);
      cinemachine.update(
        dt,
        { x: rig.root.position.x * 0.52 + laneXSpring.velocity * 0.09, y: jumpYRef.current * 0.25 },
        { x: rig.root.position.x * 0.34, y: jumpYRef.current * 0.2, z: turboTimer > 0 ? -0.45 : 0 },
      );

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    const detachResize = attachResponsiveResize(container, camera, renderer);

    return () => {
      timers.clearAll();
      cancelAnimationFrame(rafId);
      rig.cancelFaceLoad();
      particles.dispose();
      detachResize();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student]);

  const updatePointerX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const worldX = Math.max(-2.0, Math.min(2.0, ratio * 2.25));
    pointerTargetXRef.current = worldX;
    laneRef.current = worldX < -0.65 ? 0 : worldX > 0.65 ? 2 : 1;
  };

  return (
    <div
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#7DD3FC] select-none transition-all ${
        fever || turbo ? 'fever-rainbow-frame' : ''
      }`}
    >
      {/* 상단 반투명 오버레이 HUD */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 rounded-full border-2 border-[#1e293b] bg-white/85 px-3 py-1 backdrop-blur-xs">
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-6 w-6 ${i < hearts ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[#CBD5E1]'}`}
              aria-hidden="true"
            />
          ))}
          {turbo && (
            <span className="animate-pop-in font-hud game-text-3d-sm ml-1 inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-2.5 py-0.5 text-xs text-white sm:text-sm">
              <Flame className="h-4 w-4 fill-[#EF4444] text-[#1e293b]" aria-hidden="true" />
              <span>터보!</span>
            </span>
          )}
        </div>

        <SoloFeverBar
          combo={combo}
          feverActive={fever}
          openingHookActive={started && openingHook}
          rescueHint={rescueHint}
        />

        <div className="flex items-center gap-2 tabular-nums">
          {combo >= 2 && (
            <span key={combo} className="animate-pop-in font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#F472B6] px-3 py-0.5 text-sm text-white">
              COMBO x{combo}
            </span>
          )}
          <span className="font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-white/85 px-3 py-0.5 text-2xl text-[#FACC15] backdrop-blur-xs">
            <Star className="h-5 w-5 fill-[#FACC15] text-[#1e293b]" aria-hidden="true" />
            <span>{score}</span>
          </span>
          <span className="font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#38BDF8] px-3 py-0.5 text-xl text-white">
            <Clock className="h-4 w-4 text-white" aria-hidden="true" />
            <span>{timeLeft}</span>
          </span>
        </div>
      </div>

      {/* 풀스크린 3D 캔버스 (좌우 드래그 이동 + 위로 스와이프/짧은 탭 점프) */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          e.preventDefault();
          if (!startedRef.current) {
            beginPlayNow();
          }
          dragStateRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            startAt: performance.now(),
            jumped: false,
            moved: false,
          };
          updatePointerX(e.clientX);
          spawnRipple(e.clientX, e.clientY, containerRef.current);
        }}
        onPointerMove={(e) => {
          const st = dragStateRef.current;
          if (!st.active) return;
          e.preventDefault();
          updatePointerX(e.clientX);
          const dx = e.clientX - st.startX;
          const dy = e.clientY - st.startY;
          if (Math.hypot(dx, dy) > 14) {
            st.moved = true;
          }
          if (!st.jumped && dy < -34) {
            st.jumped = true;
            triggerJump();
          }
        }}
        onPointerUp={() => {
          const st = dragStateRef.current;
          if (st.active && !st.jumped && !st.moved && performance.now() - st.startAt < 220) {
            triggerJump();
          }
          st.active = false;
        }}
        onPointerCancel={() => {
          dragStateRef.current.active = false;
        }}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 무지개 터보 슬라이더 — 좌우 드래그 이동, 위로 스와이프 또는 탭으로 점프"
      />

      {!started && (
        <button
          type="button"
          onClick={beginPlayNow}
          className="absolute inset-0 z-20 flex flex-col items-center justify-end gap-2 bg-gradient-to-t from-[#0F172A]/45 via-transparent to-transparent pb-8 text-center"
        >
          <span className="animate-pop-in font-hud game-text-3d text-3xl text-[#FACC15] sm:text-4xl">
            화면을 눌러 슬라이드 출발!
          </span>
          <span className="rounded-full border-2 border-[#1e293b] bg-white/95 px-4 py-1 text-xs font-bold text-[#1e293b]">
            좌우로 쓱쓱 이동 · 위로 톡 스와이프하면 점프!
          </span>
        </button>
      )}

      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 z-20 -translate-x-1/2 whitespace-nowrap ${
            popup.isHit
              ? 'text-xl text-[#FB7185]'
              : popup.comboLevel >= 5
                ? 'text-2xl text-[#FACC15]'
                : 'text-lg text-white'
          }`}
          style={{ left: `${popup.xPct}%` }}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={started && showGuide}
        mode="swipe-jump"
        label="좌우로 쓱쓱! 위로 톡 점프!"
        ripples={ripples}
      />
    </div>
  );
}
