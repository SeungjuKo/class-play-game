import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RotateCcw, Trophy } from 'lucide-react';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
  type Avatar3DRig,
} from '../avatar3d/avatarBuilder';
import {
  attachResponsiveResize,
  RigidBodyWorld,
  setupToyEnvironment,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
import { CoinSvg } from '../ShopItemArt';
import type { TogetherLiveMeta, TogetherPlayer } from '../../transport/togetherRoom';

interface PartyCeremony3DProps {
  players: TogetherPlayer[];
  liveMeta?: TogetherLiveMeta;
  onReturnToLobby: () => void;
}

/**
 * 게임 종료 공통 3D 시상식 연출
 * - 개인/팀전: 1·2·3등 금·은·동 3D 시상대 위 아바타 축하 점프
 * - 협동전: 중앙 초대형 3D 반 전체 황금 트로피 세레머니
 */
export function PartyCeremony3D({
  players,
  liveMeta,
  onReturnToLobby,
}: PartyCeremony3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const top3 = sorted.slice(0, 3);
  const isCoop = Boolean(liveMeta?.isCoopVictory);
  const rewardCoins = liveMeta?.rewardCoins ?? 35;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    const width = Math.max(320, container.clientWidth || 720);
    const height = Math.max(240, container.clientHeight || 380);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    setupToyEnvironment(scene, {
      topColor: '#F59E0B',
      midColor: '#FDE68A',
      horizonColor: '#FFFBEB',
      fogColor: '#FEF3C7',
      fogDensity: 0.012,
    });

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    camera.position.set(0, 3.8, 9.2);
    camera.lookAt(0, 1.8, 0);

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 6.2, 0.5, 36),
      makeStandardMat('#FDE68A', { roughness: 0.5 }),
    );
    floor.position.y = -0.25;
    scene.add(floor);

    const rigs: Array<{ rig: Avatar3DRig; baseY: number; phase: number }> = [];
    let trophyGroup: THREE.Group | null = null;

    if (isCoop) {
      // 반 전체 협동 초대형 황금 트로피
      trophyGroup = new THREE.Group();
      const goldMat = makeStandardMat('#FACC15', {
        metalness: 0.55,
        roughness: 0.2,
        emissive: '#F59E0B',
        emissiveIntensity: 0.25,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.25, 0.5, 16), makeStandardMat('#92400E'));
      base.position.y = 0.25;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 1.2, 12), goldMat);
      stem.position.y = 1.05;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.55, 1.55, 18), goldMat);
      cup.position.y = 2.25;
      trophyGroup.add(base, stem, cup);
      scene.add(trophyGroup);

      players.slice(0, 6).forEach((p, idx) => {
        const ang = (idx / Math.max(1, Math.min(6, players.length))) * Math.PI * 2;
        const rig = build3DAvatarRig({
          student: {
            id: p.id === 's1' || p.id === 's2' || p.id === 's3' ? p.id : 's1',
            name: p.name,
            photoDataUrl: p.photoDataUrl,
            shirtColor: p.shirtColor,
            avatarTraits: p.avatarTraits,
            avatarMode: p.avatarMode,
            glbUrl: p.glbUrl,
          },
          equipment: p.equipment,
        });
        rig.root.scale.setScalar(0.7);
        rig.root.position.set(Math.cos(ang) * 3.1, 0, Math.sin(ang) * 2.2);
        scene.add(rig.root);
        rigs.push({ rig, baseY: 0, phase: idx * 0.6 });
      });
    } else {
      // 1·2·3등 금·은·동 3D 시상대
      const podiumSpecs = [
        { x: 0, h: 1.9, color: '#FACC15' }, // 1등 금
        { x: -2.2, h: 1.35, color: '#CBD5E1' }, // 2등 은
        { x: 2.2, h: 0.95, color: '#D97706' }, // 3등 동
      ];
      podiumSpecs.forEach((spec, idx) => {
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(1.85, spec.h, 1.6),
          makeStandardMat(spec.color, { roughness: 0.3, metalness: 0.25 }),
        );
        block.position.set(spec.x, spec.h / 2, 0);
        block.castShadow = true;
        scene.add(block);

        const winner = top3[idx];
        if (winner) {
          const rig = build3DAvatarRig({
            student: {
              id:
                winner.id === 's1' || winner.id === 's2' || winner.id === 's3'
                  ? winner.id
                  : 's1',
              name: winner.name,
              photoDataUrl: winner.photoDataUrl,
              shirtColor: winner.shirtColor,
              avatarTraits: winner.avatarTraits,
              avatarMode: winner.avatarMode,
              glbUrl: winner.glbUrl,
            },
            equipment: winner.equipment,
          });
          rig.root.scale.setScalar(idx === 0 ? 0.84 : 0.72);
          rig.root.position.set(spec.x, spec.h, 0);
          scene.add(rig.root);
          rigs.push({ rig, baseY: spec.h, phase: idx * 0.9 });
        }
      });
    }

    const detachResize = attachResponsiveResize(container, camera, renderer);
    let rafId = 0;
    let prevNow = performance.now();
    let burstTimer = 0.2;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      const t = now / 1000;

      if (trophyGroup) {
        trophyGroup.rotation.y = t * 1.4;
      }

      for (const item of rigs) {
        item.rig.root.position.y = item.baseY + Math.abs(Math.sin(t * 5.2 + item.phase)) * 0.45;
        item.rig.rightArmPivot.rotation.z = -2.4 + Math.sin(t * 10 + item.phase) * 0.3;
        item.rig.leftArmPivot.rotation.z = 2.4 - Math.sin(t * 10 + item.phase) * 0.3;
        item.rig.setExpression('happy');
      }

      burstTimer -= dt;
      if (burstTimer <= 0) {
        burstTimer = 0.75;
        particles.spawnBurst(
          new THREE.Vector3((Math.random() - 0.5) * 4, 3.6, 0),
          ['#FACC15', '#F472B6', '#38BDF8', '#4ADE80', '#FFFFFF'],
          16,
        );
      }

      physicsWorld.step(dt);
      particles.update(dt);
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      for (const r of rigs) r.rig.cancelFaceLoad();
      particles.dispose();
      detachResize();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [isCoop]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] border-[4px] border-[#1e293b] bg-[#FEF3C7] shadow-[0_6px_0_#1e293b]">
      {/* 상단 우승 타이틀 */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-col items-center gap-2 text-center">
        <div className="animate-pop-in inline-flex items-center gap-2 rounded-full border-[3.5px] border-[#1e293b] bg-[#FACC15] px-6 py-1.5 shadow-[0_5px_0_#1e293b]">
          <Trophy className="h-6 w-6 text-[#1e293b]" aria-hidden="true" />
          <span className="font-jua text-2xl text-[#1e293b] sm:text-3xl">
            {liveMeta?.winnerLabel || '멋진 경기였어요!'}
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1e293b] bg-white/95 px-4 py-1 text-sm font-extrabold text-[#B45309] shadow-[0_3px_0_#1e293b]">
          <CoinSvg size={18} />
          <span>모든 참여 학생 코인 +{rewardCoins} 지급 완료!</span>
        </span>
      </div>

      <div ref={containerRef} className="h-full w-full flex-1" />

      {/* 하단 1·2·3등 이름표 & 대기실 복귀 버튼 */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t-[4px] border-[#1e293b] bg-white/95 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {top3.map((p, idx) => (
            <span
              key={p.id}
              className={`rounded-full border-2 border-[#1e293b] px-3 py-1 text-sm font-extrabold text-[#1e293b] ${
                idx === 0 ? 'bg-[#FEF08A]' : idx === 1 ? 'bg-[#E2E8F0]' : 'bg-[#FDBA74]'
              }`}
            >
              {idx + 1}등 {p.name} ({p.score}점)
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={onReturnToLobby}
          className="toy-block-hud inline-flex h-12 items-center gap-1.5 bg-gradient-to-b from-[#4ADE80] to-[#16A34A] px-5 text-base font-bold text-white"
        >
          <RotateCcw className="h-5 w-5" aria-hidden="true" />
          <span>대기실로 돌아가기</span>
        </button>
      </div>
    </div>
  );
}
