import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { musicGeometry, semanticColors, space, TOUCH, type } from '../theme';
import { MusicArtwork, type MusicArtworkSource } from './MusicArtwork';
import {
  buildTrackAccessibilityLabel,
  TRACK_AVAILABILITY_COPY,
  type TrackAvailability,
} from './model';

export function TrackRow({
  title,
  artist,
  metadata,
  monogram,
  artwork,
  availability = 'available',
  selected = false,
  disabled = false,
  loading = false,
  onPress,
}: {
  title: string;
  artist: string;
  metadata?: string;
  monogram?: string;
  artwork?: MusicArtworkSource;
  availability?: TrackAvailability;
  selected?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onPress?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const availabilityCopy = TRACK_AVAILABILITY_COPY[availability];
  const isDisabled = disabled || loading || !availabilityCopy.actionable || !onPress;
  const label = loading
    ? `Loading ${title} by ${artist}`
    : buildTrackAccessibilityLabel({ title, artist, metadata, availability });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={availabilityCopy.hint}
      accessibilityState={{ busy: loading, disabled: isDisabled, selected }}
      disabled={isDisabled}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        selected && styles.selected,
        focused && styles.focused,
        pressed && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      <MusicArtwork artwork={artwork} monogram={monogram ?? artist.slice(0, 2).toUpperCase()} />
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.artist}>{artist}</Text>
        {metadata ? <Text style={styles.metadata}>{metadata}</Text> : null}
        {loading || availability !== 'available' ? (
          <Text style={[styles.status, availability !== 'available' && styles.statusAttention]}>
            {loading ? 'Loading…' : availabilityCopy.label}
          </Text>
        ) : null}
      </View>
      <View style={styles.action} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.actionText}>{availabilityCopy.actionable ? '•••' : '—'}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: musicGeometry.artwork + space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: semanticColors.border.subtle,
    backgroundColor: 'transparent',
  },
  selected: { backgroundColor: semanticColors.surface.brand },
  focused: { borderColor: semanticColors.action.focus, borderWidth: 3 },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.5 },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  title: { ...type.h2, color: semanticColors.text.primary },
  artist: { ...type.body, color: semanticColors.text.primary },
  metadata: { ...type.small, color: semanticColors.text.secondary },
  status: { ...type.small, color: semanticColors.status.success, fontWeight: '800' },
  statusAttention: { color: semanticColors.text.primary },
  action: {
    minWidth: TOUCH,
    minHeight: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: musicGeometry.radius,
    backgroundColor: 'transparent',
  },
  actionText: { color: semanticColors.text.primary, fontSize: 13, fontWeight: '900', letterSpacing: 1 },
});
