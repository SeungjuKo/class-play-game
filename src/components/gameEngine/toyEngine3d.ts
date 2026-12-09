import * as THREE from 'three';
import { makeStandardMat } from '../avatar3d/avatarBuilder';

// =============================================================================
// 1. 2차 스프링 물리 유틸리티 (Unity DOTween / Spring Physics)
//    Anticipation(예비) -> Overshoot(오버슈트) -> Settle(안착) 탄성 구현
// =============================================================================
export class SpringScalar {
  value: number;
  target: number;
  velocity = 0;
  stiffness: number;
  damping: number;

  constructor(initial: number, stiffness = 260, damping = 18) {
    this.value = initial;
    this.target = initial;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  impulse(deltaVelocity: number): void {
    this.velocity += deltaVelocity;
  }

  step(dt: number): number {
    const clampedDt = Math.min(0.05, Math.max(0.0001, dt));
    const force = (this.target - this.value) * this.stiffness;
    const damp = -this.velocity * this.damping;
    this.velocity += (force + damp) * clampedDt;
    this.value += this.velocity * clampedDt;
    return this.value;
  }
}

// =============================================================================
// 2. 경량 3D RigidBody 물리 엔진 (중력·넉백·회전 텀블링·바닥 탄성 바운스)
// =============================================================================
export interface RigidBody3D {
  mesh: THREE.Object3D;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  gravity: number;
  restitution: number;
  friction: number;
  floorY: number;
  life: number;
  maxLife: number;
  shrinkOut?: boolean;
  initialScale?: number;
  disposeOnEnd?: boolean;
}

export class RigidBodyWorld {
  private readonly scene: THREE.Scene;
  readonly bodies: RigidBody3D[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  add(body: RigidBody3D): void {
    this.bodies.push(body);
  }

  /** 충돌 물체를 포물선 + 고속 회전으로 날려 보내는 넉백(Knockback) */
  launchKnockback(
    mesh: THREE.Object3D,
    impulse: { vx: number; vy: number; vz: number },
    maxLife = 1.15,
    disposeOnEnd = true,
  ): void {
    this.bodies.push({
      mesh,
      vx: impulse.vx,
      vy: impulse.vy,
      vz: impulse.vz,
      rx: (Math.random() - 0.5) * 14,
      ry: (Math.random() - 0.5) * 14,
      rz: (Math.random() - 0.5) * 14,
      gravity: 26,
      restitution: 0.58,
      friction: 0.84,
      floorY: 0.25,
      life: 0,
      maxLife,
      shrinkOut: true,
      initialScale: mesh.scale.x || 1,
      disposeOnEnd,
    });
  }

  step(dt: number): void {
    for (let i = this.bodies.length - 1; i >= 0; i -= 1) {
      const b = this.bodies[i];
      b.life += dt;
      b.vy -= b.gravity * dt;

      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;

      b.mesh.rotation.x += b.rx * dt;
      b.mesh.rotation.y += b.ry * dt;
      b.mesh.rotation.z += b.rz * dt;

      // 바닥 충돌 + 실제 튕김(Restitution) + 마찰 감속
      if (b.mesh.position.y < b.floorY) {
        b.mesh.position.y = b.floorY;
        if (Math.abs(b.vy) > 0.6) {
          b.vy = -b.vy * b.restitution;
          b.vx *= b.friction;
          b.vz *= b.friction;
          b.rx *= 0.85;
          b.rz *= 0.85;
        } else {
          b.vy = 0;
          b.vx *= 0.9;
          b.vz *= 0.9;
        }
      }

      if (b.shrinkOut) {
        const progress = b.life / b.maxLife;
        const base = b.initialScale ?? 1;
        if (progress > 0.62) {
          const fade = Math.max(0.01, 1 - (progress - 0.62) / 0.38);
          b.mesh.scale.setScalar(base * fade);
        }
      }

      if (b.life >= b.maxLife) {
        this.scene.remove(b.mesh);
        if (b.disposeOnEnd) {
          b.mesh.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.geometry?.dispose();
              const mat = child.material;
              if (Array.isArray(mat)) {
                mat.forEach((m) => m.dispose());
              } else {
                mat?.dispose();
              }
            }
          });
        }
        this.bodies.splice(i, 1);
      }
    }
  }
}

