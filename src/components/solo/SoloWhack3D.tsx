import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
  playHitSfx,
  playSoundEffect,
} from '../../domain/sound';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
} from '../avatar3d/avatarBuilder';
import { attachResponsiveResize } from '../gameEngine/toyEngine3d';
import type { SoloGameProps } from './SoloRunner3D';
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';

type MoleKind = 'slime' | 'king' | 'bomb';

interface HoleSlot {
  index: number;
  x: number;
  z: number;
  active: boolean;
  kind: MoleKind;
  stayLeft: number;
  squishTimer: number;
  slimeGroup: THREE.Group;
  kingGroup: THREE.Group;
  bombGroup: THREE.Group;
}

const WHACK_DURATION_SEC = 45;

function createMiniMapleSlime(color: string, hasCrown: boolean): THREE.Group {
  const g = new THREE.Group();
  const mat = makeStandardMat(color, {
    roughness: 0.2,
    transparent: true,
    opacity: 0.9,
  });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), mat);
  body.scale.set(1.12, 0.88, 1.05);
  body.position.y = 0.36;
  g.add(body);

  // 물방울 안테나
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), mat);
  drop.position.set(0.08, 0.86, 0);
  g.add(drop);

  const eyeMat = makeStandardMat('#18181B');
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), eyeMat);
    eye.position.set(s * 0.16, 0.42, 0.43);
    g.add(eye);

    const blush = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      makeStandardMat('#FB7185', { transparent: true, opacity: 0.55 }),
    );
    blush.position.set(s * 0.26, 0.32, 0.39);
    g.add(blush);
  }

  if (hasCrown) {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.2, 0.16, 12),
      makeStandardMat('#FACC15', { metalness: 0.5, roughness: 0.25 }),
    );
    crown.position.y = 0.82;
    g.add(crown);
  }

  return g;
}

function createBombMesh(): THREE.Group {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 18, 16),
    makeStandardMat('#18181B', { roughness: 0.35 }),
  );
  ball.position.y = 0.42;
  g.add(ball);

  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.05, 8, 18),
    makeStandardMat('#EF4444'),
  );
  band.position.y = 0.42;
  g.add(band);

  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14),
    makeStandardMat('#FACC15'),
  );
  spark.position.set(0, 0.92, 0);
  g.add(spark);
  return g;
}

/**
 * S2 · 3D 메이플 슬라임 팡팡 (Three.js 3x3 Raycaster 두더지 잡기)
 * - 3x3 입체 초원 구멍에서 연두 슬라임(+10), 킹 슬라임(+30), 빨간 장난 폭탄(-10) 등장
 * - Raycaster 클릭/터치 시 말랑 납작 스쿼시 + 별 폭발 + 콤보 보너스
 * - 옆 코너에서 내 3D 캐릭터가 함께 응원!
 */
