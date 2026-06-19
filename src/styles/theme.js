export const COLORS = {
  light: {
    primary: '#1E40AF',      // Deep Royal Blue (Banking feel)
    primaryLight: '#EFF6FF', // Light blue background
    success: '#059669',      // Payment green (Successful collections)
    successLight: '#ECFDF5', // Light green background
    danger: '#DC2626',       // Overdue red (Alerts)
    dangerLight: '#FEF2F2',  // Light red background
    warning: '#D97706',      // Warning orange (Partial payments)
    warningLight: '#FFFBEB', // Light orange background
    info: '#2563EB',         // Info blue
    infoLight: '#F0F9FF',
    background: '#F1F5F9',   // Cool light grey
    surface: '#FFFFFF',      // White cards/menus
    text: '#0F172A',         // Slate 900
    textMuted: '#64748B',    // Slate 500
    border: '#E2E8F0',       // Slate 200
    divider: '#F1F5F9',
    cardShadow: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 10,
      elevation: 2,
    }
  },
  dark: {
    primary: '#3B82F6',      // Bright blue
    primaryLight: '#1E293B',
    success: '#10B981',      // Emerald green
    successLight: '#064E3B',
    danger: '#EF4444',       // Coral red
    dangerLight: '#7F1D1D',
    warning: '#F59E0B',      // Warm amber
    warningLight: '#78350F',
    info: '#60A5FA',
    infoLight: '#1E293B',
    background: '#0F172A',   // Slate 900 (deep dark mode)
    surface: '#1E293B',      // Slate 800
    text: '#F8FAFC',         // Slate 50
    textMuted: '#94A3B8',    // Slate 400
    border: '#334155',       // Slate 700
    divider: '#1E293B',
    cardShadow: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 4,
    }
  }
};

export const TYPOGRAPHY = {
  h1: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  h2: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  h3: {
    fontSize: 16,
    fontWeight: '600',
  },
  body: {
    fontSize: 14,
    fontWeight: 'normal',
  },
  bodyMedium: {
    fontSize: 14,
    fontWeight: '500',
  },
  caption: {
    fontSize: 12,
    fontWeight: '400',
  },
  amountLarge: {
    fontSize: 28,
    fontWeight: '800',
    fontFamily: 'System',
  },
  amountMedium: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'System',
  }
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
};

export const SHADOWS = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 1.0,
    elevation: 1,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.27,
    shadowRadius: 4.65,
    elevation: 6,
  }
};
