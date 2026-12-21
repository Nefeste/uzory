// из votchina: src/ui/dialog.tsx @ f35a9a5 — свои цвета, кнопки и выбор перед заливкой.
// Окно сообщения в виде игры. Системный Alert из React Native устав запрещает: в веб-сборке он не работает
// (docs/05-rules.md устава, «Код»).
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from '../i18n';
import { useSettings } from '../state/settings';
import { Button, Txt } from './components';

export interface Notice {
  title: string;
  text?: string;
  choice?: {
    accept: string; decline: string; onAccept: () => void;
    skip?: { label: string; checked: boolean; onChange: (v: boolean) => void };
    preview?: { label: string; title: string; caption: string; content: ReactNode };
  };
}

export function Dialog({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  return notice ? <Message notice={notice} onClose={onClose} /> : null;
}

function Message({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const preview = notice.choice?.preview;
  const skip = notice.choice?.skip;
  const { theme } = useSettings();
  const insets = useSafeAreaInsets();
  // В браузере окно может появиться между pointerdown на канве и click по новой кнопке.
  // Нужен собственный жест. Клавиатурный click (detail = 0) не требует указателя.
  const choosing = !!notice.choice;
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
  const actions = (
    <View style={styles.actions}>
      {notice.choice ? (
        <>
          {skip ? (
            <Pressable accessibilityRole="checkbox" accessibilityLabel={skip.label}
              aria-checked={skip.checked} testID="dialog-skip-confirm"
              onPress={() => skip.onChange(!skip.checked)}
              style={({ pressed }) => [styles.option, { opacity: pressed ? 0.7 : 1 }]}>
              <View style={[styles.square, { borderColor: skip.checked ? theme.accent : theme.textDim },
                skip.checked && { backgroundColor: theme.accent }]}>
                {skip.checked ? <View style={[styles.mark, { borderColor: theme.accentText }]} /> : null}
              </View>
              <Txt style={styles.optionLabel}>{skip.label}</Txt>
            </Pressable>
          ) : null}
          <Button label={notice.choice.accept} lines={2} onPress={notice.choice.onAccept} testID="dialog-accept" />
          <Button label={notice.choice.decline} lines={2} kind="secondary" onPress={onClose} testID="dialog-decline" />
          {preview && !expanded ? (
            <Button small kind="ghost" label={preview.label} onPress={() => setExpanded(true)} testID="dialog-preview" />
          ) : null}
        </>
      ) : <Button label={T.common.ok} onPress={onClose} testID="dialog-ok" />}
    </View>
  );
  const back = () => setExpanded(false);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={expanded ? back : onClose}>
      {expanded && preview ? (
        <View style={[styles.preview, { backgroundColor: theme.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}
          testID="dialog">
          <View style={styles.heading}>
            <Button small kind="ghost" label={T.common.back} onPress={back} testID="preview-back" />
            <Txt title style={[styles.title, { flex: 1 }]}>{preview.title}</Txt>
          </View>
          <Txt style={styles.caption}>{preview.caption}</Txt>
          {preview.content}
          <View style={styles.bottom}>
            <Txt style={styles.text}>{notice.text}</Txt>
            {actions}
          </View>
        </View>
      ) : (
        <>
          <Pressable style={styles.backdrop} onPress={onClose} />
          <View style={styles.center} pointerEvents="box-none">
            <View style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.border, marginBottom: insets.bottom }]} testID="dialog">
              <Txt title style={styles.title}>{notice.title}</Txt>
              {notice.text ? <Txt dim style={styles.text}>{notice.text}</Txt> : null}
              {actions}
            </View>
          </View>
        </>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  center: { flex: 1, justifyContent: 'center', padding: 22 },
  box: { width: '100%', maxWidth: 480, alignSelf: 'center', borderRadius: 18, borderWidth: 1, padding: 18, gap: 8, elevation: 6 },
  title: { fontSize: 19 },
  preview: { flex: 1, gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  caption: { fontSize: 15, textAlign: 'center', paddingHorizontal: 10 },
  bottom: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 16 },
  text: { fontSize: 14, lineHeight: 20 },
  actions: { gap: 8, marginTop: 8 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  optionLabel: { flexShrink: 1, fontSize: 15 },
  square: { width: 22, height: 22, borderRadius: 5, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 7, height: 13, borderBottomWidth: 2.5, borderRightWidth: 2.5, marginBottom: 3, transform: [{ rotate: '45deg' }] },
});
