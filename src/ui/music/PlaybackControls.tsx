import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { musicGeometry, semanticColors, space, TOUCH, type } from '../theme';
import {
  type PlaybackCapabilities,
  type PlaybackControlId,
  type PlaybackPresentationState,
} from './model';

const CONTROL_COPY: Record<PlaybackControlId, { label: string; glyph: string }> = {
  previous: { label: 'Previous track', glyph: 'PREV' },
  'seek-back': { label: 'Seek back 15 seconds', glyph: '−15' },
  'play-pause': { label: 'Play or pause', glyph: 'PLAY' },
  'seek-forward': { label: 'Seek forward 15 seconds', glyph: '+15' },
  next: { label: 'Next track', glyph: 'NEXT' },
};

export function PlaybackControls({
  state,
  capabilities,
  isPlaying,
  onControl,
}: {
  state: PlaybackPresentationState;
  capabilities: PlaybackCapabilities;
  isPlaying?: boolean;
  onControl?: (control: PlaybackControlId) => void;
}) {
  const [focusedControl, setFocusedControl] = useState<PlaybackControlId | null>(null);
  const controls = (Object.keys(CONTROL_COPY) as PlaybackControlId[]).map((id) => {
    const copy = CONTROL_COPY[id];
    const glyph = id === 'play-pause'
      ? (isPlaying ?? state === 'observed-playing') ? 'PAUSE' : 'PLAY'
      : copy.glyph;
    return { id, label: id === 'play-pause' ? glyph === 'PAUSE' ? 'Pause' : 'Play' : copy.label, glyph };
  });

  return (
    <View accessibilityRole="toolbar" accessibilityLabel="Playback controls" style={styles.panel}>
      <Text style={styles.heading}>AVAILABLE CONTROLS</Text>
      <View style={styles.row}>
        {controls.map((control) => {
          const enabled = capabilities[control.id];
          return (
            <Pressable
              key={control.id}
              accessibilityRole="button"
              accessibilityLabel={control.label}
              accessibilityHint={enabled ? 'Controls the current in-app playback session.' : 'Not available for this playback source.'}
              accessibilityState={{ disabled: !enabled }}
              disabled={!enabled}
              onBlur={() => setFocusedControl(null)}
              onFocus={() => setFocusedControl(control.id)}
              onPress={() => onControl?.(control.id)}
              style={({ pressed }) => [
                styles.control,
                control.id === 'play-pause' && styles.primary,
                focusedControl === control.id && styles.focused,
                pressed && styles.pressed,
                !enabled && styles.disabled,
              ]}
            >
              <Text style={[styles.controlText, control.id === 'play-pause' && styles.primaryText]}>{control.glyph}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.note}>Unavailable controls stay visible and are announced as unavailable.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    padding: space.md,
    gap: space.md,
    borderRadius: musicGeometry.radius,
    backgroundColor: semanticColors.surface.player,
    borderWidth: 2,
    borderColor: semanticColors.border.strong,
  },
  heading: { ...type.kicker, color: semanticColors.surface.brand },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  control: {
    minWidth: TOUCH,
    minHeight: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderWidth: 2,
    borderColor: semanticColors.border.inverse,
    borderRadius: musicGeometry.radius,
    backgroundColor: semanticColors.surface.playerRaised,
  },
  primary: { minWidth: 72, backgroundColor: semanticColors.surface.brand, borderColor: semanticColors.surface.brand },
  focused: { borderColor: semanticColors.action.focus, borderWidth: 3 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.38 },
  controlText: { color: semanticColors.text.inverse, fontSize: 11, fontWeight: '900' },
  primaryText: { color: semanticColors.text.onBrand },
  note: { ...type.small, color: semanticColors.text.playerMuted },
});
