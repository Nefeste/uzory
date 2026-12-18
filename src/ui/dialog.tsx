// из votchina: src/ui/dialog.tsx @ f35a9a5 — свои цвета, кнопки и выбор перед заливкой.
// Окно сообщения в виде игры. Системный Alert из React Native устав запрещает: в веб-сборке он не работает
// (docs/05-rules.md устава, «Код»).
import { useLayoutEffect } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from '../i18n';
import { useSettings } from '../state/settings';
import { Button, Txt } from './components';

export interface Notice {
  title: string;
  text?: string;
  choice?: { accept: string; decline: string; onAccept: () => void };
}

export function Dialog({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  const { theme } = useSettings();
  const insets = useSafeAreaInsets();
  // В браузере окно может появиться между pointerdown на канве и click по новой кнопке.
  // Нужен собственный жест. Клавиатурный click (detail = 0) не требует указателя.
  const choosing = !!notice?.choice;
  useLayoutEffect(() => {
    if (!choosing || Platform.OS !== 'web') return;
    const guard = (event: MouseEvent) => {
      if (event.detail > 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const enable = () => window.removeEventListener('click', guard, true);
    window.addEventListener('click', guard, true);
    window.addEventListener('pointerdown', enable, { once: true, capture: true });
    return () => {
      enable();
      window.removeEventListener('pointerdown', enable, true);
    };
  }, [choosing]);
  if (!notice) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.center} pointerEvents="box-none">
        <View style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.border, marginBottom: insets.bottom }]} testID="dialog">
          <Txt title style={styles.title}>{notice.title}</Txt>
          {notice.text ? <Txt dim style={styles.text}>{notice.text}</Txt> : null}
          <View style={styles.actions}>
            {notice.choice ? (
              <>
                <Button label={notice.choice.accept} lines={2} onPress={notice.choice.onAccept} testID="dialog-accept" />
                <Button label={notice.choice.decline} lines={2} kind="secondary" onPress={onClose} testID="dialog-decline" />
              </>
            ) : <Button label={T.common.ok} onPress={onClose} testID="dialog-ok" />}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  center: { flex: 1, justifyContent: 'center', padding: 22 },
  box: { width: '100%', maxWidth: 480, alignSelf: 'center', borderRadius: 18, borderWidth: 1, padding: 18, gap: 8, elevation: 6 },
  title: { fontSize: 19 },
  text: { fontSize: 14, lineHeight: 20 },
  actions: { gap: 8, marginTop: 8 },
});
