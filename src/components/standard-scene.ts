import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type StandardScene = {
  turn: (radians: number) => void;
  reset: () => void;
  dispose: () => void;
};

// Paint the official crest into the weave so the device only uploads one cloth texture.
async function clothTexture() {
  const crest = new Image();
  crest.src = "/brand/standard-crest.webp";
  await crest.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext("2d")!;
  const dye = ctx.createLinearGradient(0, 0, 512, 768);
  dye.addColorStop(0, "#e33348");
  dye.addColorStop(0.54, "#ab132f");
  dye.addColorStop(1, "#800e29");
  ctx.fillStyle = dye;
  ctx.fillRect(0, 0, 512, 768);
  ctx.strokeStyle = "#ffcd67";
  ctx.lineWidth = 4;
  for (const x of [19, 29, 483, 493]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 768);
    ctx.stroke();
  }
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(256, 346, 241, 247, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(crest, 15, 99, 482, 494);
  ctx.restore();
  ctx.fillStyle = "#edc78c";
  ctx.textAlign = "center";
  ctx.font = "21px Georgia";
  ctx.fillText("S E R V E R   1 8 9 5", 256, 602);
  ctx.strokeStyle = "rgba(245,217,164,.055)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 768; i += 3) {
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
  }
  for (let i = 0; i < 512; i += 3) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 768);
  }
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export async function createStandardScene(
  host: HTMLDivElement,
  motion: MediaQueryList,
  onLost: () => void,
): Promise<StandardScene> {
  const texture = await clothTexture();
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "low-power",
    });
  } catch (error) {
    texture.dispose();
    throw error;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 30);
  camera.position.set(0, 0.1, 6.7);
  const rig = new THREE.Group();
  scene.add(rig);
  const room = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const lightMap = generator.fromScene(room, 0.04);
  scene.environment = lightMap.texture;
  generator.dispose();
  room.dispose();
  const sunlight = new THREE.DirectionalLight(0xffe3af, 3.1);
  sunlight.position.set(-3, 4, 4);
  scene.add(sunlight);
  const edge = new THREE.DirectionalLight(0x99b7ea, 2.4);
  edge.position.set(3, 1, -2);
  scene.add(edge);
  scene.add(new THREE.HemisphereLight(0xffe6be, 0x35242b, 1.3));

  const brass = new THREE.MeshStandardMaterial({
    color: 0xf9b64b,
    metalness: 0.86,
    roughness: 0.3,
  });
  const iron = new THREE.MeshStandardMaterial({
    color: 0x352d27,
    metalness: 0.64,
    roughness: 0.44,
  });
  const velvet = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  function part(
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(x, y, z);
    rig.add(mesh);
    return mesh;
  }
  part(
    new THREE.CylinderGeometry(0.046, 0.061, 3.7, 18),
    iron,
    0,
    -0.04,
    -0.14,
  );
  part(
    new THREE.CylinderGeometry(0.042, 0.042, 2.28, 20),
    brass,
    0,
    1.34,
    -0.06,
  ).rotation.z = Math.PI / 2;
  for (const x of [-1.15, 1.15])
    part(new THREE.SphereGeometry(0.082, 16, 12), brass, x, 1.34, -0.06);
  for (const y of [-1.7, 1.35, 1.63])
    part(
      new THREE.CylinderGeometry(0.078, 0.078, 0.075, 16),
      brass,
      0,
      y,
      -0.14,
    );
  part(new THREE.OctahedronGeometry(0.145), brass, 0, 1.83, -0.14).scale.y =
    1.8;
  const fabric = new THREE.PlaneGeometry(1.86, 2.63, 26, 34);
  const positions = fabric.getAttribute("position");
  const base = new Float32Array(positions.array);
  const cloth = part(fabric, velvet, 0, -0.045, 0.005);
  cloth.frustumCulled = false;
  let yaw = -0.19,
    target = yaw,
    clock = 0,
    raf = 0,
    previous = 0,
    visible = true,
    dragging = false,
    lastX = 0,
    disposed = false,
    lost = false;
  function draw(time: number) {
    raf = 0;
    if (disposed || lost || !visible || document.hidden) return;
    if (!motion.matches && previous && time - previous < 1000 / 30 - 1) {
      raf = requestAnimationFrame(draw);
      return;
    }
    const dt = previous ? Math.min((time - previous) / 1000, 0.05) : 1 / 30;
    previous = time;
    if (!motion.matches) clock += dt;
    yaw = motion.matches ? target : THREE.MathUtils.damp(yaw, target, 9, dt);
    const unfurl = motion.matches ? 1 : 1 - Math.pow(1 - Math.min(clock / 1.15, 1), 3);
    rig.rotation.y = yaw - (1 - unfurl) * .46;
    for (let i = 0; i < positions.count; i++) {
      const x = base[i * 3],
        y = base[i * 3 + 1],
        drop = 0.5 - y / 2.63;
      const point = 0.38 * (1 - Math.abs(x) / 0.93) * drop ** 4;
      positions.setXYZ(
        i,
        x + 0.045 * drop * Math.sin(clock * 1.2 + drop * 3),
        1.315 - (1.315 - y + point) * (.35 + .65 * unfurl),
        0.046 * Math.cos(x * 13) +
          drop *
            (0.13 * Math.sin(x * 5 + clock * 1.6 - drop * 3) +
              0.08 * Math.cos(drop * 6 + clock)),
      );
    }
    positions.needsUpdate = true;
    fabric.computeVertexNormals();
    renderer.render(scene, camera);
    if (!motion.matches) raf = requestAnimationFrame(draw);
  }
  function wake() {
    if (!raf && !disposed && !lost && visible && !document.hidden)
      raf = requestAnimationFrame(draw);
  }
  function resize() {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = Math.max(6.7, 4.8 / camera.aspect);
    camera.updateProjectionMatrix();
    wake();
  }
  function start(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!dragging || !e.isPrimary) return;
    target += (e.clientX - lastX) * 0.012;
    lastX = e.clientX;
    wake();
  }
  function end() {
    dragging = false;
  }
  function loss() {
    lost = true;
    cancelAnimationFrame(raf);
    onLost();
  }
  function visibility() {
    previous = 0;
    wake();
  }
  const bounds = new ResizeObserver(resize);
  bounds.observe(host);
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    visibility();
  });
  viewport.observe(host);
  canvas.addEventListener("pointerdown", start);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("lostpointercapture", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("webglcontextlost", loss);
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", wake);
  resize();
  return {
    turn(amount) {
      target += amount;
      wake();
    },
    reset() {
      target = -0.19;
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      bounds.disconnect();
      viewport.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", wake);
      canvas.removeEventListener("webglcontextlost", loss);
      rig.traverse((item) => {
        if (item instanceof THREE.Mesh) item.geometry.dispose();
      });
      texture.dispose();
      lightMap.dispose();
      brass.dispose();
      iron.dispose();
      velvet.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
