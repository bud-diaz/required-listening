import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, geometry, space, type } from '../theme';

export type SignPanelTone =
  | 'paper'
  | 'ink'
  | 'yellow'
  | 'warning'
  | 'loading'
  | 'error'
  | 'empty'
  | 'offline'
  | 'restricted';

export function SignPanel({ children, title, tone = 'paper' }: { children: ReactNode; title?: string; tone?: SignPanelTone }) {
  const visual = tones[tone];
  return (
    <View style={[styles.panel, visual.box]}>
      {title ? <Text accessibilityRole="header" style={[type.kicker, visual.text]}>{title}</Text> : null}
      {children}
    </View>
  );
}

const tones = {
  paper: { box: { backgroundColor: colors.paper, borderColor: colors.ink }, text: { color: colors.ink } },
  ink: { box: { backgroundColor: colors.ink, borderColor: colors.ink }, text: { color: colors.yellow } },
  yellow: { box: { backgroundColor: colors.yellowSoft, borderColor: colors.ink }, text: { color: colors.ink } },
  warning: { box: { backgroundColor: colors.paper, borderColor: colors.danger }, text: { color: colors.danger } },
  loading: { box: { backgroundColor: colors.paper, borderColor: colors.blue }, text: { color: colors.blue } },
  error: { box: { backgroundColor: colors.paper, borderColor: colors.danger }, text: { color: colors.danger } },
  empty: { box: { backgroundColor: colors.paper, borderColor: colors.asphalt }, text: { color: colors.asphalt } },
  offline: { box: { backgroundColor: colors.yellowSoft, borderColor: colors.asphalt }, text: { color: colors.ink } },
  restricted: { box: { backgroundColor: colors.paper, borderColor: colors.red }, text: { color: colors.red } },
};

const styles = StyleSheet.create({
  panel: { padding: space.md, borderWidth: geometry.border, borderRadius: geometry.radius, gap: space.sm },
});
