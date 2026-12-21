// Полоса нитей (docs/specs/2026-09-canvas.md, «Полоса нитей»): кружок цвета с номером,
// под ним — сколько клеток осталось; выбранная — с кольцом цвета текста (кольцо кумачом терялось
// на красных нитях, разбор оформления 31.10.2026, Б6); готовые нити смещаем только в прокручиваемой полосе.
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { digitOn } from '../engine/color';
import { hex, type Thread } from '../engine/pattern';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from '../i18n';
import { threadLabel } from '../i18n/threadLabel';
import { Button, FONT_MAX, Txt } from '../ui/components';
import { FONTS } from '../ui/theme';
import { useSettings } from '../state/settings';
import { threadOrder, THREAD_ITEM as ITEM, THREAD_PADDING } from './threadOrder';

export function ThreadBar({ threads, left, selected, stay, onSelect, onLong }: {
  threads: Thread[];
  left: ArrayLike<number>;
  selected: number;
  /** В длинном ряду готовая нить ещё секунду видна на прежнем месте с ✓. */
  stay?: number | null;
  onSelect: (t: number) => void;
  onLong: (t: number) => void;
}) {
  const scroll = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const order = threadOrder(left, width, stay);
  const pos = order.indexOf(selected);

  useEffect(() => {
    if (pos >= 0) scroll.current?.scrollTo({ x: Math.max(0, pos * ITEM - ITEM * 2), animated: true });
  }, [pos, width]);

  // в браузере колёсико мыши листает полосу вбок; тачпад листает её сам
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = (scroll.current as unknown as { getScrollableNode?: () => HTMLElement } | null)?.getScrollableNode?.();
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID="threads">
      {order.map((t) => (
        <Animated.View key={t} layout={LinearTransition.duration(250)}>
          <Spool thread={threads[t]} index={t} active={t === selected} count={left[t]}
            onSelect={onSelect} onLong={onLong} testID={`thread-${t + 1}`} />
        </Animated.View>
      ))}
    </ScrollView>
  );
}

function Spool({ thread, index, active, count, onSelect, onLong, testID, disabled }: {
  thread: Thread; index: number; active: boolean; count: number; testID: string; disabled?: boolean;
  onSelect: (t: number) => void; onLong?: (t: number) => void;
}) {
  const { theme } = useSettings();
  return (
    <Pressable onPress={() => onSelect(index)} onLongPress={onLong ? () => onLong(index) : undefined}
      disabled={disabled} style={styles.item} accessibilityRole="button" accessibilityState={{ selected: active, disabled }}
      accessibilityLabel={T.stitch.spool(index + 1, threadLabel(thread), count)} testID={testID}>
      <View style={[styles.ring, { borderColor: active ? theme.text : 'transparent' }]}>
        <View style={[styles.dot, { backgroundColor: hex(thread.rgb), borderColor: theme.border }]}>
          <Text maxFontSizeMultiplier={FONT_MAX} style={[styles.num, { color: hex(digitOn(thread.rgb)) }]}>{count ? index + 1 : '✓'}</Text>
        </View>
      </View>
      <Text maxFontSizeMultiplier={FONT_MAX} style={[styles.left, { color: theme.textDim }]}>{count || ' '}</Text>
    </Pressable>
  );
}

/** Видна только для прокручиваемой полосы. В окне номера всегда на своих местах. */
export function AllThreads({ threads, left, selected, open, setOpen, onSelect, autoNext }: {
  threads: Thread[]; left: ArrayLike<number>; selected: number; autoNext: boolean;
  open: boolean; setOpen: (value: boolean) => void; onSelect: (t: number) => void;
}) {
  const { theme } = useSettings();
  const insets = useSafeAreaInsets();
  const active = threads[selected];
  const close = () => setOpen(false);
  return (
    <>
      <Pressable accessibilityRole="button" testID="all-threads" onPress={() => setOpen(true)}
        accessibilityLabel={T.stitch.showThreads(selected + 1, threads.length)} accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.all, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.8 : 1 }]}>
        <View style={[styles.badge, { backgroundColor: hex(active.rgb), borderColor: theme.border }]}>
          <Txt bold style={{ fontSize: 14, color: hex(digitOn(active.rgb)) }} testID="active-thread">{selected + 1}</Txt>
        </View>
        <Txt bold style={styles.allText}>{T.stitch.allThreads(threads.length)}</Txt>
      </Pressable>
      {open ? (
        <Modal visible transparent animationType="fade" onRequestClose={close}>
          <Pressable style={styles.backdrop} onPress={close} />
          <View pointerEvents="box-none" style={[styles.center, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
            <View style={[styles.sheet, { backgroundColor: theme.surface }]} testID="thread-picker">
              <View style={styles.heading}>
                <Txt title style={styles.title}>{T.stitch.threadList}</Txt>
                <Button small kind="ghost" label={T.stitch.close} onPress={close} testID="threads-close" />
              </View>
              <Txt style={styles.description}>{T.stitch.current(selected + 1, threadLabel(active))}</Txt>
              <ScrollView contentContainerStyle={styles.grid}>
                {threads.map((thread, i) => (
                  <Spool key={i} thread={thread} index={i} active={i === selected} count={left[i]}
                    disabled={autoNext && !left[i]} testID={`pick-thread-${i + 1}`}
                    onSelect={(t) => { close(); onSelect(t); }} />
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  all: { flexDirection: 'row', alignItems: 'center', minHeight: 42, marginLeft: 6, marginBottom: 4, paddingLeft: 5,
    paddingRight: 10, gap: 5, borderRadius: 21, borderWidth: 1 },
  badge: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 15, borderWidth: StyleSheet.hairlineWidth },
  allText: { fontSize: 14 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 12 },
  sheet: { maxHeight: '100%', width: '100%', maxWidth: 480, alignSelf: 'center', padding: 12, borderRadius: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 20, flexShrink: 1 },
  description: { fontSize: 15, marginVertical: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  row: { paddingHorizontal: THREAD_PADDING, gap: 0 },
  item: { width: ITEM, alignItems: 'center', paddingVertical: 4 },
  ring: { borderWidth: 3, borderRadius: 27, padding: 2 },
  dot: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  num: { fontSize: 17, fontFamily: FONTS.bold },
  // остаток — не мельче 13 sp, как номера (docs/08-game-design.md, «Для старшей аудитории»; Б13)
  left: { fontSize: 13, marginTop: 2, fontFamily: FONTS.body },
});
