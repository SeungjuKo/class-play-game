import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, ArrowRight, ArrowUp, Clock, Flame, Heart, Star } from 'lucide-react';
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
  CinemachineRig,
  createDizzyStarsRig,
  HitFlashManager,
  RigidBodyWorld,
  setupToyEnvironment,
  SpringScalar,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
import type { SoloGameProps } from './SoloRunner3D';

type SlideEntityKind = 'ring' | 'boost' | 'ball';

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
export function SoloSlide3D({ student, muted, onFinish }: SoloGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [started, setStarted] = useState(false);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<SlidePopup[]>([]);

  const startedRef = useRef(false);
  const laneRef = useRef(1);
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
    window.setTimeout(() => {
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

    finishedRef.current = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const canvasHeight = 360;
    const width = Math.max(300, container.clientWidth || 640);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, canvasHeight);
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

    const camera = new THREE.PerspectiveCamera(52, width / canvasHeight, 0.1, 80);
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
    let spawnCooldown = 0.55;
    let dustTimer = 0;
    let turboTimer = 0;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let ringsPassed = 0;
    let isFeverActive = false;
    let hitStopSec = 0;
    let invulnSec = 0;
    let comicSpinSec = 0;
    let exprTimer = 0;
    let activeExpr: 'happy' | 'hit' = 'happy';
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;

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
        pushPopup('RAINBOW FEVER x2!', laneRef.current, currentCombo);
        playSoundEffect('boost', mutedRef.current);
      }
    };

    const spawnEntity = () => {
      const lane = Math.floor(Math.random() * 3);
      const roll = Math.random();
      let kind: SlideEntityKind = 'ring';
      let mesh: THREE.Object3D;

      if (roll < 0.34) {
        kind = 'ball';
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 16, 14),
          makeStandardMat('#EF4444', { roughness: 0.3, emissive: '#FB7185', emissiveIntensity: 0.2 }),
        );
        ball.position.y = 0.62;
        ball.castShadow = true;
        mesh = ball;
      } else if (roll < 0.56) {
        kind = 'boost';
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(1.35, 0.12, 1.6),
          makeStandardMat('#FACC15', { emissive: '#F59E0B', emissiveIntensity: 0.75 }),
        );
        pad.position.y = 0.08;
        mesh = pad;
      } else {
        kind = 'ring';
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.68, 0.14, 10, 24),
          makeStandardMat('#FACC15', { emissive: '#FDE047', emissiveIntensity: 0.45, metalness: 0.35 }),
        );
        ring.position.y = 1.05;
        ring.castShadow = true;
        mesh = ring;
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

      const baseSpd = 15.5 + Math.min(9.5, elapsedTotal * 0.16);
      const slideSpeed = baseSpd * (turboTimer > 0 ? 1.45 : isFeverActive ? 1.26 : 1);

      // 무지개 세그먼트 고속 스크롤
      for (const seg of slideSegments) {
        seg.position.z += slideSpeed * dt;
        if (seg.position.z > 10) {
          seg.position.z -= 18 * 3.8;
        }
      }

      // 2차 스프링 레인 드리프트 + Banking/Tilt 최대 35°
      laneXSpring.target = LANE_X[laneRef.current];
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
        spawnCooldown = Math.max(0.32, 0.68 - elapsedTotal * 0.005);
      }

      for (let i = entities.length - 1; i >= 0; i -= 1) {
        const ent = entities[i];
        ent.mesh.position.z += slideSpeed * dt;
        if (ent.kind === 'ball') {
          ent.mesh.rotation.x += dt * 6;
        } else if (ent.kind === 'ring') {
          ent.mesh.rotation.z += dt * 3.2;
        }

        const dz = Math.abs(ent.mesh.position.z - rig.root.position.z);
        const dx = Math.abs(ent.mesh.position.x - rig.root.position.x);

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
            pushPopup(currentCombo >= 5 ? `COMBO x${currentCombo}! +${gained}` : `RING! +${gained}`, ent.lane, currentCombo);
            activeExpr = 'happy';
            exprTimer = 0.45;
            playCollectSfx(currentCombo, mutedRef.current);
            if (currentCombo >= 5) setFeverState(true);

            scene.remove(ent.mesh);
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
            pushPopup(`TURBO BOOST! +${gained}`, ent.lane, currentCombo + 1);
            playSoundEffect('boost', mutedRef.current);
            if (currentCombo >= 5) setFeverState(true);

            scene.remove(ent.mesh);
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
              pushPopup('SMASH! +25', ent.lane, currentCombo);
              playCollectSfx(currentCombo + 2, mutedRef.current);
              entities.splice(i, 1);
              continue;
            }

            if (invulnSec <= 0) {
              currentHearts -= 1;
              currentCombo = 0;
              setFeverState(false);
              setHearts(currentHearts);
              setCombo(0);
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
              entities.splice(i, 1);

              if (currentHearts <= 0) {
                finishedRef.current = true;
                setBgmTempoMultiplier(1.0);
                stopBgm();
                playGameOverSfx(mutedRef.current);
                window.setTimeout(() => {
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
          scene.remove(ent.mesh);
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

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      camera.aspect = w / canvasHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(w, canvasHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      rig.cancelFaceLoad();
      particles.dispose();
      window.removeEventListener('resize', handleResize);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student]);

  return (
    <div className={`toy-card flex flex-col gap-3 p-4 transition-all ${fever || turbo ? 'fever-rainbow-frame' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border)] pb-2.5">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-6 w-6 ${i < hearts ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[var(--border)]'}`}
              aria-hidden="true"
            />
          ))}
          {(fever || turbo) && (
            <span className="animate-pop-in font-hud game-text-3d-sm ml-1 inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-3 py-0.5 text-sm text-white">
              <Flame className="h-4 w-4 fill-[#EF4444] text-[#1e293b]" aria-hidden="true" />
              <span>{turbo ? 'TURBO!' : 'FEVER x2!'}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          {combo >= 2 && (
            <span key={combo} className="animate-pop-in font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#F472B6] px-3 py-0.5 text-sm text-white">
              COMBO x{combo}
            </span>
          )}
          <span className="font-hud game-text-3d-sm inline-flex items-center gap-1 text-2xl text-[#FACC15]">
            <Star className="h-5 w-5 fill-[#FACC15] text-[#1e293b]" aria-hidden="true" />
            <span>{score}</span>
          </span>
          <span className="font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#38BDF8] px-3 py-0.5 text-xl text-white">
            <Clock className="h-4 w-4 text-white" aria-hidden="true" />
            <span>{timeLeft}</span>
          </span>
        </div>
      </div>

      <div className={`relative overflow-hidden rounded-[20px] border-[3px] border-[#1e293b] bg-[#7DD3FC] ${fever || turbo ? 'fever-rainbow-frame' : ''}`}>
        <div
          ref={containerRef}
          onPointerDown={triggerJump}
          className="h-[360px] w-full cursor-pointer touch-none"
          aria-label="3D 무지개 터보 슬라이더 화면 — 터치하면 점프합니다"
        />

        {!started && (
          <button
            type="button"
            onClick={beginPlayNow}
            className="absolute inset-0 z-20 flex flex-col items-center justify-end gap-2 bg-gradient-to-t from-[#0F172A]/45 via-transparent to-transparent pb-6 text-center"
          >
            <span className="animate-pop-in font-hud game-text-3d text-3xl text-[#FACC15] sm:text-4xl">
              화면을 눌러 슬라이드 출발!
            </span>
            <span className="rounded-full border-2 border-[#1e293b] bg-white/95 px-4 py-1 text-xs font-bold text-[#1e293b]">
              노란 터보 발판을 밟으면 초고속 질주!
            </span>
          </button>
        )}

        {popups.map((popup) => (
          <div
            key={popup.id}
            className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 -translate-x-1/2 whitespace-nowrap ${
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
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            moveLeft();
          }}
          className="toy-btn inline-flex min-h-[72px] touch-none items-center justify-center gap-1.5 bg-[var(--surface)] text-lg font-bold text-[var(--text)] active:bg-[var(--accent)] active:text-white"
        >
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          <span>왼쪽</span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            triggerJump();
          }}
          className="toy-btn toy-btn-accent inline-flex min-h-[72px] touch-none items-center justify-center gap-1.5 text-lg font-bold text-white"
        >
          <ArrowUp className="h-6 w-6" aria-hidden="true" />
          <span>점프!</span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            moveRight();
          }}
          className="toy-btn inline-flex min-h-[72px] touch-none items-center justify-center gap-1.5 bg-[var(--surface)] text-lg font-bold text-[var(--text)] active:bg-[var(--accent)] active:text-white"
        >
          <span>오른쪽</span>
          <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
