import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Star } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
  playFeverStingerSfx,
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
  HitFlashManager,
  RigidBodyWorld,
  setupToyEnvironment,
  SpringScalar,
  ToyParticleSystem,
  triggerHaptic,
} from '../gameEngine/toyEngine3d';
import { SoloFeverBar } from './SoloFeverBar';
import { getDifficultyTuning, type SoloGameProps } from './SoloRunner3D';
import {
  TouchGuideOverlay,
  useTouchFeedback,
  type FloatingJoystickState,
} from './TouchGuideOverlay';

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

interface PowerOrb {
  mesh: THREE.Group;
  x: number;
  z: number;
  collected: boolean;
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
export function SoloBumper3D({
  student,
  muted,
  difficulty = 'normal',
  onFinish,
}: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [started, setStarted] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [openingHook, setOpeningHook] = useState(true);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<BumperPopup[]>([]);
  const [joystickUi, setJoystickUi] = useState<FloatingJoystickState>({
    active: false,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
  });
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(started);
  const spawnRippleRef = useRef(spawnRipple);
  spawnRippleRef.current = spawnRipple;

  const timersRef = useRef(createManagedTimerBag());
  const startedRef = useRef(false);
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const joystickDirRef = useRef<{ x: number; z: number } | null>(null);
  const joystickOriginRef = useRef<{ active: boolean; x: number; y: number; dragged: boolean }>({
    active: false,
    x: 0,
    y: 0,
    dragged: false,
  });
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
    timersRef.current.setTimeout(() => {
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

    const timers = createManagedTimerBag();
    timersRef.current = timers;
    finishedRef.current = false;
    setOpeningHook(true);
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
      topColor: '#38BDF8',
      midColor: '#A5F3FC',
      horizonColor: '#FEF08A',
      fogColor: '#E0F2FE',
      fogDensity: 0.016,
    });

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 80);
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

    // 오프닝 황금 훅(0~4.8초): 시작 직후 경기장 중앙 부근에 보너스 스타/파워 오브 3개 즉시 배치!
    const powerOrbs: PowerOrb[] = [];
    let orbRespawnTimer = 8.5;