export function SoloWhack3D({ student, muted, onFinish }: SoloGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(WHACK_DURATION_SEC);
  const [hitNotice, setHitNotice] = useState<string>('통통 튀어나오는 3D 슬라임을 팡팡 눌러요!');
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(true);
  const spawnRippleRef = useRef(spawnRipple);
  spawnRippleRef.current = spawnRipple;

  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef<boolean>(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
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
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    const baseCamPos = new THREE.Vector3(0, 5.8, 6.4);
    camera.position.copy(baseCamPos);
    camera.lookAt(0, 0.3, 0);

    scene.add(new THREE.HemisphereLight('#FFFDF8', '#86EFAC', 1.15));
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.25);
    sun.position.set(4, 11, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    // 3x3 입체 초원 보드
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.6, 6.2),
      makeStandardMat('#BBF7D0', { roughness: 0.8 }),
    );
    board.position.y = -0.32;
    board.receiveShadow = true;
    scene.add(board);

    // 옆 코너에서 응원하는 내 3D 캐릭터
    const cheerRig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    cheerRig.root.scale.setScalar(0.68);
    cheerRig.root.position.set(-4.1, -0.1, 0.4);
    cheerRig.root.rotation.y = 0.65;
    scene.add(cheerRig.root);

    // 9개 구멍 & 슬라임/킹슬라임/폭탄 메쉬
    const holes: HoleSlot[] = [];
    const hitTargets: THREE.Object3D[] = [];
    const coords = [-1.85, 0, 1.85];

    let idx = 0;
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const x = coords[c];
        const z = coords[r];

        const holeRim = new THREE.Mesh(
          new THREE.TorusGeometry(0.64, 0.09, 10, 22),
          makeStandardMat('#92400E', { roughness: 0.85 }),
        );
        holeRim.rotation.x = Math.PI / 2;
        holeRim.position.set(x, 0.02, z);
        scene.add(holeRim);

        const holeDark = new THREE.Mesh(
          new THREE.CircleGeometry(0.6, 20),
          makeStandardMat('#18181B'),
        );
        holeDark.rotation.x = -Math.PI / 2;
        holeDark.position.set(x, 0.01, z);
        scene.add(holeDark);

        const slimeGroup = createMiniMapleSlime('#4ADE80', false);
        const kingGroup = createMiniMapleSlime('#FACC15', true);
        const bombGroup = createBombMesh();

        for (const g of [slimeGroup, kingGroup, bombGroup]) {
          // 초등 저학년을 위해 실제 모델보다 25% 넉넉한 투명 히트박스 추가
          const generousHitbox = new THREE.Mesh(
            new THREE.SphereGeometry(0.96, 10, 8),
            new THREE.MeshBasicMaterial({
              transparent: true,
              opacity: 0,
              depthWrite: false,
            }),
          );
          generousHitbox.position.y = 0.52;
          g.add(generousHitbox);

          g.position.set(x, -1.2, z);
          g.visible = false;
          g.userData.holeIndex = idx;
          g.traverse((child) => {
            child.userData.holeIndex = idx;
            if (child instanceof THREE.Mesh && child !== generousHitbox) {
              child.castShadow = true;
            }
          });
          scene.add(g);
          hitTargets.push(g);
        }

        holes.push({
          index: idx,
          x,
          z,
          active: false,
          kind: 'slime',
          stayLeft: 0,
          squishTimer: 0,
          slimeGroup,
          kingGroup,
          bombGroup,
        });
        idx += 1;
      }
    }

    // 3D 피격 별 파티클 풀
    const burstGroup = new THREE.Group();
    const burstStars: { mesh: THREE.Mesh; dir: THREE.Vector3 }[] = [];
    for (let i = 0; i < 6; i += 1) {
      const ang = (i / 6) * Math.PI * 2;
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14),
        makeStandardMat(i % 2 === 0 ? '#FACC15' : '#D94826'),
      );
      star.visible = false;
      burstGroup.add(star);
      burstStars.push({
        mesh: star,
        dir: new THREE.Vector3(Math.cos(ang), 1.1, Math.sin(ang)),
      });
    }
    scene.add(burstGroup);

    let burstLife = 0;
    let hitStopSec = 0;
    let shake = 0;
    let currentScore = 0;
    let currentCombo = 0;
    let caughtCount = 0;
    let spawnTimer = 0.45;
    let elapsedTotal = 0;
    let lastSecReported = WHACK_DURATION_SEC;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const projHelper = new THREE.Vector3();

    const handlePointerDown = (e: PointerEvent) => {
      if (finishedRef.current) return;
      e.preventDefault();
      spawnRippleRef.current(e.clientX, e.clientY, container);
      const rect = renderer.domElement.getBoundingClientRect();
      const tapX = e.clientX - rect.left;
      const tapY = e.clientY - rect.top;
      pointerNdc.x = (tapX / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -(tapY / Math.max(1, rect.height)) * 2 + 1;

      // 1) 현재 올라와 있는(active) 슬라임/폭탄만 Raycast (숨어있는 앞 구멍이 뒤 구멍 클릭을 막는 버그 제거!)
      const activeMeshes: THREE.Object3D[] = [];
      for (const h of holes) {
        if (!h.active || h.squishTimer > 0) continue;
        activeMeshes.push(
          h.kind === 'king' ? h.kingGroup : h.kind === 'bomb' ? h.bombGroup : h.slimeGroup,
        );
      }

      let hole: HoleSlot | null = null;
      if (activeMeshes.length > 0) {
        raycaster.setFromCamera(pointerNdc, camera);
        const intersects = raycaster.intersectObjects(activeMeshes, true);
        if (intersects.length > 0) {
          const hitIdx = intersects[0].object.userData.holeIndex;
          if (typeof hitIdx === 'number') {
            hole = holes[hitIdx] ?? null;
          }
        }
      }

      // 2) 자석 터치 보정: 살짝 빗나가도 76px 이내 가장 가까운 활성 타겟 자동 타격!
      if (!hole) {
        let bestDist = 76;
        for (const h of holes) {
          if (!h.active || h.squishTimer > 0) continue;
          projHelper.set(h.x, 0.5, h.z).project(camera);
          const sx = (projHelper.x * 0.5 + 0.5) * rect.width;
          const sy = (-projHelper.y * 0.5 + 0.5) * rect.height;
          const d = Math.hypot(sx - tapX, sy - tapY);
          if (d < bestDist) {
            bestDist = d;
            hole = h;
          }
        }
      }

      if (!hole || !hole.active || hole.squishTimer > 0) return;

      hole.squishTimer = 0.28;
      hole.stayLeft = 0;

      if (hole.kind === 'bomb') {
        currentScore = Math.max(0, currentScore - 10);
        currentCombo = 0;
        hitStopSec = 0.04;
        shake = 0.34;
        setScore(currentScore);
        setCombo(0);
        setHitNotice('앗! 장난 폭탄! (-10점)');
        playHitSfx(mutedRef.current);
      } else {
        currentCombo += 1;
        caughtCount += 1;
        const base = hole.kind === 'king' ? 30 : 10;
        const bonus = currentCombo >= 5 ? 5 : 0;
        currentScore += base + bonus;
        hitStopSec = 0.04;
        shake = hole.kind === 'king' ? 0.2 : 0.1;
        setScore(currentScore);
        setCombo(currentCombo);
        setHitNotice(
          hole.kind === 'king'
            ? `킹 슬라임 팡! +${base + bonus}점!`
            : `젤리 슬라임 팡! +${base + bonus}점!`,
        );
        playCollectSfx(currentCombo, mutedRef.current);

        burstGroup.position.set(hole.x, 0.55, hole.z);
        burstLife = 1.0;
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const detachResize = attachResponsiveResize(container, camera, renderer);

    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      if (finishedRef.current) return;
      const rawDt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;

      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        shake *= Math.exp(-10 * rawDt);
        camera.position.set(
          baseCamPos.x + (Math.random() - 0.5) * shake,
          baseCamPos.y + (Math.random() - 0.5) * shake,
          baseCamPos.z,
        );
        camera.lookAt(0, 0.3, 0);
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
        return;
      }

      const dt = rawDt;
      elapsedTotal += dt;

      const remaining = Math.max(0, Math.ceil(WHACK_DURATION_SEC - elapsedTotal));
      if (remaining !== lastSecReported) {
        lastSecReported = remaining;
        setTimeLeft(remaining);
        if (remaining <= 0) {
          finishedRef.current = true;
          playSoundEffect('finish', mutedRef.current);
          onFinishRef.current({
            score: currentScore,
            summary: `45초 동안 3D 슬라임 ${caughtCount}마리를 팡팡 잡았어요!`,
          });
          return;
        }
      }

      // 새 슬라임 팝업 스폰
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        const inactive = holes.filter((h) => !h.active && h.squishTimer <= 0);
        if (inactive.length > 0) {
          const picked = inactive[Math.floor(Math.random() * inactive.length)];
          const roll = Math.random();
          picked.kind = roll < 0.16 ? 'bomb' : roll < 0.34 ? 'king' : 'slime';
          picked.active = true;
          picked.stayLeft = Math.max(0.85, 1.55 - elapsedTotal * 0.012);
        }
        spawnTimer = Math.max(0.36, 0.72 - elapsedTotal * 0.006);
      }

      // 구멍별 슬라임 위치/스쿼시 업데이트
      for (const h of holes) {
        const activeMesh =
          h.kind === 'king'
            ? h.kingGroup
            : h.kind === 'bomb'
              ? h.bombGroup
              : h.slimeGroup;

        h.slimeGroup.visible = h.kind === 'slime' && (h.active || h.squishTimer > 0);
        h.kingGroup.visible = h.kind === 'king' && (h.active || h.squishTimer > 0);
        h.bombGroup.visible = h.kind === 'bomb' && (h.active || h.squishTimer > 0);

        if (h.squishTimer > 0) {
          h.squishTimer = Math.max(0, h.squishTimer - dt);
          activeMesh.scale.set(1.35, 0.35, 1.35);
          activeMesh.position.y = 0.05;
          if (h.squishTimer === 0) {
            h.active = false;
            activeMesh.scale.set(1, 1, 1);
            activeMesh.position.y = -1.2;
          }
        } else if (h.active) {
          h.stayLeft -= dt;
          activeMesh.position.y += (0.04 - activeMesh.position.y) * Math.min(1, dt * 14);
          activeMesh.scale.set(1, 1 + Math.sin(elapsedTotal * 8 + h.index) * 0.08, 1);
          if (h.stayLeft <= 0) {
            h.active = false;
            activeMesh.position.y = -1.2;
          }
        }
      }

      // 응원 캐릭터 모션
      cheerRig.root.position.y = -0.1 + Math.max(0, Math.sin(elapsedTotal * 4) * 0.12);
      cheerRig.rightArmPivot.rotation.z = Math.sin(elapsedTotal * 6) * 0.4 + 0.8;
      cheerRig.leftArmPivot.rotation.z = -Math.sin(elapsedTotal * 6) * 0.4 - 0.8;

      // 별 파티클 업데이트
      if (burstLife > 0) {
        burstLife = Math.max(0, burstLife - dt * 2.8);
        const p = 1 - burstLife;
        burstStars.forEach(({ mesh, dir }) => {
          mesh.visible = true;
          mesh.position.copy(dir).multiplyScalar(p * 1.35);
          mesh.scale.setScalar(Math.max(0.01, burstLife));
        });
      } else {
        burstStars.forEach(({ mesh }) => {
          mesh.visible = false;
        });
      }

      shake *= Math.exp(-12 * dt);
      camera.position.set(
        baseCamPos.x + (Math.random() - 0.5) * shake,
        baseCamPos.y + (Math.random() - 0.5) * shake,
        baseCamPos.z,
      );
      camera.lookAt(0, 0.3, 0);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      cheerRig.cancelFaceLoad();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      detachResize();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student]);

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#ECFDF5] select-none">
      {/* 상단 반투명 오버레이 HUD */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <span
          key={hitNotice}
          className="animate-pop-in font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-white/85 px-3.5 py-1 text-base text-[#4ADE80] backdrop-blur-xs sm:text-lg"
        >
          {hitNotice}
        </span>
        <div className="flex items-center gap-2 tabular-nums">
          {combo >= 3 && (
            <span className="animate-pop-in font-hud game-text-3d-sm rounded-full border-2 border-[#1e293b] bg-[#FACC15] px-3 py-0.5 text-sm text-white">
              {combo} COMBO!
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

      {/* 풀스크린 3D 캔버스 (Raycasting 직접 터치 + 25% 넉넉한 히트박스) */}
      <div
        ref={containerRef}
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 메이플 슬라임 팡팡 게임 화면"
      />

      <TouchGuideOverlay
        visible={showGuide}
        mode="tap"
        label="슬라임을 직접 톡톡!"
        ripples={ripples}
      />
    </div>
  );
}
