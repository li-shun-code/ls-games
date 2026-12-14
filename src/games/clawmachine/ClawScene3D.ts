import * as THREE from 'three';
import {
  CameraViewMode,
  ClawPhase,
  DOLL_CATALOG,
  DollTemplate,
  getDollTemplate,
} from './types';
import { createPlushDoll3D } from './dolls3d';

interface DollBody {
  id: string;
  template: DollTemplate;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotY: number;
  tiltX: number;
  tiltZ: number;
  radius: number;
  caught: boolean;
  fallingInChute: boolean;
}

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

export interface ClawSceneCallbacks {
  onPhaseChange: (phase: ClawPhase) => void;
  onCatch: (doll: DollTemplate) => void;
  onMiss: (message: string) => void;
}

const CAB_HALF_X = 1.9;
const CAB_HALF_Z = 1.7;
const RAIL_Y = 4.25;
const CLAW_HOME_Y = 3.55;
const CLAW_MIN_X = -1.52;
const CLAW_MAX_X = 1.52;
const CLAW_MIN_Z = -1.32;
const CLAW_MAX_Z = 1.32;

// Front-left drop chute zone
const CHUTE_MAX_X = -0.68;
const CHUTE_MIN_Z = 0.58;
const CHUTE_CENTER_X = -1.28;
const CHUTE_CENTER_Z = 1.12;
const CHUTE_WALL_H = 0.78;

const CAMERA_PRESETS: Record<CameraViewMode, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  front: { pos: new THREE.Vector3(0, 3.15, 6.45), target: new THREE.Vector3(0, 1.55, 0) },
  side: { pos: new THREE.Vector3(6.2, 2.95, 0.75), target: new THREE.Vector3(0, 1.45, 0) },
  top: { pos: new THREE.Vector3(0, 7.15, 2.15), target: new THREE.Vector3(0, 0.75, 0.05) },
};

export class ClawScene3D {
  private container: HTMLElement;
  private callbacks: ClawSceneCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private resizeObserver: ResizeObserver;
  private rafId = 0;
  private lastTime = 0;

  // Claw rig
  private bridgeMesh!: THREE.Mesh;
  private trolleyGroup!: THREE.Group;
  private cableMesh!: THREE.Mesh;
  private clawHeadGroup!: THREE.Group;
  private clawLedRingMat!: THREE.MeshStandardMaterial;
  private prongPivots: THREE.Group[] = [];
  private aimRing!: THREE.Mesh;

  // Claw state
  private phase: ClawPhase = 'idle';
  private clawX = 0.25;
  private clawZ = -0.1;
  private clawY = CLAW_HOME_Y;
  private clawOpenAngle = 0.28; // radians
  private swayX = 0;
  private swayZ = 0;
  private swayVelX = 0;
  private swayVelZ = 0;
  private inputDir = { x: 0, z: 0 };

  // Grab state
  private dropTargetY = 0.92;
  private phaseTimer = 0;
  private grabbedDoll: DollBody | null = null;
  private willSlipMidAir = false;
  private slipTriggered = false;
  private slipAtHeight = 2.6;
  private goldenGripActive = false;

  // Dolls & confetti
  private dolls: DollBody[] = [];
  private confetti: ConfettiParticle[] = [];

  // Camera orbit / preset smoothing
  private viewMode: CameraViewMode = 'front';
  private camPos = CAMERA_PRESETS.front.pos.clone();
  private camTarget = CAMERA_PRESETS.front.target.clone();
  private orbitYawOffset = 0;
  private orbitPitchOffset = 0;
  private isDragging = false;
  private lastPointer = { x: 0, y: 0 };

