import * as THREE from 'three';
import './styles.css';

const canvas = document.querySelector('#game-canvas');
const scoreEl = document.querySelector('#score');
const bloomsEl = document.querySelector('#blooms');
const chargeEl = document.querySelector('#charge');
const bestEl = document.querySelector('#best');
const statusEl = document.querySelector('#status-text');
const startButton = document.querySelector('#start-button');
const pauseButton = document.querySelector('#pause-button');
const resonateButton = document.querySelector('#resonate-button');
const stick = document.querySelector('.mobile-stick');
const stickNub = document.querySelector('.mobile-stick__nub');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const worldRadius = 23;
const bloomCount = 6;
const sparkCount = prefersReducedMotion ? 22 : 36;
const initialStormCount = prefersReducedMotion ? 3 : 4;
const maxTrailPoints = prefersReducedMotion ? 36 : 72;
const tmpVec3 = new THREE.Vector3();
const tmpVec3b = new THREE.Vector3();
const tmpVec2 = new THREE.Vector2();
const clock = new THREE.Clock();

const palette = {
  mint: new THREE.Color('#82f7d2'),
  yellow: new THREE.Color('#f5f195'),
  coral: new THREE.Color('#e95f7c'),
  ink: new THREE.Color('#061414'),
  blue: new THREE.Color('#59a7ff'),
  violet: new THREE.Color('#b38cff')
};

const input = {
  keys: new Set(),
  pointerActive: false,
  pointerId: null,
  pointerOrigin: new THREE.Vector2(),
  pointerVector: new THREE.Vector2(),
  resonating: false,
  buttonResonating: false
};

const state = {
  mode: 'ready',
  score: 0,
  best: Number.parseInt(localStorage.getItem('resonance-garden-best') || '0', 10),
  charge: 100,
  bloomAwake: 0,
  time: 0,
  combo: 0,
  collisionCooldown: 0,
  flash: 0,
  statusTimer: 0,
  trailTimer: 0
};

bestEl.textContent = state.best.toString();

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(palette.ink, 1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#061414', 0.032);

const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 140);
camera.position.set(0, 20, 28);
camera.lookAt(0, 0, 0);

const ambient = new THREE.HemisphereLight('#bafce8', '#071516', 1.7);
scene.add(ambient);

const keyLight = new THREE.DirectionalLight('#f5f195', 2.2);
keyLight.position.set(-8, 16, 11);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);

const floorMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uPulse: { value: 0 },
    uColorA: { value: new THREE.Color('#0b2b29') },
    uColorB: { value: new THREE.Color('#82f7d2') },
    uColorC: { value: new THREE.Color('#e95f7c') }
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vPosition;

    void main() {
      vUv = uv;
      vPosition = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uPulse;
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    uniform vec3 uColorC;
    varying vec2 vUv;
    varying vec3 vPosition;

    float ring(float value, float width) {
      return smoothstep(width, 0.0, abs(value));
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      float circular = ring(sin(dist * 78.0 - uTime * 1.8), 0.12);
      float spokes = ring(sin(atan(centered.y, centered.x) * 9.0 + uTime * 0.65), 0.09);
      float edgeFade = smoothstep(0.56, 0.12, dist);
      float pulse = smoothstep(0.38, 0.04, abs(dist - fract(uTime * 0.11) * 0.5)) * uPulse;
      vec3 color = mix(uColorA, uColorB, circular * 0.55 + spokes * 0.22);
      color = mix(color, uColorC, pulse * 0.45);
      float alpha = (0.16 + circular * 0.24 + spokes * 0.11 + pulse * 0.22) * edgeFade;
      gl_FragColor = vec4(color, alpha);
    }
  `
});

const floor = new THREE.Mesh(new THREE.CircleGeometry(34, 160), floorMaterial);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.03;
scene.add(floor);

const arenaRing = new THREE.Mesh(
  new THREE.TorusGeometry(worldRadius, 0.035, 8, 220),
  new THREE.MeshBasicMaterial({ color: '#82f7d2', transparent: true, opacity: 0.36 })
);
arenaRing.rotation.x = Math.PI / 2;
scene.add(arenaRing);

const starField = createStarField();
scene.add(starField);

const player = createPlayer();
scene.add(player.group);

const trail = createTrail();
scene.add(trail.line);

const blooms = createBlooms();
const sparks = createSparks();
const storms = createStorms(initialStormCount);

resetGame(false);
animate();

function createStarField() {
  const count = prefersReducedMotion ? 420 : 820;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < count; i += 1) {
    const radius = 28 + Math.random() * 42;
    const angle = Math.random() * Math.PI * 2;
    const height = 2 + Math.random() * 22;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = height;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    color.setHSL(0.42 + Math.random() * 0.24, 0.64, 0.58 + Math.random() * 0.22);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.08,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending
    })
  );
}

function createPlayer() {
  const group = new THREE.Group();
  const coreMaterial = new THREE.MeshStandardMaterial({
    color: '#f7fffb',
    emissive: '#82f7d2',
    emissiveIntensity: 1.6,
    metalness: 0.08,
    roughness: 0.22
  });
  const shellMaterial = new THREE.MeshBasicMaterial({
    color: '#82f7d2',
    transparent: true,
    opacity: 0.48,
    wireframe: true
  });

  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 2), coreMaterial);
  core.castShadow = true;
  group.add(core);

  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), shellMaterial);
  group.add(shell);

  const haloMaterial = new THREE.MeshBasicMaterial({
    color: '#f5f195',
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.025, 8, 96), haloMaterial);
  halo.rotation.x = Math.PI / 2;
  group.add(halo);

  const resonance = new THREE.Mesh(
    new THREE.TorusGeometry(1.85, 0.05, 10, 128),
    new THREE.MeshBasicMaterial({
      color: '#e95f7c',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending
    })
  );
  resonance.rotation.x = Math.PI / 2;
  group.add(resonance);

  const light = new THREE.PointLight('#82f7d2', 2.2, 8, 1.5);
  group.add(light);

  group.position.set(0, 1, 0);

  return {
    group,
    core,
    coreMaterial,
    shell,
    halo,
    resonance,
    resonanceMaterial: resonance.material,
    light,
    velocity: new THREE.Vector3()
  };
}

function createTrail() {
  const points = new Float32Array(maxTrailPoints * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  geometry.setDrawRange(0, 0);
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color: '#82f7d2',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending
    })
  );

  return {
    line,
    geometry,
    positions: [],
    points
  };
}

function createBlooms() {
  const list = [];
  const bloomGeometry = new THREE.IcosahedronGeometry(0.7, 2);
  const petalGeometry = new THREE.TorusGeometry(1.2, 0.035, 8, 88);
  const stemGeometry = new THREE.CylinderGeometry(0.035, 0.035, 1.8, 8);

  for (let i = 0; i < bloomCount; i += 1) {
    const angle = (i / bloomCount) * Math.PI * 2 + 0.3;
    const radius = 8.2 + (i % 2) * 4.6;
    const hue = 0.38 + i * 0.055;
    const color = new THREE.Color().setHSL(hue, 0.84, 0.64);
    const group = new THREE.Group();
    group.position.set(Math.cos(angle) * radius, 1.2, Math.sin(angle) * radius);

    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.12
    });
    const core = new THREE.Mesh(bloomGeometry, material);
    core.castShadow = true;
    group.add(core);

    const petalMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending
    });
    const petalA = new THREE.Mesh(petalGeometry, petalMaterial);
    const petalB = new THREE.Mesh(petalGeometry, petalMaterial.clone());
    const petalC = new THREE.Mesh(petalGeometry, petalMaterial.clone());
    petalA.rotation.x = Math.PI / 2;
    petalB.rotation.y = Math.PI / 2;
    petalC.rotation.z = Math.PI / 2;
    group.add(petalA, petalB, petalC);

    const stem = new THREE.Mesh(
      stemGeometry,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.22
      })
    );
    stem.position.y = -1.1;
    group.add(stem);

    const range = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.018, 8, 108),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending
      })
    );
    range.rotation.x = Math.PI / 2;
    range.position.y = -1.05;
    group.add(range);

    const light = new THREE.PointLight(color, 0.25, 8, 2);
    group.add(light);

    const bloom = {
      group,
      core,
      material,
      petalA,
      petalB,
      petalC,
      range,
      light,
      progress: 0,
      awake: false,
      seed: Math.random() * 100,
      color
    };
    scene.add(group);
    list.push(bloom);
  }

  return list;
}

function createSparks() {
  const list = [];
  const geometry = new THREE.OctahedronGeometry(0.22, 1);

  for (let i = 0; i < sparkCount; i += 1) {
    const hue = 0.14 + Math.random() * 0.5;
    const color = new THREE.Color().setHSL(hue, 0.92, 0.68);
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.2,
      roughness: 0.2
    });
    const mesh = new THREE.Mesh(geometry, material);
    const light = new THREE.PointLight(color, 0.2, 3.5, 2);
    const group = new THREE.Group();
    group.add(mesh, light);
    scene.add(group);

    const spark = {
      group,
      mesh,
      material,
      light,
      active: true,
      respawn: 0,
      seed: Math.random() * 100
    };
    placeSpark(spark);
    list.push(spark);
  }

  return list;
}

function createStorms(count) {
  const list = [];
  const geometry = new THREE.IcosahedronGeometry(0.72, 1);

  for (let i = 0; i < count; i += 1) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: '#e95f7c',
        transparent: true,
        opacity: 0.72,
        wireframe: true
      })
    );
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 16),
      new THREE.MeshBasicMaterial({
        color: '#f5f195',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending
      })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.025, 8, 72),
      new THREE.MeshBasicMaterial({
        color: '#e95f7c',
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending
      })
    );
    ring.rotation.x = Math.PI / 2;
    group.add(body, eye, ring);
    scene.add(group);

    const storm = {
      group,
      body,
      eye,
      ring,
      velocity: new THREE.Vector3(),
      seed: Math.random() * 200,
      speed: 2.1 + Math.random() * 0.7
    };
    placeStorm(storm, i, count);
    list.push(storm);
  }

  return list;
}

function resetGame(startImmediately = true) {
  state.mode = startImmediately ? 'playing' : 'ready';
  state.score = 0;
  state.charge = 100;
  state.bloomAwake = 0;
  state.time = 0;
  state.combo = 0;
  state.collisionCooldown = 0;
  state.flash = 0;
  state.statusTimer = 0;
  state.trailTimer = 0;

  player.group.position.set(0, 1, 0);
  player.velocity.set(0, 0, 0);
  trail.positions = [];
  trail.geometry.setDrawRange(0, 0);

  blooms.forEach((bloom) => {
    bloom.progress = 0;
    bloom.awake = false;
    bloom.material.emissiveIntensity = 0.25;
    bloom.light.intensity = 0.25;
  });

  sparks.forEach((spark) => {
    spark.active = true;
    spark.respawn = 0;
    spark.group.visible = true;
    placeSpark(spark);
  });

  storms.forEach((storm, index) => placeStorm(storm, index, storms.length));

  startButton.textContent = startImmediately ? 'Restart' : 'Begin Run';
  pauseButton.textContent = 'Pause';
  pauseButton.setAttribute('aria-pressed', 'false');
  resonateButton.setAttribute('aria-pressed', 'false');
  input.resonating = false;
  input.buttonResonating = false;
  setStatus(
    startImmediately
      ? 'Run live. Gather sparks, then resonate beside a bloom.'
      : 'Collect sparks, hold resonance, awaken every bloom.'
  );
  updateHud();
}

function placeSpark(spark) {
  const radius = 3.5 + Math.random() * (worldRadius - 5.5);
  const angle = Math.random() * Math.PI * 2;
  spark.group.position.set(Math.cos(angle) * radius, 0.65 + Math.random() * 1.2, Math.sin(angle) * radius);
  spark.group.visible = true;
  spark.active = true;
}

function placeStorm(storm, index, total) {
  const angle = (index / Math.max(total, 1)) * Math.PI * 2 + Math.random() * 0.8;
  const radius = 13 + Math.random() * 8;
  storm.group.position.set(Math.cos(angle) * radius, 1.05, Math.sin(angle) * radius);
  storm.velocity.set(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(1.2);
}

function beginRun() {
  resetGame(true);
}

function togglePause() {
  if (state.mode === 'ready') {
    beginRun();
    return;
  }

  if (state.mode === 'playing') {
    state.mode = 'paused';
    pauseButton.textContent = 'Resume';
    pauseButton.setAttribute('aria-pressed', 'true');
    setStatus('Garden paused. Press P or Resume when you are ready.');
    return;
  }

  if (state.mode === 'paused') {
    state.mode = 'playing';
    pauseButton.textContent = 'Pause';
    pauseButton.setAttribute('aria-pressed', 'false');
    setStatus('Back in resonance. The static is still listening.');
  }
}

function endRun(won) {
  state.mode = won ? 'won' : 'lost';
  startButton.textContent = 'Run Again';
  pauseButton.textContent = 'Pause';
  pauseButton.setAttribute('aria-pressed', 'false');
  input.resonating = false;
  input.buttonResonating = false;
  resonateButton.setAttribute('aria-pressed', 'false');
  recordBest();
  setStatus(
    won
      ? `Garden awakened. Final score: ${Math.floor(state.score)}.`
      : `The static broke your charge. Final score: ${Math.floor(state.score)}.`
  );
}

function recordBest() {
  if (state.score > state.best) {
    state.best = Math.floor(state.score);
    localStorage.setItem('resonance-garden-best', state.best.toString());
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.033);
  state.time += dt;

  const playable = state.mode === 'playing';
  const resonating = playable && state.charge > 0 && (input.resonating || input.buttonResonating);

  if (playable) {
    updatePlayer(dt, resonating);
    updateBlooms(dt, resonating);
    updateSparks(dt);
    updateStorms(dt, resonating);
    updateTrail(dt, resonating);
    state.charge = THREE.MathUtils.clamp(state.charge + (resonating ? -7 : 4.8) * dt, 0, 100);
    state.collisionCooldown = Math.max(0, state.collisionCooldown - dt);
    if (state.charge <= 0) {
      endRun(false);
    }
  } else {
    idleMotion(dt);
  }

  updateVisuals(dt, resonating);
  updateCamera(dt);
  updateHud();
  renderer.render(scene, camera);
}

function updatePlayer(dt, resonating) {
  const move = readMoveAxis();
  if (move.lengthSq() > 1) {
    move.normalize();
  }

  const accel = resonating ? 10 : 13.5;
  const maxSpeed = resonating ? 6.8 : 8.8;
  player.velocity.x += move.x * accel * dt;
  player.velocity.z += move.y * accel * dt;
  player.velocity.multiplyScalar(Math.pow(0.055, dt));

  const speed = Math.hypot(player.velocity.x, player.velocity.z);
  if (speed > maxSpeed) {
    player.velocity.multiplyScalar(maxSpeed / speed);
  }

  player.group.position.x += player.velocity.x * dt;
  player.group.position.z += player.velocity.z * dt;
  constrainToArena(player.group.position, player.velocity);

  if (speed > 0.08) {
    player.group.rotation.y = Math.atan2(player.velocity.x, player.velocity.z);
  }
}

function readMoveAxis() {
  const x =
    Number(input.keys.has('KeyD') || input.keys.has('ArrowRight')) -
    Number(input.keys.has('KeyA') || input.keys.has('ArrowLeft')) +
    input.pointerVector.x;
  const y =
    Number(input.keys.has('KeyS') || input.keys.has('ArrowDown')) -
    Number(input.keys.has('KeyW') || input.keys.has('ArrowUp')) +
    input.pointerVector.y;
  return tmpVec2.set(x, y);
}

function updateBlooms(dt, resonating) {
  let awake = 0;

  blooms.forEach((bloom, index) => {
    const dist = horizontalDistance(player.group.position, bloom.group.position);
    const inRange = dist < 2.55;

    if (!bloom.awake && inRange && resonating) {
      const sparkBonus = 1 + Math.min(state.combo, 8) * 0.035;
      bloom.progress += dt * 0.28 * sparkBonus;
      state.score += dt * 26 * sparkBonus;
      state.charge -= dt * 7.5;
      state.flash = Math.max(state.flash, 0.35);
    } else if (!bloom.awake && !inRange) {
      bloom.progress = Math.max(0, bloom.progress - dt * 0.035);
    }

    if (!bloom.awake && bloom.progress >= 1) {
      bloom.awake = true;
      bloom.progress = 1;
      state.score += 240 + state.combo * 8;
      state.charge = Math.min(100, state.charge + 22);
      state.combo += 2;
      setStatus(`Bloom ${index + 1} awakened. The garden pushes back.`);
      spawnCelebrationSparks(bloom.group.position);
      if (storms.length < 7 && !prefersReducedMotion) {
        const storm = createStorms(1)[0];
        storms.push(storm);
      }
    }

    if (bloom.awake) {
      awake += 1;
    }
  });

  state.bloomAwake = awake;
  if (awake === bloomCount && state.mode === 'playing') {
    state.score += Math.floor(state.charge) * 10;
    endRun(true);
  }
}

function spawnCelebrationSparks(origin) {
  sparks
    .filter((spark) => !spark.active)
    .slice(0, 5)
    .forEach((spark, index) => {
      const angle = (index / 5) * Math.PI * 2 + Math.random() * 0.4;
      const radius = 1.4 + Math.random() * 1.8;
      spark.group.position.set(
        origin.x + Math.cos(angle) * radius,
        0.8 + Math.random() * 1.4,
        origin.z + Math.sin(angle) * radius
      );
      spark.active = true;
      spark.group.visible = true;
      spark.respawn = 0;
    });
}

function updateSparks(dt) {
  sparks.forEach((spark) => {
    spark.seed += dt;

    if (!spark.active) {
      spark.respawn -= dt;
      if (spark.respawn <= 0) {
        placeSpark(spark);
      }
      return;
    }

    spark.group.rotation.y += dt * 2.8;
    spark.group.rotation.x += dt * 1.6;
    spark.group.position.y = 0.82 + Math.sin(state.time * 2.4 + spark.seed) * 0.35;

    const dist = horizontalDistance(player.group.position, spark.group.position);
    if (dist < 0.92) {
      spark.active = false;
      spark.group.visible = false;
      spark.respawn = 5 + Math.random() * 7;
      state.combo += 1;
      state.score += 32 + state.combo * 2;
      state.charge = Math.min(100, state.charge + 14);
      player.light.intensity = 4.6;

      if (state.combo === 4 || state.combo === 9 || state.combo === 16) {
        setStatus(`${state.combo} spark chain. Resonance is stronger near blooms.`);
      }
    }
  });
}

function updateStorms(dt, resonating) {
  storms.forEach((storm) => {
    const toPlayer = tmpVec3.copy(player.group.position).sub(storm.group.position);
    toPlayer.y = 0;
    const distance = Math.max(toPlayer.length(), 0.001);
    const dir = toPlayer.divideScalar(distance);
    const orbit = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(
      Math.sin(state.time * 1.4 + storm.seed) * 0.55
    );
    const lure = resonating ? 1.32 : 1;
    const bloomRepel = nearestAwakeBloomRepel(storm.group.position);
    const targetVelocity = dir
      .multiplyScalar(storm.speed * lure * (1 + state.bloomAwake * 0.055))
      .add(orbit)
      .add(bloomRepel);

    storm.velocity.lerp(targetVelocity, 0.025);
    storm.group.position.addScaledVector(storm.velocity, dt);
    storm.group.position.y = 1.1 + Math.sin(state.time * 3 + storm.seed) * 0.28;
    constrainToArena(storm.group.position, storm.velocity);

    if (distance < 1.2 && state.collisionCooldown <= 0) {
      state.collisionCooldown = 0.85;
      state.charge -= 18;
      state.score = Math.max(0, state.score - 50);
      state.combo = 0;
      state.flash = 1;
      player.velocity.addScaledVector(dir, -8.2);
      setStatus('Static hit. Collect sparks to rebuild your charge.');
    }
  });
}

function nearestAwakeBloomRepel(position) {
  const repel = new THREE.Vector3();

  blooms.forEach((bloom) => {
    if (!bloom.awake) {
      return;
    }

    const offset = tmpVec3b.copy(position).sub(bloom.group.position);
    offset.y = 0;
    const dist = offset.length();
    if (dist > 0.001 && dist < 5.2) {
      repel.addScaledVector(offset.normalize(), (5.2 - dist) * 1.15);
    }
  });

  return repel;
}

function updateTrail(dt, resonating) {
  state.trailTimer += dt;
  if (state.trailTimer < 0.035) {
    return;
  }
  state.trailTimer = 0;

  trail.positions.push(player.group.position.clone());
  while (trail.positions.length > maxTrailPoints) {
    trail.positions.shift();
  }

  trail.positions.forEach((position, index) => {
    trail.points[index * 3] = position.x;
    trail.points[index * 3 + 1] = 0.22 + index / maxTrailPoints;
    trail.points[index * 3 + 2] = position.z;
  });

  trail.geometry.attributes.position.needsUpdate = true;
  trail.geometry.setDrawRange(0, trail.positions.length);
  trail.line.material.opacity = resonating ? 0.7 : 0.36;
  trail.line.material.color.lerp(resonating ? palette.coral : palette.mint, 0.14);
}

function idleMotion(dt) {
  player.group.rotation.y += dt * 0.5;
  player.group.position.x = Math.sin(state.time * 0.38) * 0.8;
  player.group.position.z = Math.cos(state.time * 0.44) * 0.8;
}

function updateVisuals(dt, resonating) {
  floorMaterial.uniforms.uTime.value = state.time;
  floorMaterial.uniforms.uPulse.value = THREE.MathUtils.lerp(
    floorMaterial.uniforms.uPulse.value,
    resonating ? 1 : 0,
    0.08
  );
  starField.rotation.y += prefersReducedMotion ? 0 : dt * 0.012;

  player.core.rotation.x += dt * 1.5;
  player.core.rotation.y += dt * 1.2;
  player.shell.rotation.x -= dt * 0.9;
  player.shell.rotation.z += dt * 0.7;
  player.halo.rotation.z += dt * (resonating ? 2.3 : 0.8);
  player.resonanceMaterial.opacity = THREE.MathUtils.lerp(
    player.resonanceMaterial.opacity,
    resonating ? 0.58 : 0,
    0.12
  );
  const resonanceScale = 1 + Math.sin(state.time * 7) * 0.08 + (resonating ? 0.18 : 0);
  player.resonance.scale.setScalar(resonanceScale);
  player.coreMaterial.emissiveIntensity = THREE.MathUtils.lerp(
    player.coreMaterial.emissiveIntensity,
    resonating ? 2.8 : 1.45,
    0.08
  );
  player.light.intensity = THREE.MathUtils.lerp(player.light.intensity, resonating ? 4.2 : 2.2, 0.08);

  blooms.forEach((bloom, index) => {
    const phase = state.time + bloom.seed;
    const progress = bloom.awake ? 1 : bloom.progress;
    bloom.group.position.y = 1.2 + Math.sin(phase * 1.4) * 0.12;
    bloom.core.rotation.x += dt * (0.32 + progress);
    bloom.core.rotation.y += dt * (0.5 + progress * 1.4);
    bloom.petalA.rotation.z += dt * (0.6 + progress * 2);
    bloom.petalB.rotation.x += dt * (0.4 + progress * 1.3);
    bloom.petalC.rotation.y -= dt * (0.5 + progress * 1.2);
    bloom.material.emissiveIntensity = THREE.MathUtils.lerp(
      bloom.material.emissiveIntensity,
      bloom.awake ? 1.9 : 0.25 + progress * 1.35,
      0.08
    );
    bloom.light.intensity = THREE.MathUtils.lerp(bloom.light.intensity, bloom.awake ? 2.4 : 0.22 + progress, 0.06);
    bloom.range.material.opacity = bloom.awake ? 0.36 : 0.14 + progress * 0.32;
    bloom.range.scale.setScalar(1 + Math.sin(state.time * 2.6 + index) * 0.03 + progress * 0.13);
  });

  storms.forEach((storm) => {
    storm.body.rotation.x += dt * 1.4;
    storm.body.rotation.y -= dt * 1.8;
    storm.ring.rotation.z += dt * 2.8;
    storm.eye.scale.setScalar(1 + Math.sin(state.time * 7 + storm.seed) * 0.18);
  });

  state.flash = Math.max(0, state.flash - dt * 1.4);
  renderer.setClearColor(
    new THREE.Color('#061414').lerp(palette.coral, state.flash * 0.16),
    1
  );
}

function updateCamera(dt) {
  const targetPosition = tmpVec3.set(
    player.group.position.x * 0.28,
    18.5,
    26 + player.group.position.z * 0.28
  );
  camera.position.lerp(targetPosition, 1 - Math.pow(0.001, dt));
  camera.lookAt(player.group.position.x * 0.35, 0, player.group.position.z * 0.35);
}

function updateHud() {
  scoreEl.textContent = Math.floor(state.score).toString();
  bloomsEl.textContent = `${state.bloomAwake}/${bloomCount}`;
  chargeEl.textContent = `${Math.max(0, Math.ceil(state.charge))}%`;
  bestEl.textContent = state.best.toString();
  resonateButton.setAttribute('aria-pressed', (input.resonating || input.buttonResonating).toString());
}

function setStatus(message) {
  statusEl.textContent = message;
}

function constrainToArena(position, velocity) {
  const distance = Math.hypot(position.x, position.z);
  if (distance <= worldRadius) {
    return;
  }

  const normalX = position.x / distance;
  const normalZ = position.z / distance;
  position.x = normalX * worldRadius;
  position.z = normalZ * worldRadius;
  const dot = velocity.x * normalX + velocity.z * normalZ;
  if (dot > 0) {
    velocity.x -= dot * normalX * 1.5;
    velocity.z -= dot * normalZ * 1.5;
  }
}

function horizontalDistance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function onKeyDown(event) {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    event.preventDefault();
  }

  if (event.code === 'Space') {
    input.resonating = true;
  } else if (event.code === 'KeyP') {
    togglePause();
  } else if (event.code === 'KeyR') {
    beginRun();
  } else if (event.code === 'Enter' && state.mode !== 'playing') {
    beginRun();
  }

  input.keys.add(event.code);
}

function onKeyUp(event) {
  if (event.code === 'Space') {
    input.resonating = false;
  }
  input.keys.delete(event.code);
}

function onPointerDown(event) {
  if (event.button !== undefined && event.button !== 0) {
    return;
  }

  if (state.mode === 'ready') {
    beginRun();
  }

  input.pointerActive = true;
  input.pointerId = event.pointerId;
  input.pointerOrigin.set(event.clientX, event.clientY);
  input.pointerVector.set(0, 0);
  canvas.setPointerCapture?.(event.pointerId);
  stick.classList.add('is-active');
  moveStick(0, 0);
}

function onPointerMove(event) {
  if (!input.pointerActive || event.pointerId !== input.pointerId) {
    return;
  }

  const dx = event.clientX - input.pointerOrigin.x;
  const dy = event.clientY - input.pointerOrigin.y;
  const max = 58;
  input.pointerVector.set(
    THREE.MathUtils.clamp(dx / max, -1, 1),
    THREE.MathUtils.clamp(dy / max, -1, 1)
  );
  if (input.pointerVector.lengthSq() > 1) {
    input.pointerVector.normalize();
  }
  moveStick(input.pointerVector.x * 30, input.pointerVector.y * 30);
}

function onPointerUp(event) {
  if (event.pointerId !== input.pointerId) {
    return;
  }

  input.pointerActive = false;
  input.pointerId = null;
  input.pointerVector.set(0, 0);
  canvas.releasePointerCapture?.(event.pointerId);
  stick.classList.remove('is-active');
  moveStick(0, 0);
}

function moveStick(x, y) {
  stickNub.style.transform = `translate(${x}px, ${y}px)`;
}

function beginButtonResonance(event) {
  event.preventDefault();
  input.buttonResonating = true;
  resonateButton.setPointerCapture?.(event.pointerId);
}

function endButtonResonance(event) {
  input.buttonResonating = false;
  if (event?.pointerId !== undefined) {
    resonateButton.releasePointerCapture?.(event.pointerId);
  }
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

startButton.addEventListener('click', beginRun);
pauseButton.addEventListener('click', togglePause);
resonateButton.addEventListener('pointerdown', beginButtonResonance);
resonateButton.addEventListener('pointerup', endButtonResonance);
resonateButton.addEventListener('pointercancel', endButtonResonance);
resonateButton.addEventListener('pointerleave', endButtonResonance);
canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', onPointerUp);
window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('resize', onResize);
