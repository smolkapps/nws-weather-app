import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildNominatimUrl,
  buildZippopotamUrl,
  clearGeocodeCache,
  geocode,
  GeocodeServiceError,
  lookupBuiltinPlace,
  parseLatLon,
  parseNominatimResponse,
  parseZipCode,
  parseZippopotamResponse,
} from '../geocode';

afterEach(() => {
  clearGeocodeCache();
  vi.restoreAllMocks();
});

describe('parseLatLon', () => {
  it('parses a valid lat,lon pair', () => {
    expect(parseLatLon('40.7128, -74.006')).toEqual({
      lat: 40.7128,
      lon: -74.006,
      label: '40.7128, -74.006',
    });
    expect(parseLatLon('38.5816,-121.4944')).toEqual({
      lat: 38.5816,
      lon: -121.4944,
      label: '38.5816, -121.4944',
    });
  });

  it('rejects non-coordinate strings', () => {
    expect(parseLatLon('Sacramento, CA')).toBeNull();
    expect(parseLatLon('90210')).toBeNull();
    expect(parseLatLon('')).toBeNull();
  });

  it('rejects out-of-range coordinates', () => {
    expect(parseLatLon('200, 50')).toBeNull();
    expect(parseLatLon('45, 999')).toBeNull();
  });
});

describe('parseZipCode', () => {
  it('extracts 5-digit ZIP codes and ZIP+4 prefixes', () => {
    expect(parseZipCode('10001')).toBe('10001');
    expect(parseZipCode(' 00901-1234 ')).toBe('00901');
  });

  it('rejects non-ZIP queries', () => {
    expect(parseZipCode('1000')).toBeNull();
    expect(parseZipCode('100011')).toBeNull();
    expect(parseZipCode('Denver, CO')).toBeNull();
  });
});

describe('lookupBuiltinPlace', () => {
  it('resolves preset major U.S. and Puerto Rico cities case-insensitively', () => {
    expect(lookupBuiltinPlace('  NEW YORK,   NY ')).toEqual({
      lat: 40.7128,
      lon: -74.006,
      label: 'New York, NY',
    });
    expect(lookupBuiltinPlace('Denver, CO')?.label).toBe('Denver, CO');
    expect(lookupBuiltinPlace('Philly')?.label).toBe('Philadelphia, PA');
    expect(lookupBuiltinPlace('San Juan, PR')).toEqual({
      lat: 18.4655,
      lon: -66.1057,
      label: 'San Juan, PR',
    });
    expect(lookupBuiltinPlace('Saipan')?.label).toBe('Saipan, MP');
    expect(lookupBuiltinPlace('Hagåtña, Guam')?.label).toBe('Hagåtña, GU');
    expect(lookupBuiltinPlace('Charlotte Amalie, VI')?.label).toBe(
      'Charlotte Amalie, VI',
    );
  });

  it('returns null for non-preset cities', () => {
    expect(lookupBuiltinPlace('Seattle, WA')).toBeNull();
  });
});

describe('buildZippopotamUrl & parseZippopotamResponse', () => {
  it('builds the US ZIP endpoint', () => {
    expect(buildZippopotamUrl('10001')).toBe('https://api.zippopotam.us/us/10001');
  });

  it('parses the first place entry', () => {
    expect(
      parseZippopotamResponse({
        'post code': '10001',
        places: [
          {
            'place name': 'New York',
            'state abbreviation': 'NY',
            latitude: '40.7484',
            longitude: '-73.9967',
          },
        ],
      }),
    ).toEqual({
      lat: 40.7484,
      lon: -73.9967,
      label: 'New York, NY',
    });
  });

  it('returns null for missing or blank coordinates', () => {
    expect(parseZippopotamResponse({})).toBeNull();
    expect(
      parseZippopotamResponse({
        places: [{ latitude: '', longitude: '-73.9967' }],
      }),
    ).toBeNull();
  });
});

describe('buildNominatimUrl & parseNominatimResponse', () => {
  it('restricts non-digit place searches to U.S. settlements', () => {
    const url = buildNominatimUrl('Seattle, WA');
    expect(url).toContain('nominatim.openstreetmap.org/search');
    expect(url).toContain('countrycodes=us%2Cpr%2Cvi%2Cgu%2Cas%2Cmp');
    expect(url).toContain('q=Seattle%2C+WA');
    expect(url).toContain('featureType=settlement');
  });

  it('keeps street address queries with digits unfiltered by featureType', () => {
    const url = buildNominatimUrl('1600 Pennsylvania Ave NW, Washington, DC');
    expect(url).toContain('countrycodes=us%2Cpr%2Cvi%2Cgu%2Cas%2Cmp');
    expect(url).not.toContain('featureType=');
  });

  it('supports postalCode fallback searches without featureType', () => {
    const url = buildNominatimUrl('00901', { postalCode: '00901' });
    expect(url).toContain('postalcode=00901');
    expect(url).not.toContain('&q=');
    expect(url).not.toContain('featureType=');
  });

  it('rejects loose sub-locality partial matches for bare foreign city names (e.g. Tokyo -> Little Tokyo)', () => {
    const littleTokyo = [
      {
        lat: '34.0505',
        lon: '-118.2395',
        name: 'Little Tokyo',
        addresstype: 'quarter',
        display_name: 'Little Tokyo, Downtown, Los Angeles, CA',
      },
    ];
    expect(parseNominatimResponse(littleTokyo, 'Tokyo')).toBeNull();
    expect(parseNominatimResponse(littleTokyo, 'Little Tokyo')?.lat).toBe(34.0505);
    expect(
      parseNominatimResponse(littleTokyo, 'Little Tokyo, Los Angeles')?.lat,
    ).toBe(34.0505);
  });

  it('accepts exact borough/suburb matches like Brooklyn', () => {
    const brooklyn = [
      {
        lat: '40.6526',
        lon: '-73.9497',
        name: 'Brooklyn',
        addresstype: 'suburb',
        display_name: 'Brooklyn, Kings County, New York, United States',
      },
    ];
    expect(parseNominatimResponse(brooklyn, 'Brooklyn')?.lat).toBe(40.6526);
  });

  it('returns the first entry with valid coordinates', () => {
    expect(
      parseNominatimResponse([
        { lat: '', lon: '', display_name: 'Bad' },
        {
          lat: '47.6038321',
          lon: '-122.330062',
          display_name: 'Seattle, King County, Washington, United States',
        },
      ]),
    ).toEqual({
      lat: 47.6038321,
      lon: -122.330062,
      label: 'Seattle, King County, Washington, United States',
    });
  });

  it('returns null when empty', () => {
    expect(parseNominatimResponse([])).toBeNull();
  });
});

