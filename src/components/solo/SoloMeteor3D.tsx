import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Heart, Star } from 'lucide-react';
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

type SpaceEntityKind = 'meteor' | 'gold-meteor' | 'star' | 'rescue-heart';

interface SpaceEntity {
  kind: SpaceEntityKind;
  lane: number;
  mesh: THREE.Object3D;
  hp: number;
  done: boolean;
  speedFactor?: number;
  safeTarget?: boolean;
}

interface LaserBolt {
  mesh: THREE.Mesh;
  laneX: number;
  life: number;
}

interface MeteorPopup {
  id: number;
  text: string;
  xPct: number;
  comboLevel: number;
  isHit?: boolean;
}

const LANE_X = [-1.85, 0, 1.85];
const LANE_XPCT = [25, 50, 75];
const TOTAL_SEC = 55;
const BASE_SCALE = 0.72;

/**
 * S6 · 3D 로켓 부스터 슈터
 * - 내 3D 캐릭터가 호버 로켓 보드를 타고 우주 고속도로를 초고속 비행하며 3D 운석을 레이저 빔으로 격파!
 * - 콤보 5+ 달성 시 무지개 하이퍼 피버: 3갈래 광선 + Dynamic FOV 66 + 무적 + 2배 점수 + BGM 1.15x
 */
