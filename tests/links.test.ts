import { describe, expect, it } from 'vitest';
import { effectivePreferredProvider } from '../src/lib/links';

describe('effectivePreferredProvider', () => {
  it('returns the preferred provider when it is still turned on', () => {
    expect(effectivePreferredProvider(['spotify', 'apple-music'], 'spotify')).toBe('spotify');
  });

  it('falls back to asking every time once the preferred service is turned off', () => {
    expect(effectivePreferredProvider(['apple-music'], 'spotify')).toBeNull();
  });

  it('treats no preference and an empty enabled list as asking every time', () => {
    expect(effectivePreferredProvider(['spotify'], null)).toBeNull();
    expect(effectivePreferredProvider(['spotify'], undefined)).toBeNull();
    expect(effectivePreferredProvider([], 'spotify')).toBeNull();
  });
});
