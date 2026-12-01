import { Text, View } from 'react-native';
import { usePlaybackStore } from '../../stores/playback-store';
import { MusicStatePanel, TrackRow } from '../../ui/music';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

export default function PlaybackQueue() {
  const queue = usePlaybackStore((state) => state.queue);
  const queueIndex = usePlaybackStore((state) => state.queueIndex);
  const playQueueIndex = usePlaybackStore((state) => state.playQueueIndex);
  const removeFromQueue = usePlaybackStore((state) => state.removeFromQueue);
  const clear = usePlaybackStore((state) => state.clear);

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>One session · revalidated before advance</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Queue</Text>
      </View>
      <RoadDivider />
      {!queue.length ? (
        <MusicStatePanel state="empty" title="Queue is empty" message="No playback items are waiting. Educational lesson order is unchanged." />
      ) : (
        queue.map((item, index) => (
          <SignPanel key={item.id} title={index === queueIndex ? 'Current item' : `Queue item ${index + 1}`}>
            <TrackRow
              title={item.display.title}
              artist={item.display.artist}
              metadata={item.providerId === 'mock' ? 'Development mock · no audio' : 'Exact external destination'}
              selected={index === queueIndex}
              onPress={() => void playQueueIndex(index)}
            />
            <SignButton label="Remove from queue" variant="ghost" onPress={() => removeFromQueue(item.id)} />
          </SignPanel>
        ))
      )}
      {queue.length ? <SignButton label="Clear playback session" variant="danger" onPress={clear} /> : null}
    </Screen>
  );
}
