import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Heart, Star } from 'lucide-react';
import {
  playCollectSfx,
  playFeverStingerSfx,
  playGameOverSfx,
  playHitSfx,
  playSoundEffect,
  setBgmTempoMultiplier,
  startBgm,
  stopBgm,
} from '../../domain/sound';
import { disposeObject3D, makeStandardMat } from '../avatar3d/avatarBuilder';
import {
  attachResponsiveResize,
  CinemachineRig,
  createManagedTimerBag,
  createRescueHeartMesh,
  HitFlashManager,
  RigidBodyWorld,
  setupToyEnvironment,
  ToyParticleSystem,
  triggerHaptic,
} from '../gameEngine/toyEngine3d';
import { SoloFeverBar } from './SoloFeverBar';
import { getDifficultyTuning, type SoloGameProps } from './SoloRunner3D';
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';

type MoleType = 'helmet' | 'crown' | 'bomb';

interface MoleHole {
  index: number;
  x: number;
  z: number;
  active: boolean;
  kind: MoleType;
  stayLeft: number;
  squishTimer: number;
  helmetMesh: THREE.Group;
  crownMesh: THREE.Group;
  bombMesh: THREE.Group;
}

interface MolePopup {
  id: number;
  text: string;
  xPct: number;
  isHit?: boolean;
}

const TOTAL_SEC = 45;

function createMoleActor(kind: MoleType): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'bomb') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 16, 14),
      makeStandardMat('#1E293B', { roughness: 0.35 }),
    );
    body.position.y = 0.45;
    const fuse = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.32, 8),
      makeStandardMat('#FACC15'),
    );
    fuse.position.y = 0.95;
    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14),
      makeStandardMat('#EF4444', { emissive: '#F97316', emissiveIntensity: 0.9 }),
    );
    spark.position.y = 1.15;
    g.add(body, fuse, spark);
    return g;
  }

  const furColor = kind === 'crown' ? '#F59E0B' : '#A16207';
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.42, 0.72, 16),
    makeStandardMat(furColor, { roughness: 0.5 }),
  );
  body.position.y = 0.36;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 16, 14),
    makeStandardMat(furColor, { roughness: 0.45 }),
  );
  head.position.y = 0.72;
  const snout = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    makeStandardMat('#FDE68A', { roughness: 0.5 }),
  );
  snout.position.set(0, 0.68, 0.32);
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 10, 8),
    makeStandardMat('#FB7185'),
  );
  nose.position.set(0, 0.72, 0.46);
  g.add(body, head, snout, nose);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      makeStandardMat('#1e293b'),
    );
    eye.position.set(s * 0.14, 0.8, 0.33);
    g.add(eye);
  }

  if (kind === 'helmet') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.41, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      makeStandardMat('#38BDF8', { roughness: 0.25 }),
    );
    helmet.position.y = 0.76;
    g.add(helmet);
  } else {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.22, 0.26, 8),
      makeStandardMat('#FACC15', {
        emissive: '#F59E0B',
        emissiveIntensity: 0.35,
        metalness: 0.45,
      }),
    );
    crown.position.y = 1.14;
    g.add(crown);
  }
  return g;
}

/**
 * S11 · 3D 두더지 해머 대소동 (Whack-a-Mole Mania)
 * - 3×3 장난감 나무 상자 구멍에서 헬멧 두더지(10점)·황금 왕관 두더지(50점)·폭탄 두더지(-1하트) 팝업
 * - 직접 터치 시 거대한 3D 뿅망치가 내려치며 40ms 히트스톱 + 별 파편 폭발
 */
