import { z } from '@/lib/zod';

/** Predvoľby statusu „Práve teraz“ – kľúče; text je v prekladoch (status.presets.*). */
export const STATUS_PRESETS = ['free_place', 'drinks', 'chat', 'gym', 'walk', 'coffee'] as const;
export type StatusPreset = (typeof STATUS_PRESETS)[number];

export const STATUS_DURATIONS = [2, 4] as const;
export type StatusDuration = (typeof STATUS_DURATIONS)[number];

export const STATUS_TEXT_MAX = 60;

/** Rovnaké pravidlá ako v RPC set_my_status (server ich overí znova). */
export function normalizeStatusText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export const SetStatusSchema = z.union([
  z.object({
    preset: z.enum(STATUS_PRESETS),
    text: z.null().optional(),
    hours: z.union([z.literal(2), z.literal(4)]),
  }),
  z.object({
    preset: z.null().optional(),
    text: z
      .string()
      .transform(normalizeStatusText)
      .pipe(
        z
          .string()
          .min(1)
          .max(STATUS_TEXT_MAX)
          .refine((value) => !/[\u0000-\u001f\u007f]/.test(value)),
      ),
    hours: z.union([z.literal(2), z.literal(4)]),
  }),
]);
export type SetStatusInput = z.input<typeof SetStatusSchema>;

export function parseStatusPreset(value: string | null | undefined): StatusPreset | null {
  return STATUS_PRESETS.find((preset) => preset === value) ?? null;
}
