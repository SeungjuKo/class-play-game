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
      disposeOnEnd: false,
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
        if (b.disposeOnEnd && b.mesh instanceof THREE.Mesh) {
          const mat = b.mesh.material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => m.dispose());
          } else {
            mat.dispose();
          }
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
// 6. 3D 파티클 시스템 (바닥 바운스 별/하트/큐브 폭발 + 발밑 먼지 + 점프 잔상)
// =============================================================================
interface FadeRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class ToyParticleSystem {
  private readonly scene: THREE.Scene;
  private readonly world: RigidBodyWorld;
  private readonly starGeo: THREE.OctahedronGeometry;
  private readonly cubeGeo: THREE.BoxGeometry;
  private readonly puffGeo: THREE.SphereGeometry;
  private readonly ringGeo: THREE.TorusGeometry;
  private readonly rings: FadeRing[] = [];

  constructor(scene: THREE.Scene, world: RigidBodyWorld) {
    this.scene = scene;
    this.world = world;
    this.starGeo = new THREE.OctahedronGeometry(0.15);
    this.cubeGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.puffGeo = new THREE.SphereGeometry(0.14, 8, 6);
    this.ringGeo = new THREE.TorusGeometry(0.42, 0.055, 8, 20);
  }

  /** 18~24개 3D 별/큐브 파편이 사방으로 튀고 바닥에 통통 튕기는 폭발 */
  spawnBurst(pos: THREE.Vector3, colors: string[], count = 20): void {
    for (let i = 0; i < count; i += 1) {
      const color = colors[i % colors.length];
      const mat = makeStandardMat(color, {
        roughness: 0.28,
        metalness: 0.18,
        emissive: color,
        emissiveIntensity: 0.25,
      });
      const mesh = new THREE.Mesh(i % 2 === 0 ? this.starGeo : this.cubeGeo, mat);
      mesh.castShadow = true;
      mesh.position.copy(pos);
      this.scene.add(mesh);

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const spd = 2.6 + Math.random() * 3.8;
      this.world.add({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.8 + Math.random() * 4.4,
        vz: Math.sin(angle) * spd,
        rx: (Math.random() - 0.5) * 13,
        ry: (Math.random() - 0.5) * 13,
        rz: (Math.random() - 0.5) * 13,
        gravity: 19,
        restitution: 0.58,
        friction: 0.8,
        floorY: 0.12,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.25,
        shrinkOut: true,
        initialScale: 0.9 + Math.random() * 0.45,
        disposeOnEnd: true,
      });
    }
  }

  /** 발밑에서 퐁퐁 피어오르는 흰색 구름 먼지(Dust Trail) */
  spawnDustPuff(pos: THREE.Vector3, fever = false): void {
    const mat = makeStandardMat(fever ? '#FEF08A' : '#FFFFFF', {
      roughness: 0.95,
      transparent: true,
      opacity: 0.78,
    });
    const mesh = new THREE.Mesh(this.puffGeo, mat);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.35,
      pos.y + 0.1,
      pos.z + 0.25,
    );
    const initScale = 0.55 + Math.random() * 0.45;
    mesh.scale.setScalar(initScale);
    this.scene.add(mesh);

    this.world.add({
      mesh,
      vx: (Math.random() - 0.5) * 0.6,
      vy: 0.9 + Math.random() * 0.7,
      vz: 2.2 + Math.random() * 1.2,
      rx: 0,
      ry: 0,
      rz: 0,
      gravity: 1.5,
      restitution: 0,
      friction: 1,
      floorY: 0.05,
      life: 0,
      maxLife: 0.34,
      shrinkOut: true,
      initialScale: initScale,
      disposeOnEnd: true,
    });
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

  update(dt: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life += dt;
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
    this.starGeo.dispose();
    this.cubeGeo.dispose();
    this.puffGeo.dispose();
    this.ringGeo.dispose();
  }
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
  const syncSize = () => {
    const w = Math.max(300, container.clientWidth);
    const h = Math.max(300, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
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

  return () => {
    window.removeEventListener('resize', syncSize);
    ro?.disconnect();
  };
}

