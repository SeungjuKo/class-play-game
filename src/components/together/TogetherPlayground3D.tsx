import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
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
  SpringScalar,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
import type { TogetherPlayer } from '../../transport/togetherRoom';

interface TogetherPlayground3DProps {
  players: TogetherPlayer[];
}

interface ProjectedTag {
  id: string;
  name: string;
  isAi: boolean;
  xPct: number;
  yPct: number;
}

interface PlaygroundActor {
  player: TogetherPlayer;
  rig: Avatar3DRig;
  homeX: number;
  homeZ: number;
  posY: number;
  velY: number;
  landed: boolean;
  scaleSpring: SpringScalar;
  phaseOffset: number;
}

/**
 * 전자칠판(선생님) 3D 운동장 대기실 무대
 * - 입장한 학생·AI 친구의 실제 꾸민 3D 아바타(모자·상의·무기)가 하늘에서 퐁퐁 떨어져 착지!
 * - 착지 시 스쿼시&스트레치 + 반짝이 파티클 + 머리 위 실시간 이름표 표시
 */
export function TogetherPlayground3D({ players }: TogetherPlayground3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playersRef = useRef<TogetherPlayer[]>(players);
  playersRef.current = players;
  const [nameTags, setNameTags] = useState<ProjectedTag[]>([]);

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
    const height = Math.max(240, container.clientHeight || 360);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    setupToyEnvironment(scene, {
      topColor: '#38BDF8',
      midColor: '#BAE6FD',
      horizonColor: '#FEF9C3',
      fogColor: '#E0F2FE',
      fogDensity: 0.014,
    });

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 4.6, 10.2);
    camera.lookAt(0, 1.1, 0);

    // 3D 원형 초록 운동장 바닥 + 무지개 울타리
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 6.0, 0.7, 40),
      makeStandardMat('#4ADE80', { roughness: 0.6 }),
    );
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    scene.add(ground);

    const innerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.4, 0.04, 36),
      makeStandardMat('#86EFAC', { roughness: 0.7 }),
    );
    innerRing.position.y = 0.02;
    innerRing.receiveShadow = true;
    scene.add(innerRing);

    const centerStar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.05, 5),
      makeStandardMat('#FEF08A', { roughness: 0.5 }),
    );
    centerStar.position.y = 0.04;
    scene.add(centerStar);

    // 운동장 둘레 알록달록 장난감 기둥
    const postColors = ['#FB7185', '#FACC15', '#38BDF8', '#A78BFA', '#FB923C', '#34D399'];
    for (let i = 0; i < 12; i += 1) {
      const ang = (i / 12) * Math.PI * 2;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 0.9, 10),
        makeStandardMat(postColors[i % postColors.length], { roughness: 0.4 }),
      );
      post.position.set(Math.cos(ang) * 5.2, 0.45, Math.sin(ang) * 5.2);
      post.castShadow = true;
      scene.add(post);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 10),
        makeStandardMat('#FFFFFF', { roughness: 0.3 }),
      );
      cap.position.set(Math.cos(ang) * 5.2, 0.96, Math.sin(ang) * 5.2);
      scene.add(cap);
    }

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const actors = new Map<string, PlaygroundActor>();

    const computeHomePosition = (index: number, total: number) => {
      if (total <= 1) return { x: 0, z: 0.4 };
      const ringRadius = total <= 4 ? 2.1 : 3.2;
      const ang = (index / total) * Math.PI * 2 - Math.PI / 2;
      return {
        x: Math.cos(ang) * ringRadius,
        z: Math.sin(ang) * ringRadius * 0.72,
      };
    };

    const syncActors = () => {
      const list = playersRef.current;
      const activeIds = new Set(list.map((p) => p.id));

      // 퇴장한 플레이어 정리
      for (const [id, actor] of actors.entries()) {
        if (!activeIds.has(id)) {
          actor.rig.cancelFaceLoad();
          scene.remove(actor.rig.root);
          disposeObject3D(actor.rig.root);
          actors.delete(id);
        }
      }

      // 신규 입장 플레이어 하늘에서 퐁! 드롭 생성
      list.forEach((player, idx) => {
        const home = computeHomePosition(idx, list.length);
        const existing = actors.get(player.id);
        if (existing) {
          existing.homeX = home.x;
          existing.homeZ = home.z;
          existing.player = player;
          return;
        }

        const rig = build3DAvatarRig({
          student: {
            id: (player.id === 's1' || player.id === 's2' || player.id === 's3'
              ? player.id
              : 's1'),
            name: player.name,
            photoDataUrl: player.photoDataUrl,
            shirtColor: player.shirtColor,
            avatarTraits: player.avatarTraits,
          },
          equipment: player.equipment,
        });
        rig.root.scale.setScalar(0.76);
        rig.root.position.set(home.x, 6.2 + (idx % 3) * 0.8, home.z);
        scene.add(rig.root);

        actors.set(player.id, {
          player,
          rig,
          homeX: home.x,
          homeZ: home.z,
          posY: 6.2 + (idx % 3) * 0.8,
          velY: 0,
          landed: false,
          scaleSpring: new SpringScalar(0.76, 300, 14),
          phaseOffset: idx * 0.85,
        });
      });
    };

    const detachResize = attachResponsiveResize(container, camera, renderer);
    const projVec = new THREE.Vector3();
    let rafId = 0;
    let prevNow = performance.now();
    let lastTagSync = 0;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      const t = now / 1000;

      syncActors();

      const nextTags: ProjectedTag[] = [];

      for (const actor of actors.values()) {
        // 부드럽게 자기 자리로 정렬
        actor.rig.root.position.x += (actor.homeX - actor.rig.root.position.x) * Math.min(1, dt * 6);
        actor.rig.root.position.z += (actor.homeZ - actor.rig.root.position.z) * Math.min(1, dt * 6);

        if (!actor.landed) {
          actor.velY -= 26 * dt;
          actor.posY += actor.velY * dt;
          if (actor.posY <= 0) {
            actor.posY = 0;
            actor.velY = 0;
            actor.landed = true;
            actor.scaleSpring.impulse(-2.8);
            particles.spawnBurst(
              new THREE.Vector3(actor.homeX, 0.3, actor.homeZ),
              ['#FACC15', '#38BDF8', '#F472B6', '#FFFFFF'],
              14,
            );
          }
          actor.rig.root.position.y = actor.posY;
        } else {
          // 착지 후 신나게 통통 뛰며 손 흔들기
          const hop = Math.abs(Math.sin(t * 4.2 + actor.phaseOffset)) * 0.24;
          actor.rig.root.position.y = hop;
          actor.rig.rightArmPivot.rotation.z = -2.2 + Math.sin(t * 9 + actor.phaseOffset) * 0.45;
          actor.rig.leftArmPivot.rotation.z = 0.5 + Math.cos(t * 5 + actor.phaseOffset) * 0.2;
          actor.rig.root.rotation.y = Math.sin(t * 1.6 + actor.phaseOffset) * 0.35;
        }

        const sc = Math.max(0.45, actor.scaleSpring.step(dt));
        actor.rig.root.scale.setScalar(sc);
        actor.rig.setExpression(t % 3.4 < 0.14 ? 'blink' : 'happy');

        // 3D 머리 위 좌표 → 화면 비율 투영
        projVec.set(
          actor.rig.root.position.x,
          actor.rig.root.position.y + 2.35,
          actor.rig.root.position.z,
        );
        projVec.project(camera);
        nextTags.push({
          id: actor.player.id,
          name: actor.player.name,
          isAi: actor.player.isAi,
          xPct: Math.max(8, Math.min(92, (projVec.x * 0.5 + 0.5) * 100)),
          yPct: Math.max(10, Math.min(86, (-projVec.y * 0.5 + 0.5) * 100)),
        });
      }

      if (now - lastTagSync > 55) {
        lastTagSync = now;
        setNameTags(nextTags);
      }

      physicsWorld.step(dt);
      particles.update(dt);
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      for (const actor of actors.values()) {
        actor.rig.cancelFaceLoad();
      }
      particles.dispose();
      detachResize();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative h-full min-h-[240px] w-full overflow-hidden rounded-[22px] border-[4px] border-[#1e293b] bg-gradient-to-b from-[#38BDF8] via-[#BAE6FD] to-[#FEF9C3] shadow-[0_6px_0_#1e293b]">
      <div ref={containerRef} className="h-full w-full" />

      {/* 3D 아바타 머리 위 실시간 이름표 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {nameTags.map((tag) => (
          <div
            key={tag.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${tag.xPct}%`, top: `${tag.yPct}%` }}
          >
            <span
              className={`inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap shadow-[0_2px_0_#1e293b] sm:text-sm ${
                tag.isAi ? 'bg-[#FEF08A] text-[#1e293b]' : 'bg-white text-[#1e293b]'
              }`}
            >
              {tag.isAi && (
                <span className="rounded bg-[#7C3AED] px-1 text-[10px] text-white">AI</span>
              )}
              <span>{tag.name}</span>
            </span>
          </div>
        ))}
      </div>

      {players.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-2xl border-[3px] border-[#1e293b] bg-white/92 px-5 py-2.5 text-center shadow-[0_5px_0_#1e293b]">
            <p className="font-jua text-lg text-[#1e293b] sm:text-xl">
              학생들이 방 번호로 입장하면 여기 퐁퐁 떨어져요!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
