import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw } from 'lucide-react';
import type { AvatarEquipment, StudentProfile } from '../domain/types';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
} from './avatar3d/avatarBuilder';
import { StudentAvatar } from './StudentAvatar';

interface Avatar3DViewerProps {
  student: StudentProfile;
  equipment: AvatarEquipment;
  jumpTrigger?: number;
  height?: number;
}

/**
 * Three.js 기반 3D 풀바디 아바타 뷰어 (상점 피팅룸 전용)
 * - 공용 build3DAvatarRig 재사용
 * - 마우스/터치 길게 눌러 360° 드래그 회전 + 관성 감속 + 정면 보기 + 점프 스핀
 */
export function Avatar3DViewer({
  student,
  equipment,
  jumpTrigger = 0,
  height = 360,
}: Avatar3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState<boolean>(false);

  const rotYRef = useRef<number>(0);
  const rotXRef = useRef<number>(0.08);
  const velYRef = useRef<number>(0);
  const draggingRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const jumpProgressRef = useRef<number>(0);

  useEffect(() => {
    if (jumpTrigger > 0) {
      jumpProgressRef.current = 1.0;
    }
  }, [jumpTrigger]);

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

    const width = Math.max(220, container.clientWidth || 300);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.52, 5.55);
    camera.lookAt(0, 1.18, 0);

    const hemiLight = new THREE.HemisphereLight('#FFFDF8', '#DDD7CC', 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.1);
    keyLight.position.set(3, 5, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FBEAE5', 0.55);
    rimLight.position.set(-3, 3, -3);
    scene.add(rimLight);

    const pivotGroup = new THREE.Group();
    scene.add(pivotGroup);

    // 바닥 원형 턴테이블 받침대
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.2, 0.18, 36),
      makeStandardMat('#EFECE4', { roughness: 0.7 }),
    );
    pedestal.position.y = -0.09;
    pivotGroup.add(pedestal);

    const pedestalRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.14, 0.04, 12, 36),
      makeStandardMat('#D94826', { roughness: 0.4 }),
    );
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = 0.0;
    pivotGroup.add(pedestalRing);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 28),
      makeStandardMat('#18181B', { transparent: true, opacity: 0.16 }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.01;
    pivotGroup.add(shadowDisc);

    const rig = build3DAvatarRig({ student, equipment });
    pivotGroup.add(rig.root);

    const handleResize = () => {
      if (!container) return;
      const nextW = Math.max(220, container.clientWidth || 300);
      camera.aspect = nextW / height;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, height);
    };
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const t = clock.getElapsedTime();

      if (!draggingRef.current) {
        rotYRef.current += velYRef.current;
        velYRef.current *= 0.92;
        if (Math.abs(velYRef.current) < 0.0004) {
          velYRef.current = 0;
        }
      }

      let jumpY = 0;
      let spinOffset = 0;
      let cheerAmount = 0;

      if (jumpProgressRef.current > 0) {
        jumpProgressRef.current = Math.max(0, jumpProgressRef.current - 0.022);
        const p = 1 - jumpProgressRef.current;
        jumpY = Math.sin(p * Math.PI) * 0.62;
        spinOffset = p * Math.PI * 2;
        cheerAmount = Math.sin(p * Math.PI);
      }

      pivotGroup.rotation.y = rotYRef.current + spinOffset;
      pivotGroup.rotation.x = rotXRef.current;

      const breathe = Math.sin(t * 2.8) * 0.035;
      rig.root.position.y = jumpY + Math.max(0, breathe);

      const armSwing = Math.sin(t * 3.1) * 0.16;
      rig.rightArmPivot.rotation.z = armSwing + cheerAmount * 2.1;
      rig.leftArmPivot.rotation.z = -armSwing - cheerAmount * 2.1;

      rig.leftLegGroup.rotation.x = Math.sin(t * 3.1) * 0.12;
      rig.rightLegGroup.rotation.x = -Math.sin(t * 3.1) * 0.12;

      rig.headGroup.rotation.z = Math.sin(t * 2.0) * 0.045;

      // 실시간 표정 애니메이션: 점프 시 jump/happy, 평상시 3초마다 자동 눈 깜빡임
      if (jumpProgressRef.current > 0.5) {
        rig.setExpression('jump');
      } else if (jumpProgressRef.current > 0) {
        rig.setExpression('happy');
      } else if (t % 3.2 < 0.14) {
        rig.setExpression('blink');
      } else {
        rig.setExpression('idle');
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      rig.cancelFaceLoad();
      window.removeEventListener('resize', handleResize);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student.photoDataUrl, student.shirtColor, equipment, height, webglFailed]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    velYRef.current = 0;
    draggingRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;

    rotYRef.current += dx * 0.014;
    velYRef.current = dx * 0.012;
    rotXRef.current = Math.max(-0.35, Math.min(0.45, rotXRef.current + dy * 0.008));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current?.pointerId === e.pointerId) {
      draggingRef.current = null;
    }
  };

  const handleResetView = () => {
    rotYRef.current = 0;
    rotXRef.current = 0.08;
    velYRef.current = 0;
  };

  if (webglFailed) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] p-4"
        style={{ height }}
      >
        <StudentAvatar
          student={{ ...student, equipment }}
          size={140}
          mood={jumpTrigger > 0 ? 'excited' : 'idle'}
        />
      </div>
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-[22px] border-[3px] border-[#1e293b] bg-gradient-to-b from-[#BAE6FD] via-[#E0F2FE] to-[#FEF9C3] shadow-[inset_0_3px_0_rgba(255,255,255,0.75)] select-none"
      style={{ height }}
    >
      {/* 무대 중앙 화사한 스포트라이트 */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.28) 54%, transparent 74%)',
        }}
        aria-hidden="true"
      />
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative z-10 h-full w-full touch-none cursor-grab active:cursor-grabbing"
        aria-label={`${student.name} 3D 아바타 뷰어 (드래그하여 회전)`}
      />

      <button
        type="button"
        onClick={handleResetView}
        className="toy-block-hud absolute top-2.5 right-2.5 z-20 inline-flex h-9 items-center gap-1 bg-white/95 px-2.5 text-xs font-bold text-[#1e293b]"
      >
        <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
        <span>정면</span>
      </button>

      <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-20 flex items-center">
        <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-white/95 px-2.5 py-0.5 text-[11px] font-extrabold text-[#1e293b] shadow-[0_2px_0_#1e293b]">
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>360°</span>
        </span>
      </div>
    </div>
  );
}
