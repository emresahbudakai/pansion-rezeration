import app from '../../app.json';
import eas from '../../eas.json';

test('app config pins runtime version to app version', () => {
  expect((app.expo as { runtimeVersion?: { policy?: string } }).runtimeVersion?.policy).toBe('appVersion');
});

test('eas preview profile uses the preview channel and environment', () => {
  const preview = eas.build.preview as { channel?: string; environment?: string; env?: Record<string, string> };
  expect(preview.channel).toBe('preview');
  expect(preview.environment).toBe('preview');
  expect(preview.env?.EXPO_PUBLIC_API_URL).toBeUndefined();
});
