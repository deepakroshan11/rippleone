import type { Metadata } from 'next';
import { AgentHome } from '@/components/home/AgentHome';
import { LaunchSplash } from '@/components/shell/LaunchSplash';
import { SPLASH_LIBRARY } from '@/lib/templates/splash-library';

export const metadata: Metadata = {
  title: 'RippleOne — The Splash Screen Agent',
  description: 'Describe your app and get an animated, production-ready mobile splash screen.',
};

export default function HomePage() {
  // Specs only (small payload); cards build previews and colour variants in the browser.
  return (
    <>
      <LaunchSplash />
      <AgentHome templates={SPLASH_LIBRARY} />
    </>
  );
}
