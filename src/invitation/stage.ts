import * as THREE from "three";

export type Mood = "shy" | "hope" | "joy" | "surprise" | "listen" | "think";

export type StageApi = {
  setMood: (mood: Mood) => void;
  setFinale: (on: boolean) => void;
  pulse: () => void;
  dispose: () => void;
};

type Pose = {
  lz: number;
  lx: number;
  lfx: number;
  rz: number;
  rx: number;
  rfx: number;
  hx: number;
  hy: number;
  hz: number;
  open: number;
  blush: number;
};

const POSE: Record<Mood, Pose> = {
  shy: {
    lz: 0.28,
    lx: 0.08,
    lfx: -0.35,
    rz: -0.28,
    rx: 0.08,
    rfx: -0.35,
    hx: 0.16,
    hy: -0.08,
    hz: 0.04,
    open: 0,
    blush: 0.55,
  },
  hope: {
    lz: 0.72,
    lx: -0.55,
    lfx: -1.25,
    rz: -0.72,
    rx: -0.55,
    rfx: -1.25,
    hx: 0.02,
    hy: 0.08,
    hz: 0,
    open: 0,
    blush: 0.42,
  },
  joy: {
    lz: -1.15,
    lx: -0.25,
    lfx: -0.35,
    rz: 1.15,
    rx: -0.25,
    rfx: -0.35,
    hx: -0.12,
    hy: 0,
    hz: 0,
    open: 0,
    blush: 0.48,
  },
  surprise: {
    lz: -0.35,
    lx: -2.35,
    lfx: -0.7,
    rz: 0.35,
    rx: -2.35,
    rfx: -0.7,
    hx: -0.06,
    hy: 0,
    hz: 0,
    open: 1,
    blush: 0.72,
  },
  listen: {
    lz: 0.22,
    lx: 0.15,
    lfx: -0.25,
    rz: -0.18,
    rx: 0.05,
    rfx: -0.2,
    hx: 0.06,
    hy: 0.32,
    hz: 0.08,
    open: 0,
    blush: 0.28,
  },
  think: {
    lz: 0.28,
    lx: 0.12,
    lfx: -0.2,
    rz: -0.95,
    rx: -1.55,
    rfx: -1.35,
    hx: 0.12,
    hy: 0.18,
    hz: -0.06,
    open: 0,
    blush: 0.22,
  },
};

const HUG: Pose = {
  lz: -0.55,
  lx: -1.35,
  lfx: -0.85,
  rz: 0.55,
  rx: -1.35,
  rfx: -0.85,
  hx: 0.08,
  hy: 0.42,
  hz: 0.04,
  open: 0,
  blush: 0.8,
};

const BOY_HUG: Pose = {
  lz: 0.55,
  lx: -1.15,
  lfx: -0.95,
  rz: -0.85,
  rx: -1.2,
  rfx: -0.7,
  hx: 0.28,
  hy: -0.48,
  hz: 0,
  open: 0,
  blush: 0.35,
};

const BOY_IDLE: Pose = {
  lz: 0.18,
  lx: 0.12,
  lfx: -0.15,
  rz: -0.18,
  rx: 0.12,
  rfx: -0.15,
  hx: 0,
  hy: 0,
  hz: 0,
  open: 0,
  blush: 0.12,
};

type Figure = {
  root: THREE.Group;
  bob: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  foreL: THREE.Group;
  foreR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  smile: THREE.Object3D;
  mouth: THREE.Object3D;
  blush: THREE.Mesh[];
  eyes: THREE.Group;
  locks: THREE.Object3D[];
};

