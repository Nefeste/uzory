// Главная (docs/08-game-design.md, «Экраны»; docs/specs/2026-09-library.md, «Главная»): картинка
// дня — при первом запуске на её месте первая картинка; «Продолжить» — последняя начатая работа;
// «Библиотека», «Мои работы», «Календарь»; настройки в углу. В сборках 0.x внизу — проверки
// для владельца: «Лист узоров», «Свой узор» (в вебе), «Замер», «Файл работы».
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { shortOrnament } from '../engine/shortOrnament';
import { clothRgb, workCanvas } from '../engine/looks';
import type { PackPicture } from '../engine/pack';
import { estimateMinutes } from '../engine/pattern';
import { T } from '../i18n';
import { previewUri } from '../render/preview';
import { dailyCalendar, FIRST_PICTURE, patternByKey, patternOf, pictureById, useLibrary } from '../state/library';
import { useNet } from '../state/net';
import { PHOTO_PICK } from '../state/photo';
import { usePlayer } from '../state/player';
import { useSettings } from '../state/settings';
import { hideSplash } from '../state/splash';
import { loadSavedIndex, type WorkEntry, workStitched } from '../state/works';
import { Button, Card, Screen, Txt } from '../ui/components';
import { SvetlitsaCard } from '../ui/SvetlitsaCard';
import { APP_BUILD, APP_VERSION, INTERNAL } from '../version';

/** Проверки для владельца — в сборках для проверки: 0.x и закрытая веб-версия (docs/05-process.md, «Версии»). */
export const CHECKS = INTERNAL;

const keyOf = (p: PackPicture) => `${p.id}@${p.v}`;
const percentOf = (w: WorkEntry) => (w.done * 100) / Math.max(1, w.total);

