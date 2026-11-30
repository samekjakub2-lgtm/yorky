import { redirect } from 'next/navigation';

import { LandingView } from '@/features/landing/landing-view';
import { getAuthUser } from '@/lib/supabase/server';

/** Hlavná stránka: neprihlásený vidí úvod so sloganom, prihlásený ide rovno do aplikácie. */
export default async function Home() {
  if (await getAuthUser()) redirect('/discover');
  return <LandingView />;
}
