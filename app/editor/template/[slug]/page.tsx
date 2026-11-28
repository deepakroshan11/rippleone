import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Editor from '@/components/editor/Editor';
import { getTemplateDefinition, getTemplateProject } from '@/templates/registry';
import type { Project } from '@/types/project';

interface EditorTemplatePageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variant?: string; v?: string }>;
}

export async function generateMetadata({ params }: EditorTemplatePageProps): Promise<Metadata> {
  const { slug } = await params;
  const template = getTemplateDefinition(slug);
  return {
    title: template ? `${template.name} — Editor · RippleOne` : 'Editor · RippleOne',
  };
}

export default async function EditorTemplatePage({ params, searchParams }: EditorTemplatePageProps) {
  const { slug } = await params;
  const { v } = await searchParams;
  const template = getTemplateDefinition(slug);

  if (!template) {
    notFound();
  }

  // Clone project so user edits don't mutate template definition
  const variant = Math.max(0, Math.min(4, Number(v) || 0));
  const initialProject: Project = variant
    ? getTemplateProject(slug, variant)!
    : JSON.parse(JSON.stringify(template.project));

  return <Editor initialProject={initialProject} />;
}
