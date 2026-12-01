import { Pressable, Text, View } from 'react-native';
import type { MusicCollection } from '../music/collections';
import { colors, space } from '../ui/theme';

const ARTWORK_OPTIONS: MusicCollection['artworkKey'][] = ['signal', 'grid', 'sun', 'waves'];

const SWATCH_COLOR: Record<MusicCollection['artworkKey'], string> = {
  signal: colors.yellow,
  grid: colors.blue,
  sun: colors.orange,
  waves: colors.green,
};

/** Predefined abstract collection artwork; no photographic or licensed images. */
export function CollectionArtworkPicker({
  value,
  onChange,
}: {
  value: MusicCollection['artworkKey'];
  onChange: (key: MusicCollection['artworkKey']) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {ARTWORK_OPTIONS.map((key) => (
        <Pressable
          key={key}
          accessibilityRole="radio"
          accessibilityLabel={`${key} artwork`}
          accessibilityState={{ checked: value === key }}
          onPress={() => onChange(key)}
          style={{
            width: 56,
            height: 56,
            borderRadius: 8,
            borderWidth: value === key ? 3 : 2,
            borderColor: colors.ink,
            backgroundColor: SWATCH_COLOR[key],
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {value === key ? <Text style={{ color: colors.ink, fontWeight: '900', fontSize: 16 }}>✓</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}