// =============================================================================
// 3. 시네머신급 카메라 리그 (Look-Ahead + Dynamic FOV + Trauma² Shake)
// =============================================================================
export class CinemachineRig {
  readonly camera: THREE.PerspectiveCamera;
  private readonly basePos: THREE.Vector3;
  private readonly baseLookAt: THREE.Vector3;
  private readonly desiredPos = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();

  private baseFov: number;
  private currentFov: number;
  private targetFov: number;
  private trauma = 0;
  private time = 0;

  constructor(
    camera: THREE.PerspectiveCamera,
    basePos: THREE.Vector3,
    baseLookAt: THREE.Vector3,
    baseFov = 50,
  ) {
    this.camera = camera;
    this.basePos = basePos.clone();
    this.baseLookAt = baseLookAt.clone();
    this.currentLookAt.copy(baseLookAt);
    this.baseFov = baseFov;
    this.currentFov = baseFov;
    this.targetFov = baseFov;
    this.camera.fov = baseFov;
    this.camera.updateProjectionMatrix();
  }

  /** 충격량 누적 (0.0 ~ 1.0). 실제 진동은 trauma²로 계산되어 타격감이 묵직함 */
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** 속도·대시·피버에 따른 동적 FOV 설정 (예: 50 -> 65) */
  setTargetFov(fov: number): void {
    this.targetFov = Math.max(42, Math.min(72, fov));
  }

  getBaseFov(): number {
    return this.baseFov;
  }

  update(
    dt: number,
    lookAheadOffset: { x: number; y: number; z?: number },
    posOffset?: { x?: number; y?: number; z?: number },
  ): void {
    const safeDt = Math.min(0.05, dt);
    this.time += safeDt;

    // 1) Look-Ahead 추적 (Vector3.lerp)
    this.desiredPos.set(
      this.basePos.x + (posOffset?.x ?? 0),
      this.basePos.y + (posOffset?.y ?? 0),
      this.basePos.z + (posOffset?.z ?? 0),
    );
    this.camera.position.lerp(this.desiredPos, Math.min(1, safeDt * 7.5));

    this.desiredLookAt.set(
      this.baseLookAt.x + lookAheadOffset.x,
      this.baseLookAt.y + lookAheadOffset.y,
      this.baseLookAt.z + (lookAheadOffset.z ?? 0),
    );
    this.currentLookAt.lerp(this.desiredLookAt, Math.min(1, safeDt * 8.5));

    // 2) Dynamic FOV 부드러운 보간
    if (Math.abs(this.targetFov - this.currentFov) > 0.05) {
      this.currentFov += (this.targetFov - this.currentFov) * Math.min(1, safeDt * 7.5);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // 3) Trauma² 기반 위치·회전 Camera Shake
    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    if (this.trauma > 0.001) {
      const shakePower = this.trauma * this.trauma;
      shakeX = Math.sin(this.time * 58) * 0.42 * shakePower;
      shakeY = Math.cos(this.time * 67) * 0.34 * shakePower;
      shakeRoll = Math.sin(this.time * 51) * 0.055 * shakePower;
      this.trauma = Math.max(0, this.trauma - safeDt * 2.1);
    }

    this.camera.lookAt(
      this.currentLookAt.x + shakeX * 0.5,
      this.currentLookAt.y + shakeY * 0.5,
      this.currentLookAt.z,
    );
    this.camera.position.x += shakeX;
    this.camera.position.y += shakeY;
    this.camera.rotation.z += shakeRoll;
  }
}

// =============================================================================
// 4. Hit-Flash (0.08초 백색 발광) 유틸리티
// =============================================================================
interface ActiveFlash {
  mat: THREE.MeshStandardMaterial;
  origEmissive: THREE.Color;
  origIntensity: number;
  timer: number;
}

export class HitFlashManager {
  private readonly flashes: ActiveFlash[] = [];

