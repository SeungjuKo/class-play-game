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
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';
import {
  getDifficultyTuning,
  type SoloDifficulty,
  type SoloGameProps,
} from './soloDifficulty';

export { getDifficultyTuning, type SoloDifficulty, type SoloGameProps };

type RunnerEntityKind = 'obstacle' | 'coin' | 'star' | 'rescue-heart';

interface RunnerEntity {
  kind: RunnerEntityKind;
  lane: number;
  mesh: THREE.Object3D;
  collected: boolean;
  lowStar?: boolean;
}

interface FloatingPopup {
  id: number;
  text: string;
  tone: 'coin' | 'star' | 'hit' | 'fever';
  xPct: number;
  comboLevel: number;
}

const LANE_X = [-1.75, 0, 1.75];
const LANE_XPCT = [26, 50, 74];
const TOTAL_DURATION_SEC = 60;
const BASE_SCALE = 0.78;
const FEVER_COMBO_THRESHOLD = 5;

function enableCastShadow(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
    }
  });
}

/**
 * S1 · 3D 황금 달리기 (상용 게임급 엔진 풀버전)
 * - Stylized Toy 환경 (그라데이션 스카이박스 + FogExp2 + 3점 림 라이트)
 * - 경량 3D RigidBody 물리 (충돌/피버 돌파 시 장애물 넉백 포물선 텀블링 + 바닥 바운스 파티클)
 * - 2차 스프링 물리 (레인 이동·스케일·피버 거대화 Anticipation -> Overshoot -> Settle)
 * - 시네머신급 카메라 (Look-Ahead 선행 추적 + Dynamic FOV 50->65 + Trauma² Shake)
 * - 절차적 캐릭터 애니메이션 (Banking/Tilt, 달리기 바운스, 대기 호흡/손흔들기, 발밑 먼지, 점프 잔상)
 * - 4중 타격감 (0.08초 Hit-Flash + 40ms Hit-stop + 바닥 바운스 20파티클 + 도파민 팝업 + 콤보 음계/BGM 1.15x)
 * - 아동용 몰입 장치 (콤보 5+ 무지개 피버 무적·거대화·2배 점수 + 탭 즉시 시작 + 코믹 스핀아웃 별)
 */
