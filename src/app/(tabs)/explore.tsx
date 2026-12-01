import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useMemo } from 'react';
import { useRuntimeMusicCatalog } from '../../music/catalog';
import { useFamilyStore } from '../../stores/family-store';
import { ArtistCard, CollectionCard, MusicStatePanel } from '../../ui/music';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

export default function Explore() {
  const installedPacks = useFamilyStore((state) => state.installedPacks);
  const catalog = useRuntimeMusicCatalog();
  const includedPackIds = useMemo(
    () => new Set(catalog.generatedFrom.installedPacks.map((pack) => pack.packId)),
    [catalog.generatedFrom.installedPacks],
  );
  const approvedPacks = installedPacks.filter((pack) => includedPackIds.has(pack.packId));
  const curriculumArtists = catalog.artists.filter((artist) => artist.identityBasis !== 'track-credit');

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Curriculum first</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Explore</Text>
        <Text style={[type.body, { color: colors.ink }]}>Start with approved artist routes and installed lesson packs.</Text>
      </View>
      <RoadDivider />

      <View style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Guided listening</Text>
        <CollectionCard
          eyebrow="Approved learning"
          title="Artist route directory"
          description="Continue the caregiver-reviewed curriculum, briefing gates, and five-stage lessons."
          itemCountLabel={`${catalog.generatedFrom.coreUnitIds.length} core artist routes`}
          pattern="signal"
          onPress={() => router.push('/units')}
        />
        <CollectionCard
          eyebrow="First-party curriculum"
          title="Lesson packs"
          description="Review and manage structured packs. Only installed, approved packs appear as discovery collections below."
          itemCountLabel={`${approvedPacks.length} eligible on this device`}
          pattern="grid"
          onPress={() => router.push('/packs')}
        />
        {approvedPacks.map(({ manifest: pack }) => (
          <CollectionCard
            key={pack.packId}
            eyebrow="Installed lesson pack"
            title={pack.title}
            description={pack.summary}
            itemCountLabel={`${pack.sections.length} artist routes · ${pack.lessons.length} lessons`}
            pattern="sun"
            onPress={() => router.push(`/packs/${pack.packId}`)}
          />
        ))}
      </View>

      <RoadDivider />
      <View style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Search approved music</Text>
        <Text style={[type.body, { color: colors.ink }]}>
          Local, lane-eligible artists and tracks come first. Provider search stays separate and repeats its warning.
        </Text>
        <SignButton label="Search local catalog →" variant="ink" onPress={() => router.push('/search')} />
      </View>

      <View style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Artists in the curriculum</Text>
        {curriculumArtists.length === 0 ? (
          <MusicStatePanel
            state="empty"
            title="No eligible artists"
            message="Approved artists will appear when curriculum is available for this family’s lane."
            action={{ label: 'Open lesson packs', onPress: () => router.push('/packs') }}
          />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {curriculumArtists.map((artist) => (
              <ArtistCard
                key={artist.id}
                name={artist.name}
                context={artist.identityBasis === 'core-unit' ? 'Core artist route' : 'Installed lesson pack'}
                monogram={artist.monogram ?? undefined}
                onPress={() => router.push({ pathname: '/artist/[artistId]', params: { artistId: artist.id } })}
              />
            ))}
          </View>
        )}
      </View>

      <MusicStatePanel
        state="empty"
        title="Era and genre browsing is not published yet"
        message="The current catalog does not contain verified era or genre fields. Listening Required will not guess them from names or track titles."
      />
    </Screen>
  );
}
