import { z } from '@/lib/zod';

export const TAP_TYPES = ['wave', 'fire', 'eyes'] as const;
export type TapType = (typeof TAP_TYPES)[number];

export const SendTapSchema = z.object({ userId: z.uuid(), type: z.enum(TAP_TYPES) });

/** Emoji ku každému typu (jediná vizuálna podoba žmurknutia, text je v prekladoch). */
export const TAP_EMOJI: Record<TapType, string> = { wave: '👋', fire: '🔥', eyes: '👀' };
