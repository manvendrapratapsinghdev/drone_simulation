import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Drone }         from './Drone.js';
import { Interceptor }   from './Guidance.js';
import { TrailManager }  from './TrailManager.js';

// ─── Renderer ────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// ─── Scene ───────────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060912);
scene.fog        = new THREE.Fog(0x060912, 80, 160);

// ─── Camera ──────────────────────────────────────────────────────────────────
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(36, 22, 42);

// ─── Orbit controls ───────────────────────────────────────────────────────────
const orbitCtrl = new OrbitControls(camera, renderer.domElement);
orbitCtrl.target.set(0, 6, -8);
orbitCtrl.enableDamping = true;
orbitCtrl.dampingFactor = 0.06;
orbitCtrl.update();

// ─── Axis helper (XYZ 3-D reference) ─────────────────────────────────────────
const axisHelper = new THREE.AxesHelper(14);
axisHelper.position.set(-20, 0.05, -20);
scene.add(axisHelper);

// Axis labels
function makeAxisLabel(text, color, pos) {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 32;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.font = 'bold 22px Courier New';
    ctx.fillText(text, 8, 24);
    const tex    = new THREE.CanvasTexture(canvas);
    const mat    = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2, 1, 1);
    sprite.position.copy(pos);
    scene.add(sprite);
}
makeAxisLabel('X', '#ff4444', new THREE.Vector3(-5,  0.5, -20));
makeAxisLabel('Y', '#44ff44', new THREE.Vector3(-20, 15,  -20));
makeAxisLabel('Z', '#4488ff', new THREE.Vector3(-20, 0.5, -5 ));

// ─── Ground grid ──────────────────────────────────────────────────────────────
const grid = new THREE.GridHelper(140, 70, 0x003322, 0x001a11);
scene.add(grid);

// ─── 3-D Launch Platform ──────────────────────────────────────────────────────
const PLATFORM_POS = new THREE.Vector3(0, 0, 5);

// Offsets on the platform for each missile (up to 4)
const LAUNCH_OFFSETS = [
    new THREE.Vector3(-6, 0.5, 0),
    new THREE.Vector3(-2, 0.5, 0),
    new THREE.Vector3( 2, 0.5, 0),
    new THREE.Vector3( 6, 0.5, 0),
];

function buildPlatform() {
    const group   = new THREE.Group();
    const slabMat = new THREE.MeshBasicMaterial({ color: 0x223322 });
    const slab    = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 8), slabMat);
    slab.position.set(0, 0.2, 0);
    group.add(slab);
    group.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 8),
        new THREE.MeshBasicMaterial({ color: 0x005522, wireframe: true })),
        { position: slab.position.clone() }));

    const lightMat = new THREE.MeshBasicMaterial({ color: 0x00ff88 });
    [[-8.5, 0, -3.5], [8.5, 0, -3.5], [-8.5, 0, 3.5], [8.5, 0, 3.5]].forEach(([x, y, z]) => {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 4), lightMat);
        l.position.set(x, 0.5, z);
        group.add(l);
    });

    const tubeMat = new THREE.MeshBasicMaterial({ color: 0x334422 });
    const tubeWf  = new THREE.MeshBasicMaterial({ color: 0x006633, wireframe: true });
    LAUNCH_OFFSETS.forEach(off => {
        [tubeMat, tubeWf].forEach(m => {
            const t = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.2, 8), m);
            t.position.set(off.x, 0.9, off.z);
            group.add(t);
        });
    });

    group.position.copy(PLATFORM_POS);
    scene.add(group);
}
buildPlatform();

// Distinct trail colours per missile
const MISSILE_COLORS = [0x00ff88, 0x00aaff, 0xffff00, 0xff88ff];

// ─── LOS line pool ────────────────────────────────────────────────────────────
const losLines = [];
function buildLosLine() {
    const mat = new THREE.LineBasicMaterial({ color: 0xdddd00, transparent: true, opacity: 0.3 });
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const ln  = new THREE.Line(geo, mat);
    scene.add(ln);
    return { ln, geo };
}

