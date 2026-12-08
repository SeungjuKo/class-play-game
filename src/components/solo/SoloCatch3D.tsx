import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, ArrowRight, Heart } from 'lucide-react';
import { getStudentEquipment } from '../../domain/shopCatalog';
import {
  playCollectSfx,
  playGameOverSfx,
  playHitSfx,
  playSoundEffect,
} from '../../domain/sound';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
} from '../avatar3d/avatarBuilder';
import type { SoloGameProps } from './SoloRunner3D';

type DropKind = 'star' | 'gem' | 'heart' | 'spike';

interface SkyDrop {
  kind: DropKind;
  mesh: THREE.Object3D;
  speedY: number;
  collected: boolean;
}

const CATCH_DURATION_SEC = 50;
const ARENA_HALF_X = 4.2;

/**
 * S3 · 3D 하늘 별 받기 (Three.js 60fps 3D 하늘 캐처)
 * - 내 3D 풀바디 캐릭터(build3DAvatarRig)가 좌우로 신나게 달리며 황금 별(+10)/다이아(+25)/하트(+1) 받기
 * - 검은 가시 공 회피 + 5연속 적중 피버 타임(별 2배!) + 50초 제한
 * - 하단 대형 터치 버튼 + 캔버스 터치 위치 직접 이동 + 키보드 ←/→
 */
