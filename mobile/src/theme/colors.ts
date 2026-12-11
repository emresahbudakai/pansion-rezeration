// fill/onFill: bar, avatar and chip background with the text on it; color/icon: standalone tint and symbol.
export type StatusStyle = { color: string; icon: string | null; fill: string; onFill: string };

export type Palette = {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  onPrimarySoft: string;
  /** A quiet fill behind text in the attention colour. */
  attentionSoft: string;
  danger: string;
  onDanger: string;
  border: string;
  shadow: string;
  overlay: string;
  /** The calendar table. cells: plain, in a shaded row or column, where the two cross; heads: the dates, in turn;
   *  group: the band with a kat's name. */
  table: { cells: readonly [string, string, string]; heads: readonly [string, string]; group: string; line: string };
  status: {
    option: StatusStyle;
    confirmed: StatusStyle;
    checkedIn: StatusStyle;
    checkedOut: StatusStyle;
    attention: StatusStyle;
    unpaid: StatusStyle;
  };
};

// Spec 5.3: opsiyon = sarı + kesikli kenar; bekleniyor = açık yeşil; geldi = yeşil + ✓;
// çıktı = soluk + ince kenar; geliş günü geçti = turuncu + ⚠; ödeme alınmadı = kırmızı ₺.
export const light: Palette = {
  background: '#F4F6F3',
  surface: '#FFFFFF',
  surfaceAlt: '#E3E8E4',
  text: '#16251E',
  textMuted: '#5E6D65',
  primary: '#1F6B4A',
  onPrimary: '#FFFFFF',
  primarySoft: '#DCEFE5',
  onPrimarySoft: '#1F6B4A',
  attentionSoft: '#F7E1DA',
  danger: '#C62828',
  onDanger: '#FFFFFF',
  border: '#E3E8E4',
  shadow: 'rgba(22,37,30,0.10)',
  overlay: 'rgba(15,20,25,0.45)',
  table: { cells: ['#FFFFFF', '#F2F6F3', '#E5EDE8'], heads: ['#E6EDE9', '#D9E4DD'], group: '#CADBD1', line: '#DDE4DF' },
  status: {
    option: { color: '#8A5A12', icon: 'clock', fill: '#F6EBD7', onFill: '#7A4E0E' },
    confirmed: { color: '#4B5563', icon: null, fill: '#CFE6DA', onFill: '#17462F' },
    checkedIn: { color: '#1F6B4A', icon: '✓', fill: '#2E7D52', onFill: '#FFFFFF' },
    checkedOut: { color: '#6B7280', icon: null, fill: '#E5E7EB', onFill: '#4B5563' },
    attention: { color: '#B23A1E', icon: '⚠', fill: '#B23A1E', onFill: '#FFFFFF' },
    unpaid: { color: '#C62828', icon: '₺', fill: '#C62828', onFill: '#FFFFFF' },
  },
};

export const dark: Palette = {
  background: '#0F1419',
  surface: '#1A2129',
  surfaceAlt: '#2A333D',
  text: '#F3F4F6',
  textMuted: '#8B95A1',
  primary: '#E8C27A',
  onPrimary: '#0F1419',
  primarySoft: '#33280F',
  onPrimarySoft: '#E8C27A',
  attentionSoft: '#4A2B22',
  danger: '#EF5350',
  onDanger: '#0F1419',
  border: '#252E38',
  shadow: 'transparent',
  overlay: 'rgba(0,0,0,0.6)',
  table: { cells: ['#151C23', '#1C252E', '#24303B'], heads: ['#222C37', '#2C3946'], group: '#364655', line: '#2A343F' },
  status: {
    option: { color: '#E8C27A', icon: 'clock', fill: '#3A2E16', onFill: '#E8C27A' },
    confirmed: { color: '#AEB7C2', icon: null, fill: '#24443A', onFill: '#BFEBD8' },
    checkedIn: { color: '#5FD3A4', icon: '✓', fill: '#2F8F67', onFill: '#0F1419' },
    checkedOut: { color: '#8B95A1', icon: null, fill: '#252E38', onFill: '#AEB7C2' },
    attention: { color: '#FF8A7A', icon: '⚠', fill: '#D9772E', onFill: '#0F1419' },
    unpaid: { color: '#EF5350', icon: '₺', fill: '#EF5350', onFill: '#0F1419' },
  },
};
