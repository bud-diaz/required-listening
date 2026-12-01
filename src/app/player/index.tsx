import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { runtimeIsDevelopment } from '../../music/playback/runtime';
import { usePlaybackStore } from '../../stores/playback-store';
import { MusicArtwork, MusicStatePanel, PlaybackControls, type PlaybackControlId } from '../../ui/music';
import { MusicScreen, RoundIconButton } from '../../ui/music/ShowcaseUI';
import { colors, semanticColors, space } from '../../ui/theme';

const formatTime = (milliseconds: number | null) => {
  if (milliseconds === null) return '—:—';
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export default function Player() {
  const playback = usePlaybackStore();
  const item = playback.activeItem;
  const isExternal = playback.status === 'external-handoff-launched';
  const presentationState = playback.providerId === 'mock'
    ? 'mock' as const
    : isExternal
      ? 'external-handoff' as const
      : playback.status === 'playing'
        ? 'observed-playing' as const
        : 'observed-paused' as const;
  const controls = {
    previous: playback.capabilities.queue && playback.queueIndex !== null && playback.queueIndex > 0,
    'seek-back': playback.capabilities.seek,
    'play-pause': playback.status === 'playing' ? playback.capabilities.pause : playback.capabilities.resume,
    'seek-forward': playback.capabilities.seek,
    next: playback.capabilities.queue && playback.queueIndex !== null && playback.queueIndex + 1 < playback.queue.length,
  };

  const onControl = (control: PlaybackControlId) => {
    if (control === 'previous') void playback.previous();
    if (control === 'next') void playback.next();
    if (control === 'play-pause') void (playback.status === 'playing' ? playback.pause() : playback.resume());
    if (control === 'seek-back') void playback.seek(Math.max(0, (playback.positionMs ?? 0) - 15_000));
    if (control === 'seek-forward') void playback.seek((playback.positionMs ?? 0) + 15_000);
  };

  const startDevelopmentFixture = () => {
    if (!runtimeIsDevelopment || !playback.context) return;
    void playback.play({
      id: 'development-mock-signal-check',
      catalogTrackId: 'track:development:signal-check',
      trackVersionId: 'version:development:signal-check',
      display: { title: 'Signal Check', artist: 'Listening Required Lab', monogram: 'LR' },
      providerId: 'mock',
      context: playback.context,
      eligibilitySnapshotRevision: 'development-fixture',
      source: 'development-fixture',
      mockDurationMs: 180_000,
    });
  };

  if (!item) {
    return (
      <MusicScreen dark>
        <StatusBar style="light" />
        <View style={styles.playerHeader}>
          <RoundIconButton label="Go back" glyph="‹" inverse onPress={() => router.back()} />
          <Text style={styles.playingFrom}>NOW PLAYING</Text>
          <View style={styles.headerSpacer} />
        </View>
        <MusicStatePanel
          state="empty"
          title="Nothing is playing"
          message="Open an approved track or a lesson listening selection to begin."
        />
        {runtimeIsDevelopment ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Load development mock"
            disabled={!playback.context}
            onPress={startDevelopmentFixture}
            style={({ pressed }) => [styles.yellowButton, pressed && styles.pressed, !playback.context && styles.disabled]}
          >
            <Text style={styles.yellowButtonText}>LOAD DEVELOPMENT MOCK</Text>
          </Pressable>
        ) : null}
      </MusicScreen>
    );
  }

  const progress = playback.positionMs !== null && playback.durationMs
    ? Math.min(1, Math.max(0, playback.positionMs / playback.durationMs))
    : 0;

  return (
    <MusicScreen dark>
      <StatusBar style="light" />
      <View style={styles.playerHeader}>
        <RoundIconButton label="Go back" glyph="⌄" inverse onPress={() => router.back()} />
        <View style={styles.playingCopy}>
          <Text style={styles.playingFrom}>PLAYING FROM</Text>
          <Text style={styles.playingContext}>{item.educationalRef ? 'Listen & Learn' : 'The Crate'}</Text>
        </View>
        <RoundIconButton label="Open queue" glyph="•••" inverse onPress={() => router.push('/player/queue')} />
      </View>

      <View style={styles.artworkWrap}>
        <MusicArtwork monogram={item.display.monogram ?? item.display.artist.slice(0, 2).toUpperCase()} size={320} />
      </View>

      <View style={styles.trackHeading}>
        <View style={styles.trackHeadingCopy}>
          <Text numberOfLines={2} style={styles.title}>{item.display.title}</Text>
          <Text numberOfLines={1} style={styles.artist}>{item.display.artist}</Text>
        </View>
        <Text style={styles.heart}>♡</Text>
      </View>

      <View style={styles.timeline}>
        <View style={styles.timelineTrack}><View style={[styles.timelineValue, { width: `${progress * 100}%` }]} /></View>
        <View style={styles.timeRow}>
          <Text style={styles.time}>{formatTime(playback.positionMs)}</Text>
          <Text style={styles.time}>{formatTime(playback.durationMs)}</Text>
        </View>
      </View>

      {playback.status === 'blocked' || playback.status === 'error' ? (
        <MusicStatePanel
          state={playback.status === 'blocked' ? 'restricted' : 'error'}
          title={playback.status === 'blocked' ? 'Playback blocked' : 'Playback unavailable'}
          message={playback.message ?? undefined}
        />
      ) : null}

      <PlaybackControls
        state={presentationState}
        capabilities={controls}
        isPlaying={playback.status === 'playing'}
        onControl={onControl}
      />

      <View style={styles.actionRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Open playback queue" onPress={() => router.push('/player/queue')} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>☷  QUEUE ({playback.queue.length})</Text>
        </Pressable>
        {item.educationalRef ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Return to Listen and Learn" onPress={() => router.back()} style={styles.learnButton}>
            <Text style={styles.learnButtonText}>▣  LISTEN &amp; LEARN</Text>
          </Pressable>
        ) : null}
      </View>

      {isExternal ? <Text style={styles.notice}>The other app controls playback. Listening state is not visible here.</Text> : null}
      {playback.providerId === 'mock' ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Advance mock by 30 seconds" onPress={() => playback.advanceDevelopmentMock(30_000)}>
          <Text style={styles.devAction}>ADVANCE MOCK BY 30 SECONDS</Text>
        </Pressable>
      ) : null}
    </MusicScreen>
  );
}

