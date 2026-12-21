import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Pose } from '@after-hours/shared';
import { interpolate } from '../network/interpolate';

/** Соперник не имеет физического тела и не сталкивается с локальной машиной. */
export class RemoteVehicle {
    private readonly mesh: Mesh;
    private previous: Pose;
    private current: Pose;
    private received: number = 0;

    public constructor(mesh: Mesh, initial: Pose) {
        this.mesh = mesh;
        this.previous = initial;
        this.current = initial;
        this.draw(0);
    }

    /** Начинает плавное движение к последнему снимку. */
    public update(pose: Pose): void {
        this.previous = this.current;
        this.current = pose;
        this.received = performance.now();
    }

    /** Рисует положение в промежутке между сетевыми снимками. */
    public draw(now: number): void {
        const pose: Pose = interpolate(this.previous, this.current, (now - this.received) / 50);
        this.mesh.position.set(pose.x, 0.6, pose.z);
        this.mesh.rotation.y = pose.yaw;
    }
}
