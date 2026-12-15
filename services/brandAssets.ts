export const BRAND_ASSETS = {
  logoLight: '/assets/aistudio/chronoflow_logo_principal.fondclaire_bd54e34a.png',
  logoDark: '/assets/aistudio/chronoflow_logo_principal.fondsombre_d3a9c54a.png',
  appIcon: '/assets/aistudio/chronoflow_icone_application_d4eda55f.png',
  pwaIcon192: '/icon-192x192.png',
  pwaIcon512: '/icon-512x512.png',
  pwaMaskable512: '/pwa-maskable-512x512.png',
  appleTouchIcon: '/apple-touch-icon.png',
  favicon32: '/favicon-32x32.png',
} as const;

export const BRAND_COLORS = {
  darkBackground: '#031B50',
  darkSurface: '#08265F',
  darkSecondary: '#0D306F',
  lightBackground: '#FFFFFF',
  lightSecondary: '#F3F6FB',
  cyanAccent: '#08D3EF',
  navyPrimary: '#0B49AD',
} as const;

export type BrandContext =
  | 'header'
  | 'nav'
  | 'auth'
  | 'onboarding'
  | 'loading'
  | 'info'
  | 'favicon'
  | 'pwa'
  | 'install-prompt'
  | 'homescreen';

export function getBrandLogoForTheme(theme: string): string {
  return theme === 'dark' ? BRAND_ASSETS.logoDark : BRAND_ASSETS.logoLight;
}

export function getBrandAssetForContext(
  context: BrandContext,
  theme: string
): string {
  switch (context) {
    case 'favicon':
    case 'pwa':
    case 'install-prompt':
    case 'homescreen':
      return BRAND_ASSETS.appIcon;
    case 'header':
    case 'nav':
    case 'auth':
    case 'onboarding':
    case 'loading':
    case 'info':
    default:
      return getBrandLogoForTheme(theme);
  }
}
