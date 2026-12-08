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

interface TowerDefenseStageProps {
  state: RoomState;
}

interface MapleSlimeRig {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  antenna: THREE.Group;
}

/**
 * 메이플스토리 오마주 3D 젤리 슬라임 빌더
 * - 말랑말랑 반투명 젤리 몸통 + 꼭대기 말린 물방울 안테나 + 동글 까만 눈 + 핑크 볼터치 + 킹 슬라임 왕관
 */
function buildMapleSlime3D({
  scale,
  color,
  hasCrown,
}: {
  scale: number;
  color: string;
  hasCrown: boolean;
}): MapleSlimeRig {
  const group = new THREE.Group();

  const bodyMat = makeStandardMat(color, {
    roughness: 0.18,
    metalness: 0.06,
    transparent: true,
    opacity: 0.88,
  });

  // 젤리 돔 몸통
  const bodyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 28, 22),
    bodyMat,
  );
  bodyMesh.scale.set(1.12, 0.88, 1.05);
  bodyMesh.position.y = 0.78;
  group.add(bodyMesh);

  // 내부 빛나는 젤리 코어
  const innerCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 16, 14),
    makeStandardMat('#DCFCE7', { transparent: true, opacity: 0.45, roughness: 0.2 }),
  );
  innerCore.position.set(0, 0.72, 0);
  group.add(innerCore);

  // 메이플 슬라임 시그니처: 꼭대기 말린 젤리 물방울 안테나
  const antenna = new THREE.Group();
  antenna.position.set(0, 1.56, 0);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.14, 0.4, 10),
    bodyMat,
  );
  stem.position.set(0.06, 0.16, 0);
  stem.rotation.z = -0.35;
  antenna.add(stem);

  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), bodyMat);
  drop.position.set(0.18, 0.38, 0);
  antenna.add(drop);
  group.add(antenna);

  // 동글동글 까만 눈 + 하얀 반짝이 + 핑크 볼터치 + 웃는 입 (좌측 수호대 방향 -X를 향하게 배치)
  const eyeMat = makeStandardMat('#18181B', { roughness: 0.2 });
  const glintMat = makeStandardMat('#FFFFFF', { roughness: 0.1 });
  const blushMat = makeStandardMat('#FB7185', { transparent: true, opacity: 0.55 });

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), eyeMat);
    eye.position.set(-0.92, 0.86, side * 0.34);
    group.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), glintMat);
    glint.position.set(-1.01, 0.91, side * 0.31);
    group.add(glint);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), blushMat);
    blush.scale.set(0.4, 0.65, 1.1);
    blush.position.set(-0.93, 0.66, side * 0.52);
    group.add(blush);
  }

  // 웃는 입
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.035, 8, 14, Math.PI),
    eyeMat,
  );
  mouth.position.set(-0.98, 0.68, 0);
  mouth.rotation.y = Math.PI / 2;
  mouth.rotation.x = Math.PI;
  group.add(mouth);

  // 웨이브 2 이상 킹 슬라임 황금 왕관
  if (hasCrown) {
    const crownBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.36, 0.22, 16),
      makeStandardMat('#FACC15', { metalness: 0.5, roughness: 0.25 }),
    );
    crownBand.position.set(-0.08, 1.66, 0);
    group.add(crownBand);

    for (let i = 0; i < 4; i += 1) {
      const ang = (i / 4) * Math.PI * 2;
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.24, 6),
        makeStandardMat('#FACC15', { metalness: 0.5, roughness: 0.25 }),
      );
      tip.position.set(-0.08 + Math.cos(ang) * 0.3, 1.86, Math.sin(ang) * 0.3);
      group.add(tip);
    }
  }

  group.scale.setScalar(scale);
  return { group, bodyMesh, bodyMat, antenna };
}

/**
 * A6 협동 타워 디펜스 무대 — 메이플스토리 오마주 실시간 Three.js 3D 슬라임 배틀 아레나
 */
