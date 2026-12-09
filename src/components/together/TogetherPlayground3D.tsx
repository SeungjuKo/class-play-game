import { useEffect, useRef, useState, type MutableRefObject } from 'react';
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
import type {
  LobbyEmoteKind,
  TogetherPlayer,
} from '../../transport/togetherRoom';
import type { QueuedPartyAction } from './PartyHostStage3D';

interface TogetherPlayground3DProps {
  players: TogetherPlayer[];
  actionQueueRef?: MutableRefObject<QueuedPartyAction[]>;
}

interface ProjectedTag {
  id: string;
  name: string;
  isAi: boolean;
  xPct: number;
  yPct: number;
  emoteLabel?: string;
}

interface PlaygroundActor {
  player: TogetherPlayer;
  rig: Avatar3DRig;
  homeX: number;
  homeZ: number;
  posX: number;
  posZ: number;
  velX: number;
  velZ: number;
  moveHoldSec: number;
  facingY: number;
  posY: number;
  velY: number;
  landed: boolean;
  scaleSpring: SpringScalar;
  phaseOffset: number;
  activeEmote: LobbyEmoteKind | null;
  emoteTimer: number;
  backflipProgress: number;
  tearParticleTimer: number;
}

const EMOTE_BUBBLE_TEXT: Record<LobbyEmoteKind, string> = {
  jump: '점프! ✨',
  laugh: '하하하! 😄',
  cry: '으앙! 😢',
  backflip: '백덤블링! 🤸',
  cheer: '만세! 🙌',
};

/**
 * 전자칠판(선생님) 3D 운동장 대기실 무대
 * - 입장한 학생·AI 친구의 3D 아바타가 하늘에서 퐁퐁 떨어져 착지!
 * - 학생들이 자기 태블릿에서 보낸 이동(앞뒤좌우)·점프·웃음·눈물·백덤블링·만세를 실시간 3D로 재생!
 */
