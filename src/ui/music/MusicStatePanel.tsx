import { Text, View } from 'react-native';
import { SignButton } from '../signage/SignButton';
import { SignPanel } from '../signage/SignPanel';
import { colors, type } from '../theme';
import { MUSIC_STATE_COPY, type MusicStatePanelState } from './model';

export function MusicStatePanel({
  state,
  title,
  message,
  action,
}: {
  state: MusicStatePanelState;
  title?: string;
  message?: string;
  action?: { label: string; onPress: () => void };
}) {
  const copy = MUSIC_STATE_COPY[state];
  const isAlert = state === 'error' || state === 'offline' || state === 'restricted';

  return (
    <View
      accessibilityLiveRegion={isAlert ? 'polite' : 'none'}
      accessibilityRole={isAlert ? 'alert' : undefined}
      accessibilityState={{ busy: state === 'loading' }}
    >
      <SignPanel title={title ?? copy.title} tone={copy.tone}>
        <Text style={[type.body, { color: colors.ink }]}>{message ?? copy.message}</Text>
        {action ? <SignButton label={action.label} onPress={action.onPress} variant="outline" /> : null}
      </SignPanel>
    </View>
  );
}
