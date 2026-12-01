import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { semanticColors, space, TOUCH } from '../theme';
import {
  type PlaybackCapabilities,
  type PlaybackControlId,
  type PlaybackPresentationState,
} from './model';

const CONTROL_COPY: Record<PlaybackControlId, { label: string; glyph: string }> = {
  previous: { label: 'Previous track', glyph: '|◀' },
  'seek-back': { label: 'Seek back 15 seconds', glyph: '−15' },
  'play-pause': { label: 'Play or pause', glyph: '▶' },
  'seek-forward': { label: 'Seek forward 15 seconds', glyph: '+15' },
  next: { label: 'Next track', glyph: '▶|' },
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
      ? (isPlaying ?? state === 'observed-playing') ? 'Ⅱ' : '▶'
      : copy.glyph;
    return { id, label: id === 'play-pause' ? glyph === 'Ⅱ' ? 'Pause' : 'Play' : copy.label, glyph };
  });

  return (
    <View accessibilityRole="toolbar" accessibilityLabel="Playback controls" style={styles.panel}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    paddingVertical: space.sm,
    gap: space.sm,
    backgroundColor: semanticColors.surface.player,
  },
  row: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', gap: 4 },
  control: {
    minWidth: TOUCH,
    minHeight: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: TOUCH / 2,
    backgroundColor: 'transparent',
  },
  primary: { width: 64, height: 64, borderRadius: 32, backgroundColor: semanticColors.surface.paper },
  focused: { borderColor: semanticColors.action.focus, borderWidth: 3 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.38 },
  controlText: { color: semanticColors.text.inverse, fontSize: 13, fontWeight: '900' },
  primaryText: { color: semanticColors.text.onBrand, fontSize: 23 },
});