export function TogetherPlayground3D({
  players,
  actionQueueRef,
}: TogetherPlayground3DProps) {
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

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    camera.position.set(0, 6.2, 12.6);
    camera.lookAt(0, 0.85, 0);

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

      for (const [id, actor] of actors.entries()) {
        if (!activeIds.has(id)) {
          actor.rig.cancelFaceLoad();
          scene.remove(actor.rig.root);
          disposeObject3D(actor.rig.root);
          actors.delete(id);
        }
      }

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
            avatarMode: player.avatarMode,
            glbUrl: player.glbUrl,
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
          posX: home.x,
          posZ: home.z,
          velX: 0,
          velZ: 0,
          moveHoldSec: 0,
          facingY: 0,
          posY: 6.2 + (idx % 3) * 0.8,
          velY: 0,
          landed: false,
          scaleSpring: new SpringScalar(0.76, 300, 14),
          phaseOffset: idx * 0.85,
          activeEmote: null,
          emoteTimer: 0,
          backflipProgress: 0,
          tearParticleTimer: 0,
        });
      });
    };

    const drainLobbyActions = () => {
      if (!actionQueueRef || actionQueueRef.current.length === 0) return;
      const batch = actionQueueRef.current.splice(0, actionQueueRef.current.length);
      for (const item of batch) {
        const actor = actors.get(item.playerId);
        if (!actor || !actor.landed) continue;

        if (item.action.kind === 'LOBBY_MOVE') {
          const { dx, dz } = item.action;
          const mag = Math.hypot(dx, dz);
          if (mag > 0.08) {
            actor.velX = Math.max(-1, Math.min(1, dx)) * 4.2;
            actor.velZ = Math.max(-1, Math.min(1, dz)) * 4.2;
            actor.moveHoldSec = 0.65;
            actor.facingY = Math.atan2(actor.velX, actor.velZ);
          } else {
            actor.velX = 0;
            actor.velZ = 0;
            actor.moveHoldSec = 0;
          }
        } else if (item.action.kind === 'LOBBY_EMOTE') {
          const emote = item.action.emote;
          actor.activeEmote = emote;
          actor.emoteTimer = emote === 'backflip' ? 0.95 : 1.75;
          actor.scaleSpring.impulse(2.2);

          if (emote === 'jump') {
            actor.velY = 9.2;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 0.2, actor.posZ),
              ['#FFFFFF', '#BAE6FD', '#FEF08A'],
              10,
            );
          } else if (emote === 'backflip') {
            actor.velY = 11.4;
            actor.backflipProgress = 0.001;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 0.8, actor.posZ),
              ['#FACC15', '#F472B6', '#38BDF8', '#4ADE80'],
              20,
            );
          } else if (emote === 'laugh') {
            actor.velY = 5.4;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 1.5, actor.posZ),
              ['#FACC15', '#FEF08A', '#FB7185'],
              14,
            );
          } else if (emote === 'cry') {
            actor.tearParticleTimer = 0;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 1.45, actor.posZ),
              ['#38BDF8', '#7DD3FC', '#E0F2FE'],
              14,
            );
          } else if (emote === 'cheer') {
            actor.velY = 6.8;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 1.5, actor.posZ),
              ['#4ADE80', '#FACC15', '#A78BFA', '#FB7185'],
              16,
            );
          }
        }
      }
    };

    const detachResize = attachResponsiveResize(container, camera, renderer);
    const projVec = new THREE.Vector3();
    let rafId = 0;
    let prevNow = performance.now();
    let lastTagSync = 0;

    const clampInsideView = (actor: PlaygroundActor) => {
      // 1) NaN / Infinity 원천 방어
      if (!Number.isFinite(actor.posX)) actor.posX = actor.homeX;
      if (!Number.isFinite(actor.posZ)) actor.posZ = actor.homeZ;
      if (!Number.isFinite(actor.posY)) actor.posY = 0;

      // 2) 원형 운동장 물리 안전 경계 (앞쪽 +Z는 카메라에 너무 가까워지지 않게 2.8로 제한)
      actor.posZ = Math.max(-3.5, Math.min(2.8, actor.posZ));
      const maxXByAspect = Math.max(2.3, Math.min(3.9, camera.aspect * 2.55));
      actor.posX = Math.max(-maxXByAspect, Math.min(maxXByAspect, actor.posX));

      const distFromCenter = Math.hypot(actor.posX, actor.posZ);
      if (distFromCenter > 3.95) {
        actor.posX = (actor.posX / distFromCenter) * 3.95;
        actor.posZ = (actor.posZ / distFromCenter) * 3.95;
      }

      // 3) 실시간 카메라 Frustum NDC 투영 안전 경계 검증 (화면 좌우/상하 밖으로 절대 이탈 불가)
      projVec.set(actor.posX, 1.0, actor.posZ).project(camera);
      if (Math.abs(projVec.x) > 0.84) {
        actor.posX *= 0.84 / Math.abs(projVec.x);
      }
      if (projVec.y < -0.78) {
        actor.posZ -= 0.18;
      } else if (projVec.y > 0.78) {
        actor.posZ += 0.18;
      }
    };

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      const t = now / 1000;

      syncActors();
      drainLobbyActions();

      const nextTags: ProjectedTag[] = [];

      for (const actor of actors.values()) {
        if (!actor.landed) {
          actor.velY -= 26 * dt;
          actor.posY += actor.velY * dt;
          if (actor.posY <= 0) {
            actor.posY = 0;
            actor.velY = 0;
            actor.landed = true;
            actor.scaleSpring.impulse(-2.8);
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 0.3, actor.posZ),
              ['#FACC15', '#38BDF8', '#F472B6', '#FFFFFF'],
              14,
            );
          }
          clampInsideView(actor);
          actor.rig.root.position.set(actor.posX, actor.posY, actor.posZ);
        } else {
          // 1) 태블릿 조이스틱 이동 처리 (카메라 화면 안쪽 안전 경계 100% 보장)
          const isMoving = actor.moveHoldSec > 0 && Math.hypot(actor.velX, actor.velZ) > 0.1;
          if (actor.moveHoldSec > 0) {
            actor.moveHoldSec = Math.max(0, actor.moveHoldSec - dt);
            actor.posX += actor.velX * dt;
            actor.posZ += actor.velZ * dt;
          }
          clampInsideView(actor);

          // 2) 수직 점프/백덤블링 물리
          if (actor.posY > 0 || actor.velY > 0) {
            actor.velY -= 28 * dt;
            actor.posY = Math.max(0, actor.posY + actor.velY * dt);
            if (actor.posY === 0) actor.velY = 0;
          }

          // 3) 백덤블링 360도 공중제비 회전
          if (actor.backflipProgress > 0) {
            actor.backflipProgress = Math.min(1, actor.backflipProgress + dt * 1.65);
            actor.rig.root.rotation.x = -actor.backflipProgress * Math.PI * 2;
            if (actor.backflipProgress >= 1) {
              actor.backflipProgress = 0;
              actor.rig.root.rotation.x = 0;
              actor.scaleSpring.impulse(-2.0);
            }
          } else {
            actor.rig.root.rotation.x = 0;
          }

          // 4) 감정표현 타이머 및 파티클
          if (actor.emoteTimer > 0) {
            actor.emoteTimer = Math.max(0, actor.emoteTimer - dt);
            if (actor.activeEmote === 'cry') {
              actor.tearParticleTimer -= dt;
              if (actor.tearParticleTimer <= 0) {
                actor.tearParticleTimer = 0.24;
                particles.spawnBurst(
                  new THREE.Vector3(actor.posX, 1.35, actor.posZ + 0.25),
                  ['#38BDF8', '#BAE6FD'],
                  4,
                );
              }
            }
            if (actor.emoteTimer === 0) {
              actor.activeEmote = null;
            }
          }

          // 5) 포즈 & 팔다리 애니메이션
          const idleHop = isMoving
            ? Math.abs(Math.sin(t * 11)) * 0.16
            : actor.activeEmote === 'laugh'
              ? Math.abs(Math.sin(t * 10)) * 0.22
              : Math.abs(Math.sin(t * 4.0 + actor.phaseOffset)) * 0.14;

          actor.rig.root.position.set(actor.posX, actor.posY + idleHop, actor.posZ);

          if (isMoving) {
            actor.rig.root.rotation.y +=
              (actor.facingY - actor.rig.root.rotation.y) * Math.min(1, dt * 12);
            const swing = Math.sin(t * 12);
            actor.rig.leftLegGroup.rotation.x = swing * 0.7;
            actor.rig.rightLegGroup.rotation.x = -swing * 0.7;
            actor.rig.leftArmPivot.rotation.set(-swing * 0.6, 0, -0.15);
            actor.rig.rightArmPivot.rotation.set(swing * 0.6, 0, 0.15);
          } else {
            actor.rig.leftLegGroup.rotation.x = 0;
            actor.rig.rightLegGroup.rotation.x = 0;
            actor.rig.root.rotation.y =
              actor.facingY + Math.sin(t * 1.5 + actor.phaseOffset) * 0.22;

            if (actor.activeEmote === 'cheer' || actor.activeEmote === 'laugh') {
              actor.rig.rightArmPivot.rotation.set(0, 0, 2.45 + Math.sin(t * 12) * 0.35);
              actor.rig.leftArmPivot.rotation.set(0, 0, -2.45 - Math.sin(t * 12) * 0.35);
            } else if (actor.activeEmote === 'cry') {
              actor.rig.rightArmPivot.rotation.set(-0.9, 0, 0.35);
              actor.rig.leftArmPivot.rotation.set(-0.9, 0, -0.35);
            } else {
              actor.rig.rightArmPivot.rotation.set(0, 0, -2.2 + Math.sin(t * 9 + actor.phaseOffset) * 0.4);
              actor.rig.leftArmPivot.rotation.set(0, 0, 0.45 + Math.cos(t * 5 + actor.phaseOffset) * 0.2);
            }
          }

          if (actor.rig.isGlb) {
            actor.rig.updateGlbMotion(
              dt,
              actor.backflipProgress > 0 || actor.posY > 0.2
                ? 'jump'
                : isMoving
                  ? 'walk'
                  : actor.activeEmote === 'cheer' || actor.activeEmote === 'laugh'
                    ? 'happy'
                    : 'idle',
            );
          }
        }

        const sc = Math.max(0.45, actor.scaleSpring.step(dt));
        actor.rig.root.scale.setScalar(sc);
        actor.rig.setExpression(
          actor.activeEmote === 'cry'
            ? 'hit'
            : actor.posY > 0.25 || actor.activeEmote === 'backflip'
              ? 'jump'
              : t % 3.4 < 0.14
                ? 'blink'
                : 'happy',
        );

        projVec.set(
          actor.rig.root.position.x,
          actor.rig.root.position.y + 2.38,
          actor.rig.root.position.z,
        );
        projVec.project(camera);
        nextTags.push({
          id: actor.player.id,
          name: actor.player.name,
          isAi: actor.player.isAi,
          xPct: Math.max(8, Math.min(92, (projVec.x * 0.5 + 0.5) * 100)),
          yPct: Math.max(10, Math.min(86, (-projVec.y * 0.5 + 0.5) * 100)),
          emoteLabel:
            actor.activeEmote && actor.emoteTimer > 0
              ? EMOTE_BUBBLE_TEXT[actor.activeEmote]
              : undefined,
        });
      }

      physicsWorld.step(dt);
      particles.update(dt);
      renderer.render(scene, camera);

      if (now - lastTagSync > 55) {
        lastTagSync = now;
        setNameTags(nextTags);
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      detachResize();
      for (const actor of actors.values()) {
        actor.rig.cancelFaceLoad();
        disposeObject3D(actor.rig.root);
      }
      actors.clear();
      particles.dispose();
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [actionQueueRef]);

  return (
    <div className="relative h-full min-h-[260px] w-full overflow-hidden rounded-[24px] border-[4px] border-[#1e293b] bg-gradient-to-b from-[#7DD3FC] via-[#E0F2FE] to-[#DCFCE7] shadow-[0_8px_0_#1e293b]">
      <div ref={containerRef} className="h-full w-full" />

      {/* 3D 아바타 머리 위 실시간 이름표 + 감정 말풍선 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {nameTags.map((tag) => (
          <div
            key={tag.id}
            className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center gap-1"
            style={{ left: `${tag.xPct}%`, top: `${tag.yPct}%` }}
          >
            {tag.emoteLabel && (
              <span className="animate-pop-in rounded-full border-[2.5px] border-[#1e293b] bg-white px-3 py-0.5 font-jua text-sm text-[#1e293b] whitespace-nowrap shadow-[0_3px_0_#1e293b]">
                {tag.emoteLabel}
              </span>
            )}
            <span
              className={`rounded-full border-[2.5px] border-[#1e293b] px-2.5 py-0.5 font-jua text-sm whitespace-nowrap shadow-[0_3px_0_#1e293b] ${
                tag.isAi
                  ? 'bg-[#FEF08A] text-[#1e293b]'
                  : 'bg-white text-[#1e293b]'
              }`}
            >
              {tag.name}
            </span>
          </div>
        ))}
      </div>

      {/* 입장 대기 안내 (학생 0명일 때) */}
      {players.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
          <div className="animate-bubble-gentle-float rounded-[24px] border-[4px] border-[#1e293b] bg-white/95 px-6 py-3.5 text-center shadow-[0_6px_0_#1e293b]">
            <p className="font-jua text-xl text-[#1e293b] sm:text-2xl">
              학생들이 방 번호로 들어오면 하늘에서 퐁퐁 떨어져요!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
