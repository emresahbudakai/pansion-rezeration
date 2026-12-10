import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirm } from '@/ui/Dialog';

import { useSession } from './SessionProvider';

/** Tells the user, once, that they were removed from the pension they were using. */
export function AccessRemovedNotice() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { accessRemoved, dismissAccessRemoved } = useSession();
  useEffect(() => {
    if (!accessRemoved) return;
    dismissAccessRemoved();
    void confirm({ title: t('team.accessRemovedTitle'), message: t('team.accessRemovedMessage'), confirmLabel: t('common.ok') });
  }, [accessRemoved, dismissAccessRemoved, confirm, t]);
  return null;
}
