import type { Pose } from '@after-hours/shared';

/** Интерполирует угол по кратчайшей дуге через границу оборота. */
export function interpolate(from: Pose, to: Pose, fraction: number): Pose {
    const part: number = Math.min(1, Math.max(0, fraction));
    const delta: number = to.yaw - from.yaw;
    return {
        x: from.x + (to.x - from.x) * part,
        z: from.z + (to.z - from.z) * part,
        yaw: from.yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * part,
        speed: from.speed + (to.speed - from.speed) * part,
    };
}
