import * as THREE from 'three';

/**
 * Evasively-maneuvering target drone.
 * Supports multiple movement patterns and configurable speed / altitude.
 */
export class Drone {

    /**
     * @param {THREE.Scene}   scene
     * @param {THREE.Vector3} startPos
     * @param {object}        [opts]
     * @param {number}        [opts.speed=7]       - forward speed (units/s)
     * @param {number}        [opts.altitude=10]   - base flight altitude
     * @param {string}        [opts.pattern='zigzag'] - 'zigzag'|'circle'|'straight'|'random'
     */
    constructor(scene, startPos, { speed = 7, altitude = 10, pattern = 'zigzag' } = {}) {
        this.startPos = startPos.clone();
        this.position = startPos.clone();
        this.speed    = speed;
        this.altitude = altitude;
        this.pattern  = pattern;
        this.time     = 0;
        // Seed for 'random' pattern so each run is consistent per launch
        this._rFreqX  = 0.4 + Math.random() * 0.5;
        this._rFreqY  = 0.5 + Math.random() * 0.6;
        this._rAmpX   = 5   + Math.random() * 6;

        // ── Visual: red quad-rotor silhouette ──
        const mat  = new THREE.MeshBasicMaterial({ color: 0xff3300 });
        const rMat = new THREE.MeshBasicMaterial({ color: 0xff6600 });

        this.mesh = new THREE.Group();

        // Central body
        this.mesh.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), mat));

        // Cross arms
        this.mesh.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.07, 0.12), mat));
        this.mesh.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 2.2), mat));

        // Rotor spheres at arm tips
        const rotorGeo = new THREE.SphereGeometry(0.18, 6, 4);
        [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]].forEach(([x, y, z]) => {
            const r = new THREE.Mesh(rotorGeo, rMat);
            r.position.set(x, 0, z);
            this.mesh.add(r);
        });

        this.mesh.position.copy(this.position);
        scene.add(this.mesh);
    }

    /** Advance drone state by dt seconds. */
    update(dt) {
        this.time += dt;
        const t  = this.time;
        const sp = this.speed;
        const al = this.altitude;

        // Forward advance is common to all patterns
        this.position.z = this.startPos.z + sp * t;

        switch (this.pattern) {
            case 'zigzag':
                this.position.x = Math.sin(t * 0.55) * 8;
                this.position.y = al + Math.cos(t * 0.8) * 2.5;
                this.mesh.rotation.z = -Math.cos(t * 0.55) * 0.25;
                this.mesh.rotation.x = -Math.sin(t * 0.80) * 0.10;
                break;

            case 'circle':
                // Orbit a moving centre point
                this.position.x = Math.cos(t * 0.7) * 7;
                this.position.y = al + Math.sin(t * 0.7) * 4;
                this.mesh.rotation.z = -Math.sin(t * 0.7) * 0.35;
                this.mesh.rotation.x = 0;
                break;

            case 'straight':
                this.position.x = 0;
                this.position.y = al;
                this.mesh.rotation.z = 0;
                this.mesh.rotation.x = 0;
                break;

            case 'random':
                this.position.x = Math.sin(t * this._rFreqX) * this._rAmpX;
                this.position.y = al + Math.sin(t * this._rFreqY) * 3;
                this.mesh.rotation.z = -Math.cos(t * this._rFreqX) * 0.3;
                this.mesh.rotation.x = -Math.sin(t * this._rFreqY) * 0.12;
                break;
        }

        this.mesh.position.copy(this.position);
    }

    /** Remove mesh from scene (call before recreating on restart). */
    dispose(scene) {
        scene.remove(this.mesh);
    }
}

