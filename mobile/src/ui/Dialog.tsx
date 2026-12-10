import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Button } from './Button';

type Action = { label: string; variant: 'primary' | 'secondary' | 'quiet' | 'danger'; value: unknown };
type Pending = { title: string; message?: string; actions: Action[]; resolve: (value: unknown) => void };
type Ask = (title: string, message: string | undefined, actions: Action[]) => Promise<unknown>;

const DialogContext = createContext<Ask | null>(null);

/** Wraps the app: renders the one confirm dialog (instead of the system alert) that useConfirm / useChoice open. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const [pending, setPending] = useState<Pending | null>(null);
  const current = useRef<Pending | null>(null);

  const ask = useCallback<Ask>(
    (title, message, actions) =>
      new Promise((resolve) => {
        current.current?.resolve(null); // a dialog still open is dismissed, not leaked
        current.current = { title, message, actions, resolve };
        setPending(current.current);
      }),
    [],
  );

  // Backdrop tap and Android back dismiss with null, which both hooks read as "no".
  const close = (value: unknown) => {
    current.current?.resolve(value);
    current.current = null;
    setPending(null);
  };

  return (
    <DialogContext.Provider value={ask}>
      {children}
      <Modal visible={pending != null} transparent animationType="fade" onRequestClose={() => close(null)}>
        <View style={styles.root}>
          <Pressable testID="dialog-backdrop" style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => close(null)} accessible={false} />
          {pending ? (
            <View testID="dialog" style={[styles.card, { backgroundColor: colors.surface }]}>
              <Text accessibilityRole="header" style={[type.subheading, { color: colors.text }]}>
                {pending.title}
              </Text>
              {pending.message ? <Text style={[type.body, { color: colors.textMuted }]}>{pending.message}</Text> : null}
              <View style={styles.actions}>
                {pending.actions.map((a) => (
                  <Button key={`${a.label}-${String(a.value)}`} title={a.label} variant={a.variant} fullWidth onPress={() => close(a.value)} />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </DialogContext.Provider>
  );
}

/** The plain "Vazgeç" is the quiet (grey outlined) button everywhere; any other cancel label ("Düzenlemeye devam et") stays outlined. */
function cancelVariant(label: string, cancel: string): 'quiet' | 'secondary' {
  return label === cancel ? 'quiet' : 'secondary';
}

function useAsk(): Ask {
  const ask = useContext(DialogContext);
  if (!ask) throw new Error('DialogProvider is missing');
  return ask;
}

type ConfirmOptions = { title: string; message?: string; confirmLabel: string; cancelLabel?: string; destructive?: boolean };

/** Opens the confirm dialog; resolves true on confirm, false on cancel / backdrop / back. Without cancelLabel it is an info dialog. */
export function useConfirm(): (opts: ConfirmOptions) => Promise<boolean> {
  const ask = useAsk();
  const { t } = useTranslation();
  return useCallback(
    async ({ title, message, confirmLabel, cancelLabel, destructive = false }) => {
      const actions: Action[] = [{ label: confirmLabel, variant: destructive ? 'danger' : 'primary', value: true }];
      if (cancelLabel) actions.push({ label: cancelLabel, variant: cancelVariant(cancelLabel, t('common.cancel')), value: false });
      return (await ask(title, message, actions)) === true;
    },
    [ask, t],
  );
}

type Choice<T extends string> = { label: string; value: T; destructive?: boolean };

/** Like useConfirm with several confirming buttons: resolves the chosen value, or null on cancel / backdrop / back. */
export function useChoice(): <T extends string>(opts: { title: string; message?: string; choices: Choice<T>[]; cancelLabel: string }) => Promise<T | null> {
  const ask = useAsk();
  const { t } = useTranslation();
  return useCallback(
    async ({ title, message, choices, cancelLabel }) => {
      const actions: Action[] = [
        ...choices.map((c): Action => ({ label: c.label, variant: c.destructive ? 'danger' : 'primary', value: c.value })),
        { label: cancelLabel, variant: cancelVariant(cancelLabel, t('common.cancel')), value: null },
      ];
      return (await ask(title, message, actions)) as never;
    },
    [ask, t],
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: space.lg },
  backdrop: { ...StyleSheet.absoluteFill },
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  actions: { gap: space.sm },
});
