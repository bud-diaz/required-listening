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
      <View style={[styles.sun, { width: size * 0.42, height: size * 0.42, borderRadius: size * 0.21, left: size * 0.08, top: size * 0.08 }]} />
      <View style={[styles.bar, { width: size * 0.12, height: size * 0.3, right: size * 0.3, top: size * 0.18 }]} />
      <View style={[styles.bar, { width: size * 0.12, height: size * 0.42, right: size * 0.15, top: size * 0.06 }]} />
      <View style={[styles.wave, { width: size * 1.28, height: Math.max(6, size * 0.11), bottom: size * 0.26 }]} />
      <View style={[styles.wave, { width: size * 1.28, height: Math.max(6, size * 0.11), bottom: size * 0.08 }]} />
      <View style={[styles.label, { width: size * 0.36, height: size * 0.36, borderRadius: size * 0.18 }]}>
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
    backgroundColor: '#EFDDB8',
    borderWidth: 2,
    borderColor: semanticColors.border.strong,
  },
  sun: {
    position: 'absolute',
    backgroundColor: '#E25132',
  },
  bar: {
    position: 'absolute',
    backgroundColor: '#557548',
  },
  wave: {
    position: 'absolute',
    left: '-14%',
    borderRadius: 999,
    backgroundColor: semanticColors.surface.player,
    transform: [{ rotate: '-8deg' }],
  },
  label: {
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: semanticColors.surface.brand,
    borderWidth: 2,
    borderColor: semanticColors.border.inverse,
  },
  monogram: { color: semanticColors.text.onBrand, fontWeight: '900' },
});