export function TowerDefenseStage({ state }: TowerDefenseStageProps) {
  const { towerDefense } = state.gameState.arcade;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState<boolean>(false);

  const prevWaveRef = useRef<number>(towerDefense.wave);
  const prevActionIdRef = useRef<number>(0);

  const [burstKey, setBurstKey] = useState<number>(0);
  const [recentHeroId, setRecentHeroId] = useState<StudentId | null>(null);

  // 실시간 3D 빔/피격 연출용 refs
  const beamTimerRef = useRef<number>(0);
  const hitTimerRef = useRef<number>(0);

  useEffect(() => {
    if (towerDefense.wave > prevWaveRef.current) {
      setBurstKey((k) => k + 1);
    }
    prevWaveRef.current = towerDefense.wave;
  }, [towerDefense.wave]);

  useEffect(() => {
    const act = towerDefense.lastAction;
    if (!act || act.id === prevActionIdRef.current) return;
    prevActionIdRef.current = act.id;
    setRecentHeroId(act.studentId);
    beamTimerRef.current = 1.0;
    hitTimerRef.current = 1.0;

    const timer = window.setTimeout(() => {
      setRecentHeroId(null);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [towerDefense.lastAction]);

  // 실시간 Three.js 3D 슬라임 배틀 아레나 씬
  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      return;
    }

    const arenaHeight = 330;
    const width = Math.max(300, container.clientWidth || 640);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, arenaHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / arenaHeight, 0.1, 60);
    camera.position.set(0, 3.6, 8.8);
    camera.lookAt(0, 1.15, 0);

    // 3점 조명
    scene.add(new THREE.HemisphereLight('#FFFDF8', '#86EFAC', 1.2));
    const dirLight = new THREE.DirectionalLight('#FFFFFF', 1.15);
    dirLight.position.set(4, 8, 6);
    scene.add(dirLight);

    // 1. 초록 3D 초원 바닥 원판
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 6.1, 0.45, 40),
      makeStandardMat('#BBF7D0', { roughness: 0.78 }),
    );
    ground.position.y = -0.24;
    scene.add(ground);

    const groundRim = new THREE.Mesh(
      new THREE.TorusGeometry(5.85, 0.09, 10, 40),
      makeStandardMat('#16A34A', { roughness: 0.65 }),
    );
    groundRim.rotation.x = Math.PI / 2;
    groundRim.position.y = -0.02;
    scene.add(groundRim);

    // 2. 좌측 3D 우리반 성벽 + 방어 타워(1~8개)
    const castleGroup = new THREE.Group();
    castleGroup.position.set(-4.1, 0, 0);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.0, 3.2),
      makeStandardMat('#EFECE4', { roughness: 0.75 }),
    );
    wall.position.y = 1.0;
    castleGroup.add(wall);

    for (let z = -1.2; z <= 1.2; z += 0.8) {
      const battlement = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.42, 0.44),
        makeStandardMat('#DDD7CC'),
      );
      battlement.position.set(0, 2.2, z);
      castleGroup.add(battlement);
    }

    const displayTowers = Math.min(8, Math.max(0, towerDefense.towers));
    for (let i = 0; i < displayTowers; i += 1) {
      const tower = new THREE.Group();
      const row = i % 4;
      const col = Math.floor(i / 4);
      tower.position.set(0.8 + col * 0.65, 0, -1.35 + row * 0.9);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.28, 0.95, 12),
        makeStandardMat('#FFFFFF'),
      );
      base.position.y = 0.48;
      tower.add(base);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.42, 12),
        makeStandardMat('#D94826'),
      );
      roof.position.y = 1.14;
      tower.add(roof);

      castleGroup.add(tower);
    }
    scene.add(castleGroup);

    // 3. 우리반 3명 3D 풀바디 캐릭터 수호대
    const heroRigs: Avatar3DRig[] = [];
    const heroZ = [-1.25, 0, 1.25];
    state.students.forEach((student, idx) => {
      const rig = build3DAvatarRig({
        student,
        equipment: getStudentEquipment(student),
      });
      rig.root.scale.setScalar(0.68);
      rig.root.position.set(-1.95 + (idx === 1 ? 0.35 : 0), 0, heroZ[idx] ?? 0);
      rig.root.rotation.y = Math.PI / 2; // 오른쪽 슬라임 보스를 향해 서기
      scene.add(rig.root);
      heroRigs.push(rig);
    });

    // 4. 우측 메이플스토리 오마주 3D 젤리 슬라임 보스 + 꼬마 슬라임 2마리
    const bossColor =
      towerDefense.wave >= 3
        ? '#38BDF8'
        : towerDefense.wave === 2
          ? '#A3E635'
          : '#4ADE80';
    const bossSlime = buildMapleSlime3D({
      scale: 1.38,
      color: bossColor,
      hasCrown: towerDefense.wave >= 2,
    });
    bossSlime.group.position.set(2.55, 0, 0);
    scene.add(bossSlime.group);

    const miniSlime1 = buildMapleSlime3D({
      scale: 0.56,
      color: '#86EFAC',
      hasCrown: false,
    });
    miniSlime1.group.position.set(1.6, 0, -1.55);
    scene.add(miniSlime1.group);

    const miniSlime2 = buildMapleSlime3D({
      scale: 0.52,
      color: '#4ADE80',
      hasCrown: false,
    });
    miniSlime2.group.position.set(1.85, 0, 1.6);
    scene.add(miniSlime2.group);

    // 5. 3D 에너지 빔 & 피격 별 파티클
    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 4.1, 14),
      makeStandardMat('#FACC15', {
        emissive: '#D94826',
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0,
      }),
    );
    beamMesh.rotation.z = Math.PI / 2;
    beamMesh.position.set(0.3, 1.1, 0);
    scene.add(beamMesh);

    const starGroup = new THREE.Group();
    starGroup.position.set(2.3, 1.4, 0);
    const starMeshes: { mesh: THREE.Mesh; dir: THREE.Vector3 }[] = [];
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16),
        makeStandardMat(i % 2 === 0 ? '#FACC15' : '#D94826'),
      );
      star.visible = false;
      starGroup.add(star);
      starMeshes.push({
        mesh: star,
        dir: new THREE.Vector3(Math.cos(ang), 0.7 + (i % 3) * 0.3, Math.sin(ang)),
      });
    }
    scene.add(starGroup);

    const handleResize = () => {
      if (!container) return;
      const nextW = Math.max(300, container.clientWidth || 640);
      camera.aspect = nextW / arenaHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, arenaHeight);
    };
    window.addEventListener('resize', handleResize);

    // 60fps 애니메이션 루프
    let rafId = 0;
    const clock = new THREE.Clock();
    const baseBossColor = new THREE.Color(bossColor);
    const hitFlashColor = new THREE.Color('#EF4444');

    const animate = () => {
      const t = clock.getElapsedTime();

      // 메이플 슬라임 보스: 통통 점프 + 착지 시 납작 스쿼시&스트레치
      const hopWave = Math.sin(t * 3.4);
      const jumpHeight = Math.max(0, hopWave) * 0.58;
      const squash = hopWave < 0 ? 1 + Math.abs(hopWave) * 0.18 : 1 - jumpHeight * 0.16;
      const stretchY = hopWave < 0 ? 1 - Math.abs(hopWave) * 0.22 : 1 + jumpHeight * 0.2;

      let knockbackX = 0;
      if (hitTimerRef.current > 0) {
        hitTimerRef.current = Math.max(0, hitTimerRef.current - 0.035);
        knockbackX = Math.sin(hitTimerRef.current * Math.PI) * 0.55;
        bossSlime.bodyMat.color.lerpColors(
          baseBossColor,
          hitFlashColor,
          hitTimerRef.current,
        );
      } else {
        bossSlime.bodyMat.color.copy(baseBossColor);
      }

      bossSlime.group.position.set(2.55 + knockbackX, jumpHeight, 0);
      bossSlime.group.scale.set(
        1.38 * squash,
        1.38 * (hitTimerRef.current > 0 ? 0.76 : stretchY),
        1.38 * squash,
      );
      bossSlime.antenna.rotation.z = Math.sin(t * 6.5) * 0.25;

      // 꼬마 슬라임 2마리 엇박자 통통 점프
      const m1Hop = Math.max(0, Math.sin(t * 4.5 + 1.2)) * 0.35;
      miniSlime1.group.position.y = m1Hop;
      const m2Hop = Math.max(0, Math.sin(t * 4.2 + 2.7)) * 0.32;
      miniSlime2.group.position.y = m2Hop;

      // 수호대 3명 숨쉬기 & 팔 흔들기
      heroRigs.forEach((rig, idx) => {
        rig.root.position.y = Math.max(0, Math.sin(t * 3.2 + idx * 1.1) * 0.08);
        rig.rightArmPivot.rotation.z = Math.sin(t * 3.8 + idx) * 0.22 + beamTimerRef.current * 1.4;
        rig.leftArmPivot.rotation.z = -Math.sin(t * 3.8 + idx) * 0.18;
      });

      // 3D 에너지 빔 & 별 파티클 폭발
      if (beamTimerRef.current > 0) {
        beamTimerRef.current = Math.max(0, beamTimerRef.current - 0.04);
        const p = 1 - beamTimerRef.current;
        const beamMat = beamMesh.material as THREE.MeshStandardMaterial;
        beamMat.opacity = beamTimerRef.current;
        beamMesh.scale.set(1 + p * 0.3, 1, 1 + p * 0.3);

        starMeshes.forEach(({ mesh, dir }) => {
          mesh.visible = true;
          mesh.position.copy(dir).multiplyScalar(p * 1.8);
          mesh.rotation.x += 0.2;
          mesh.rotation.y += 0.2;
          mesh.scale.setScalar(Math.max(0.01, beamTimerRef.current));
        });
      } else {
        (beamMesh.material as THREE.MeshStandardMaterial).opacity = 0;
        starMeshes.forEach(({ mesh }) => {
          mesh.visible = false;
        });
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      heroRigs.forEach((r) => r.cancelFaceLoad());
      window.removeEventListener('resize', handleResize);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [state.students, towerDefense.towers, towerDefense.wave, webglFailed]);

  const castlePct = Math.max(
    0,
    Math.min(
      100,
      Math.round((towerDefense.castleHp / Math.max(1, towerDefense.maxCastleHp)) * 100),
    ),
  );
  const slimePct = Math.max(
    0,
    Math.min(
      100,
      Math.round((towerDefense.slimeHp / Math.max(1, towerDefense.maxSlimeHp)) * 100),
    ),
  );

  return (
    <div className="relative flex flex-col gap-4 rounded border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <ConfettiBurst triggerKey={burstKey} />

      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-extrabold tabular-nums text-[var(--accent)]">
            3D ARCADE A6
          </span>
          <h3 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            협동 타워 디펜스 — 3D 젤리 슬라임 배틀
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[var(--text)]">
            방어 타워 {towerDefense.towers}개
          </span>
          <span className="rounded border border-[#18181B] bg-[#18181B] px-3 py-0.5 text-xs font-extrabold tabular-nums text-white">
            WAVE {towerDefense.wave}
          </span>
        </div>
      </div>

      {/* 상단 HP 바 2개 (우리반 성벽 vs 3D 슬라임 보스) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1 rounded border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-[var(--text)]">우리반 성벽 체력</span>
            <span className="tabular-nums text-[#16A34A]">
              {towerDefense.castleHp} / {towerDefense.maxCastleHp}
            </span>
          </div>
          <div className="h-3.5 w-full overflow-hidden rounded border border-[#18181B] bg-[var(--surface)]">
            <div
              className="h-full bg-[#16A34A] transition-all duration-300"
              style={{ width: `${castlePct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1 rounded border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-[var(--text)]">
              {towerDefense.wave >= 2
                ? `킹 젤리 슬라임 (WAVE ${towerDefense.wave})`
                : `거대 젤리 슬라임 (WAVE ${towerDefense.wave})`}
            </span>
            <span className="tabular-nums text-[var(--accent)]">
              {towerDefense.slimeHp} / {towerDefense.maxSlimeHp}
            </span>
          </div>
          <div className="h-3.5 w-full overflow-hidden rounded border border-[#18181B] bg-[var(--surface)]">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${slimePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 최근 액션 배너 */}
      <div
        key={towerDefense.lastAction?.id ?? 'idle'}
        className={`rounded border-2 px-4 py-2 text-sm font-extrabold ${
          towerDefense.lastAction
            ? 'animate-stage-enter border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
        }`}
      >
        {towerDefense.lastAction
          ? towerDefense.lastAction.text
          : '문제를 맞혀 에너지를 모으고, 방어 타워를 짓거나 3D 젤리 슬라임에게 빔을 발사하세요!'}
      </div>

      {/* 중앙 실시간 Three.js 3D 슬라임 배틀 아레나 */}
      {!webglFailed ? (
        <div
          ref={containerRef}
          className="h-[330px] w-full overflow-hidden rounded border-2 border-[#18181B] bg-[#ECFDF5]"
          aria-label="3D 젤리 슬라임 배틀 아레나"
        />
      ) : (
        <div className="flex h-[240px] items-center justify-around rounded border-2 border-[#18181B] bg-[#ECFDF5] p-4">
          <div className="flex gap-3">
            {state.students.map((s) => (
              <StudentAvatar key={s.id} student={s} size={74} />
            ))}
          </div>
          <span className="text-lg font-extrabold text-[var(--accent)]">
            WAVE {towerDefense.wave} 슬라임 배틀!
          </span>
        </div>
      )}

      {/* 하단 3명 수호대 상태 스트립 */}
      <div className="grid grid-cols-3 gap-2.5">
        {state.students.map((student) => {
          const energy = towerDefense.energy[student.id] ?? 0;
          const isActing = recentHeroId === student.id;
          return (
            <div
              key={student.id}
              className={`card-3d-depth flex items-center justify-between gap-2 rounded border px-3 py-2 ${
                isActing || energy > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <NeonNameTag student={student} size="sm" />
              <span className="shrink-0 text-xs font-extrabold tabular-nums text-[var(--accent)]">
                에너지 {energy}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