// ─── Settings helpers ─────────────────────────────────────────────────────────
function getSettings() {
    return {
        droneSpeed:   parseFloat(document.getElementById('s-drone-speed').value),
        dronePattern: document.getElementById('s-drone-pattern').value,
        droneAlt:     parseFloat(document.getElementById('s-drone-alt').value),
        missileCount: parseInt(document.getElementById('s-missile-count').value),
        missileSpeed: parseFloat(document.getElementById('s-missile-speed').value),
        navN:         parseFloat(document.getElementById('s-nav-n').value),
        simSpeed:     parseFloat(document.getElementById('s-sim-speed').value),
    };
}

function bindSlider(sliderId, displayId, fmt = v => v) {
    const sl = document.getElementById(sliderId);
    const di = document.getElementById(displayId);
    di.textContent = fmt(sl.value);
    sl.addEventListener('input', () => { di.textContent = fmt(sl.value); });
}
bindSlider('s-drone-speed',   'v-drone-speed');
bindSlider('s-drone-alt',     'v-drone-alt');
bindSlider('s-missile-count', 'v-missile-count');
bindSlider('s-missile-speed', 'v-missile-speed');
bindSlider('s-nav-n',         'v-nav-n',     v => parseFloat(v).toFixed(1));
bindSlider('s-sim-speed',     'v-sim-speed', v => parseFloat(v).toFixed(1) + '×');

// ─── Simulation state ─────────────────────────────────────────────────────────
const DRONE_START = new THREE.Vector3(0, 10, -28);
const MISS_Z      = 15;
const HIT_RADIUS  = 1.1;

let drones        = [];
let interceptors  = [];
let trails        = null;
let simRunning    = false;
let elapsed       = 0;
let hits          = 0;
let totalMissiles = 1;

// Distinct trail colours per drone
const DRONE_COLORS  = [0xff3300, 0xff6600, 0xff9900, 0xffcc00];
// X-spread so drones launch from different positions
const DRONE_X_OFFSETS = [-9, -3, 3, 9];

// ─── HUD elements ─────────────────────────────────────────────────────────────
const elDist      = document.getElementById('dist');
const elLosRate   = document.getElementById('losrate');
const elElapsed   = document.getElementById('elapsed');
const elHudStatus = document.getElementById('hud-status');
const elBanner    = document.getElementById('status');
const elScore     = document.getElementById('score');
const elHudN      = document.getElementById('hud-n');
const elHudCount  = document.getElementById('hud-count');

// ─── Explosion FX ─────────────────────────────────────────────────────────────
function spawnExplosion(position, color = 0xff6600) {
    const mat  = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), mat);
    mesh.position.copy(position);
    scene.add(mesh);
    let t = 0;
    (function expand() {
        t += 0.04;
        mesh.scale.setScalar(1 + t * 16);
        mat.opacity = Math.max(0, 1 - t);
        if (t < 1) requestAnimationFrame(expand);
        else        scene.remove(mesh);
    })();
}

// ─── Launch ───────────────────────────────────────────────────────────────────
function launch() {
    drones.forEach(d => d.dispose(scene));
    drones = [];
    interceptors.forEach(m => m.dispose(scene));
    interceptors = [];
    losLines.forEach(({ ln }) => scene.remove(ln));
    losLines.length = 0;
    if (trails) trails.dispose();

    const cfg     = getSettings();
    totalMissiles = cfg.missileCount;
    hits          = 0;

    trails = new TrailManager(scene);

    // One drone per missile, spread across X axis
    for (let i = 0; i < cfg.missileCount; i++) {
        const startPos = DRONE_START.clone();
        startPos.x = DRONE_X_OFFSETS[i] ?? (i * 6 - 9);
        const d = new Drone(scene, startPos, {
            speed:    cfg.droneSpeed,
            altitude: cfg.droneAlt,
            pattern:  cfg.dronePattern,
        });
        d._active = true;
        drones.push(d);
        trails.add({ color: DRONE_COLORS[i % DRONE_COLORS.length], maxPoints: 350 });
    }

    for (let i = 0; i < cfg.missileCount; i++) {
        const offset    = LAUNCH_OFFSETS[i] ?? LAUNCH_OFFSETS[3];
        const launchPos = PLATFORM_POS.clone().add(offset);
        const m         = new Interceptor(scene, launchPos, cfg.missileSpeed, drones[i].position);
        m.navigationConstant = cfg.navN;
        m._active    = true;
        m._targetIdx = i;   // each missile is bound to its own drone
        interceptors.push(m);
        trails.add({ color: MISSILE_COLORS[i % MISSILE_COLORS.length], maxPoints: 350 });
        losLines.push(buildLosLine());
    }

    elHudN.textContent     = cfg.navN.toFixed(1);
    elHudCount.textContent = cfg.missileCount;
    elScore.textContent    = `0 / ${cfg.missileCount}`;
    elBanner.style.display  = 'none';
    elHudStatus.textContent = 'TRACKING';
    elHudStatus.classList.remove('alert');
    elDist.textContent      = '--';
    elLosRate.textContent   = '-- rad/s';
    elElapsed.textContent   = '0.0 s';

    simRunning = true;
    elapsed    = 0;
    clock.start();
}

