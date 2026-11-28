import type { Metadata } from 'next';
import { AppShell } from '@/components/shell/AppShell';
import { ProjectsView } from '@/components/projects/ProjectsView';

export const metadata: Metadata = {
  title: 'Projects — RippleOne',
  description: 'Your saved splash screens.',
};

export default function DashboardPage() {
  return (
    <AppShell>
      <ProjectsView />
    </AppShell>
  );
}
