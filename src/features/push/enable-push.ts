import { savePushSubscription } from '@/features/push/actions';
import { VAPID_PUBLIC_KEY } from '@/features/push/vapid';
import { subscribeToPush } from '@/lib/platform/push';

/** Vypýta povolenie a zapne upozornenia na tomto zariadení. Volaj iba po ťuknutí používateľa. */
export async function enablePush(): Promise<'on' | 'denied' | 'failed'> {
  try {
    const subscription = await subscribeToPush(VAPID_PUBLIC_KEY);
    const result = await savePushSubscription(subscription);
    return result.ok ? 'on' : 'failed';
  } catch {
    return Notification.permission === 'denied' ? 'denied' : 'failed';
  }
}
