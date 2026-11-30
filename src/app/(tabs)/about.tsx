import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { catalog, frontMatter } from '../../content';
import { ABOUT_LINKS } from '../../lib/about-links';
import { plannedUnitCount } from '../../domain/routes';
import { useFamilyStore } from '../../stores/family-store';
import { Blocks, DraftBanner, Kicker, Screen } from '../../ui/primitives';
import { CollapsibleSection, RoadDivider, SignButton, SignPanel } from '../../ui/signage';
import { colors, geometry, space, TOUCH, type } from '../../ui/theme';

export default function About() {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [linkError, setLinkError] = useState<string | null>(null);
  const [confirmingWipe, setConfirmingWipe] = useState(false);
  const lessonPlan = useFamilyStore((s) => s.lessonPlan);
  const installedPacks = useFamilyStore((s) => s.installedPacks);
  const deleteAll = useFamilyStore((s) => s.deleteAll);
  const plannedUnits = plannedUnitCount(installedPacks, lessonPlan);

  const onWipe = async () => {
    await deleteAll();
    router.replace('/welcome');
  };

  const openLink = async (url: string) => {
    try {
      if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
      else await Linking.openURL(url);
      setLinkError(null);
    } catch {
      setLinkError('Couldn\u2019t open that page. Check your connection and try again.');
    }
  };

  return (
    <Screen>
      {frontMatter.review.status !== 'approved' ? <DraftBanner /> : null}
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Field manual · {catalog.subtitle}</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>{catalog.title}</Text>
        {/* Byline intentionally omitted until confirmed (docs/APP_PLAN.md §2). */}
        {catalog.byline ? <Text style={[type.kicker, { color: colors.muted }]}>{catalog.byline}</Text> : null}
      </View>
      <RoadDivider />
      {frontMatter.sections.map((section) => {
        const isExpanded = !!expanded[section.id];
        return (
          <SignPanel key={section.id}>
            <CollapsibleSection
              title={section.heading}
              isExpanded={isExpanded}
              accessibilityLabel={section.heading}
              onToggle={() => setExpanded((current) => ({ ...current, [section.id]: !isExpanded }))}
            >
              <Blocks blocks={section.blocks} />
            </CollapsibleSection>
          </SignPanel>
        );
      })}
      <SignPanel tone="ink" title="Get the guide">
        <View style={styles.quickActionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Lesson Plan, ${plannedUnits} artist${plannedUnits === 1 ? '' : 's'} saved`}
            onPress={() => router.push('/plan')}
            style={({ pressed }) => [styles.quickActionButton, styles.lessonPlanButton, pressed && styles.pressed]}
          >
            <Text style={styles.lessonPlanCount}>{plannedUnits}</Text>
            <Text style={styles.lessonPlanLabel}>PLAN</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Browse lesson packs"
            accessibilityHint="Opens the lesson pack catalog"
            onPress={() => router.push('/packs')}
            style={({ pressed }) => [styles.quickActionButton, styles.quickActionInk, pressed && styles.pressed]}
          >
            <View aria-hidden style={styles.downloadIcon}>
              <Text style={styles.downloadArrow}>↓</Text>
              <View style={styles.downloadTray} />
            </View>
            <Text aria-hidden style={styles.quickActionLabel}>BROWSE PACKS</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove downloaded packs and clear family data"
            accessibilityHint="Opens a confirmation before deleting local data"
            onPress={() => setConfirmingWipe(true)}
            style={({ pressed }) => [styles.quickActionButton, styles.quickActionDanger, pressed && styles.pressed]}
          >
            <Text aria-hidden style={[styles.quickActionGlyph, styles.quickActionGlyphDanger]}>−</Text>
            <Text aria-hidden style={[styles.quickActionLabel, styles.quickActionLabelDanger]}>CLEAR DATA</Text>
          </Pressable>
        </View>
        {confirmingWipe ? (
          <SignPanel tone="warning" title="Delete family data">
            <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>
              Remove every downloaded pack and clear everything saved on this device? This can’t be undone.
            </Text>
            <SignButton label="Yes, delete everything" variant="danger" onPress={() => void onWipe()} />
            <SignButton label="Cancel" variant="ghost" onPress={() => setConfirmingWipe(false)} />
          </SignPanel>
        ) : null}
        <View style={styles.guideLinksRow}>
          {ABOUT_LINKS.map((link) => (
            <Pressable
              key={link.id}
              accessibilityRole="link"
              accessibilityLabel={link.label}
              accessibilityHint="Opens this page outside Listening Required"
              onPress={() => void openLink(link.url)}
              style={({ pressed }) => [styles.guideLinkButton, styles.guideLinkInk, pressed && styles.pressed]}
            >
              <Image
                accessible={false}
                resizeMode="contain"
                source={require('../../../assets/paperweight-brand-mark.png')}
                style={styles.paperweightLogo}
              />
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Suggest an artist or unit"
            accessibilityHint="Opens a form to request new artists or topics"
            onPress={() => router.push('/request-unit')}
            style={({ pressed }) => [styles.guideLinkButton, styles.guideLinkSuggest, pressed && styles.pressed]}
          >
            <Text aria-hidden style={styles.suggestGlyph}>+</Text>
            <Text aria-hidden style={styles.suggestLabel}>SUGGEST AN ARTIST</Text>
          </Pressable>
        </View>
        {linkError ? (
          <Text accessibilityRole="alert" style={[type.small, styles.linkError]}>
            {linkError}
          </Text>
        ) : null}
      </SignPanel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  guideLinksRow: { flexDirection: 'row', gap: space.sm },
  guideLinkButton: {
    flex: 1,
    minHeight: 76,
    borderWidth: geometry.borderHeavy,
    borderRadius: geometry.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideLinkInk: { backgroundColor: colors.ink, borderColor: colors.paper },
  guideLinkSuggest: { backgroundColor: colors.ink, borderColor: colors.yellow },
  paperweightLogo: { width: 56, height: 56 },
  suggestGlyph: { color: colors.yellow, fontSize: 30, lineHeight: 32, fontWeight: '700' },
  suggestLabel: { color: colors.yellow, fontSize: 10, lineHeight: 12, fontWeight: '900', letterSpacing: 1, textAlign: 'center' },
  quickActionsRow: { flexDirection: 'row', gap: space.sm, marginBottom: space.xs },
  quickActionButton: {
    flex: 1,
    minHeight: TOUCH,
    borderWidth: geometry.border,
    borderRadius: geometry.radius,
    borderColor: colors.ink,
    backgroundColor: colors.yellowSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.xs,
  },
  quickActionInk: { backgroundColor: colors.ink, borderColor: colors.paper },
  quickActionDanger: { backgroundColor: colors.ink, borderColor: colors.danger },
  quickActionLabel: { color: colors.paper, fontSize: 10, lineHeight: 12, fontWeight: '900', letterSpacing: 1, textAlign: 'center' },
  quickActionLabelDanger: { color: colors.danger },
  downloadIcon: { alignItems: 'center', height: 32, justifyContent: 'flex-end' },
  downloadArrow: { color: colors.paper, fontSize: 22, lineHeight: 24, fontWeight: '900' },
  downloadTray: { width: 22, height: 6, marginTop: -2, borderWidth: 2.5, borderTopWidth: 0, borderColor: colors.paper, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  quickActionGlyph: { color: colors.ink, fontSize: 30, lineHeight: 32, fontWeight: '700' },
    quickActionGlyphDanger: { color: colors.danger },
  lessonPlanButton: { backgroundColor: colors.ink, borderColor: colors.paper },
  lessonPlanCount: { color: colors.paper, fontSize: 20, lineHeight: 22, fontWeight: '900' },
  lessonPlanLabel: { color: colors.paper, fontSize: 10, lineHeight: 12, fontWeight: '900', letterSpacing: 1 },
  linkError: { color: colors.yellow, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
