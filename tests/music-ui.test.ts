import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MUSIC_STATE_COPY,
  MUSIC_UI_STATES,
  PLAYBACK_CONTROL_IDS,
  PLAYBACK_PRESENTATION_COPY,
  PLAYBACK_PRESENTATION_STATES,
  TRACK_AVAILABILITIES,
  TRACK_AVAILABILITY_COPY,
  buildTrackAccessibilityLabel,
  isMusicUiGalleryEnabled,
} from '../src/ui/music/model';
import { TOUCH, musicGeometry, semanticColors } from '../src/ui/theme';

function relativeLuminance(hex: string) {
  const channels = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) => channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(foreground: string, background: string) {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Sound Traffic System 2.0 semantic tokens', () => {
  it.each([
    ['primary on paper', semanticColors.text.primary, semanticColors.surface.paper],
    ['primary on brand', semanticColors.text.onBrand, semanticColors.surface.brand],
    ['inverse on player', semanticColors.text.inverse, semanticColors.surface.player],
    ['muted on player', semanticColors.text.playerMuted, semanticColors.surface.player],
    ['secondary on paper', semanticColors.text.secondary, semanticColors.surface.paper],
    ['restricted on paper', semanticColors.status.restricted, semanticColors.surface.paper],
    ['success on paper', semanticColors.status.success, semanticColors.surface.paper],
    ['danger on paper', semanticColors.status.danger, semanticColors.surface.paper],
  ])('%s meets 4.5:1 normal-text contrast', (_name, foreground, background) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps mobile targets and layout geometry at or above the contract floor', () => {
    expect(TOUCH).toBeGreaterThanOrEqual(44);
    expect(musicGeometry.screenPadding).toBe(16);
    expect(musicGeometry.sectionSpacing).toBe(24);
    expect(musicGeometry.cardGap).toBe(12);
  });
});

describe('music presentation state contracts', () => {
  it('defines copy for every non-default system state', () => {
    expect(Object.keys(MUSIC_STATE_COPY).sort()).toEqual(
      MUSIC_UI_STATES.filter((state) => state !== 'default').sort(),
    );
    for (const state of Object.values(MUSIC_STATE_COPY)) {
      expect(state.title.length).toBeGreaterThan(0);
      expect(state.message.length).toBeGreaterThan(0);
    }
  });

  it('defines an honest label, hint, and capability for every track availability', () => {
    expect(Object.keys(TRACK_AVAILABILITY_COPY).sort()).toEqual([...TRACK_AVAILABILITIES].sort());
    expect(TRACK_AVAILABILITY_COPY.unavailable.actionable).toBe(false);
    expect(TRACK_AVAILABILITY_COPY['no-provider'].actionable).toBe(false);
    expect(TRACK_AVAILABILITY_COPY['preview-required'].label).toMatch(/preview/i);
    expect(TRACK_AVAILABILITY_COPY.explicit.label).toMatch(/explicit/i);
  });

  it('builds a spoken track label with artist, metadata, and safety state', () => {
    expect(buildTrackAccessibilityLabel({
      title: 'Fixture Song',
      artist: 'Fixture Artist',
      metadata: 'Live recording',
      availability: 'preview-required',
    })).toBe('Fixture Song. by Fixture Artist. Live recording. Parent preview required');
  });

  it('keeps observed, external, and mock playback language distinct', () => {
    expect(Object.keys(PLAYBACK_PRESENTATION_COPY).sort()).toEqual([...PLAYBACK_PRESENTATION_STATES].sort());
    expect(PLAYBACK_PRESENTATION_COPY['external-handoff'].label).toMatch(/another music app/i);
    expect(PLAYBACK_PRESENTATION_COPY.mock.label).toMatch(/no audio session/i);
    expect(PLAYBACK_PRESENTATION_COPY['observed-playing'].label).not.toBe(
      PLAYBACK_PRESENTATION_COPY['external-handoff'].label,
    );
    expect(PLAYBACK_CONTROL_IDS).toEqual(['previous', 'seek-back', 'play-pause', 'seek-forward', 'next']);
  });
});

describe('development gallery exclusion', () => {
  it('is disabled for production builds by policy', () => {
    expect(isMusicUiGalleryEnabled(false)).toBe(false);
    expect(isMusicUiGalleryEnabled(true)).toBe(true);
  });

  it('has both navigator and route-level development guards', () => {
    const layout = readFileSync(resolve('src/app/_layout.tsx'), 'utf8');
    const route = readFileSync(resolve('src/app/dev/music-ui.tsx'), 'utf8');
    expect(layout).toContain('<Stack.Protected guard={__DEV__} redirectTo="/">');
    expect(route).toContain('isMusicUiGalleryEnabled(__DEV__)');
    expect(route).toContain('<Redirect href="/" />');
  });
});

describe('Reduced Motion presentation', () => {
  it('uses no scale-on-press transforms in the updated interactive surfaces', () => {
    for (const path of [
      'src/ui/signage/SignButton.tsx',
      'src/components/LessonFlow.tsx',
      'src/app/unit/[id].tsx',
      'src/app/(tabs)/units.tsx',
    ]) {
      expect(readFileSync(resolve(path), 'utf8')).not.toMatch(/pressed[^\n]*scale/);
    }
  });
});