export function SoloRunner3D({
  student,
  muted,
  difficulty = 'normal',
  onFinish,
}: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [started, setStarted] = useState<boolean>(false);
  const [score, setScore] = useState<number>(0);
  const [hearts, setHearts] = useState<number>(3);
  const [combo, setCombo] = useState<number>(0);
  const [fever, setFever] = useState<boolean>(false);
  const [openingHook, setOpeningHook] = useState<boolean>(true);
  const [rescueHint, setRescueHint] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(TOTAL_DURATION_SEC);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(started);

  const timersRef = useRef(createManagedTimerBag());
  const startedRef = useRef<boolean>(false);
  const laneRef = useRef<number>(1);
  const swipeStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    swiped: boolean;
  }>({ active: false, startX: 0, startY: 0, swiped: false });
  const jumpVelRef = useRef<number>(0);
  const jumpYRef = useRef<number>(0);
  const wasAirborneRef = useRef<boolean>(false);
  const scaleXSpringRef = useRef<SpringScalar>(new SpringScalar(BASE_SCALE, 300, 16));
  const scaleYSpringRef = useRef<SpringScalar>(new SpringScalar(BASE_SCALE, 300, 16));
  const jumpTrailTriggerRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef<boolean>(false);
  const popupIdRef = useRef<number>(1);

  const pushPopup = (
    text: string,
    tone: FloatingPopup['tone'],
    laneIndex: number,
    comboLevel = 0,
  ) => {
    const id = popupIdRef.current++;
    const xPct = LANE_XPCT[laneIndex] ?? 50;
    setPopups((prev) => [...prev.slice(-5), { id, text, tone, xPct, comboLevel }]);
    timersRef.current.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 820);
  };

  const beginPlayNow = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    playSoundEffect('pop', mutedRef.current);
    startBgm('sky-jump', mutedRef.current);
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
      jumpVelRef.current = 12.2;
      wasAirborneRef.current = true;
      jumpTrailTriggerRef.current = true;
      // 2차 스프링 Anticipation -> Overshoot 점프 탄성
      scaleXSpringRef.current.impulse(-2.2);
      scaleYSpringRef.current.impulse(3.8);
      playJumpSfx(mutedRef.current);
    }
  };

  // BGM 정리
  useEffect(() => {
    return () => {
      setBgmTempoMultiplier(1.0);
      stopBgm();
    };
  }, []);

  // 음소거 변경 반영
  useEffect(() => {
    if (startedRef.current) {
      if (muted) {
        stopBgm();
      } else {
        startBgm('sky-jump', false);
      }
    }
  }, [muted]);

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

    const timers = createManagedTimerBag();
    timersRef.current = timers;
    finishedRef.current = false;
    setOpeningHook(true);
    setRescueHint(false);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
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
      topColor: '#38BDF8',
      midColor: '#BAE6FD',
      horizonColor: '#E0F2FE',
      fogColor: '#E0F2FE',
      fogDensity: 0.028,
    });

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 80);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 4.4, 7.6),
      new THREE.Vector3(0, 1.0, -5.5),
      50,
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();

    // 3레인 입체 하늘 장난감 트랙 + 양옆 초록 잔디
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.3, 68),
      makeStandardMat('#E0F2FE', { roughness: 0.78 }),
    );
    road.position.set(0, -0.15, -24);
    road.receiveShadow = true;
    scene.add(road);

    for (const divX of [-0.9, 0.9]) {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.025, 68),
        makeStandardMat('#7DD3FC'),
      );
      line.position.set(divX, 0.01, -24);
      line.receiveShadow = true;
      scene.add(line);
    }

    for (const side of [-1, 1]) {
      const grass = new THREE.Mesh(
        new THREE.BoxGeometry(12, 0.25, 68),
        makeStandardMat('#86EFAC', { roughness: 0.85 }),
      );
      grass.position.set(side * 9.1, -0.18, -24);
      grass.receiveShadow = true;
      scene.add(grass);
    }

    // 스크롤되는 양옆 3D 토이 나무들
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
        new THREE.ConeGeometry(0.78, 1.75, 10),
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

    // 내 3D 풀바디 캐릭터 + 코믹 피격 별 리그
    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    enableCastShadow(rig.root);
    rig.root.scale.setScalar(BASE_SCALE);
    rig.root.rotation.y = 0; // 대기 화면에서는 정면을 보고 인사!
    rig.root.position.set(0, 0, 1.2);
    scene.add(rig.root);

    const dizzyStars = createDizzyStarsRig();
    dizzyStars.position.set(0, 2.35, 0);
    rig.root.add(dizzyStars);

    // 2차 스프링: 레인 X 이동(탄성 오버슈트) & 기울기(Banking/Tilt)
    const laneXSpring = new SpringScalar(0, 220, 17);
    const tiltZSpring = new SpringScalar(0, 180, 15);
    const rotYSpring = new SpringScalar(0, 180, 16);

    // 동적 엔티티(장애물/코인/별/회복 하트)
    const entities: RunnerEntity[] = [];
    let spawnCooldown = 0.75;
    let dustTimer = 0;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let isFeverActive = false;
    let isOpeningHook = true;
    let rescueCount = 0;
    let rescueCooldown = 0;
    let hasActiveRescue = false;
    let coinsCollected = 0;
    let invulnSec = 0;
    let comicSpinSec = 0;
    let hitStopSec = 0;
    let exprTimer = 0;
    let activeExpr: 'happy' | 'hit' = 'happy';
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_DURATION_SEC;

    // 오프닝 황금 훅(0~4.8초): 중앙 레인에 연속 황금 코인 4개 + 보너스 별 1개 기차 즉시 배치!
    for (let oi = 0; oi < 5; oi += 1) {
      const zPos = -5.2 - oi * 2.5;
      if (oi < 4) {
        const coin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.44, 0.44, 0.14, 16),
          makeStandardMat('#FACC15', {
            roughness: 0.22,
            metalness: 0.42,
            emissive: '#F59E0B',
            emissiveIntensity: 0.28,
          }),
        );
        coin.rotation.x = Math.PI / 2;
        coin.position.set(LANE_X[1], 0.85, zPos);
        coin.castShadow = true;
        scene.add(coin);
        entities.push({ kind: 'coin', lane: 1, mesh: coin, collected: false });
      } else {
        const welcomeStar = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.52),
          makeStandardMat('#F43F5E', {
            roughness: 0.2,
            metalness: 0.3,
            emissive: '#FB7185',
            emissiveIntensity: 0.4,
          }),
        );
        welcomeStar.position.set(LANE_X[1], 0.95, zPos);
        welcomeStar.castShadow = true;
        scene.add(welcomeStar);
        entities.push({
          kind: 'star',
          lane: 1,
          mesh: welcomeStar,
          collected: false,
          lowStar: true,
        });
      }
    }

    const spawnRescueHeart = () => {
      const lane = laneRef.current;
      const heartMesh = createRescueHeartMesh();
      enableCastShadow(heartMesh);
      heartMesh.position.set(LANE_X[lane], 0.95, -24);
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

    const spawnEntity = () => {
      const inOpening = elapsedTotal < 4.8;
      const lane = inOpening ? (Math.random() < 0.65 ? 1 : Math.floor(Math.random() * 3)) : Math.floor(Math.random() * 3);
      const roll = Math.random();
      let kind: RunnerEntityKind = 'coin';
      let mesh: THREE.Object3D;

      if (!inOpening && roll < 0.36) {
        kind = 'obstacle';
        const crate = new THREE.Group();
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(1.12, 0.96, 0.96),
          makeStandardMat('#F97316', { roughness: 0.5 }),
        );
        box.position.y = 0.48;
        box.castShadow = true;
        box.receiveShadow = true;
        crate.add(box);
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(1.16, 0.18, 1.0),
          makeStandardMat('#1E293B'),
        );
        stripe.position.y = 0.48;
        crate.add(stripe);
        mesh = crate;
      } else if (roll < 0.85) {
        // 코인은 3개 연속 줄(코인 기차!)로 스폰해 띠링링링 연속 수집 쾌감 극대화
        const chainCount = inOpening || Math.random() < 0.55 ? 3 : 1;
        for (let ci = 0; ci < chainCount; ci += 1) {
          const coin = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16),
            makeStandardMat('#FACC15', {
              roughness: 0.25,
              metalness: 0.4,
              emissive: '#F59E0B',
              emissiveIntensity: 0.22,
            }),
          );
          coin.rotation.x = Math.PI / 2;
          coin.position.set(LANE_X[lane], 0.85, -31 - ci * 2.35);
          coin.castShadow = true;
          scene.add(coin);
          entities.push({ kind: 'coin', lane, mesh: coin, collected: false });
        }
        return;
      } else {
        kind = 'star';
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.5),
          makeStandardMat('#F43F5E', {
            roughness: 0.22,
            metalness: 0.3,
            emissive: '#FB7185',
            emissiveIntensity: 0.35,
          }),
        );
        star.position.y = inOpening ? 0.95 : 1.65;
        star.castShadow = true;
        mesh = star;
      }

      mesh.position.x = LANE_X[lane];
      mesh.position.z = -31;
      scene.add(mesh);
      entities.push({
        kind,
        lane,
        mesh,
        collected: false,
        lowStar: inOpening && kind === 'star',
      });
    };

    const setFeverState = (nextFever: boolean) => {
      if (isFeverActive === nextFever) return;
      isFeverActive = nextFever;
      setFever(nextFever);
      setBgmTempoMultiplier(nextFever ? 1.15 : 1.0);
      const targetScale = nextFever ? BASE_SCALE * 1.28 : BASE_SCALE;
      scaleXSpringRef.current.target = targetScale;
      scaleYSpringRef.current.target = targetScale;
      if (nextFever) {
        scaleXSpringRef.current.impulse(2.8);
        scaleYSpringRef.current.impulse(2.8);
        cinemachine.addTrauma(0.55);
        particles.spawnBurst(
          new THREE.Vector3(rig.root.position.x, 1.3, rig.root.position.z),
          ['#FACC15', '#38BDF8', '#F472B6', '#4ADE80'],
          24,
        );
        pushPopup('피버 무적 x2!', 'fever', laneRef.current, currentCombo);
        playFeverStingerSfx(mutedRef.current);
        triggerHaptic('fever');
      }
    };

    let rafId = 0;
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const t = now / 1000;

      // Hit-Flash는 Hit-stop 중에도 부드럽게 감쇠
      hitFlash.update(rawDt);

      // 40ms Hit-stop (타격 임팩트 순간 정지 + 시네머신 Trauma 쉐이크 유지)
      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        cinemachine.update(rawDt, { x: rig.root.position.x * 0.45, y: jumpYRef.current * 0.25 });
        renderer.render(scene, camera);
        return;
      }

      const dt = rawDt;

      // ==================== 대기(시작 전) 상태: 캐릭터가 손 흔들며 통통 점프! ====================
      if (!startedRef.current) {
        const idleBreath = 1 + Math.sin(t * 3.4) * 0.035;
        const idleHop = Math.max(0, Math.sin(t * 4.2)) * 0.24;
        rig.root.position.set(0, idleHop, 1.2);
        rig.root.scale.set(
          BASE_SCALE * (2 - idleBreath),
          BASE_SCALE * idleBreath,
          BASE_SCALE,
        );
        rig.root.rotation.set(0, Math.sin(t * 1.4) * 0.25, 0);
        rig.headGroup.rotation.y = Math.sin(t * 2.1) * 0.28;
        // 오른손 크게 흔들며 인사!
        rig.rightArmPivot.rotation.z = -2.4 + Math.sin(t * 9) * 0.45;
        rig.leftArmPivot.rotation.z = 0.45 + Math.sin(t * 3) * 0.15;
        rig.leftLegGroup.rotation.x = Math.sin(t * 4.2) * 0.15;
        rig.rightLegGroup.rotation.x = -Math.sin(t * 4.2) * 0.15;
        rig.setExpression(t % 3.2 < 0.15 ? 'blink' : 'happy');

        cinemachine.setTargetFov(46);
        cinemachine.update(
          dt,
          { x: 0, y: 0.9, z: 0.8 },
          { x: Math.sin(t * 0.7) * 0.4, y: -0.6, z: -1.1 },
        );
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
      const remain = Math.max(0, Math.ceil(TOTAL_DURATION_SEC - elapsedTotal));
      if (remain !== lastSecReported) {
        lastSecReported = remain;
        setTimeLeft(remain);
      }
      if (elapsedTotal >= TOTAL_DURATION_SEC) {
        finishedRef.current = true;
        setBgmTempoMultiplier(1.0);
        stopBgm();
        playSoundEffect('finish', mutedRef.current);
        onFinishRef.current({
          score: currentScore,
          summary: `60초 완주! 보물 ${coinsCollected}개 획득 · ${currentScore}점`,
        });
        return;
      }

      const baseSpeed = (12.2 + Math.min(8.5, elapsedTotal * 0.15)) * tuning.speedMult;
      const runSpeed = isFeverActive ? baseSpeed * 1.24 : baseSpeed;

      // 나무 스크롤
      for (const tree of sceneryTrees) {
        tree.position.z += runSpeed * dt;
        if (tree.position.z > 8) {
          tree.position.z -= 58;
        }
      }

      // 2차 스프링: 레인 이동 + Banking/Tilt 기울기
      laneXSpring.target = LANE_X[laneRef.current];
      const nextX = laneXSpring.step(dt);
      rig.root.position.x = nextX;

      // 이동 속도에 비례한 Banking(몸체 기울기)
      tiltZSpring.target = THREE.MathUtils.clamp(-laneXSpring.velocity * 0.045, -0.34, 0.34);
      const bankTilt = tiltZSpring.step(dt);

      // 점프 중력 + 착지 스쿼시 & 잔상
      if (jumpTrailTriggerRef.current) {
        jumpTrailTriggerRef.current = false;
        particles.spawnJumpTrail(
          rig.root.position,
          isFeverActive ? '#FACC15' : '#38BDF8',
        );
      }

      if (jumpYRef.current > 0 || jumpVelRef.current > 0) {
        jumpYRef.current += jumpVelRef.current * dt;
        jumpVelRef.current -= 31.5 * dt;
        if (jumpYRef.current <= 0) {
          jumpYRef.current = 0;
          jumpVelRef.current = 0;
          if (wasAirborneRef.current) {
            wasAirborneRef.current = false;
            scaleXSpringRef.current.impulse(2.6);
            scaleYSpringRef.current.impulse(-2.8);
            particles.spawnDustPuff(rig.root.position, isFeverActive);
            particles.spawnDustPuff(rig.root.position, isFeverActive);
          }
        }
      }

      // 달리기 바운스(Walk/Run Cycle) + 발밑 먼지(Dust Trail)
      const strideFreq = runSpeed * 1.12;
      const runBounce = jumpYRef.current > 0.02 ? 0 : Math.abs(Math.sin(t * strideFreq)) * 0.16;
      rig.root.position.y = jumpYRef.current + runBounce;

      if (jumpYRef.current <= 0.02) {
        dustTimer -= dt;
        if (dustTimer <= 0) {
          dustTimer = isFeverActive ? 0.08 : 0.14;
          particles.spawnDustPuff(rig.root.position, isFeverActive);
        }
      }

      // 2차 스프링 스케일 적용
      const sx = Math.max(0.45, scaleXSpringRef.current.step(dt));
      const sy = Math.max(0.45, scaleYSpringRef.current.step(dt));
      rig.root.scale.set(sx, sy, sx);

      // 코믹 스핀아웃(피격 시 빙글빙글 + 머리 위 별 회전)
      if (comicSpinSec > 0) {
        comicSpinSec = Math.max(0, comicSpinSec - dt);
        rig.root.rotation.y += dt * 16;
        rig.root.rotation.z = Math.sin(t * 24) * 0.25;
        dizzyStars.visible = true;
        dizzyStars.rotation.y = t * 7.5;
      } else {
        rotYSpring.target = Math.PI; // 도로 앞쪽(-Z)을 향해 질주
        rig.root.rotation.y = rotYSpring.step(dt);
        rig.root.rotation.z = bankTilt;
        dizzyStars.visible = false;
      }

      // 팔다리 크게 달리기 모션
      const stride = Math.sin(t * strideFreq) * (jumpYRef.current > 0.02 ? 0.35 : 0.88);
      rig.leftLegGroup.rotation.x = stride;
      rig.rightLegGroup.rotation.x = -stride;
      rig.leftArmPivot.rotation.x = -stride * 0.9;
      rig.rightArmPivot.rotation.x = stride * 0.9;
      rig.leftArmPivot.rotation.z = 0.22;
      rig.rightArmPivot.rotation.z = -0.22;
      rig.headGroup.rotation.y = THREE.MathUtils.clamp(laneXSpring.velocity * 0.03, -0.25, 0.25);

      // 실시간 표정
      if (exprTimer > 0) {
        exprTimer = Math.max(0, exprTimer - dt);
        rig.setExpression(activeExpr);
      } else if (jumpYRef.current > 0.05) {
        rig.setExpression('jump');
      } else if (isFeverActive) {
        rig.setExpression('happy');
      } else if (t % 3.2 < 0.13) {
        rig.setExpression('blink');
      } else {
        rig.setExpression('idle');
      }

      // 무적 깜빡임
      if (invulnSec > 0) {
        invulnSec = Math.max(0, invulnSec - dt);
        rig.root.visible = Math.floor(invulnSec * 18) % 2 === 0;
      } else {
        rig.root.visible = true;
      }

      // 엔티티 스폰
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        spawnEntity();
        spawnCooldown = Math.max(0.24, (0.82 - elapsedTotal * 0.006) * tuning.spawnMult);
      }

      // 엔티티 이동 및 충돌 판정 (15% Forgiving Hitbox)
      const playerZ = rig.root.position.z;
      const playerX = rig.root.position.x;

      for (let i = entities.length - 1; i >= 0; i -= 1) {
        const ent = entities[i];
        ent.mesh.position.z += runSpeed * dt;
        if (ent.kind === 'coin') {
          ent.mesh.rotation.z += dt * 3.8;
        } else if (ent.kind === 'star') {
          ent.mesh.rotation.y += dt * 4.2;
          const baseY = ent.lowStar ? 0.95 : 1.65;
          ent.mesh.position.y = baseY + Math.sin(t * 5.2 + i) * 0.16;
        } else if (ent.kind === 'rescue-heart') {
          ent.mesh.rotation.y += dt * 3.5;
          ent.mesh.position.y = 0.95 + Math.sin(t * 5.4 + i) * 0.14;
        }

        const dz = Math.abs(ent.mesh.position.z - playerZ);
        const dx = Math.abs(ent.mesh.position.x - playerX);

        if (
          !ent.collected &&
          ent.kind === 'rescue-heart' &&
          dz < 0.92 &&
          dx < 0.92 &&
          jumpYRef.current < 1.65
        ) {
          ent.collected = true;
          hasActiveRescue = false;
          setRescueHint(false);
          currentHearts = Math.min(3, currentHearts + 1);
          setHearts(currentHearts);
          hitFlash.trigger(rig.root, 0.08);
          scaleXSpringRef.current.impulse(2.2);
          scaleYSpringRef.current.impulse(2.4);
          cinemachine.addTrauma(0.32);
          particles.spawnBurst(
            ent.mesh.position.clone(),
            ['#FB7185', '#FACC15', '#FFFFFF'],
            22,
          );
          pushPopup('하트 회복!', 'fever', ent.lane, currentCombo);
          activeExpr = 'happy';
          exprTimer = 0.65;
          playSoundEffect('correct', mutedRef.current);
          triggerHaptic('fever');
          scene.remove(ent.mesh);
          disposeObject3D(ent.mesh);
          entities.splice(i, 1);
          continue;
        }

        if (!ent.collected && dz < 0.72 && dx < 0.74) {
          if (ent.kind === 'coin' && jumpYRef.current < 1.35) {
            ent.collected = true;
            coinsCollected += 1;
            currentCombo += 1;
            const multiplier = isFeverActive ? 2 : 1;
            const gained = Math.round(
              (10 + Math.min(20, (currentCombo - 1) * 2)) * multiplier * tuning.scoreMult,
            );
            currentScore += gained;
            setScore(currentScore);
            setCombo(currentCombo);

            // 4중 타격감: Hit-Flash + 파티클 + 도파민 팝업 + 콤보 음계
            hitFlash.trigger(rig.root, 0.08);
            scaleXSpringRef.current.impulse(1.6);
            scaleYSpringRef.current.impulse(2.1);
            cinemachine.addTrauma(0.2);
            particles.spawnBurst(
              ent.mesh.position.clone(),
              ['#FACC15', '#FEF08A', '#F97316'],
              18,
            );
            const label =
              currentCombo >= 5
                ? `COMBO x${currentCombo}! +${gained}`
                : currentCombo >= 3
                  ? `NICE! +${gained}`
                  : `+${gained}`;
            pushPopup(label, isFeverActive ? 'fever' : 'coin', ent.lane, currentCombo);
            activeExpr = 'happy';
            exprTimer = 0.45;
            playCollectSfx(currentCombo, mutedRef.current);
            triggerHaptic('collect');

            if (currentCombo >= FEVER_COMBO_THRESHOLD) {
              setFeverState(true);
            }

            scene.remove(ent.mesh);
            disposeObject3D(ent.mesh);
            entities.splice(i, 1);
            continue;
          }

          if (ent.kind === 'star' && (ent.lowStar ? jumpYRef.current < 1.55 : jumpYRef.current > 0.35)) {
            ent.collected = true;
            coinsCollected += 1;
            currentCombo += 1;
            const multiplier = isFeverActive ? 2 : 1;
            const gained = 30 * multiplier;
            currentScore += gained;
            setScore(currentScore);
            setCombo(currentCombo);

            hitStopSec = 0.04;
            hitFlash.trigger(rig.root, 0.08);
            scaleXSpringRef.current.impulse(2.4);
            scaleYSpringRef.current.impulse(2.8);
            cinemachine.addTrauma(0.45);
            particles.spawnBurst(
              ent.mesh.position.clone(),
              ['#F43F5E', '#FACC15', '#38BDF8', '#FFFFFF'],
              24,
            );
            pushPopup(`슈퍼 스타! +${gained}`, 'star', ent.lane, currentCombo);
            activeExpr = 'happy';
            exprTimer = 0.65;
            playCollectSfx(currentCombo + 2, mutedRef.current);
            triggerHaptic('collect');

            if (currentCombo >= FEVER_COMBO_THRESHOLD) {
              setFeverState(true);
            }

            scene.remove(ent.mesh);
            disposeObject3D(ent.mesh);
            entities.splice(i, 1);
            continue;
          }

          // 장애물 충돌 (관대한 15% 축소 판정)
          if (ent.kind === 'obstacle' && jumpYRef.current < 0.72 && dz < 0.56 && dx < 0.58) {
            ent.collected = true;

            if (isFeverActive) {
              // 피버 무적 돌파! 장애물을 실제로 포물선 넉백으로 날려버림!
              const gained = 25;
              currentScore += gained;
              setScore(currentScore);
              hitStopSec = 0.04;
              hitFlash.trigger(ent.mesh, 0.08);
              cinemachine.addTrauma(0.5);
              physicsWorld.launchKnockback(ent.mesh, {
                vx: (Math.random() > 0.5 ? 1 : -1) * (6 + Math.random() * 4),
                vy: 11 + Math.random() * 3,
                vz: -14,
              });
              particles.spawnBurst(
                ent.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)),
                ['#FACC15', '#FB923C', '#FFFFFF'],
                20,
              );
              pushPopup(`돌파! +${gained}`, 'fever', ent.lane, currentCombo);
              playCollectSfx(currentCombo + 3, mutedRef.current);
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
              invulnSec = 1.5;
              comicSpinSec = 0.85;
              hitStopSec = 0.048;

              // 4중 피격 연출: 0.08초 Hit-Flash + 장애물 실제 넉백 + 코믹 스핀아웃 + 별 회전
              hitFlash.trigger(rig.root, 0.08);
              hitFlash.trigger(ent.mesh, 0.08);
              cinemachine.addTrauma(0.85);
              scaleXSpringRef.current.impulse(3.2);
              scaleYSpringRef.current.impulse(-3.2);
              physicsWorld.launchKnockback(ent.mesh, {
                vx: (Math.random() > 0.5 ? 1 : -1) * 5.5,
                vy: 9.5,
                vz: -8,
              });
              particles.spawnBurst(
                ent.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)),
                ['#F97316', '#FACC15', '#38BDF8'],
                20,
              );
              pushPopup('아야! 빙글빙글~', 'hit', ent.lane, 0);
              activeExpr = 'hit';
              exprTimer = 0.85;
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
                    summary: `보물 ${coinsCollected}개 획득 · ${currentScore}점`,
                  });
                }, 480);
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

      // RigidBody 물리 & 파티클 업데이트
      physicsWorld.step(dt);
      particles.update(dt);

      // 시네머신 카메라: Look-Ahead + Dynamic FOV(50 -> 65) + Trauma² Shake
      const targetFov = isFeverActive
        ? 65
        : jumpYRef.current > 0.1
          ? 57
          : 50 + Math.min(8, (runSpeed - 12.2) * 0.9);
      cinemachine.setTargetFov(targetFov);
      cinemachine.update(
        dt,
        {
          x: rig.root.position.x * 0.52 + laneXSpring.velocity * 0.08,
          y: jumpYRef.current * 0.25,
          z: 0,
        },
        {
          x: rig.root.position.x * 0.34,
          y: jumpYRef.current * 0.22,
          z: isFeverActive ? -0.35 : 0,
        },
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

  return (
    <div
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#BAE6FD] select-none transition-all ${
        fever ? 'fever-rainbow-frame' : ''
      }`}
    >
      {/* 상단 반투명 오버레이 HUD */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 rounded-full border-2 border-[#1e293b] bg-white/85 px-3 py-1 backdrop-blur-xs"
          aria-label={`남은 하트 ${hearts}개`}
        >
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-6 w-6 transition-transform ${
                i < hearts
                  ? 'scale-100 fill-[var(--accent)] text-[var(--accent)]'
                  : 'scale-90 text-[#CBD5E1]'
              }`}
              aria-hidden="true"
            />
          ))}
        </div>

        <SoloFeverBar
          combo={combo}
          threshold={FEVER_COMBO_THRESHOLD}
          feverActive={fever}
          openingHookActive={started && openingHook}
          rescueHint={rescueHint}
        />

        <div className="flex items-center gap-2 tabular-nums">
          {combo >= 2 && (
            <span
              key={combo}
              className="animate-pop-in font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#F472B6] px-3 py-0.5 text-sm text-white"
            >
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

      {/* 풀스크린 3D 러너 캔버스 (좌우 스와이프 레인 이동 + 위로 스와이프/짧은 탭 점프) */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          e.preventDefault();
          if (!startedRef.current) {
            beginPlayNow();
          }
          swipeStateRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            swiped: false,
          };
          spawnRipple(e.clientX, e.clientY, containerRef.current);
        }}
        onPointerMove={(e) => {
          const st = swipeStateRef.current;
          if (!st.active || st.swiped) return;
          const dx = e.clientX - st.startX;
          const dy = e.clientY - st.startY;
          if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) {
            st.swiped = true;
            if (dx < 0) moveLeft();
            else moveRight();
          } else if (dy < -32 && Math.abs(dy) >= Math.abs(dx)) {
            st.swiped = true;
            triggerJump();
          }
        }}
        onPointerUp={() => {
          const st = swipeStateRef.current;
          if (st.active && !st.swiped) {
            triggerJump();
          }
          st.active = false;
        }}
        onPointerCancel={() => {
          swipeStateRef.current.active = false;
        }}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 황금 달리기 — 좌우 스와이프 이동, 위로 스와이프 또는 탭으로 점프"
      />

      {/* 시작 전 즉각 인터랙션 오버레이 */}
      {!started && (
        <button
          type="button"
          onClick={beginPlayNow}
          className="absolute inset-0 z-20 flex flex-col items-center justify-end gap-2 bg-gradient-to-t from-[#0F172A]/45 via-transparent to-transparent pb-8 text-center"
        >
          <span className="animate-pop-in font-hud game-text-3d text-3xl text-[#FACC15] sm:text-4xl">
            화면을 눌러 출발!
          </span>
          <span className="rounded-full border-2 border-[#1e293b] bg-white/95 px-4 py-1 text-xs font-bold text-[#1e293b]">
            좌우 스와이프로 이동 · 화면 톡 탭하면 점프!
          </span>
        </button>
      )}

      {/* 다중 도파민 Floating Text 팝업 */}
      {popups.map((popup) => {
        const scaleClass =
          popup.comboLevel >= 5
            ? 'text-2xl sm:text-3xl text-[#FACC15]'
            : popup.comboLevel >= 3
              ? 'text-xl sm:text-2xl text-[#38BDF8]'
              : popup.tone === 'hit'
                ? 'text-lg text-[#FB7185]'
                : popup.tone === 'star'
                  ? 'text-2xl text-[#F472B6]'
                  : 'text-lg text-white';

        return (
          <div
            key={popup.id}
            className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 z-20 -translate-x-1/2 whitespace-nowrap ${scaleClass}`}
            style={{ left: `${popup.xPct}%` }}
          >
            {popup.text}
          </div>
        );
      })}

      <TouchGuideOverlay
        visible={started && showGuide}
        mode="swipe-jump"
        label="좌우로 쓱! 화면 톡 점프!"
        ripples={ripples}
      />
    </div>
  );
}
