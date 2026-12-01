import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, semanticColors, space, TOUCH, type } from '../theme';

export function MusicScreen({
  children,
  dark = false,
  contentContainerStyle,
  ...scrollProps
}: {
  children: ReactNode;
  dark?: boolean;
  contentContainerStyle?: ScrollViewProps['contentContainerStyle'];
} & Omit<ScrollViewProps, 'contentContainerStyle'>) {
  const backgroundColor = dark ? semanticColors.surface.player : semanticColors.surface.paper;
  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor }]}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={[styles.screen, contentContainerStyle]}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          {...scrollProps}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <View accessible accessibilityLabel="Listening Required" style={[styles.brand, compact && styles.brandCompact]}>
      <View style={[styles.headphones, compact && styles.headphonesCompact]}>
        <View style={styles.headphoneArch} />
        <View style={[styles.ear, styles.earLeft]} />
        <View style={[styles.ear, styles.earRight]} />
      </View>
      <Text numberOfLines={2} style={[styles.brandText, compact && styles.brandTextCompact]}>
        LISTENING{`\n`}REQUIRED.
      </Text>
    </View>
  );
}

export function RoundIconButton({
  label,
  glyph,
  onPress,
  inverse = false,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
  inverse?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, inverse && styles.iconButtonInverse, pressed && styles.pressed]}
    >
      <Text style={[styles.iconGlyph, inverse && styles.iconGlyphInverse]}>{glyph}</Text>
    </Pressable>
  );
}

export function ScreenHeader({
  title,
  eyebrow,
  action,
  dark = false,
}: {
  title: string;
  eyebrow?: string;
  action?: ReactNode;
  dark?: boolean;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerCopy}>
        {eyebrow ? <Text style={[styles.eyebrow, dark && styles.inverse]}>{eyebrow}</Text> : null}
        <Text accessibilityRole="header" style={[styles.screenTitle, dark && styles.inverse]}>{title}</Text>
      </View>
      {action}
    </View>
  );
}

export function SectionHeading({
  title,
  actionLabel,
  onAction,
  dark = false,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  dark?: boolean;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, dark && styles.inverse]}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PillButton({
  label,
  onPress,
  selected = false,
  inverse = false,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  inverse?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        inverse && styles.pillInverse,
        selected && styles.pillSelected,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.pillText, inverse && styles.pillTextInverse, selected && styles.pillTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function ArrowBadge({ inverse = false }: { inverse?: boolean }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.arrowButton, inverse && styles.arrowButtonInverse]}>
      <Text style={[styles.arrow, inverse && styles.inverse]}>›</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  screen: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: space.xl,
    gap: space.lg,
  },
  brand: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: colors.yellow,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 9,
  },
  brandCompact: { minHeight: 44, paddingHorizontal: 8, paddingVertical: 5 },
  headphones: { width: 31, height: 31, position: 'relative' },
  headphonesCompact: { transform: [{ scale: 0.86 }] },
  headphoneArch: {
    position: 'absolute',
    top: 1,
    left: 4,
    width: 23,
    height: 22,
    borderTopWidth: 5,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderColor: colors.ink,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
  },
  ear: { position: 'absolute', top: 14, width: 8, height: 14, borderRadius: 3, backgroundColor: colors.ink },
  earLeft: { left: 1 },
  earRight: { right: 1 },
  brandText: { color: colors.ink, fontSize: 15, lineHeight: 14, fontWeight: '900', letterSpacing: -0.3 },
  brandTextCompact: { fontSize: 13, lineHeight: 12 },
  iconButton: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: TOUCH / 2,
  },
  iconButtonInverse: { borderWidth: 1.5, borderColor: semanticColors.border.inverse },
  iconGlyph: { color: colors.ink, fontSize: 25, lineHeight: 30, fontWeight: '900' },
  iconGlyphInverse: { color: colors.paper },
  pressed: { opacity: 0.7 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  headerCopy: { flex: 1, gap: 2 },
  eyebrow: { ...type.kicker, color: semanticColors.text.secondary },
  screenTitle: { color: colors.ink, fontSize: 31, lineHeight: 34, fontWeight: '900', letterSpacing: -0.8 },
  inverse: { color: colors.paper },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  sectionTitle: { color: colors.ink, fontSize: 19, lineHeight: 23, fontWeight: '900' },
  sectionAction: { color: semanticColors.status.info, fontSize: 13, fontWeight: '800' },
  pill: {
    minHeight: 40,
    minWidth: 100,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.paper,
  },
  pillInverse: { borderColor: colors.paper, backgroundColor: 'transparent' },
  pillSelected: { backgroundColor: colors.yellow, borderColor: colors.ink },
  pillText: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  pillTextInverse: { color: colors.paper },
  pillTextSelected: { color: colors.ink },
  arrowButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: colors.ink,
  },
  arrowButtonInverse: { backgroundColor: colors.paper },
  arrow: { color: colors.paper, fontSize: 34, lineHeight: 35, fontWeight: '500', marginTop: -3 },
});
