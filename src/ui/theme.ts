/** Sound Traffic System palette. Compatibility aliases keep older surfaces stable. */
export const colors = {
  ink: '#171717',
  paper: '#FAFAF5',
  cream: '#FFD43B',
  yellow: '#FFD43B',
  yellowSoft: '#FFF1B2',
  blue: '#285DA8',
  orange: '#F59E38',
  green: '#26734D',
  red: '#C73E38',
  asphalt: '#666761',
  gold: '#8A6500',
  goldDeep: '#6B4B00',
  goldSoft: '#FFF1B2',
  muted: '#666761',
  rule: '#C9C6B8',
  danger: '#A4211C',
  draft: '#7A4F00',
  draftBg: '#FFF4D6',
};

/**
 * Semantic Sound Traffic System 2.0 aliases.
 *
 * Keep the original palette above as the compatibility layer for existing
 * screens. New music-shaped UI should consume these roles so a future palette
 * adjustment does not rewrite component intent.
 */
export const semanticColors = {
  surface: {
    brand: colors.yellow,
    paper: colors.paper,
    raised: '#FFFFFF',
    player: '#141414',
    playerRaised: '#222222',
    inactive: '#E2DFD4',
  },
  text: {
    primary: colors.ink,
    secondary: colors.muted,
    inverse: colors.paper,
    onBrand: colors.ink,
    playerMuted: '#B8B8B1',
  },
  action: {
    primary: colors.yellow,
    primaryText: colors.ink,
    inverse: colors.ink,
    inverseText: colors.paper,
    focus: colors.blue,
    disabled: '#8C8C86',
  },
  status: {
    info: colors.blue,
    success: colors.green,
    warning: colors.orange,
    danger: colors.danger,
    restricted: colors.red,
  },
  border: {
    strong: colors.ink,
    subtle: colors.rule,
    inverse: colors.paper,
  },
} as const;

export const stages = {
  briefing: { background: colors.yellow, foreground: colors.ink, contrast: colors.ink },
  listen: { background: colors.blue, foreground: colors.paper, contrast: colors.paper },
  notice: { background: colors.orange, foreground: colors.ink, contrast: colors.ink },
  talk: { background: colors.green, foreground: colors.paper, contrast: colors.paper },
  crate: { background: colors.red, foreground: colors.paper, contrast: colors.paper },
} as const;

export type Stage = keyof typeof stages;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };

export const type = {
  kicker: { fontSize: 12, fontWeight: '800' as const, letterSpacing: 1.6, textTransform: 'uppercase' as const },
  display: { fontSize: 40, lineHeight: 40, fontWeight: '900' as const, letterSpacing: -1, textTransform: 'uppercase' as const },
  h1: { fontSize: 28, lineHeight: 30, fontWeight: '900' as const, textTransform: 'uppercase' as const },
  h2: { fontSize: 18, fontWeight: '800' as const },
  body: { fontSize: 16, lineHeight: 24 },
  small: { fontSize: 13, lineHeight: 18 },
};

export const geometry = {
  border: 2,
  borderHeavy: 3,
  radius: 8,
  radiusSmall: 4,
  maxContent: 640,
};

export const musicGeometry = {
  screenPadding: 16,
  sectionSpacing: 24,
  cardGap: 12,
  radius: 12,
  artwork: 64,
  miniPlayerMinHeight: 72,
} as const;

/** Minimum touch target (iOS HIG / Material). */
export const TOUCH = 48;
