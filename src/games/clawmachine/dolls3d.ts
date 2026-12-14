import * as THREE from 'three';
import { DollSpeciesId } from './types';

let sharedPlushBumpMap: THREE.CanvasTexture | null = null;

/** Generate a soft micro-velvet fleece bump texture for realistic plush fabric sheen */
function getPlushBumpMap(): THREE.CanvasTexture {
  if (sharedPlushBumpMap) return sharedPlushBumpMap;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Soft woven plush micro-dots
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 105 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 1.6, 1.6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  sharedPlushBumpMap = tex;
  return tex;
}

function plushMat(color: string | number, sheenColor?: string | number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.9,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(sheenColor ?? '#ffffff'),
    bumpMap: getPlushBumpMap(),
    bumpScale: 0.012,
  });
}

function glossyMat(color: string | number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.1,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
}

function metallicMat(color: string | number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.25,
    metalness: 0.85,
  });
}

function addShadow(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/** Add sparkling kawaii eyes (with dual catchlight dots), rosy blush, and cute nose */
function addKawaiiFace(
  headGroup: THREE.Group,
  opts: {
    eyeY?: number;
    eyeZ?: number;
    eyeSpread?: number;
    eyeRadius?: number;
    eyeColor?: string;
    noseColor?: string;
    blushColor?: string;
    hasWhiskers?: boolean;
    smileArc?: boolean;
  } = {}
) {
  const {
    eyeY = 0.03,
    eyeZ = 0.245,
    eyeSpread = 0.105,
    eyeRadius = 0.038,
    eyeColor = '#18181b',
    noseColor = '#fb7185',
    blushColor = '#fda4af',
    hasWhiskers = false,
    smileArc = true,
  } = opts;

  const eyeMat = glossyMat(eyeColor);
  const shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blushMat = new THREE.MeshStandardMaterial({
    color: blushColor,
    roughness: 0.9,
    transparent: true,
    opacity: 0.58,
  });

  [-1, 1].forEach((side) => {
    // Eye orb
    const eye = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 18, 18), eyeMat);
    eye.position.set(side * eyeSpread, eyeY, eyeZ);
    eye.scale.set(1, 1.08, 0.72);
    headGroup.add(eye);

    // Big catchlight sparkle
    const glint1 = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 0.34, 10, 10), shineMat);
    glint1.position.set(
      side * eyeSpread - 0.011,
      eyeY + eyeRadius * 0.34,
      eyeZ + eyeRadius * 0.62
    );
    headGroup.add(glint1);

    // Tiny secondary sparkle
    const glint2 = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 0.16, 8, 8), shineMat);
    glint2.position.set(
      side * eyeSpread + 0.012,
      eyeY - eyeRadius * 0.22,
      eyeZ + eyeRadius * 0.64
    );
    headGroup.add(glint2);

    // Rosy cheek blush
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), blushMat);
    blush.scale.set(1.25, 0.7, 0.35);
    blush.position.set(side * (eyeSpread + 0.055), eyeY - 0.058, eyeZ - 0.025);
    headGroup.add(blush);

    if (hasWhiskers) {
      const wMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 });
      [-0.018, 0.012].forEach((dy, idx) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 6), wMat);
        w.rotation.z = Math.PI / 2 + side * (idx === 0 ? 0.15 : -0.1);
        w.position.set(side * (eyeSpread + 0.09), eyeY - 0.04 + dy, eyeZ - 0.03);
        headGroup.add(w);
      });
    }
  });

  // Cute button nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), glossyMat(noseColor));
  nose.scale.set(1.25, 0.85, 0.85);
  nose.position.set(0, eyeY - 0.035, eyeZ + 0.026);
  headGroup.add(nose);

  // Subtle cute "w" / smile mouth
  if (smileArc) {
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.7 });
    [-1, 1].forEach((side) => {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0055, 8, 14, Math.PI), mouthMat);
      arc.rotation.z = Math.PI;
      arc.position.set(side * 0.02, eyeY - 0.058, eyeZ + 0.016);
      headGroup.add(arc);
    });
  }
}

