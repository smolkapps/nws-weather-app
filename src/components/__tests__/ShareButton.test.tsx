import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShareButton } from '../ShareButton';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('<ShareButton />', () => {
  it('copies a clean #q= hash link when the native share sheet is unavailable', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', {
      ...navigator,
      share: undefined,
      clipboard: { writeText },
    });

    render(
      <ShareButton
        shareQuery="Denver, CO"
        locationName="Denver, CO"
        isDemo={false}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: /share a link to this forecast/i }),
    );

    const expected = `${window.location.origin}/#q=Denver%2C%20CO`;
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expected));
    expect(await screen.findByText(/link copied/i)).toBeInTheDocument();
  });

  it('prefers the native share sheet with live description and #q= URL', async () => {
    const share = vi.fn(async () => {});
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', {
      ...navigator,
      share,
      clipboard: { writeText },
    });

    render(
      <ShareButton
        shareQuery="Seattle, WA"
        locationName="Seattle, WA"
        isDemo={false}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: /share a link to this forecast/i }),
    );

    await waitFor(() =>
      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({
          url: `${window.location.origin}/#q=Seattle%2C%20WA`,
          text: expect.stringMatching(/Seattle, WA/),
        }),
      ),
    );
    expect(writeText).not.toHaveBeenCalled();
  });

  it('shares the clean root URL with generic non-live text in sample mode', async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal('navigator', {
      ...navigator,
      share,
      clipboard: { writeText: vi.fn() },
    });

    render(
      <ShareButton
        shareQuery="New York, NY"
        locationName="New York, NY"
        isDemo={true}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: /share a link to this forecast/i }),
    );

    await waitFor(() =>
      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({
          url: `${window.location.origin}/`,
          text: expect.not.stringMatching(/live/i),
        }),
      ),
    );
  });

  it('does not fall back to clipboard copy when the user cancels the native share sheet (AbortError)', async () => {
    const abortErr = new DOMException('Share canceled', 'AbortError');
    const share = vi.fn(async () => {
      throw abortErr;
    });
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', {
      ...navigator,
      share,
      clipboard: { writeText },
    });

    render(
      <ShareButton
        shareQuery="Denver, CO"
        locationName="Denver, CO"
        isDemo={false}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: /share a link to this forecast/i }),
    );

    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByText(/link copied/i)).not.toBeInTheDocument();
  });
});
