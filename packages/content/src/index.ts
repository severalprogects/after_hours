import { z } from 'zod';

export const resourceIdSchema: z.ZodString = z.string().regex(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);

/** Общие поля описания машины или трассы в каталоге. */
export interface Resource {
    id: string;
    name: string;
    preview: string;
}

export const resourceSchema: z.ZodType<Resource> = z.object({
    id: resourceIdSchema,
    name: z.string().trim().min(1),
    preview: z.string().regex(/^[a-z0-9_]+\.webp$/),
});
