import type { Metadata } from 'next';
import './globals.css';
import { LAUNCH_SCRIPT } from '@/lib/shell/launch';

export const metadata: Metadata = {
  title: 'RippleOne — Mobile App Splash Screen & Launch Motion Studio',
  description: 'Visual studio for creating authentic animated mobile app launch screens, branded splash progressions, and kinetic logo reveals. Powered by AI.',
  keywords: ['RippleOne', 'mobile splash screen', 'app intro', 'animated logo', 'launch reveal', 'motion design'],
  authors: [{ name: 'RippleOne' }],
  openGraph: {
    title: 'RippleOne',
    description: 'Design authentic mobile app splash screens and launch animations with AI',
    type: 'website',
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
        {/* Decides before first paint whether the launch splash plays (first home visit per tab only). */}
        <script dangerouslySetInnerHTML={{ __html: LAUNCH_SCRIPT }} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Outfit:wght@300;400;500;600;700;800;900&family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Syne:wght@700;800&family=Space+Grotesk:wght@500;700&family=Playfair+Display:wght@600;700&family=Nunito:wght@700;800;900&family=Bebas+Neue&display=swap"
        />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
