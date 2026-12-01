import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import {
  PROVIDER_LABELS,
  buildSearchUrl,
  effectivePreferredProvider,
  isAllowedUrl,
  type Provider,
} from '../lib/links';
import { useFamilyStore } from '../stores/family-store';
import { Button, Kicker } from '../ui/primitives';
import { colors, space, type } from '../ui/theme';

export type ProviderSearchRequest = {
  query: string;
  heading: string;
  guidance: string;
  caregiverNote?: string | null;
};

/**
 * A shared confirmation for changing external search results. Launching a
 * search never resolves a normalized recording or records playback.
 */
export function ProviderSearchSheet({
  request,
  onClose,
}: {
  request: ProviderSearchRequest | null;
  onClose: () => void;
}) {
  const providers = useFamilyStore((state) => state.settings?.providers ?? []);
  const preferredProvider = useFamilyStore((state) => state.settings?.preferredProvider);
  const preferred = effectivePreferredProvider(providers, preferredProvider);
  const [error, setError] = useState<string | null>(null);
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [lastRequest, setLastRequest] = useState(request);
  if (request !== lastRequest) {
    setLastRequest(request);
    setShowAlternatives(false);
  }

  const close = () => {
    setError(null);
    onClose();
  };

  const open = async (provider: Provider) => {
    if (!request) return;
    const url = buildSearchUrl(provider, request.query);
    if (!isAllowedUrl(url, providers)) {
      setError('That music service is not turned on for this family.');
      return;
    }
    try {
      if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
      else await Linking.openURL(url);
      setError(null);
      onClose();
    } catch {
      setError(
        `Could not open ${PROVIDER_LABELS[provider]}. Your local lessons and catalog still work; check your connection and try again.`,
      );
    }
  };

  return (
    <Modal visible={!!request} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close external search" />
      <View style={styles.sheet} accessibilityViewIsModal>
        {request ? (
          <>
            <Kicker>External provider search</Kicker>
            <Text style={[type.h2, { color: colors.ink }]}>{request.heading}</Text>
            <Text style={[type.small, { color: colors.muted }]}>{request.guidance}</Text>
            {request.caregiverNote ? (
              <Text style={[type.small, { color: colors.ink }]}>Note: {request.caregiverNote}</Text>
            ) : null}
            {providers.length === 0 ? (
              <Text style={[type.small, { color: colors.danger }]} accessibilityRole="alert">
                No music services are turned on. A grown-up can add one in Settings.
              </Text>
            ) : preferred && !showAlternatives ? (
              <>
                <Button label={`Continue to ${PROVIDER_LABELS[preferred]}`} onPress={() => void open(preferred)} />
                {providers.length > 1 ? (
                  <Button label="Use a different service" variant="ghost" onPress={() => setShowAlternatives(true)} />
                ) : null}
              </>
            ) : (
              providers.map((provider) => (
                <Button
                  key={provider}
                  label={`Search ${PROVIDER_LABELS[provider]}`}
                  onPress={() => void open(provider)}
                />
              ))
            )}
            {error ? (
              <Text style={[type.small, { color: colors.danger }]} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <Button label="Not now" variant="ghost" onPress={close} />
          </>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: colors.paper,
    padding: space.lg,
    paddingBottom: space.xl,
    gap: space.md,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
});
