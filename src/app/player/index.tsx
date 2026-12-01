import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { runtimeIsDevelopment } from '../../music/playback/runtime';
import { usePlaybackStore } from '../../stores/playback-store';
import { MusicArtwork, MusicStatePanel, PlaybackControls, type PlaybackControlId } from '../../ui/music';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

const formatTime = (milliseconds: number | null) => {
  if (milliseconds === null) return 'Not observable';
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
      <Screen>
        <Kicker color={colors.ink}>Playback shell</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Player</Text>
        <MusicStatePanel
          state="empty"
          title="Nothing is playing"
          message="Lessons, Crate entries, and educational progress still work without a playback session."
        />
        {runtimeIsDevelopment ? (
          <SignPanel tone="warning" title="Development only">
            <Text style={[type.body, { color: colors.ink }]}>Load the deterministic no-audio fixture to inspect the player and mini-player.</Text>
            <SignButton label="Load development mock" onPress={startDevelopmentFixture} disabled={!playback.context} />
          </SignPanel>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>{playback.providerId === 'mock' ? 'Development mock · no audio' : 'Playback session'}</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Player</Text>
      </View>
      <RoadDivider />
      <View style={{ alignItems: 'center', gap: space.md }}>
        <MusicArtwork monogram={item.display.monogram ?? item.display.artist.slice(0, 2).toUpperCase()} size={192} />
        <View style={{ alignItems: 'center', gap: space.xs }}>
          <Text style={[type.h1, { color: colors.ink, textAlign: 'center' }]}>{item.display.title}</Text>
          <Text style={[type.body, { color: colors.ink, textAlign: 'center' }]}>{item.display.artist}</Text>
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
      <SignPanel title="Observed state">
        <Text style={[type.body, { color: colors.ink }]}>Status: {playback.status.replaceAll('-', ' ')}</Text>
        <Text style={[type.body, { color: colors.ink }]}>Position: {formatTime(playback.positionMs)}</Text>
        <Text style={[type.body, { color: colors.ink }]}>Duration: {formatTime(playback.durationMs)}</Text>
        {isExternal ? (
          <Text style={[type.small, { color: colors.danger, fontWeight: '800' }]}>The other app controls playback. This app does not claim that the recording played or completed.</Text>
        ) : null}
      </SignPanel>
      {playback.providerId === 'mock' ? (
        <SignButton label="Advance mock by 30 seconds" variant="yellow" onPress={() => playback.advanceDevelopmentMock(30_000)} />
      ) : null}
      <SignButton label={`Open queue (${playback.queue.length})`} variant="outline" onPress={() => router.push('/player/queue')} />
      <SignButton label="Return to Listen" variant="outline" onPress={() => router.replace('/')} />
      <SignButton label="Clear playback session" variant="ghost" onPress={playback.clear} />
    </Screen>
  );
}