describe('geocode', () => {
  it('short-circuits a lat,lon query without any fetch', async () => {
    const fetchSpy = vi.fn();
    const r = await geocode('40.7128,-74.006', fetchSpy);
    expect(r).toEqual({
      lat: 40.7128,
      lon: -74.006,
      label: '40.7128, -74.006',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('short-circuits built-in major cities without any fetch', async () => {
    const fetchSpy = vi.fn();
    const r = await geocode('San Juan, PR', fetchSpy);
    expect(r).toEqual({
      lat: 18.4655,
      lon: -66.1057,
      label: 'San Juan, PR',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('resolves a 5-digit U.S. ZIP code via Zippopotam.us', async () => {
    const stub = vi.fn(async (url: string) => {
      expect(url).toBe('https://api.zippopotam.us/us/90210');
      return new Response(
        JSON.stringify({
          'post code': '90210',
          places: [
            {
              'place name': 'Beverly Hills',
              'state abbreviation': 'CA',
              latitude: '34.0901',
              longitude: '-118.4065',
            },
          ],
        }),
        { status: 200 },
      );
    });
    const r = await geocode('90210', stub);
    expect(stub).toHaveBeenCalledOnce();
    expect(r).toEqual({
      lat: 34.0901,
      lon: -118.4065,
      label: 'Beverly Hills, CA',
    });
  });

  it('falls back to Nominatim postalcode search when Zippopotam returns 404 (e.g. Puerto Rico)', async () => {
    const stub = vi.fn(async (url: string) => {
      if (url.includes('api.zippopotam.us')) {
        return new Response('{}', { status: 404, statusText: 'Not Found' });
      }
      expect(url).toContain('nominatim.openstreetmap.org');
      expect(url).toContain('postalcode=00901');
      return new Response(
        JSON.stringify([
          {
            lat: '18.4655',
            lon: '-66.1057',
            display_name: '00901, San Juan, Puerto Rico, United States',
          },
        ]),
        { status: 200 },
      );
    });
    const r = await geocode('00901', stub);
    expect(stub).toHaveBeenCalledTimes(2);
    expect(r?.lat).toBe(18.4655);
    expect(r?.lon).toBe(-66.1057);
  });

  it('surfaces Zippopotam outage error when Nominatim postal fallback returns empty', async () => {
    const stub = vi.fn(async (url: string) => {
      if (url.includes('api.zippopotam.us')) {
        return new Response('down', { status: 503, statusText: 'Service Unavailable' });
      }
      return new Response('[]', { status: 200 });
    });
    await expect(geocode('10001', stub)).rejects.toBeInstanceOf(
      GeocodeServiceError,
    );
  });

  it('uses OpenStreetMap Nominatim for non-preset U.S. places', async () => {
    const stub = vi.fn(async (url: string) => {
      expect(url).toContain('nominatim.openstreetmap.org/search');
      return new Response(
        JSON.stringify([
          {
            lat: '47.6038',
            lon: '-122.3301',
            display_name: 'Seattle, WA',
          },
        ]),
        { status: 200 },
      );
    });
    const r = await geocode('Seattle, WA', stub);
    expect(stub).toHaveBeenCalledOnce();
    expect(r?.lat).toBe(47.6038);
    expect(r?.lon).toBe(-122.3301);
  });

  it('returns null for foreign city queries and sends featureType=settlement', async () => {
    const foreignQueries = [
      'Toronto, Canada',
      'Montreal, Canada',
      'Tokyo, Japan',
      'Mexico City',
      'Moscow, Russia',
      'Cancun, Mexico',
      'London, UK',
    ];
    for (const q of foreignQueries) {
      const stub = vi.fn(async (url: string) => {
        expect(url).toContain('featureType=settlement');
        return new Response('[]', { status: 200 });
      });
      expect(await geocode(q, stub), q).toBeNull();
    }

    const tokyoStub = vi.fn(async (url: string) => {
      expect(url).toContain('featureType=settlement');
      return new Response(
        JSON.stringify([
          {
            lat: '34.0505',
            lon: '-118.2395',
            name: 'Little Tokyo',
            addresstype: 'quarter',
            display_name: 'Little Tokyo, Los Angeles, CA',
          },
        ]),
        { status: 200 },
      );
    });
    expect(await geocode('Tokyo', tokyoStub)).toBeNull();
  });

  it('throws GeocodeServiceError on a geocoder HTTP error', async () => {
    const stub = vi.fn(
      async () => new Response('nope', { status: 500, statusText: 'Server Error' }),
    );
    await expect(geocode('Nowhere, ZZ', stub)).rejects.toBeInstanceOf(
      GeocodeServiceError,
    );
  });
});