const styles = StyleSheet.create({
  playerHeader: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  playingCopy: { alignItems: 'center', gap: 1 },
  playingFrom: { color: '#81C5E0', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  playingContext: { color: colors.paper, fontSize: 14, fontWeight: '800' },
  headerSpacer: { width: 48 },
  artworkWrap: { alignItems: 'center' },
  trackHeading: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  trackHeadingCopy: { flex: 1, gap: 4 },
  title: { color: colors.paper, fontSize: 26, lineHeight: 30, fontWeight: '900' },
  artist: { color: semanticColors.text.playerMuted, fontSize: 17 },
  heart: { color: colors.paper, fontSize: 36, fontWeight: '300' },
  timeline: { gap: 7 },
  timelineTrack: { height: 5, overflow: 'hidden', borderRadius: 3, backgroundColor: '#555550' },
  timelineValue: { height: 5, borderRadius: 3, backgroundColor: colors.yellow },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: semanticColors.text.playerMuted, fontSize: 11 },
  actionRow: { flexDirection: 'row', gap: 9 },
  secondaryButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#777772', borderRadius: 10 },
  secondaryButtonText: { color: colors.paper, fontSize: 11, fontWeight: '900' },
  learnButton: { flex: 1.35, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.yellow },
  learnButtonText: { color: colors.ink, fontSize: 11, fontWeight: '900' },
  notice: { color: semanticColors.text.playerMuted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  devAction: { color: colors.yellow, fontSize: 11, fontWeight: '900', textAlign: 'center', padding: 10 },
  yellowButton: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: colors.yellow },
  yellowButtonText: { color: colors.ink, fontSize: 12, fontWeight: '900' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.35 },
});