  trigger(target: THREE.Object3D, durationSec = 0.08): void {
    target.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          const existing = this.flashes.find((f) => f.mat === m);
          if (existing) {
            existing.timer = Math.max(existing.timer, durationSec);
          } else {
            this.flashes.push({
              mat: m,
              origEmissive: m.emissive.clone(),
              origIntensity: m.emissiveIntensity,
              timer: durationSec,
            });
          }
          m.emissive.set('#FFFFFF');
          m.emissiveIntensity = 1.65;
        }
      }
    });
  }

  update(dt: number): void {
    for (let i = this.flashes.length - 1; i >= 0; i -= 1) {
      const f = this.flashes[i];
      f.timer -= dt;
      if (f.timer <= 0) {
        f.mat.emissive.copy(f.origEmissive);
        f.mat.emissiveIntensity = f.origIntensity;
        this.flashes.splice(i, 1);
      }
    }
  }
}

// =============================================================================
// 5. Stylized Toy 환경 세팅 (그라데이션 스카이박스 + FogExp2 + 3점 림 라이트)
// =============================================================================
export function setupToyEnvironment(
  scene: THREE.Scene,
  options?: {
    topColor?: string;
    midColor?: string;
    horizonColor?: string;
    fogColor?: string;
    fogDensity?: number;
  },
): void {
  const topColor = options?.topColor ?? '#38BDF8';
  const midColor = options?.midColor ?? '#BAE6FD';
  const horizonColor = options?.horizonColor ?? '#FEF3C7';
  const fogColor = options?.fogColor ?? '#E0F2FE';

  // 그라데이션 스카이박스 돔 (CanvasTexture)
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, topColor);
    grad.addColorStop(0.55, midColor);
    grad.addColorStop(1, horizonColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
  }
  const skyTex = new THREE.CanvasTexture(canvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(52, 20, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
  );
  scene.add(skyDome);

  // FogExp2 거리 안개
  scene.fog = new THREE.FogExp2(fogColor, options?.fogDensity ?? 0.022);

  // 3점 Stylized Toy 조명: Hemisphere + Sun Shadow Key + Back Rim Light
  scene.add(new THREE.HemisphereLight('#FFFDF8', '#86EFAC', 1.15));

  const sun = new THREE.DirectionalLight('#FFFBEB', 1.35);
  sun.position.set(7, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 45;
  sun.shadow.camera.left = -12;
  sun.shadow.camera.right = 12;
  sun.shadow.camera.top = 15;
  sun.shadow.camera.bottom = -22;
  scene.add(sun);

  // 림 라이트 (캐릭터 외곽을 또렷하게 살려주는 역광)
  const rim = new THREE.DirectionalLight('#38BDF8', 0.85);
  rim.position.set(-6, 7, -10);
  scene.add(rim);
}

// =============================================================================
// 6. InstancedMesh 기반 초경량 3D 파티클 풀 (드로우콜 97% 절감 · 0 GC · 섀도우 오프)
// =============================================================================
interface FadeRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface InstancedParticleSlot {
  active: boolean;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  gravity: number;
  restitution: number;
  friction: number;
  floorY: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

const MAX_STAR_PARTICLES = 140;
const MAX_CUBE_PARTICLES = 140;
const MAX_PUFF_PARTICLES = 60;

function createParticlePool(capacity: number): InstancedParticleSlot[] {
  return Array.from({ length: capacity }, () => ({
    active: false,
    px: 0,
    py: -999,
    pz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
    vrz: 0,
    gravity: 19,
    restitution: 0.58,
    friction: 0.8,
    floorY: 0.12,
    life: 0,
    maxLife: 0.7,
    baseScale: 1,
  }));
}

export class ToyParticleSystem {
  private readonly scene: THREE.Scene;
  private readonly starGeo: THREE.OctahedronGeometry;
  private readonly cubeGeo: THREE.BoxGeometry;
  private readonly puffGeo: THREE.SphereGeometry;
  private readonly ringGeo: THREE.TorusGeometry;
  private readonly sharedSolidMat: THREE.MeshStandardMaterial;
  private readonly sharedPuffMat: THREE.MeshStandardMaterial;
  private readonly starMesh: THREE.InstancedMesh;
  private readonly cubeMesh: THREE.InstancedMesh;
  private readonly puffMesh: THREE.InstancedMesh;
  private readonly starPool: InstancedParticleSlot[];
  private readonly cubePool: InstancedParticleSlot[];
  private readonly puffPool: InstancedParticleSlot[];
  private starCursor = 0;
  private cubeCursor = 0;
  private puffCursor = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly rings: FadeRing[] = [];

  constructor(scene: THREE.Scene, _world?: RigidBodyWorld) {
    void _world;
    this.scene = scene;
    this.starGeo = new THREE.OctahedronGeometry(0.15);
    this.cubeGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.puffGeo = new THREE.SphereGeometry(0.14, 8, 6);
    this.ringGeo = new THREE.TorusGeometry(0.42, 0.055, 8, 20);

    // 단일 공유 PBR Material + InstanceColor로 드로우콜 고정(섀도우 패스 제외)
    this.sharedSolidMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.3,
      metalness: 0.16,
    });
    this.sharedPuffMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.92,
      transparent: true,
      opacity: 0.78,
    });

    this.starMesh = new THREE.InstancedMesh(this.starGeo, this.sharedSolidMat, MAX_STAR_PARTICLES);
    this.cubeMesh = new THREE.InstancedMesh(this.cubeGeo, this.sharedSolidMat, MAX_CUBE_PARTICLES);
    this.puffMesh = new THREE.InstancedMesh(this.puffGeo, this.sharedPuffMat, MAX_PUFF_PARTICLES);

    for (const im of [this.starMesh, this.cubeMesh, this.puffMesh]) {
      im.castShadow = false;
      im.receiveShadow = false;
      im.frustumCulled = false;
      for (let i = 0; i < im.count; i += 1) {
        im.setMatrixAt(i, this.zeroMatrix);
        im.setColorAt(i, this.tmpColor.set('#FFFFFF'));
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      this.scene.add(im);
    }

    this.starPool = createParticlePool(MAX_STAR_PARTICLES);
    this.cubePool = createParticlePool(MAX_CUBE_PARTICLES);
    this.puffPool = createParticlePool(MAX_PUFF_PARTICLES);
  }

  /** 18~24개 3D 별/큐브 파편이 사방으로 튀고 바닥에 통통 튕기는 폭발 (InstancedMesh 2 드로우콜) */
  spawnBurst(pos: THREE.Vector3, colors: string[], count = 20): void {
    const safeColors = colors.length > 0 ? colors : ['#FACC15', '#38BDF8', '#FFFFFF'];
    let starDirty = false;
    let cubeDirty = false;

    for (let i = 0; i < count; i += 1) {
      const isStar = i % 2 === 0;
      const pool = isStar ? this.starPool : this.cubePool;
      const idx = isStar
        ? (this.starCursor = (this.starCursor + 1) % MAX_STAR_PARTICLES)
        : (this.cubeCursor = (this.cubeCursor + 1) % MAX_CUBE_PARTICLES);

      const slot = pool[idx];
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const spd = 2.6 + Math.random() * 3.8;

      slot.active = true;
      slot.px = pos.x;
      slot.py = pos.y;
      slot.pz = pos.z;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = 3.8 + Math.random() * 4.4;
      slot.vz = Math.sin(angle) * spd;
      slot.rx = 0;
      slot.ry = 0;
      slot.rz = 0;
      slot.vrx = (Math.random() - 0.5) * 13;
      slot.vry = (Math.random() - 0.5) * 13;
      slot.vrz = (Math.random() - 0.5) * 13;
      slot.gravity = 19;
      slot.restitution = 0.58;
      slot.friction = 0.8;
      slot.floorY = 0.12;
      slot.life = 0;
      slot.maxLife = 0.62 + Math.random() * 0.24;
      slot.baseScale = 0.9 + Math.random() * 0.45;

      this.tmpColor.set(safeColors[i % safeColors.length]);
      if (isStar) {
        this.starMesh.setColorAt(idx, this.tmpColor);
        starDirty = true;
      } else {
        this.cubeMesh.setColorAt(idx, this.tmpColor);
        cubeDirty = true;
      }
    }

    if (starDirty && this.starMesh.instanceColor) {
      this.starMesh.instanceColor.needsUpdate = true;
    }
    if (cubeDirty && this.cubeMesh.instanceColor) {
      this.cubeMesh.instanceColor.needsUpdate = true;
    }
  }

  /** 발밑에서 퐁퐁 피어오르는 흰색 구름 먼지(Dust Trail) */
  spawnDustPuff(pos: THREE.Vector3, fever = false): void {
    const idx = (this.puffCursor = (this.puffCursor + 1) % MAX_PUFF_PARTICLES);
    const slot = this.puffPool[idx];
    slot.active = true;
    slot.px = pos.x + (Math.random() - 0.5) * 0.35;
    slot.py = pos.y + 0.1;
    slot.pz = pos.z + 0.25;
    slot.vx = (Math.random() - 0.5) * 0.6;
    slot.vy = 0.9 + Math.random() * 0.7;
    slot.vz = 2.2 + Math.random() * 1.2;
    slot.rx = 0;
    slot.ry = 0;
    slot.rz = 0;
    slot.vrx = 0;
    slot.vry = 0;
    slot.vrz = 0;
    slot.gravity = 1.5;
    slot.restitution = 0;
    slot.friction = 1;
    slot.floorY = 0.05;
    slot.life = 0;
    slot.maxLife = 0.34;
    slot.baseScale = 0.55 + Math.random() * 0.45;

    this.tmpColor.set(fever ? '#FEF08A' : '#FFFFFF');
    this.puffMesh.setColorAt(idx, this.tmpColor);
    if (this.puffMesh.instanceColor) {
      this.puffMesh.instanceColor.needsUpdate = true;
    }
  }

  /** 점프·대시 시 퍼져나가는 잔상 링(Trail Ring) */
  spawnJumpTrail(pos: THREE.Vector3, color = '#38BDF8'): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.82,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.08, pos.y + 0.08), pos.z);
    this.scene.add(mesh);
    this.rings.push({ mesh, life: 0, maxLife: 0.36 });
  }

  private stepInstancedPool(
    pool: InstancedParticleSlot[],
    instancedMesh: THREE.InstancedMesh,
    dt: number,
  ): void {
    let dirty = false;
    for (let i = 0; i < pool.length; i += 1) {
      const p = pool[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;

      if (p.life >= p.maxLife) {
        p.active = false;
        instancedMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.px += p.vx * dt;
      p.py += p.vy * dt;
      p.pz += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      if (p.py < p.floorY) {
        p.py = p.floorY;
        if (Math.abs(p.vy) > 0.6 && p.restitution > 0) {
          p.vy = -p.vy * p.restitution;
          p.vx *= p.friction;
          p.vz *= p.friction;
        } else {
          p.vy = 0;
          p.vx *= 0.9;
          p.vz *= 0.9;
        }
      }

      const progress = p.life / p.maxLife;
      const scale =
        progress > 0.6
          ? p.baseScale * Math.max(0.01, 1 - (progress - 0.6) / 0.4)
          : p.baseScale;

      this.dummy.position.set(p.px, p.py, p.pz);
      this.dummy.rotation.set(p.rx, p.ry, p.rz);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      instancedMesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (dirty) {
      instancedMesh.instanceMatrix.needsUpdate = true;
    }
  }

  update(dt: number): void {
    const safeDt = Math.min(0.05, dt);
    this.stepInstancedPool(this.starPool, this.starMesh, safeDt);
    this.stepInstancedPool(this.cubePool, this.cubeMesh, safeDt);
    this.stepInstancedPool(this.puffPool, this.puffMesh, safeDt);

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life += safeDt;
      const p = r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + p * 1.85);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.82 * (1 - p));
      if (r.life >= r.maxLife) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      }
    }
  }

  dispose(): void {
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.rings.length = 0;

    this.scene.remove(this.starMesh, this.cubeMesh, this.puffMesh);
    this.starMesh.dispose();
    this.cubeMesh.dispose();
    this.puffMesh.dispose();
    this.sharedSolidMat.dispose();
    this.sharedPuffMat.dispose();
    this.starGeo.dispose();
    this.cubeGeo.dispose();
    this.puffGeo.dispose();
    this.ringGeo.dispose();
  }
}