/** Cute ribbon bow accessory */
function createRibbonBow(color: string, scale = 1): THREE.Group {
  const bow = new THREE.Group();
  const mat = plushMat(color, '#ffffff');
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), mat);
  bow.add(knot);
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.11, 14), mat);
    wing.rotation.z = side * (Math.PI / 2);
    wing.scale.set(0.85, 1, 0.55);
    wing.position.set(side * 0.058, 0, 0);
    bow.add(wing);
  });
  bow.scale.setScalar(scale);
  return bow;
}

/** Shared plump plush body with belly patch, chubby arms, and stubby feet */
function buildChubbyBase(
  group: THREE.Group,
  bodyColor: string,
  bellyColor: string,
  pawColor?: string
) {
  const bMat = plushMat(bodyColor);
  const belMat = plushMat(bellyColor);
  const pMat = plushMat(pawColor ?? bodyColor);
  const padMat = plushMat('#fda4af');

  // Plump pear-shaped torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 20), bMat);
  body.scale.set(1.02, 1.08, 0.94);
  body.position.set(0, -0.14, 0);
  group.add(body);

  // Soft belly oval
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 16), belMat);
  belly.scale.set(0.95, 1.05, 0.55);
  belly.position.set(0, -0.15, 0.175);
  group.add(belly);

  // Stubby cute arms
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.12, 10, 14), pMat);
    arm.position.set(side * 0.255, -0.09, 0.06);
    arm.rotation.z = side * 0.52;
    arm.rotation.x = -0.25;
    group.add(arm);

    // Chubby feet sitting forward
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), pMat);
    foot.scale.set(0.92, 0.85, 1.25);
    foot.position.set(side * 0.155, -0.36, 0.14);
    group.add(foot);

    // Little pink paw pad on sole
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), padMat);
    pad.scale.set(0.9, 0.9, 0.35);
    pad.position.set(side * 0.155, -0.36, 0.245);
    group.add(pad);
  });
}