export function HomeScreen({ onStitch, onSettings, onLibrary, onWorks, onCalendar, onSheet, onBench, onScrollBench, onFile, onMine, onSvetlitsa, onPlusSample }: {
  onStitch: (pic: PackPicture, workId?: string) => void;
  onSettings: () => void;
  onLibrary: () => void;
  onWorks: () => void;
  onCalendar: () => void;
  onSheet: () => void;
  onBench: () => void;
  /** «Замер прокрутки» библиотеки — в разделе «Для проверки» */
  onScrollBench: () => void;
  onFile: () => void;
  /** «Свой узор» (docs/specs/2026-09-custom.md) */
  onMine: () => void;
  /** «Светлица» (1.1.0) — готовые работы на стенах */
  onSvetlitsa: () => void;
  /** образец экрана «Узоры+» — в разделе «Для проверки» */
  onPlusSample: () => void;
}) {
  const { theme } = useSettings();
  const { player, today, loaded, update } = usePlayer();
  const net = useNet();
  const netLine = net.line === 'update' ? T.home.netUpdate : net.line === 'space' ? T.home.netSpace : net.notice;
  const [works, setWorks] = useState<WorkEntry[] | null>(null);
  useEffect(() => {
    void loadSavedIndex().then(setWorks);
  }, []);

  const first = pictureById(FIRST_PICTURE);
  const firstWork = first && works ? works.find((w) => w.pattern === keyOf(first)) : undefined;
  // первая картинка, вышитая до 0.2, тоже считается: главная сразу с картинкой дня
  const firstDone = player.firstDone || !!firstWork?.finished;
  useEffect(() => {
    if (loaded && !player.firstDone && firstWork?.finished) update({ firstDone: true });
  }, [loaded, player.firstDone, firstWork, update]);

  // картинка дня; показанная по запасному правилу закрепляется — завтрашний набор её не сменит
  const all = useLibrary();
  const calendar = useMemo(() => dailyCalendar(player.pinned, all), [player.pinned, all]);
  const dailyId = calendar.on(today);
  const fallback = dailyId !== undefined && calendar.isFallback(today);
  useEffect(() => {
    if (loaded && fallback && dailyId) update((p) => ({ pinned: { ...p.pinned, [today]: dailyId } }));
  }, [loaded, fallback, dailyId, today, update]);

  const pic = !firstDone || !dailyId ? first : pictureById(dailyId) ?? first;
  const isFirst = pic?.id === FIRST_PICTURE;
  const pattern = pic ? patternOf(pic) : null;
  // незаконченная «тайна» на карточке дня не показывается: иначе выдала бы себя (issue 117)
  const work = pic && works ? works.find((w) => w.pattern === keyOf(pic) && (!w.mystery || !!w.finished)) : undefined;
  // последняя открытая работа, кроме той, что уже на карточке
  const last = works?.find((w) => !w.finished && (!pic || w.pattern !== keyOf(pic) || w.mystery) && patternByKey(w.pattern));
  const lastPic = last ? patternByKey(last.pattern)?.pic : undefined;

  const short = firstWork?.finished && works?.length === 1 && pic && pattern && !isFirst
    ? shortOrnament(all, pic.id, estimateMinutes(pattern), (p) => estimateMinutes(patternOf(p))) : undefined;

  // превью — приглушённым цветом, пока не начата; начатая — полным цветом там, где вышито; готовая — целиком
  const previewKey = pic ? `${keyOf(pic)} ${work?.id ?? ''} ${work?.done ?? 0} ${work?.finished ? 1 : 0} ${work?.canvas ?? ''}` : '';
  const [preview, setPreview] = useState<{ key: string; uri: string | null } | null>(null);
  useEffect(() => {
    if (!pattern || !previewKey) return;
    let alive = true;
    void (async () => {
      const stitched = work && !work.finished && work.done > 0 ? await workStitched(pattern, work.id) : null;
      // невышитый фон — ткань канвы работы, а без работы — подходящей узору (с 0.20.0)
      const uri = previewUri(pattern, work?.finished ? 'done' : 'muted', 480, stitched ?? undefined, false, clothRgb(workCanvas(work?.canvas, pattern)));
      if (alive) setPreview({ key: previewKey, uri });
    })();
    return () => {
      alive = false;
    };
  }, [pattern, work, previewKey]);

  const label = work?.finished ? T.home.doneMark : work ? T.home.continue(percentOf(work)) : T.home.stitch;
  // пока не прочитаны игрок и работы, карточки нет: иначе мелькнула бы первая картинка у того, кто её вышил
  const ready = loaded && works !== null;
  // главная готова целиком — заставка уходит, и всё появляется разом, а не собирается на глазах (Б2)
  useEffect(() => {
    if (ready) hideSplash();
  }, [ready]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.top}>
          <Txt title style={styles.logo}>{T.common.appName}</Txt>
          <Button small kind="ghost" label={T.home.settings} onPress={onSettings} testID="home-settings" />
        </View>
        {ready && pic && pattern ? (
          <Card style={styles.daily} testID="home-daily">
            <View style={[styles.imgBox, { backgroundColor: theme.surfaceAlt }]}>
              {preview?.key === previewKey && preview.uri
                ? <Animated.Image entering={FadeIn.duration(200)} source={{ uri: preview.uri }} style={styles.img} resizeMode="contain" />
                : null}
            </View>
            <View style={styles.dailyText}>
              {/* у первой картинки название и так «Первая картинка» */}
              {isFirst ? null : <Txt dim bold style={styles.kicker}>{T.home.daily}</Txt>}
              <Txt title style={styles.h2}>{pic.title}</Txt>
              <Txt dim>{isFirst ? T.home.firstNote : T.common.picMeta(pic.size, pattern.threads.length, estimateMinutes(pattern))}</Txt>
              <Button label={label} disabled={!!work?.finished} style={styles.btn} testID={isFirst ? 'first-stitch' : 'daily-stitch'}
                onPress={() => onStitch(pic, work && !work.finished ? work.id : undefined)} />
              {work?.finished && !isFirst ? (
                <View style={styles.row}>
                  <Txt dim style={styles.grow}>{T.home.tomorrow}</Txt>
                  <Button small kind="ghost" label={T.home.calendar} onPress={onCalendar} testID="home-tomorrow-calendar" />
                </View>
              ) : null}
            </View>
          </Card>
        ) : null}
        {ready ? (
          <>
            {netLine ? <Txt dim style={styles.note} testID="home-net">{netLine}</Txt> : null}
            {last && lastPic ? (
              <Button kind="secondary" label={T.home.last(last.mystery ? T.mystery.title : lastPic.title, percentOf(last))} lines={2}
                onPress={() => onStitch(lastPic, last.id)} testID="continue" />
            ) : null}
            {short ? (
              <Button kind="secondary" lines={2} label={T.home.short(short.title, short.palette.length, estimateMinutes(patternOf(short)))}
                onPress={() => onStitch(short)} testID="home-short" />
            ) : null}
            <SvetlitsaCard works={works} onOpen={onSvetlitsa} />
            <View style={styles.nav}>
              <Button kind="secondary" label={T.home.library} onPress={onLibrary} testID="home-library" />
              <Button kind="secondary" label={T.home.works} onPress={onWorks} testID="home-works" />
              <Button kind="secondary" label={T.home.calendar} onPress={onCalendar} testID="home-calendar" />
              {/* «Свой узор» — для игроков, на телефоне и в вебе (решение владельца 31.10.2026, issue 118) */}
              {PHOTO_PICK ? <Button kind="secondary" label={T.home.mine} onPress={onMine} testID="home-mine" /> : null}
            </View>
            {CHECKS ? (
              <View style={styles.checks}>
                <Txt dim bold style={styles.kicker}>{T.home.check}</Txt>
                <Txt dim style={styles.note}>{T.home.checkNote}</Txt>
                <Card onPress={onSheet} testID="home-sheet">
                  <Txt bold style={styles.h3}>{T.home.sheet}</Txt>
                  <Txt dim>{T.home.sheetNote}</Txt>
                </Card>
                <Card onPress={onBench} testID="home-bench">
                  <Txt bold style={styles.h3}>{T.home.bench}</Txt>
                  <Txt dim>{T.home.benchNote}</Txt>
                </Card>
                <Card onPress={onScrollBench} testID="home-scroll-bench">
                  <Txt bold style={styles.h3}>{T.home.scrollBench}</Txt>
                  <Txt dim>{T.home.scrollBenchNote}</Txt>
                </Card>
                <Card onPress={onFile} testID="home-file">
                  <Txt bold style={styles.h3}>{T.home.file}</Txt>
                  <Txt dim>{T.home.fileNote}</Txt>
                </Card>
                <Card onPress={onPlusSample} testID="home-plus">
                  <Txt bold style={styles.h3}>{T.home.plusSample}</Txt>
                  <Txt dim>{T.home.plusSampleNote}</Txt>
                </Card>
              </View>
            ) : null}
          </>
        ) : null}
        <Txt dim style={styles.version}>{T.common.version(APP_VERSION, APP_BUILD)}</Txt>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { fontSize: 36 },
  daily: { padding: 0, overflow: 'hidden' },
  imgBox: { width: '100%', aspectRatio: 1.5 },
  img: { width: '100%', height: '100%' },
  dailyText: { padding: 14, gap: 4 },
  kicker: { fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.6 },
  h2: { fontSize: 22 },
  h3: { fontSize: 17 },
  btn: { marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  grow: { flex: 1 },
  nav: { gap: 10 },
  checks: { gap: 10, marginTop: 14 },
  note: { fontSize: 13, lineHeight: 18 },
  version: { fontSize: 13, textAlign: 'center', marginTop: 8 },
});
