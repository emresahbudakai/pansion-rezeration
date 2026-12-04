export type Country = { code: string; nameKey: string; timezones: string[] };

export const COUNTRIES: Country[] = [
  { code: 'TR', nameKey: 'countries.TR', timezones: ['Europe/Istanbul'] },
  { code: 'DE', nameKey: 'countries.DE', timezones: ['Europe/Berlin'] },
  { code: 'NL', nameKey: 'countries.NL', timezones: ['Europe/Amsterdam'] },
  { code: 'GB', nameKey: 'countries.GB', timezones: ['Europe/London'] },
  { code: 'FR', nameKey: 'countries.FR', timezones: ['Europe/Paris'] },
  { code: 'AT', nameKey: 'countries.AT', timezones: ['Europe/Vienna'] },
  { code: 'CH', nameKey: 'countries.CH', timezones: ['Europe/Zurich'] },
  { code: 'GR', nameKey: 'countries.GR', timezones: ['Europe/Athens'] },
  { code: 'BG', nameKey: 'countries.BG', timezones: ['Europe/Sofia'] },
  { code: 'CY', nameKey: 'countries.CY', timezones: ['Asia/Nicosia'] },
  { code: 'AZ', nameKey: 'countries.AZ', timezones: ['Asia/Baku'] },
  {
    code: 'US',
    nameKey: 'countries.US',
    timezones: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'],
  },
];

/** The country's only zone; for a multi-zone country the device zone when it belongs to it, else the first. */
export function defaultTimezone(countryCode: string, deviceTz: string): string {
  const zones = (COUNTRIES.find((c) => c.code === countryCode) ?? COUNTRIES[0]).timezones;
  return zones.includes(deviceTz) ? deviceTz : zones[0];
}
