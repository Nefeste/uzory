// «Готово» и «Как вышивалось» (docs/08-game-design.md, «Готово»): работа целиком в рамке на
// льняном фоне, повтор всех стежков по порядку за 8–12 секунд, «О картине», «Поделиться» —
// картинкой PNG, «Дальше» — сегодняшняя картинка дня, если не вышита, иначе следующая в коллекции.
// Только что вышитая работа встаёт в рамку: рамка проявляется, подпись с кнопками поднимается снизу,
// в этот момент — звук «готово» и вибрация (разбор оформления 31.10.2026, 6.1 и 4.4).
// Готовая работа из «Моих работ» или «Моих узоров» — тот же экран: «назад» к списку и «Вышить ещё
// раз» вместо «Дальше». «Настройки» в шапке — стежки на картинке «Поделиться» и обратно сюда.
import { Kurale_400Regular } from '@expo-google-fonts/kurale/400Regular';
import { Onest_500Medium } from '@expo-google-fonts/onest/500Medium';
import { useFont } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, PixelRatio, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { type Camera, MARGIN_DP, MAX_DP } from '../canvas/camera';
import { type CanvasApi, StitchCanvas } from '../canvas/StitchCanvas';
import { DIGIT_FONT_SIZE } from '../canvas/textures';
import { canStitch } from '../engine/access';
import { nextPicture } from '../engine/library';
import { type CanvasId, workCanvas } from '../engine/looks';
import type { GiftNote } from '../engine/gift';
import type { PackPicture } from '../engine/pack';
import { CANVAS, type Pattern } from '../engine/pattern';
import { offerOnDone } from '../engine/plus';
import { stageLayout } from '../engine/scene';
import { signCells, signDone, withSign } from '../engine/signature';
import { replayPosition, replayMs } from '../engine/work';
import { T } from '../i18n';
import { sceneImage } from '../render/scene';
import { shareImage } from '../render/share';
import { billing } from '../state/billing';
import { useCatalog } from '../state/catalog';
import { logError } from '../state/crashlog';
import { dailyCalendar, FIRST_PICTURE, pictureById } from '../state/library';
import { useLooks } from '../state/looks';
import { usePlayer } from '../state/player';
import { useGate, usePlus } from '../state/plus';
import { useSettings } from '../state/settings';
import { shareFile } from '../state/share';
import { play } from '../state/sound';
import { openWork, type WorkSession } from '../state/works';
import { CanvasPicker } from '../ui/CanvasPicker';
import { Button, Screen, Txt } from '../ui/components';
import { DIGIT_FONT } from '../ui/fonts';
import { hasAbout, PicAbout } from '../ui/PicAbout';

/** Звук и вибрация «готово» — один раз на работу, когда она встаёт в рамку: не снова после «Настроек». */
const celebrated = new Set<string>();
/**
 * «Как вышивалось» и «Поделиться» рядом — только если обе подписи влезают целиком: на экране
 * уже этого (с поправкой на крупный шрифт телефона) кнопки встают одна под другой.
 */
const ROW_MIN_DP = 390;
// Длинная подпись в половине ряда на 412 dp обрезалась до «Повесить на ст…».
const HANG_FULL_DP = 480;

// Одна порция для канвы, полосы и подписи. Даже первый кадр уже содержит стежок.
function playStitches(api: { current: CanvasApi | null }, cells: number[], onEnd: () => void, onCount: (k: number) => void) {
  api.current?.clear();
  let first: number | undefined;
  let shown = 0;
  const draw = (elapsed: number) => {
    const next = replayPosition(cells.length, elapsed);
    if (next > shown && api.current) {
      api.current.stitch(cells.slice(shown, next));
      shown = next;
      onCount(next);
    }
  };
  draw(0);
  const frame = (now: number) => {
    first ??= now;
    if (shown === cells.length && now - first >= replayMs(cells.length)) {
      onEnd();
      return;
    }
    draw(now - first);
    request = requestAnimationFrame(frame);
  };
  let request = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(request);
}

