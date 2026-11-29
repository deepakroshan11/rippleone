import type { Metadata } from 'next';
import Link from 'next/link';
import { AppShell } from '@/components/shell/AppShell';

export const metadata: Metadata = {
  title: 'Terms of use — RippleOne',
  description: 'The simple rules for using RippleOne.',
};

const UPDATED = '29 November 2026';

export default function TermsPage() {
  return (
    <AppShell>
      <article className="legal">
        <p className="legal-eyebrow">Last updated {UPDATED}</p>
        <h1>Terms of use</h1>
        <p className="legal-lead">RippleOne is free to use. By using it you agree to these simple rules.</p>

        <h2>What you make is yours</h2>
        <ul>
          <li>You own the splash screens you create and export, and you can use them in your apps, including commercial apps.</li>
          <li>The templates are original designs made for RippleOne. You may use them as the starting point for your own splash screens.</li>
          <li>Only use names, logos, images and designs you have the right to use. You are responsible for what you upload, import or publish.</li>
        </ul>

        <h2>AI results</h2>
        <ul>
          <li>Designs, text and setup advice from the AI can be wrong or incomplete. Check them before you ship your app.</li>
          <li>Pull requests and code suggestions are proposals: review them before you merge or use them.</li>
        </ul>

        <h2>Connected services</h2>
        <ul>
          <li>When you connect GitHub or Figma, their own terms apply to your use of them.</li>
          <li>Use tokens with the least access needed (read-only, single repo) and revoke them when you are done.</li>
        </ul>

        <h2>Fair use</h2>
        <ul>
          <li>Don&apos;t try to break, overload or get around the limits of the service.</li>
          <li>Don&apos;t use RippleOne to make content that is illegal, misleading or that copies someone else&apos;s brand.</li>
        </ul>

        <h2>No guarantees</h2>
        <ul>
          <li>RippleOne is provided as it is, without warranties. Features may change, and the service may sometimes be unavailable.</li>
          <li>To the extent the law allows, we are not liable for losses from using it. Keep your own copies of anything important.</li>
        </ul>

        <h2>Changes</h2>
        <p>If these terms change, the date at the top changes too. See also the <Link href="/privacy">Privacy page</Link>.</p>
      </article>
    </AppShell>
  );
}
