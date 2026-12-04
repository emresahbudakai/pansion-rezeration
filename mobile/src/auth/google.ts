import Constants, { ExecutionEnvironment } from 'expo-constants';

/** Thrown in Expo Go, where the native Google module does not exist. */
export class GoogleUnavailableError extends Error {
  constructor() {
    super('GOOGLE_UNAVAILABLE');
    this.name = 'GoogleUnavailableError';
  }
}

type GoogleModule = typeof import('@react-native-google-signin/google-signin');

let configured = false;

// The module is required lazily and never in Expo Go (importing it there crashes: no native module).
function load(): GoogleModule {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) throw new GoogleUnavailableError();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('@react-native-google-signin/google-signin') as GoogleModule;
  if (!configured) {
    mod.GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });
    configured = true;
  }
  return mod;
}

/** Returns the Google ID token, or null when the user cancelled. */
export async function googleIdToken(): Promise<string | null> {
  const { GoogleSignin, isSuccessResponse } = load();
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return null;
  return response.data.idToken;
}

export async function googleSignOut(): Promise<void> {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return;
  try {
    await load().GoogleSignin.signOut();
  } catch {
    // Not signed in with Google (e.g. dev login): nothing to do.
  }
}
