import * as THREE from 'three';

/**
 * TrailManager — draws a fading, coloured tube trail behind any 3D object.
 *
 * Each trail keeps a rolling window of the last `maxPoints` world positions.
 * Every frame it rebuilds a BufferGeometry line from those points, with
 * per-vertex colour that fades from full-bright at the tip to transparent
 * at the tail — giving the classic missile-exhaust look.
 *
 * Usage:
 *   const trails = new TrailManager(scene);
 *   const droneTrail = trails.add({ color: 0xff3300 });          // red
 *   const missileTrail = trails.add({ color: 0x00ff88 });        // green
 *
 *   // inside animate():
 *   droneTrail.record(drone.position);
 *   missileTrail.record(interceptor.position);
 *   trails.update();          // rebuilds all geometries
 *
 *   // on restart:
 *   trails.reset();           // clears all point histories
 */
export class TrailManager {

    constructor(scene) {
        this._scene  = scene;
        this._trails = [];
    }

    /**
     * Register a new trail.
     * @param {object} opts
     * @param {number} [opts.color=0xffffff]   - hex colour for the tail tip
     * @param {number} [opts.maxPoints=220]    - history length  (frames kept)
     * @param {number} [opts.linewidth=1]      - WebGL linewidth (may be capped by GPU)
     * @returns {Trail}
     */
    add({ color = 0xffffff, maxPoints = 220, linewidth = 1 } = {}) {
        const trail = new Trail(this._scene, color, maxPoints, linewidth);
        this._trails.push(trail);
        return trail;
    }

    /** Rebuild every trail's geometry from its current point buffer. */
    update() {
        for (const t of this._trails) t._rebuild();
    }

    /** Clear all point histories (call on simulation restart). */
    reset() {
        for (const t of this._trails) t.reset();
    }

    /** Remove all trail meshes from the scene. */
    dispose() {
        for (const t of this._trails) t.dispose(this._scene);
        this._trails = [];
    }
}


/** Internal trail instance — do not construct directly; use TrailManager.add(). */
class Trail {

    constructor(scene, color, maxPoints, linewidth) {
        this._maxPoints = maxPoints;
        this._points    = [];            // THREE.Vector3 ring buffer
        this._color     = new THREE.Color(color);

        // Pre-allocate Float32 arrays (3 floats per point)
        this._positions = new Float32Array(maxPoints * 3);
        this._colors    = new Float32Array(maxPoints * 3);  // per-vertex RGB

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(this._positions, 3));
        geo.setAttribute('color',    new THREE.BufferAttribute(this._colors,    3));

        const mat = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity:      0.85,
            linewidth,
        });

        this._line = new THREE.Line(geo, mat);
        this._line.frustumCulled = false;   // prevent pop-in at screen edge
        scene.add(this._line);
    }

    /**
     * Push the current world position into the trail history.
     * Call once per frame, before TrailManager.update().
     * @param {THREE.Vector3} position
     */
    record(position) {
        this._points.push(position.clone());
        if (this._points.length > this._maxPoints) {
            this._points.shift();          // drop oldest point
        }
    }

    /** Wipe all stored positions. */
    reset() {
        this._points = [];
        // Zero out GPU buffers so stale geometry doesn't flash on restart
        this._positions.fill(0);
        this._colors.fill(0);
        this._line.geometry.setDrawRange(0, 0);
        this._line.geometry.attributes.position.needsUpdate = true;
        this._line.geometry.attributes.color.needsUpdate    = true;
    }

    /** Dispose of GPU resources and remove line from scene. */
    dispose(scene) {
        scene.remove(this._line);
        this._line.geometry.dispose();
        this._line.material.dispose();
    }

    // ── Internal: rebuild BufferGeometry from current _points array ───────
    _rebuild() {
        const pts = this._points;
        const n   = pts.length;
        if (n < 2) return;

        const pos = this._positions;
        const col = this._colors;
        const r   = this._color.r;
        const g   = this._color.g;
        const b   = this._color.b;

        for (let i = 0; i < n; i++) {
            const p     = pts[i];
            const base  = i * 3;

            pos[base    ] = p.x;
            pos[base + 1] = p.y;
            pos[base + 2] = p.z;

            // Brightness: tail = 0 (transparent), tip = 1
            const t = i / (n - 1);    // 0 at oldest, 1 at newest
            // Hot tip: bright + slight white blow-out
            const bright = t * t;      // squared → sharper fall-off
            col[base    ] = Math.min(r + bright * 0.4, 1);
            col[base + 1] = Math.min(g + bright * 0.4, 1);
            col[base + 2] = Math.min(b + bright * 0.4, 1);
        }

        this._line.geometry.setDrawRange(0, n);
        this._line.geometry.attributes.position.needsUpdate = true;
        this._line.geometry.attributes.color.needsUpdate    = true;
    }
}
