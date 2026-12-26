import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { KalshiTempCard } from '../KalshiTempCard';
import { findKalshiTempMarket } from '../../lib/kalshi';

describe('<KalshiTempCard />', () => {
  const market = findKalshiTempMarket('Denver', 'CO')!;

  it('renders the market name, ticker, Weather Company settlement station, and link to Kalshi', () => {
    render(
      <KalshiTempCard
        market={market}
        forecastHigh={{ temperatureF: 91, periodName: 'Today' }}
      />,
    );
    expect(
      screen.getByRole('heading', {
        name: /Denver temperature market on Kalshi/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/KXHIGHDEN/)).toBeInTheDocument();
    expect(screen.getByText(/CLIDEN/)).toBeInTheDocument();
    expect(screen.getByText(/weather\.com\/kalshi/i)).toBeInTheDocument();

    const link = screen.getByRole('link', {
      name: /View the Denver temperature market on Kalshi/i,
    });
    expect(link).toHaveAttribute('href', market.url);
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('shows the NWS comparison high with accurate period name and no fabricated bucket ladder', () => {
    const { container } = render(
      <KalshiTempCard
        market={market}
        forecastHigh={{ temperatureF: 91, periodName: 'Saturday' }}
      />,
    );
    expect(container.querySelectorAll('.bucket').length).toBe(0);
    expect(screen.getByText(/Saturday/)).toBeInTheDocument();
    const tempEl = container.querySelector('.kalshi-temp');
    expect(tempEl?.textContent).toBe('91°F');
    expect(tempEl).toHaveAttribute('dir', 'ltr');
  });

  it('omits the comparison line when no forecast high is known', () => {
    const { container } = render(
      <KalshiTempCard market={market} forecastHigh={null} />,
    );
    expect(container.querySelector('.kalshi-temp')).toBeNull();
    expect(screen.getByRole('link')).toBeInTheDocument();
  });
});
