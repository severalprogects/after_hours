import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { CarId, Pose } from '@after-hours/shared';
import { PHYSICS_HZ } from '@after-hours/game-rules';

export interface Control {
    gas: number;
    steer: number;
    brake: boolean;
}
interface Tuning {
    top: number;
    thrust: number;
    turn: number;
    grip: number;
}
const TUNING: Record<CarId, Tuning> = {
    pulse: { top: 52, thrust: 13, turn: 1.66, grip: 0.22 },
    vector: { top: 58, thrust: 11.6, turn: 1.45, grip: 0.17 },
};

/** Плоская аркадная модель. Havok отвечает за интеграцию и контакт с бортами. */
export class VehiclePhysics {
    private readonly mesh: Mesh;
    private readonly tuning: Tuning;
    private readonly aggregate: PhysicsAggregate;
    private readonly plugin: HavokPlugin;
    private readonly velocity: Vector3 = Vector3.Zero();
    private readonly spin: Vector3 = Vector3.Zero();
    private steering: number = 0;
    private speed: number = 0;

    public constructor(mesh: Mesh, plugin: HavokPlugin, car: CarId) {
        this.mesh = mesh;
        this.plugin = plugin;
        this.tuning = TUNING[car];
        this.aggregate = new PhysicsAggregate(
            mesh,
            PhysicsShapeType.BOX,
            { mass: 1240, friction: 0, restitution: 0.02 },
            mesh.getScene(),
        );
        this.aggregate.body.setMassProperties({ inertia: Vector3.Zero() });
    }

    public get yaw(): number {
        const q: Quaternion | null = this.mesh.rotationQuaternion;
        return q ? 2 * Math.atan2(q.y, q.w) : this.mesh.rotation.y;
    }

    /** Возвращает локальную машину на позицию, подтверждённую сервером. */
    public place(pose: Pose): void {
        this.mesh.position.set(pose.x, 0.6, pose.z);
        this.mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(pose.yaw, 0, 0);
        this.mesh.computeWorldMatrix(true);
        this.aggregate.body.disablePreStep = false;
        this.plugin.setPhysicsBodyTransformation(this.aggregate.body, this.mesh);
        this.aggregate.body.disablePreStep = true;
        this.aggregate.body.setLinearVelocity(
            this.velocity.set(Math.sin(pose.yaw) * pose.speed, 0, Math.cos(pose.yaw) * pose.speed),
        );
        this.aggregate.body.setAngularVelocity(this.spin.setAll(0));
        this.speed = pose.speed;
    }

    /** Передаёт только фактическое положение и скорость по направлению машины. */
    public pose(): Pose {
        return {
            x: this.mesh.position.x,
            z: this.mesh.position.z,
            yaw: this.yaw,
            speed: this.speed,
        };
    }

    /** Обновляет скорость и поворот один раз за фиксированный шаг. */
    public advance(input: Control): void {
        const sin: number = Math.sin(this.yaw);
        const cos: number = Math.cos(this.yaw);
        this.aggregate.body.getLinearVelocityToRef(this.velocity);
        const forward: number = this.velocity.x * sin + this.velocity.z * cos;
        const friction: number = input.brake ? 0.035 : this.tuning.grip;
        const side: number = (this.velocity.x * cos - this.velocity.z * sin) * (1 - friction);
        this.speed = this.accelerate(forward, input);
        this.steering += (input.steer - this.steering) * 0.14;
        const rotation: number =
            (this.tuning.turn * this.steering * Math.tanh(this.speed / 9)) /
            (1 + Math.abs(this.speed) * 0.009);
        this.aggregate.body.setAngularVelocity(this.spin.set(0, rotation, 0));
        this.velocity.set(sin * this.speed + cos * side, 0, cos * this.speed - sin * side);
        this.aggregate.body.setLinearVelocity(this.velocity);
    }

    private accelerate(speed: number, input: Control): number {
        const braking: boolean = input.brake || input.gas * speed < 0;
        if (!input.gas || braking) {
            const loss: number = (braking ? 24 : 3.1) / PHYSICS_HZ;
            return Math.abs(speed) < loss ? 0 : speed - Math.sign(speed) * loss;
        }
        const acceleration: number =
            this.tuning.thrust * (1 - 0.6 * (speed / this.tuning.top) ** 2);
        return Math.max(
            -12,
            Math.min(this.tuning.top, speed + (input.gas * acceleration) / PHYSICS_HZ),
        );
    }
}
