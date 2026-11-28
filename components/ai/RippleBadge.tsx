/** "Ripple AI" status pill: rings ripple outward like water while the AI is online; still and grey when offline. */
export function RippleBadge({ online, small = false }: { online: boolean | null; small?: boolean }) {
  const label = online === null ? 'Connecting…' : online ? 'Ripple AI' : 'Offline mode';
  return (
    <span
      className={`rbadge${online ? ' on' : ''}${small ? ' sm' : ''}`}
      title={online === null ? 'Checking the AI…' : online ? 'AI is online' : 'AI is offline: using the built-in designer'}
    >
      <span className="rbadge-icon" aria-hidden>
        <i /><i /><i />
        <b />
      </span>
      <span className="rbadge-text">{label}</span>
    </span>
  );
}
