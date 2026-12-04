import { GoogleUnavailableError, googleIdToken, googleSignOut } from './google';

const mockRequired = jest.fn();

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'storeClient' },
  ExecutionEnvironment: { StoreClient: 'storeClient' },
}));

jest.mock('@react-native-google-signin/google-signin', () => {
  mockRequired();
  return {};
});

test('in Expo Go the google module is never required and sign-in is unavailable', async () => {
  await expect(googleIdToken()).rejects.toBeInstanceOf(GoogleUnavailableError);
  await expect(googleSignOut()).resolves.toBeUndefined();
  expect(mockRequired).not.toHaveBeenCalled();
});
