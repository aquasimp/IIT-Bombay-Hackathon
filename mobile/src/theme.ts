import { Platform } from 'react-native';

export const COLORS = {
  bg: '#000000',
  surface: '#09090B',
  surfaceMuted: '#111114',
  border: '#27272A',
  borderStrong: '#3F3F46',
  textPrimary: '#FFFFFF',
  textSecondary: '#D4D4D8',
  textMuted: '#A1A1AA',
  textDim: '#71717A',
  redBg: '#2A0A0A',
  redBorder: '#B91C1C',
  redText: '#FECACA',
  redAccent: '#EF4444',
  amberBg: '#271A06',
  amberBorder: '#D97706',
  amberText: '#FDE68A',
  amberAccent: '#F59E0B',
  greenBg: '#052E16',
  greenBorder: '#15803D',
  greenText: '#BBF7D0',
  greenAccent: '#34D399',
  whiteBtnBg: '#FFFFFF',
  whiteBtnText: '#000000',
} as const;

export const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});
