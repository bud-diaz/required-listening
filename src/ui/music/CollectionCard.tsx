import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { musicGeometry, semanticColors, space, type } from '../theme';

type Pattern = 'signal' | 'sun' | 'grid' | 'waves';

export function CollectionCard({
  eyebrow,
  title,
  description,
  itemCountLabel,
  pattern = 'signal',
  restricted = false,
  onPress,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  itemCountLabel?: string;
  pattern?: Pattern;
  restricted?: boolean;
  onPress?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const isDisabled = restricted || !onPress;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[eyebrow, title, description, itemCountLabel, restricted ? 'Restricted' : null]
        .filter(Boolean)
        .join('. ')}
      accessibilityHint={restricted ? 'This collection requires grown-up access.' : 'Opens this editorial collection.'}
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
      <AbstractBanner pattern={pattern} />
      <View style={styles.copy}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
        {itemCountLabel ? <Text style={styles.count}>{itemCountLabel}</Text> : null}
        {restricted ? <Text style={styles.restricted}>GROWN-UP ACCESS REQUIRED</Text> : null}
      </View>
    </Pressable>
  );
}

function AbstractBanner({ pattern }: { pattern: Pattern }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.banner,
        pattern === 'sun' && styles.sunBanner,
        pattern === 'grid' && styles.gridBanner,
        pattern === 'waves' && styles.wavesBanner,
      ]}
    >
      {pattern === 'signal' ? (
        <>
          <View style={[styles.signal, styles.signalOne]} />
          <View style={[styles.signal, styles.signalTwo]} />
          <View style={[styles.signal, styles.signalThree]} />
        </>
      ) : null}
      {pattern === 'sun' ? <View style={styles.sun} /> : null}
      {pattern === 'grid' ? (
        <View style={styles.gridMark}>
          <View style={styles.gridCell} />
          <View style={styles.gridCell} />
          <View style={styles.gridCell} />
          <View style={styles.gridCell} />
        </View>
      ) : null}
      {pattern === 'waves' ? (
        <>
          <View style={[styles.wave, styles.waveOne]} />
          <View style={[styles.wave, styles.waveTwo]} />
          <View style={[styles.wave, styles.waveThree]} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: semanticColors.border.strong,
    borderRadius: musicGeometry.radius,
    backgroundColor: semanticColors.surface.paper,
  },
  focused: { borderColor: semanticColors.action.focus, borderWidth: 3 },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.5 },
  banner: {
    aspectRatio: 2.4,
    overflow: 'hidden',
    justifyContent: 'center',
    backgroundColor: semanticColors.surface.player,
  },
  sunBanner: { alignItems: 'center', backgroundColor: semanticColors.status.warning },
  gridBanner: { alignItems: 'center', backgroundColor: semanticColors.status.info },
  wavesBanner: { alignItems: 'center', backgroundColor: semanticColors.status.success },
  signal: { position: 'absolute', height: 14, backgroundColor: semanticColors.surface.brand, transform: [{ rotate: '-18deg' }] },
  signalOne: { width: '84%', top: '18%', left: '-8%' },
  signalTwo: { width: '70%', top: '48%', right: '-5%' },
  signalThree: { width: '55%', bottom: '7%', left: '10%' },
  sun: { width: 72, height: 72, borderRadius: 36, backgroundColor: semanticColors.surface.brand, borderWidth: 3 },
  gridMark: { width: 86, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gridCell: { width: 40, height: 28, backgroundColor: semanticColors.surface.paper, borderWidth: 2 },
  wave: { position: 'absolute', height: 10, borderRadius: 5, backgroundColor: semanticColors.surface.paper },
  waveOne: { width: '88%', top: '20%' },
  waveTwo: { width: '68%', top: '46%', left: '14%' },
  waveThree: { width: '52%', top: '72%', left: '26%' },
  copy: { padding: space.md, gap: space.xs },
  eyebrow: { ...type.kicker, color: semanticColors.status.info },
  title: { ...type.h2, color: semanticColors.text.primary },
  description: { ...type.body, color: semanticColors.text.primary },
  count: { ...type.small, color: semanticColors.text.secondary, fontWeight: '700' },
  restricted: { ...type.kicker, color: semanticColors.status.restricted },
});
