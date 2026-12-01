import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { musicGeometry, semanticColors, space, TOUCH, type } from '../theme';
import { MusicArtwork, type MusicArtworkSource } from './MusicArtwork';
import { PLAYBACK_PRESENTATION_COPY, type PlaybackPresentationState } from './model';

export function MiniPlayer({
  title,
  artist,
  state,
  monogram,
  artwork,
  disabled = false,
  onPress,
}: {
  title: string;
  artist: string;
  state: PlaybackPresentationState;
  monogram?: string;
  artwork?: MusicArtworkSource;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const presentation = PLAYBACK_PRESENTATION_COPY[state];
  const isDisabled = disabled || !onPress;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title} by ${artist}. ${presentation.label}`}
      accessibilityHint={presentation.actionLabel}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.player,
        state === 'mock' && styles.mock,
        focused && styles.focused,
        pressed && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      <MusicArtwork
        artwork={artwork}
        monogram={monogram ?? artist.slice(0, 2).toUpperCase()}
        size={52}
      />
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.artist}>{artist}</Text>
        <Text style={[styles.status, state === 'mock' && styles.mockStatus]}>{presentation.label}</Text>
      </View>
      <View style={styles.action} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.actionText}>↗</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  player: {
    minHeight: musicGeometry.miniPlayerMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderWidth: 2,
    borderColor: semanticColors.border.strong,
    borderRadius: musicGeometry.radius,
    backgroundColor: semanticColors.surface.player,
  },
  mock: { borderColor: semanticColors.surface.brand, borderStyle: 'dashed' },
  focused: { borderColor: semanticColors.action.focus, borderWidth: 3 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
  copy: { flex: 1, gap: 1, minWidth: 0 },
  title: { ...type.h2, color: semanticColors.text.inverse, fontSize: 16 },
  artist: { ...type.small, color: semanticColors.text.playerMuted },
  status: { ...type.small, color: semanticColors.surface.brand, fontWeight: '800' },
  mockStatus: { color: semanticColors.text.inverse },
  action: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: TOUCH / 2,
    backgroundColor: semanticColors.surface.brand,
  },
  actionText: { color: semanticColors.text.onBrand, fontSize: 17, fontWeight: '900' },
});
