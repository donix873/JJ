import { useEffect, useRef, useState } from "react";

// A real orthographic scene. The SVG remains available when WebGL is unavailable.
export default function Geometry() {
  const host = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let disposed = false;
    let destroy = () => {};
    Promise.all([
      import("three"),
      import("three/addons/environments/RoomEnvironment.js"),
    ])
      .then(([T, { RoomEnvironment }]) => {
        if (disposed) return;
        const el = host.current;
        let renderer;
        try {
          renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
        } catch {
          return;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = T.SRGBColorSpace;
        el.appendChild(renderer.domElement);
        const scene = new T.Scene();
        const studio = new RoomEnvironment();
        const generator = new T.PMREMGenerator(renderer);
        const environment = generator.fromScene(studio, 0.035);
        scene.environment = environment.texture;
        studio.dispose();
        generator.dispose();
        const camera = new T.OrthographicCamera(-4, 4, 3.5, -3.5, 0.1, 100);
        camera.position.set(0, 0, 12);
        scene.add(new T.HemisphereLight(0xffffff, 0x333333, 2.2));
        for (const [x, y, z, power] of [
          [-4, 6, 7, 5],
          [5, 0, 3, 3],
          [0, -4, -2, 2],
        ]) {
          const light = new T.DirectionalLight(0xffffff, power);
          light.position.set(x, y, z);
          scene.add(light);
        }
        const composition = new T.Group();
        scene.add(composition);
        function cube(x, y, size, filled = false) {
          const group = new T.Group();
          const shape = new T.BoxGeometry(size, size, size);
          if (filled)
            group.add(
              new T.Mesh(
                shape,
                new T.MeshStandardMaterial({
                  color: 0xbdbdbd,
                  metalness: 0.55,
                  roughness: 0.22,
                  transparent: true,
                  opacity: 0.82,
                }),
              ),
            );
          group.add(
            new T.LineSegments(
              new T.EdgesGeometry(shape),
              new T.LineBasicMaterial({
                color: filled ? 0xeeeeee : 0xa4a4a4,
                transparent: true,
                opacity: filled ? 0.65 : 0.75,
              }),
            ),
          );
          if (!filled) {
            const edges = new T.EdgesGeometry(shape);
            const points = edges.getAttribute("position");
            const material = new T.MeshStandardMaterial({
              color: 0xdddddd,
              metalness: 0.85,
              roughness: 0.15,
            });
            for (let i = 0; i < points.count; i += 2) {
              const from = new T.Vector3().fromBufferAttribute(points, i);
              const to = new T.Vector3().fromBufferAttribute(points, i + 1);
              const direction = to.clone().sub(from);
              const bar = new T.Mesh(
                new T.CylinderGeometry(0.009, 0.009, direction.length(), 6),
                material,
              );
              bar.position.copy(from).add(to).multiplyScalar(0.5);
              bar.quaternion.setFromUnitVectors(
                new T.Vector3(0, 1, 0),
                direction.normalize(),
              );
              group.add(bar);
            }
            edges.dispose();
            shape.dispose();
          }
          group.position.set(x, y, 0);
          group.rotation.set(0.35, -0.55, 0.04);
          composition.add(group);
          return group;
        }
        cube(-2.2, 0.9, 1.06);
        cube(-2.8, -0.15, 0.95);
        cube(-1.0, -1.65, 1.05);
        cube(0.65, -1.28, 1.12);
        cube(-2.0, -1.95, 0.64, true);
        const crystal = new T.Group();
        const shape = new T.IcosahedronGeometry(1.4, 1);
        const position = shape.getAttribute("position");
        // Shared vertex displacement keeps adjacent faces connected.
        for (let i = 0; i < position.count; i++) {
          const x = position.getX(i),
            y = position.getY(i),
            z = position.getZ(i);
          const factor = 1 + 0.13 * Math.sin(x * 3 + y * 4 + z * 2);
          position.setXYZ(i, x * factor, y * factor * 1.14, z * factor);
        }
        shape.computeVertexNormals();
        crystal.add(
          new T.Mesh(
            shape,
            new T.MeshPhysicalMaterial({
              color: 0xf6f6f6,
              metalness: 0.12,
              roughness: 0.035,
              transmission: 0.93,
              thickness: 1.5,
              ior: 1.75,
              clearcoat: 1,
              flatShading: true,
              transparent: false,
              opacity: 1,
              side: T.FrontSide,
              depthWrite: true,
            }),
          ),
        );
        crystal.add(
          new T.Mesh(
            new T.IcosahedronGeometry(0.95, 0),
            new T.MeshStandardMaterial({
              color: 0xaaaaaa,
              metalness: 0.9,
              roughness: 0.1,
              flatShading: true,
            }),
          ),
        );
        crystal.add(
          new T.LineSegments(
            new T.EdgesGeometry(shape, 22),
            new T.LineBasicMaterial({
              color: 0xeeeeee,
              transparent: true,
              opacity: 0.2,
            }),
          ),
        );
        crystal.position.set(1.6, 1.15, 0);
        crystal.rotation.set(0.2, 0.2, -0.18);
        composition.add(crystal);
        for (let i = 0; i < 30; i++) {
          const angle = i * 2.39996;
          const x = Math.cos(angle) * (2.3 + (i % 4) * 0.25) - 0.2;
          const y = Math.sin(angle) * (2.25 + (i % 3) * 0.2);
          cube(x, y, 0.07 + (i % 3) * 0.035, true);
        }
        let visible = true,
          frame = 0,
          last = 0;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
        function render() {
          renderer.render(scene, camera);
        }
        function resize() {
          const { width, height } = el.getBoundingClientRect();
          if (!width || !height) return;
          renderer.setSize(width, height);
          const aspect = width / height;
          camera.left = -3.55 * aspect;
          camera.right = 3.55 * aspect;
          camera.updateProjectionMatrix();
          render();
        }
        const observer = new ResizeObserver(resize);
        observer.observe(el);
        const intersection = new IntersectionObserver((entries) => {
          visible = entries[0].isIntersecting;
        });
        intersection.observe(el);
        function tick(time) {
          frame = requestAnimationFrame(tick);
          if (
            !visible ||
            document.hidden ||
            reduced.matches ||
            time - last < 40
          )
            return;
          last = time;
          crystal.rotation.y = time * 0.00006;
          render();
        }
        resize();
        frame = requestAnimationFrame(tick);
        setReady(true);
        destroy = () => {
          cancelAnimationFrame(frame);
          observer.disconnect();
          intersection.disconnect();
          scene.traverse((o) => {
            o.geometry?.dispose();
            if (o.material) {
              for (const material of [o.material].flat()) material.dispose();
            }
          });
          environment.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch(() => {});
    return () => {
      disposed = true;
      destroy();
    };
  }, []);
  return (
    <div
      className={`geometry ${ready ? "geometry-ready" : ""}`}
      ref={host}
      aria-hidden="true"
      data-ready={ready}
    >
      <svg
        className="geometry-fallback"
        viewBox="0 0 480 480"
        fill="none"
        stroke="#aaa"
      >
        <path d="m80 180 60-30 60 30v80l-60 30-60-30zm0 0 60 30 60-30m-60 30v80M240 70l80-30 80 55 25 120-85 50-90-65zm0 0 100 195 60-170-160-25 185 145-105-175 20 225M175 330l55-25 55 25v70l-55 25-55-25zm0 0 55 25 55-25m-55 25v70" />
      </svg>
    </div>
  );
}
