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

interface ZepOxStageProps {
  state: RoomState;
}

interface FireworkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

function drawZoneLabelCanvas(
  canvas: HTMLCanvasElement,
  zoneNumber: number,
  label: string,
  bg: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  // 구역 번호 배지
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(28, 28, 134, 52);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 5;
  ctx.strokeRect(28, 28, 134, 52);
  ctx.fillStyle = '#1E293B';
  ctx.font = '400 30px "Jua", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${zoneNumber}구역`, 95, 56);

  // 중앙 라벨 텍스트 (3D 배경 위 고가독성 외곽선 + 입체 그림자)
  const fontSize = label.length <= 2 ? 156 : label.length <= 6 ? 72 : 52;
  ctx.font = `400 ${fontSize}px "Black Han Sans", "Jua", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = label.length > 12 ? `${label.slice(0, 11)}…` : label;

  ctx.lineJoin = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#1E293B';
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2 + 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 24);
}

function createZoneLabelTexture(
  zoneNumber: number,
  label: string,
  bg: string,
): { tex: THREE.CanvasTexture; redraw: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  drawZoneLabelCanvas(canvas, zoneNumber, label, bg);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  return {
    tex,
    redraw: () => {
      drawZoneLabelCanvas(canvas, zoneNumber, label, bg);
      tex.needsUpdate = true;
    },
  };
}

/**
 * 08 ZEP Quiz 운동장 달리기 — 진짜 60fps Three.js 3D 메타버스 운동장
 * - zones(2/3/4구역) 각각이 독립된 3D 입체 바닥 플랫폼 + 선명한 CanvasTexture 표지판
 * - 우리반 3명 3D 풀바디 캐릭터가 positions[id]로 부드럽게 달리고 방향 회전
 * - roundSolved 시 오답 구역 플랫폼이 85° 아래로 쾅! 열리며 탈락 캐릭터 3D 추락 + 생존자 만세 점프·3D 황금 폭죽
 */
export function ZepOxStage({ state }: ZepOxStageProps) {
  const { zepOx } = state.gameState.arcade;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);

  const prevSolvedRef = useRef<boolean>(false);
  useEffect(() => {
    if (zepOx.roundSolved && !prevSolvedRef.current) {
      setBurstKey((k) => k + 1);
    }
    prevSolvedRef.current = zepOx.roundSolved;
  }, [zepOx.roundSolved]);

  // 3D 루프로 전달하는 최신 게임 상태 ref
  const liveRef = useRef({
    positions: zepOx.positions,
    roundSolved: zepOx.roundSolved,
    correctZoneIndex: zepOx.correctZoneIndex,
    eliminatedIds: zepOx.eliminatedIds,
  });
  liveRef.current = {
    positions: zepOx.positions,
    roundSolved: zepOx.roundSolved,
    correctZoneIndex: zepOx.correctZoneIndex,
    eliminatedIds: zepOx.eliminatedIds,
  };

  const sceneKey = [
    state.students
      .map(
        (s) =>
          `${s.id}:${s.photoDataUrl ? s.photoDataUrl.length : 0}:${s.shirtColor}:${JSON.stringify(
            s.equipment ?? {},
          )}`,
      )
      .join('|'),
    zepOx.zones.map((z) => `${z.index}:${z.label}`).join('|'),
  ].join('##');

  const studentsRef = useRef(state.students);
  studentsRef.current = state.students;
  const zonesRef = useRef(zepOx.zones);
  zonesRef.current = zepOx.zones;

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
    scene.background = new THREE.Color('#DFF1FA');
    scene.fog = new THREE.Fog('#DFF1FA', 18, 42);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 90);
    camera.position.set(0, 8.8, 9.8);
    camera.lookAt(0, -0.2, 0.2);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 조명
    scene.add(new THREE.AmbientLight('#FFFBEB', 0.98));
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.2);
    sun.position.set(6, 14, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    // 외곽 운동장 테두리 + 아래 어두운 함정 구덩이
    const pitFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 10),
      makeStandardMat('#1E293B', { roughness: 0.95 }),
    );
    pitFloor.rotation.x = -Math.PI / 2;
    pitFloor.position.y = -4.2;
    scene.add(pitFloor);

    const borderMat = makeStandardMat('#57534E', { roughness: 0.75 });
    const borderTop = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.45, 0.35), borderMat);
    borderTop.position.set(0, 0.05, -3.35);
    const borderBottom = borderTop.clone();
    borderBottom.position.z = 3.35;
    const borderLeft = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 7.05), borderMat);
    borderLeft.position.set(-5.65, 0.05, 0);
    const borderRight = borderLeft.clone();
    borderRight.position.x = 5.65;
    scene.add(borderTop, borderBottom, borderLeft, borderRight);

    // 구역별 독립 3D 플랫폼 (힌지 피벗으로 85° 열림)
    const zones = zonesRef.current;
    const zoneCount = zones.length;
    const arenaW = 10.8;
    const arenaD = 6.2;

    interface ZonePlatform {
      index: number;
      pivot: THREE.Group;
      mat: THREE.MeshStandardMaterial;
    }
    const platforms: ZonePlatform[] = [];
    const zoneColors = ['#DCFCE7', '#FEF9C3', '#DBEAFE', '#FCE7F3'];
    const redrawHandlers: Array<() => void> = [];
    let fontWaitCancelled = false;

    zones.forEach((zone) => {
      let cols = 2;
      let rows = 1;
      if (zoneCount === 3) {
        cols = 3;
        rows = 1;
      } else if (zoneCount >= 4) {
        cols = 2;
        rows = 2;
      }
      const col = zone.index % cols;
      const row = Math.floor(zone.index / cols);
      const pw = arenaW / cols - 0.16;
      const pd = arenaD / rows - 0.16;
      const cx = -arenaW / 2 + (col + 0.5) * (arenaW / cols);
      const cz = -arenaD / 2 + (row + 0.5) * (arenaD / rows);

      const pivot = new THREE.Group();
      pivot.position.set(cx, 0, cz - pd / 2);
      scene.add(pivot);

      const { tex, redraw } = createZoneLabelTexture(
        zone.index + 1,
        zone.label,
        zoneColors[zone.index % zoneColors.length],
      );
      redrawHandlers.push(redraw);
      const topMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.65,
      });
      const sideMat = makeStandardMat('#4ADE80', { roughness: 0.7 });
      const block = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.36, pd), [
        sideMat,
        sideMat,
        topMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      block.position.set(0, -0.18, pd / 2);
      block.receiveShadow = true;
      block.castShadow = true;
      pivot.add(block);

      platforms.push({ index: zone.index, pivot, mat: sideMat });
    });

    // Google Fonts(Jua, Black Han Sans) 로드 완료 후 3D 구역 CanvasTexture 재렌더링
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => {
        if (fontWaitCancelled) return;
        for (const redraw of redrawHandlers) {
          redraw();
        }
      });
    }

    // 우리반 3명 3D 풀바디 아바타
    interface RunnerAvatar {
      id: StudentId;
      rig: Avatar3DRig;
      x: number;
      z: number;
      y: number;
      fallVy: number;
    }
    const runners: RunnerAvatar[] = [];
    const currentStudents = studentsRef.current;

    currentStudents.forEach((student, idx) => {
      const rig = build3DAvatarRig({
        student,
        equipment: getStudentEquipment(student),
      });
      rig.root.scale.setScalar(0.84);
      const initPos = liveRef.current.positions[student.id] ?? { x: 25 + idx * 25, y: 50 };
      const ix = (initPos.x / 100 - 0.5) * 10.2;
      const iz = (initPos.y / 100 - 0.5) * 5.6;
      rig.root.position.set(ix, 0, iz);
      scene.add(rig.root);
      runners.push({ id: student.id, rig, x: ix, z: iz, y: 0, fallVy: 0 });
    });

    // 3D 황금 폭죽 파티클
    const fireworks: FireworkParticle[] = [];
    const fwGeo = new THREE.SphereGeometry(0.11, 7, 7);
    const fwColors = ['#FACC15', '#D94826', '#22C55E', '#38BDF8'];

    const spawnFirework = (x: number, z: number) => {
      for (let i = 0; i < 24; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: fwColors[i % fwColors.length],
          transparent: true,
          opacity: 1,
        });
        const m = new THREE.Mesh(fwGeo, mat);
        m.position.set(x, 1.5, z);
        scene.add(m);
        const a = Math.random() * Math.PI * 2;
        const spd = 1.6 + Math.random() * 2.8;
        fireworks.push({
          mesh: m,
          vx: Math.cos(a) * spd,
          vy: 2.5 + Math.random() * 3.2,
          vz: Math.sin(a) * spd,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.4,
        });
      }
    };

    let triggeredSolvedEffect = false;
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const t = now / 1000;

      const live = liveRef.current;

      if (live.roundSolved && !triggeredSolvedEffect) {
        triggeredSolvedEffect = true;
        // 생존자 위치에서 3D 황금 폭죽 폭발
        runners.forEach((r) => {
          if (!live.eliminatedIds.includes(r.id)) {
            spawnFirework(r.x, r.z);
          }
        });
      } else if (!live.roundSolved && triggeredSolvedEffect) {
        triggeredSolvedEffect = false;
        runners.forEach((r) => {
          r.y = 0;
          r.fallVy = 0;
          r.rig.root.rotation.x = 0;
          r.rig.root.rotation.z = 0;
        });
      }

      // 구역 플랫폼 85° 열림 애니메이션
      platforms.forEach((p) => {
        const isWrongOpened = live.roundSolved && p.index !== live.correctZoneIndex;
        const targetAngle = isWrongOpened ? 1.48 : 0; // 약 85도
        p.pivot.rotation.x += (targetAngle - p.pivot.rotation.x) * Math.min(1, dt * 8);
      });

      // 3명 아바타 이동 + 달리기 + 탈락 추락 / 생존 점프
      runners.forEach((r, idx) => {
        const target = live.positions[r.id] ?? { x: 50, y: 50 };
        const tx = (target.x / 100 - 0.5) * 10.2;
        const tz = (target.y / 100 - 0.5) * 5.6;
        const dx = tx - r.x;
        const dz = tz - r.z;
        const dist = Math.hypot(dx, dz);

        const isEliminated = live.roundSolved && live.eliminatedIds.includes(r.id);
        const isSurvivor = live.roundSolved && !isEliminated;

        if (isEliminated) {
          // 빙글빙글 추락 물리
          r.fallVy -= 14.5 * dt;
          r.y = Math.max(-5.2, r.y + r.fallVy * dt);
          r.rig.root.position.set(r.x, r.y, r.z);
          r.rig.root.rotation.y += dt * 7.5;
          r.rig.root.rotation.x += dt * 4.2;
          r.rig.leftArmPivot.rotation.z = 2.6;
          r.rig.rightArmPivot.rotation.z = -2.6;
        } else {
          r.x += dx * Math.min(1, dt * 8.5);
          r.z += dz * Math.min(1, dt * 8.5);
          r.y = isSurvivor ? Math.abs(Math.sin(t * 10 + idx)) * 0.65 : 0;
          r.rig.root.position.set(r.x, r.y, r.z);
          r.rig.root.rotation.x = 0;
          r.rig.root.rotation.z = 0;

          if (dist > 0.08) {
            const targetYaw = Math.atan2(dx, dz);
            r.rig.root.rotation.y += (targetYaw - r.rig.root.rotation.y) * Math.min(1, dt * 12);
            const swing = Math.sin(t * 16 + idx) * 0.78;
            r.rig.leftLegGroup.rotation.x = swing;
            r.rig.rightLegGroup.rotation.x = -swing;
            r.rig.leftArmPivot.rotation.x = -swing * 0.8;
            r.rig.rightArmPivot.rotation.x = swing * 0.8;
            r.rig.leftArmPivot.rotation.z = 0.25;
            r.rig.rightArmPivot.rotation.z = -0.25;
          } else if (isSurvivor) {
            r.rig.root.rotation.y += (0 - r.rig.root.rotation.y) * Math.min(1, dt * 8);
            r.rig.leftLegGroup.rotation.x = 0;
            r.rig.rightLegGroup.rotation.x = 0;
            r.rig.leftArmPivot.rotation.x = 0;
            r.rig.rightArmPivot.rotation.x = 0;
            r.rig.leftArmPivot.rotation.z = 2.45;
            r.rig.rightArmPivot.rotation.z = -2.45;
          } else {
            r.rig.leftLegGroup.rotation.x *= 0.85;
            r.rig.rightLegGroup.rotation.x *= 0.85;
            r.rig.leftArmPivot.rotation.x *= 0.85;
            r.rig.rightArmPivot.rotation.x *= 0.85;
            r.rig.leftArmPivot.rotation.z = 0.28;
            r.rig.rightArmPivot.rotation.z = -0.28;
          }
        }
      });

      // 폭죽 파티클 업데이트
      for (let i = fireworks.length - 1; i >= 0; i--) {
        const fw = fireworks[i];
        fw.life += dt;
        fw.vy -= 9.5 * dt;
        fw.mesh.position.x += fw.vx * dt;
        fw.mesh.position.y += fw.vy * dt;
        fw.mesh.position.z += fw.vz * dt;
        const p = fw.life / fw.maxLife;
        fw.mesh.scale.setScalar(Math.max(0.1, 1 - p));
        (fw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - p);
        if (fw.life >= fw.maxLife) {
          scene.remove(fw.mesh);
          (fw.mesh.material as THREE.Material).dispose();
          fireworks.splice(i, 1);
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
      fontWaitCancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      for (const r of runners) {
        r.rig.cancelFaceLoad();
      }
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [sceneKey]);

  const isUrgent = !zepOx.roundSolved && zepOx.roundSecondsLeft <= 3;

  return (
    <div className="relative flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 + 대형 카운트다운 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            ARCADE 04 · 3D
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            ZEP Quiz 운동장 달리기
          </h3>
        </div>

        <div
          className={`flex items-center gap-2 rounded border-2 px-3.5 py-1.5 ${
            zepOx.roundSolved
              ? 'border-[#18181B] bg-[var(--surface-subtle)] text-[var(--text)]'
              : isUrgent
                ? 'animate-action-pulse border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
                : 'border-[#18181B] bg-[var(--bg)] text-[var(--text)]'
          }`}
        >
          <span className="text-xs font-bold">
            {zepOx.roundSolved ? '판정 완료' : '남은 시간'}
          </span>
          <span className="text-2xl font-extrabold leading-none tabular-nums">
            {zepOx.roundSolved ? '0' : zepOx.roundSecondsLeft}
          </span>
          <span className="text-xs font-bold">초</span>
        </div>
      </div>

      {/* 3D 메타버스 운동장 뷰포트 */}
      <div className="relative h-[340px] w-full overflow-hidden rounded border-2 border-[#18181B] bg-[#DFF1FA] sm:h-[400px]">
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

      {/* 하단 3명 생존/탈락 상태 바 */}
      <div className="grid grid-cols-3 gap-2">
        {state.students.map((student) => {
          const eliminated =
            zepOx.roundSolved && zepOx.eliminatedIds.includes(student.id);
          const survivor = zepOx.roundSolved && !eliminated;
          return (
            <div
              key={student.id}
              className={`flex flex-col items-center justify-center gap-1 rounded border px-2 py-2 text-center ${
                survivor
                  ? 'border-[#16A34A] bg-[#DCFCE7]'
                  : eliminated
                    ? 'border-[var(--border)] bg-[var(--surface-subtle)] opacity-70'
                    : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <NeonNameTag student={student} size="sm" />
              <span className="text-[11px] font-extrabold text-[var(--muted)]">
                {survivor ? '생존! +20점' : eliminated ? '바닥 퐁당!' : '이동 중'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