export function SoloMeteor3D({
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
  const [openingHook, setOpeningHook] = useState(true);
  const [rescueHint, setRescueHint] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<MeteorPopup[]>([]);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(started);

  const timersRef = useRef(createManagedTimerBag());
  const startedRef = useRef(false);
  const laneRef = useRef(1);
  const pointerTargetXRef = useRef<number | null>(null);
  const pointerHoldingRef = useRef(false);
  const fireQueueRef = useRef(false);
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
    }, 760);
  };

  const beginPlayNow = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    playSoundEffect('pop', mutedRef.current);
    startBgm('rocket', mutedRef.current);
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

  const triggerFire = () => {
    if (finishedRef.current) return;
    if (!startedRef.current) {
      beginPlayNow();
      return;
    }
    fireQueueRef.current = true;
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
      else startBgm('rocket', false);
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
        triggerFire();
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
      topColor: '#0F172A',
      midColor: '#1E1B4B',
      horizonColor: '#4C1D95',
      fogColor: '#1E1B4B',
      fogDensity: 0.022,
    });

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 80);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 4.3, 6.4),
      new THREE.Vector3(0, 1.3, -8),
      52,
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();

    // 네온 우주 고속도로 트랙
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.28, 70),
      makeStandardMat('#1E293B', { roughness: 0.45, metalness: 0.25 }),
    );
    track.position.set(0, -0.15, -26);
    track.receiveShadow = true;
    scene.add(track);

    for (const lx of [-3.25, -0.95, 0.95, 3.25]) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.04, 70),
        makeStandardMat('#38BDF8', { emissive: '#38BDF8', emissiveIntensity: 0.75 }),
      );
      strip.position.set(lx, 0.02, -26);
      scene.add(strip);
    }

    // 배경 별빛 속도선 큐브들
    const speedStars: THREE.Mesh[] = [];
    const starGeo = new THREE.BoxGeometry(0.08, 0.08, 1.8);
    const starMat = new THREE.MeshBasicMaterial({ color: '#E0F2FE' });
    for (let i = 0; i < 36; i += 1) {
      const s = new THREE.Mesh(starGeo, starMat);
      s.position.set(
        (Math.random() > 0.5 ? 1 : -1) * (4.2 + Math.random() * 8),
        0.8 + Math.random() * 6,
        -Math.random() * 48,
      );
      scene.add(s);
      speedStars.push(s);
    }

    // 호버 로켓 보드 + 내 3D 아바타
    const shipGroup = new THREE.Group();
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.2, 1.75),
      makeStandardMat('#38BDF8', { roughness: 0.25, metalness: 0.4, emissive: '#0284C7', emissiveIntensity: 0.3 }),
    );
    board.position.y = 0.22;
    board.castShadow = true;
    shipGroup.add(board);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.85, 8),
      makeStandardMat('#FACC15', { emissive: '#F97316', emissiveIntensity: 0.9 }),
    );
    flame.rotation.x = Math.PI / 2;
    flame.position.set(0, 0.22, 1.2);
    shipGroup.add(flame);

    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    rig.root.scale.setScalar(BASE_SCALE);
    rig.root.position.set(0, 0.3, 0);
    rig.root.rotation.y = Math.PI;
    rig.root.traverse((c) => {
      if (c instanceof THREE.Mesh) c.castShadow = true;
    });
    shipGroup.add(rig.root);

    const dizzyStars = createDizzyStarsRig();
    dizzyStars.position.set(0, 2.4, 0);
    shipGroup.add(dizzyStars);

    shipGroup.position.set(0, 0.1, 1.2);
    scene.add(shipGroup);

    const laneXSpring = new SpringScalar(0, 240, 17);
    const tiltSpring = new SpringScalar(0, 190, 15);
    const scaleSpring = new SpringScalar(1, 260, 16);

    const entities: SpaceEntity[] = [];
    const lasers: LaserBolt[] = [];
    const laserGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.25, 8);
    laserGeo.rotateX(Math.PI / 2);

    let spawnCooldown = 0.65;
    let fireCooldown = 0;
    let dustTimer = 0;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let destroyedCount = 0;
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

    const makeStarCrystal = () => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.48),
        makeStandardMat('#FACC15', {
          roughness: 0.18,
          metalness: 0.42,
          emissive: '#F59E0B',
          emissiveIntensity: 0.48,
        }),
      );
      m.castShadow = true;
      return m;
    };

    const makeGoldTarget = () => {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.68),
        makeStandardMat('#FACC15', {
          roughness: 0.28,
          metalness: 0.45,
          emissive: '#F97316',
          emissiveIntensity: 0.38,
        }),
      );
      m.castShadow = true;
      return m;
    };

    // 오프닝 황금 훅(0~4.8초): 중앙 레인에 스타 크리스탈 3개 + 느린 황금 타겟 2개 즉시 배치!
    for (let oi = 0; oi < 5; oi += 1) {
      if (oi < 3) {
        const starMesh = makeStarCrystal();
        starMesh.position.set(LANE_X[1], 0.95, -5.5 - oi * 3.1);
        scene.add(starMesh);
        entities.push({
          kind: 'star',
          lane: 1,
          mesh: starMesh,
          hp: 1,
          done: false,
          speedFactor: 0.86,
        });
      } else {
        const goldMesh = makeGoldTarget();
        goldMesh.position.set(LANE_X[1], 0.95, -5.5 - oi * 3.4);
        scene.add(goldMesh);
        entities.push({
          kind: 'gold-meteor',
          lane: 1,
          mesh: goldMesh,
          hp: 1,
          done: false,
          speedFactor: 0.68,
          safeTarget: true,
        });
      }
    }

    const spawnRescueHeart = () => {
      const lane = laneRef.current;
      const heartMesh = createRescueHeartMesh();
      heartMesh.traverse((c) => {
        if (c instanceof THREE.Mesh) c.castShadow = true;
      });
      heartMesh.position.set(LANE_X[lane], 0.95, -26);
      scene.add(heartMesh);
      entities.push({
        kind: 'rescue-heart',
        lane,
        mesh: heartMesh,
        hp: 1,
        done: false,
        speedFactor: 0.82,
      });
      hasActiveRescue = true;
      rescueCount += 1;
      rescueCooldown = 9.5;
      setRescueHint(true);
    };

    const collectRescueHeart = (ent: SpaceEntity) => {
      ent.done = true;
      hasActiveRescue = false;
      setRescueHint(false);
      currentHearts = Math.min(3, currentHearts + 1);
      setHearts(currentHearts);
      hitFlash.trigger(shipGroup, 0.08);
      scaleSpring.impulse(2.2);
      cinemachine.addTrauma(0.32);
      particles.spawnBurst(
        ent.mesh.position.clone(),
        ['#FB7185', '#FACC15', '#FFFFFF'],
        22,
      );
      pushPopup('하트 회복!', ent.lane, currentCombo);
      activeExpr = 'happy';
      exprTimer = 0.65;
      playSoundEffect('correct', mutedRef.current);
      triggerHaptic('fever');
      scene.remove(ent.mesh);
      disposeObject3D(ent.mesh);
    };

    const setFeverState = (nextFever: boolean) => {
      if (isFeverActive === nextFever) return;
      isFeverActive = nextFever;
      setFever(nextFever);
      setBgmTempoMultiplier(nextFever ? 1.15 : 1.0);
      scaleSpring.target = nextFever ? 1.24 : 1.0;
      if (nextFever) {
        scaleSpring.impulse(2.6);
        cinemachine.addTrauma(0.55);
        particles.spawnBurst(
          shipGroup.position.clone().add(new THREE.Vector3(0, 1, 0)),
          ['#FACC15', '#38BDF8', '#F472B6', '#4ADE80'],
          24,
        );
        pushPopup('3갈래 피버 x2!', laneRef.current, currentCombo);
        playFeverStingerSfx(mutedRef.current);
        triggerHaptic('fever');
      }
    };

    const spawnLaser = () => {
      const lanesToFire = isFeverActive
        ? [shipGroup.position.x - 0.9, shipGroup.position.x, shipGroup.position.x + 0.9]
        : [shipGroup.position.x];
      for (const lx of lanesToFire) {
        const mat = new THREE.MeshBasicMaterial({
          color: isFeverActive ? '#FACC15' : '#38BDF8',
        });
        const bolt = new THREE.Mesh(laserGeo, mat);
        bolt.position.set(lx, 0.95, shipGroup.position.z - 1.0);
        scene.add(bolt);
        lasers.push({ mesh: bolt, laneX: lx, life: 0 });
      }
      scaleSpring.impulse(-1.4);
      cinemachine.addTrauma(0.14);
      particles.spawnJumpTrail(shipGroup.position, isFeverActive ? '#FACC15' : '#38BDF8');
      playJumpSfx(mutedRef.current);
    };

    const spawnEntity = () => {
      const inOpening = elapsedTotal < 4.8;
      const lane = inOpening
        ? Math.random() < 0.6
          ? 1
          : Math.floor(Math.random() * 3)
        : Math.floor(Math.random() * 3);
      const roll = Math.random();
      let kind: SpaceEntityKind = 'meteor';
      let mesh: THREE.Object3D;
      let hp = 1;

      if (inOpening) {
        // 첫 4.8초간 일반 위험 운석 0% — 스타 크리스탈 & 느린 황금 타겟만 등장!
        if (roll < 0.52) {
          kind = 'star';
          mesh = makeStarCrystal();
        } else {
          kind = 'gold-meteor';
          mesh = makeGoldTarget();
        }
        mesh.position.set(LANE_X[lane], 0.95, -34);
        scene.add(mesh);
        entities.push({
          kind,
          lane,
          mesh,
          hp: 1,
          done: false,
          speedFactor: kind === 'gold-meteor' ? 0.72 : 0.88,
          safeTarget: true,
        });
        return;
      }

      if (roll < 0.28) {
        kind = 'star';
        mesh = makeStarCrystal();
        mesh.position.y = 0.95;
      } else if (roll < 0.45) {
        kind = 'gold-meteor';
        hp = 1;
        mesh = makeGoldTarget();
        mesh.position.y = 0.95;
      } else {
        kind = 'meteor';
        mesh = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.64),
          makeStandardMat('#A855F7', {
            roughness: 0.42,
            emissive: '#7C3AED',
            emissiveIntensity: 0.25,
          }),
        );
        mesh.position.y = 0.95;
      }

      mesh.castShadow = true;
      mesh.position.x = LANE_X[lane];
      mesh.position.z = -34;
      scene.add(mesh);
      entities.push({ kind, lane, mesh, hp, done: false });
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
        cinemachine.update(rawDt, { x: shipGroup.position.x * 0.45, y: 0 });
        renderer.render(scene, camera);
        return;
      }

      const dt = rawDt;

      // 배경 별빛 스크롤
      const starSpd = startedRef.current ? (isFeverActive ? 42 : 26) : 8;
      for (const s of speedStars) {
        s.position.z += starSpd * dt;
        if (s.position.z > 8) s.position.z -= 52;
      }
      flame.scale.set(1, 0.8 + Math.sin(t * 36) * 0.35, 1);

      if (!startedRef.current) {
        shipGroup.position.y = 0.2 + Math.sin(t * 4) * 0.14;
        rig.root.rotation.y = Math.sin(t * 1.4) * 0.25;
        rig.rightArmPivot.rotation.z = -2.4 + Math.sin(t * 9) * 0.4;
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
          summary: `우주 완주! 운석·별 ${destroyedCount}개 격파 · ${currentScore}점`,
        });
        return;
      }

      // 레인/손가락 따라가기 스프링 + Banking/Tilt
      laneXSpring.target =
        pointerTargetXRef.current !== null
          ? pointerTargetXRef.current
          : LANE_X[laneRef.current];
      shipGroup.position.x = laneXSpring.step(dt);
      shipGroup.position.y = 0.14 + Math.sin(t * 8) * 0.1;

      tiltSpring.target = THREE.MathUtils.clamp(-laneXSpring.velocity * 0.05, -0.38, 0.38);
      const bank = tiltSpring.step(dt);
      const sc = Math.max(0.6, scaleSpring.step(dt));
      shipGroup.scale.setScalar(sc);

      if (comicSpinSec > 0) {
        comicSpinSec = Math.max(0, comicSpinSec - dt);
        rig.root.rotation.y += dt * 16;
        dizzyStars.visible = true;
        dizzyStars.rotation.y = t * 7.5;
      } else {
        rig.root.rotation.y = Math.PI;
        shipGroup.rotation.z = bank;
        dizzyStars.visible = false;
      }

      if (invulnSec > 0) {
        invulnSec = Math.max(0, invulnSec - dt);
        shipGroup.visible = Math.floor(invulnSec * 18) % 2 === 0;
      } else {
        shipGroup.visible = true;
      }

      dustTimer -= dt;
      if (dustTimer <= 0) {
        dustTimer = isFeverActive ? 0.07 : 0.13;
        particles.spawnDustPuff(shipGroup.position, isFeverActive);
      }

      // 레이저 발사 (손가락을 대고 있는 동안 자동 발사!)
      fireCooldown = Math.max(0, fireCooldown - dt);
      if ((fireQueueRef.current || pointerHoldingRef.current) && fireCooldown <= 0) {
        fireQueueRef.current = false;
        fireCooldown = isFeverActive ? 0.12 : 0.19;
        spawnLaser();
      } else {
        fireQueueRef.current = false;
      }

      // 레이저 이동 & 운석 명중 판정
      for (let i = lasers.length - 1; i >= 0; i -= 1) {
        const bolt = lasers[i];
        bolt.life += dt;
        bolt.mesh.position.z -= 38 * dt;

        let hit = false;
        for (let j = entities.length - 1; j >= 0; j -= 1) {
          const ent = entities[j];
          if (ent.done || ent.kind === 'star') continue;
          const dz = Math.abs(ent.mesh.position.z - bolt.mesh.position.z);
          const dx = Math.abs(ent.mesh.position.x - bolt.mesh.position.x);
          if (dz < 1.1 && dx < 0.88) {
            if (ent.kind === 'rescue-heart') {
              hit = true;
              collectRescueHeart(ent);
              entities.splice(j, 1);
              break;
            }

            ent.done = true;
            hit = true;
            destroyedCount += 1;
            currentCombo += 1;
            const mult = isFeverActive ? 2 : 1;
            const base = ent.kind === 'gold-meteor' ? 30 : 15;
            const gained = base * mult;
            currentScore += gained;
            setScore(currentScore);
            setCombo(currentCombo);

            // 4중 타격감
            hitStopSec = 0.036;
            hitFlash.trigger(ent.mesh, 0.08);
            cinemachine.addTrauma(ent.kind === 'gold-meteor' ? 0.5 : 0.28);
            physicsWorld.launchKnockback(ent.mesh, {
              vx: (Math.random() > 0.5 ? 1 : -1) * 5.5,
              vy: 8.5,
              vz: -12,
            });
            particles.spawnBurst(
              ent.mesh.position.clone(),
              ent.kind === 'gold-meteor'
                ? ['#FACC15', '#F97316', '#FFFFFF']
                : ['#A855F7', '#38BDF8', '#F472B6'],
              20,
            );
            const label =
              currentCombo >= 5
                ? `COMBO x${currentCombo}! +${gained}`
                : ent.kind === 'gold-meteor'
                  ? `황금 격파! +${gained}`
                  : `명중! +${gained}`;
            pushPopup(label, ent.lane, currentCombo);
            activeExpr = 'happy';
            exprTimer = 0.45;
            playCollectSfx(currentCombo, mutedRef.current);
            triggerHaptic('collect');
            if (currentCombo >= 5) setFeverState(true);

            entities.splice(j, 1);
            break;
          }
        }

        if (hit || bolt.mesh.position.z < -38 || bolt.life > 1.2) {
          scene.remove(bolt.mesh);
          (bolt.mesh.material as THREE.Material).dispose();
          lasers.splice(i, 1);
        }
      }

      // 우주 엔티티 스폰 & 이동
      const worldSpeed =
        (14.5 + Math.min(9, elapsedTotal * 0.16)) *
        tuning.speedMult *
        (isFeverActive ? 1.22 : 1);
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        spawnEntity();
        spawnCooldown = Math.max(0.2, (0.68 - elapsedTotal * 0.005) * tuning.spawnMult);
      }

      for (let i = entities.length - 1; i >= 0; i -= 1) {
        const ent = entities[i];
        const spdMult = ent.speedFactor ?? 1;
        ent.mesh.position.z += worldSpeed * spdMult * dt;
        if (ent.kind === 'rescue-heart') {
          ent.mesh.rotation.y += dt * 3.4;
          ent.mesh.position.y = 0.95 + Math.sin(t * 5 + i) * 0.14;
        } else {
          ent.mesh.rotation.x += dt * 2.4;
          ent.mesh.rotation.y += dt * 3.1;
        }

        const dz = Math.abs(ent.mesh.position.z - shipGroup.position.z);
        const dx = Math.abs(ent.mesh.position.x - shipGroup.position.x);

        if (!ent.done && ent.kind === 'rescue-heart' && dz < 0.95 && dx < 0.95) {
          collectRescueHeart(ent);
          entities.splice(i, 1);
          continue;
        }

        if (!ent.done && dz < 0.85 && dx < 0.8) {
          if (ent.kind === 'star') {
            ent.done = true;
            destroyedCount += 1;
            currentCombo += 1;
            const gained = 20 * (isFeverActive ? 2 : 1);
            currentScore += gained;
            setScore(currentScore);
            setCombo(currentCombo);
            hitFlash.trigger(shipGroup, 0.08);
            scaleSpring.impulse(1.8);
            cinemachine.addTrauma(0.24);
            particles.spawnBurst(ent.mesh.position.clone(), ['#FACC15', '#FEF08A', '#FFFFFF'], 18);
            pushPopup(`스타! +${gained}`, ent.lane, currentCombo);
            playCollectSfx(currentCombo, mutedRef.current);
            triggerHaptic('collect');
            if (currentCombo >= 5) setFeverState(true);
            scene.remove(ent.mesh);
            disposeObject3D(ent.mesh);
            entities.splice(i, 1);
            continue;
          }

          // 운석 충돌 (15% 관대한 판정, 오프닝 황금 타겟은 부딪혀도 보너스 돌파 처리!)
          if (dz < 0.64 && dx < 0.64) {
            ent.done = true;
            if (isFeverActive || ent.safeTarget) {
              const gained = ent.safeTarget ? 30 : 25;
              destroyedCount += 1;
              currentCombo += 1;
              currentScore += gained;
              setScore(currentScore);
              setCombo(currentCombo);
              hitStopSec = 0.038;
              cinemachine.addTrauma(0.45);
              physicsWorld.launchKnockback(ent.mesh, {
                vx: (Math.random() > 0.5 ? 1 : -1) * 7,
                vy: 10,
                vz: -14,
              });
              particles.spawnBurst(ent.mesh.position.clone(), ['#FACC15', '#38BDF8', '#FFFFFF'], 22);
              pushPopup(`황금 돌파! +${gained}`, ent.lane, currentCombo);
              playCollectSfx(currentCombo, mutedRef.current);
              triggerHaptic('collect');
              if (currentCombo >= 5) setFeverState(true);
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
              comicSpinSec = 0.8;
              hitStopSec = 0.048;
              hitFlash.trigger(shipGroup, 0.08);
              cinemachine.addTrauma(0.85);
              physicsWorld.launchKnockback(ent.mesh, { vx: 5, vy: 8, vz: -9 });
              particles.spawnBurst(ent.mesh.position.clone(), ['#A855F7', '#FACC15', '#FB7185'], 20);
              pushPopup('아야! 빙글~', ent.lane, 0, true);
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
                    summary: `운석·별 ${destroyedCount}개 격파 · ${currentScore}점`,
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
      } else if (t % 3.2 < 0.13) {
        rig.setExpression('blink');
      } else {
        rig.setExpression(isFeverActive ? 'happy' : 'idle');
      }

      physicsWorld.step(dt);
      particles.update(dt);

      // 시네머신 Dynamic FOV (52 -> 66) + Look-Ahead
      cinemachine.setTargetFov(isFeverActive ? 66 : 52 + Math.min(7, elapsedTotal * 0.14));
      cinemachine.update(
        dt,
        { x: shipGroup.position.x * 0.55 + laneXSpring.velocity * 0.08, y: 0.2 },
        { x: shipGroup.position.x * 0.34, y: 0 },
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
      laserGeo.dispose();
      starGeo.dispose();
      starMat.dispose();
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
    const worldX = Math.max(-2.1, Math.min(2.1, ratio * 2.35));
    pointerTargetXRef.current = worldX;
    laneRef.current = worldX < -0.7 ? 0 : worldX > 0.7 ? 2 : 1;
  };

  return (
    <div
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#0F172A] select-none transition-all ${
        fever ? 'fever-rainbow-frame' : ''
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

      {/* 풀스크린 3D 캔버스 (손가락 따라가기 + 터치 유지 자동 발사) */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          e.preventDefault();
          if (!startedRef.current) {
            beginPlayNow();
          }
          pointerHoldingRef.current = true;
          updatePointerX(e.clientX);
          triggerFire();
          spawnRipple(e.clientX, e.clientY, containerRef.current);
        }}
        onPointerMove={(e) => {
          if (!pointerHoldingRef.current) return;
          e.preventDefault();
          updatePointerX(e.clientX);
        }}
        onPointerUp={() => {
          pointerHoldingRef.current = false;
        }}
        onPointerCancel={() => {
          pointerHoldingRef.current = false;
        }}
        onPointerLeave={() => {
          pointerHoldingRef.current = false;
        }}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 로켓 부스터 슈터 — 좌우로 드래그하면 이동하며 자동 발사합니다"
      />

      {!started && (
        <button
          type="button"
          onClick={beginPlayNow}
          className="absolute inset-0 z-20 flex flex-col items-center justify-end gap-2 bg-gradient-to-t from-[#0F172A]/65 via-transparent to-transparent pb-8 text-center"
        >
          <span className="animate-pop-in font-hud game-text-3d text-3xl text-[#38BDF8] sm:text-4xl">
            화면을 눌러 출격!
          </span>
          <span className="rounded-full border-2 border-[#1e293b] bg-white/95 px-4 py-1 text-xs font-bold text-[#1e293b]">
            손가락으로 좌우 드래그 · 누르고 있으면 자동 발사!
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
                : 'text-lg text-[#38BDF8]'
          }`}
          style={{ left: `${popup.xPct}%` }}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={started && showGuide}
        mode="drag-x"
        label="좌우로 쓱쓱! 누르면 자동 발사!"
        ripples={ripples}
      />
    </div>
  );
}
