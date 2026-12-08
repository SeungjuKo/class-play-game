import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getStudentEquipment } from '../../domain/shopCatalog';
import type { RoomState } from '../../domain/types';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
  type Avatar3DRig,
} from '../avatar3d/avatarBuilder';
import { ConfettiBurst } from '../ConfettiBurst';
import { NeonNameTag, StudentAvatar } from '../StudentAvatar';

interface RocketStageProps {
  state: RoomState;
}

interface FlameParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

/**
 * 01 우주 로켓 협동 탐험 — 진짜 60fps Three.js 3D 우주 비행 시뮬레이터
 * - 3D 원뿔 노즈콘 + 4개 날개 + 엔진 노즐 + 우리반 3명 3D 풀바디 아바타 탑승
 * - 수십 개의 3D 별·유성·토성(고리)·달 기지가 고도에 따라 실시간 스크롤
 * - 엔진 하단 실시간 3D 불꽃 파티클 + 부스터 시 카메라 진동·3D 충격파 링·불꽃 2.5배 폭증·만세 점프
 */
export function RocketStage({ state }: RocketStageProps) {
  const { rocket } = state.gameState;
  const progressRatio = Math.min(
    1,
    Math.max(0, rocket.altitude / Math.max(1, rocket.targetAltitude)),
  );
  const progressPercent = Math.round(progressRatio * 100);
  const reachedMoon = progressPercent >= 100;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [floatingLabel, setFloatingLabel] = useState<{
    key: number;
    text: string;
    isSuper: boolean;
  } | null>(null);

  const prevAltitudeRef = useRef<number>(rocket.altitude);
  const prevBoostCountRef = useRef<number>(rocket.boostCount);

  // 3D 루프로 전달하는 실시간 상태 ref
  const liveRef = useRef({
    progressRatio,
    boostPulse: 0,
    superPulse: 0,
    reachedMoon,
  });
  liveRef.current.progressRatio = progressRatio;
  liveRef.current.reachedMoon = reachedMoon;

  useEffect(() => {
    const delta = rocket.altitude - prevAltitudeRef.current;
    const boostIncreased = rocket.boostCount > prevBoostCountRef.current;
    prevAltitudeRef.current = rocket.altitude;
    prevBoostCountRef.current = rocket.boostCount;

    if (delta <= 0 && !boostIncreased) return;

    const nowKey = Date.now();
    liveRef.current.boostPulse = 1.4;
    if (boostIncreased || rocket.lastSuperBoost) {
      liveRef.current.superPulse = 1.8;
      setBurstKey((k) => k + 1);
      setFloatingLabel({
        key: nowKey,
        text: `SUPER BOOST! +${delta} km`,
        isSuper: true,
      });
    } else {
      setFloatingLabel({
        key: nowKey,
        text: `+${delta} km 상승!`,
        isSuper: false,
      });
    }

    const timer = window.setTimeout(() => {
      setFloatingLabel((cur) => (cur?.key === nowKey ? null : cur));
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [rocket.altitude, rocket.boostCount, rocket.lastSuperBoost]);

  const studentsKey = state.students
    .map(
      (s) =>
        `${s.id}:${s.photoDataUrl ? s.photoDataUrl.length : 0}:${s.shirtColor}:${JSON.stringify(
          s.equipment ?? {},
        )}`,
    )
    .join('|');

  const studentsRef = useRef(state.students);
  studentsRef.current = state.students;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    setWebglError(false);
    let rafId = 0;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B132B');
    scene.fog = new THREE.Fog('#0B132B', 18, 46);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    const baseCamPos = new THREE.Vector3(0, 1.3, 9.6);
    camera.position.copy(baseCamPos);
    camera.lookAt(0, 0.6, 0);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 조명
    scene.add(new THREE.AmbientLight('#DBEAFE', 0.95));
    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.35);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);

    const engineLight = new THREE.PointLight('#F97316', 2.4, 10);
    engineLight.position.set(0, -2.6, 1.2);
    scene.add(engineLight);

    // 1) 배경 3D 별 90개
    const stars: Array<{ mesh: THREE.Mesh; speed: number }> = [];
    const starGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const starColors = ['#FFFFFF', '#FEF08A', '#BAE6FD', '#FDE68A'];
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: starColors[i % starColors.length],
      });
      const m = new THREE.Mesh(starGeo, mat);
      m.position.set(
        (Math.random() - 0.5) * 24,
        (Math.random() - 0.5) * 20,
        -4 - Math.random() * 18,
      );
      const sc = 0.5 + Math.random() * 1.4;
      m.scale.setScalar(sc);
      scene.add(m);
      stars.push({ mesh: m, speed: 1.8 + Math.random() * 4.2 });
    }

    // 유성 3개
    const meteors: Array<{ mesh: THREE.Mesh; speed: number }> = [];
    const meteorGeo = new THREE.CylinderGeometry(0.02, 0.06, 1.8, 6);
    const meteorMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(meteorGeo, meteorMat);
      m.rotation.z = 0.45;
      m.position.set(-8 + i * 7, 9 + i * 4, -7 - i * 2);
      scene.add(m);
      meteors.push({ mesh: m, speed: 7 + i * 2.2 });
    }

    // 2) 3D 토성 (좌측 원경)
    const saturnGroup = new THREE.Group();
    const saturnPlanet = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 22, 18),
      makeStandardMat('#F59E0B', { roughness: 0.65 }),
    );
    const saturnRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.22, 8, 36),
      makeStandardMat('#FDE68A', { roughness: 0.5, transparent: true, opacity: 0.85 }),
    );
    saturnRing.rotation.x = Math.PI * 0.42;
    saturnRing.scale.set(1, 1, 0.28);
    saturnGroup.add(saturnPlanet, saturnRing);
    saturnGroup.position.set(-6.2, 3.2, -9.5);
    scene.add(saturnGroup);

    // 3) 3D 달 기지 (고도가 올라갈수록 상단에서 내려와 가까워짐)
    const moonGroup = new THREE.Group();
    const moonSphere = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 24, 20),
      makeStandardMat('#E2E8F0', { roughness: 0.85 }),
    );
    moonGroup.add(moonSphere);
    // 크레이터 3개
    const craterMat = makeStandardMat('#94A3B8', { roughness: 0.9 });
    const craterCoords = [
      [-0.7, 0.4, 2.02, 0.42],
      [0.8, -0.5, 1.98, 0.35],
      [0.2, 0.9, 1.92, 0.28],
    ];
    for (const [cx, cy, cz, cr] of craterCoords) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(cr, cr * 0.85, 0.14, 14), craterMat);
      c.rotation.x = Math.PI / 2;
      c.position.set(cx, cy, cz);
      moonGroup.add(c);
    }
    // 달 기지 깃발
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8),
      makeStandardMat('#F8FAFC', { roughness: 0.4 }),
    );
    pole.position.set(0, 2.7, 0);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.5, 0.06),
      makeStandardMat('#D94826', { roughness: 0.5 }),
    );
    flag.position.set(0.45, 3.05, 0);
    moonGroup.add(pole, flag);
    moonGroup.position.set(5.2, 7.5, -7.5);
    scene.add(moonGroup);

    // 4) 중앙 3D 우주선 + 우리반 3명 3D 풀바디 아바타 탑승!
    const rocketGroup = new THREE.Group();
    scene.add(rocketGroup);

    // 몸체 원통
    const bodyMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.75, 3.5, 24),
      makeStandardMat('#F8FAFC', { roughness: 0.32, metalness: 0.12 }),
    );
    bodyMesh.position.set(0, 0.1, -0.45);
    rocketGroup.add(bodyMesh);

    // 빨간 띠 장식
    const stripeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.62, 1.66, 0.45, 24),
      makeStandardMat('#D94826', { roughness: 0.4 }),
    );
    stripeMesh.position.set(0, 1.45, -0.45);
    rocketGroup.add(stripeMesh);

    // 뾰족한 빨간 원뿔 노즈콘
    const noseMesh = new THREE.Mesh(
      new THREE.ConeGeometry(1.58, 2.0, 24),
      makeStandardMat('#D94826', { roughness: 0.35 }),
    );
    noseMesh.position.set(0, 2.85, -0.45);
    rocketGroup.add(noseMesh);

    // 4개 날개 (좌/우/전후 대칭)
    const finMat = makeStandardMat('#D94826', { roughness: 0.42 });
    const finPositions: Array<[number, number, number, number]> = [
      [-1.95, -1.15, -0.45, 0.22],
      [1.95, -1.15, -0.45, -0.22],
    ];
    for (const [fx, fy, fz, rz] of finPositions) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.55, 0.22), finMat);
      fin.position.set(fx, fy, fz);
      fin.rotation.z = rz;
      rocketGroup.add(fin);
    }

    // 하단 엔진 노즐 3개
    const nozzleMat = makeStandardMat('#334155', { roughness: 0.45, metalness: 0.5 });
    for (const nx of [-0.95, 0, 0.95]) {
      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.48, 0.65, 14),
        nozzleMat,
      );
      nozzle.position.set(nx, -1.9, -0.35);
      rocketGroup.add(nozzle);
    }

    // 앞쪽 탑승 전망 데크 (3명 캐릭터가 선명하게 보이도록!)
    const deckFloor = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.28, 1.5),
      makeStandardMat('#FACC15', { roughness: 0.4 }),
    );
    deckFloor.position.set(0, -0.75, 1.05);
    rocketGroup.add(deckFloor);

    const deckGlass = new THREE.Mesh(
      new THREE.BoxGeometry(4.48, 0.72, 0.08),
      makeStandardMat('#7DD3FC', { roughness: 0.15, transparent: true, opacity: 0.42 }),
    );
    deckGlass.position.set(0, -0.25, 1.8);
    rocketGroup.add(deckGlass);

    // 우리반 3명 3D 풀바디 아바타 탑승
    const rigs: Avatar3DRig[] = [];
    const seatXs = [-1.4, 0, 1.4];
    const currentStudents = studentsRef.current;
    currentStudents.forEach((student, idx) => {
      const rig = build3DAvatarRig({
        student,
        equipment: getStudentEquipment(student),
      });
      rig.root.scale.setScalar(0.76);
      rig.root.position.set(seatXs[idx] ?? 0, -0.62, 1.05);
      rocketGroup.add(rig.root);
      rigs.push(rig);
    });

    // 5) 실시간 3D 불꽃 파티클 풀 (42개)
    const flames: FlameParticle[] = [];
    const flameGeo = new THREE.SphereGeometry(0.28, 8, 8);
    const flameColors = ['#FACC15', '#FB923C', '#EF4444', '#FEF08A'];
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: flameColors[i % flameColors.length],
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(flameGeo, mat);
      rocketGroup.add(mesh);
      flames.push({
        mesh,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -(3.2 + Math.random() * 2.5),
        vz: (Math.random() - 0.5) * 0.4,
        life: Math.random() * 0.5,
        maxLife: 0.35 + Math.random() * 0.25,
      });
    }

    // 6) 부스터 3D 충격파 링
    const shockRings: ShockRing[] = [];
    const spawnShockRing = () => {
      const mat = new THREE.MeshBasicMaterial({
        color: '#FACC15',
        transparent: true,
        opacity: 0.95,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.1, 10, 32), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, -1.9, -0.2);
      rocketGroup.add(ring);
      shockRings.push({ mesh: ring, life: 0, maxLife: 0.65 });
    };

    let prevSuperActive = false;
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const t = now / 1000;

      const live = liveRef.current;
      if (live.boostPulse > 0) live.boostPulse = Math.max(0, live.boostPulse - dt);
      if (live.superPulse > 0) live.superPulse = Math.max(0, live.superPulse - dt);

      const isBoosting = live.boostPulse > 0;
      const isSuper = live.superPulse > 0;

      if (isSuper && !prevSuperActive) {
        spawnShockRing();
      }
      prevSuperActive = isSuper;

      const speedMul = isSuper ? 4.2 : isBoosting ? 2.6 : 1.0;

      // 별 스크롤
      for (const s of stars) {
        s.mesh.position.y -= s.speed * speedMul * dt;
        if (s.mesh.position.y < -10) {
          s.mesh.position.y = 10;
          s.mesh.position.x = (Math.random() - 0.5) * 24;
        }
      }

      // 유성
      for (const m of meteors) {
        m.mesh.position.y -= m.speed * speedMul * dt;
        m.mesh.position.x -= m.speed * 0.45 * dt;
        if (m.mesh.position.y < -11) {
          m.mesh.position.y = 11 + Math.random() * 5;
          m.mesh.position.x = -2 + Math.random() * 14;
        }
      }

      // 토성 천천히 회전 + 고도 반응
      saturnGroup.rotation.y = t * 0.25;
      saturnGroup.position.y = 3.2 - live.progressRatio * 3.8 + Math.sin(t * 0.7) * 0.2;

      // 달 기지가 고도에 따라 가까워짐
      const targetMoonY = 7.6 - live.progressRatio * 5.2;
      const targetMoonZ = -8.5 + live.progressRatio * 3.8;
      moonGroup.position.y += (targetMoonY - moonGroup.position.y) * Math.min(1, dt * 3);
      moonGroup.position.z += (targetMoonZ - moonGroup.position.z) * Math.min(1, dt * 3);
      moonGroup.rotation.y = Math.sin(t * 0.4) * 0.25;

      // 우주선 부유 + 고도 상승
      const hoverY = -0.35 + live.progressRatio * 0.9 + Math.sin(t * 2.6) * 0.16;
      rocketGroup.position.y += (hoverY - rocketGroup.position.y) * Math.min(1, dt * 4);
      rocketGroup.rotation.z = Math.sin(t * 1.9) * (isBoosting ? 0.07 : 0.035);
      rocketGroup.rotation.y = Math.sin(t * 1.1) * 0.08;

      // 탑승 3명 3D 캐릭터 애니메이션
      rigs.forEach((rig, idx) => {
        const phase = t * 5 + idx * 1.4;
        if (isBoosting || live.reachedMoon) {
          rig.root.position.y = -0.62 + Math.abs(Math.sin(t * 11 + idx)) * 0.32;
          rig.rightArmPivot.rotation.z = -2.45 + Math.sin(t * 14 + idx) * 0.25;
          rig.leftArmPivot.rotation.z = 2.45 - Math.sin(t * 14 + idx) * 0.25;
        } else {
          rig.root.position.y = -0.62 + Math.sin(phase * 0.6) * 0.04;
          rig.rightArmPivot.rotation.z = -0.4 + Math.sin(phase) * 0.22;
          rig.leftArmPivot.rotation.z = 0.4 - Math.sin(phase) * 0.22;
        }
        rig.headGroup.rotation.y = Math.sin(t * 1.8 + idx) * 0.18;
      });

      // 3D 불꽃 파티클 업데이트
      const flameBoost = isSuper ? 2.5 : isBoosting ? 1.8 : 1.0;
      engineLight.intensity = 2.2 * flameBoost;
      for (const fp of flames) {
        fp.life += dt;
        if (fp.life >= fp.maxLife) {
          fp.life = 0;
          const nozzleX = [-0.95, 0, 0.95][Math.floor(Math.random() * 3)];
          fp.mesh.position.set(
            nozzleX + (Math.random() - 0.5) * 0.35,
            -2.2,
            -0.35 + (Math.random() - 0.5) * 0.3,
          );
          fp.vx = (Math.random() - 0.5) * 0.8 * flameBoost;
          fp.vy = -(3.4 + Math.random() * 2.6) * flameBoost;
          fp.vz = (Math.random() - 0.5) * 0.5;
        } else {
          fp.mesh.position.x += fp.vx * dt;
          fp.mesh.position.y += fp.vy * dt;
          fp.mesh.position.z += fp.vz * dt;
        }
        const p = fp.life / fp.maxLife;
        const sc = Math.max(0.1, (1 - p) * (0.9 + 0.55 * flameBoost));
        fp.mesh.scale.setScalar(sc);
        (fp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 * (1 - p));
      }

      // 3D 충격파 링 업데이트
      for (let i = shockRings.length - 1; i >= 0; i--) {
        const sr = shockRings[i];
        sr.life += dt;
        const p = sr.life / sr.maxLife;
        sr.mesh.scale.setScalar(1 + p * 3.2);
        sr.mesh.position.y -= dt * 2.5;
        (sr.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 * (1 - p));
        if (sr.life >= sr.maxLife) {
          rocketGroup.remove(sr.mesh);
          sr.mesh.geometry.dispose();
          (sr.mesh.material as THREE.Material).dispose();
          shockRings.splice(i, 1);
        }
      }

      // 카메라 진동 (부스터 시)
      if (isBoosting) {
        const mag = isSuper ? 0.22 : 0.11;
        camera.position.set(
          baseCamPos.x + (Math.random() - 0.5) * mag,
          baseCamPos.y + (Math.random() - 0.5) * mag,
          baseCamPos.z + (isSuper ? -0.35 : 0),
        );
      } else {
        camera.position.lerp(baseCamPos, Math.min(1, dt * 6));
      }
      camera.lookAt(0, 0.45, 0);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      for (const r of rigs) {
        r.cancelFaceLoad();
      }
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [studentsKey]);

  return (
    <div className="relative flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 상태 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-xs font-semibold tabular-nums text-[var(--muted)]">
            01 · 3D
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            우주 로켓 협동 탐험
          </h3>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-[var(--muted)]">
            현재 고도{' '}
            <strong className="font-extrabold tabular-nums text-[var(--text)]">
              {rocket.altitude}
            </strong>
            <span className="tabular-nums text-[var(--muted)]">
              {' '}
              / {rocket.targetAltitude} km
            </span>
          </span>
          {rocket.boostCount > 0 && (
            <span className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[var(--accent)]">
              부스터 {rocket.boostCount}회
            </span>
          )}
        </div>
      </div>

      {/* 3D 우주 비행 뷰포트 */}
      <div className="relative h-[340px] w-full overflow-hidden rounded border-2 border-[#18181B] bg-[#0B132B] sm:h-[400px]">
        {webglError ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-white">
            <p className="text-sm font-extrabold">달 기지까지 {progressPercent}% 비행 중!</p>
            <div className="flex items-center gap-4">
              {state.students.map((s) => (
                <StudentAvatar key={s.id} student={s} size={64} />
              ))}
            </div>
          </div>
        ) : (
          <div ref={containerRef} className="h-full w-full" />
        )}

        {/* 고도 프로그레스 HUD 오버레이 */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="rounded border border-white/25 bg-[#0B132B]/85 px-2.5 py-1 text-xs font-extrabold tabular-nums text-white">
            달 기지 도착률 {progressPercent}%
          </span>
          {reachedMoon && (
            <span className="rounded border border-[#18181B] bg-[#FACC15] px-2.5 py-1 text-xs font-extrabold text-[#18181B]">
              달 기지 착륙 성공!
            </span>
          )}
        </div>

        {/* 부스터 플로팅 라벨 */}
        {floatingLabel && (
          <div
            key={floatingLabel.key}
            className={`pointer-events-none absolute left-1/2 top-1/4 -translate-x-1/2 rounded border-2 px-4 py-1.5 text-sm font-extrabold sm:text-base ${
              floatingLabel.isSuper
                ? 'border-[#18181B] bg-[#FACC15] text-[#18181B]'
                : 'border-white bg-[var(--accent)] text-white'
            }`}
          >
            {floatingLabel.text}
          </div>
        )}

        {/* 하단 고도 진행 바 */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3">
          <div className="h-2.5 w-full overflow-hidden rounded border border-white/30 bg-[#0B132B]/80">
            <div
              className="h-full bg-[#FACC15] transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 하단 탑승 승무원 이름표 바 */}
      <div className="grid grid-cols-3 gap-2">
        {state.students.map((student) => (
          <div
            key={student.id}
            className="flex items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-2"
          >
            <NeonNameTag student={student} size="sm" />
          </div>
        ))}
      </div>
    </div>
  );
}
