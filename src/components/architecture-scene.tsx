"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";

export const ARCH_NODES: {
  id: string;
  label: string;
  detail: string;
  position: [number, number, number];
  color: string;
}[] = [
  { id: "ui", label: "Shield Scan UI", detail: "Upload · paste · URL", position: [-4, 1.5, 0], color: "#2563eb" },
  { id: "api", label: "Next.js APIs", detail: "/api/scan/*", position: [-1, 0, 1], color: "#1d4ed8" },
  { id: "rules", label: "Rules + Syntax", detail: "SAST · tags · braces", position: [2, 2, -1], color: "#059669" },
  { id: "rust", label: "Rust worker", detail: "Optional engine", position: [2, -1.5, 1], color: "#b45309" },
  { id: "zap", label: "OWASP ZAP", detail: "Dynamic URL scan", position: [4.5, 0.5, 0], color: "#dc2626" },
  { id: "deps", label: "npm + OSV", detail: "CVE reports", position: [2, -2.5, -1], color: "#7c3aed" },
  { id: "gh", label: "GitHub", detail: "Webhook · PR scan", position: [-1, -2.5, -1], color: "#334155" },
  { id: "store", label: "History store", detail: "Database / Postgres", position: [-4, -1, 1], color: "#0f766e" },
];

const EDGES: [string, string][] = [
  ["ui", "api"],
  ["api", "rules"],
  ["api", "rust"],
  ["api", "zap"],
  ["api", "deps"],
  ["api", "gh"],
  ["api", "store"],
  ["ui", "store"],
];

function nodePosition(id: string): THREE.Vector3 {
  const n = ARCH_NODES.find((x) => x.id === id)!;
  return new THREE.Vector3(...n.position);
}

function FlowLine({ from, to }: { from: THREE.Vector3; to: THREE.Vector3 }) {
  const ref = useRef<THREE.Group>(null);
  const points = useMemo(() => [from, to], [from, to]);
  useFrame((state) => {
    if (ref.current) ref.current.position.y = Math.sin(state.clock.elapsedTime * 2) * 0.03;
  });
  return (
    <group ref={ref}>
      <Line points={points} color="#94a3b8" lineWidth={1} opacity={0.7} transparent />
    </group>
  );
}

function ArchNode({
  position,
  color,
}: {
  position: [number, number, number];
  color: string;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (mesh.current) mesh.current.rotation.y = state.clock.elapsedTime * 0.35;
  });

  return (
    <group position={position}>
      <mesh ref={mesh}>
        <boxGeometry args={[1.8, 0.9, 0.55]} />
        <meshStandardMaterial color={color} metalness={0.35} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Scene({
  edgePairs,
}: {
  edgePairs: { id: string; from: THREE.Vector3; to: THREE.Vector3 }[];
}) {
  return (
    <>
      <ambientLight intensity={0.85} />
      <directionalLight position={[5, 8, 4]} intensity={1.1} />
      <pointLight position={[-6, 3, 2]} intensity={0.6} color="#60a5fa" />
      {ARCH_NODES.map((n) => (
        <ArchNode key={n.id} position={n.position} color={n.color} />
      ))}
      {edgePairs.map(({ id, from, to }) => (
        <FlowLine key={id} from={from} to={to} />
      ))}
      <OrbitControls enablePan enableZoom autoRotate autoRotateSpeed={0.6} />
    </>
  );
}

function ArchitectureLegend() {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {ARCH_NODES.map((n) => (
        <li key={n.id} className="flex items-start gap-2 text-xs">
          <span
            className="mt-1 h-3 w-3 shrink-0 rounded-sm"
            style={{ backgroundColor: n.color }}
          />
          <span>
            <span className="font-semibold text-foreground">{n.label}</span>
            <span className="block text-muted">{n.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ArchitectureScene() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  const edgePairs = useMemo(
    () =>
      EDGES.map(([fromId, toId]) => ({
        id: `${fromId}__${toId}`,
        from: nodePosition(fromId),
        to: nodePosition(toId),
      })),
    [],
  );

  return (
    <div className="space-y-4">
      <div className="h-[min(420px,60vh)] w-full overflow-hidden rounded-lg border border-border bg-slate-100 dark:bg-slate-900">
        {mounted ? (
          <Canvas
            camera={{ position: [0, 2.5, 9], fov: 45 }}
            dpr={[1, 1.5]}
            gl={{ antialias: true, powerPreference: "high-performance" }}
          >
            <Scene edgePairs={edgePairs} />
          </Canvas>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">
            Loading 3D view…
          </div>
        )}
      </div>
      <ArchitectureLegend />
      <p className="text-center text-xs text-muted">
        Drag to rotate · scroll to zoom · labels are listed below (avoids React DOM inside WebGL)
      </p>
    </div>
  );
}