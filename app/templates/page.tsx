import type { Metadata } from 'next';
import { SPLASH_LIBRARY } from '@/lib/templates/splash-library';
import { AppShell } from '@/components/shell/AppShell';
import { TemplateGrid } from '@/components/templates/TemplateGrid';

export const metadata: Metadata = {
  title: 'Templates — RippleOne',
  description: 'Animated splash screen templates for every kind of app.',
};

export default function TemplatesPage() {
  return (
    <AppShell>
      <header className="page-head">
        <div>
          <h1 className="page-title">Templates</h1>
          <p className="page-sub">{SPLASH_LIBRARY.length} animated splash screens, each in 5 colourways. Hover to play, click to customise.</p>
        </div>
      </header>
      <TemplateGrid templates={SPLASH_LIBRARY} search />
    </AppShell>
  );
}