export function SoloMole3D({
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
  const [openingHook, setOpeningHook] = useState(true);
  const [rescueHint, setRescueHint] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [popups, setPopups] = useState<MolePopup[]>([]);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(true);

  const timersRef = useRef(createManagedTimerBag());
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const spawnRippleRef = useRef(spawnRipple);
  spawnRippleRef.current = spawnRipple;
  const finishedRef = useRef(false);
  const popupIdRef = useRef(1);

  const pushPopup = (text: string, worldX: number, isHit = false) => {
    const id = popupIdRef.current++;
    const xPct = Math.max(18, Math.min(82, ((worldX + 2.8) / 5.6) * 100));
    setPopups((prev) => [...prev.slice(-4), { id, text, xPct, isHit }]);
    timersRef.current.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 760);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const timers = createManagedTimerBag();
    timersRef.current = timers;
    finishedRef.current = false;
    setOpeningHook(true);
    setRescueHint(false);
    startBgm('jump', mutedRef.current);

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
      topColor: '#38BDF8',
      midColor: '#BAE6FD',
      horizonColor: '#FEF9C3',
      fogColor: '#ECFDF5',
      fogDensity: 0.012,
    });

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 80);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, 6.2, 6.4),
      new THREE.Vector3(0, 0.3, 0.2),
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const hitFlash = new HitFlashManager();

    // 3×3 장난감 나무 상자 보드
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.7, 6.2),
      makeStandardMat('#D97706', { roughness: 0.55 }),
    );
    board.position.y = -0.35;
    board.receiveShadow = true;
    scene.add(board);

    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.12, 5.8),
      makeStandardMat('#FDE68A', { roughness: 0.6 }),
    );
    topPlate.position.y = 0.04;
    topPlate.receiveShadow = true;
    scene.add(topPlate);

    const holes: MoleHole[] = [];
    const hitTargets: THREE.Object3D[] = [];
    let idx = 0;
    for (let rz = -1; rz <= 1; rz += 1) {
      for (let cx = -1; cx <= 1; cx += 1) {
        const x = cx * 1.75;
        const z = rz * 1.75;

        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.1, 10, 22),
          makeStandardMat('#92400E', { roughness: 0.5 }),
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.set(x, 0.12, z);
        scene.add(rim);

        const holeDark = new THREE.Mesh(
          new THREE.CircleGeometry(0.58, 20),
          makeStandardMat('#1E293B'),
        );
        holeDark.rotation.x = -Math.PI / 2;
        holeDark.position.set(x, 0.11, z);
        scene.add(holeDark);

        const helmetMesh = createMoleActor('helmet');
        const crownMesh = createMoleActor('crown');
        const bombMesh = createMoleActor('bomb');

        for (const m of [helmetMesh, crownMesh, bombMesh]) {
          // 25% 넉넉한 투명 터치 히트박스
          const hitbox = new THREE.Mesh(
            new THREE.SphereGeometry(0.95, 10, 8),
            new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
          );
          hitbox.position.y = 0.6;
          m.add(hitbox);

          m.position.set(x, -1.2, z);
          m.visible = false;
          m.userData.holeIndex = idx;
          m.traverse((child) => {
            child.userData.holeIndex = idx;
            if (child instanceof THREE.Mesh && child !== hitbox) {
              child.castShadow = true;
            }
          });
          scene.add(m);
          hitTargets.push(m);
        }

        holes.push({
          index: idx,
          x,
          z,
          active: false,
          kind: 'helmet',
          stayLeft: 0,
          squishTimer: 0,
          helmetMesh,
          crownMesh,
          bombMesh,
        });
        idx += 1;
      }
    }

    // 거대한 3D 장난감 뿅망치 (타격 위치에 나타나 쾅! 내려침)
    const hammerPivot = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 1.4, 10),
      makeStandardMat('#FACC15', { roughness: 0.35 }),
    );
    handle.position.set(0, 0.7, 0);
    const mallet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.05, 14),
      makeStandardMat('#EF4444', { roughness: 0.25 }),
    );
    mallet.rotation.z = Math.PI / 2;
    mallet.position.set(0, 1.4, 0);
    const malletCapL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.44, 0.14, 14),
      makeStandardMat('#FEF08A'),
    );
    malletCapL.rotation.z = Math.PI / 2;
    malletCapL.position.set(-0.52, 1.4, 0);
    const malletCapR = malletCapL.clone();
    malletCapR.position.x = 0.52;
    hammerPivot.add(handle, mallet, malletCapL, malletCapR);
    hammerPivot.visible = false;
    scene.add(hammerPivot);

    let hammerTimer = 0;
    let hitStopSec = 0;
    let currentScore = 0;
    let currentHearts = 3;
    let currentCombo = 0;
    let hitCount = 0;
    let isFever = false;
    let isOpeningHook = true;
    let rescueCount = 0;
    let rescueCooldown = 0;
    let activeRescue: { holeIndex: number; mesh: THREE.Group; stayLeft: number } | null = null;
    let spawnTimer = 0.48;
    let elapsedTotal = 0;
    let lastSecReported = TOTAL_SEC;

    // 오프닝 황금 훅(0~4.8초): 시작 직후 중앙 3개 구멍에 일반 + 황금 왕관 두더지 연속 등장!
    const openingSetup: Array<{ idx: number; kind: MoleType }> = [
      { idx: 3, kind: 'helmet' },
      { idx: 4, kind: 'crown' },
      { idx: 5, kind: 'helmet' },
    ];
    for (const item of openingSetup) {
      const targetHole = holes[item.idx];
      if (targetHole) {
        targetHole.kind = item.kind;
        targetHole.active = true;
        targetHole.stayLeft = 2.6;
      }
    }

    const spawnRescueHeart = () => {
      const available = holes.filter((h) => !h.active && h.squishTimer <= 0);
      if (available.length === 0) return;
      // 중앙 구멍(4번)이 비어 있으면 우선 선택
      const pick =
        available.find((h) => h.index === 4) ??
        available[Math.floor(Math.random() * available.length)];
      const mesh = createRescueHeartMesh();
      mesh.scale.setScalar(1.22);
      const hitbox = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 10, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
      );
      mesh.add(hitbox);
      mesh.position.set(pick.x, 0.72, pick.z);
      scene.add(mesh);
      activeRescue = { holeIndex: pick.index, mesh, stayLeft: 3.1 };
      rescueCount += 1;
      rescueCooldown = 9.5;
      setRescueHint(true);
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const projHelper = new THREE.Vector3();

    const onPointerDown = (e: PointerEvent) => {
      if (finishedRef.current) return;
      e.preventDefault();
      spawnRippleRef.current(e.clientX, e.clientY, container);
      const rect = renderer.domElement.getBoundingClientRect();
      const tapX = e.clientX - rect.left;
      const tapY = e.clientY - rect.top;
      pointerNdc.x = (tapX / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -(tapY / Math.max(1, rect.height)) * 2 + 1;

      // 0) DDA 회복 하트 터치/자석 스냅 판정
      if (activeRescue) {
        const rhHole = holes[activeRescue.holeIndex];
        raycaster.setFromCamera(pointerNdc, camera);
        const rhHits = raycaster.intersectObject(activeRescue.mesh, true);
        let pickedRescue = rhHits.length > 0;
        if (!pickedRescue && rhHole) {
          projHelper.set(rhHole.x, 0.72, rhHole.z).project(camera);
          const sx = (projHelper.x * 0.5 + 0.5) * rect.width;
          const sy = (-projHelper.y * 0.5 + 0.5) * rect.height;
          if (Math.hypot(sx - tapX, sy - tapY) < 86) {
            pickedRescue = true;
          }
        }
        if (pickedRescue && rhHole) {
          currentHearts = Math.min(3, currentHearts + 1);
          setHearts(currentHearts);
          cinemachine.addTrauma(0.3);
          particles.spawnBurst(
            new THREE.Vector3(rhHole.x, 0.85, rhHole.z),
            ['#FB7185', '#FACC15', '#FFFFFF'],
            22,
          );
          pushPopup('하트 회복!', rhHole.x);
          playSoundEffect('correct', mutedRef.current);
          triggerHaptic('fever');
          scene.remove(activeRescue.mesh);
          disposeObject3D(activeRescue.mesh);
          activeRescue = null;
          setRescueHint(false);
          return;
        }
      }

      // 1) 현재 올라와 있는(active) 두더지만 Raycast (숨어있는 메쉬가 클릭을 가로막는 버그 해결!)
      const activeMeshes: THREE.Object3D[] = [];
      for (const h of holes) {
        if (!h.active || h.squishTimer > 0) continue;
        activeMeshes.push(
          h.kind === 'crown' ? h.crownMesh : h.kind === 'bomb' ? h.bombMesh : h.helmetMesh,
        );
      }

      let hole: MoleHole | null = null;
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

      // 2) 초등 저학년 자석 터치 보정: 살짝 빗나가도 76px 이내 가장 가까운 활성 두더지 자동 스냅!
      if (!hole) {
        let bestDist = 76;
        for (const h of holes) {
          if (!h.active || h.squishTimer > 0) continue;
          projHelper.set(h.x, 0.55, h.z).project(camera);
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

      // 거대 3D 뿅망치 내려치기!
      hammerPivot.position.set(hole.x + 0.55, 0.2, hole.z + 0.45);
      hammerPivot.rotation.set(0, -0.3, 0.85);
      hammerPivot.visible = true;
      hammerTimer = 0.24;

      hole.squishTimer = 0.26;
      hole.stayLeft = 0;
      hitStopSec = 0.04; // 40ms 히트스톱!

      if (hole.kind === 'bomb') {
        currentHearts -= 1;
        currentCombo = 0;
        isFever = false;
        setFever(false);
        setCombo(0);
        setHearts(currentHearts);
        if (currentHearts === 1 && rescueCount < 2 && rescueCooldown <= 0) {
          rescueCooldown = 0.85;
        }
        setBgmTempoMultiplier(1.0);
        cinemachine.addTrauma(0.85);
        particles.spawnBurst(
          new THREE.Vector3(hole.x, 0.7, hole.z),
          ['#EF4444', '#1E293B', '#F97316'],
          22,
        );
        pushPopup('앗! 폭탄! 하트 -1', hole.x, true);
        playHitSfx(mutedRef.current);
        triggerHaptic('hit');
        if (currentHearts <= 0 && !finishedRef.current) {
          finishedRef.current = true;
          setBgmTempoMultiplier(1.0);
          stopBgm();
          playGameOverSfx(mutedRef.current);
          timers.setTimeout(() => {
            onFinishRef.current({
              score: currentScore,
              summary: `두더지 ${hitCount}마리 뿅망치 타격! · ${currentScore}점`,
            });
          }, 420);
        }
        return;
      }

      currentCombo += 1;
      hitCount += 1;
      setCombo(currentCombo);
      const enteredFever = currentCombo >= 5 && !isFever;
      if (enteredFever) {
        isFever = true;
        setFever(true);
        setBgmTempoMultiplier(1.15);
        playFeverStingerSfx(mutedRef.current);
        triggerHaptic('fever');
      } else {
        triggerHaptic('collect');
      }
      const base = hole.kind === 'crown' ? 50 : 10;
      const gained = base * (isFever ? 2 : 1);
      currentScore += gained;
      setScore(currentScore);

      const targetMesh = hole.kind === 'crown' ? hole.crownMesh : hole.helmetMesh;
      hitFlash.trigger(targetMesh, 0.08);
      cinemachine.addTrauma(hole.kind === 'crown' ? 0.52 : 0.28);
      particles.spawnBurst(
        new THREE.Vector3(hole.x, 0.8, hole.z),
        hole.kind === 'crown'
          ? ['#FACC15', '#FEF08A', '#FFFFFF']
          : ['#38BDF8', '#FACC15', '#4ADE80'],
        hole.kind === 'crown' ? 24 : 16,
      );
      pushPopup(
        enteredFever
          ? `피버 x2! +${gained}`
          : hole.kind === 'crown'
            ? `황금 두더지! +${gained}`
            : `뿅! +${gained}`,
        hole.x,
      );
      playCollectSfx(currentCombo, mutedRef.current);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    const detachResize = attachResponsiveResize(container, camera, renderer);

    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;

      hitFlash.update(rawDt);
      if (hitStopSec > 0) {
        hitStopSec = Math.max(0, hitStopSec - rawDt);
        cinemachine.update(rawDt, { x: 0, y: 0 });
        renderer.render(scene, camera);
        return;
      }

      const dt = rawDt;
      elapsedTotal += dt;
      if (isOpeningHook && elapsedTotal >= 4.8) {
        isOpeningHook = false;
        setOpeningHook(false);
      }
      if (rescueCooldown > 0) {
        rescueCooldown = Math.max(0, rescueCooldown - dt);
      }
      if (currentHearts === 1 && !activeRescue && rescueCount < 2 && rescueCooldown <= 0) {
        spawnRescueHeart();
      }
      if (activeRescue) {
        activeRescue.stayLeft -= dt;
        activeRescue.mesh.rotation.y += dt * 3.4;
        activeRescue.mesh.position.y = 0.72 + Math.sin(elapsedTotal * 5.6) * 0.12;
        if (activeRescue.stayLeft <= 0) {
          scene.remove(activeRescue.mesh);
          disposeObject3D(activeRescue.mesh);
          activeRescue = null;
          setRescueHint(false);
        }
      }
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
          summary: `두더지 ${hitCount}마리 뿅망치 타격! · ${currentScore}점`,
        });
        return;
      }

      // 뿅망치 스윙 복귀
      if (hammerTimer > 0) {
        hammerTimer = Math.max(0, hammerTimer - dt);
        const progress = 1 - hammerTimer / 0.24;
        hammerPivot.rotation.z = THREE.MathUtils.lerp(0.95, 0.12, Math.min(1, progress * 2.2));
        if (hammerTimer === 0) {
          hammerPivot.visible = false;
        }
      }

      // 두더지 리듬 스폰 (첫 4.8초간 폭탄 두더지 0% + 일반/황금 왕관 연속 등장!)
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        const inOpening = elapsedTotal < 4.8;
        const available = holes.filter(
          (h) => !h.active && h.squishTimer <= 0 && activeRescue?.holeIndex !== h.index,
        );
        if (available.length > 0) {
          const pick = available[Math.floor(Math.random() * available.length)];
          const r = Math.random();
          pick.kind = inOpening
            ? r < 0.45
              ? 'crown'
              : 'helmet'
            : r < 0.16
              ? 'bomb'
              : r < 0.34
                ? 'crown'
                : 'helmet';
          pick.active = true;
          pick.stayLeft = inOpening
            ? 1.75
            : Math.max(0.68, (1.45 - elapsedTotal * 0.01) * tuning.spawnMult);
        }
        spawnTimer = inOpening
          ? 0.42
          : Math.max(0.28, (0.64 - elapsedTotal * 0.005) * tuning.spawnMult);
      }

      for (const h of holes) {
        const activeMesh =
          h.kind === 'crown' ? h.crownMesh : h.kind === 'bomb' ? h.bombMesh : h.helmetMesh;
        h.helmetMesh.visible = h.kind === 'helmet' && (h.active || h.squishTimer > 0);
        h.crownMesh.visible = h.kind === 'crown' && (h.active || h.squishTimer > 0);
        h.bombMesh.visible = h.kind === 'bomb' && (h.active || h.squishTimer > 0);

        if (h.squishTimer > 0) {
          h.squishTimer = Math.max(0, h.squishTimer - dt);
          activeMesh.scale.set(1.38, 0.32, 1.38);
          activeMesh.position.y = 0.06;
          if (h.squishTimer === 0) {
            h.active = false;
            activeMesh.scale.set(1, 1, 1);
            activeMesh.position.y = -1.2;
          }
        } else if (h.active) {
          h.stayLeft -= dt;
          activeMesh.position.y += (0.06 - activeMesh.position.y) * Math.min(1, dt * 15);
          activeMesh.scale.set(1, 1 + Math.sin(elapsedTotal * 10 + h.index) * 0.06, 1);
          if (h.stayLeft <= 0) {
            h.active = false;
            activeMesh.position.y = -1.2;
          }
        }
      }

      physicsWorld.step(dt);
      particles.update(dt);
      cinemachine.setTargetFov(isFever ? 50 : 45);
      cinemachine.update(dt, { x: 0, y: 0 });
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      timers.clearAll();
      window.cancelAnimationFrame(rafId);
      setBgmTempoMultiplier(1.0);
      stopBgm();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      if (activeRescue) {
        scene.remove(activeRescue.mesh);
        disposeObject3D(activeRescue.mesh);
        activeRescue = null;
      }
      particles.dispose();
      detachResize();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student, tuning.spawnMult]);

  return (
    <div
      className={`relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-[#FEF9C3] select-none ${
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
        </div>

        <SoloFeverBar
          combo={combo}
          feverActive={fever}
          openingHookActive={openingHook}
          rescueHint={rescueHint}
        />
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
        className="h-full w-full cursor-pointer touch-none select-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
        aria-label="3D 두더지 해머 대소동 — 두더지를 직접 터치해 뿅망치로 내려칩니다"
      />

      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`animate-pop-in font-hud game-text-3d-sm pointer-events-none absolute top-1/4 z-20 -translate-x-1/2 whitespace-nowrap ${
            popup.isHit ? 'text-xl text-[#FB7185]' : 'text-xl text-[#FACC15]'
          }`}
          style={{ left: `${popup.xPct}%` }}
        >
          {popup.text}
        </div>
      ))}

      <TouchGuideOverlay
        visible={showGuide}
        mode="tap"
        label="두더지를 톡톡! 뿅망치 출동!"
        ripples={ripples}
      />
    </div>
  );
}
