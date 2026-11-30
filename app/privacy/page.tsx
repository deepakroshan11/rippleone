import type { Metadata } from 'next';
import Link from 'next/link';
import { AppShell } from '@/components/shell/AppShell';
import { StatsOptOut } from '@/components/privacy/StatsOptOut';

export const metadata: Metadata = {
  title: 'Privacy — RippleOne',
  description: 'What RippleOne keeps, what it sends to other services, and what it never stores.',
};

const UPDATED = '30 November 2026';

export default function PrivacyPage() {
  return (
    <AppShell>
      <article className="legal">
        <p className="legal-eyebrow">Last updated {UPDATED}</p>
        <h1>Privacy</h1>
        <p className="legal-lead">RippleOne has no accounts. Almost everything you make stays in your own browser, and we never sell or share your data.</p>

        <div className="legal-summary">
          <div><strong>No accounts</strong><span>Nothing to sign up for</span></div>
          <div><strong>Anonymous counts only</strong><span>No ads, no tracking cookies, never sold</span></div>
          <div><strong>Tokens not stored</strong><span>GitHub and Figma tokens are used per request only</span></div>
        </div>

        <h2>Kept in your browser</h2>
        <p>These stay on your device (browser storage). You can delete them any time by clearing this site&apos;s data in your browser.</p>
        <ul>
          <li>Projects you save and your recent prompts.</li>
          <li>A random visitor number, used only to count visits anonymously (see <a href="#visit-counts">Anonymous visit counts</a>).</li>
          <li>A connected GitHub repo&apos;s summary: app name, framework, colours, icon and description.</li>
          <li>Your GitHub or Figma access token, <b>only if you tick &ldquo;Remember on this device&rdquo;</b>.</li>
          <li>Files you import (SVG, PNG, JPG) are read in your browser and are not uploaded.</li>
          <li>Exports (video, Lottie, Flutter, Android and iOS files) are made in your browser.</li>
        </ul>

        <h2>Sent to our server, and passed on</h2>
        <p>Some features need our server. It uses what you send to answer that one request and does not save it.</p>
        <ul>
          <li><b>AI features</b>: your prompt, chat messages, the design you are editing and, if connected, your repo summary (never your token or code) are sent to an AI provider to generate a reply: Google Gemini, with Groq as a backup.</li>
          <li><b>GitHub</b>: your token and the repo you pick are used to call GitHub&apos;s API, list your repos and read a few files (README, app config, colour and theme files, app icon). The token is not stored or logged by us.</li>
          <li><b>Figma</b>: your token and frame link are used to call Figma&apos;s API and download the rendered layers. The token is not stored or logged by us.</li>
        </ul>

        <h2 id="visit-counts">Anonymous visit counts</h2>
        <p>To learn how RippleOne is used and what to improve, we count visits. Only the site&apos;s owner can see these numbers, on a private, password-protected page.</p>
        <ul>
          <li><b>What we count</b>: the pages you open, the features you use (such as making an AI design, saving, importing or exporting, and the export format), your approximate location (city and country, worked out by our host from your network), your device type and browser, and which website sent you here.</li>
          <li><b>How visits are grouped</b>: a random visitor number kept in your browser&apos;s storage (not a cookie). It is not linked to your name, email or IP address.</li>
          <li><b>What we never record</b>: what you type to the AI, your designs and files, your tokens, or your IP address.</li>
          <li><b>How long</b>: daily totals are kept for about 3 months; the list of recent activity keeps only the latest few thousand actions.</li>
          <li><b>Turning it off</b>: we don&apos;t count you if your browser sends Global Privacy Control or Do Not Track, and you can switch it off for this device here:</li>
        </ul>
        <StatsOptOut />

        <h2>Limits and hosting</h2>
        <ul>
          <li>To keep the free AI fair, we count AI requests per internet address for up to an hour, in memory only.</li>
          <li>RippleOne is hosted on Vercel, which may keep standard request logs (such as IP address, time and page) under its own privacy policy.</li>
          <li>Visit counts are stored with Upstash, our database provider.</li>
        </ul>

        <h2>Your control</h2>
        <ul>
          <li>Disconnect a repo from the GitHub panel, or clear this site&apos;s data to remove everything stored in your browser.</li>
          <li>Revoke a token any time in GitHub (Settings → Developer settings) or Figma (Settings → Security). We recommend read-only tokens for a single repo.</li>
          <li>Other services follow their own policies: GitHub, Figma, Google, Groq, Vercel and Upstash.</li>
        </ul>

        <h2>Changes</h2>
        <p>If this page changes, the date at the top changes too. See also the <Link href="/terms">Terms of use</Link>.</p>
      </article>
    </AppShell>
  );
}
