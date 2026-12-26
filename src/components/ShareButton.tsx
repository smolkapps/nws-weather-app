import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

/**
 * Shares the current page URL (which encodes the active locale path and `?q=`).
 * Uses the native share sheet where available, otherwise copies the link.
 */
export function ShareButton() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  async function share() {
    const url = window.location.href;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: document.title, url });
        return;
      } catch {
        // User dismissed the sheet, or sharing failed — fall through to copy.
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
