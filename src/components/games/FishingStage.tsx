import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getStudentEquipment } from '../../domain/shopCatalog';
import type { FishCatchRecord, RoomState, StudentId } from '../../domain/types';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
  type Avatar3DRig,
} from '../avatar3d/avatarBuilder';
import { ConfettiBurst } from '../ConfettiBurst';
import { NeonNameTag, StudentAvatar } from '../StudentAvatar';

interface FishingStageProps {
  state: RoomState;
}

interface SplashParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface JumpingFish {
  group: THREE.Group;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  life: number;
  maxLife: number;
}

function build3DFishMesh(kind: FishCatchRecord['fishKind']): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'boot') {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.22, 0.65, 10),
      makeStandardMat('#78716C', { roughness: 0.75 }),
    );
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.24, 0.56),
      makeStandardMat('#57534E', { roughness: 0.8 }),
    );
    foot.position.set(0, -0.25, 0.14);
    g.add(leg, foot);
    return g;
  }

  const isWhale = kind === 'whale';
  const isShark = kind === 'shark';
  const isOctopus = kind === 'octopus';

  if (isOctopus) {
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 12),
      makeStandardMat('#D94826', { roughness: 0.45 }),
    );
    head.position.y = 0.2;
    g.add(head);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tent = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.04, 0.55, 8),
        makeStandardMat('#EA580C', { roughness: 0.5 }),
      );
      tent.position.set(Math.cos(a) * 0.24, -0.18, Math.sin(a) * 0.24);
      tent.rotation.z = Math.cos(a) * 0.4;
      tent.rotation.x = Math.sin(a) * 0.4;
      g.add(tent);
    }
    return g;
  }

  const color = isWhale
    ? '#FACC15'
    : isShark
      ? '#60A5FA'
      : kind === 'goldfish'
        ? '#F59E0B'
        : '#10B981';
  const scale = isWhale ? 1.45 : isShark ? 1.2 : 0.9;

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 14, 12),
    makeStandardMat(color, { roughness: 0.32, metalness: isWhale ? 0.25 : 0.05 }),
  );
  body.scale.set(1.55, 0.9, 0.8);
  g.add(body);

  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.52, 4),
    makeStandardMat(isWhale ? '#FDE047' : '#D94826', { roughness: 0.4 }),
  );
  tail.rotation.z = -Math.PI / 2;
  tail.position.set(-0.72, 0, 0);
  g.add(tail);

  if (isShark) {
    const dorsal = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.46, 4),
      makeStandardMat('#2563EB', { roughness: 0.4 }),
    );
    dorsal.position.set(0.05, 0.45, 0);
    g.add(dorsal);
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: '#18181B' });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat);
  eyeL.position.set(0.38, 0.1, 0.26);
  const eyeR = eyeL.clone();
  eyeR.position.z = -0.26;
  g.add(eyeL, eyeR);

  g.scale.setScalar(scale);
  return g;
}

/**
 * 06 황금 바다 낚시왕 — 진짜 60fps Three.js 3D 출렁이는 바다 낚시
 * - 정점 파동이 실시간 출렁이는 3D 푸른 바다
 * - 3척의 3D 나무 통통배 + 우리반 3명 3D 풀바디 아바타 + 낚싯대/낚싯줄이 파도에 맞춰 흔들림
 * - lastCatch 갱신 시 낚싯대 휘어짐 + 3D 물고기/황금 고래 포물선 점프 + 3D 하얀 물보라 파티클 폭발
 */
