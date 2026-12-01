import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { musicGeometry, semanticColors } from '../theme';

export type MusicArtworkSource = {
  source: ImageSourcePropType;
  accessibilityLabel: string;
};

export function MusicArtwork({
  artwork,
  monogram,
  size = musicGeometry.artwork,
  shape = 'square',
}: {
  artwork?: MusicArtworkSource;
  monogram: string;
  size?: number;
  shape?: 'square' | 'disc';
}) {
  const radius = shape === 'disc' ? size / 2 : musicGeometry.radius;

  if (artwork) {
    return (
      <Image
        accessible
        accessibilityLabel={artwork.accessibilityLabel}
        source={artwork.source}
        style={{ width: size, height: size, borderRadius: radius }}
      />
    );
  }

  return (
    <View
      accessible
      accessibilityLabel="Abstract artwork placeholder"
      style={[styles.fallback, { width: size, height: size, borderRadius: radius }]}
    >
      <View style={[styles.stripe, { width: size * 1.45, height: Math.max(8, size * 0.18) }]} />
      <View style={[styles.label, { width: size * 0.58, height: size * 0.58, borderRadius: size * 0.29 }]}>
        <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.monogram, { fontSize: size * 0.2 }]}>
          {monogram}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: semanticColors.surface.player,
    borderWidth: 2,
    borderColor: semanticColors.border.strong,
  },
  stripe: {
    position: 'absolute',
    backgroundColor: semanticColors.status.info,
    transform: [{ rotate: '-24deg' }],
  },
  label: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: semanticColors.surface.brand,
    borderWidth: 2,
    borderColor: semanticColors.border.inverse,
  },
  monogram: { color: semanticColors.text.onBrand, fontWeight: '900' },
});
