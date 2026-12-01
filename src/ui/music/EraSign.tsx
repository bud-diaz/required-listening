import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { musicGeometry, semanticColors, space, TOUCH, type } from '../theme';

export function EraSign({
  label,
  detail,
  selected = false,
  disabled = false,
  onPress,
}: {
  label: string;
  detail?: string;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const isDisabled = disabled || !onPress;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, detail].filter(Boolean).join('. ')}
      accessibilityHint="Explores approved music and lessons from this era."
      accessibilityState={{ disabled: isDisabled, selected }}
      disabled={isDisabled}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.sign,
        selected && styles.selected,
        focused && styles.focused,
        pressed && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      <View style={styles.marker} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.markerText}>◆</Text>
      </View>
      <Text style={styles.label}>{label}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sign: {
    minWidth: 128,
    minHeight: TOUCH * 2,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    padding: space.md,
    borderWidth: 2,
    borderColor: semanticColors.border.strong,
    borderRadius: musicGeometry.radius,
    backgroundColor: semanticColors.surface.paper,
  },
  selected: { backgroundColor: semanticColors.surface.brand, borderWidth: 3 },
  focused: { borderColor: semanticColors.action.focus, borderWidth: 3 },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.5 },
  marker: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: semanticColors.surface.player },
  markerText: { color: semanticColors.surface.brand, fontSize: 18 },
  label: { ...type.h2, color: semanticColors.text.primary, textAlign: 'center' },
  detail: { ...type.small, color: semanticColors.text.secondary, textAlign: 'center' },
});
