import { z } from 'zod';

export const PROTOCOL_VERSION: number = 1;
export const roomCodeSchema: z.ZodString = z.string().regex(/^[A-Z0-9]{6}$/);

/** Снимок подключения к тестовой комнате. */
export interface RoomStatus {
    version: number;
    code: string;
    count: number;
    capacity: number;
}

export const roomStatusSchema: z.ZodType<RoomStatus> = z
    .strictObject({
        version: z.literal(PROTOCOL_VERSION),
        code: roomCodeSchema,
        count: z.int().positive(),
        capacity: z.int().positive(),
    })
    .refine((value: RoomStatus): boolean => value.count <= value.capacity);

export * from './lobby';
export * from './decode';
