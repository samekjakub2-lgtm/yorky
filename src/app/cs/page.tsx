import { redirect } from 'next/navigation';

import { LandingView } from '@/features/landing/landing-view';
import { landingMetadata } from '@/features/landing/metadata';
import { getAuthUser } from '@/lib/supabase/server';

export const generateMetadata = () => landingMetadata('cs');

/** Česká úvodka pre vyhľadávače (jazyk daný URL); prihlásený ide rovno do aplikácie. */
export default async function CzechHome() {
  if (await getAuthUser()) redirect('/discover');
  return <LandingView />;
}