    const spawnPowerOrbAt = (ox: number, oz: number) => {
      const orbGroup = new THREE.Group();
      const starCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42),
        makeStandardMat('#FACC15', {
          roughness: 0.18,
          metalness: 0.4,
          emissive: '#F59E0B',
          emissiveIntensity: 0.55,
        }),
      );
      starCore.castShadow = true;
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.055, 8, 22),
        makeStandardMat('#38BDF8', {
          emissive: '#38BDF8',
          emissiveIntensity: 0.5,
          roughness: 0.2,
        }),
      );
      halo.rotation.x = Math.PI / 2;
      orbGroup.add(starCore, halo);
      orbGroup.position.set(ox, 0.72, oz);
      scene.add(orbGroup);
      powerOrbs.push({ mesh: orbGroup, x: ox, z: oz, collected: false });
    };

    const openingOrbCoords: Array<[number, number]> = [
      [0, -1.45],
      [-1.3, 0.9],
      [1.3, 0.9],
    ];
    for (const [ox, oz] of openingOrbCoords) {
      spawnPowerOrbAt(ox, oz);
    }

    // 플로팅 가상 조이스틱 (누른 자리에 생성되어 360° 이동, 손을 떼면 폭풍 대시 발동!)
    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      if (!startedRef.current) {
        beginPlayNow();
      }
      const rect = renderer.domElement.getBoundingClientRect();
      const ox = e.clientX - rect.left;
      const oy = e.clientY - rect.top;
      joystickOriginRef.current = { active: true, x: ox, y: oy, dragged: false };
      joystickDirRef.current = { x: 0, z: 0 };
      setJoystickUi({ active: true, originX: ox, originY: oy, currentX: ox, currentY: oy });
      spawnRippleRef.current(e.clientX, e.clientY, container);
    };
    const onPointerMove = (e: PointerEvent) => {
      const origin = joystickOriginRef.current;
      if (!origin.active) return;
      e.preventDefault();
      const rect = renderer.domElement.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const dx = cx - origin.x;
      const dy = cy - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        origin.dragged = true;
        joystickDirRef.current = { x: dx / dist, z: dy / dist };
      } else {
        joystickDirRef.current = { x: 0, z: 0 };
      }
      setJoystickUi({
        active: true,
        originX: origin.x,
        originY: origin.y,
        currentX: cx,
        currentY: cy,
      });
    };
    const onPointerUp = () => {
      const origin = joystickOriginRef.current;
      if (!origin.active) return;
      origin.active = false;
      joystickDirRef.current = null;
      setJoystickUi((prev) => ({ ...prev, active: false }));
      // 손을 떼는 순간 전방으로 폭풍 대시 발동!
      if (startedRef.current && dashCooldown <= 0) {
        dashQueueRef.current = true;
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    let currentScore = 0;
    let currentCombo = 0;
    let ringOuts = 0;
    let isFeverActive = false;
    let isOpeningHook = true;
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
        pushPopup('자이언트 피버 x2!', px, currentCombo);
        playFeverStingerSfx(mutedRef.current);
        triggerHaptic('fever');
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
        for (let oi = 0; oi < powerOrbs.length; oi += 1) {
          powerOrbs[oi].mesh.rotation.y = t * 2.8 + oi;
          powerOrbs[oi].mesh.position.y = 0.72 + Math.sin(t * 4.5 + oi) * 0.12;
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
      if (isOpeningHook && elapsedTotal >= 4.8) {
        isOpeningHook = false;
        setOpeningHook(false);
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
          summary: `젤리 봇 ${ringOuts}마리 장외 넉아웃! · ${currentScore}점`,
        });
        return;
      }

      // 방향 입력 (키보드 + 플로팅 조이스틱 360°)
      let dirX = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
      let dirZ = (keysRef.current.down ? 1 : 0) - (keysRef.current.up ? 1 : 0);
      if (dirX === 0 && dirZ === 0 && joystickDirRef.current) {
        dirX = joystickDirRef.current.x;
        dirZ = joystickDirRef.current.z;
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

      // 보너스 스타 / 파워 오브 회전·획득 & 주기적 보충
      orbRespawnTimer -= dt;
      if (orbRespawnTimer <= 0) {
        orbRespawnTimer = 8.5;
        if (powerOrbs.length < 2) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 1.2 + Math.random() * 1.4;
          spawnPowerOrbAt(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
      }

      for (let oi = powerOrbs.length - 1; oi >= 0; oi -= 1) {
        const orb = powerOrbs[oi];
        orb.mesh.rotation.y += dt * 3.4;
        orb.mesh.position.y = 0.72 + Math.sin(t * 5 + oi) * 0.12;
        if (!orb.collected && Math.hypot(orb.x - px, orb.z - pz) < 1.15) {
          orb.collected = true;
          currentCombo += 1;
          const gained = 25 * (isFeverActive ? 2 : 1);
          currentScore += gained;
          setScore(currentScore);
          setCombo(currentCombo);

          hitFlash.trigger(rig.root, 0.08);
          scaleSpring.impulse(2.1);
          cinemachine.addTrauma(0.26);
          particles.spawnBurst(
            new THREE.Vector3(orb.x, 0.75, orb.z),
            ['#FACC15', '#38BDF8', '#FFFFFF'],
            20,
          );
          pushPopup(
            currentCombo >= 3 ? `파워 x${currentCombo}! +${gained}` : `파워 스타! +${gained}`,
            orb.x,
            currentCombo,
          );
          playCollectSfx(currentCombo, mutedRef.current);
          triggerHaptic('collect');
          if (currentCombo >= 5) setFeverState(true);

          scene.remove(orb.mesh);
          disposeObject3D(orb.mesh);
          powerOrbs.splice(oi, 1);
        }
      }

      // 젤리 봇 AI + 플레이어 충돌 넉백 + 장외 RING OUT 판정!
      for (let i = bots.length - 1; i >= 0; i -= 1) {
        const b = bots[i];
        if (b.knockedOut) continue;

        // 중앙으로 조금씩 모이며 통통 뜀 (난이도에 따라 봇 속도 상승)
        const toCenterAngle = Math.atan2(-b.z, -b.x);
        const chaseSpd = (b.isKing ? 1.8 : 2.2) * tuning.speedMult;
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
          triggerHaptic('hit');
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
            b.isKing ? `킹 장외! +${gained}` : `장외 아웃! +${gained}`,
            b.x,
            currentCombo,
          );
          playCollectSfx(currentCombo, mutedRef.current);
          triggerHaptic('collect');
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

    const detachResize = attachResponsiveResize(container, camera, renderer);

    return () => {
      timers.clearAll();
      cancelAnimationFrame(rafId);
      rig.cancelFaceLoad();
      particles.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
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
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#A5F3FC] select-none transition-all ${
        fever ? 'fever-rainbow-frame' : ''
      }`}
    >
      {/* 상단 반투명 오버레이 HUD */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <SoloFeverBar
          combo={combo}
          feverActive={fever}
          openingHookActive={started && openingHook}
          rescueHint={false}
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

      {/* 풀스크린 3D 아레나 (플로팅 조이스틱 360° 이동 + 손 떼면 대시) */}
      <div
        ref={containerRef}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 범퍼 아레나 팡팡 — 꾹 눌러서 360도 이동, 손을 떼면 대시!"
      />

      {!started && (
        <button
          type="button"
          onClick={beginPlayNow}
          className="absolute inset-0 z-20 flex flex-col items-center justify-end gap-2 bg-gradient-to-t from-[#0F172A]/45 via-transparent to-transparent pb-8 text-center"
        >
          <span className="animate-pop-in font-hud game-text-3d text-3xl text-[#FACC15] sm:text-4xl">
            화면을 눌러 팡팡 밀어내기!
          </span>
          <span className="rounded-full border-2 border-[#1e293b] bg-white/95 px-4 py-1 text-xs font-bold text-[#1e293b]">
            꾹 눌러 조이스틱 이동 · 손을 떼면 폭풍 대시!
          </span>
        </button>
      )}

      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 z-20 -translate-x-1/2 whitespace-nowrap ${
            popup.comboLevel >= 5 ? 'text-2xl text-[#FACC15]' : 'text-xl text-white'
          }`}
          style={{ left: `${popup.xPct}%` }}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={started && showGuide}
        mode="joystick"
        label="꾹 눌러서 360° 이동! 떼면 대시!"
        ripples={ripples}
        joystick={joystickUi}
      />
    </div>
  );
}
