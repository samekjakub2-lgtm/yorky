'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  beginVerification,
  cancelVerification,
  submitVerification,
  type VerificationError,
} from '@/features/verification/actions';
import {
  type Gesture,
  parseGesture,
  parseRejectionCode,
  type RejectionCode,
  REQUEST_STATUSES,
  type RequestStatus,
  selfiePath,
  VERIFICATION_BUCKET,
} from '@/features/verification/schemas';
import { stripMetadataAndResize } from '@/lib/platform/images';
import { createClient } from '@/lib/supabase/client';

export const verificationKeys = {
  status: ['verification', 'status'] as const,
};

export type VerificationMutationError = Error & {
  code: VerificationError | 'upload_failed' | 'decode_failed';
};

function verificationError(code: VerificationMutationError['code']): VerificationMutationError {
  return Object.assign(new Error(code), { code });
}

export type VerificationStatus = {
  isVerified: boolean;
  verifiedAt: string | null;
  hasPhotos: boolean;
  request: {
    status: RequestStatus;
    createdAt: string;
    reviewedAt: string | null;
    rejectionCode: RejectionCode | null;
    rejectionReason: string | null;
  } | null;
  challenge: Gesture | null;
};

/** Stav overenia volajúceho (odznak, posledná žiadosť, platné gesto). */
export function useVerificationStatus() {
  return useQuery({
    queryKey: verificationKeys.status,
    queryFn: async (): Promise<VerificationStatus> => {
      const { data, error } = await createClient().rpc('my_verification_status');
      if (error) throw new Error(error.code);
      const row = data[0];
      const status = REQUEST_STATUSES.find((s) => s === row?.request_status) ?? null;
      return {
        isVerified: row?.is_verified ?? false,
        verifiedAt: row?.verified_at ?? null,
        hasPhotos: row?.has_photos ?? false,
        request:
          row && status && row.request_created_at
            ? {
                status,
                createdAt: row.request_created_at,
                reviewedAt: row.reviewed_at,
                rejectionCode: parseRejectionCode(row.rejection_code),
                rejectionReason: row.rejection_reason,
              }
            : null,
        challenge: parseGesture(row?.challenge_gesture),
      };
    },
  });
}

function useInvalidateStatus() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: verificationKeys.status });
}

export function useBeginVerification() {
  const invalidate = useInvalidateStatus();
  return useMutation<Gesture, VerificationMutationError, void>({
    mutationFn: async () => {
      const result = await beginVerification();
      if (!result.ok) throw verificationError(result.error);
      return result.data;
    },
    onSettled: invalidate,
  });
}

/**
 * Selfie: prekódovanie cez canvas (bez EXIF/GPS) → upload do súkromného bucketu (iba INSERT,
 * nikto ju späť neprečíta) → žiadosť cez Server Action. Neodoslaný súbor zmaže server do hodiny.
 */
export function useSubmitVerification(userId: string) {
  const invalidate = useInvalidateStatus();
  return useMutation<undefined, VerificationMutationError, Blob>({
    mutationFn: async (file) => {
      let clean: Blob;
      try {
        clean = await stripMetadataAndResize(file);
      } catch (e) {
        throw verificationError(
          e instanceof Error && e.message === 'decode_failed' ? 'decode_failed' : 'upload_failed',
        );
      }
      const path = selfiePath(userId, crypto.randomUUID());
      const { error: uploadError } = await createClient()
        .storage.from(VERIFICATION_BUCKET)
        .upload(path, clean, { contentType: 'image/jpeg', upsert: false });
      if (uploadError) throw verificationError('upload_failed');

      const result = await submitVerification(path);
      if (!result.ok) throw verificationError(result.error);
      return undefined;
    },
    onSettled: invalidate,
  });
}

export function useCancelVerification() {
  const invalidate = useInvalidateStatus();
  return useMutation<undefined, VerificationMutationError, void>({
    mutationFn: async () => {
      const result = await cancelVerification();
      if (!result.ok) throw verificationError(result.error);
      return undefined;
    },
    onSettled: invalidate,
  });
}
