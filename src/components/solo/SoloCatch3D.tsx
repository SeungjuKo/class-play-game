import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Heart } from 'lucide-react';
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

type DropKind = 'star' | 'gem' | 'rescue-heart' | 'spike';

interface SkyDrop {
  kind: DropKind;
  mesh: THREE.Object3D;
  speedY: number;
  collected: boolean;
}

interface CatchPopup {
  id: number;
  text: string;
  xPct: number;
  comboLevel: number;
  isHit?: boolean;
}

const CATCH_DURATION_SEC = 50;
const ARENA_HALF_X = 4.2;
const BASE_SCALE = 0.82;

/**
 * S3 · 3D 하늘 별 받기 (상용 게임급 엔진 풀버전)
 * - Stylized Toy 그라데이션 스카이박스 + FogExp2 + 3점 림 라이트
 * - Cinemachine Look-Ahead + Dynamic FOV(50->62) + Trauma² Shake
 * - RigidBody 넉백(가시 공 튕겨나감) + 바닥 바운스 20파티클 폭발 + 발밑 먼지
 * - 2차 스프링 스케일 + 0.08초 Hit-Flash + 코믹 스핀아웃 별 + 콤보 5+ 무지개 피버(거대화·무적·2배·BGM 1.15x)
 */
export function SoloCatch3D({
  student,
  muted,
  difficulty = 'normal',
  onFinish,
}: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState<number>(0);
  const [hearts, setHearts] = useState<number>(3);
  const [combo, setCombo] = useState<number>(0);
  const [fever, setFever] = useState<boolean>(false);
  const [openingHook, setOpeningHook] = useState<boolean>(true);
  const [rescueHint, setRescueHint] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(CATCH_DURATION_SEC);
  const [popups, setPopups] = useState<CatchPopup[]>([]);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(true);
  const spawnRippleRef = useRef(spawnRipple);
  spawnRippleRef.current = spawnRipple;

  const timersRef = useRef(createManagedTimerBag());
  const moveDirRef = useRef<number>(0);
  const targetXRef = useRef<number | null>(null);
  const isPointerDraggingRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef<boolean>(false);
  const popupIdRef = useRef<number>(1);

  const pushPopup = (text: string, worldX: number, comboLevel: number, isHit = false) => {
    const id = popupIdRef.current++;
    const xPct = Math.max(14, Math.min(86, ((worldX + ARENA_HALF_X) / (ARENA_HALF_X * 2)) * 100));
    setPopups((prev) => [...prev.slice(-5), { id, text, xPct, comboLevel, isHit }]);
    timersRef.current.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 780);
  };

  useEffect(() => {
    startBgm('fishing', muted);
    setBgmTempoMultiplier(1.0);
    return () => {
      setBgmTempoMultiplier(1.0);
      stopBgm();
    };
  }, [muted]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        targetXRef.current = null;
        moveDirRef.current = -1;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        targetXRef.current = null;
        moveDirRef.current = 1;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'a' ||
        e.key === 'A' ||
        e.key === 'ArrowRight' ||
        e.key === 'd' ||
        e.key === 'D'
      ) {
        moveDirRef.current = 0;
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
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
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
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
      topColor: '#2563EB',
      midColor: '#7DD3FC',
      horizonColor: '#FEF9C3',
      fogColor: '#DBEAFE',
      fogDensity: 0.018,
    });

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 80);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 3.2, 8.9),
      new THREE.Vector3(0, 2.0, 0),
      46,
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();

    // 3D 초원 무대 바닥
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(12.5, 0.5, 4.4),
      makeStandardMat('#86EFAC', { roughness: 0.8 }),
    );
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    scene.add(floor);

    // 내 3D 풀바디 캐릭터 + 코믹 별 리그
    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    rig.root.scale.setScalar(BASE_SCALE);
    rig.root.position.set(0, 0, 0);
    rig.root.traverse((c) => {
      if (c instanceof THREE.Mesh) c.castShadow = true;
    });
    scene.add(rig.root);

    const dizzyStars = createDizzyStarsRig();
    dizzyStars.position.set(0, 2.35, 0);
    rig.root.add(dizzyStars);

    const scaleSpring = new SpringScalar(BASE_SCALE, 260, 16);
    const tiltSpring = new SpringScalar(0, 180, 15);

    const drops: SkyDrop[] = [];
    let spawnCooldown = 0.72;
    let dustTimer = 0;
    let currentScore = 0;
    let currentHearts = 3;
    let streak = 0;
    let isFeverActive = false;
    let isOpeningHook = true;
    let rescueCount = 0;
    let rescueCooldown = 0;
    let hasActiveRescue = false;
    let caughtTotal = 0;
    let hitStopSec = 0;
    let comicSpinSec = 0;
    let exprTimer = 0;
    let activeExpr: 'happy' | 'hit' = 'happy';
    let elapsedTotal = 0;
    let lastSecReported = CATCH_DURATION_SEC;

    const createStarMesh = () => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.4),
        makeStandardMat('#FACC15', {
          metalness: 0.45,
          roughness: 0.2,
          emissive: '#F59E0B',
          emissiveIntensity: 0.3,
        }),
      );
      m.castShadow = true;
      return m;
    };

    // 오프닝 황금 훅(0~4.8초): 중앙 근처로 떨어지는 황금 별 3연속 즉시 스폰!
    const welcomeOffsets = [0, -0.55, 0.55];
    for (let wi = 0; wi < welcomeOffsets.length; wi += 1) {
      const starMesh = createStarMesh();
      starMesh.position.set(welcomeOffsets[wi], 3.8 + wi * 1.35, 0);
      scene.add(starMesh);
      drops.push({
        kind: 'star',
        mesh: starMesh,
        speedY: 2.7 * tuning.speedMult,
        collected: false,
      });
    }

    const spawnRescueHeart = () => {
      const heartMesh = createRescueHeartMesh();
      heartMesh.traverse((c) => {
        if (c instanceof THREE.Mesh) c.castShadow = true;
      });
      const spawnX = THREE.MathUtils.clamp(
        rig.root.position.x + (Math.random() - 0.5) * 2.0,
        -ARENA_HALF_X + 0.6,
        ARENA_HALF_X - 0.6,
      );
      heartMesh.position.set(spawnX, 6.2, 0);
      scene.add(heartMesh);
      drops.push({
        kind: 'rescue-heart',
        mesh: heartMesh,
        speedY: 2.45,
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
      scaleSpring.target = nextFever ? BASE_SCALE * 1.25 : BASE_SCALE;
      if (nextFever) {
        scaleSpring.impulse(2.4);
        cinemachine.addTrauma(0.5);
        particles.spawnBurst(
          new THREE.Vector3(rig.root.position.x, 1.3, 0),
          ['#FACC15', '#38BDF8', '#F472B6', '#4ADE80'],
          24,
        );
        pushPopup('피버 무적 x2!', rig.root.position.x, streak);
        playFeverStingerSfx(mutedRef.current);
        triggerHaptic('fever');
      }
    };

    const spawnDrop = () => {
      const inOpening = elapsedTotal < 4.8;
      const roll = Math.random();
      const kind: DropKind = inOpening
        ? roll < 0.35
          ? 'gem'
          : 'star'
        : roll < 0.22
          ? 'spike'
          : roll < 0.48
            ? 'gem'
            : 'star';

      let mesh: THREE.Object3D;
      if (kind === 'star') {
        mesh = createStarMesh();
      } else if (kind === 'gem') {
        mesh = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.36),
          makeStandardMat('#38BDF8', {
            metalness: 0.4,
            roughness: 0.18,
            emissive: '#0EA5E9',
            emissiveIntensity: 0.3,
          }),
        );
      } else {
        mesh = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.38),
          makeStandardMat('#1E293B', { roughness: 0.45 }),
        );
      }

      const spread = inOpening ? 2.3 : ARENA_HALF_X - 0.3;
      const x = (Math.random() * 2 - 1) * spread;
      mesh.castShadow = true;
      mesh.position.set(x, 6.4, 0);
      scene.add(mesh);
      drops.push({
        kind,
        mesh,
        speedY: (2.8 + Math.random() * 1.4 + elapsedTotal * 0.02) * tuning.speedMult,
        collected: false,
      });
    };

    // 바닥 반투명 타겟 링 (손가락이 닿은 목표 X 위치 표시)
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.65, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }),
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.set(0, 0.04, 0);
    targetRing.visible = false;
    scene.add(targetRing);

    const updateTargetFromClientX = (clientX: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ratio = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const worldX = Math.max(-ARENA_HALF_X, Math.min(ARENA_HALF_X, ratio * ARENA_HALF_X));
      targetXRef.current = worldX;
      targetRing.position.x = worldX;
      targetRing.visible = true;
    };

    const handleCanvasPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      isPointerDraggingRef.current = true;
      moveDirRef.current = 0;
      updateTargetFromClientX(e.clientX);
      spawnRippleRef.current(e.clientX, e.clientY, container);
    };
    const handleCanvasPointerMove = (e: PointerEvent) => {
      if (!isPointerDraggingRef.current) return;
      e.preventDefault();
      updateTargetFromClientX(e.clientX);
    };
    const handleCanvasPointerUp = () => {
      isPointerDraggingRef.current = false;
      targetRing.visible = false;
    };
    renderer.domElement.addEventListener('pointerdown', handleCanvasPointerDown);
    renderer.domElement.addEventListener('pointermove', handleCanvasPointerMove);
    window.addEventListener('pointerup', handleCanvasPointerUp);
    window.addEventListener('pointercancel', handleCanvasPointerUp);

    const detachResize = attachResponsiveResize(container, camera, renderer);

    let rafId = 0;
    let prevNow = performance.now();

    const finishGame = (isGameOver = false) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setBgmTempoMultiplier(1.0);
      stopBgm();
      if (isGameOver) {
        playGameOverSfx(mutedRef.current);
      } else {
        playSoundEffect('finish', mutedRef.current);
      }
      onFinishRef.current({
        score: currentScore,
        summary: `하늘 별과 보석을 ${caughtTotal}개 받아냈어요!`,
      });
    };

    const animate = (now: number) => {
      if (finishedRef.current) return;
      const rawDt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;

      hitFlash.update(rawDt);

      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        cinemachine.update(rawDt, { x: rig.root.position.x * 0.35, y: 0 });
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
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

      const remaining = Math.max(0, Math.ceil(CATCH_DURATION_SEC - elapsedTotal));
      if (remaining !== lastSecReported) {
        lastSecReported = remaining;
        setTimeLeft(remaining);
        if (remaining <= 0) {
          finishGame();
          return;
        }
      }

      // 좌우 이동
      let vx = 0;
      const moveSpeed = isFeverActive ? 8.4 : 7.0;
      if (moveDirRef.current !== 0) {
        vx = moveDirRef.current * moveSpeed;
      } else if (targetXRef.current !== null) {
        const diff = targetXRef.current - rig.root.position.x;
        if (Math.abs(diff) > 0.12) {
          vx = Math.sign(diff) * Math.min(moveSpeed + 0.6, Math.abs(diff) * 9.5);
        }
      }

      rig.root.position.x = Math.max(
        -ARENA_HALF_X,
        Math.min(ARENA_HALF_X, rig.root.position.x + vx * dt),
      );

      // 절차적 애니메이션: Banking/Tilt + 달리기 바운스 + Idle 호흡 + 발밑 먼지
      const speedRatio = Math.abs(vx) / moveSpeed;
      tiltSpring.target = -vx * 0.04;
      const bank = tiltSpring.step(dt);

      const sVal = Math.max(0.5, scaleSpring.step(dt));
      const idleBreath = speedRatio < 0.08 ? 1 + Math.sin(elapsedTotal * 3.8) * 0.03 : 1;
      rig.root.scale.set(sVal * (2 - idleBreath), sVal * idleBreath, sVal);

      if (speedRatio > 0.1) {
        rig.root.position.y = Math.abs(Math.sin(elapsedTotal * 14)) * 0.16;
        dustTimer -= dt;
        if (dustTimer <= 0) {
          dustTimer = 0.13;
          particles.spawnDustPuff(rig.root.position, isFeverActive);
        }
      } else {
        rig.root.position.y = 0;
        rig.headGroup.rotation.y = Math.sin(elapsedTotal * 2.0) * 0.22;
      }

      if (comicSpinSec > 0) {
        comicSpinSec = Math.max(0, comicSpinSec - dt);
        rig.root.rotation.y += dt * 15;
        rig.root.rotation.z = Math.sin(elapsedTotal * 24) * 0.22;
        dizzyStars.visible = true;
        dizzyStars.rotation.y = elapsedTotal * 7.5;
      } else {
        rig.root.rotation.y = 0;
        rig.root.rotation.z = bank;
        dizzyStars.visible = false;
      }

      const runCycle = speedRatio > 0.08 ? Math.sin(elapsedTotal * 14) : 0;
      rig.leftLegGroup.rotation.x = runCycle * 0.68;
      rig.rightLegGroup.rotation.x = -runCycle * 0.68;
      rig.rightArmPivot.rotation.z = -0.85 + runCycle * 0.3;
      rig.leftArmPivot.rotation.z = 0.85 - runCycle * 0.3;

      // 낙하물 스폰
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        spawnDrop();
        spawnCooldown = Math.max(0.22, (0.7 - elapsedTotal * 0.005) * tuning.spawnMult);
      }

      // 낙하 및 받기 판정 (가시 공은 15% 관대한 판정)
      for (let i = drops.length - 1; i >= 0; i -= 1) {
        const d = drops[i];
        d.mesh.position.y -= d.speedY * dt;
        d.mesh.rotation.y += dt * 3.0;
        if (d.kind !== 'rescue-heart') {
          d.mesh.rotation.x += dt * 1.5;
        }

        const dx = Math.abs(d.mesh.position.x - rig.root.position.x);
        const dy = Math.abs(d.mesh.position.y - 1.35);
        const hitRadius = d.kind === 'spike' ? 0.78 : d.kind === 'rescue-heart' ? 1.15 : 1.02;

        if (!d.collected && dx < hitRadius && dy < hitRadius) {
          d.collected = true;
          if (d.kind === 'spike') {
            if (isFeverActive) {
              // 피버 무적! 가시 공을 포물선 넉백으로 날려버림!
              currentScore += 20;
              setScore(currentScore);
              hitStopSec = 0.035;
              hitFlash.trigger(d.mesh, 0.08);
              cinemachine.addTrauma(0.42);
              physicsWorld.launchKnockback(d.mesh, {
                vx: (Math.random() > 0.5 ? 1 : -1) * 6,
                vy: 10,
                vz: -6,
              });
              particles.spawnBurst(d.mesh.position.clone(), ['#FACC15', '#FFFFFF'], 18);
              pushPopup('돌파! +20', d.mesh.position.x, streak);
              playCollectSfx(streak + 2, mutedRef.current);
              triggerHaptic('collect');
              drops.splice(i, 1);
              continue;
            }

            currentHearts -= 1;
            streak = 0;
            setCombo(0);
            setFeverState(false);
            if (currentHearts === 1 && rescueCount < 2 && rescueCooldown <= 0) {
              rescueCooldown = 0.9;
            }
            hitStopSec = 0.045;
            comicSpinSec = 0.8;
            hitFlash.trigger(rig.root, 0.08);
            cinemachine.addTrauma(0.8);
            scaleSpring.impulse(-2.2);
            physicsWorld.launchKnockback(d.mesh, {
              vx: (Math.random() > 0.5 ? 1 : -1) * 5,
              vy: 8,
              vz: -5,
            });
            particles.spawnBurst(d.mesh.position.clone(), ['#F97316', '#1E293B', '#FACC15'], 18);
            pushPopup('아야! 빙글~', d.mesh.position.x, 0, true);
            exprTimer = 0.75;
            activeExpr = 'hit';
            setHearts(currentHearts);
            playHitSfx(mutedRef.current);
            triggerHaptic('hit');
            drops.splice(i, 1);

            if (currentHearts <= 0) {
              finishGame(true);
              return;
            }
            continue;
          } else if (d.kind === 'rescue-heart') {
            hasActiveRescue = false;
            setRescueHint(false);
            currentHearts = Math.min(3, currentHearts + 1);
            hitStopSec = 0.035;
            hitFlash.trigger(rig.root, 0.08);
            cinemachine.addTrauma(0.32);
            scaleSpring.impulse(2.2);
            particles.spawnBurst(d.mesh.position.clone(), ['#FB7185', '#FACC15', '#FFFFFF'], 22);
            pushPopup('하트 회복!', d.mesh.position.x, streak + 2);
            exprTimer = 0.6;
            activeExpr = 'happy';
            setHearts(currentHearts);
            playSoundEffect('correct', mutedRef.current);
            triggerHaptic('fever');
          } else {
            streak += 1;
            caughtTotal += 1;
            setCombo(streak);
            hitStopSec = 0.035;
            hitFlash.trigger(rig.root, 0.08);
            scaleSpring.impulse(1.8);
            cinemachine.addTrauma(d.kind === 'gem' ? 0.4 : 0.22);
            const colors =
              d.kind === 'gem'
                ? ['#38BDF8', '#BAE6FD', '#FFFFFF']
                : ['#FACC15', '#FEF08A', '#FB923C'];
            particles.spawnBurst(d.mesh.position.clone(), colors, d.kind === 'gem' ? 22 : 16);
            const base = d.kind === 'gem' ? 25 : 10;
            const gained = isFeverActive ? base * 2 : base;
            currentScore += gained;
            setScore(currentScore);
            const popText =
              streak >= 5
                ? `COMBO x${streak}! +${gained}`
                : streak >= 3
                  ? `NICE! +${gained}`
                  : `+${gained}`;
            pushPopup(popText, d.mesh.position.x, streak);
            exprTimer = 0.5;
            activeExpr = 'happy';
            playCollectSfx(streak, mutedRef.current);
            triggerHaptic('collect');
            if (streak >= 5) {
              setFeverState(true);
            }
          }
        }

        if (d.collected || d.mesh.position.y < -0.3) {
          if (!d.collected && d.kind === 'rescue-heart') {
            hasActiveRescue = false;
            setRescueHint(false);
          }
          scene.remove(d.mesh);
          disposeObject3D(d.mesh);
          drops.splice(i, 1);
        }
      }

      physicsWorld.step(dt);
      particles.update(dt);

      // 실시간 표정
      if (exprTimer > 0) {
        exprTimer = Math.max(0, exprTimer - dt);
        rig.setExpression(activeExpr);
      } else if (elapsedTotal % 3.2 < 0.13) {
        rig.setExpression('blink');
      } else {
        rig.setExpression(isFeverActive ? 'happy' : 'idle');
      }

      // 시네머신 카메라: Look-Ahead + Dynamic FOV + Trauma² Shake
      cinemachine.setTargetFov(isFeverActive ? 56 : 46 + speedRatio * 5);
      cinemachine.update(
        dt,
        { x: rig.root.position.x * 0.25 + vx * 0.08, y: 0 },
        { x: rig.root.position.x * 0.18, y: 0 },
      );

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      timers.clearAll();
      cancelAnimationFrame(rafId);
      rig.cancelFaceLoad();
      particles.dispose();
      renderer.domElement.removeEventListener('pointerdown', handleCanvasPointerDown);
      renderer.domElement.removeEventListener('pointermove', handleCanvasPointerMove);
      window.removeEventListener('pointerup', handleCanvasPointerUp);
      window.removeEventListener('pointercancel', handleCanvasPointerUp);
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
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#7DD3FC] select-none transition-all ${
        fever ? 'fever-rainbow-frame' : ''
      }`}
    >
      {/* 상단 반투명 오버레이 HUD */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 rounded-full border-2 border-[#1e293b] bg-white/85 px-3 py-1 backdrop-blur-xs">
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-6 w-6 ${
                i < hearts
                  ? 'fill-[var(--accent)] text-[var(--accent)]'
                  : 'text-[#CBD5E1]'
              }`}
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
            <span
              key={combo}
              className="animate-pop-in font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#F472B6] px-3 py-0.5 text-sm text-white"
            >
              COMBO x{combo}
            </span>
          )}
          <span className="font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-white/85 px-3.5 py-0.5 text-2xl text-[#FACC15] backdrop-blur-xs">
            {score}
          </span>
          <span className="font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#38BDF8] px-3 py-0.5 text-xl text-white">
            {timeLeft}초
          </span>
        </div>
      </div>

      {/* 풀스크린 3D 캔버스 */}
      <div
        ref={containerRef}
        className="h-full w-full touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
      />

      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 z-20 -translate-x-1/2 whitespace-nowrap ${
            popup.isHit
              ? 'text-xl text-[#FB7185]'
              : popup.comboLevel >= 5
                ? 'text-2xl text-[#FACC15]'
                : popup.comboLevel >= 3
                  ? 'text-xl text-[#38BDF8]'
                  : 'text-lg text-white'
          }`}
          style={{ left: `${popup.xPct}%` }}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={showGuide}
        mode="drag-x"
        label="좌우로 쓱쓱 움직여요!"
        ripples={ripples}
      />
    </div>
  );
}