/** Build an exquisite multi-part 3D plush doll for any of the 10 species */
export function createPlushDoll3D(species: DollSpeciesId): THREE.Group {
  const root = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(0, 0.25, 0);
  root.add(head);

  if (species === 'bunny_strawberry') {
    buildChubbyBase(root, '#FFE4EC', '#FFF9FB', '#FFD6E3');
    const mainMat = plushMat('#FFE4EC', '#ffffff');
    const innerEarMat = plushMat('#FDA4AF');

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.275, 24, 22), mainMat);
    headMesh.scale.set(1.06, 0.98, 0.98);
    head.add(headMesh);
    addKawaiiFace(head, { eyeColor: '#271722', noseColor: '#fb7185', blushColor: '#f472b6' });

    // Long floppy lop ears
    [-1, 1].forEach((side) => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.23, 0.12, 0.01);
      earPivot.rotation.z = side * 0.32;
      const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 10, 14), mainMat);
      outer.scale.set(0.95, 1, 0.55);
      outer.position.set(side * 0.04, -0.18, 0);
      earPivot.add(outer);

      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.21, 8, 12), innerEarMat);
      inner.scale.set(0.9, 1, 0.3);
      inner.position.set(side * 0.04, -0.18, 0.032);
      earPivot.add(inner);
      head.add(earPivot);
    });

    // Strawberry hairpin + leaf on head
    const berry = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.11, 14), glossyMat('#f43f5e'));
    berry.rotation.z = Math.PI - 0.35;
    berry.position.set(0.14, 0.27, 0.08);
    head.add(berry);

    const leaf = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.02, 0.025, 6), plushMat('#4ade80'));
    leaf.position.set(0.155, 0.315, 0.08);
    leaf.rotation.z = -0.35;
    head.add(leaf);

    // Neck ribbon bow
    const bow = createRibbonBow('#fb7185', 1.05);
    bow.position.set(0, -0.01, 0.235);
    root.add(bow);

    // Fluffy round pom-pom tail
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 14), plushMat('#ffffff'));
    tail.position.set(0, -0.26, -0.27);
    root.add(tail);
  } else if (species === 'bear_caramel') {
    buildChubbyBase(root, '#D99B66', '#FEF3C7', '#C8844B');
    const bearMat = plushMat('#D99B66', '#fde68a');
    const muzzleMat = plushMat('#FEF3C7');

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.275, 24, 22), bearMat);
    headMesh.scale.set(1.06, 0.98, 0.98);
    head.add(headMesh);

    // Cream snout muzzle
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), muzzleMat);
    muzzle.scale.set(1.18, 0.85, 0.72);
    muzzle.position.set(0, -0.045, 0.225);
    head.add(muzzle);

    addKawaiiFace(head, { eyeColor: '#1c1917', noseColor: '#451a03', blushColor: '#fb923c' });

    // Round teddy ears
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.092, 16, 14), bearMat);
      ear.scale.set(1, 1, 0.65);
      ear.position.set(side * 0.21, 0.22, -0.01);
      head.add(ear);

      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), muzzleMat);
      inner.scale.set(1, 1, 0.45);
      inner.position.set(side * 0.21, 0.22, 0.032);
      head.add(inner);
    });

    // Classic red bow tie
    const bow = createRibbonBow('#e11d48', 1.15);
    bow.position.set(0, -0.01, 0.24);
    root.add(bow);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), bearMat);
    tail.position.set(0, -0.27, -0.26);
    root.add(tail);
  } else if (species === 'panda_bamboo') {
    buildChubbyBase(root, '#F8FAFC', '#FFFFFF', '#1E293B');
    const whiteMat = plushMat('#F8FAFC');
    const blackMat = plushMat('#1E293B', '#475569');

    // Black shoulder strap
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 10, 22), blackMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(0, -0.02, 0);
    root.add(strap);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 22), whiteMat);
    headMesh.scale.set(1.08, 0.96, 0.98);
    head.add(headMesh);

    // Iconic tilted black eye patches
    [-1, 1].forEach((side) => {
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), blackMat);
      patch.scale.set(0.95, 1.25, 0.45);
      patch.rotation.z = side * -0.28;
      patch.position.set(side * 0.105, 0.025, 0.235);
      head.add(patch);

      // Black round ears
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.092, 16, 14), blackMat);
      ear.scale.set(1, 1, 0.68);
      ear.position.set(side * 0.22, 0.22, -0.01);
      head.add(ear);
    });

    addKawaiiFace(head, { eyeZ: 0.258, eyeColor: '#09090b', noseColor: '#1e293b', blushColor: '#fda4af' });

    // Little green bamboo shoot held in hand
    const bamboo = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.24, 10), plushMat('#4ade80'));
    bamboo.position.set(0.23, -0.08, 0.21);
    bamboo.rotation.z = -0.35;
    root.add(bamboo);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), blackMat);
    tail.position.set(0, -0.28, -0.26);
    root.add(tail);
  } else if (species === 'shiba_gold') {
    buildChubbyBase(root, '#F2AE57', '#FFFBEB', '#F2AE57');
    const tanMat = plushMat('#F2AE57', '#fef3c7');
    const creamMat = plushMat('#FFFBEB');

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.275, 24, 22), tanMat);
    headMesh.scale.set(1.08, 0.96, 0.98);
    head.add(headMesh);

    // Cream cheek mask & muzzle
    const cheeks = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 16), creamMat);
    cheeks.scale.set(1.18, 0.62, 0.72);
    cheeks.position.set(0, -0.06, 0.145);
    head.add(cheeks);

    // Classic Shiba white eyebrow dots (豆眉)
    [-1, 1].forEach((side) => {
      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), creamMat);
      brow.scale.set(1.1, 0.85, 0.5);
      brow.position.set(side * 0.085, 0.115, 0.24);
      head.add(brow);

      // Pointed upright Shiba ears
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 14), tanMat);
      ear.position.set(side * 0.18, 0.26, 0.0);
      ear.rotation.z = side * -0.26;
      head.add(ear);

      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.11, 12), creamMat);
      inner.position.set(side * 0.18, 0.25, 0.032);
      inner.rotation.z = side * -0.26;
      head.add(inner);
    });

    addKawaiiFace(head, { eyeColor: '#1c1917', noseColor: '#1c1917', blushColor: '#fb7185' });

    // Red collar + shiny gold bell
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.028, 10, 24), plushMat('#ef4444'));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.015, 0.01);
    root.add(collar);

    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 14), metallicMat('#facc15'));
    bell.position.set(0, -0.02, 0.215);
    root.add(bell);

    // Curled Shiba tail
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.042, 10, 18, Math.PI * 1.45), tanMat);
    tail.position.set(0, -0.18, -0.28);
    tail.rotation.y = Math.PI / 2;
    root.add(tail);
  } else if (species === 'cat_sakura') {
    buildChubbyBase(root, '#FFF5F7', '#FFFFFF', '#FBCFE8');
    const whiteMat = plushMat('#FFF5F7');
    const pinkMat = plushMat('#F472B6', '#ffffff');

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 22), whiteMat);
    headMesh.scale.set(1.08, 0.95, 0.97);
    head.add(headMesh);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.18, 14), pinkMat);
      ear.position.set(side * 0.185, 0.255, 0.01);
      ear.rotation.z = side * -0.28;
      head.add(ear);

      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.11, 12), plushMat('#FFE4EC'));
      inner.position.set(side * 0.185, 0.245, 0.038);
      inner.rotation.z = side * -0.28;
      head.add(inner);
    });

    // Sky-blue crystal eyes + whiskers
    addKawaiiFace(head, {
      eyeColor: '#0284c7',
      noseColor: '#f472b6',
      blushColor: '#f9a8d4',
      hasWhiskers: true,
    });

    const bow = createRibbonBow('#f472b6', 1.0);
    bow.position.set(-0.15, 0.25, 0.12);
    bow.rotation.z = 0.35;
    head.add(bow);

    // Curved fluffy cat tail
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.28, 8, 12), pinkMat);
    tail.position.set(0.14, -0.22, -0.26);
    tail.rotation.x = -0.65;
    tail.rotation.z = -0.45;
    root.add(tail);
  } else if (species === 'penguin_arctic') {
    const blueMat = plushMat('#60A5FA', '#e0f2fe');
    const whiteMat = plushMat('#F8FAFC');
    const beakMat = glossyMat('#FBBF24');

    // Plump egg-shaped penguin body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 26, 22), blueMat);
    body.scale.set(0.98, 1.24, 0.94);
    body.position.set(0, -0.02, 0);
    root.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 18), whiteMat);
    belly.scale.set(0.95, 1.15, 0.56);
    belly.position.set(0, -0.04, 0.185);
    root.add(belly);

    // Move face slightly lower onto egg head
    head.position.set(0, 0.17, 0.04);
    addKawaiiFace(head, {
      eyeY: 0.03,
      eyeZ: 0.27,
      eyeSpread: 0.11,
      eyeColor: '#0f172a',
      noseColor: '#fbbf24',
      blushColor: '#fda4af',
      smileArc: false,
    });

    // Golden beak
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.09, 12), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.015, 0.31);
    head.add(beak);

    // Flapping flippers & webbed feet
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.18, 8, 12), blueMat);
      wing.scale.set(0.65, 1, 1.15);
      wing.position.set(side * 0.32, -0.05, 0.02);
      wing.rotation.z = side * 0.42;
      root.add(wing);

      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), beakMat);
      foot.scale.set(1.1, 0.45, 1.35);
      foot.position.set(side * 0.14, -0.41, 0.12);
      root.add(foot);
    });

    // Cozy red knitted scarf
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.048, 10, 24), plushMat('#ef4444'));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.02, 0.02);
    root.add(scarf);

    const scarfTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.15, 8, 10), plushMat('#ef4444'));
    scarfTail.position.set(0.16, -0.09, 0.23);
    scarfTail.rotation.z = -0.25;
    root.add(scarfTail);
  } else if (species === 'frog_matcha') {
    buildChubbyBase(root, '#86EFAC', '#FEFCE8', '#4ADE80');
    const frogMat = plushMat('#86EFAC', '#dcfce7');

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 20), frogMat);
    headMesh.scale.set(1.16, 0.85, 0.98);
    head.add(headMesh);

    // Top-mounted bulging frog eyes
    [-1, 1].forEach((side) => {
      const bump = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 14), frogMat);
      bump.position.set(side * 0.145, 0.19, 0.07);
      head.add(bump);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), glossyMat('#18181b'));
      eye.position.set(side * 0.145, 0.2, 0.15);
      head.add(eye);

      const glint = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      glint.position.set(side * 0.145 - 0.015, 0.22, 0.195);
      head.add(glint);

      const blush = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#fda4af', transparent: true, opacity: 0.65 })
      );
      blush.scale.set(1.25, 0.72, 0.35);
      blush.position.set(side * 0.165, -0.01, 0.22);
      head.add(blush);
    });

    // Big happy frog smile
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.01, 8, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#14532d' })
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.01, 0.255);
    head.add(smile);

    // Tiny golden frog prince crown
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.055, 0.075, 6), metallicMat('#facc15'));
    crown.position.set(0, 0.245, 0.02);
    head.add(crown);
  } else if (species === 'unicorn_cloud') {
    buildChubbyBase(root, '#F5F3FF', '#FFFFFF', '#DDD6FE');
    const uniMat = plushMat('#F5F3FF', '#ffffff');
    const goldMat = metallicMat('#FBBF24');

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 22), uniMat);
    headMesh.scale.set(1.04, 0.98, 1.05);
    head.add(headMesh);
    addKawaiiFace(head, { eyeColor: '#4338ca', noseColor: '#f472b6', blushColor: '#f9a8d4' });

    // Spiraling metallic gold horn
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 16), goldMat);
    horn.position.set(0, 0.32, 0.1);
    horn.rotation.x = 0.24;
    head.add(horn);

    // Pastel rainbow mane puffs
    const maneColors = ['#f9a8d4', '#fde047', '#93c5fd', '#c4b5fd'];
    maneColors.forEach((col, i) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), plushMat(col));
      puff.position.set(0, 0.22 - i * 0.095, -0.14 - i * 0.045);
      head.add(puff);
    });

    // Cute ears + angel wings
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 12), uniMat);
      ear.position.set(side * 0.16, 0.25, 0.0);
      ear.rotation.z = side * -0.35;
      head.add(ear);

      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), plushMat('#FEF9C3'));
      wing.scale.set(1.2, 0.65, 0.28);
      wing.position.set(side * 0.24, -0.06, -0.2);
      wing.rotation.y = side * -0.45;
      wing.rotation.z = side * 0.35;
      root.add(wing);
    });
  } else if (species === 'cat_lucky') {
    buildChubbyBase(root, '#FB923C', '#FFF7ED', '#FDBA74');
    const orangeMat = plushMat('#FB923C', '#fed7aa');
    const stripeMat = plushMat('#C2410C');

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 22), orangeMat);
    headMesh.scale.set(1.1, 0.95, 0.98);
    head.add(headMesh);

    // Forehead tabby stripes
    [-0.055, 0, 0.055].forEach((x) => {
      const st = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.065, 6, 8), stripeMat);
      st.position.set(x, 0.175, 0.205);
      st.rotation.x = -0.35;
      head.add(st);
    });

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.17, 14), orangeMat);
      ear.position.set(side * 0.185, 0.255, 0);
      ear.rotation.z = side * -0.28;
      head.add(ear);
    });

    addKawaiiFace(head, {
      eyeColor: '#1c1917',
      noseColor: '#fb7185',
      blushColor: '#fda4af',
      hasWhiskers: true,
    });

    // Red collar + golden lucky coin held on chest
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.03, 10, 24), plushMat('#dc2626'));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.015, 0);
    root.add(collar);

    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.028, 20), metallicMat('#facc15'));
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0, -0.15, 0.295);
    root.add(coin);
  } else {
    // dino_starlight
    buildChubbyBase(root, '#5EEAD4', '#FEF9C3', '#2DD4BF');
    const dinoMat = plushMat('#5EEAD4', '#ccfbf1');
    const spikeMat = plushMat('#FDE047');

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.275, 24, 22), dinoMat);
    headMesh.scale.set(1.06, 0.96, 1.08);
    head.add(headMesh);
    addKawaiiFace(head, { eyeColor: '#0f172a', noseColor: '#14b8a6', blushColor: '#fda4af' });

    // Row of cute yellow plush spikes along head & back
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.11, 10), spikeMat);
      spike.position.set(0, 0.28 - i * 0.12, -0.04 - i * 0.075);
      spike.rotation.x = -0.35 - i * 0.22;
      root.add(spike);
    }

    // Chubby dino tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 14), dinoMat);
    tail.rotation.x = -Math.PI / 2 - 0.2;
    tail.position.set(0, -0.25, -0.32);
    root.add(tail);
  }

  addShadow(root);
  return root;
}
