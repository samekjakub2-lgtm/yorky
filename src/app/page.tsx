import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';

import { LandingView } from '@/features/landing/landing-view';
import { landingMetadata } from '@/features/landing/metadata';
import { getAuthUser } from '@/lib/supabase/server';

export async function generateMetadata() {
  return landingMetadata(await getLocale());
}

/** Hlavná stránka: neprihlásený vidí úvod so sloganom, prihlásený ide rovno do aplikácie. */
export default async function Home() {
  if (await getAuthUser()) redirect('/discover');
  return <LandingView />;
}