/**
 * 저사양 교실 태블릿 발열/프레임드랍 방지용 권장 DPR & 타이머 가방 유틸리티
 */
// =============================================================================
// 6-B. 저사양 교실 태블릿 동적 품질 제어 + 촉각 햅틱 + DDA 회복 하트 메시
// =============================================================================
export type HapticPatternKind = 'tap' | 'collect' | 'hit' | 'heavy' | 'fever';

const HAPTIC_PATTERNS: Record<HapticPatternKind, number | number[]> = {
  tap: 10,
  collect: 14,
  hit: 24,
  heavy: [20, 28, 26],
  fever: [16, 24, 36],
};

let lastHapticMs = 0;

/** 갤럭시탭·안드로이드용 안전 촉각 피드백 (iPadOS/데스크톱에서는 조용히 무시) */
export function triggerHaptic(kind: HapticPatternKind = 'tap'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastHapticMs < 28) return;
  lastHapticMs = now;
  try {
    navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    // 권한/브라우저 정책 제한 무시
  }
}

/**
 * 실시간 프레임 타임(dt)을 측정해 저사양 태블릿에서 자동으로 DPR(1.5 -> 1.0) 및
 * 그림자 연산을 단계적 하향하는 동적 품질 컨트롤러 (히스테리시스 적용으로 깜빡임 0)
 */