function damp(current: number, target: number, dt: number, speed = 7) {
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

function makeGradient() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ["#8d8d8d", "#c4c4c4", "#ececec", "#ffffff"].forEach((hex, index) => {
    ctx.fillStyle = hex;
    ctx.fillRect(index, 0, 1, 1);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

function heartGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.32);
  shape.bezierCurveTo(-0.35, -0.05, -0.55, 0.22, -0.32, 0.42);
  shape.bezierCurveTo(-0.16, 0.56, 0, 0.42, 0, 0.28);
  shape.bezierCurveTo(0, 0.42, 0.16, 0.56, 0.32, 0.42);
  shape.bezierCurveTo(0.55, 0.22, 0.35, -0.05, 0, -0.32);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

export function mountStage(canvas: HTMLCanvasElement): StageApi {
  const gradient = makeGradient();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const toon = (color: number) => {
    const material = new THREE.MeshToonMaterial({ color, gradientMap: gradient });
    mats.push(material);
    return material;
  };
  const basic = (color: number, opacity = 1) => {
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity >= 1,
    });
    mats.push(material);
    return material;
  };

  const skin = toon(0xf0c2ae);
  const skinBoy = toon(0xe7b497);
  const blonde = toon(0xf0d48a);
  const blondeDeep = toon(0xd7b15d);
  const dress = toon(0xd45368);
  const dressDeep = toon(0x8f3548);
  const sweater = toon(0x5a3a44);
  const pants = toon(0x24181c);
  const shoe = toon(0x1a1416);
  const white = toon(0xfffaf6);
  const iris = toon(0x7f948c);
  const pupil = toon(0x1a1416);
  const lip = toon(0xc45b6a);
  const blushMat = basic(0xe07a88, 0.45);
  const shadowMat = basic(0x24181c, 0.08);

  const track = (geo: THREE.BufferGeometry) => {
    geos.push(geo);
    return geo;
  };

  const sphere = (r: number, w = 20, h = 14) => track(new THREE.SphereGeometry(r, w, h));
  const capsule = (r: number, len: number) => track(new THREE.CapsuleGeometry(r, len, 4, 10));

  function outline(_mesh: THREE.Mesh, _amount = 0.035) {
    void _mesh;
    void _amount;
  }

  function makeArm(sleeve: THREE.Material, handMat: THREE.Material, slim = 1) {
    const pivot = new THREE.Group();
    const upper = new THREE.Mesh(capsule(0.055 * slim, 0.22), sleeve);
    upper.position.y = -0.16;
    outline(upper, 0.04);
    pivot.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    pivot.add(elbow);
    const fore = new THREE.Mesh(capsule(0.046 * slim, 0.18), handMat);
    fore.position.y = -0.13;
    elbow.add(fore);
    const hand = new THREE.Mesh(sphere(0.052 * slim, 12, 10), handMat);
    hand.position.y = -0.26;
    elbow.add(hand);
    return { pivot, elbow };
  }

  function makeLeg(cloth: THREE.Material, length: number) {
    const pivot = new THREE.Group();
    const leg = new THREE.Mesh(capsule(0.07, length), cloth);
    leg.position.y = -(length * 0.5 + 0.05);
    outline(leg, 0.03);
    pivot.add(leg);
    const foot = new THREE.Mesh(sphere(0.07, 12, 8), shoe);
    foot.scale.set(1, 0.55, 1.45);
    foot.position.set(0, -(length + 0.12), 0.04);
    pivot.add(foot);
    return pivot;
  }

  function face(
    head: THREE.Group,
    scale: number,
    lightEyes: boolean,
    lidSkin: THREE.Material,
  ): Pick<Figure, "smile" | "mouth" | "blush" | "eyes"> {
    const eyes = new THREE.Group();
    head.add(eyes);
    const eyeGeo = sphere(0.062 * scale, 16, 12);
    const irisGeo = sphere(0.036 * scale, 12, 10);
    const pupilGeo = sphere(0.018 * scale, 10, 8);
    const dotGeo = sphere(0.011 * scale, 8, 6);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, white);
      eye.position.set(0.078 * side * scale, 0.03 * scale, 0.2 * scale);
      eye.scale.set(1, 1.08, 0.72);
      eyes.add(eye);
      const color = new THREE.Mesh(irisGeo, lightEyes ? iris : pupil);
      color.position.set(0.078 * side * scale, 0.02 * scale, 0.248 * scale);
      eyes.add(color);
      const dark = new THREE.Mesh(pupilGeo, pupil);
      dark.position.set(0.078 * side * scale, 0.018 * scale, 0.272 * scale);
      eyes.add(dark);
      const shine = new THREE.Mesh(dotGeo, white);
      shine.position.set(0.092 * side * scale, 0.042 * scale, 0.286 * scale);
      eyes.add(shine);
      const lid = new THREE.Mesh(sphere(0.066 * scale, 12, 8), lidSkin);
      lid.position.set(0.078 * side * scale, 0.078 * scale, 0.19 * scale);
      lid.scale.set(1.2, 0.38, 0.5);
      eyes.add(lid);
    }
    const blush: THREE.Mesh[] = [];
    const cheekMat = blushMat.clone();
    mats.push(cheekMat);
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(sphere(0.055 * scale, 10, 8), cheekMat);
      cheek.position.set(0.12 * side * scale, -0.04 * scale, 0.16 * scale);
      cheek.scale.set(1.3, 0.75, 0.4);
      head.add(cheek);
      blush.push(cheek);
    }
    const smile = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.045 * scale, 0.012 * scale, 8, 14, Math.PI)),
      lip,
    );
    smile.position.set(0, -0.09 * scale, 0.23 * scale);
    smile.rotation.z = Math.PI;
    smile.rotation.x = 0.15;
    head.add(smile);
    const mouth = new THREE.Mesh(sphere(0.032 * scale, 10, 8), lip);
    mouth.position.set(0, -0.085 * scale, 0.23 * scale);
    mouth.scale.set(1.1, 0.7, 0.5);
    mouth.visible = false;
    head.add(mouth);
    const nose = new THREE.Mesh(sphere(0.026 * scale, 10, 8), lidSkin);
    nose.position.set(0, -0.02 * scale, 0.25 * scale);
    nose.scale.set(0.85, 0.7, 0.7);
    head.add(nose);
    return { smile, mouth, blush, eyes };
  }

  function makeGirl(): Figure {
    const root = new THREE.Group();
    const bob = new THREE.Group();
    root.add(bob);

    const legL = makeLeg(skin, 0.28);
    const legR = makeLeg(skin, 0.28);
    legL.position.set(-0.09, 0.62, 0);
    legR.position.set(0.09, 0.62, 0);
    bob.add(legL, legR);

    const skirt = new THREE.Mesh(track(new THREE.ConeGeometry(0.36, 0.62, 28)), dress);
    skirt.position.y = 0.78;
    outline(skirt, 0.02);
    bob.add(skirt);

    const torso = new THREE.Mesh(capsule(0.145, 0.26), dress);
    torso.position.y = 1.18;
    outline(torso, 0.025);
    bob.add(torso);

    const collar = new THREE.Mesh(sphere(0.08, 12, 8), white);
    collar.position.set(0, 1.34, 0.06);
    collar.scale.set(1.1, 0.45, 0.7);
    bob.add(collar);

    const knot = new THREE.Mesh(sphere(0.035, 10, 8), dressDeep);
    knot.position.set(0, 1.3, 0.14);
    const loopL = new THREE.Mesh(sphere(0.055, 10, 8), dressDeep);
    loopL.scale.set(1.4, 0.7, 0.45);
    loopL.position.set(-0.07, 1.31, 0.12);
    const loopR = loopL.clone();
    loopR.position.x = 0.07;
    bob.add(knot, loopL, loopR);

    const head = new THREE.Group();
    head.position.y = 1.55;
    bob.add(head);
    const skull = new THREE.Mesh(sphere(0.24, 28, 20), skin);
    outline(skull, 0.03);
    head.add(skull);

    const hairCap = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.252, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      blonde,
    );
    hairCap.position.set(0, 0.02, -0.02);
    head.add(hairCap);

    for (const x of [-0.09, 0, 0.09]) {
      const bang = new THREE.Mesh(sphere(0.05, 10, 8), blonde);
      bang.position.set(x, 0.145, 0.19);
      bang.scale.set(1.2, 0.48, 0.5);
      head.add(bang);
    }

    const locks: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(capsule(0.05, 0.72), side < 0 ? blonde : blondeDeep);
      lock.position.set(0.2 * side, -0.42, -0.05);
      lock.rotation.z = -0.08 * side;
      head.add(lock);
      locks.push(lock);
    }
    const back = new THREE.Mesh(capsule(0.08, 0.7), blondeDeep);
    back.position.set(0, -0.42, -0.14);
    head.add(back);
    locks.push(back);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(sphere(0.045, 10, 8), skin);
      ear.position.set(0.22 * side, -0.02, 0);
      ear.scale.set(0.45, 0.7, 0.4);
      head.add(ear);
    }

    const parts = face(head, 1, true, skin);
    const left = makeArm(dress, skin, 0.92);
    const right = makeArm(dress, skin, 0.92);
    left.pivot.position.set(-0.22, 1.32, 0);
    right.pivot.position.set(0.22, 1.32, 0);
    bob.add(left.pivot, right.pivot);

    const disc = new THREE.Mesh(track(new THREE.CircleGeometry(0.42, 24)), shadowMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.02;
    root.add(disc);

    return {
      root,
      bob,
      head,
      armL: left.pivot,
      armR: right.pivot,
      foreL: left.elbow,
      foreR: right.elbow,
      legL,
      legR,
      locks,
      ...parts,
    };
  }

  function makeBoy(): Figure {
    const root = new THREE.Group();
    const bob = new THREE.Group();
    root.add(bob);

    const legL = makeLeg(pants, 0.52);
    const legR = makeLeg(pants, 0.52);
    legL.position.set(-0.11, 0.86, 0);
    legR.position.set(0.11, 0.86, 0);
    bob.add(legL, legR);

    const hips = new THREE.Mesh(capsule(0.15, 0.16), pants);
    hips.position.y = 0.98;
    bob.add(hips);

    const torso = new THREE.Mesh(capsule(0.175, 0.42), sweater);
    torso.position.y = 1.38;
    outline(torso, 0.025);
    bob.add(torso);

    const head = new THREE.Group();
    head.position.y = 1.9;
    bob.add(head);
    const skull = new THREE.Mesh(sphere(0.21, 28, 20), skinBoy);
    outline(skull, 0.03);
    head.add(skull);

    const cap = new THREE.Mesh(sphere(0.225, 22, 16), pants);
    cap.position.set(0, 0.05, -0.02);
    cap.scale.set(1.04, 0.72, 1.05);
    outline(cap, 0.02);
    head.add(cap);
    const fringe = new THREE.Mesh(sphere(0.12, 14, 10), pants);
    fringe.position.set(0, 0.04, 0.15);
    fringe.scale.set(1.55, 0.42, 0.5);
    head.add(fringe);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(sphere(0.04, 10, 8), skinBoy);
      ear.position.set(0.2 * side, -0.02, 0);
      ear.scale.set(0.4, 0.65, 0.35);
      head.add(ear);
    }

    const parts = face(head, 0.86, false, skinBoy);
    const left = makeArm(sweater, skinBoy, 1.05);
    const right = makeArm(sweater, skinBoy, 1.05);
    left.pivot.position.set(-0.26, 1.58, 0);
    right.pivot.position.set(0.26, 1.58, 0);
    bob.add(left.pivot, right.pivot);

    const disc = new THREE.Mesh(track(new THREE.CircleGeometry(0.4, 24)), shadowMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.02;
    root.add(disc);

    root.visible = false;
    return {
      root,
      bob,
      head,
      armL: left.pivot,
      armR: right.pivot,
      foreL: left.elbow,
      foreR: right.elbow,
      legL,
      legR,
      locks: [],
      ...parts,
    };
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);
  camera.position.set(0, 1.35, 5.1);

  scene.add(new THREE.AmbientLight(0xfff4ee, 0.95));
  const key = new THREE.DirectionalLight(0xfff8f3, 1.45);
  key.position.set(-2.2, 4.2, 3.4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xf0b0be, 0.7);
  rim.position.set(2.6, 2.4, -2);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffe8dc, 0.35);
  fill.position.set(0, 1, 4);
  scene.add(fill);

  const girl = makeGirl();
  const boy = makeBoy();
  scene.add(girl.root, boy.root);

  const petalMat = basic(0xe7a0ae);
  const petalGeo = sphere(0.055, 8, 6);
  const petals: { mesh: THREE.Mesh; seed: number; radius: number; speed: number; y: number }[] = [];
  for (let i = 0; i < 8; i += 1) {
    const mesh = new THREE.Mesh(petalGeo, petalMat);
    mesh.scale.set(1, 1.45, 0.28);
    scene.add(mesh);
    petals.push({
      mesh,
      seed: Math.random() * Math.PI * 2,
      radius: 0.7 + Math.random() * 0.85,
      speed: 0.25 + Math.random() * 0.35,
      y: 0.4 + Math.random() * 1.6,
    });
  }

  const heartGeo = heartGeometry();
  geos.push(heartGeo);
  const heartMats = [basic(0xc45b6a), basic(0x8f3548)];
  const hearts: { mesh: THREE.Mesh; life: number; speed: number }[] = [];

  let mood: Mood = "shy";
  let finale = false;
  let hop = 0;
  let boyX = 2.6;
  let closeness = 0;
  let blinkAt = 1.6;
  let blinking = 0;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function applyPose(figure: Figure, pose: Pose, dt: number) {
    figure.armL.rotation.z = damp(figure.armL.rotation.z, pose.lz, dt);
    figure.armL.rotation.x = damp(figure.armL.rotation.x, pose.lx, dt);
    figure.foreL.rotation.x = damp(figure.foreL.rotation.x, pose.lfx, dt);
    figure.armR.rotation.z = damp(figure.armR.rotation.z, pose.rz, dt);
    figure.armR.rotation.x = damp(figure.armR.rotation.x, pose.rx, dt);
    figure.foreR.rotation.x = damp(figure.foreR.rotation.x, pose.rfx, dt);
    figure.head.rotation.x = damp(figure.head.rotation.x, pose.hx, dt, 5);
    figure.head.rotation.y = damp(figure.head.rotation.y, pose.hy, dt, 5);
    figure.head.rotation.z = damp(figure.head.rotation.z, pose.hz, dt, 5);
    const open = pose.open > 0.5;
    figure.mouth.visible = open;
    figure.smile.visible = !open;
    for (const cheek of figure.blush) {
      const mat = cheek.material as THREE.MeshBasicMaterial;
      mat.opacity = damp(mat.opacity, pose.blush, dt, 4);
    }
  }

  function resize() {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const clock = new THREE.Clock();
  let frame = 0;

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const idle = reduced ? 0 : 1;

    if (t > blinkAt) {
      blinking = 1;
      blinkAt = t + 2.6 + Math.random() * 2.4;
    }
    if (blinking > 0) blinking = Math.max(0, blinking - dt * 7);
    const eyeY = blinking > 0.55 ? 0.12 : 1;
    girl.eyes.scale.y = damp(girl.eyes.scale.y, eyeY, dt, 18);
    boy.eyes.scale.y = girl.eyes.scale.y;

    let girlPose = POSE[mood];
    let boyPose = BOY_IDLE;
    const girlTargetX = finale ? -0.22 : 0;
    const boyTargetX = 0.34;

    if (finale) {
      boy.root.visible = true;
      if (boyX > boyTargetX + 0.02) {
        boyX -= dt * (reduced ? 2.2 : 0.62);
        const phase = t * 8;
        boy.legL.rotation.x = Math.sin(phase) * 0.5;
        boy.legR.rotation.x = Math.sin(phase + Math.PI) * 0.5;
      } else {
        boyX = damp(boyX, boyTargetX, dt, 4);
        boy.legL.rotation.x = damp(boy.legL.rotation.x, 0, dt, 6);
        boy.legR.rotation.x = damp(boy.legR.rotation.x, 0, dt, 6);
      }
      closeness = 1 - THREE.MathUtils.clamp((boyX - boyTargetX) / 1.7, 0, 1);
      if (closeness > 0.62) {
        girlPose = HUG;
        boyPose = BOY_HUG;
      } else {
        girlPose = { ...POSE.surprise, hy: 0.25 + closeness };
      }
    } else {
      boy.root.visible = false;
      boyX = 2.6;
      closeness = 0;
      girl.legL.rotation.x = Math.sin(t * 1.4) * 0.04 * idle;
      girl.legR.rotation.x = -girl.legL.rotation.x;
    }

    girl.root.position.x = damp(girl.root.position.x, girlTargetX, dt, 3);
    girl.root.position.z = damp(girl.root.position.z, finale ? 0.16 : 0, dt, 3);
    boy.root.position.x = boyX;
    boy.root.position.z = finale ? -0.06 : 0;

    applyPose(girl, girlPose, dt);
    applyPose(boy, boyPose, dt);

    const breath = Math.sin(t * 1.8) * 0.018 * idle;
    let hopY = 0;
    if (hop > 0) {
      hop = Math.max(0, hop - dt * 1.35);
      hopY = Math.sin((1 - hop) * Math.PI) * 0.14;
    }
    girl.bob.position.y = breath + hopY;
    boy.bob.position.y = Math.sin(t * 1.8 + 0.6) * 0.015 * idle;

    girl.locks.forEach((lock, index) => {
      lock.rotation.z = damp(
        lock.rotation.z,
        Math.sin(t * 1.3 + index) * 0.06 * (index === 2 ? 0.4 : 1) * (index === 0 ? -1 : 1),
        dt,
        3,
      );
    });

    const targetZ = finale ? 5.55 : camera.aspect > 1.35 ? 5.5 : 4.85;
    camera.position.z = damp(camera.position.z, targetZ, dt, 2.4);
    camera.position.y = damp(camera.position.y, finale ? 1.42 : 1.32, dt, 2.4);
    camera.lookAt(0, finale ? 1.15 : 1.12, 0);

    petals.forEach((petal) => {
      const angle = t * petal.speed + petal.seed;
      petal.mesh.position.set(
        Math.cos(angle) * petal.radius,
        petal.y + Math.sin(angle * 1.7) * 0.18,
        Math.sin(angle) * 0.35,
      );
      petal.mesh.rotation.z = angle;
      petal.mesh.rotation.y = angle * 0.5;
    });

    if (finale && closeness > 0.78 && hearts.length < 16 && Math.random() < dt * 4) {
      const material = heartMats[hearts.length % 2].clone();
      mats.push(material);
      const mesh = new THREE.Mesh(heartGeo, material);
      mesh.scale.setScalar(0.18 + Math.random() * 0.22);
      mesh.position.set((Math.random() - 0.5) * 1.1, 0.7 + Math.random() * 0.4, 0.4);
      scene.add(mesh);
      hearts.push({ mesh, life: 0, speed: 0.25 + Math.random() * 0.35 });
    }
    for (let i = hearts.length - 1; i >= 0; i -= 1) {
      const heart = hearts[i];
      heart.life += dt;
      heart.mesh.position.y += dt * heart.speed;
      heart.mesh.rotation.y += dt * 1.4;
      const material = heart.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = Math.max(0, 1 - heart.life / 3.2);
      material.transparent = true;
      if (heart.life > 3.2) {
        scene.remove(heart.mesh);
        hearts.splice(i, 1);
      }
    }

    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  }

  frame = requestAnimationFrame(tick);

  return {
    setMood(next) {
      mood = next;
    },
    setFinale(on) {
      finale = on;
      if (!on) {
        hearts.forEach((heart) => scene.remove(heart.mesh));
        hearts.length = 0;
      }
    },
    pulse() {
      hop = 1;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      geos.forEach((geo) => geo.dispose());
      mats.forEach((material) => {
        if ("dispose" in material) material.dispose();
      });
      gradient.dispose();
      renderer.dispose();
    },
  };
}