export function DoneScreen({ pattern, title, caption, workId, pic, gift, onNext, onHang, onBack, onAgain, onSettings, onPlus, onLooks, onSign }: {
  pattern: Pattern;
  title: string;
  caption?: string;
  /** тайна от друга (0.23.0): записка — под названием, когда тайна вышита */
  gift?: GiftNote;
  workId: string;
  /** картинка библиотеки — для «О картине» и «Дальше»; у своего узора её нет */
  pic?: PackPicture;
  /** «Дальше» у только что вышитой работы: карточка следующей картинки или главная */
  onNext?: (next: PackPicture | null) => void;
  /** «Повесить на стену» у только что вышитой работы (1.1.0): «Светлица», работа вешается на гвоздь у вас на глазах */
  onHang?: () => void;
  /** готовая работа открыта из списка: «назад» — к нему; «Дальше» и строки «Узоры+» нет */
  onBack?: () => void;
  /** там же «Вышить ещё раз» — карточка картинки, где новая работа начинается */
  onAgain?: () => void;
  /** «Настройки» в шапке */
  onSettings: () => void;
  /** строка «Вся библиотека — в „Узоры+“» — экран подписки */
  onPlus: () => void;
  /**
   * «Рамка» — экран рамок: работа в рамке — здесь, и выбрать и купить другую — отсюда, а не искать в
   * настройках (владелец 01.11.2026)
   */
  onLooks?: () => void;
  /** «Подписать работу» (0.21.0) — инициалы и год крестиком под работой, на своей маленькой канве */
  onSign?: () => void;
}) {
  const { settings, theme } = useSettings();
  // рамка игрока (src/state/looks.ts); пяльцы — круг ткани. Канва — работы (с 0.20.0, src/state/works.ts)
  const looks = useLooks();
  const frame = looks.frame;
  const [canvasId, setCanvasId] = useState<CanvasId | null>(null);
  const hoop = frame.kind === 'hoop';
  const { player, today, update: updatePlayer } = usePlayer();
  const plus = usePlus();
  const gate = useGate();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < ROW_MIN_DP * Math.max(1, fontScale);
  const cat = useCatalog();
  const font = useFont(DIGIT_FONT, DIGIT_FONT_SIZE);
  const titleFont = useFont(Kurale_400Regular, 64);
  const textFont = useFont(Onest_500Medium, 34);
  const [session, setSession] = useState<WorkSession | null>(null);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  /** стежков на повторе — для счётчика и полосы под рамкой */
  const [count, setCount] = useState(0);
  const [about, setAbout] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const api = useRef<CanvasApi | null>(null);
  const timer = useRef<(() => void) | null>(null);

  useEffect(() => {
    let alive = true;
    void openWork(pattern, workId).then((s) => {
      if (alive) setSession(s);
    });
    return () => {
      alive = false;
    };
  }, [pattern, workId]);

  useEffect(() => () => {
    timer.current?.();
  }, []);

  // только что вышитая — «Дальше» есть: звук «готово» и вибрация, когда работа встаёт в рамку
  const fresh = !!onNext;
  const framed = !!session && !!font && !!area;
  useEffect(() => {
    if (!fresh || !framed || celebrated.has(workId)) return;
    const t = setTimeout(() => {
      celebrated.add(workId);
      if (settings.sound) play('done');
      if (settings.haptics && Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, 250);
    return () => clearTimeout(t);
  }, [fresh, framed, workId, settings.sound, settings.haptics]);

  // строка «Узоры+» (docs/08-game-design.md, «„Узоры+“ глазами игрока»): только где подписку
  // можно оформить, у игрока без неё, сразу после бесплатной картинки, не в первые три дня после
  // установки и не чаще раза в сутки; день прошлого показа запомнен при открытии экрана —
  // отметка сегодняшнего показа строку на этом же экране не прячет
  const [shownOn] = useState(player.plusOfferShownOn);
  const offerAccess = cat && pic ? cat.access(pic) : null;
  const offer = !!onNext && gate && billing.available && !plus.open && offerAccess !== null
    && offerOnDone({ today, installed: player.installed, shownOn, free: offerAccess === 'free' || offerAccess === 'daily' });
  useEffect(() => {
    if (offer && player.plusOfferShownOn !== today) updatePlayer({ plusOfferShownOn: today });
  }, [offer, player.plusOfferShownOn, today, updatePlayer]);

  // подпись мастерицы (0.21.0) — строками под узором; «Как вышивалось» кладёт её стежки последними
  const sign = session?.sign;
  const shown = useMemo(() => withSign(pattern, sign), [pattern, sign]);
  const shownStitched = useMemo(() => {
    if (!session) return new Uint8Array(0);
    if (shown === pattern) return session.state.stitched;
    const st = new Uint8Array(shown.cells.length);
    st.set(session.state.stitched);
    for (let i = pattern.cells.length; i < st.length; i++) if (shown.cells[i] !== CANVAS) st[i] = 1;
    return st;
  }, [session, shown, pattern]);
  const signed = !!sign && signDone(pattern, sign);
  // Не пересобирать сотни тысяч объектов при каждом обновлении полосы.
  const order = useMemo(() => {
    const cells: number[] = [];
    if (session) {
      for (const stroke of session.strokes) for (const cell of stroke.cells) cells.push(cell);
      for (const cell of signCells(pattern, sign)) cells.push(cell);
    }
    return cells;
  }, [pattern, session, sign]);

  const replay = () => {
    if (!api.current || !order.length) return;
    timer.current?.();
    setPlaying(true);
    timer.current = playStitches(api, order, () => {
      timer.current = null;
      setPlaying(false);
    }, setCount);
  };

  const skip = () => {
    timer.current?.();
    timer.current = null;
    api.current?.stitch(order);
    setPlaying(false);
  };

  // канва работы: выбранная здесь, записанная у работы или подходящая узору
  const canvas = workCanvas(canvasId ?? session?.canvas, pattern);
  const pickCanvas = (id: CanvasId) => {
    setCanvasId(id);
    if (session) void session.setCanvas(id);
  };

  const share = async () => {
    if (!session || !font || !titleFont || !textFont || sharing) return;
    setSharing(true);
    setNote(null);
    try {
      // картинка большой работы рисуется заметное время: сначала — «Готовлю…» на кнопке
      await new Promise((r) => setTimeout(r, 30));
      const png = shareImage(shown, shownStitched, { mosaic: settings.style === 'mosaic', stitches: settings.shareStitches, canvas, frame, wall: looks.wall, mat: looks.mat },
        { title: titleFont, text: textFont, digits: font },
        { title, caption, mark: pic?.author ? T.done.markBased(T.picture.basedOn[pic.collection]) : T.done.mark });
      const name = `uzory-${pattern.key.replace(/@.*$/, '')}.png`;
      if (!png || !(await shareFile(png, name, 'image/png', T.done.share))) setNote(T.done.shareFailed);
    } catch (e) {
      logError('work', e, 'share');
      setNote(T.done.shareFailed);
    } finally {
      setSharing(false);
    }
  };

  // «Дальше»: после первой картинки — главная; не вышита картинка дня — она; иначе следующая
  // доступная в той же коллекции (docs/08-game-design.md, «Готово»)
  const next = (): PackPicture | null => {
    if (!pic || !cat || pic.id === FIRST_PICTURE) return null;
    const dailyId = dailyCalendar(player.pinned).on(today);
    const list = cat.collections.find((c) => c.id === pic.collection)?.pictures ?? [];
    return nextPicture(pic, dailyId ? pictureById(dailyId) : undefined, list, (p) => !cat.done(p) && canStitch(cat.access(p)));
  };

  // сцена (0.21.0): стена, тень, рама или пяльцы, паспарту, гвоздь — картинкой из src/render/scene.ts под
  // канвой; раскладка — src/engine/scene.ts. Под узором — подпись мастерицы, если она вышита. В пяльцах узор
  // внутри круга целиком: его диагональ — поперёк круга, с полями
  const wall = looks.wall;
  const L = area ? stageLayout({ w: shown.w, h: shown.h, hoop, mat: looks.mat, hang: wall.id !== 'plain', carved: !!frame.carved }, area.w, area.h, MAX_DP, MARGIN_DP) : null;
  const cw = L?.cloth.w ?? 0;
  const ch = L?.cloth.h ?? 0;
  const hoopCam: Camera | null = L && hoop ? { s: L.s, tx: (cw - shown.w * L.s) / 2, ty: (ch - shown.h * L.s) / 2 } : null;
  const sceneKey = L && area ? `${area.w}x${area.h} ${frame.id} ${wall.id} ${looks.mat ? 1 : 0} ${shown.w}x${shown.h}` : '';
  const sceneUri = useMemo(() => (L && area ? sceneImage({
    width: area.w, height: area.h, k: Math.min(2.5, PixelRatio.get()), frame: L.frame, mat: L.mat, cloth: L.cloth, nail: L.nail,
    look: frame, wall, withMat: looks.mat,
  }) : null),
  // картинка сцены — одна на раскладку и оформление
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [sceneKey]);
  const work = (
    <StitchCanvas pattern={shown} stitched={shownStitched} selected={-1}
      mosaic={settings.style === 'mosaic'} hatch={false} bigNumbers={false} fill={false} font={font!}
      width={cw} height={ch} apiRef={api} viewOnly ghost canvas={canvas} evenField={hoop} initial={hoopCam ?? 'fit'} />
  );

  return (
    <Screen title={T.done.title} onBack={onBack}
      right={<Button small kind="ghost" label={T.done.settings} onPress={onSettings} testID="done-settings" />}>
      <View style={styles.body}>
        <View testID="done-stage" style={[styles.stage, { backgroundColor: theme.bg }]} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {area && font && session && L ? (
            <Animated.View entering={fresh ? FadeIn.duration(450) : undefined} style={styles.scene}>
              {sceneUri ? <Image source={{ uri: sceneUri }} style={{ position: 'absolute', left: 0, top: 0, width: area.w, height: area.h }} testID="done-scene" /> : null}
              <View testID="done-frame" style={{ position: 'absolute', left: L.frame.x, top: L.frame.y, width: L.frame.w, height: L.frame.h }}>
                <View style={{ position: 'absolute', left: L.cloth.x - L.frame.x, top: L.cloth.y - L.frame.y, width: cw, height: ch, borderRadius: hoop ? cw / 2 : 0, overflow: 'hidden' }}>
                  {work}
                </View>
                {/* обод или рама бросает тень на ткань */}
                <View style={[styles.inset, { left: L.cloth.x - L.frame.x, top: L.cloth.y - L.frame.y, width: cw, height: ch, borderRadius: hoop ? cw / 2 : 0 }]} />
              </View>
            </Animated.View>
          ) : <ActivityIndicator style={styles.wait} color={theme.accent} />}
          {playing && order.length ? (
            <View style={[styles.track, { backgroundColor: theme.border }]} testID="replay-bar">
              <View style={[styles.fill, { backgroundColor: theme.accent, width: `${(100 * count) / order.length}%` }]} />
            </View>
          ) : null}
        </View>
        <ScrollView style={styles.actions} testID="done-actions">
          <Animated.View entering={fresh ? FadeInDown.duration(350).delay(200) : undefined} style={styles.info}>
            <Txt title style={styles.title}>{title}</Txt>
            {caption ? <Txt dim style={styles.caption}>{caption}</Txt> : null}
            {gift?.note && !playing ? (
              <View style={[styles.giftNote, { borderColor: theme.border, backgroundColor: theme.surface }]} testID="done-gift-note">
                <Txt dim style={styles.caption}>{T.gift.noteBy(gift.from)}</Txt>
                <Txt>{gift.note}</Txt>
              </View>
            ) : null}
            {session ? (
              playing
                ? <Txt dim testID="replay-count">{T.done.replayCount(count, order.length)}</Txt>
                : <Txt dim testID="done-stats">{T.done.stats(order.length, session.minutes)}</Txt>
            ) : null}
            {note ? <Txt style={{ color: theme.danger }}>{note}</Txt> : null}
            <View style={[styles.row, stacked && styles.stacked]}>
              {playing
                ? <Button kind="secondary" label={T.done.skip} onPress={skip} testID="skip" style={stacked ? undefined : styles.half} />
                : <Button kind="secondary" label={T.done.replay} onPress={replay} testID="replay" style={stacked ? undefined : styles.half} />}
              <Button kind="secondary" label={sharing ? T.done.sharing : T.done.share} onPress={() => void share()} disabled={!session || !font || !titleFont || !textFont || sharing}
                testID="share" style={stacked ? undefined : styles.half} />
            </View>
            {session && !playing ? <CanvasPicker value={canvas.id} onChange={pickCanvas} testID="done-canvas" /> : null}
            {pic && hasAbout(pic) ? <Button kind="ghost" small label={T.done.about} onPress={() => setAbout(!about)} testID="done-about" /> : null}
            {onSign && session && !playing && !signed ? (
              <Button kind="ghost" small label={sign ? T.done.signMore : T.done.sign} onPress={onSign} testID="done-sign" />
            ) : null}
            {onLooks ? <Button kind="ghost" small label={T.done.looks} onPress={onLooks} testID="done-looks" /> : null}
            {onHang && onNext && !playing ? (
              // «Повесить на стену» — рядом с «Дальше», в одну строку: сцена на низком экране не теряет высоты
              <View style={styles.row}>
                <Button kind="secondary" label={width < HANG_FULL_DP * Math.max(1, fontScale) ? T.svetlitsa.hangShort : T.svetlitsa.hang} onPress={onHang} testID="done-hang" style={styles.half} />
                <Button label={T.done.next} onPress={() => onNext(next())} testID="next" style={styles.half} />
              </View>
            ) : onNext ? <Button label={T.done.next} onPress={() => onNext(next())} testID="next" /> : null}
            {onAgain ? <Button label={T.done.again} onPress={onAgain} testID="done-again" /> : null}
            {offer ? <Button kind="ghost" small label={T.plus.offer} onPress={onPlus} testID="done-plus" /> : null}
          </Animated.View>
        </ScrollView>
        {/* «О картине» — поверх всего экрана, а не только работы: на узком телефоне ей там тесно */}
        {about && pic ? (
          <Pressable style={styles.backdrop} onPress={() => setAbout(false)} accessibilityLabel={T.stitch.close}>
            <Pressable style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => undefined} testID="done-about-panel">
              <ScrollView contentContainerStyle={styles.aboutBody}>
                <PicAbout pic={pic} />
                <Button kind="secondary" small label={T.stitch.close} onPress={() => setAbout(false)} testID="done-about-close" />
              </ScrollView>
            </Pressable>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  // На коротком экране длинное название и кнопки прокручиваются отдельно от работы.
  actions: { flexGrow: 0, flexShrink: 1 },
  stage: { flex: 1, minHeight: 240, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // сцена во всю площадь: картинка стены и рамы, поверх — канва в окне
  scene: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  inset: { position: 'absolute', pointerEvents: 'none', boxShadow: 'inset 1px 2px 4px rgba(20, 14, 8, 0.45)' },
  // полоса повтора — у нижнего края сцены, поверх льна: её появление ничего не сдвигает
  track: { position: 'absolute', left: 24, right: 24, bottom: 6, height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 3 },
  wait: { margin: 24 },
  backdrop: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20, 20, 24, 0.25)', padding: 12, justifyContent: 'center' },
  panel: { borderWidth: 1, borderRadius: 8, padding: 14, maxHeight: '100%' },
  aboutBody: { gap: 10 },
  info: { padding: 16, gap: 6 },
  title: { fontSize: 24 },
  caption: { fontSize: 14 },
  giftNote: { borderWidth: 1, borderRadius: 6, padding: 12, gap: 4 },
  row: { flexDirection: 'row', gap: 10, marginTop: 8 },
  stacked: { flexDirection: 'column' },
  half: { flexGrow: 1, flexBasis: 0 },
});