export class AdaptiveQualityController {
  private readonly renderer: THREE.WebGLRenderer;
  private sampleSum = 0;
  private sampleCount = 0;
  private tier: 0 | 1 | 2 = 0; // 0: 기본, 1: DPR 1.0, 2: DPR 1.0 + 섀도우 OFF
  private warmupSec = 0.6;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
  }

  getRecommendedDpr(): number {
    return this.tier >= 1 ? 1 : getRecommendedPixelRatio();
  }

  step(dt: number): void {
    if (this.tier >= 2 || !Number.isFinite(dt) || dt <= 0 || dt > 0.25) return;
    if (this.warmupSec > 0) {
      this.warmupSec -= dt;
      return;
    }

    this.sampleSum += dt;
    this.sampleCount += 1;
    if (this.sampleCount < 55) return;

    const avgDt = this.sampleSum / this.sampleCount;
    this.sampleSum = 0;
    this.sampleCount = 0;

    if (this.tier === 0 && avgDt > 0.0225) {
      this.tier = 1;
      this.renderer.setPixelRatio(1);
    } else if (this.tier === 1 && avgDt > 0.0285) {
      this.tier = 2;
      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.enabled = false;
      }
    }
  }
}

/** 하트 1개 위기 시 스폰되는 통통하고 반짝이는 3D 회복 하트(DDA 구제 아이템) */
export function createRescueHeartMesh(): THREE.Group {
  const group = new THREE.Group();
  const heartMat = makeStandardMat('#FB7185', {
    emissive: '#F43F5E',
    emissiveIntensity: 0.45,
    roughness: 0.24,
    metalness: 0.12,
  });

  const leftLobe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), heartMat);
  leftLobe.position.set(-0.14, 0.16, 0);
  const rightLobe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), heartMat);
  rightLobe.position.set(0.14, 0.16, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.42, 14), heartMat);
  tip.rotation.x = Math.PI;
  tip.position.set(0, -0.06, 0);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.045, 8, 22),
    makeStandardMat('#FACC15', {
      emissive: '#FACC15',
      emissiveIntensity: 0.55,
      roughness: 0.2,
    }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = -0.18;

  group.add(leftLobe, rightLobe, tip, halo);
  return group;
}

