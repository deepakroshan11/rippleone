import type { Metadata } from 'next';
import './globals.css';
import { LAUNCH_SCRIPT } from '@/lib/shell/launch';
import { StatsTracker } from '@/components/shell/StatsTracker';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://rippleone.vercel.app'),
  title: 'RippleOne — The Splash Screen Agent',
  description: 'Describe your app and get an animated splash screen in seconds. Edit it, import from Figma or Canva, and export for Android, iOS and Flutter.',
  keywords: ['RippleOne', 'splash screen', 'launch screen', 'app intro animation', 'Lottie', 'Flutter splash', 'Android 12 splash', 'iOS launch screen'],
  applicationName: 'RippleOne',
  openGraph: {
    title: 'RippleOne — The Splash Screen Agent',
    description: 'Describe your app. Get an animated splash screen in seconds, ready for Android, iOS and Flutter.',
    url: '/',
    siteName: 'RippleOne',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'RippleOne — The Splash Screen Agent',
    description: 'Describe your app. Get an animated splash screen in seconds, ready for Android, iOS and Flutter.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Decides before first paint whether the launch splash plays. It must stay a plain inline script:
            next/script (beforeInteractive) runs it after the first frame, which lets the splash flash on other pages.
            React logs a dev-only notice about this tag on the 404 page; the script has already run from the server HTML. */}
        <script dangerouslySetInnerHTML={{ __html: LAUNCH_SCRIPT }} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* The root layout wraps every route, so this stylesheet loads on all pages (the rule targets the old pages/ router). */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Outfit:wght@300;400;500;600;700;800;900&family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Syne:wght@700;800&family=Space+Grotesk:wght@500;700&family=Playfair+Display:wght@600;700&family=Nunito:wght@700;800;900&family=Bebas+Neue&display=swap"
        />
      </head>
      <body>
        {children}
        <StatsTracker />
      </body>
    </html>
  );
}
