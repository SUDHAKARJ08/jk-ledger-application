export const COLORS = {
  light: {
    primary: '#3121B6',      // Indigo/Purple from screenshot
    primaryLight: '#E8E6FC', // Light indigo background
    success: '#059669',      
    successLight: '#ECFDF5', 
    danger: '#DC2626',       
    dangerLight: '#FEF2F2',  
    warning: '#D97706',      
    warningLight: '#FFFBEB', 
    info: '#3B82F6',         
    infoLight: '#EFF6FF',
    background: '#F5F5F7',   // Very light grey background
    surface: '#FFFFFF',      // White cards
    text: '#111111',         // High contrast black
    textMuted: '#8E8E93',    // Light grey text
    border: '#E5E5EA',       // iOS style subtle border
    divider: '#F5F5F7',
    cardShadow: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.05,
      shadowRadius: 16,
      elevation: 3,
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
