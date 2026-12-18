// Полоса нитей (docs/specs/2026-09-canvas.md, «Полоса нитей»): кружок цвета с номером,
// под ним — сколько клеток осталось; выбранная — с кольцом цвета текста (кольцо кумачом терялось
// на красных нитях, разбор оформления 31.10.2026, Б6); готовые нити смещаем только в прокручиваемой полосе.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { digitOn } from '../engine/color';
import { hex, type Thread } from '../engine/pattern';
import { FONT_MAX } from '../ui/components';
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
  const { theme } = useSettings();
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
      {order.map((t) => {
        const th = threads[t];
        const done = left[t] === 0;
        const on = t === selected;
        return (
          <Animated.View key={t} layout={LinearTransition.duration(250)}>
          <Pressable onPress={() => onSelect(t)} onLongPress={() => onLong(t)} style={styles.item}
            accessibilityRole="button" accessibilityLabel={`${t + 1} ${th.name}`} testID={`thread-${t + 1}`}>
            <View style={[styles.ring, { borderColor: on ? theme.text : 'transparent' }]}>
              <View style={[styles.dot, { backgroundColor: hex(th.rgb), borderColor: theme.border }]}>
                <Text maxFontSizeMultiplier={FONT_MAX} style={[styles.num, { color: hex(digitOn(th.rgb)) }]}>{done ? '✓' : t + 1}</Text>
              </View>
            </View>
            <Text maxFontSizeMultiplier={FONT_MAX} style={[styles.left, { color: theme.textDim }]}>{done ? ' ' : left[t]}</Text>
          </Pressable>
          </Animated.View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: THREAD_PADDING, gap: 0 },
  item: { width: ITEM, alignItems: 'center', paddingVertical: 4 },
  ring: { borderWidth: 3, borderRadius: 27, padding: 2 },
  dot: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  num: { fontSize: 17, fontFamily: FONTS.bold },
  // остаток — не мельче 13 sp, как номера (docs/08-game-design.md, «Для старшей аудитории»; Б13)
  left: { fontSize: 13, marginTop: 2, fontFamily: FONTS.body },
});
