import * as Notifications from 'expo-notifications';
import { useNavigationContainerRef, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useSession } from '@/session/SessionProvider';

import { notificationTarget, openNotificationHref } from './notificationTarget';

/** Opens the screen a tapped push notification points to, switching pension first when needed. */
export function useNotificationRouting(): void {
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const { me, activePensionId, selectPension } = useSession();
  const latest = useRef({ me, activePensionId, selectPension, router, navigation });
  useEffect(() => {
    latest.current = { me, activePensionId, selectPension, router, navigation };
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
          const { router, navigation } = latest.current;
          openNotificationHref(router, navigation, target.href);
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
