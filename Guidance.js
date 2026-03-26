import * as THREE from 'three';

/**
 * Interceptor missile guided by Proportional Navigation (PN).
 *
 * Core PN formula:
 *   n_c = N · Vr · λ̇
 *
 *   N   — Navigation constant (3–5; higher = more aggressive)
 *   Vr  — Closing speed (approximated as interceptor speed)
 *   λ̇   — LOS angular rate vector (rad/s)
 *
 * Key insight: if λ̇ → 0 the missile is on a pure collision course.
 * This is exactly how real Sidewinder missiles work.
 */
export class Interceptor {

    /**
     * @param {THREE.Scene}   scene
     * @param {THREE.Vector3} startPos
     * @param {number}        speed            - constant speed (units/s)
     * @param {THREE.Vector3} [initialTarget]  - aim direction on launch
     */
    constructor(scene, startPos, speed, initialTarget = null) {
        this.speed              = speed;
        this.navigationConstant = 6.0;   // N in the PN formula
        this.position           = startPos.clone();
        this.losRateMag         = 0;     // exposed for HUD telemetry

        // Launch velocity: aim toward initial target if known, else forward-up
        if (initialTarget) {
            const dir = new THREE.Vector3()
                .subVectors(initialTarget, startPos)
                .normalize();
            this.velocity = dir.multiplyScalar(speed);
        } else {
            this.velocity = new THREE.Vector3(0, 0.6, -1)
                .normalize()
                .multiplyScalar(speed);
        }

        // Previous LOS — needed to compute Δλ/Δt
        this._prevLOS     = new THREE.Vector3();
        this._initialized = false;

        // ── Visual: green elongated cone ──
        const geo = new THREE.ConeGeometry(0.18, 1.1, 8);
        const mat = new THREE.MeshBasicMaterial({ color: 0x00ff44 });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.copy(this.position);
        scene.add(this.mesh);
    }

    /**
     * Called every frame. Applies PN guidance and integrates position.
     * @param {THREE.Vector3} targetPos - current target world position
     * @param {number}        dt        - delta time (seconds)
     */
    update(targetPos, dt) {
        if (dt <= 1e-6) return;

        // ── 1. Current LOS vector (unit, interceptor → target) ────────────
        const toTarget = new THREE.Vector3().subVectors(targetPos, this.position);
        const distance = toTarget.length();
        if (distance < 0.05) return;          // already at target

        const currentLOS = toTarget.divideScalar(distance);  // normalise in-place

        // ── First frame: no Δλ yet — store LOS and step forward ───────────
        if (!this._initialized) {
            this._prevLOS.copy(currentLOS);
            this._initialized = true;
            this.position.addScaledVector(this.velocity, dt);
            this.mesh.position.copy(this.position);
            return;
        }

        // ── 2. LOS angular rate:  λ̇ ≈ (currentLOS − prevLOS) / dt ─────────
        const losRateVec = new THREE.Vector3()
            .subVectors(currentLOS, this._prevLOS)
            .divideScalar(dt);

        this.losRateMag = losRateVec.length();   // store magnitude for HUD

        // ── 3. PN commanded acceleration:  a_c = N · Vr · λ̇ ──────────────
        //    Velocity delta = a_c · dt  →  addScaledVector(λ̇, N · Vr · dt)
        this.velocity.addScaledVector(
            losRateVec,
            this.navigationConstant * this.speed * dt
        );

        // ── 4. Maintain constant speed (energy-limited missile model) ──────
        this.velocity.setLength(this.speed);

        // ── 5. Integrate position ──────────────────────────────────────────
        this.position.addScaledVector(this.velocity, dt);

        // ── 6. Orient cone nose along velocity direction ───────────────────
        const dir    = this.velocity.clone().normalize();
        const yAxis  = new THREE.Vector3(0, 1, 0);
        // ConeGeometry tip is +Y by default; rotate +Y onto velocity dir
        if (Math.abs(dir.dot(yAxis)) < 0.9999) {
            this.mesh.quaternion.setFromUnitVectors(yAxis, dir);
        } else if (dir.y < 0) {
            // Pointing straight down — flip 180° around X
            this.mesh.quaternion.setFromAxisAngle(
                new THREE.Vector3(1, 0, 0), Math.PI
            );
        }
        this.mesh.position.copy(this.position);

        // ── Store for next frame ───────────────────────────────────────────
        this._prevLOS.copy(currentLOS);
    }

    /** Remove mesh from scene (call before recreating on restart). */
    dispose(scene) {
        scene.remove(this.mesh);
    }
}