function endSim(success) {
    if (!simRunning) return;
    simRunning = false;
    if (success) {
        elHudStatus.textContent = 'DESTROYED';
        elHudStatus.classList.add('alert');
        elBanner.textContent    = '🎯  TARGET DESTROYED';
        elBanner.style.color       = '#ff6600';
        elBanner.style.textShadow  = '0 0 24px #ff4400';
    } else {
        elHudStatus.textContent = 'FAILED — MISS';
        elHudStatus.classList.add('alert');
        elBanner.textContent    = '✗  INTERCEPT FAILED';
        elBanner.style.color       = '#ff2200';
        elBanner.style.textShadow  = '0 0 24px #ff0000';
    }
    elBanner.style.display = 'block';
}

// ─── Animate loop ─────────────────────────────────────────────────────────────
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    orbitCtrl.update();

    const rawDt  = Math.min(clock.getDelta(), 0.05);
    const simSpd = simRunning
        ? parseFloat(document.getElementById('s-sim-speed').value)
        : 1;
    const dt = rawDt * simSpd;

    if (simRunning && drones.length > 0) {
        elapsed += dt;

        // Update every active drone
        drones.forEach((d, i) => {
            if (d._active) {
                d.update(dt);
                trails._trails[i].record(d.position);
            }
        });

        let minDist = Infinity;
        let maxLos  = 0;

        interceptors.forEach((m, i) => {
            if (!m._active) return;

            const targetDrone = drones[m._targetIdx];
            if (!targetDrone || !targetDrone._active) {
                m._active = false;
                return;
            }

            m.update(targetDrone.position, dt);
            trails._trails[drones.length + i].record(m.position);
            losLines[i].geo.setFromPoints([m.position.clone(), targetDrone.position.clone()]);

            const dist = m.position.distanceTo(targetDrone.position);
            if (dist < minDist) minDist = dist;
            if (m.losRateMag > maxLos) maxLos = m.losRateMag;

            if (dist < HIT_RADIUS) {
                m._active = false;
                targetDrone._active = false;
                hits++;
                spawnExplosion(targetDrone.position);
                elScore.textContent = `${hits} / ${totalMissiles}`;
                if (hits >= totalMissiles) { endSim(true); return; }
                elHudStatus.textContent = `HIT ${hits}/${totalMissiles}`;
            }

            if (m.position.distanceTo(targetDrone.position) > 100) m._active = false;
        });

        if (drones.some(d => d._active && d.position.z > MISS_Z)) endSim(false);
        if (interceptors.every(m => !m._active) && simRunning) endSim(hits > 0);

        trails.update();

        elDist.textContent    = minDist < Infinity ? `${minDist.toFixed(2)} m` : '--';
        elLosRate.textContent = `${maxLos.toFixed(3)} rad/s`;
        elElapsed.textContent = `${elapsed.toFixed(1)} s`;
    }

    renderer.render(scene, camera);
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
document.getElementById('btn-restart').addEventListener('click', launch);

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

launch();
animate();
