import 'server-only';

import { firstUnfinishedStep, type OnboardingStep } from '@/features/onboarding/steps';
import { parseLookingFor, parseRole, type Role } from '@/features/profile/attributes';
import { createClient } from '@/lib/supabase/server';

/** Kde má sprievodca začať (RLS: iba vlastné riadky; o polohe vieme iba áno/nie). */
export async function getOnboardingState(): Promise<{
  step: OnboardingStep | null;
  role: Role | null;
}> {
  const supabase = await createClient();
  const [profile, photo, albumPhoto, location] = await Promise.all([
    supabase.from('profiles').select('role, looking_for').maybeSingle(),
    supabase.from('profile_photos').select('id').limit(1),
    supabase.from('private_album_photos').select('id').limit(1),
    supabase.rpc('has_my_location'),
  ]);
  const step = firstUnfinishedStep({
    photo: (photo.data ?? []).length > 0 || (albumPhoto.data ?? []).length > 0,
    choices: parseLookingFor(profile.data?.looking_for).length > 0,
    location: location.data === true,
  });
  return { step, role: parseRole(profile.data?.role) };
}
