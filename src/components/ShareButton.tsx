import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface Props {
  /** Last successfully loaded live query, or null in sample/unloaded state. */
  shareQuery?: string | null;
  /** Resolved location name for live share text, e.g. "Denver, CO". */
  locationName?: string | null;
  /** True when showing saved sample data rather than a live forecast. */
  isDemo?: boolean;
}

function buildShareUrl(shareQuery: string | null, isDemo: boolean): string {
  const base = `${window.location.origin}${window.location.pathname || '/'}`;
  if (!isDemo && shareQuery) {
    return `${base}#q=${encodeURIComponent(shareQuery)}`;
  }
  return base;
}

/**
 * Shares a clean link to the active live forecast using a `#q=` hash fragment
 * (so search terms and coordinates stay out of server logs), or the clean
 * locale root in sample mode. Uses the native share sheet where available and
 * falls back to copying the link — without copying if the user cancels share.
 */
export function ShareButton({
  shareQuery = null,
  locationName = null,
  isDemo = false,
}: Props) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  async function share() {
    const url = buildShareUrl(shareQuery, isDemo);
    const title = document.title || t('appName');
    const text =
      !isDemo && locationName
        ? t('shareTextLive', { location: locationName })
        : t('shareTextGeneric');

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        // Respect explicit cancellation of the native share sheet.
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name?: string }).name === 'AbortError'
        ) {
          return;
        }
        // Other share failures fall through to clipboard copy.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted contexts.
    }
  }

  return (
    <button
      type="button"
      className="share-btn"
      onClick={() => void share()}
      aria-label={t('shareAria')}
    >
      {copied ? (
        <svg
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      ) : null}
      <span>{copied ? t('shareCopied') : t('shareButton')}</span>
    </button>
  );
}
