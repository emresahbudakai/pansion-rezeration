import * as Notifications from 'expo-notifications';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useSession } from '@/session/SessionProvider';

import { notificationTarget } from './notificationTarget';

/** Opens the screen a tapped push notification points to, switching pension first when needed. */
export function useNotificationRouting(): void {
  const router = useRouter();
  const { me, activePensionId, selectPension } = useSession();
  const latest = useRef({ me, activePensionId, selectPension, router });
  useEffect(() => {
    latest.current = { me, activePensionId, selectPension, router };
  });

  useEffect(() => {
    const handle = async (response: Notifications.NotificationResponse) => {
      try {
        const { me, activePensionId, selectPension, router } = latest.current;
        const data = response.notification.request.content.data as Record<string, unknown>;
        const target = notificationTarget(data, me?.memberships ?? []);
        if (target) {
          if (target.pensionId !== activePensionId) await selectPension(target.pensionId);
          router.push(target.href as Href);
        }
      } catch {
        // Could not switch pension: drop the tap rather than crash.
      } finally {
        Notifications.clearLastNotificationResponse();
      }
    };

    const initial = Notifications.getLastNotificationResponse();
    if (initial) void handle(initial);
    const sub = Notifications.addNotificationResponseReceivedListener((r) => void handle(r));
    return () => sub.remove();
  }, []);
}
