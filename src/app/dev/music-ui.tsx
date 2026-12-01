import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../ui/primitives';
import { SignPanel } from '../../ui/signage';
import {
  ArtistCard,
  CollectionCard,
  EraSign,
  MiniPlayer,
  MusicStatePanel,
  PlaybackControls,
  TrackRow,
  isMusicUiGalleryEnabled,
  type PlaybackControlId,
} from '../../ui/music';
import { colors, musicGeometry, semanticColors, space, type } from '../../ui/theme';

export default function MusicUiRoute() {
  if (!isMusicUiGalleryEnabled(__DEV__)) return <Redirect href="/" />;
  return <MusicUiGallery />;
}

function MusicUiGallery() {
  const [selectedTrack, setSelectedTrack] = useState<'short' | 'long'>('short');
  const [selectedEra, setSelectedEra] = useState('1970s');
  const [lastControl, setLastControl] = useState<PlaybackControlId | null>(null);

  return (
    <Screen edges={['bottom']}>
      <View accessibilityRole="header" style={styles.header}>
        <Text style={styles.kicker}>DEVELOPMENT UI GALLERY</Text>
        <Text style={styles.title}>Sound Traffic System 2.0</Text>
        <Text style={styles.intro}>
          Presentation fixtures only. No provider, audio session, library, or saved data is connected.
        </Text>
      </View>

      <SignPanel title="DO NOT SHIP AS PRODUCT COPY" tone="ink">
        <Text style={styles.inverseBody}>
          This route is protected by the development build flag and is not linked from the app.
        </Text>
      </SignPanel>

      <GallerySection title="System states" note="Every state uses words and structure in addition to color.">
        <MusicStatePanel state="loading" />
        <MusicStatePanel state="error" action={{ label: 'Try again', onPress: () => undefined }} />
        <MusicStatePanel state="empty" />
        <MusicStatePanel state="offline" />
        <MusicStatePanel state="restricted" />
      </GallerySection>

      <GallerySection title="Track rows" note="Tap the first two rows to exercise selected and pressed states.">
        <TrackRow
          title="A Short Song"
          artist="Example Artist"
          metadata="Song · 3:08"
          availability="available"
          selected={selectedTrack === 'short'}
          onPress={() => setSelectedTrack('short')}
        />
        <TrackRow
          title="A Very Long Recording Title That Must Wrap Without Hiding Essential Version Information"
          artist="Example Artist and the Neighborhood Orchestra"
          metadata="Live recording · 8:42 · 1974 remaster"
          availability="preview-required"
          selected={selectedTrack === 'long'}
          onPress={() => setSelectedTrack('long')}
        />
        <TrackRow
          title="Version With Advisory"
          artist="Example Artist"
          metadata="Album version · 4:02"
          availability="explicit"
          onPress={() => undefined}
        />
        <TrackRow title="Exact Recording Missing" artist="Example Artist" availability="unavailable" />
        <TrackRow title="Provider Needed" artist="Example Artist" availability="no-provider" />
        <TrackRow title="Loading Track Details" artist="Example Artist" loading onPress={() => undefined} />
      </GallerySection>

      <GallerySection title="Artists" note="Monograms and owned abstract patterns are the missing-art default.">
        <View style={styles.cardRow}>
          <ArtistCard
            name="Example Artist"
            context="Cultural context and learning route available"
            progressLabel="2 of 5 lessons explored"
            onPress={() => undefined}
          />
          <ArtistCard
            name="Restricted Artist"
            context="Listener profile fixture"
            restricted
            onPress={() => undefined}
          />
        </View>
      </GallerySection>

      <GallerySection title="Editorial collections" note="Titles and descriptions are supplied by approved content, never invented inside the card.">
        <CollectionCard
          eyebrow="GUIDED LISTENING"
          title="Approved collection fixture"
          description="A test description that wraps and explains why these items belong together."
          itemCountLabel="6 approved items"
          pattern="signal"
          onPress={() => undefined}
        />
        <CollectionCard
          eyebrow="GROWN-UP PREVIEW"
          title="Restricted collection fixture"
          description="This fixture demonstrates a collection that is unavailable to a listener profile."
          pattern="grid"
          restricted
          onPress={() => undefined}
        />
      </GallerySection>

      <GallerySection title="Era signs" note="Labels remain text; geometry is decorative.">
        <View style={styles.wrapRow}>
          {['1960s', '1970s', '1980s', '1990s'].map((era) => (
            <EraSign
              key={era}
              label={era}
              detail="Fixture era"
              selected={selectedEra === era}
              onPress={() => setSelectedEra(era)}
            />
          ))}
          <EraSign label="2000s" detail="Unavailable fixture" disabled onPress={() => undefined} />
        </View>
      </GallerySection>

      <GallerySection title="Capability-driven playback" note="Disabled actions stay visible and explain that the source cannot perform them.">
        <PlaybackControls
          state="observed-playing"
          capabilities={{ previous: true, 'seek-back': false, 'play-pause': true, 'seek-forward': false, next: true }}
          onControl={setLastControl}
        />
        <Text style={styles.fixtureNote}>Last gallery control: {lastControl ?? 'none'}</Text>
      </GallerySection>

      <GallerySection title="Mini-player states" note="Observed, external, and mock states never pretend to be the same session.">
        <MiniPlayer title="Observed Song" artist="Example Artist" state="observed-playing" onPress={() => undefined} />
        <MiniPlayer title="Paused Song" artist="Example Artist" state="observed-paused" onPress={() => undefined} />
        <MiniPlayer title="External Song" artist="Example Artist" state="external-handoff" onPress={() => undefined} />
        <MiniPlayer title="Mock Song" artist="Fixture Artist" state="mock" onPress={() => undefined} />
      </GallerySection>
    </Screen>
  );
}

function GallerySection({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionNote}>{note}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.sm },
  kicker: { ...type.kicker, color: colors.ink },
  title: { ...type.display, color: colors.ink },
  intro: { ...type.body, color: colors.ink },
  inverseBody: { ...type.body, color: semanticColors.text.inverse },
  section: { gap: musicGeometry.cardGap },
  sectionHeading: { gap: space.xs, borderBottomWidth: 3, borderBottomColor: colors.ink, paddingBottom: space.sm },
  sectionTitle: { ...type.h1, color: colors.ink },
  sectionNote: { ...type.small, color: colors.ink },
  cardRow: { flexDirection: 'row', flexWrap: 'wrap', gap: musicGeometry.cardGap },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: musicGeometry.cardGap },
  fixtureNote: { ...type.small, color: colors.ink, fontWeight: '700' },
});
