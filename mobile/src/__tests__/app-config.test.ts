import app from '../../app.json';
import eas from '../../eas.json';

test('app config pins runtime version to app version', () => {
  expect((app.expo as { runtimeVersion?: { policy?: string } }).runtimeVersion?.policy).toBe('appVersion');
});

test('android build points at the committed google-services.json for FCM push', () => {
  const file = (app.expo.android as { googleServicesFile?: string }).googleServicesFile;
  expect(file).toBe('./google-services.json');
  const services = require('../../google-services.json') as {
    client: { client_info: { android_client_info: { package_name: string } } }[];
  };
  expect(services.client.map((c) => c.client_info.android_client_info.package_name)).toContain(app.expo.android.package);
});

test('eas preview profile uses the preview channel and environment', () => {
  const preview = eas.build.preview as { channel?: string; environment?: string; env?: Record<string, string> };
  expect(preview.channel).toBe('preview');
  expect(preview.environment).toBe('preview');
  expect(preview.env?.EXPO_PUBLIC_API_URL).toBeUndefined();
});
