/**
 * Centralized colour palette from AFS design guidelines.
 * All hex codes match the user-specified table colour matrix exactly.
 */

export const COLORS = {
  // Brand
  primary: '#2E7D32', // forest green
  primaryDark: '#1B5E20',
  primaryFg: '#FFFFFF',
  accent: '#4A148C',
  background: '#FFFFFF',
  surface: '#F8FAFC',
  surfaceCard: '#FFFFFF',
  border: '#E2E8F0',
  borderDark: '#CBD5E1',
  text: '#0F172A',
  textMuted: '#475569',
  textInverse: '#FFFFFF',
  danger: '#DC2626',
  warning: '#E65100',
  success: '#16A34A',

  // Table — column headers
  headerLpdBg: '#1F3864',
  headerLpdText: '#FFFFFF',
  headerOpeningBg: '#1565C0',
  headerOpeningText: '#FFFFFF',
  headerClosingBg: '#4A148C',
  headerClosingText: '#FFFFFF',

  // Farm header
  farmHeaderBg: '#2E7D32',
  farmHeaderText: '#FFFFFF',

  // Alternating data rows
  rowAlt1: '#F1F8E9',
  rowAlt2: '#DCEDC8',

  // Opening / Closing cells
  cellOpeningBg: '#E3F2FD',
  cellOpeningText: '#1565C0',
  cellClosingBg: '#EDE7F6',
  cellClosingText: '#4A148C',
  cellClosingChangedBg: '#FFF9C4',
  cellClosingChangedText: '#E65100',

  // Totals
  farmTotalBg: '#37474F',
  farmTotalText: '#FFFFFF',
  farmTotalOpeningBg: '#1565C0',
  farmTotalClosingBg: '#4A148C',
  grandTotalBg: '#1A237E',
  grandTotalText: '#FFFFFF',
  grandTotalOpeningBg: '#0D47A1',
  grandTotalClosingBg: '#311B92',

  // Sub-rows
  subRbnBg: '#F3E5F5',
  subRbnText: '#6A1B9A',
  subSoftBg: '#FFF8E1',
  subSoftText: '#E65100',

  // Stat cards
  statOpening: '#1565C0',
  statClosing: '#4A148C',
  statLoads: '#2E7D32',
};

export const KNOWN_FARMS = [
  'GHV',
  'C/Select',
  'Olympus',
  'Nordhoek',
  'Colo Fresh',
  'Groenkloof',
  'Select',
  'GHS',
  'AM Fresh',
  'Citrus Select',
];

export const PRODUCTS = ['Oranges', 'Lemons', 'Nartjies', 'Other'];
