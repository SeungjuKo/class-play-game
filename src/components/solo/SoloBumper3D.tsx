import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Flame, Star, Zap } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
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
  HitFlashManager,
  RigidBodyWorld,
  setupToyEnvironment,
  SpringScalar,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
import type { SoloGameProps } from './SoloRunner3D';

interface JellyBot {
  mesh: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  color: string;
  isKing: boolean;
  knockedOut: boolean;
}

interface BumperPopup {
  id: number;
  text: string;
  xPct: number;
  comboLevel: number;
}

const TOTAL_SEC = 50;
const ARENA_RADIUS = 5.2;
const BASE_SCALE = 0.82;

/**
 * S7 · 3D 범퍼 아레나 팡팡 (폴가이즈 · 브롤스타즈 스타일 장외 밀어내기!)
 * - 캔버스 아무 곳이나 터치/드래그하면 캐릭터가 그 방향으로 질주 + 대시 버튼/스페이스바로 폭풍 돌진!
 * - 부딪힌 젤리 봇이 실제 넉백 물리로 아레나 밖으로 빙글빙글 날아감 (RING OUT!)
 * - 콤보 5+ 무지개 자이언트 피버: 캐릭터 1.3배 거대화 + 2배 점수 + BGM 1.15x
 */
export function SoloBumper3D({ student, muted, onFinish }: SoloGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [started, setStarted] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<BumperPopup[]>([]);

  const startedRef = useRef(false);
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const pointerTargetRef = useRef<{ x: number; z: number } | null>(null);
  const dashQueueRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef(false);
  const popupIdRef = useRef(1);

  const pushPopup = (text: string, worldX: number, comboLevel: number) => {
    const id = popupIdRef.current++;
    const xPct = Math.max(15, Math.min(85, ((worldX + ARENA_RADIUS) / (ARENA_RADIUS * 2)) * 100));
    setPopups((prev) => [...prev.slice(-5), { id, text, xPct, comboLevel }]);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 820);
  };

  const beginPlayNow = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    playSoundEffect('pop', mutedRef.current);
    startBgm('tower-defense', mutedRef.current);
    setBgmTempoMultiplier(1.0);
  };

  const triggerDash = () => {
    if (finishedRef.current) return;
    if (!startedRef.current) {
      beginPlayNow();
      return;
    }
    dashQueueRef.current = true;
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
      else startBgm('tower-defense', false);
    }
  }, [muted]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.down = true;
      if (e.key === ' ') {
        e.preventDefault();
        triggerDash();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.down = false;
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
      topColor: '#38BDF8',
      midColor: '#A5F3FC',
      horizonColor: '#FEF08A',
      fogColor: '#E0F2FE',
      fogDensity: 0.016,
    });

    const camera = new THREE.PerspectiveCamera(48, width / canvasHeight, 0.1, 80);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 7.6, 8.8),
      new THREE.Vector3(0, 0.4, 0),
      48,
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();

    // 둥근 하늘 섬 원형 아레나
    const arenaTop = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS * 0.94, 0.7, 36),
      makeStandardMat('#FEF3C7', { roughness: 0.65 }),
    );
    arenaTop.position.y = -0.35;
    arenaTop.receiveShadow = true;
    scene.add(arenaTop);

    // 아레나 외곽 경고 링
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_RADIUS - 0.16, 0.14, 10, 48),
      makeStandardMat('#F97316', { emissive: '#F97316', emissiveIntensity: 0.25 }),
    );
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.04;
    scene.add(outerRing);

    const centerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.7, 0.08, 8, 32),
      makeStandardMat('#38BDF8'),
    );
    centerRing.rotation.x = Math.PI / 2;
    centerRing.position.y = 0.02;
    scene.add(centerRing);

    // 내 3D 풀바디 아바타
    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    rig.root.scale.setScalar(BASE_SCALE);
    rig.root.traverse((c) => {
      if (c instanceof THREE.Mesh) c.castShadow = true;
    });
    scene.add(rig.root);

    const scaleSpring = new SpringScalar(BASE_SCALE, 260, 15);
    let px = 0;
    let pz = 0;
    let pvx = 0;
    let pvz = 0;
    let facingAngle = 0;
    let dashTimer = 0;
    let dashCooldown = 0;
    let dustTimer = 0;

    // 젤리 범퍼 봇 생성
    const bots: JellyBot[] = [];
    const BOT_COLORS = ['#4ADE80', '#38BDF8', '#F472B6', '#A78BFA', '#FB923C'];

    const spawnBot = (isKing = false) => {
      const color = isKing ? '#FACC15' : BOT_COLORS[Math.floor(Math.random() * BOT_COLORS.length)];
      const group = new THREE.Group();
      const radius = isKing ? 0.62 : 0.48;

      const body = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 16, 14),
        makeStandardMat(color, { roughness: 0.25, metalness: 0.1, emissive: color, emissiveIntensity: 0.15 }),
      );
      body.scale.set(1.08, 0.88, 1.08);
      body.position.y = radius * 0.88;
      body.castShadow = true;
      group.add(body);

      const eyeMat = makeStandardMat('#1E293B', { roughness: 0.2 });
      for (const sx of [-0.16, 0.16]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), eyeMat);
        eye.position.set(sx, radius * 1.05, radius * 0.85);
        group.add(eye);
      }

      if (isKing) {
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 0.34, 5),
          makeStandardMat('#F59E0B', { emissive: '#FACC15', emissiveIntensity: 0.4 }),
        );
        crown.position.y = radius * 1.82;
        group.add(crown);
      }

      const angle = Math.random() * Math.PI * 2;
      const dist = 2.4 + Math.random() * 1.6;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;
      group.position.set(bx, 0, bz);
      scene.add(group);
      bots.push({
        mesh: group,
        x: bx,
        z: bz,
        vx: 0,
        vz: 0,
        color,
        isKing,
        knockedOut: false,
      });
    };

    for (let i = 0; i < 4; i += 1) {
      spawnBot(i === 3);
    }

    // 캔버스 터치/드래그로 아레나 위 목표 지점 지정
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    const updatePointerTarget = (e: PointerEvent) => {
      if (!startedRef.current) {
        beginPlayNow();
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        const dist = Math.hypot(hitPoint.x, hitPoint.z);
        const clamped = Math.min(ARENA_RADIUS - 0.5, dist);
        const ang = Math.atan2(hitPoint.z, hitPoint.x);
        pointerTargetRef.current = { x: Math.cos(ang) * clamped, z: Math.sin(ang) * clamped };
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      updatePointerTarget(e);
      if (startedRef.current && dashCooldown <= 0) {
        dashQueueRef.current = true;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons > 0 || e.pointerType === 'touch') {
        updatePointerTarget(e);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    let currentScore = 0;
    let currentCombo = 0;
    let ringOuts = 0;
    let isFeverActive = false;
    let hitStopSec = 0;
    let exprTimer = 0;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;

    const setFeverState = (nextFever: boolean) => {
      if (isFeverActive === nextFever) return;
      isFeverActive = nextFever;
      setFever(nextFever);
      setBgmTempoMultiplier(nextFever ? 1.15 : 1.0);
      scaleSpring.target = nextFever ? BASE_SCALE * 1.3 : BASE_SCALE;
      if (nextFever) {
        scaleSpring.impulse(3.0);
        cinemachine.addTrauma(0.55);
        particles.spawnBurst(
          new THREE.Vector3(px, 1.2, pz),
          ['#FACC15', '#38BDF8', '#F472B6', '#4ADE80'],
          24,
        );
        pushPopup('GIANT FEVER x2!', px, currentCombo);
        playSoundEffect('boost', mutedRef.current);
      }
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
        cinemachine.update(rawDt, { x: px * 0.35, y: 0, z: pz * 0.35 });
        renderer.render(scene, camera);
        return;
      }

      const dt = rawDt;

      if (!startedRef.current) {
        rig.root.position.set(0, Math.max(0, Math.sin(t * 4.5)) * 0.25, 0);
        rig.rightArmPivot.rotation.z = -2.4 + Math.sin(t * 9) * 0.45;
        rig.setExpression('happy');
        for (let i = 0; i < bots.length; i += 1) {
          bots[i].mesh.position.y = Math.abs(Math.sin(t * 4 + i)) * 0.22;
        }
        cinemachine.update(dt, { x: 0, y: 0.5, z: 0 });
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
          summary: `젤리 봇 ${ringOuts}마리 장외 넉아웃! · ${currentScore}점`,
        });
        return;
      }

      // 방향 입력
      let dirX = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
      let dirZ = (keysRef.current.down ? 1 : 0) - (keysRef.current.up ? 1 : 0);
      if (dirX !== 0 || dirZ !== 0) {
        pointerTargetRef.current = null;
      } else if (pointerTargetRef.current) {
        const dx = pointerTargetRef.current.x - px;
        const dz = pointerTargetRef.current.z - pz;
        if (Math.hypot(dx, dz) > 0.28) {
          dirX = dx;
          dirZ = dz;
        }
      }

      const len = Math.hypot(dirX, dirZ);
      if (len > 0.01) {
        dirX /= len;
        dirZ /= len;
        facingAngle = Math.atan2(dirX, dirZ);
      }

      // 대시 부스트!
      dashCooldown = Math.max(0, dashCooldown - dt);
      dashTimer = Math.max(0, dashTimer - dt);
      if (dashQueueRef.current && dashCooldown <= 0) {
        dashQueueRef.current = false;
        dashTimer = 0.24;
        dashCooldown = isFeverActive ? 0.22 : 0.48;
        const dashSpd = isFeverActive ? 15.5 : 13.0;
        pvx = Math.sin(facingAngle) * dashSpd;
        pvz = Math.cos(facingAngle) * dashSpd;
        scaleSpring.impulse(2.6);
        cinemachine.addTrauma(0.22);
        particles.spawnJumpTrail(rig.root.position, isFeverActive ? '#FACC15' : '#38BDF8');
        playJumpSfx(mutedRef.current);
      } else {
        dashQueueRef.current = false;
      }

      const maxSpeed = isFeverActive ? 8.2 : 6.6;
      if (dashTimer <= 0) {
        pvx += (dirX * maxSpeed - pvx) * Math.min(1, dt * 10);
        pvz += (dirZ * maxSpeed - pvz) * Math.min(1, dt * 10);
      }

      px += pvx * dt;
      pz += pvz * dt;

      // 플레이어는 아레나 안전 가드(관대한 경계 반발)
      const pDist = Math.hypot(px, pz);
      if (pDist > ARENA_RADIUS - 0.52) {
        const ang = Math.atan2(pz, px);
        px = Math.cos(ang) * (ARENA_RADIUS - 0.52);
        pz = Math.sin(ang) * (ARENA_RADIUS - 0.52);
      }

      const speedNow = Math.hypot(pvx, pvz);
      const sc = Math.max(0.55, scaleSpring.step(dt));
      rig.root.scale.setScalar(sc);
      rig.root.position.set(px, speedNow > 0.6 ? Math.abs(Math.sin(t * 15)) * 0.16 : 0, pz);
      rig.root.rotation.y = facingAngle;
      rig.root.rotation.x = Math.min(0.28, speedNow * 0.025);

      const stride = speedNow > 0.4 ? Math.sin(t * 15) * 0.72 : 0;
      rig.leftLegGroup.rotation.x = stride;
      rig.rightLegGroup.rotation.x = -stride;
      rig.leftArmPivot.rotation.x = -stride * 0.8;
      rig.rightArmPivot.rotation.x = stride * 0.8;

      if (speedNow > 1.5) {
        dustTimer -= dt;
        if (dustTimer <= 0) {
          dustTimer = dashTimer > 0 ? 0.05 : 0.14;
          particles.spawnDustPuff(rig.root.position, isFeverActive);
        }
      }

      // 젤리 봇 AI + 플레이어 충돌 넉백 + 장외 RING OUT 판정!
      for (let i = bots.length - 1; i >= 0; i -= 1) {
        const b = bots[i];
        if (b.knockedOut) continue;

        // 중앙으로 조금씩 모이며 통통 뜀
        const toCenterAngle = Math.atan2(-b.z, -b.x);
        const chaseSpd = b.isKing ? 1.8 : 2.2;
        b.vx += (Math.cos(toCenterAngle) * chaseSpd - b.vx) * dt * 1.4;
        b.vz += (Math.sin(toCenterAngle) * chaseSpd - b.vz) * dt * 1.4;

        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.mesh.position.set(b.x, Math.abs(Math.sin(t * 7 + i)) * 0.18, b.z);
        b.mesh.rotation.y = Math.atan2(b.vx, b.vz);

        // 플레이어와 충돌!
        const dx = b.x - px;
        const dz = b.z - pz;
        const dist = Math.hypot(dx, dz);
        const collideDist = (isFeverActive ? 1.28 : 1.05) + (b.isKing ? 0.18 : 0);

        if (dist < collideDist && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const hitPower = (dashTimer > 0 ? 15.5 : 10.5) * (isFeverActive ? 1.35 : 1);
          b.vx = nx * hitPower;
          b.vz = nz * hitPower;
          b.x += nx * 0.35;
          b.z += nz * 0.35;

          hitStopSec = 0.036;
          hitFlash.trigger(b.mesh, 0.08);
          cinemachine.addTrauma(dashTimer > 0 ? 0.45 : 0.25);
          scaleSpring.impulse(1.8);
          particles.spawnBurst(
            new THREE.Vector3(b.x, 0.7, b.z),
            [b.color, '#FACC15', '#FFFFFF'],
            14,
          );
          playHitSfx(mutedRef.current);
          exprTimer = 0.4;
        }

        // 장외 탈락 (RING OUT!)
        if (Math.hypot(b.x, b.z) > ARENA_RADIUS + 0.15) {
          b.knockedOut = true;
          ringOuts += 1;
          currentCombo += 1;
          const basePts = b.isKing ? 40 : 20;
          const gained = basePts * (isFeverActive ? 2 : 1);
          currentScore += gained;
          setScore(currentScore);
          setCombo(currentCombo);

          hitStopSec = 0.045;
          cinemachine.addTrauma(0.6);
          physicsWorld.launchKnockback(
            b.mesh,
            { vx: b.vx * 0.9, vy: 9.5, vz: b.vz * 0.9 },
            1.1,
          );
          particles.spawnBurst(
            new THREE.Vector3(b.x, 0.8, b.z),
            ['#FACC15', b.color, '#38BDF8', '#FFFFFF'],
            24,
          );
          pushPopup(
            b.isKing ? `KING OUT! +${gained}` : `RING OUT! +${gained}`,
            b.x,
            currentCombo,
          );
          playCollectSfx(currentCombo, mutedRef.current);
          if (currentCombo >= 5) setFeverState(true);

          bots.splice(i, 1);
          // 새 젤리 봇 리스폰
          spawnBot(ringOuts % 4 === 3);
        }
      }

      if (exprTimer > 0) {
        exprTimer = Math.max(0, exprTimer - dt);
        rig.setExpression('happy');
      } else if (t % 3.2 < 0.13) {
        rig.setExpression('blink');
      } else {
        rig.setExpression(isFeverActive ? 'happy' : 'idle');
      }

      physicsWorld.step(dt);
      particles.update(dt);

      // 시네머신 Dynamic FOV + Look-Ahead
      cinemachine.setTargetFov(dashTimer > 0 ? 60 : isFeverActive ? 56 : 48);
      cinemachine.update(
        dt,
        { x: px * 0.35 + pvx * 0.08, y: 0, z: pz * 0.35 + pvz * 0.08 },
        { x: px * 0.25, y: 0, z: pz * 0.2 },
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
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', handleResize);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student]);

  return (
    <div className={`toy-card flex flex-col gap-3 p-4 transition-all ${fever ? 'fever-rainbow-frame' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border)] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="font-jua text-sm font-bold text-[var(--muted)]">
            젤리 봇을 밖으로 밀어내요!
          </span>
          {fever && (
            <span className="animate-pop-in font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-3 py-0.5 text-sm text-white">
              <Flame className="h-4 w-4 fill-[#EF4444] text-[#1e293b]" aria-hidden="true" />
              <span>GIANT FEVER x2!</span>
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

      <div className={`relative overflow-hidden rounded-[20px] border-[3px] border-[#1e293b] bg-[#A5F3FC] ${fever ? 'fever-rainbow-frame' : ''}`}>
        <div
          ref={containerRef}
          className="h-[360px] w-full cursor-pointer touch-none"
          aria-label="3D 범퍼 아레나 팡팡 — 화면을 터치해 젤리 봇을 밀어내요"
        />

        {!started && (
          <button
            type="button"
            onClick={beginPlayNow}
            className="absolute inset-0 z-20 flex flex-col items-center justify-end gap-2 bg-gradient-to-t from-[#0F172A]/45 via-transparent to-transparent pb-6 text-center"
          >
            <span className="animate-pop-in font-hud game-text-3d text-3xl text-[#FACC15] sm:text-4xl">
              화면을 눌러 팡팡 밀어내기!
            </span>
            <span className="rounded-full border-2 border-[#1e293b] bg-white/95 px-4 py-1 text-xs font-bold text-[#1e293b]">
              원하는 곳을 누르면 돌진해요! 5연속 넉아웃 시 거대화!
            </span>
          </button>
        )}

        {popups.map((popup) => (
          <div
            key={popup.id}
            className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 -translate-x-1/2 whitespace-nowrap ${
              popup.comboLevel >= 5 ? 'text-2xl text-[#FACC15]' : 'text-xl text-white'
            }`}
            style={{ left: `${popup.xPct}%` }}
          >
            {popup.text}
          </div>
        ))}
      </div>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          triggerDash();
        }}
        className="toy-btn toy-btn-accent inline-flex min-h-[68px] w-full touch-none items-center justify-center gap-2 text-xl font-bold text-white"
      >
        <Zap className="h-6 w-6 fill-current" aria-hidden="true" />
        <span>폭풍 대시! (화면 터치로 이동)</span>
      </button>
    </div>
  );
}
