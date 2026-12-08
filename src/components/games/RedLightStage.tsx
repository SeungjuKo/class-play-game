import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getStudentEquipment } from '../../domain/shopCatalog';
import type { RoomState, StudentId } from '../../domain/types';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
  type Avatar3DRig,
} from '../avatar3d/avatarBuilder';
import { ConfettiBurst } from '../ConfettiBurst';
import { NeonNameTag, StudentAvatar } from '../StudentAvatar';

interface RedLightStageProps {
  state: RoomState;
}

function build3DTagDoll(): { root: THREE.Group; scanBeam: THREE.Mesh } {
  const root = new THREE.Group();

  // 주황 원뿔 치마
  const skirt = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 1.9, 18),
    makeStandardMat('#EA580C', { roughness: 0.5 }),
  );
  skirt.position.y = 0.95;
  skirt.castShadow = true;
  root.add(skirt);

  // 노란 상의
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.62, 0.9, 14),
    makeStandardMat('#FACC15', { roughness: 0.48 }),
  );
  torso.position.y = 2.15;
  torso.castShadow = true;
  root.add(torso);

  // 큰 머리
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 18, 16),
    makeStandardMat('#FDE2C8', { roughness: 0.55 }),
  );
  head.position.y = 3.1;
  head.castShadow = true;
  root.add(head);

  // 검은 단발 + 양갈래 묶음
  const hairMat = makeStandardMat('#18181B', { roughness: 0.65 });
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.71, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairTop.position.y = 3.16;
  root.add(hairTop);

  const pigL = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), hairMat);
  pigL.position.set(-0.78, 3.05, -0.05);
  const pigR = pigL.clone();
  pigR.position.x = 0.78;
  root.add(pigL, pigR);

  // 큰 눈 (+Z 방향이 인형 정면)
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#18181B' });
  for (const ex of [-0.24, 0.24]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), whiteMat);
    eyeW.position.set(ex, 3.14, 0.6);
    const eyeP = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), pupilMat);
    eyeP.position.set(ex, 3.14, 0.71);
    root.add(eyeW, eyeP);
  }

  // 빨간 반투명 3D 스캔 부채꼴 빔 (+Z 정면으로 발사)
  const beamGeo = new THREE.ConeGeometry(3.8, 10.5, 20, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 5.25);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#EF4444',
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const scanBeam = new THREE.Mesh(beamGeo, beamMat);
  scanBeam.position.set(0, 2.5, 0.5);
  scanBeam.scale.set(1, 0.28, 1);
  scanBeam.visible = false;
  root.add(scanBeam);

  return { root, scanBeam };
}

/**
 * A7 무궁화 꽃이 피었습니다 — 진짜 60fps Three.js 3D 운동장 트랙
 * - 3개 레인 3D 트랙 + 결승선 + 거대한 3D 술래 인형
 * - 초록불(뒷모습) ↔ 빨간불(180° 휙! 회전 + 빨간 반투명 3D 스캔 부채꼴 빔)
 * - 우리반 3명 3D 풀바디 아바타 전진 + 얼음 시 파란 반투명 3D 얼음 큐브에 갇혀 덜덜 떨기
 */