export function FishingStage({ state }: FishingStageProps) {
  const { fishing } = state.gameState.arcade;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);

  const lastCatchIdRef = useRef<number>(0);
  const pendingCatchRef = useRef<FishCatchRecord | null>(null);

  useEffect(() => {
    const rec = fishing.lastCatch;
    if (!rec || rec.id === lastCatchIdRef.current) return;
    lastCatchIdRef.current = rec.id;
    pendingCatchRef.current = rec;

    if (
      rec.rarity === 'rare' ||
      rec.rarity === 'epic' ||
      rec.rarity === 'legendary'
    ) {
      setBurstKey((k) => k + 1);
    }
  }, [fishing.lastCatch]);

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
    scene.background = new THREE.Color('#CBEFFB');
    scene.fog = new THREE.Fog('#CBEFFB', 16, 42);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 90);
    camera.position.set(0, 4.4, 10.6);
    camera.lookAt(0, 0.7, 0.5);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 조명
    scene.add(new THREE.AmbientLight('#FFFBEB', 0.95));
    const sunLight = new THREE.DirectionalLight('#FFFFFF', 1.25);
    sunLight.position.set(7, 13, 6);
    sunLight.castShadow = true;
    scene.add(sunLight);

    // 원경 태양 + 구름
    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 16, 14),
      new THREE.MeshBasicMaterial({ color: '#FDE047' }),
    );
    sunMesh.position.set(8.5, 7.2, -16);
    scene.add(sunMesh);

    const cloudMat = makeStandardMat('#FFFFFF', { roughness: 0.95 });
    for (const [cx, cy, cz] of [
      [-6.5, 5.5, -13],
      [1.2, 6.2, -15],
      [7.0, 4.8, -12],
    ]) {
      const c = new THREE.Group();
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), cloudMat);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8), cloudMat);
      s2.position.set(0.75, -0.1, 0);
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), cloudMat);
      s3.position.set(-0.7, -0.12, 0.1);
      c.add(s1, s2, s3);
      c.position.set(cx, cy, cz);
      scene.add(c);
    }

    // 1) 실시간 정점 파동 3D 바다
    const seaGeo = new THREE.PlaneGeometry(28, 20, 26, 18);
    seaGeo.rotateX(-Math.PI / 2);
    const seaPosAttr = seaGeo.attributes.position as THREE.BufferAttribute;
    const seaBaseY = new Float32Array(seaPosAttr.count);
    for (let i = 0; i < seaPosAttr.count; i++) {
      seaBaseY[i] = seaPosAttr.getY(i);
    }
    const seaMat = new THREE.MeshStandardMaterial({
      color: '#0EA5E9',
      roughness: 0.28,
      metalness: 0.12,
      flatShading: true,
    });
    const seaMesh = new THREE.Mesh(seaGeo, seaMat);
    seaMesh.receiveShadow = true;
    scene.add(seaMesh);

    // 2) 3척의 3D 나무 통통배 + 3명 3D 풀바디 아바타 + 낚싯대 + 낚싯줄 + 찌
    interface BoatSlot {
      studentId: StudentId;
      x: number;
      boatGroup: THREE.Group;
      rig: Avatar3DRig;
      rodPivot: THREE.Group;
      bobber: THREE.Mesh;
      lineGeo: THREE.BufferGeometry;
      catchTimer: number;
    }

    const boatSlots: BoatSlot[] = [];
    const boatXs = [-3.35, 0, 3.35];
    const currentStudents = studentsRef.current;

    currentStudents.forEach((student, idx) => {
      const bx = boatXs[idx] ?? 0;
      const boatGroup = new THREE.Group();
      boatGroup.position.set(bx, 0, -0.2);
      scene.add(boatGroup);

      // 선체 (나무 보트)
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.56, 1.35),
        makeStandardMat('#B45309', { roughness: 0.72 }),
      );
      hull.position.y = 0.22;
      hull.castShadow = true;
      hull.receiveShadow = true;
      boatGroup.add(hull);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(2.22, 0.14, 1.45),
        makeStandardMat('#FDE68A', { roughness: 0.55 }),
      );
      trim.position.y = 0.52;
      boatGroup.add(trim);

      // 내 3D 풀바디 아바타
      const rig = build3DAvatarRig({
        student,
        equipment: getStudentEquipment(student),
      });
      rig.root.scale.setScalar(0.76);
      rig.root.position.set(0, 0.54, 0);
      boatGroup.add(rig.root);

      // 3D 낚싯대 (오른쪽 앞으로 뻗음)
      const rodPivot = new THREE.Group();
      rodPivot.position.set(0.48, 1.2, 0.28);
      boatGroup.add(rodPivot);

      const rodStick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.055, 2.35, 8),
        makeStandardMat('#78350F', { roughness: 0.6 }),
      );
      rodStick.position.set(0, 1.05, 0.65);
      rodStick.rotation.x = 0.62;
      rodPivot.add(rodStick);

      // 빨간 찌
      const bobber = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 10),
        makeStandardMat('#EF4444', { roughness: 0.35 }),
      );
      bobber.position.set(bx + 0.52, 0.08, 2.35);
      scene.add(bobber);

      // 낚싯줄 (동적 라인)
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(bx + 0.48, 2.5, 1.3),
        new THREE.Vector3(bx + 0.52, 0.08, 2.35),
      ]);
      const lineMat = new THREE.LineBasicMaterial({ color: '#FFFFFF' });
      const line = new THREE.Line(lineGeo, lineMat);
      scene.add(line);

      boatSlots.push({
        studentId: student.id,
        x: bx,
        boatGroup,
        rig,
        rodPivot,
        bobber,
        lineGeo,
        catchTimer: 0,
      });
    });

    // 3) 3D 물보라 파티클 & 점프 물고기 리스트
    const splashes: SplashParticle[] = [];
    const jumpingFishes: JumpingFish[] = [];
    const splashGeo = new THREE.SphereGeometry(0.13, 7, 7);

    const triggerCatchVisual = (rec: FishCatchRecord) => {
      const slot = boatSlots.find((b) => b.studentId === rec.studentId);
      if (!slot) return;
      slot.catchTimer = 1.45;

      // 물보라 18개 폭발
      for (let i = 0; i < 18; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? '#BAE6FD' : '#FFFFFF',
          transparent: true,
          opacity: 0.95,
        });
        const m = new THREE.Mesh(splashGeo, mat);
        m.position.set(slot.bobber.position.x, 0.15, slot.bobber.position.z);
        scene.add(m);
        const angle = Math.random() * Math.PI * 2;
        const spd = 1.2 + Math.random() * 2.4;
        splashes.push({
          mesh: m,
          vx: Math.cos(angle) * spd,
          vy: 2.8 + Math.random() * 3.0,
          vz: Math.sin(angle) * spd,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.3,
        });
      }

      // 3D 물고기 포물선 점프
      const fishGroup = build3DFishMesh(rec.fishKind);
      fishGroup.position.set(slot.bobber.position.x, -0.3, slot.bobber.position.z);
      scene.add(fishGroup);
      jumpingFishes.push({
        group: fishGroup,
        startX: slot.bobber.position.x,
        startZ: slot.bobber.position.z,
        targetX: slot.x,
        targetZ: 0.25,
        life: 0,
        maxLife: 1.25,
      });
    };

    const sampleWaveY = (x: number, z: number, t: number) =>
      Math.sin(x * 0.55 + t * 2.1) * 0.18 + Math.cos(z * 0.65 + t * 1.6) * 0.14;

    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const t = now / 1000;

      // 새 낚시 기록 감지 시 3D 연출 실행
      if (pendingCatchRef.current) {
        const rec = pendingCatchRef.current;
        pendingCatchRef.current = null;
        triggerCatchVisual(rec);
      }

      // 바다 정점 파동 업데이트
      for (let i = 0; i < seaPosAttr.count; i++) {
        const x = seaPosAttr.getX(i);
        const z = seaPosAttr.getZ(i);
        seaPosAttr.setY(i, seaBaseY[i] + sampleWaveY(x, z, t));
      }
      seaPosAttr.needsUpdate = true;
      seaGeo.computeVertexNormals();

      // 통통배 3척 + 아바타 + 낚싯대 + 찌 업데이트
      boatSlots.forEach((slot, idx) => {
        if (slot.catchTimer > 0) {
          slot.catchTimer = Math.max(0, slot.catchTimer - dt);
        }
        const waveY = sampleWaveY(slot.x, -0.2, t);
        const isCatching = slot.catchTimer > 0;
        const bounce = isCatching ? Math.sin(slot.catchTimer * 16) * 0.16 : 0;

        slot.boatGroup.position.y = waveY + bounce;
        slot.boatGroup.rotation.z = Math.cos(t * 2.1 + idx) * 0.08;
        slot.boatGroup.rotation.x = Math.sin(t * 1.7 + idx) * 0.05;

        // 낚싯대 휘어짐
        const targetRodX = isCatching ? -0.68 : Math.sin(t * 2.4 + idx) * 0.06;
        slot.rodPivot.rotation.x += (targetRodX - slot.rodPivot.rotation.x) * Math.min(1, dt * 10);

        // 캐릭터 만세/흔들기
        if (isCatching) {
          slot.rig.root.position.y = 0.54 + Math.abs(Math.sin(t * 12)) * 0.25;
          slot.rig.leftArmPivot.rotation.z = 2.4;
          slot.rig.rightArmPivot.rotation.z = -2.1;
        } else {
          slot.rig.root.position.y = 0.54;
          slot.rig.leftArmPivot.rotation.z = 0.35 + Math.sin(t * 2.5 + idx) * 0.12;
          slot.rig.rightArmPivot.rotation.z = -0.65;
        }
        slot.rig.headGroup.rotation.y = Math.sin(t * 1.5 + idx) * 0.16;

        // 찌 파동
        const bobWave = sampleWaveY(slot.bobber.position.x, 2.35, t);
        slot.bobber.position.y = bobWave + (isCatching ? Math.sin(t * 24) * 0.14 : 0.04);

        // 낚싯줄 끝점 동기화
        const tipLocal = new THREE.Vector3(0, 2.0, 1.32);
        slot.rodPivot.localToWorld(tipLocal);
        const pos = slot.lineGeo.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(0, tipLocal.x, tipLocal.y, tipLocal.z);
        pos.setXYZ(1, slot.bobber.position.x, slot.bobber.position.y, slot.bobber.position.z);
        pos.needsUpdate = true;
      });

      // 점프 3D 물고기 포물선 업데이트
      for (let i = jumpingFishes.length - 1; i >= 0; i--) {
        const jf = jumpingFishes[i];
        jf.life += dt;
        const p = Math.min(1, jf.life / jf.maxLife);
        const x = jf.startX + (jf.targetX - jf.startX) * p;
        const z = jf.startZ + (jf.targetZ - jf.startZ) * p;
        const y = -0.2 + Math.sin(p * Math.PI) * 3.4;
        jf.group.position.set(x, y, z);
        jf.group.rotation.z = (0.5 - p) * 2.2;
        jf.group.rotation.y = p * Math.PI * 2.5;
        if (jf.life >= jf.maxLife) {
          scene.remove(jf.group);
          disposeObject3D(jf.group);
          jumpingFishes.splice(i, 1);
        }
      }

      // 물보라 파티클 업데이트
      for (let i = splashes.length - 1; i >= 0; i--) {
        const sp = splashes[i];
        sp.life += dt;
        sp.vy -= 10.5 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        const p = sp.life / sp.maxLife;
        sp.mesh.scale.setScalar(Math.max(0.1, 1 - p));
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 * (1 - p));
        if (sp.life >= sp.maxLife) {
          scene.remove(sp.mesh);
          (sp.mesh.material as THREE.Material).dispose();
          splashes.splice(i, 1);
        }
      }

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
      for (const s of boatSlots) {
        s.rig.cancelFaceLoad();
      }
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [studentsKey]);

  const lastCatchStudent = fishing.lastCatch
    ? state.students.find((s) => s.id === fishing.lastCatch?.studentId)
    : null;

  return (
    <div className="relative flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            ARCADE 02 · 3D
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            황금 바다 낚시왕
          </h3>
        </div>
        <span className="text-xs font-bold tabular-nums text-[var(--muted)]">
          우리반 총 어획량{' '}
          <strong className="text-[var(--accent)]">
            {fishing.totalWeight.s1 + fishing.totalWeight.s2 + fishing.totalWeight.s3} kg
          </strong>
        </span>
      </div>

      {/* 최근 낚시 대어 배너 */}
      {fishing.lastCatch && lastCatchStudent && (
        <div
          key={fishing.lastCatch.id}
          className="animate-stage-enter flex flex-wrap items-center justify-between gap-2 rounded border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2"
        >
          <p className="text-sm font-extrabold text-[var(--text)]">
            {lastCatchStudent.name} 친구가{' '}
            <span className="text-[var(--accent)]">{fishing.lastCatch.fishName}</span>을(를)
            낚았어요!
          </p>
          <span className="rounded border border-[#18181B] bg-[var(--surface)] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            +{fishing.lastCatch.weightKg} kg
          </span>
        </div>
      )}

      {/* 3D 바다 낚시 뷰포트 */}
      <div className="relative h-[330px] w-full overflow-hidden rounded border-2 border-[#18181B] bg-[#CBEFFB] sm:h-[380px]">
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

      {/* 하단 3명 어획량 바 */}
      <div className="grid grid-cols-3 gap-2">
        {state.students.map((student) => (
          <div
            key={student.id}
            className="flex flex-col items-center justify-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-2 text-center"
          >
            <NeonNameTag student={student} size="sm" />
            <span className="text-xs font-extrabold tabular-nums text-[var(--accent)]">
              {fishing.totalWeight[student.id] ?? 0} kg
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