  constructor(container: HTMLElement, callbacks: ClawSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#eef6ff');
    this.scene.fog = new THREE.Fog('#eef6ff', 12, 24);

    const w = Math.max(container.clientWidth, 300);
    const h = Math.max(container.clientHeight, 300);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.buildCabinet();
    this.buildClawRig();
    this.spawnDolls();
    this.bindPointerOrbit();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight('#ffffff', '#bae6fd', 1.05);
    hemi.position.set(0, 8, 0);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff8eb', 1.45);
    key.position.set(3.8, 8.5, 5.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 18;
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 5;
    key.shadow.camera.bottom = -2;
    key.shadow.bias = -0.0008;
    this.scene.add(key);

    // Overhead interior cabinet warm-white LED strip light
    const cabLight = new THREE.PointLight('#fffbeb', 1.9, 9.5, 1.2);
    cabLight.position.set(0, 4.0, 0.2);
    this.scene.add(cabLight);

    // Subtle cool sky-blue rim fill from left
    const rim = new THREE.DirectionalLight('#7dd3fc', 0.65);
    rim.position.set(-5, 3.5, -3);
    this.scene.add(rim);
  }

  private buildCabinet() {
    const cabGroup = new THREE.Group();

    const frameBlueMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.25,
      metalness: 0.15,
      clearcoat: 0.8,
    });
    const ivoryMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.35,
      metalness: 0.05,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      roughness: 0.25,
      metalness: 0.8,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.55,
    });

    // Main exterior base pedestal
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(CAB_HALF_X * 2 + 0.32, 1.4, CAB_HALF_Z * 2 + 0.32),
      frameBlueMat
    );
    base.position.set(0, -0.72, 0);
    base.receiveShadow = true;
    cabGroup.add(base);

    // White trim collar around base
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(CAB_HALF_X * 2 + 0.36, 0.14, CAB_HALF_Z * 2 + 0.36),
      ivoryMat
    );
    trim.position.set(0, -0.04, 0);
    cabGroup.add(trim);

    // Interior playfield floor (leaving hole at front-left chute)
    const rightFloorW = CAB_HALF_X - CHUTE_MAX_X;
    const rightFloor = new THREE.Mesh(
      new THREE.BoxGeometry(rightFloorW, 0.08, CAB_HALF_Z * 2),
      floorMat
    );
    rightFloor.position.set(CHUTE_MAX_X + rightFloorW / 2, -0.04, 0);
    rightFloor.receiveShadow = true;
    cabGroup.add(rightFloor);

    const backLeftW = CHUTE_MAX_X + CAB_HALF_X;
    const backLeftD = CHUTE_MIN_Z + CAB_HALF_Z;
    const backLeftFloor = new THREE.Mesh(
      new THREE.BoxGeometry(backLeftW, 0.08, backLeftD),
      floorMat
    );
    backLeftFloor.position.set(-CAB_HALF_X + backLeftW / 2, -0.04, -CAB_HALF_Z + backLeftD / 2);
    backLeftFloor.receiveShadow = true;
    cabGroup.add(backLeftFloor);

    // Chute dark well + glowing gold/cyan rim
    const chuteWell = new THREE.Mesh(
      new THREE.BoxGeometry(backLeftW - 0.06, 0.9, CAB_HALF_Z - CHUTE_MIN_Z - 0.06),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 })
    );
    chuteWell.position.set(CHUTE_CENTER_X, -0.5, CHUTE_CENTER_Z);
    cabGroup.add(chuteWell);

    // Clear acrylic chute partition walls
    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.1,
      transmission: 0.65,
      transparent: true,
      opacity: 0.42,
    });
    const chuteWallX = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, CHUTE_WALL_H, CAB_HALF_Z - CHUTE_MIN_Z),
      acrylicMat
    );
    chuteWallX.position.set(CHUTE_MAX_X, CHUTE_WALL_H / 2, (CHUTE_MIN_Z + CAB_HALF_Z) / 2);
    cabGroup.add(chuteWallX);

    const chuteWallZ = new THREE.Mesh(
      new THREE.BoxGeometry(CHUTE_MAX_X + CAB_HALF_X, CHUTE_WALL_H, 0.06),
      acrylicMat
    );
    chuteWallZ.position.set((-CAB_HALF_X + CHUTE_MAX_X) / 2, CHUTE_WALL_H / 2, CHUTE_MIN_Z);
    cabGroup.add(chuteWallZ);

    // Golden top rail on chute partition
    const chuteRailX = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.05, CAB_HALF_Z - CHUTE_MIN_Z + 0.04),
      goldMat
    );
    chuteRailX.position.set(CHUTE_MAX_X, CHUTE_WALL_H + 0.02, (CHUTE_MIN_Z + CAB_HALF_Z) / 2);
    cabGroup.add(chuteRailX);

    const chuteRailZ = new THREE.Mesh(
      new THREE.BoxGeometry(CHUTE_MAX_X + CAB_HALF_X + 0.04, 0.05, 0.08),
      goldMat
    );
    chuteRailZ.position.set((-CAB_HALF_X + CHUTE_MAX_X) / 2, CHUTE_WALL_H + 0.02, CHUTE_MIN_Z);
    cabGroup.add(chuteRailZ);

    // 4 vertical corner pillars with LED light strips
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#7dd3fc',
      emissiveIntensity: 1.4,
    });
    const pillarH = 4.6;
    [
      [-CAB_HALF_X - 0.06, -CAB_HALF_Z - 0.06],
      [CAB_HALF_X + 0.06, -CAB_HALF_Z - 0.06],
      [-CAB_HALF_X - 0.06, CAB_HALF_Z + 0.06],
      [CAB_HALF_X + 0.06, CAB_HALF_Z + 0.06],
    ].forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, pillarH, 0.18), frameBlueMat);
      pillar.position.set(px, pillarH / 2 - 0.04, pz);
      pillar.castShadow = true;
      cabGroup.add(pillar);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, pillarH - 0.3, 0.05), ledMat);
      strip.position.set(px * 0.94, pillarH / 2 - 0.04, pz * 0.94);
      cabGroup.add(strip);
    });

    // Back decorative sky-blue pastel wall with cute clouds/stars
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(CAB_HALF_X * 2, pillarH),
      new THREE.MeshStandardMaterial({ color: '#dbeafe', roughness: 0.7 })
    );
    backWall.position.set(0, pillarH / 2, -CAB_HALF_Z);
    backWall.receiveShadow = true;
    cabGroup.add(backWall);

    // Cute 3D clouds & stars on back wall
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
    [
      [-1.1, 3.1],
      [1.05, 2.7],
      [-0.1, 3.6],
    ].forEach(([cx, cy]) => {
      const cloud = new THREE.Group();
      [-0.22, 0, 0.22].forEach((ox, idx) => {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(idx === 1 ? 0.24 : 0.17, 14, 12),
          cloudMat
        );
        puff.scale.set(1.1, 0.8, 0.35);
        puff.position.set(ox, idx === 1 ? 0.06 : 0, 0);
        cloud.add(puff);
      });
      cloud.position.set(cx, cy, -CAB_HALF_Z + 0.06);
      cabGroup.add(cloud);
    });

    // Subtle glass side & front walls
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(CAB_HALF_Z * 2, pillarH), glassMat);
    leftGlass.rotation.y = Math.PI / 2;
    leftGlass.position.set(-CAB_HALF_X, pillarH / 2, 0);
    cabGroup.add(leftGlass);

    const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(CAB_HALF_Z * 2, pillarH), glassMat);
    rightGlass.rotation.y = -Math.PI / 2;
    rightGlass.position.set(CAB_HALF_X, pillarH / 2, 0);
    cabGroup.add(rightGlass);

    // Top arcade marquee header
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(CAB_HALF_X * 2 + 0.36, 0.56, CAB_HALF_Z * 2 + 0.36),
      frameBlueMat
    );
    canopy.position.set(0, pillarH + 0.24, 0);
    cabGroup.add(canopy);

    const marqueeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(CAB_HALF_X * 2 + 0.4, 0.08, CAB_HALF_Z * 2 + 0.4),
      goldMat
    );
    marqueeTrim.position.set(0, pillarH - 0.02, 0);
    cabGroup.add(marqueeTrim);

    // Ceiling side gantry rails (fixed along Z)
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.22,
      metalness: 0.88,
    });
    [-CAB_HALF_X + 0.14, CAB_HALF_X - 0.14].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, CAB_HALF_Z * 2 - 0.2, 12), chromeMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(rx, RAIL_Y, 0);
      cabGroup.add(rail);
    });

    this.scene.add(cabGroup);
  }

  private buildClawRig() {
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.2,
      metalness: 0.9,
    });
    const blueHousingMat = new THREE.MeshPhysicalMaterial({
      color: '#0ea5e9',
      roughness: 0.25,
      metalness: 0.2,
      clearcoat: 0.9,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      roughness: 0.65,
    });

    // Moving X-bridge along Z
    this.bridgeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, CAB_HALF_X * 2 - 0.28, 12),
      chromeMat
    );
    this.bridgeMesh.rotation.z = Math.PI / 2;
    this.bridgeMesh.position.set(0, RAIL_Y, this.clawZ);
    this.scene.add(this.bridgeMesh);

    // Trolley riding on X-bridge
    this.trolleyGroup = new THREE.Group();
    const trolleyBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.36), blueHousingMat);
    this.trolleyGroup.add(trolleyBox);
    this.trolleyGroup.position.set(this.clawX, RAIL_Y, this.clawZ);
    this.scene.add(this.trolleyGroup);

    // Vertical braided steel cable
    this.cableMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 1, 8),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.85 })
    );
    this.scene.add(this.cableMesh);

    // Articulated claw head assembly
    this.clawHeadGroup = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.24, 18), blueHousingMat);
    cap.castShadow = true;
    this.clawHeadGroup.add(cap);

    this.clawLedRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.4,
    });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 10, 24), this.clawLedRingMat);
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.set(0, -0.09, 0);
    this.clawHeadGroup.add(ledRing);

    // 3 curved articulated metallic prongs (120° apart)
    this.prongPivots = [];
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const mount = new THREE.Group();
      mount.rotation.y = angle;
      mount.position.set(0, -0.11, 0);

      const pivot = new THREE.Group();
      pivot.position.set(0.15, 0, 0);

      // Upper outward arm
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.28, 6, 10), chromeMat);
      upper.position.set(0.09, -0.15, 0);
      upper.rotation.z = 0.46;
      upper.castShadow = true;
      pivot.add(upper);

      // Lower inward gripping finger
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.28, 6, 10), chromeMat);
      lower.position.set(0.11, -0.41, 0);
      lower.rotation.z = -0.38;
      lower.castShadow = true;
      pivot.add(lower);

      // Soft silicone rubber grip tip
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), tipMat);
      tip.position.set(0.04, -0.54, 0);
      pivot.add(tip);

      mount.add(pivot);
      this.clawHeadGroup.add(mount);
      this.prongPivots.push(pivot);
    }

    this.scene.add(this.clawHeadGroup);

    // Subtle soft glowing aiming ring on the floor directly beneath claw
    this.aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.32, 32),
      new THREE.MeshBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      })
    );
    this.aimRing.rotation.x = -Math.PI / 2;
    this.aimRing.position.set(this.clawX, 0.02, this.clawZ);
    this.scene.add(this.aimRing);
  }

  public spawnDolls() {
    // Clear existing dolls
    for (const d of this.dolls) {
      this.scene.remove(d.mesh);
    }
    this.dolls = [];
    this.grabbedDoll = null;

    // Include all 10 species + 5 extra cute favorites = 15 plush dolls in cabinet!
    const pool: DollTemplate[] = [
      ...DOLL_CATALOG,
      getDollTemplate('bunny_strawberry'),
      getDollTemplate('cat_sakura'),
      getDollTemplate('panda_bamboo'),
      getDollTemplate('shiba_gold'),
      getDollTemplate('bear_caramel'),
    ];

    // Shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    pool.forEach((tpl, idx) => {
      const mesh = createPlushDoll3D(tpl.id);
      // Place in valid non-chute region, gently layered
      let x = 0;
      let z = 0;
      for (let tries = 0; tries < 25; tries++) {
        x = -1.35 + Math.random() * 2.8;
        z = -1.25 + Math.random() * 2.5;
        // Keep away from drop chute corner
        if (!(x < CHUTE_MAX_X + 0.35 && z > CHUTE_MIN_Z - 0.35)) break;
      }
      const layer = idx >= 10 ? 1 : 0;
      const y = tpl.radius + layer * 0.72 + Math.random() * 0.15;

      const rotY = (Math.random() - 0.5) * 1.1; // Mostly facing towards player so cute faces show!
      const tiltX = (Math.random() - 0.5) * 0.35;
      const tiltZ = (Math.random() - 0.5) * 0.35;

      mesh.position.set(x, y, z);
      mesh.rotation.set(tiltX, rotY, tiltZ);
      this.scene.add(mesh);

      this.dolls.push({
        id: `doll_${Date.now()}_${idx}`,
        template: tpl,
        mesh,
        pos: new THREE.Vector3(x, y, z),
        vel: new THREE.Vector3(0, 0, 0),
        rotY,
        tiltX,
        tiltZ,
        radius: tpl.radius,
        caught: false,
        fallingInChute: false,
      });
    });

    // Run a few settling steps immediately so the pile looks natural on frame 1
    for (let s = 0; s < 35; s++) {
      this.stepDollPhysics(0.025);
    }
  }

  public setInputDirection(x: number, z: number) {
    this.inputDir.x = x;
    this.inputDir.z = z;
  }

  public setViewMode(mode: CameraViewMode) {
    this.viewMode = mode;
    this.orbitYawOffset = 0;
    this.orbitPitchOffset = 0;
  }

  public setGoldenGripVisual(active: boolean) {
    this.goldenGripActive = active;
    if (this.clawLedRingMat) {
      this.clawLedRingMat.color.set(active ? '#facc15' : '#38bdf8');
      this.clawLedRingMat.emissive.set(active ? '#f59e0b' : '#38bdf8');
      this.clawLedRingMat.emissiveIntensity = active ? 2.2 : 1.4;
    }
  }

  public triggerDrop(isGoldenGrip: boolean): boolean {
    if (this.phase !== 'idle') return false;
    this.goldenGripActive = isGoldenGrip;
    this.setGoldenGripVisual(isGoldenGrip);

    // Find highest doll directly under the claw to set realistic drop height
    let targetY = 0.88;
    for (const d of this.dolls) {
      if (d.caught || d.fallingInChute) continue;
      const dx = d.pos.x - this.clawX;
      const dz = d.pos.z - this.clawZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.62) {
        const candidateY = Math.max(0.88, d.pos.y + 0.42);
        if (candidateY > targetY) targetY = candidateY;
      }
    }

    this.dropTargetY = targetY;
    this.grabbedDoll = null;
    this.willSlipMidAir = false;
    this.slipTriggered = false;
    this.setPhase('dropping');
    return true;
  }

  private setPhase(next: ClawPhase) {
    this.phase = next;
    this.phaseTimer = 0;
    this.callbacks.onPhaseChange(next);
  }

  private spawnConfetti(origin: THREE.Vector3) {
    const colors = ['#38bdf8', '#fbbf24', '#fb7185', '#4ade80', '#ffffff', '#f472b6'];
    const geo = new THREE.BoxGeometry(0.08, 0.08, 0.02);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.3,
        metalness: 0.2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.confetti.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.4,
          2.2 + Math.random() * 2.8,
          (Math.random() - 0.5) * 3.4
        ),
        rotVel: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        life: 1.6 + Math.random() * 0.6,
      });
    }
  }

  private evaluateGrab() {
    let best: DollBody | null = null;
    let bestDist = Infinity;

    for (const d of this.dolls) {
      if (d.caught || d.fallingInChute) continue;
      const dist = Math.hypot(d.pos.x - this.clawX, d.pos.z - this.clawZ);
      const yDiff = Math.abs(d.pos.y - (this.clawY - 0.46));
      if (dist < 0.66 && yDiff < 0.72 && dist < bestDist) {
        best = d;
        bestDist = dist;
      }
    }

    if (!best) {
      this.grabbedDoll = null;
      return;
    }

    // Skill-based + Golden Pity grip probability
    // Dead-center (<0.28): very high chance; decent (<0.46): solid chance; edge (0.46..0.66): risky slip!
    let catchProb = 0.25;
    if (bestDist < 0.28) catchProb = 0.88;
    else if (bestDist < 0.44) catchProb = 0.66;
    else catchProb = 0.32;

    catchProb /= best.template.weight;
    if (this.goldenGripActive) {
      catchProb = bestDist < 0.52 ? 0.98 : 0.75;
    }

    this.grabbedDoll = best;
    const roll = Math.random();
    if (roll > catchProb) {
      // Exciting near-miss: lifts partway then slips out of prongs!
      this.willSlipMidAir = true;
      this.slipAtHeight = 1.9 + Math.random() * 1.15;
    } else {
      this.willSlipMidAir = false;
    }
  }

  private stepClawFSM(dt: number) {
    const moveSpeed = 1.85;

    if (this.phase === 'idle') {
      let vx = this.inputDir.x;
      let vz = this.inputDir.z;

      // Adapt joystick direction to current camera view so pressing Left/Right always matches screen!
      if (this.viewMode === 'side') {
        const tmp = vx;
        vx = -vz;
        vz = tmp;
      }

      const len = Math.hypot(vx, vz);
      if (len > 1) {
        vx /= len;
        vz /= len;
      }

      const prevX = this.clawX;
      const prevZ = this.clawZ;
      this.clawX = THREE.MathUtils.clamp(this.clawX + vx * moveSpeed * dt, CLAW_MIN_X, CLAW_MAX_X);
      this.clawZ = THREE.MathUtils.clamp(this.clawZ + vz * moveSpeed * dt, CLAW_MIN_Z, CLAW_MAX_Z);

      // Pendulum sway impulse from horizontal movement
      this.swayVelX -= (this.clawX - prevX) * 6.5;
      this.swayVelZ -= (this.clawZ - prevZ) * 6.5;

      this.clawOpenAngle = THREE.MathUtils.lerp(this.clawOpenAngle, 0.26, dt * 8);
    } else if (this.phase === 'dropping') {
      this.clawOpenAngle = THREE.MathUtils.lerp(this.clawOpenAngle, 0.68, dt * 10);
      this.clawY -= 2.25 * dt;
      if (this.clawY <= this.dropTargetY) {
        this.clawY = this.dropTargetY;
        this.setPhase('closing');
      }
    } else if (this.phase === 'closing') {
      this.phaseTimer += dt;
      this.clawOpenAngle = THREE.MathUtils.lerp(this.clawOpenAngle, 0.08, dt * 10);
      if (this.phaseTimer >= 0.48) {
        this.evaluateGrab();
        this.setPhase('lifting');
      }
    } else if (this.phase === 'lifting') {
      this.clawY += 1.65 * dt;
      if (this.grabbedDoll) {
        this.grabbedDoll.pos.set(this.clawX + this.swayX * 0.4, this.clawY - 0.5, this.clawZ + this.swayZ * 0.4);
        this.grabbedDoll.vel.set(0, 0, 0);

        if (this.willSlipMidAir && !this.slipTriggered && this.clawY >= this.slipAtHeight) {
          this.slipTriggered = true;
          this.grabbedDoll.vel.set((Math.random() - 0.5) * 0.6, -0.4, (Math.random() - 0.5) * 0.6);
          this.grabbedDoll = null;
          this.clawOpenAngle = 0.34;
        }
      }

      if (this.clawY >= CLAW_HOME_Y) {
        this.clawY = CLAW_HOME_Y;
        this.setPhase('returning');
      }
    } else if (this.phase === 'returning') {
      const dx = CHUTE_CENTER_X - this.clawX;
      const dz = CHUTE_CENTER_Z - this.clawZ;
      const dist = Math.hypot(dx, dz);
      const step = 1.95 * dt;
      if (dist <= step) {
        this.clawX = CHUTE_CENTER_X;
        this.clawZ = CHUTE_CENTER_Z;
        this.setPhase('releasing');
      } else {
        const mx = (dx / dist) * step;
        const mz = (dz / dist) * step;
        this.clawX += mx;
        this.clawZ += mz;
        this.swayVelX -= mx * 4.5;
        this.swayVelZ -= mz * 4.5;
      }

      if (this.grabbedDoll) {
        this.grabbedDoll.pos.set(this.clawX + this.swayX * 0.45, this.clawY - 0.5, this.clawZ + this.swayZ * 0.45);
        this.grabbedDoll.vel.set(0, 0, 0);
      }
    } else if (this.phase === 'releasing') {
      this.phaseTimer += dt;
      this.clawOpenAngle = THREE.MathUtils.lerp(this.clawOpenAngle, 0.65, dt * 11);

      if (this.grabbedDoll && this.phaseTimer >= 0.12) {
        const wonDoll = this.grabbedDoll;
        wonDoll.fallingInChute = true;
        wonDoll.vel.set(0, -1.6, 0);
        this.grabbedDoll = null;

        this.spawnConfetti(new THREE.Vector3(CHUTE_CENTER_X, 1.3, CHUTE_CENTER_Z));
        this.callbacks.onCatch(wonDoll.template);
      }

      if (this.phaseTimer >= 0.85) {
        if (this.slipTriggered) {
          this.callbacks.onMiss('差一点就抓稳了！娃娃在半空滑脱了，幸运能量已蓄能！');
        } else if (!this.dolls.some((d) => d.fallingInChute && !d.caught)) {
          // If no doll was caught during this cycle
          this.callbacks.onMiss('这次抓空啦，可以切换「侧面/俯视」视角精准对准哦！');
        }
        this.setPhase('idle');
      }
    }

    // Spring-damped pendulum sway
    const springK = 22;
    const damp = 5.5;
    this.swayVelX += (-springK * this.swayX - damp * this.swayVelX) * dt;
    this.swayVelZ += (-springK * this.swayZ - damp * this.swayVelZ) * dt;
    this.swayX = THREE.MathUtils.clamp(this.swayX + this.swayVelX * dt, -0.25, 0.25);
    this.swayZ = THREE.MathUtils.clamp(this.swayZ + this.swayVelZ * dt, -0.25, 0.25);

    // Update Three.js rig transforms
    this.bridgeMesh.position.z = this.clawZ;
    this.trolleyGroup.position.set(this.clawX, RAIL_Y, this.clawZ);

    const cableLen = Math.max(0.15, RAIL_Y - this.clawY);
    this.cableMesh.scale.set(1, cableLen, 1);
    this.cableMesh.position.set(this.clawX, this.clawY + cableLen / 2, this.clawZ);

    this.clawHeadGroup.position.set(this.clawX + this.swayX * 0.35, this.clawY, this.clawZ + this.swayZ * 0.35);
    this.clawHeadGroup.rotation.z = -this.swayX * 1.1;
    this.clawHeadGroup.rotation.x = this.swayZ * 1.1;

    for (const pivot of this.prongPivots) {
      pivot.rotation.z = this.clawOpenAngle;
    }

    this.aimRing.visible = this.phase === 'idle';
    this.aimRing.position.set(this.clawX, 0.02, this.clawZ);
  }

  private stepDollPhysics(dt: number) {
    const gravity = -9.8;

    for (const d of this.dolls) {
      if (d.caught || d === this.grabbedDoll) continue;

      if (d.fallingInChute) {
        d.vel.y += gravity * dt;
        d.pos.addScaledVector(d.vel, dt);
        d.rotY += 3.5 * dt;
        d.mesh.position.copy(d.pos);
        d.mesh.rotation.set(d.tiltX, d.rotY, d.tiltZ);
        if (d.pos.y < -0.95) {
          d.caught = true;
          d.mesh.visible = false;
        }
        continue;
      }

      d.vel.y += gravity * dt;
      d.pos.addScaledVector(d.vel, dt);

      // Floor collision (outside chute)
      const inChute = d.pos.x < CHUTE_MAX_X && d.pos.z > CHUTE_MIN_Z;
      if (!inChute && d.pos.y < d.radius) {
        d.pos.y = d.radius;
        if (d.vel.y < -0.4) d.vel.y *= -0.18;
        else d.vel.y = 0;
        d.vel.x *= 0.84;
        d.vel.z *= 0.84;
      } else if (inChute) {
        // Fell accidentally into prize chute!
        if (d.pos.y < 0.05) {
          d.fallingInChute = true;
          this.spawnConfetti(new THREE.Vector3(CHUTE_CENTER_X, 1.0, CHUTE_CENTER_Z));
          this.callbacks.onCatch(d.template);
        }
      }

      // Outer cabinet walls
      const minX = -CAB_HALF_X + d.radius + 0.05;
      const maxX = CAB_HALF_X - d.radius - 0.05;
      const minZ = -CAB_HALF_Z + d.radius + 0.05;
      const maxZ = CAB_HALF_Z - d.radius - 0.05;

      if (d.pos.x < minX) {
        d.pos.x = minX;
        d.vel.x *= -0.3;
      } else if (d.pos.x > maxX) {
        d.pos.x = maxX;
        d.vel.x *= -0.3;
      }
      if (d.pos.z < minZ) {
        d.pos.z = minZ;
        d.vel.z *= -0.3;
      } else if (d.pos.z > maxZ) {
        d.pos.z = maxZ;
        d.vel.z *= -0.3;
      }

      // Acrylic chute barrier collision when below chute wall height
      if (d.pos.y < CHUTE_WALL_H + d.radius * 0.65) {
        if (d.pos.x < CHUTE_MAX_X + d.radius + 0.04 && d.pos.z > CHUTE_MIN_Z - d.radius - 0.04) {
          const penX = CHUTE_MAX_X + d.radius + 0.04 - d.pos.x;
          const penZ = d.pos.z - (CHUTE_MIN_Z - d.radius - 0.04);
          if (penX < penZ) {
            d.pos.x = CHUTE_MAX_X + d.radius + 0.04;
            if (d.vel.x < 0) d.vel.x *= -0.25;
          } else {
            d.pos.z = CHUTE_MIN_Z - d.radius - 0.04;
            if (d.vel.z > 0) d.vel.z *= -0.25;
          }
        }
      }
    }

    // Sphere-to-sphere plush nesting collisions
    for (let i = 0; i < this.dolls.length; i++) {
      const a = this.dolls[i];
      if (a.caught || a.fallingInChute || a === this.grabbedDoll) continue;
      for (let j = i + 1; j < this.dolls.length; j++) {
        const b = this.dolls[j];
        if (b.caught || b.fallingInChute || b === this.grabbedDoll) continue;

        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const dz = b.pos.z - a.pos.z;
        const dist = Math.hypot(dx, dy, dz);
        const minDist = (a.radius + b.radius) * 0.88; // Slight plush squish!

        if (dist > 0.0001 && dist < minDist) {
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;

          a.pos.x -= nx * overlap;
          a.pos.y = Math.max(a.radius, a.pos.y - ny * overlap * 0.4);
          a.pos.z -= nz * overlap;

          b.pos.x += nx * overlap;
          b.pos.y = Math.max(b.radius, b.pos.y + ny * overlap * 0.4);
          b.pos.z += nz * overlap;
        }
      }
    }

    // Sync mesh transforms
    for (const d of this.dolls) {
      if (d.caught) continue;
      d.mesh.position.copy(d.pos);
      if (d === this.grabbedDoll) {
        d.mesh.rotation.set(this.swayZ * 0.9, d.rotY, -this.swayX * 0.9);
      } else {
        d.mesh.rotation.set(d.tiltX, d.rotY, d.tiltZ);
      }
    }
  }

  private stepConfetti(dt: number) {
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.life -= dt;
      p.vel.y -= 5.2 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.confetti.splice(i, 1);
      }
    }
  }

  private stepCamera(dt: number) {
    const preset = CAMERA_PRESETS[this.viewMode];
    const desired = preset.pos.clone();

    // Apply subtle user drag orbit offset around Y/X
    if (this.orbitYawOffset !== 0 || this.orbitPitchOffset !== 0) {
      const offset = desired.clone().sub(preset.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += this.orbitYawOffset;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi + this.orbitPitchOffset, 0.28, 1.48);
      desired.copy(preset.target).add(new THREE.Vector3().setFromSpherical(spherical));
    }

    this.camPos.lerp(desired, Math.min(1, dt * 6));
    this.camTarget.lerp(preset.target, Math.min(1, dt * 6));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  private bindPointerOrbit() {
    const el = this.renderer.domElement;
    const onDown = (e: PointerEvent) => {
      this.isDragging = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.orbitYawOffset = THREE.MathUtils.clamp(this.orbitYawOffset - dx * 0.006, -1.1, 1.1);
      this.orbitPitchOffset = THREE.MathUtils.clamp(this.orbitPitchOffset - dy * 0.004, -0.35, 0.35);
    };
    const onUp = () => {
      this.isDragging = false;
    };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    this.cleanupPointer = () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }

  private cleanupPointer: (() => void) | null = null;

  private handleResize() {
    const w = Math.max(this.container.clientWidth, 300);
    const h = Math.max(this.container.clientHeight, 300);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.stepClawFSM(dt);
    this.stepDollPhysics(dt);
    this.stepConfetti(dt);
    this.stepCamera(dt);

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.cleanupPointer?.();
    this.renderer.dispose();
  }
}