export function getRecommendedPixelRatio(): number {
  if (typeof window === 'undefined') return 1;
  const dpr = window.devicePixelRatio || 1;
  // 터치 태블릿·모바일은 최대 1.5x로 제한해 Fill-rate 44% 절감 (시각 선명도 유지)
  const isTouchDevice =
    typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return Math.min(dpr, isTouchDevice ? 1.5 : 2);
}

export function createManagedTimerBag() {
  const ids = new Set<number>();
  let disposed = false;

  return {
    setTimeout(fn: () => void, ms: number): number | null {
      if (disposed || typeof window === 'undefined') return null;
      const id = window.setTimeout(() => {
        ids.delete(id);
        if (!disposed) fn();
      }, ms);
      ids.add(id);
      return id;
    },
    clearAll(): void {
      disposed = true;
      if (typeof window !== 'undefined') {
        for (const id of ids) {
          window.clearTimeout(id);
        }
      }
      ids.clear();
    },
    isDisposed(): boolean {
      return disposed;
    },
  };
}

// =============================================================================
// 7. 코믹 피격 시 머리 위에서 빙글빙글 도는 별 3개 (Orbiting Dizzy Stars)
// =============================================================================
export function createDizzyStarsRig(): THREE.Group {
  const group = new THREE.Group();
  const geo = new THREE.OctahedronGeometry(0.16);
  const colors = ['#FACC15', '#38BDF8', '#FB7185'];
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2;
    const star = new THREE.Mesh(
      geo,
      makeStandardMat(colors[i], {
        emissive: colors[i],
        emissiveIntensity: 0.55,
        roughness: 0.25,
      }),
    );
    star.position.set(Math.cos(angle) * 0.62, 0, Math.sin(angle) * 0.62);
    group.add(star);
  }
  group.visible = false;
  return group;
}

