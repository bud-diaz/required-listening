import { useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { Link, router } from 'expo-router';
import { units } from '../../content';
import { Monogram } from '../../components/Monogram';
import { CORE_COLLECTION_ID, isContentExplored } from '../../domain/content-ref';
import { isUnitOverviewComplete } from '../../domain/progress';
import { activatedPackRoutes, coreRoutes } from '../../domain/routes';
import { useRuntimeMusicCatalog, versionAvailability, versionsForTrack } from '../../music/catalog';
import { useFamilyStore } from '../../stores/family-store';
import { MusicStatePanel, TrackRow } from '../../ui/music';
import { Body, Kicker } from '../../ui/primitives';
import { RoadDivider, RouteBadge, SignButton, SignPanel, StageScreen } from '../../ui/signage';
import { LANE_INFO } from '../../ui/lanes';
import { colors, space, type } from '../../ui/theme';

export default function Home() {
  const settings = useFamilyStore((s) => s.settings)!;
  const explored = useFamilyStore((s) => s.explored);
  const acknowledgements = useFamilyStore((s) => s.unitOverviewAcknowledgements);
  const crate = useFamilyStore((s) => s.crate);
  const reflections = useFamilyStore((s) => s.reflections);
  const installedPacks = useFamilyStore((s) => s.installedPacks);
  const lessonPlan = useFamilyStore((s) => s.lessonPlan);
  const musicCatalog = useRuntimeMusicCatalog();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const routeScrollRef = useRef<ScrollViewInstance>(null);
  const replayY = useRef(0);
  const [carouselWidth, setCarouselWidth] = useState(0);

  // Every explorable route: the 10 core units, then any pack artist with a planned lesson.
  const available = useMemo(
    () => [...coreRoutes(units, settings.lane), ...activatedPackRoutes(installedPacks, lessonPlan, settings.lane)],
    [installedPacks, lessonPlan, settings.lane]
  );
  // Current route: the first one with a lesson still to explore.
  const current =
    available.find((route) => route.lessonIds.some((id) => !isContentExplored(explored, route.contentRef(id)))) ?? available[0];
  const [startingRouteIndex] = useState(() => Math.max(0, available.findIndex((route) => route.id === current?.id)));
  const [activeRouteIndex, setActiveRouteIndex] = useState(startingRouteIndex);

  const showRoute = (index: number) => {
    const safeIndex = Math.max(0, Math.min(index, available.length - 1));
    routeScrollRef.current?.scrollTo({ x: safeIndex * carouselWidth, animated: true });
    setActiveRouteIndex(safeIndex);
  };

  const onRouteSwipeEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const width = event.nativeEvent.layoutMeasurement.width;
    if (!width) return;
    setActiveRouteIndex(Math.max(0, Math.min(Math.round(event.nativeEvent.contentOffset.x / width), available.length - 1)));
  };

  const recent = [...reflections].reverse().slice(0, 3);
  const catalogArtists = useMemo(
    () => new Map(musicCatalog.artists.map((artist) => [artist.id, artist])),
    [musicCatalog.artists],
  );
  const musicContinuity = useMemo(() => crate
    .slice()
    .reverse()
    .map((entry) => {
      if (!entry.trackId) return null;
      const collectionId = entry.collectionId ?? CORE_COLLECTION_ID;
      const track = musicCatalog.tracks.find((candidate) =>
        candidate.source.collectionId === collectionId && candidate.source.sourceTrackId === entry.trackId);
      if (!track) return null;
      const artist = catalogArtists.get(track.artistId);
      if (!artist) return null;
      return { entry, track, artist, version: versionsForTrack(musicCatalog, track.id)[0] };
    })
    .filter((item): item is NonNullable<typeof item> => !!item)
    .slice(0, 3), [catalogArtists, crate, musicCatalog]);

  return (
    <StageScreen stage="briefing" scrollRef={scrollRef}>
      <View style={styles.hello}>
        <View style={styles.avatar}><Text style={{ fontSize: 24 }}>{settings.avatar}</Text></View>
        <View style={{ flex: 1 }}>
          <Kicker color={colors.ink}>{settings.nickname} · {LANE_INFO[settings.lane].label} lane</Kicker>
        </View>
        <Link href="/settings" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Grown-up settings" style={styles.gear}>
            <Text style={styles.settingsLabel}>SETTINGS</Text>
          </Pressable>
        </Link>
      </View>

      <View style={styles.brand}>
        <Text style={styles.brandTitle}>LISTENING{`\n`}REQUIRED</Text>
        <Text style={styles.brandSub}>YOUR MUSIC JOURNEY</Text>
      </View>
      <RoadDivider />

      {current ? (
        <View
          style={styles.routeCarousel}
          onLayout={(event) => setCarouselWidth(Math.round(event.nativeEvent.layout.width))}
        >
          {carouselWidth ? (
            <ScrollView
              ref={routeScrollRef}
              style={styles.routeScroller}
              horizontal
              pagingEnabled
              nestedScrollEnabled
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              contentOffset={{ x: startingRouteIndex * carouselWidth, y: 0 }}
              onMomentumScrollEnd={onRouteSwipeEnd}
              accessibilityLabel="Artist routes"
              accessibilityHint="Swipe left or right to browse artists"
            >
              {available.map((route) => {
                const lessons = route.lessonIds;
                const done = lessons.filter((id) => isContentExplored(explored, route.contentRef(id))).length;
                const next = lessons.find((id) => !isContentExplored(explored, route.contentRef(id)));
                const overviewComplete = route.requiresOverview ? isUnitOverviewComplete(acknowledgements, route.id) : true;
                return (
                  <View key={route.id} style={[styles.routePage, { width: carouselWidth }]}>
                    <SignPanel>
                      <View style={[styles.routeHeading, carouselWidth < 350 && styles.routeHeadingCompact]}>
                        <RouteBadge unitNumber={route.number} />
                        <View style={styles.routeTitle}>
                          <Text style={[type.h1, { color: colors.ink }, carouselWidth < 350 && styles.routeNameCompact]}>
                            {route.displayName}
                          </Text>
                          <Text style={[type.small, { color: colors.ink, fontWeight: '800' }]}>
                            {done} of {lessons.length} lessons explored
                          </Text>
                        </View>
                        {carouselWidth >= 350 ? <Monogram text={route.monogram} size={56} /> : null}
                      </View>
                      <View style={styles.progress} accessibilityLabel={`${done} of ${lessons.length} lessons explored`}>
                        {lessons.map((id) => (
                          <View
                            key={id}
                            style={[styles.segment, isContentExplored(explored, route.contentRef(id)) && styles.segmentDone]}
                          />
                        ))}
                      </View>
                      {next ? (
                        <SignButton
                          label={overviewComplete ? 'Continue your route →' : 'Start route briefing →'}
                          variant="ink"
                          onPress={() => overviewComplete
                            ? router.push(route.lessonHref(next))
                            : router.push(route.unitHref)}
                        />
                      ) : (
                        <SignButton label="Route explored ✓" variant="ink" disabled onPress={() => {}} />
                      )}
                      <SignButton
                        label={route.requiresOverview ? 'Open unit' : 'Open pack'}
                        variant="outline"
                        onPress={() => router.push(route.unitHref)}
                      />
                    </SignPanel>
                  </View>
                );
              })}
            </ScrollView>
          ) : null}
          <View style={styles.routeControls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous artist route"
              disabled={activeRouteIndex === 0}
              onPress={() => showRoute(activeRouteIndex - 1)}
              style={({ pressed }) => [styles.routeArrow, activeRouteIndex === 0 && styles.routeArrowDisabled, pressed && styles.routeArrowPressed]}
            >
              <Text style={styles.routeArrowText}>←</Text>
            </Pressable>
            <Text style={styles.routePosition} accessibilityLiveRegion="polite">
              ROUTE {activeRouteIndex + 1} OF {available.length} · SWIPE ↔
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next artist route"
              disabled={activeRouteIndex === available.length - 1}
              onPress={() => showRoute(activeRouteIndex + 1)}
              style={({ pressed }) => [styles.routeArrow, activeRouteIndex === available.length - 1 && styles.routeArrowDisabled, pressed && styles.routeArrowPressed]}
            >
              <Text style={styles.routeArrowText}>→</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <SignPanel>
          <Body>Units are being reviewed. Check back soon.</Body>
        </SignPanel>
      )}

      <View style={{ gap: space.sm }}>
        <Kicker color={colors.ink}>Music continuity · from your Crate</Kicker>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Saved guide music</Text>
        {musicContinuity.length === 0 ? (
          <MusicStatePanel
            state="empty"
            title="No catalog-linked Crate picks yet"
            message="Learning stays first. When you save an approved guide track, you can return to its verified local details here."
            action={{ label: 'Explore approved music', onPress: () => router.push('/explore') }}
          />
        ) : (
          musicContinuity.map(({ entry, track, artist, version }) => (
            <TrackRow
              key={entry.id}
              title={track.title}
              artist={artist.name}
              metadata="Saved from a learning route"
              monogram={artist.monogram ?? undefined}
              availability={versionAvailability(version)}
              onPress={() => router.push({ pathname: '/track/[trackId]', params: { trackId: track.id } })}
            />
          ))
        )}
      </View>

      <View style={styles.actions}>
        <SignButton label="Artist directory →" variant="paper" onPress={() => router.push('/units')} />
        <SignButton label={`My crate · ${crate.length} →`} variant="paper" onPress={() => router.push('/crate')} />
        <SignButton label="Family replay ↓" variant="paper" onPress={() => scrollRef.current?.scrollTo({ y: replayY.current, animated: true })} />
      </View>

      <View style={{ gap: space.sm }} onLayout={(event) => { replayY.current = event.nativeEvent.layout.y; }}>
        <Kicker color={colors.ink}>Family replay · private to this device</Kicker>
        {recent.length === 0 ? (
          <Text style={[type.small, { color: colors.ink }]}>
            Thoughts you save in a lesson show up here. Private to this device.
          </Text>
        ) : (
          recent.map((r) => {
            const unit = units.find((u) => u.id === r.unitId);
            const lesson = unit?.lessons.find((l) => l.id === r.lessonId);
            return (
              <SignPanel key={r.id}>
                <Text style={[type.small, { color: colors.muted }]}>
                  {unit?.displayName} · Lesson {lesson?.number}
                </Text>
                {r.feelings.length ? <Text style={[type.body, { fontWeight: '700' }]}>{r.feelings.join(' · ')}</Text> : null}
                {r.text ? <Body>“{r.text}”</Body> : null}
              </SignPanel>
            );
          })
        )}
      </View>
    </StageScreen>
  );
}

const styles = StyleSheet.create({
  hello: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.paper, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  gear: { minWidth: 48, minHeight: 48, borderWidth: 2, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
  settingsLabel: { color: colors.ink, fontSize: 10, fontWeight: '900' },
  brand: { alignItems: 'center', paddingVertical: space.sm },
  brandTitle: { color: colors.ink, fontSize: 46, lineHeight: 43, fontWeight: '900', letterSpacing: -2, textAlign: 'center' },
  brandSub: { color: colors.ink, fontSize: 14, fontWeight: '900', letterSpacing: 1.5, marginTop: space.sm },
  routeCarousel: { width: '100%', gap: space.sm },
  routeScroller: { height: 265 },
  routePage: { paddingHorizontal: 1 },
  routeHeading: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  routeHeadingCompact: { flexDirection: 'column', gap: space.xs, alignItems: 'stretch' },
  routeTitle: { flex: 1, minWidth: 0 },
  routeNameCompact: { fontSize: 22, lineHeight: 24 },
  routeControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  routeArrow: { width: 48, height: 48, borderWidth: 2, borderColor: colors.ink, borderRadius: 24, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  routeArrowDisabled: { opacity: 0.35 },
  routeArrowPressed: { backgroundColor: colors.yellowSoft },
  routeArrowText: { color: colors.ink, fontSize: 24, lineHeight: 28, fontWeight: '900' },
  routePosition: { flex: 1, color: colors.ink, fontSize: 11, fontWeight: '900', letterSpacing: 1, textAlign: 'center' },
  progress: { flexDirection: 'row', gap: 3, height: 10 },
  segment: { flex: 1, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.paper },
  segmentDone: { backgroundColor: colors.yellow },
  actions: { gap: space.sm },
});
