// Библиотека (docs/specs/2026-09-library.md, «Библиотека»): коллекции рядами по восемь превью
// с прокруткой вбок и кнопкой «Все»; порядок коллекций — docs/09-content.md, §1. Вверху — «Тайна»
// (issue 117, А): выбор размера, а пока начатая «тайна» не закончена — «Продолжить тайну».
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import type { CollectionId } from '../engine/library';
import { mysteryPool, pickMystery } from '../engine/mystery';
import type { PackPicture } from '../engine/pack';
import { stitchable } from '../engine/pattern';
import { T } from '../i18n';
import { percentOf, useCatalog } from '../state/catalog';
import { patternByKey, patternOf } from '../state/library';
import { useSettings } from '../state/settings';
import { Button, Card, Screen, Txt } from '../ui/components';
import { PicTile } from '../ui/PicTile';

/** Превью в ряду коллекции. */
export const ROW_TILES = 8;
const TILE = 112;

// Случайные числа живут до следующего выбора, сами работы открываются только по нажатию.
const draw = (skip: readonly string[] = []) => ({ S: Math.random(), M: Math.random(), L: Math.random(), skip });

export function LibraryScreen({ onBack, onOpen, onCollection, onMystery }: {
  onBack: () => void;
  onOpen: (pic: PackPicture) => void;
  onCollection: (id: CollectionId) => void;
  /** «Тайна»: новая работа по картинке `pic` или продолжение начатой */
  onMystery: (pic: PackPicture, workId?: string) => void;
}) {
  const { theme } = useSettings();
  const cat = useCatalog();
  const [roll, setRoll] = useState(() => draw());

  // одна «тайна» за раз: пока начатая не закончена, кнопка ведёт к ней
  const open = cat?.works.find((w) => w.mystery && !w.finished);
  const openPic = open ? patternByKey(open.pattern)?.pic : undefined;
  const inProgress = !!openPic;
  const offers = useMemo(() => {
    if (!cat || inProgress) return [];
    const started = new Set(cat.works.map((w) => w.pattern.slice(0, w.pattern.lastIndexOf('@'))));
    return (['S', 'M', 'L'] as const).map((size) => {
      const pool = mysteryPool(cat.pictures, size, {
        // Та же доступность, что и на карточке картинки, в том числе в сборке для проверки.
        access: (p) => (cat.locked(p) ? 'locked' : cat.access(p) === 'locked' ? 'plus' : cat.access(p)),
        hasWork: (p) => started.has(p.id),
        dailyId: cat.dailyId,
      });
      const pic = pickMystery(pool, () => roll[size], roll.skip);
      return { size, pic, total: pic ? stitchable(patternOf(pic)) : 0, more: pool.length > 1 };
    });
  }, [cat, inProgress, roll]);
  const mystery = (
    <Card style={styles.mystery} testID="mystery">
      <View style={styles.offerTitle}>
        <Txt title style={styles.h}>{T.mystery.title}</Txt>
        {offers.some((o) => o.more) ? (
          <Button small kind="ghost" label={T.mystery.other} testID="mystery-other"
            onPress={() => setRoll(draw(offers.flatMap((o) => o.pic ? [o.pic.id] : [])))} />
        ) : null}
      </View>
      {open && openPic ? (
        <>
          <Txt dim>{T.mystery.resume}</Txt>
          <Button label={T.mystery.continue(percentOf(open))} onPress={() => onMystery(openPic, open.id)} testID="mystery-continue" />
        </>
      ) : offers.some((o) => o.pic) ? (
        <>
          <Txt dim>{T.mystery.note}</Txt>
          <View style={styles.sizes}>
            {offers.map(({ size, pic, total }) => pic ? (
              <Button key={size} kind="secondary" small lines={2} label={T.mystery.offer(size, total)}
                onPress={() => onMystery(pic)} testID={`mystery-${size}`} style={styles.size} />
            ) : null)}
          </View>
        </>
      ) : <Txt dim testID="mystery-none">{T.mystery.none}</Txt>}
    </Card>
  );
  return (
    <Screen title={T.library.title} onBack={onBack}>
      {!cat ? <ActivityIndicator style={styles.wait} color={theme.accent} /> : (
        <FlatList data={cat.collections} keyExtractor={(c) => c.id} contentContainerStyle={styles.list} testID="library"
          // ряд коллекции — восемь превью: сразу — ряды первого экрана, дальше — по прокрутке
          initialNumToRender={4} windowSize={5}
          ListHeaderComponent={mystery}
          ListEmptyComponent={<Txt dim>{T.library.none}</Txt>}
          renderItem={({ item }) => (
            <View style={styles.row} testID={`lib-${item.id}`}>
              <View style={styles.head}>
                <View style={styles.headText}>
                  <Txt title style={styles.h}>{T.library.collections[item.id]}</Txt>
                  <Txt dim style={styles.count}>{T.library.count(item.pictures.length)}</Txt>
                </View>
                <Button small kind="ghost" label={T.library.all} onPress={() => onCollection(item.id)} testID={`lib-all-${item.id}`} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
                {item.pictures.slice(0, ROW_TILES).map((p) => {
                  const w = cat.workOf(p);
                  return (
                    <PicTile key={p.id} pic={p} size={TILE} done={cat.done(p)} percent={w && !w.finished ? percentOf(w) : undefined}
                      isNew={cat.isNew(p)} plus={cat.plusOnly(p)} onPress={() => onOpen(p)} testID={`tile-${p.id}`} />
                  );
                })}
              </ScrollView>
            </View>
          )} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wait: { margin: 24 },
  mystery: { marginHorizontal: 16, gap: 8 },
  offerTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  size: { flexGrow: 1, flexBasis: 'auto', minWidth: 90, minHeight: 56, paddingHorizontal: 2 },
  list: { paddingVertical: 12, gap: 18 },
  row: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  headText: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  h: { fontSize: 20 },
  count: { fontSize: 13 },
  tiles: { paddingHorizontal: 16, gap: 10 },
});
