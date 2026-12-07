import * as Notifications from 'expo-notifications';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useSession } from '@/session/SessionProvider';

import { notificationTarget, openNotificationHref } from './notificationTarget';

/** Opens the screen a tapped push notification points to, switching pension first when needed. */
export function useNotificationRouting(): void {
  const router = useRouter();
  // Under (app) the tabs are '(tabs)'; any other screen is a form opened above them.
  const inForm = (useSegments() as string[])[1] !== '(tabs)';
  const { me, activePensionId, selectPension } = useSession();
  const latest = useRef({ me, activePensionId, selectPension, router, inForm });
  useEffect(() => {
    latest.current = { me, activePensionId, selectPension, router, inForm };
  });

  useEffect(() => {
    const handle = async (response: Notifications.NotificationResponse) => {
      try {
        const { me, activePensionId, selectPension } = latest.current;
        const data = response.notification.request.content.data as Record<string, unknown>;
        const target = notificationTarget(data, me?.memberships ?? []);
        if (target) {
          if (target.pensionId !== activePensionId) await selectPension(target.pensionId);
          // Read after the switch: the screen may have changed meanwhile.
          openNotificationHref(latest.current.router, latest.current.inForm, target.href);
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