export function RedLightStage({ state }: RedLightStageProps) {
  const { redLight } = state.gameState.arcade;
  const isRed = redLight.light === 'red';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);

  const lastEventIdRef = useRef<number>(0);
  useEffect(() => {
    const evt = redLight.lastEvent;
    if (!evt || evt.id === lastEventIdRef.current) return;
    lastEventIdRef.current = evt.id;
    if (evt.highlight) {
      setBurstKey((k) => k + 1);
    }
  }, [redLight.lastEvent]);

  const liveRef = useRef({
    light: redLight.light,
    progress: redLight.progress,
    frozen: redLight.frozen,
  });
  liveRef.current = {
    light: redLight.light,
    progress: redLight.progress,
    frozen: redLight.frozen,
  };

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
    scene.background = new THREE.Color('#E3F4E7');
    scene.fog = new THREE.Fog('#E3F4E7', 18, 42);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 90);
    camera.position.set(-0.2, 6.2, 10.2);
    camera.lookAt(0.4, 0.9, 0);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 조명
    scene.add(new THREE.AmbientLight('#FFFBEB', 0.95));
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.2);
    sun.position.set(5, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    // 운동장 잔디 + 3레인 모래 트랙
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 18),
      makeStandardMat('#86C67C', { roughness: 0.9 }),
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.04;
    grass.receiveShadow = true;
    scene.add(grass);

    const track = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.12, 6.6),
      makeStandardMat('#E6C99E', { roughness: 0.85 }),
    );
    track.position.set(-0.2, -0.02, 0);
    track.receiveShadow = true;
    scene.add(track);

    // 레인 구분 흰 선 2개 + 결승선
    const lineMat = makeStandardMat('#FFFFFF', { roughness: 0.7 });
    for (const lz of [-1.1, 1.1]) {
      const laneLine = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.03, 0.08), lineMat);
      laneLine.position.set(-0.4, 0.05, lz);
      scene.add(laneLine);
    }

    const finishLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.04, 6.4),
      makeStandardMat('#D94826', { roughness: 0.5 }),
    );
    finishLine.position.set(4.1, 0.05, 0);
    scene.add(finishLine);

    // 거대한 3D 술래 인형 (결승선 우측 뒤)
    const doll = build3DTagDoll();
    doll.root.position.set(5.45, 0, 0);
    doll.root.rotation.y = Math.PI / 2; // 초록불 기본: 뒤돌아봄(+X)
    scene.add(doll.root);

    // 우리반 3명 3D 풀바디 아바타 + 파란 반투명 3D 얼음 큐브
    interface TrackRunner {
      id: StudentId;
      laneZ: number;
      rig: Avatar3DRig;
      iceCube: THREE.Mesh;
      x: number;
    }
    const runners: TrackRunner[] = [];
    const laneZs = [-2.15, 0, 2.15];
    const currentStudents = studentsRef.current;

    currentStudents.forEach((student, idx) => {
      const lz = laneZs[idx] ?? 0;
      const rig = build3DAvatarRig({
        student,
        equipment: getStudentEquipment(student),
      });
      rig.root.scale.setScalar(0.8);
      rig.root.position.set(-5.0, 0.05, lz);
      rig.root.rotation.y = Math.PI / 2; // 오른쪽(+X) 방향 전진
      scene.add(rig.root);

      const iceCube = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 2.1, 1.45),
        makeStandardMat('#38BDF8', {
          roughness: 0.15,
          metalness: 0.1,
          transparent: true,
          opacity: 0.46,
        }),
      );
      iceCube.position.set(-5.0, 1.08, lz);
      iceCube.visible = false;
      scene.add(iceCube);

      runners.push({ id: student.id, laneZ: lz, rig, iceCube, x: -5.0 });
    });

    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const t = now / 1000;

      const live = liveRef.current;
      const redActive = live.light === 'red';

      // 술래 인형 180° 회전 (초록불: +PI/2 뒤돌아봄, 빨간불: -PI/2 학생들 바라봄)
      const targetDollYaw = redActive ? -Math.PI / 2 : Math.PI / 2;
      doll.root.rotation.y += (targetDollYaw - doll.root.rotation.y) * Math.min(1, dt * 13);

      // 빨간불 스캔 부채꼴 빔
      doll.scanBeam.visible = redActive;
      if (redActive) {
        doll.scanBeam.rotation.y = Math.sin(t * 4.5) * 0.22;
      }

      // 3명 아바타 전진 / 얼음 덜덜 / 완주 만세
      runners.forEach((r, idx) => {
        const pct = Math.max(0, Math.min(100, live.progress[r.id] ?? 0));
        const isFrozen = Boolean(live.frozen[r.id]);
        const arrived = pct >= 100;

        const targetX = -5.0 + (pct / 100) * 9.0;
        const dx = targetX - r.x;
        r.x += dx * Math.min(1, dt * 7.5);

        const shiverX = isFrozen ? Math.sin(t * 42 + idx) * 0.06 : 0;
        const jumpY = arrived ? Math.abs(Math.sin(t * 9 + idx)) * 0.5 : 0;
        r.rig.root.position.set(r.x + shiverX, 0.05 + jumpY, r.laneZ);

        // 얼음 큐브 표시
        r.iceCube.visible = isFrozen;
        r.iceCube.position.set(r.x + shiverX, 1.08, r.laneZ);

        if (isFrozen) {
          r.rig.leftLegGroup.rotation.x = 0;
          r.rig.rightLegGroup.rotation.x = 0;
          r.rig.leftArmPivot.rotation.z = 0.85;
          r.rig.rightArmPivot.rotation.z = -0.85;
        } else if (arrived) {
          r.rig.root.rotation.y += (0 - r.rig.root.rotation.y) * Math.min(1, dt * 8);
          r.rig.leftArmPivot.rotation.z = 2.45;
          r.rig.rightArmPivot.rotation.z = -2.45;
          r.rig.leftLegGroup.rotation.x = 0;
          r.rig.rightLegGroup.rotation.x = 0;
        } else if (Math.abs(dx) > 0.03) {
          r.rig.root.rotation.y = Math.PI / 2;
          const swing = Math.sin(t * 17 + idx) * 0.82;
          r.rig.leftLegGroup.rotation.x = swing;
          r.rig.rightLegGroup.rotation.x = -swing;
          r.rig.leftArmPivot.rotation.x = -swing * 0.75;
          r.rig.rightArmPivot.rotation.x = swing * 0.75;
          r.rig.leftArmPivot.rotation.z = 0.22;
          r.rig.rightArmPivot.rotation.z = -0.22;
        } else {
          r.rig.root.rotation.y = Math.PI / 2;
          r.rig.leftLegGroup.rotation.x *= 0.85;
          r.rig.rightLegGroup.rotation.x *= 0.85;
          r.rig.leftArmPivot.rotation.x *= 0.85;
          r.rig.rightArmPivot.rotation.x *= 0.85;
        }
      });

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
      for (const r of runners) {
        r.rig.cancelFaceLoad();
      }
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [studentsKey]);

  return (
    <div className="relative flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 신호등 배너 */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded border-2 px-4 py-3 transition-colors ${
          isRed
            ? 'animate-action-pulse border-[var(--accent)] bg-[var(--accent)] text-white'
            : 'border-[#16A34A] bg-[#DCFCE7] text-[#18181B]'
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#18181B] ${
              isRed ? 'bg-white' : 'bg-[#16A34A]'
            }`}
            aria-hidden="true"
          >
            <span
              className={`h-4 w-4 rounded-full ${
                isRed ? 'bg-[var(--accent)]' : 'bg-white'
              }`}
            />
          </span>
          <div>
            <p className="game-text-3d-sm font-jua text-lg tracking-tight text-white sm:text-2xl">
              {isRed ? '빨간불 — 멈춰요! 움직이면 얼음!' : '초록불 — 앞으로 달려요!'}
            </p>
            {redLight.lastEvent && (
              <p className="animate-pop-in text-xs font-bold opacity-95">{redLight.lastEvent.text}</p>
            )}
          </div>
        </div>

        <span className="font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-3.5 py-1 text-lg text-white">
          전환까지 {redLight.switchInSec}초
        </span>
      </div>

      {/* 3D 무궁화 트랙 뷰포트 */}
      <div className="relative h-[340px] w-full overflow-hidden rounded-[20px] border-[3px] border-[#1e293b] bg-[#E3F4E7] sm:h-[400px]">
        {webglError ? (
          <div className="flex h-full items-center justify-around p-4">
            {state.students.map((s) => (
              <StudentAvatar key={s.id} student={s} size={72} />
            ))}
          </div>
        ) : (
          <div ref={containerRef} className="h-full w-full" />
        )}
      </div>

      {/* 하단 3명 진행률 / 얼음 상태 바 */}
      <div className="grid grid-cols-3 gap-2">
        {state.students.map((student) => {
          const pct = Math.max(0, Math.min(100, redLight.progress[student.id] ?? 0));
          const isFrozen = Boolean(redLight.frozen[student.id]);
          const arrived = pct >= 100;
          return (
            <div
              key={student.id}
              className={`flex flex-col items-center justify-center gap-1 rounded border px-2 py-2 text-center ${
                isFrozen
                  ? 'border-[#2563EB] bg-[#DBEAFE]'
                  : arrived
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <NeonNameTag student={student} size="sm" />
              <span
                className={`text-xs font-extrabold tabular-nums ${
                  isFrozen
                    ? 'text-[#2563EB]'
                    : arrived
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--muted)]'
                }`}
              >
                {isFrozen ? '얼음! 퀴즈 푸는 중' : arrived ? '결승선 도착!' : `${pct}% 전진`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