export function SoloCatch3D({ student, muted, onFinish }: SoloGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState<number>(0);
  const [hearts, setHearts] = useState<number>(3);
  const [fever, setFever] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(CATCH_DURATION_SEC);

  const moveDirRef = useRef<number>(0);
  const targetXRef = useRef<number | null>(null);
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef<boolean>(false);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        targetXRef.current = null;
        moveDirRef.current = -1;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        targetXRef.current = null;
        moveDirRef.current = 1;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'a' ||
        e.key === 'A' ||
        e.key === 'ArrowRight' ||
        e.key === 'd' ||
        e.key === 'D'
      ) {
        moveDirRef.current = 0;
      }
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

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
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
    const camera = new THREE.PerspectiveCamera(42, width / canvasHeight, 0.1, 60);
    const baseCamPos = new THREE.Vector3(0, 3.1, 8.8);
    camera.position.copy(baseCamPos);
    camera.lookAt(0, 2.1, 0);

    scene.add(new THREE.HemisphereLight('#FFFDF8', '#86EFAC', 1.15));
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.25);
    sun.position.set(4, 11, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    // 3D 초원 무대 바닥
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 0.5, 3.8),
      makeStandardMat('#BBF7D0', { roughness: 0.8 }),
    );
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    scene.add(floor);

    // 내 3D 풀바디 캐릭터
    const rig = build3DAvatarRig({
      student,
      equipment: getStudentEquipment(student),
    });
    rig.root.scale.setScalar(0.8);
    rig.root.position.set(0, 0, 0);
    rig.root.traverse((c) => {
      if (c instanceof THREE.Mesh) c.castShadow = true;
    });
    scene.add(rig.root);

    const drops: SkyDrop[] = [];
    let spawnCooldown = 0.55;
    let currentScore = 0;
    let currentHearts = 3;
    let streak = 0;
    let caughtTotal = 0;
    let hitStopSec = 0;
    let shake = 0;
    let exprTimer = 0;
    let activeExpr: 'happy' | 'hit' = 'happy';
    let elapsedTotal = 0;
    let lastSecReported = CATCH_DURATION_SEC;

    const spawnDrop = () => {
      const roll = Math.random();
      const kind: DropKind =
        roll < 0.2
          ? 'spike'
          : roll < 0.28 && currentHearts < 3
            ? 'heart'
            : roll < 0.48
              ? 'gem'
              : 'star';

      let mesh: THREE.Object3D;
      if (kind === 'star') {
        mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.36),
          makeStandardMat('#FACC15', { metalness: 0.45, roughness: 0.22 }),
        );
      } else if (kind === 'gem') {
        mesh = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.34),
          makeStandardMat('#38BDF8', { metalness: 0.4, roughness: 0.18 }),
        );
      } else if (kind === 'heart') {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 14, 14),
          makeStandardMat('#F43F5E', { roughness: 0.25 }),
        );
      } else {
        mesh = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.38),
          makeStandardMat('#18181B', { roughness: 0.5 }),
        );
      }

      const x = (Math.random() * 2 - 1) * (ARENA_HALF_X - 0.3);
      mesh.castShadow = true;
      mesh.position.set(x, 6.4, 0);
      scene.add(mesh);
      drops.push({
        kind,
        mesh,
        speedY: 2.7 + Math.random() * 1.4 + elapsedTotal * 0.02,
        collected: false,
      });
    };

    const handleCanvasPointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ratio = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      targetXRef.current = Math.max(-ARENA_HALF_X, Math.min(ARENA_HALF_X, ratio * ARENA_HALF_X));
    };
    renderer.domElement.addEventListener('pointerdown', handleCanvasPointer);

    const handleResize = () => {
      if (!container) return;
      const nextW = Math.max(300, container.clientWidth || 640);
      camera.aspect = nextW / canvasHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, canvasHeight);
    };
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let prevNow = performance.now();

    const finishGame = (isGameOver = false) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      if (isGameOver) {
        playGameOverSfx(mutedRef.current);
      } else {
        playSoundEffect('finish', mutedRef.current);
      }
      onFinishRef.current({
        score: currentScore,
        summary: `하늘 별과 보석을 ${caughtTotal}개 받아냈어요!`,
      });
    };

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
        camera.lookAt(0, 2.1, 0);
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
        return;
      }

      const dt = rawDt;
      elapsedTotal += dt;

      const remaining = Math.max(0, Math.ceil(CATCH_DURATION_SEC - elapsedTotal));
      if (remaining !== lastSecReported) {
        lastSecReported = remaining;
        setTimeLeft(remaining);
        if (remaining <= 0) {
          finishGame();
          return;
        }
      }

      // 좌우 이동
      let vx = 0;
      if (moveDirRef.current !== 0) {
        vx = moveDirRef.current * 6.8;
      } else if (targetXRef.current !== null) {
        const diff = targetXRef.current - rig.root.position.x;
        if (Math.abs(diff) > 0.12) {
          vx = Math.sign(diff) * Math.min(7.2, Math.abs(diff) * 9);
        }
      }

      rig.root.position.x = Math.max(
        -ARENA_HALF_X,
        Math.min(ARENA_HALF_X, rig.root.position.x + vx * dt),
      );
      // 달리는 방향으로 몸 살짝 기울임
      rig.root.rotation.z = -vx * 0.032;
      const runCycle = Math.abs(vx) > 0.2 ? Math.sin(elapsedTotal * 14) : 0;
      rig.leftLegGroup.rotation.x = runCycle * 0.55;
      rig.rightLegGroup.rotation.x = -runCycle * 0.55;
      rig.rightArmPivot.rotation.z = 0.65 + runCycle * 0.25;
      rig.leftArmPivot.rotation.z = -0.65 - runCycle * 0.25;

      // 낙하물 스폰
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        spawnDrop();
        spawnCooldown = Math.max(0.38, 0.72 - elapsedTotal * 0.005);
      }

      // 낙하 및 받기 판정
      for (let i = drops.length - 1; i >= 0; i -= 1) {
        const d = drops[i];
        d.mesh.position.y -= d.speedY * dt;
        d.mesh.rotation.y += dt * 3.0;
        d.mesh.rotation.x += dt * 1.5;

        const dx = Math.abs(d.mesh.position.x - rig.root.position.x);
        const dy = Math.abs(d.mesh.position.y - 1.35);

        if (!d.collected && dx < 0.95 && dy < 0.95) {
          d.collected = true;
          if (d.kind === 'spike') {
            currentHearts -= 1;
            streak = 0;
            hitStopSec = 0.04;
            shake = 0.38;
            exprTimer = 0.65;
            activeExpr = 'hit';
            setHearts(currentHearts);
            setFever(false);
            playHitSfx(mutedRef.current);
            if (currentHearts <= 0) {
              finishGame(true);
              return;
            }
          } else if (d.kind === 'heart') {
            currentHearts = Math.min(3, currentHearts + 1);
            hitStopSec = 0.04;
            shake = 0.14;
            exprTimer = 0.55;
            activeExpr = 'happy';
            setHearts(currentHearts);
            playCollectSfx(streak + 2, mutedRef.current);
          } else {
            streak += 1;
            caughtTotal += 1;
            hitStopSec = 0.04;
            shake = d.kind === 'gem' ? 0.14 : 0.07;
            exprTimer = 0.5;
            activeExpr = 'happy';
            const isFeverNow = streak >= 5;
            setFever(isFeverNow);
            const base = d.kind === 'gem' ? 25 : 10;
            currentScore += isFeverNow ? base * 2 : base;
            setScore(currentScore);
            playCollectSfx(streak, mutedRef.current);
          }
        }

        if (d.collected || d.mesh.position.y < -0.3) {
          scene.remove(d.mesh);
          disposeObject3D(d.mesh);
          drops.splice(i, 1);
        }
      }

      // 실시간 표정 애니메이션
      if (exprTimer > 0) {
        exprTimer = Math.max(0, exprTimer - dt);
        rig.setExpression(activeExpr);
      } else if (elapsedTotal % 3.2 < 0.13) {
        rig.setExpression('blink');
      } else {
        rig.setExpression('idle');
      }

      shake *= Math.exp(-12 * dt);
      camera.position.set(
        baseCamPos.x + (Math.random() - 0.5) * shake,
        baseCamPos.y + (Math.random() - 0.5) * shake,
        baseCamPos.z,
      );
      camera.lookAt(0, 2.1, 0);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      rig.cancelFaceLoad();
      renderer.domElement.removeEventListener('pointerdown', handleCanvasPointer);
      window.removeEventListener('resize', handleResize);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student]);

  return (
    <div className="flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {[0, 1, 2].map((i) => (
              <Heart
                key={i}
                className={`h-5 w-5 ${
                  i < hearts
                    ? 'fill-[var(--accent)] text-[var(--accent)]'
                    : 'text-[var(--border)]'
                }`}
                aria-hidden="true"
              />
            ))}
          </div>
          {fever && (
            <span className="animate-action-pulse rounded border border-[var(--accent)] bg-[var(--accent)] px-2 py-0.5 text-xs font-extrabold text-white">
              FEVER 2배!
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-sm font-extrabold tabular-nums">
          <span className="text-[var(--accent)]">점수 {score}점</span>
          <span className="rounded border border-[#18181B] bg-[var(--bg)] px-2.5 py-0.5 text-[var(--text)]">
            {timeLeft}초
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded border-2 border-[#18181B] bg-[var(--bg)]">
        <div ref={containerRef} className="h-[360px] w-full touch-none" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onPointerDown={() => {
            targetXRef.current = null;
            moveDirRef.current = -1;
          }}
          onPointerUp={() => {
            moveDirRef.current = 0;
          }}
          onPointerLeave={() => {
            moveDirRef.current = 0;
          }}
          onPointerCancel={() => {
            moveDirRef.current = 0;
          }}
          className="inline-flex min-h-[72px] items-center justify-center gap-2 rounded border-2 border-[#18181B] bg-[var(--bg)] text-lg font-extrabold text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
        >
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          <span>왼쪽 달리기</span>
        </button>

        <button
          type="button"
          onPointerDown={() => {
            targetXRef.current = null;
            moveDirRef.current = 1;
          }}
          onPointerUp={() => {
            moveDirRef.current = 0;
          }}
          onPointerLeave={() => {
            moveDirRef.current = 0;
          }}
          onPointerCancel={() => {
            moveDirRef.current = 0;
          }}
          className="inline-flex min-h-[72px] items-center justify-center gap-2 rounded border-2 border-[#18181B] bg-[var(--bg)] text-lg font-extrabold text-[var(--text)] active:scale-95 active:bg-[var(--accent)] active:text-white"
        >
          <span>오른쪽 달리기</span>
          <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
