import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { musicGeometry, semanticColors, space, type } from '../theme';
import { MusicArtwork, type MusicArtworkSource } from './MusicArtwork';

export function ArtistCard({
  name,
  context,
  progressLabel,
  monogram,
  artwork,
  restricted = false,
  disabled = false,
  onPress,
}: {
  name: string;
  context?: string;
  progressLabel?: string;
  monogram?: string;
  artwork?: MusicArtworkSource;
  restricted?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const isDisabled = disabled || restricted || !onPress;
  const accessibilityLabel = [name, context, progressLabel, restricted ? 'Grown-up access required' : null]
    .filter(Boolean)
    .join('. ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={restricted ? 'This artist is not available for this listener profile.' : 'Opens artist details.'}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        focused && styles.focused,
        pressed && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      <MusicArtwork
        artwork={artwork}
        monogram={monogram ?? name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}
        shape="disc"
        size={88}
      />
      <View style={styles.copy}>
        <Text style={styles.name}>{name}</Text>
        {context ? <Text style={styles.context}>{context}</Text> : null}
        {progressLabel ? <Text style={styles.progress}>{progressLabel}</Text> : null}
        {restricted ? <Text style={styles.restricted}>RESTRICTED</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 144,
    padding: space.md,
    gap: space.md,
    borderWidth: 2,
    borderColor: semanticColors.border.strong,
    borderRadius: musicGeometry.radius,
    backgroundColor: semanticColors.surface.paper,
  },
  focused: { borderColor: semanticColors.action.focus, borderWidth: 3 },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.5 },
  copy: { gap: space.xs },
  name: { ...type.h2, color: semanticColors.text.primary },
  context: { ...type.small, color: semanticColors.text.secondary },
  progress: { ...type.small, color: semanticColors.status.success, fontWeight: '800' },
  restricted: { ...type.kicker, color: semanticColors.status.restricted },
});
