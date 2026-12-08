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
  HitFlashManager,
  RigidBodyWorld,
  setupToyEnvironment,
  SpringScalar,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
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
  collected: boolean;
}

interface CoasterPopup {
  id: number;
  text: string;
  isHit?: boolean;
}

const TOTAL_SEC = 55;
const RAINBOW = ['#FB7185', '#FB923C', '#FACC15', '#4ADE80', '#38BDF8', '#A78BFA'];

/**
 * S10 · 3D 무지개 코스터 점프 (Rainbow Coaster Jump)
 * - 구름 위 무지개 레일을 3D 카트를 탄 내 아바타가 고속 질주
 * - 화면 터치 점프(공중 2단 점프 지원!) + 끊어진 레일 도약 + 황금 별 고리 통과 시 Dynamic FOV & 부스터 불꽃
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

  const pushPopup = (text: string, isHit = false) => {
    const id = popupIdRef.current++;
    setPopups((prev) => [...prev.slice(-4), { id, text, isHit }]);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 800);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    startBgm('rocket', mutedRef.current);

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

    // 무지개 레일 세그먼트 & 공중 별 고리 생성
    const segments: RailSegment[] = [];
    const rings: StarRing[] = [];
    let nextZ = 4;
    let colorIdx = 0;
    let prevWasGap = false;

    const spawnSegment = (forceSafe = false) => {
      // 연속 갭(억까) 100% 방지! 이전이 갭이면 반드시 안전 레일 생성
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

      // 공중 황금 별 고리 배치
      if (Math.random() < 0.65) {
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

    for (let i = 0; i < 16; i += 1) {
      spawnSegment(i < 4);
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
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let ringsPassed = 0;
    let isFever = false;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;
    const scaleSpring = new SpringScalar(1, 300, 15);

    const executeJump = (isFirst: boolean) => {
      jumpsUsed = isFirst ? 1 : 2;
      coyoteTimer = 0;
      jumpBufferTimer = 0;
      cartVy = isFirst ? 13.0 : 11.8;
      scaleSpring.impulse(2.4);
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
        // 착지 직전 미리 누른 점프를 160ms 버퍼에 저장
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
          summary: `별 고리 ${ringsPassed}개 통과! · ${currentScore}점`,
        });
        return;
      }

      if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
      if (invulnSec > 0) invulnSec = Math.max(0, invulnSec - dt);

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
        spawnSegment(false);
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

      // Dynamic FOV 부스터 속도감 연출 (52° -> 62°)
      const targetFov = boostTimer > 0 ? 62 : isFever ? 57 : 52;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
        camera.updateProjectionMatrix();
      }

      if (cartY < -2.2) {
        // 구름 아래로 낙하 → 하트 -1 & 안전 복귀
        cartY = 2.4;
        cartVy = 4;
        jumpsUsed = 0;
        if (invulnSec <= 0) {
          currentHearts -= 1;
          currentCombo = 0;
          isFever = false;
          setFever(false);
          setCombo(0);
          setHearts(currentHearts);
          setBgmTempoMultiplier(1.0);
          invulnSec = 1.4;
          cinemachine.addTrauma(0.75);
          pushPopup('앗! 구름 점프!', true);
          playHitSfx(mutedRef.current);
          if (currentHearts <= 0 && !finishedRef.current) {
            finishedRef.current = true;
            setBgmTempoMultiplier(1.0);
            stopBgm();
            playGameOverSfx(mutedRef.current);
            window.setTimeout(() => {
              onFinishRef.current({
                score: currentScore,
                summary: `별 고리 ${ringsPassed}개 통과! · ${currentScore}점`,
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

      cartGroup.position.y = cartY;
      cartGroup.scale.setScalar(Math.max(0.6, scaleSpring.step(dt)));
      cartGroup.visible = invulnSec > 0 ? Math.floor(invulnSec * 16) % 2 === 0 : true;
      boosterFlame.scale.set(
        boostTimer > 0 ? 1.5 : 1,
        (boostTimer > 0 ? 1.9 : 0.85) + Math.sin(t * 36) * 0.3,
        boostTimer > 0 ? 1.5 : 1,
      );

      // 별 고리 통과 판정
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const r = rings[i];
        r.mesh.position.z += speed * dt;
        r.mesh.rotation.z += dt * 3.5;
        if (
          !r.collected &&
          Math.abs(r.mesh.position.z) < 0.95 &&
          Math.abs(r.y - (cartY + 1.0)) < 1.35
        ) {
          r.collected = true;
          ringsPassed += 1;
          currentCombo += 1;
          boostTimer = 1.6;
          setCombo(currentCombo);
          if (currentCombo >= 5 && !isFever) {
            isFever = true;
            setFever(true);
            setBgmTempoMultiplier(1.15);
          }
          const gained = 25 * (isFever ? 2 : 1);
          currentScore += gained;
          setScore(currentScore);
          hitFlash.trigger(cartGroup, 0.08);
          scaleSpring.impulse(1.8);
          cinemachine.addTrauma(0.32);
          particles.spawnBurst(
            new THREE.Vector3(0, r.y, 0),
            ['#FACC15', '#38BDF8', '#F472B6', '#FFFFFF'],
            20,
          );
          pushPopup(isFever ? `FEVER BOOST! +${gained}` : `BOOST! +${gained}`);
          playCollectSfx(currentCombo, mutedRef.current);
          scene.remove(r.mesh);
          rings.splice(i, 1);
          continue;
        }
        if (r.mesh.position.z > 8) {
          scene.remove(r.mesh);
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
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap ${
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