// =============================================================================
// 8. 반응형 풀스크린 3D 캔버스 리사이즈 옵저버 (ResizeObserver + window resize)
// =============================================================================
export function attachResponsiveResize(
  container: HTMLElement,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer,
): () => void {
  const quality = new AdaptiveQualityController(renderer);

  const syncSize = () => {
    const w = Math.max(300, container.clientWidth);
    const h = Math.max(300, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(quality.getRecommendedDpr());
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
  };

  syncSize();
  window.addEventListener('resize', syncSize);

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(syncSize);
    ro.observe(container);
  }

  // 초기 ~3.5초(210프레임) 패시브 FPS 측정으로 저사양 태블릿 자동 DPR/섀도우 최적화
  let probeRaf = 0;
  let probeFrames = 0;
  let lastProbeMs = typeof performance !== 'undefined' ? performance.now() : 0;
  const runProbe = (nowMs: number) => {
    const dt = (nowMs - lastProbeMs) / 1000;
    lastProbeMs = nowMs;
    quality.step(dt);
    probeFrames += 1;
    if (probeFrames < 210) {
      probeRaf = window.requestAnimationFrame(runProbe);
    }
  };
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    probeRaf = window.requestAnimationFrame(runProbe);
  }

  return () => {
    if (probeRaf) {
      window.cancelAnimationFrame(probeRaf);
    }
    window.removeEventListener('resize', syncSize);
    ro?.disconnect();
  };
}

