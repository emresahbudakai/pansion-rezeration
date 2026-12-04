export type StatusStyle = { color: string; icon: string | null };

export type Palette = {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  danger: string;
  onDanger: string;
  border: string;
  status: {
    option: StatusStyle;
    confirmed: StatusStyle;
    checkedIn: StatusStyle;
    checkedOut: StatusStyle;
    attention: StatusStyle;
    unpaid: StatusStyle;
  };
};

// Spec 5.3: opsiyon = çizgili desen + saat; bekleniyor = gri; geldi = yeşil + ✓;
// çıktı = soluk + kesikli kenar; geliş günü geçti = turuncu + ⚠; ödeme alınmadı = kırmızı ₺.
export const light: Palette = {
  background: '#F7F7F5',
  surface: '#FFFFFF',
  text: '#1B1B1B',
  textMuted: '#5F6368',
  primary: '#1A5FCC',
  onPrimary: '#FFFFFF',
  danger: '#C62828',
  onDanger: '#FFFFFF',
  border: '#D9D9D4',
  status: {
    option: { color: '#8A6D3B', icon: 'clock' },
    confirmed: { color: '#6B7280', icon: null },
    checkedIn: { color: '#2E7D32', icon: '✓' },
    checkedOut: { color: '#A0A4A8', icon: null },
    attention: { color: '#E65100', icon: '⚠' },
    unpaid: { color: '#C62828', icon: '₺' },
  },
};

export const dark: Palette = {
  background: '#121212',
  surface: '#1E1E1E',
  text: '#F2F2F2',
  textMuted: '#A8ADB3',
  primary: '#6EA8FF',
  onPrimary: '#0B0B0B',
  danger: '#EF5350',
  onDanger: '#0B0B0B',
  border: '#3A3A3A',
  status: {
    option: { color: '#D9B36A', icon: 'clock' },
    confirmed: { color: '#9AA0A6', icon: null },
    checkedIn: { color: '#66BB6A', icon: '✓' },
    checkedOut: { color: '#6B6F73', icon: null },
    attention: { color: '#FFA040', icon: '⚠' },
    unpaid: { color: '#EF5350', icon: '₺' },
  },
};
