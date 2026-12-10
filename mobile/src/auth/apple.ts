import * as AppleAuthentication from 'expo-apple-authentication';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const NAME_KEY = 'apple-name';

/** iPhone only; not in Expo Go, whose tokens are issued for Expo's own app and refused by our server. */
export function appleSignInAvailable(): boolean {
  return Platform.OS === 'ios' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

/** Returns the Apple ID token and the name if known, or null when the user cancelled. */
export async function appleCredential(): Promise<{ idToken: string; name: string | null } | null> {
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
  const { user, identityToken, fullName } = credential;
  if (!identityToken) throw new Error('Apple returned no identity token');
  const name = [fullName?.givenName, fullName?.familyName].filter(Boolean).join(' ').slice(0, 100);
  if (!name) return { idToken: identityToken, name: await storedName(user) };
  // Apple gives the name only once: keep it until our server has it, in case the request after this fails.
  await SecureStore.setItemAsync(NAME_KEY, JSON.stringify({ user, name })).catch(() => {});
  return { idToken: identityToken, name };
}

/** The server has the account now; the kept name is no longer needed. */
export async function forgetAppleName(): Promise<void> {
  await SecureStore.deleteItemAsync(NAME_KEY).catch(() => {});
}

async function storedName(user: string): Promise<string | null> {
  try {
    const stored = JSON.parse((await SecureStore.getItemAsync(NAME_KEY)) ?? 'null') as { user: string; name: string } | null;
    return stored?.user === user ? stored.name : null;
  } catch {
    return null;
  }
}
