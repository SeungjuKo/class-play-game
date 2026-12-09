import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Clock, Flame, Sparkles, Trophy } from 'lucide-react';
import {
  playCollectSfx,
  playFeverStingerSfx,
  playHitSfx,
  playJumpSfx,
  playSoundEffect,
  setBgmTempoMultiplier,
  startBgm,
  stopBgm,
} from '../../domain/sound';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
  type Avatar3DRig,
} from '../avatar3d/avatarBuilder';
import {
  attachResponsiveResize,
  CinemachineRig,
  RigidBodyWorld,
  setupToyEnvironment,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
import type {
  PartyActionPayload,
  TogetherGameId,
  TogetherLiveMeta,
  TogetherPlayer,
} from '../../transport/togetherRoom';

export interface QueuedPartyAction {
  playerId: string;
  action: PartyActionPayload;
}

interface PartyHostStage3DProps {
  gameId: TogetherGameId;
  players: TogetherPlayer[];
  actionQueueRef: React.MutableRefObject<QueuedPartyAction[]>;
  muted: boolean;
  frozen?: boolean;
  onSyncState: (liveMeta: TogetherLiveMeta, updatedPlayers: TogetherPlayer[]) => void;
  onFinishMatch: (liveMeta: TogetherLiveMeta, finalPlayers: TogetherPlayer[]) => void;
}

const MATCH_DURATION_SEC = 38;
const BRIDGE_ZONES = [
  { label: '빨강 ★', color: '#EF4444', x: -3.2, z: -1.6 },
  { label: '노랑 ●', color: '#FACC15', x: 3.2, z: -1.6 },
  { label: '초록 ▲', color: '#22C55E', x: -3.2, z: 2.2 },
  { label: '파랑 ■', color: '#38BDF8', x: 3.2, z: 2.2 },
] as const;

/**
 * 선생님 전자칠판(호스트) 8종 3D 멀티플레이 경기장 & 실시간 전광판 중계
 */
export function PartyHostStage3D({
  gameId,
  players,
  actionQueueRef,
  muted,
  frozen = false,
  onSyncState,
  onFinishMatch,
}: PartyHostStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hudMeta, setHudMeta] = useState<TogetherLiveMeta>({
    timeLeft: MATCH_DURATION_SEC,
    coopProgress: gameId === 'boss' ? 100 : 0,
    tugOffset: 0,
    redLightState: 'green',
    bombHolderId: null,
    bombTimer: 8,
    safeZone: 0,
    bridgeCountdown: 10,
    bridgeRound: 1,
  });
  const [bannerText, setBannerText] = useState<string>('');
  const [isGoldenTime, setIsGoldenTime] = useState<boolean>(false);
  const [isRubberBandWindow, setIsRubberBandWindow] = useState<boolean>(false);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;
  const onSyncRef = useRef(onSyncState);
  onSyncRef.current = onSyncState;
  const onFinishRef = useRef(onFinishMatch);
  onFinishRef.current = onFinishMatch;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setIsGoldenTime(false);
    setIsRubberBandWindow(false);
    setBgmTempoMultiplier(1.0);
    startBgm(gameId === 'boss' ? 'rocket' : 'jump', mutedRef.current);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    const width = Math.max(320, container.clientWidth || 800);
    const height = Math.max(260, container.clientHeight || 460);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const isSpace = gameId === 'boss';
    setupToyEnvironment(scene, {
      topColor: isSpace ? '#1E1B4B' : '#38BDF8',
      midColor: isSpace ? '#312E81' : '#BAE6FD',
      horizonColor: isSpace ? '#4C1D95' : '#FEF9C3',
      fogColor: isSpace ? '#1E1B4B' : '#E0F2FE',
      fogDensity: 0.011,
    });

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 120);
    const cinemachine = new CinemachineRig(
      camera,
      new THREE.Vector3(0, gameId === 'territory' || gameId === 'bridge' ? 8.6 : 5.6, 11.4),
      new THREE.Vector3(0, 1.0, 0),
    );

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);

    // 중반(18~24초) 하위권 '황금 별 부스터' 공유 3D 황금 링 리소스 (언마운트 시 dispose 필수)
    const auraTorusGeo = new THREE.TorusGeometry(0.68, 0.08, 10, 28);
    const auraStarGeo = new THREE.OctahedronGeometry(0.14);
    const auraGoldMat = makeStandardMat('#FACC15', {
      emissive: '#F59E0B',
      emissiveIntensity: 0.78,
      roughness: 0.2,
      metalness: 0.35,
    });

    // 플레이어 초기화 (팀 자동 분배 등)
    const simPlayers: Array<{
      data: TogetherPlayer;
      rig: Avatar3DRig;
      auraGroup: THREE.Group;
      x: number;
      y: number;
      z: number;
      vy: number;
      moving: boolean;
      zone: number;
      aiTimer: number;
      knocked: boolean;
      scoreCarry: number;
      territoryBonus: number;
    }> = players.map((p, idx) => {
      const team: 'blue' | 'white' = idx % 2 === 0 ? 'blue' : 'white';
      const rig = build3DAvatarRig({
        student: {
          id: p.id === 's1' || p.id === 's2' || p.id === 's3' ? p.id : 's1',
          name: p.name,
          photoDataUrl: p.photoDataUrl,
          shirtColor: gameId === 'tug' ? (team === 'blue' ? '#2563EB' : '#F8FAFC') : p.shirtColor,
          avatarTraits: p.avatarTraits,
          avatarMode: p.avatarMode,
          glbUrl: p.glbUrl,
        },
        equipment: p.equipment,
      });
      rig.root.scale.setScalar(0.72);
      scene.add(rig.root);

      const auraGroup = new THREE.Group();
      const ringMesh = new THREE.Mesh(auraTorusGeo, auraGoldMat);
      ringMesh.rotation.x = Math.PI / 2;
      auraGroup.add(ringMesh);
      for (let sIdx = 0; sIdx < 3; sIdx += 1) {
        const angle = (sIdx / 3) * Math.PI * 2;
        const starOrb = new THREE.Mesh(auraStarGeo, auraGoldMat);
        starOrb.position.set(Math.cos(angle) * 0.68, 0.06, Math.sin(angle) * 0.68);
        auraGroup.add(starOrb);
      }
      auraGroup.visible = false;
      scene.add(auraGroup);

      let startX = (idx - (players.length - 1) / 2) * 1.65;
      let startZ = 3.2;
      if (gameId === 'tug') {
        const teamIdx = Math.floor(idx / 2);
        startX = team === 'blue' ? -2.4 - teamIdx * 1.15 : 2.4 + teamIdx * 1.15;
        startZ = 0;
        rig.root.rotation.y = team === 'blue' ? -Math.PI / 2 : Math.PI / 2;
      } else if (gameId === 'bomb') {
        const ang = (idx / Math.max(1, players.length)) * Math.PI * 2;
        startX = Math.cos(ang) * 3.4;
        startZ = Math.sin(ang) * 2.6;
      } else if (gameId === 'obstacle' || gameId === 'redlight') {
        startX = (idx - (players.length - 1) / 2) * 1.45;
        startZ = 4.6;
        rig.root.rotation.y = Math.PI;
      } else if (gameId === 'territory') {
        startX = -2.2 + (idx % 3) * 2.2;
        startZ = -1.5 + Math.floor(idx / 3) * 2.5;
      } else if (gameId === 'bridge') {
        const zObj = BRIDGE_ZONES[idx % 4];
        startX = zObj.x + (Math.random() - 0.5) * 1.2;
        startZ = zObj.z + (Math.random() - 0.5) * 1.0;
      } else {
        rig.root.rotation.y = Math.PI;
      }

      rig.root.position.set(startX, 0, startZ);
      auraGroup.position.set(startX, 0.08, startZ);

      return {
        data: { ...p, score: 0, team, eliminated: false },
        rig,
        auraGroup,
        x: startX,
        y: 0,
        z: startZ,
        vy: 0,
        moving: false,
        zone: idx % 4,
        aiTimer: 0.4 + Math.random() * 0.8,
        knocked: false,
        scoreCarry: 0,
        territoryBonus: 0,
      };
    });

    // === 게임별 3D 경기장 오브젝트 생성 ===
    const floorColor =
      gameId === 'snowman'
        ? '#E0F2FE'
        : gameId === 'boss'
          ? '#312E81'
          : gameId === 'territory'
            ? '#FEF3C7'
            : '#4ADE80';
    if (gameId !== 'bridge') {
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(16, 0.5, 14),
        makeStandardMat(floorColor, { roughness: 0.65 }),
      );
      floor.position.y = -0.25;
      floor.receiveShadow = true;
      scene.add(floor);
    }

    // 1) 거대 눈사람 오브젝트
    const snowmanGroup = new THREE.Group();
    const snowBot = new THREE.Mesh(new THREE.SphereGeometry(1.6, 20, 16), makeStandardMat('#FFFFFF'));
    snowBot.position.y = 1.4;
    const snowMid = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 16), makeStandardMat('#FFFFFF'));
    snowMid.position.y = 3.4;
    const snowHead = new THREE.Mesh(new THREE.SphereGeometry(0.82, 18, 14), makeStandardMat('#FFFFFF'));
    snowHead.position.y = 4.95;
    const snowScarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.84, 0.18, 10, 22),
      makeStandardMat('#EF4444'),
    );
    snowScarf.rotation.x = Math.PI / 2;
    snowScarf.position.y = 4.25;
    const snowCarrot = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.68, 10),
      makeStandardMat('#F97316'),
    );
    snowCarrot.rotation.x = Math.PI / 2;
    snowCarrot.position.set(0, 4.95, 0.92);
    snowmanGroup.add(snowBot, snowMid, snowHead, snowScarf, snowCarrot);
    snowmanGroup.position.set(0, 0, -1.6);
    if (gameId === 'snowman') scene.add(snowmanGroup);

    // 2) 줄다리기 밧줄 & 중앙 깃발
    const ropeGroup = new THREE.Group();
    const ropeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 13, 12),
      makeStandardMat('#D97706'),
    );
    ropeMesh.rotation.z = Math.PI / 2;
    ropeMesh.position.y = 0.85;
    const flagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.1, 0.65),
      makeStandardMat('#EF4444'),
    );
    flagMesh.position.set(0, 1.25, 0);
    ropeGroup.add(ropeMesh, flagMesh);
    if (gameId === 'tug') {
      const centerLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.06, 6),
        makeStandardMat('#FFFFFF'),
      );
      scene.add(centerLine, ropeGroup);
    }

    // 3) 무궁화 거대 장난감 로봇
    const robotGroup = new THREE.Group();
    const robotBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 2.2, 1.2),
      makeStandardMat('#FACC15'),
    );
    robotBody.position.y = 1.1;
    const robotHead = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 1.05, 1.05),
      makeStandardMat('#FB7185'),
    );
    robotHead.position.y = 2.75;
    const eyeMat = makeStandardMat('#22C55E', { emissive: '#22C55E', emissiveIntensity: 0.7 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), eyeMat);
    eyeL.position.set(-0.28, 2.8, 0.56);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.28;
    robotGroup.add(robotBody, robotHead, eyeL, eyeR);
    robotGroup.position.set(0, 0, -4.4);
    if (gameId === 'redlight') {
      const finishLine = new THREE.Mesh(
        new THREE.BoxGeometry(12, 0.06, 0.45),
        makeStandardMat('#EF4444'),
      );
      finishLine.position.set(0, 0.02, -3.2);
      scene.add(finishLine, robotGroup);
    }

    // 4) 폭탄 돌리기 시한폭탄
    const bombMesh = new THREE.Group();
    const bombBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 18, 14),
      makeStandardMat('#1E293B', { emissive: '#EF4444', emissiveIntensity: 0.2 }),
    );
    const bombSpark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24),
      makeStandardMat('#FACC15', { emissive: '#F97316', emissiveIntensity: 0.9 }),
    );
    bombSpark.position.y = 0.85;
    bombMesh.add(bombBall, bombSpark);
    if (gameId === 'bomb') scene.add(bombMesh);

    // 5) 장애물 경주 회전 막대
    const sweeperBars: THREE.Mesh[] = [];
    if (gameId === 'obstacle') {
      for (const zPos of [1.8, -0.8, -3.4]) {
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.16, 9.2, 10),
          makeStandardMat('#EF4444'),
        );
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 0.52, zPos);
        scene.add(bar);
        sweeperBars.push(bar);
      }
      const goal = new THREE.Mesh(
        new THREE.BoxGeometry(12, 0.08, 0.6),
        makeStandardMat('#FACC15'),
      );
      goal.position.set(0, 0.04, -5.2);
      scene.add(goal);
    }

    // 6) 보물섬 색깔 땅따먹기 6×6 타일 그리드
    const territoryTiles: Array<{ mesh: THREE.Mesh; ownerId: string | null; x: number; z: number }> = [];
    if (gameId === 'territory') {
      for (let gz = 0; gz < 6; gz += 1) {
        for (let gx = 0; gx < 6; gx += 1) {
          const tx = (gx - 2.5) * 1.45;
          const tz = (gz - 2.5) * 1.45;
          const tile = new THREE.Mesh(
            new THREE.BoxGeometry(1.36, 0.14, 1.36),
            makeStandardMat('#FFFFFF', { roughness: 0.45 }),
          );
          tile.position.set(tx, 0.06, tz);
          scene.add(tile);
          territoryTiles.push({ mesh: tile, ownerId: null, x: tx, z: tz });
        }
      }
    }

    // 7) 우주 운석 보스전 거대 운석
    const bossMeteor = new THREE.Mesh(
      new THREE.DodecahedronGeometry(2.15, 1),
      makeStandardMat('#7C3AED', {
        emissive: '#EF4444',
        emissiveIntensity: 0.35,
        roughness: 0.4,
      }),
    );
    bossMeteor.position.set(0, 4.4, -2.5);
    if (gameId === 'boss') scene.add(bossMeteor);

    // 8) 무지개 징검다리 4개 대형 발판
    const bridgeMeshes: THREE.Mesh[] = [];
    if (gameId === 'bridge') {
      for (const zDef of BRIDGE_ZONES) {
        const plat = new THREE.Mesh(
          new THREE.BoxGeometry(5.2, 0.45, 3.2),
          makeStandardMat(zDef.color, { roughness: 0.35 }),
        );
        plat.position.set(zDef.x, -0.22, zDef.z);
        scene.add(plat);
        bridgeMeshes.push(plat);
      }
    }

    // 날아가는 눈덩이/레이저 빔 이펙트 풀
    const projectiles: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }> = [];
    const spawnProjectile = (
      from: THREE.Vector3,
      to: THREE.Vector3,
      color: string,
      radius = 0.24,
    ) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 10, 8),
        makeStandardMat(color, { emissive: color, emissiveIntensity: 0.4 }),
      );
      m.position.copy(from);
      scene.add(m);
      projectiles.push({
        mesh: m,
        vx: (to.x - from.x) * 2.6,
        vy: (to.y - from.y) * 2.6 + 1.4,
        vz: (to.z - from.z) * 2.6,
        life: 0.4,
      });
    };

    // 시뮬레이션 상태 변수
    let elapsed = 0;
    let finished = false;
    let goldenTimeTriggered = false;
    let prevRubberBandActive = false;
    const boostedPlayerIds = new Set<string>();
    let coopProgress = gameId === 'boss' ? 100 : 0;
    let tugOffset = 0;
    let redLightState: 'green' | 'warning' | 'red' = 'green';
    let redLightTimer = 2.8;
    let bombHolderId: string | null = simPlayers[0]?.data.id ?? null;
    let bombTimer = 7.5;
    let safeZone = Math.floor(Math.random() * 4);
    let bridgeCountdown = 10;
    let bridgeRound = 1;
    let bridgeDropTimer = 0;
    let lastSyncMs = 0;

    const isGoldenActiveNow = () => {
      const rem = Math.max(0, Math.ceil(MATCH_DURATION_SEC - elapsed));
      return rem <= 10 && rem > 0;
    };
    const getGoldenMult = () => (isGoldenActiveNow() ? 2 : 1);
    const getBoostMult = (playerId: string) => (boostedPlayerIds.has(playerId) ? 1.5 : 1);

    const updateRubberBandBoosters = () => {
      boostedPlayerIds.clear();
      const active = elapsed >= 18 && elapsed < 24;
      if (active !== prevRubberBandActive) {
        prevRubberBandActive = active;
        setIsRubberBandWindow(active);
      }
      if (!active) return;

      const alive = simPlayers.filter((s) => !s.data.eliminated);
      if (alive.length < 2) return;
      const sortedAsc = [...alive].sort((a, b) => a.data.score - b.data.score);
      const maxScore = sortedAsc[sortedAsc.length - 1].data.score;
      const mid = Math.floor(sortedAsc.length / 2);
      const medianScore =
        sortedAsc.length % 2 === 1
          ? sortedAsc[mid].data.score
          : (sortedAsc[mid - 1].data.score + sortedAsc[mid].data.score) / 2;
      const halfCount = Math.floor(sortedAsc.length / 2);

      sortedAsc.forEach((sp, rankIdx) => {
        if (sp.data.score < maxScore && (sp.data.score < medianScore || rankIdx < halfCount)) {
          boostedPlayerIds.add(sp.data.id);
        }
      });
    };

    const finishNow = (winnerLabel: string, isCoopVictory = false) => {
      if (finished) return;
      finished = true;
      setBgmTempoMultiplier(1.0);
      stopBgm();
      playSoundEffect('finish', mutedRef.current);
      const finalPlayers = simPlayers.map((sp) => ({ ...sp.data }));
      const finalMeta: TogetherLiveMeta = {
        timeLeft: 0,
        coopProgress: Math.round(coopProgress),
        tugOffset: Math.round(tugOffset),
        redLightState,
        bombHolderId,
        safeZone,
        bridgeCountdown: Math.ceil(bridgeCountdown),
        bridgeRound,
        winnerLabel,
        isCoopVictory,
        rewardCoins: 35,
      };
      onFinishRef.current(finalMeta, finalPlayers);
    };

    const handleAction = (playerId: string, action: PartyActionPayload) => {
      const actor = simPlayers.find((s) => s.data.id === playerId);
      if (!actor || actor.data.eliminated) return;

      const boostMult = getBoostMult(actor.data.id);
      const goldenMult = getGoldenMult();
      const totalMult = boostMult * goldenMult;

      if (gameId === 'snowman' && action.kind === 'SNOWBALL_THROW') {
        const baseGain = Math.max(2, Math.min(8, action.power * 4));
        const gain = baseGain * totalMult;
        coopProgress = Math.min(100, coopProgress + gain);
        actor.data.score += Math.round(baseGain * 10 * totalMult);
        spawnProjectile(
          new THREE.Vector3(actor.x, 1.2, actor.z),
          new THREE.Vector3(0, 2.8, -1.6),
          boostMult > 1 ? '#FEF08A' : '#FFFFFF',
          boostMult > 1 ? 0.4 : 0.32,
        );
        particles.spawnBurst(
          new THREE.Vector3(0, 2.8, -1.6),
          boostMult > 1 || goldenMult > 1 ? ['#FACC15', '#FFFFFF', '#BAE6FD'] : ['#FFFFFF', '#BAE6FD'],
          10,
        );
        cinemachine.addTrauma(0.18);
        playCollectSfx(goldenMult > 1 ? 4 : 2, mutedRef.current);
        if (coopProgress >= 100) {
          finishNow('우리 반 거대 눈사람 100% 완성!', true);
        }
      } else if (gameId === 'tug' && action.kind === 'TUG_PULL') {
        const dir = actor.data.team === 'blue' ? -1 : 1;
        tugOffset = Math.max(-100, Math.min(100, tugOffset + dir * action.power * 7 * totalMult));
        actor.data.score += Math.round(action.power * 15 * totalMult);
        cinemachine.addTrauma(0.2);
        playJumpSfx(mutedRef.current);
        if (tugOffset <= -100) finishNow('청팀 줄다리기 승리!');
        else if (tugOffset >= 100) finishNow('백팀 줄다리기 승리!');
      } else if (gameId === 'redlight' && action.kind === 'REDLIGHT_MOVE') {
        actor.moving = action.moving;
      } else if (gameId === 'bomb' && action.kind === 'BOMB_PASS') {
        if (bombHolderId === playerId) {
          const next = simPlayers.find((s) => s.data.id === action.targetId && !s.data.eliminated);
          if (next) {
            bombHolderId = next.data.id;
            actor.data.score += Math.round(20 * totalMult);
            playJumpSfx(mutedRef.current);
          }
        }
      } else if (gameId === 'obstacle' && action.kind === 'OBSTACLE_MOVE') {
        actor.x = Math.max(-4.5, Math.min(4.5, action.x * 4.5));
        if (action.jump && actor.y <= 0.05) {
          actor.vy = 9.5;
          playJumpSfx(mutedRef.current);
        }
      } else if (gameId === 'territory' && action.kind === 'TERRITORY_PAINT') {
        actor.x = Math.max(-4.2, Math.min(4.2, action.x * 4.2));
        actor.z = Math.max(-4.2, Math.min(4.2, action.z * 4.2));
      } else if (gameId === 'boss' && action.kind === 'BOSS_LASER') {
        const baseDmg = action.superShot ? 8 : 2.2;
        const dmg = baseDmg * totalMult;
        coopProgress = Math.max(0, coopProgress - dmg);
        actor.data.score += Math.round((action.superShot ? 60 : 15) * totalMult);
        spawnProjectile(
          new THREE.Vector3(actor.x, 1.3, actor.z),
          bossMeteor.position.clone(),
          action.superShot || boostMult > 1 ? '#FACC15' : '#38BDF8',
          action.superShot ? 0.46 : boostMult > 1 ? 0.28 : 0.2,
        );
        particles.spawnBurst(
          bossMeteor.position.clone(),
          ['#FACC15', '#F472B6', '#38BDF8'],
          action.superShot ? 20 : 8,
        );
        cinemachine.addTrauma(action.superShot ? 0.55 : 0.16);
        playCollectSfx(action.superShot ? 5 : 2, mutedRef.current);
        if (coopProgress <= 0) {
          finishNow('우주 운석 보스 격파 대성공!', true);
        }
      } else if (gameId === 'bridge' && action.kind === 'BRIDGE_MOVE') {
        actor.zone = Math.max(0, Math.min(3, action.zone));
      }
    };

    const detachResize = attachResponsiveResize(container, camera, renderer);
    let rafId = 0;
    let prevNow = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (finished) return;
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      if (frozenRef.current) {
        // 선생님이 '집중! 얼음!'을 켠 동안은 타이머·폭탄·AI 시뮬레이션을 멈추고 현재 장면만 유지
        actionQueueRef.current.length = 0;
        cinemachine.update(dt, { x: 0, y: 0 });
        renderer.render(scene, camera);
        return;
      }
      const t = now / 1000;
      elapsed += dt;

      const remain = Math.max(0, Math.ceil(MATCH_DURATION_SEC - elapsed));
      if (remain <= 10 && remain > 0 && !goldenTimeTriggered) {
        goldenTimeTriggered = true;
        setIsGoldenTime(true);
        playFeverStingerSfx(mutedRef.current);
        setBgmTempoMultiplier(1.15);
        cinemachine.addTrauma(0.35);
      }

      updateRubberBandBoosters();
      const goldenMult = getGoldenMult();

      // 학생 태블릿 실시간 액션 소비
      while (actionQueueRef.current.length > 0) {
        const next = actionQueueRef.current.shift();
        if (next) handleAction(next.playerId, next.action);
        if (finished) return;
      }

      // AI 친구들 자동 플레이 시뮬레이션
      for (const sp of simPlayers) {
        if (finished) return;
        if (!sp.data.isAi || sp.data.eliminated) continue;
        sp.aiTimer -= dt;
        if (sp.aiTimer <= 0) {
          sp.aiTimer = 0.55 + Math.random() * 0.9;
          if (gameId === 'snowman') {
            handleAction(sp.data.id, { kind: 'SNOWBALL_THROW', power: 0.7 + Math.random() * 0.6 });
          } else if (gameId === 'tug') {
            handleAction(sp.data.id, { kind: 'TUG_PULL', power: 0.6 + Math.random() * 0.7 });
          } else if (gameId === 'redlight') {
            sp.moving = redLightState === 'green' || (redLightState === 'warning' && Math.random() < 0.35);
          } else if (gameId === 'bomb' && bombHolderId === sp.data.id) {
            const others = simPlayers.filter((o) => o.data.id !== sp.data.id && !o.data.eliminated);
            if (others.length > 0) {
              const target = others[Math.floor(Math.random() * others.length)];
              handleAction(sp.data.id, { kind: 'BOMB_PASS', targetId: target.data.id });
            }
          } else if (gameId === 'obstacle') {
            handleAction(sp.data.id, {
              kind: 'OBSTACLE_MOVE',
              x: (Math.random() - 0.5) * 1.6,
              jump: Math.random() < 0.55,
            });
          } else if (gameId === 'territory') {
            handleAction(sp.data.id, {
              kind: 'TERRITORY_PAINT',
              x: (Math.random() - 0.5) * 1.8,
              z: (Math.random() - 0.5) * 1.8,
            });
          } else if (gameId === 'boss') {
            handleAction(sp.data.id, {
              kind: 'BOSS_LASER',
              x: 0,
              y: 0,
              superShot: Math.random() < 0.16,
            });
          } else if (gameId === 'bridge') {
            sp.zone = Math.random() < 0.72 ? safeZone : Math.floor(Math.random() * 4);
          }
        }
      }
      if (finished) return;

      // === 게임별 프레임 시뮬레이션 ===
      if (gameId === 'snowman') {
        const p = coopProgress / 100;
        snowBot.scale.setScalar(Math.max(0.25, Math.min(1, p * 2.5)));
        snowMid.visible = p >= 0.3;
        snowMid.scale.setScalar(Math.max(0.1, Math.min(1, (p - 0.3) * 2.8)));
        snowHead.visible = p >= 0.65;
        snowHead.scale.setScalar(Math.max(0.1, Math.min(1, (p - 0.65) * 3.5)));
        snowScarf.visible = p >= 0.85;
        snowCarrot.visible = p >= 0.9;
        snowmanGroup.rotation.y = Math.sin(t * 1.2) * 0.25;
        setBannerText(`거대 눈사람 완성도 ${Math.round(coopProgress)}%`);
      } else if (gameId === 'tug') {
        ropeGroup.position.x = (tugOffset / 100) * 3.2;
        setBannerText(
          tugOffset < -10 ? '청팀 우세!' : tugOffset > 10 ? '백팀 우세!' : '팽팽한 줄다리기!',
        );
      } else if (gameId === 'redlight') {
        redLightTimer -= dt;
        if (redLightTimer <= 0) {
          if (redLightState === 'green') {
            redLightState = 'warning';
            redLightTimer = 0.85;
            eyeMat.color.set('#FACC15');
            eyeMat.emissive.set('#FACC15');
          } else if (redLightState === 'warning') {
            redLightState = 'red';
            redLightTimer = 2.0;
            eyeMat.color.set('#EF4444');
            eyeMat.emissive.set('#EF4444');
          } else {
            redLightState = 'green';
            redLightTimer = 2.4 + Math.random() * 1.4;
            eyeMat.color.set('#22C55E');
            eyeMat.emissive.set('#22C55E');
          }
        }
        const targetRot = redLightState === 'red' ? 0 : Math.PI;
        robotGroup.rotation.y += (targetRot - robotGroup.rotation.y) * Math.min(1, dt * 10);
        setBannerText(
          redLightState === 'green'
            ? '무궁화 꽃이 피었습니다~ (전진!)'
            : redLightState === 'warning'
              ? '곧 뒤돌아봐요! 멈출 준비!'
              : '얼음!! 움직이면 튕겨나가요!',
        );

        for (const sp of simPlayers) {
          if (sp.moving) {
            if (redLightState === 'red') {
              // 들켰다! 뒤로 튕겨나감!
              sp.z = Math.min(4.8, sp.z + 2.8);
              sp.moving = false;
              cinemachine.addTrauma(0.45);
              particles.spawnBurst(new THREE.Vector3(sp.x, 1, sp.z), ['#EF4444', '#FACC15'], 14);
              playHitSfx(mutedRef.current);
            } else {
              const boostMult = getBoostMult(sp.data.id);
              const stepDist = 1.85 * boostMult * dt;
              sp.z -= stepDist;
              sp.scoreCarry += stepDist * 25 * goldenMult;
              sp.data.score = Math.max(
                sp.data.score,
                Math.round((4.8 - sp.z) * 25),
                Math.round(sp.scoreCarry),
              );
              if (sp.z <= -3.2) {
                finishNow(`${sp.data.name} 결승선 1등 도착!`);
                return;
              }
            }
          }
        }
      } else if (gameId === 'bomb') {
        bombTimer -= dt;
        const holder = simPlayers.find((s) => s.data.id === bombHolderId);
        if (holder) {
          bombMesh.position.lerp(new THREE.Vector3(holder.x, 2.35, holder.z), Math.min(1, dt * 12));
          const pulse = 1 + Math.sin(t * (bombTimer < 2.5 ? 24 : 10)) * 0.16;
          bombMesh.scale.setScalar(pulse);
          setBannerText(`${holder.data.name} 머리 위 폭탄! (${Math.ceil(bombTimer)}초)`);
        }
        if (bombTimer <= 0 && holder) {
          holder.data.eliminated = true;
          holder.y = 4;
          cinemachine.addTrauma(0.9);
          particles.spawnBurst(bombMesh.position.clone(), ['#EF4444', '#F97316', '#FACC15'], 28);
          playHitSfx(mutedRef.current);
          const survivors = simPlayers.filter((s) => !s.data.eliminated);
          for (const s of survivors) {
            s.data.score += Math.round(35 * getBoostMult(s.data.id) * goldenMult);
          }
          if (survivors.length <= 1) {
            finishNow(survivors[0] ? `최후의 생존자 ${survivors[0].data.name}!` : '폭탄 서바이벌 종료!');
            return;
          }
          bombHolderId = survivors[Math.floor(Math.random() * survivors.length)].data.id;
          bombTimer = 6.5;
        }
      } else if (gameId === 'obstacle') {
        sweeperBars.forEach((bar, i) => {
          bar.rotation.y = t * (i % 2 === 0 ? 2.1 : -2.4);
        });
        for (const sp of simPlayers) {
          const boostMult = getBoostMult(sp.data.id);
          const stepDist = 1.35 * boostMult * dt;
          sp.z -= stepDist;
          sp.vy -= 26 * dt;
          sp.y = Math.max(0, sp.y + sp.vy * dt);
          if (sp.y === 0) sp.vy = 0;
          sp.scoreCarry += stepDist * 20 * goldenMult;
          sp.data.score = Math.max(
            sp.data.score,
            Math.round((4.6 - sp.z) * 20),
            Math.round(sp.scoreCarry),
          );
          if (sp.z <= -5.2) {
            finishNow(`${sp.data.name} 장애물 경주 1등 우승!`);
            return;
          }
        }
        setBannerText('회전 막대를 피해 결승선으로 달려요!');
      } else if (gameId === 'territory') {
        for (const sp of simPlayers) {
          const boostMult = getBoostMult(sp.data.id);
          const paintRadius = 0.95 * boostMult;
          for (const tile of territoryTiles) {
            if (Math.hypot(tile.x - sp.x, tile.z - sp.z) < paintRadius && tile.ownerId !== sp.data.id) {
              tile.ownerId = sp.data.id;
              (tile.mesh.material as THREE.MeshStandardMaterial).color.set(sp.data.shirtColor);
              if (goldenMult > 1) {
                sp.territoryBonus += 10;
              } else if (boostMult > 1) {
                sp.territoryBonus += 5;
              }
            }
          }
        }
        // 실시간 점유 타일 수 + 골든타임/부스터 보너스로 점수 갱신
        for (const sp of simPlayers) {
          const owned = territoryTiles.filter((ti) => ti.ownerId === sp.data.id).length;
          sp.data.score = owned * 10 + sp.territoryBonus;
        }
        setBannerText('내 색깔로 보물섬 바닥을 가득 칠해요!');
      } else if (gameId === 'boss') {
        bossMeteor.rotation.x += dt * 0.8;
        bossMeteor.rotation.y += dt * 1.2;
        bossMeteor.position.y = 4.4 - (elapsed / MATCH_DURATION_SEC) * 2.2;
        setBannerText(`거대 우주 운석 체력 ${Math.round(coopProgress)}%`);
      } else if (gameId === 'bridge') {
        if (bridgeDropTimer > 0) {
          bridgeDropTimer -= dt;
          bridgeMeshes.forEach((bm, idx) => {
            if (idx !== safeZone) bm.position.y -= 10 * dt;
          });
          if (bridgeDropTimer <= 0) {
            bridgeRound += 1;
            safeZone = Math.floor(Math.random() * 4);
            bridgeCountdown = 8;
            bridgeMeshes.forEach((bm) => {
              bm.position.y = -0.22;
            });
          }
        } else {
          bridgeCountdown -= dt;
          setBannerText(
            `라운드 ${bridgeRound} · 안전 구역: ${BRIDGE_ZONES[safeZone].label} (${Math.ceil(bridgeCountdown)}초)`,
          );
          if (bridgeCountdown <= 0) {
            bridgeDropTimer = 1.6;
            cinemachine.addTrauma(0.6);
            playHitSfx(mutedRef.current);
            for (const sp of simPlayers) {
              if (sp.zone === safeZone && !sp.data.eliminated) {
                sp.data.score += Math.round(40 * getBoostMult(sp.data.id) * goldenMult);
              } else {
                sp.data.eliminated = true;
              }
            }
            const alive = simPlayers.filter((s) => !s.data.eliminated);
            if (alive.length <= 1 || bridgeRound >= 4) {
              finishNow(alive[0] ? `무지개 생존 우승: ${alive[0].data.name}!` : '무지개 생존 종료!');
              return;
            }
          }
        }
        for (const sp of simPlayers) {
          const zDef = BRIDGE_ZONES[sp.zone];
          const moveRate = Math.min(1, dt * 6 * getBoostMult(sp.data.id));
          sp.x += (zDef.x - sp.x) * moveRate;
          sp.z += (zDef.z - sp.z) * moveRate;
          if (sp.data.eliminated) sp.y -= 9 * dt;
        }
      }

      // 아바타 위치·모션 + 하위권 황금 별 부스터 3D 링 회전 업데이트
      for (const sp of simPlayers) {
        const bob = sp.data.eliminated ? 0 : Math.abs(Math.sin(t * 7 + sp.x)) * 0.14;
        const avatarX = sp.x + (gameId === 'tug' ? (tugOffset / 100) * 2.2 : 0);
        sp.rig.root.position.set(avatarX, sp.y + bob, sp.z);
        sp.rig.setExpression(t % 3.2 < 0.14 ? 'blink' : 'happy');

        const showAura = !sp.data.eliminated && boostedPlayerIds.has(sp.data.id);
        sp.auraGroup.visible = showAura;
        if (showAura) {
          sp.auraGroup.position.set(avatarX, Math.max(0.08, sp.y + 0.08), sp.z);
          sp.auraGroup.rotation.y = t * 3.6;
          const auraPulse = 1 + Math.sin(t * 9) * 0.1;
          sp.auraGroup.scale.setScalar(auraPulse);
        }
      }

      // 발사체 업데이트 (수명 종료 시 GPU Geometry/Material 완전 해제)
      for (let i = projectiles.length - 1; i >= 0; i -= 1) {
        const pr = projectiles[i];
        pr.life -= dt;
        pr.mesh.position.x += pr.vx * dt;
        pr.mesh.position.y += pr.vy * dt;
        pr.mesh.position.z += pr.vz * dt;
        if (pr.life <= 0) {
          scene.remove(pr.mesh);
          disposeObject3D(pr.mesh);
          projectiles.splice(i, 1);
        }
      }

      if (remain <= 0) {
        const sorted = [...simPlayers].sort((a, b) => b.data.score - a.data.score);
        const topName = sorted[0]?.data.name ?? '우리 반';
        finishNow(
          gameId === 'snowman' || gameId === 'boss'
            ? '우리 반 협동 도전 완료!'
            : `1등 ${topName} 우승!`,
          gameId === 'snowman' || gameId === 'boss',
        );
        return;
      }

      // ~260ms마다 호스트 → 학생 태블릿 실시간 상태 브로드캐스트 (불필요한 7Hz 리렌더/네트워크 폭주 방지)
      if (now - lastSyncMs > 260) {
        lastSyncMs = now;
        const liveMeta: TogetherLiveMeta = {
          timeLeft: remain,
          coopProgress: Math.round(coopProgress),
          tugOffset: Math.round(tugOffset),
          redLightState,
          bombHolderId,
          bombTimer: Math.ceil(bombTimer),
          safeZone,
          bridgeCountdown: Math.ceil(bridgeCountdown),
          bridgeRound,
        };
        setHudMeta(liveMeta);
        onSyncRef.current(
          liveMeta,
          simPlayers.map((s) => ({ ...s.data })),
        );
      }

      physicsWorld.step(dt);
      particles.update(dt);
      cinemachine.update(dt, { x: 0, y: 0 });
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      setBgmTempoMultiplier(1.0);
      stopBgm();
      for (const sp of simPlayers) sp.rig.cancelFaceLoad();
      particles.dispose();
      auraTorusGeo.dispose();
      auraStarGeo.dispose();
      auraGoldMat.dispose();
      detachResize();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [gameId]);

  const sortedTop3 = [...players].sort((a, b) => b.score - a.score).slice(0, 3);

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border-[4px] border-[#1e293b] bg-[#0F172A] shadow-[0_6px_0_#1e293b]">
      {/* 상단 전자칠판 실시간 중계 전광판 */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="rounded-full border-[3px] border-[#1e293b] bg-[#FEF08A] px-4 py-1.5 shadow-[0_4px_0_#1e293b]">
            <span className="font-jua text-base text-[#1e293b] sm:text-xl">
              {bannerText || '경기 진행 중!'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {sortedTop3.map((p, idx) => (
              <span
                key={p.id}
                className="hidden items-center gap-1 rounded-full border-2 border-[#1e293b] bg-white/92 px-3 py-1 text-xs font-extrabold tabular-nums text-[#1e293b] sm:inline-flex"
              >
                <Trophy className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                <span>
                  {idx + 1}. {p.name} ({p.score})
                </span>
              </span>
            ))}

            <span
              className={`font-hud inline-flex items-center gap-1 rounded-full border-[3px] border-[#1e293b] px-4 py-1 text-xl tabular-nums shadow-[0_3px_0_#1e293b] ${
                isGoldenTime
                  ? 'animate-pulse bg-[#FACC15] text-[#1e293b]'
                  : 'bg-[#38BDF8] text-white'
              }`}
            >
              <Clock className="h-5 w-5" aria-hidden="true" />
              <span>{hudMeta.timeLeft}초</span>
            </span>
          </div>
        </div>

        {/* 라스트 10초 골든 타임 배너 / 중반 하위권 황금 별 부스터 배너 */}
        {isGoldenTime ? (
          <div className="animate-pop-in mx-auto inline-flex items-center gap-2 rounded-2xl border-[3.5px] border-[#1e293b] bg-gradient-to-b from-[#FDE047] via-[#FACC15] to-[#F97316] px-5 py-1.5 shadow-[0_5px_0_#1e293b]">
            <Flame className="h-5 w-5 fill-[#DC2626] text-[#1e293b] sm:h-6 sm:w-6" aria-hidden="true" />
            <span className="toy-block-title text-lg text-white sm:text-2xl">
              골든 타임! 점수 2배!
            </span>
            <Sparkles className="h-5 w-5 text-white sm:h-6 sm:w-6" aria-hidden="true" />
          </div>
        ) : isRubberBandWindow ? (
          <div className="animate-pop-in mx-auto inline-flex items-center gap-2 rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF08A] px-4 py-1 shadow-[0_4px_0_#1e293b]">
            <Sparkles className="h-4 w-4 text-[#D97706] sm:h-5 sm:w-5" aria-hidden="true" />
            <span className="font-jua text-sm text-[#1e293b] sm:text-lg">
              황금 별 부스터 발동! 추격 친구 파워 1.5배!
            </span>
          </div>
        ) : null}
      </div>

      {/* 협동전(눈사람/운석 보스) 대형 게이지 바 */}
      {(gameId === 'snowman' || gameId === 'boss') && (
        <div className="pointer-events-none absolute right-6 bottom-4 left-6 z-20">
          <div className="h-7 w-full overflow-hidden rounded-full border-[3px] border-[#1e293b] bg-white/90 p-1 shadow-[0_4px_0_#1e293b]">
            <div
              className={`h-full rounded-full transition-all duration-150 ${
                gameId === 'boss'
                  ? 'bg-gradient-to-r from-[#EF4444] to-[#F97316]'
                  : 'bg-gradient-to-r from-[#38BDF8] to-[#22C55E]'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, hudMeta.coopProgress ?? 0))}%` }}
            />
          </div>
        </div>
      )}

      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
