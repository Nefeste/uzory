// Экран вышивания (docs/08-game-design.md, «Экран вышивания»; docs/specs/2026-09-canvas.md).
// Подсказки первой картинки — строкой внизу канвы (docs/specs/2026-09-first-picture.md), меню ⋮ —
// «О картине», «Стиль», «Музыка», «Настройки». Музыка звучит только здесь и с первого стежка.
import { useFont } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { type Camera, canvasPosition, centerOn, cornerView, OPEN_DP, isWholeView, openCamera } from '../canvas/camera';
import { FillPreview } from '../canvas/FillPreview';
import { fieldOf } from '../canvas/shader';
import { type CanvasApi, StitchCanvas } from '../canvas/StitchCanvas';
import { DIGIT_FONT_SIZE } from '../canvas/textures';
import { AllThreads, ThreadBar } from '../canvas/ThreadBar';
import { scrolls, THREAD_ITEM, THREAD_PADDING } from '../canvas/threadOrder';
import { threadInView } from '../canvas/visibleThread';
import { mouseHints, type LineHint, strokeAction } from '../engine/hints';
import { type CanvasId, canvasLook, suitedCanvas } from '../engine/looks';
import type { PackPicture } from '../engine/pack';
import type { Pattern } from '../engine/pattern';
import { fillPreview, fillRegion, fillWillAsk, firstThreadPosition, wholeThreadFill, nearestGroup, nextThread, separateCorners } from '../engine/regions';
import { openingThread, threadFocus } from '../engine/threadFocus';
import { T } from '../i18n';
import { threadLabel } from '../i18n/threadLabel';
import { hasMusic, musicEnabled, musicEnter, musicLeave, musicNext, musicStart, musicStitch } from '../state/music';
import { usePlayer } from '../state/player';
import { useCanvasHint } from '../state/useCanvasHint';
import { type StitchStyle, useLessMotion, useSettings } from '../state/settings';
import { play, soundsReady } from '../state/sound';
import { type Ambience, ambienceEnter, ambienceLeave, ambienceSet } from '../state/ambience';
import { openWork, startWork, type WorkSession } from '../state/works';
import { Dialog } from '../ui/dialog';
import { CanvasPicker } from '../ui/CanvasPicker';
import { Button, Screen, Segmented, ToggleRow, Txt } from '../ui/components';
import { hasAbout, PicAbout } from '../ui/PicAbout';
import { DIGIT_FONT } from '../ui/fonts';
import { Icon } from '../ui/Icon';

/** Уход с экрана: где вышивали — работа откроется там же (docs/specs/2026-09-canvas.md, «Камера»). */
function leave(session: WorkSession, api: { current: CanvasApi | null }, size: { current: { w: number; h: number } | null }) {
  const c = api.current?.camera();
  const sz = size.current;
  if (c && sz) session.at = { ...session.at, x: (sz.w / 2 - c.tx) / c.s, y: (sz.h / 2 - c.ty) / c.s, scale: c.s,
    fit: isWholeView(c, session.pattern.w, session.pattern.h, sz.w, sz.h) };
  void session.flush(true);
  session.dispose();
}

export function StitchScreen({ pattern, title, workId, pic, mystery: newMystery, secretTitle, canvas: newCanvas, onBack, onDone, onStarted, initialThread, onSettings, onLooks }: {
  pattern: Pattern;
  title: string;
  /** нет — новая работа */
  workId?: string;
  /** новая работа — «Тайна» (src/engine/mystery.ts); у открытой работы это знает её запись */
  mystery?: boolean;
  /** шапка «Тайны» — у тайны от друга своя: «Тайна · Маша» (0.23.0); нет — «Тайна» */
  secretTitle?: string;
  /** канва новой работы — выбранная на карточке картинки; нет — подходящая узору (src/engine/looks.ts) */
  canvas?: CanvasId;
  /** картинка библиотеки — для «О картине»; у своего узора её нет */
  pic?: PackPicture;
  onBack: () => void;
  onDone: (workId: string) => void;
  /** новая работа записана: вернувшись из настроек, экран откроет её, а не начнёт ещё одну */
  onStarted?: (workId: string) => void;
  initialThread?: number;
  onSettings?: (thread: number) => void;
  /** «Рамка» в меню — экран рамок (владелец 01.11.2026: в настройках его ещё найти надо) */
  onLooks?: (thread: number) => void;
}) {
  const { settings, update, theme } = useSettings();
  const less = useLessMotion();
  const { fontScale } = useWindowDimensions();
  // канва работы (с 0.20.0 — у работы, src/state/works.ts): до открытия работы — выбранная на карточке или
  // подходящая узору; фон до первого кадра — её же поле
  const [canvasId, setCanvasId] = useState<CanvasId>(() => newCanvas ?? suitedCanvas(pattern));
  const look = canvasLook(canvasId);
  const field = fieldOf(look);
  const player = usePlayer();
  const font = useFont(DIGIT_FONT, DIGIT_FONT_SIZE);
  const [session, setSession] = useState<WorkSession | null>(null);
  const [broken, setBroken] = useState(false);
  const [pendingFill, setPendingFill] = useState<{
    thread: number; cells: number[]; done: number; percent: number;
  } | null>(null);
  const [choice, setChoice] = useState(0);
  const [, setVersion] = useState(0);
  const [line, setLine] = useState<{ text: string; pick?: number; tip?: LineHint } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [panel, setPanel] = useState<'menu' | 'about' | null>(null);
  const [taps, setTaps] = useState(0);
  const [showMap, setShowMap] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [outside, setOutside] = useState<number | null>(null);
  const [mouse, setMouse] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined'
    && !!window.matchMedia?.('(pointer: fine)').matches);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const detect = (event: PointerEvent) => setMouse(prev => mouseHints(event.pointerType, prev));
    window.addEventListener('pointerdown', detect, true);
    return () => window.removeEventListener('pointerdown', detect, true);
  }, []);
  // законченная нить секунду стоит на месте с ✓ (docs/specs/2026-09-canvas.md, «Полоса нитей»)
  const [justDone, setJustDone] = useState<number | null>(null);
  // последний стежок: полоса нитей и «Где ещё?» гаснут, пока камера отходит ко всей работе
  const [finishing, setFinishing] = useState(false);
  const hud = useSharedValue(1);
  const hudStyle = useAnimatedStyle(() => ({ opacity: hud.get() }));
  // работа экрана — та, с которой он открылся: новую корень запомнит (onStarted), а экран её не пересоздаст
  const [openId] = useState(workId);
  const sizeRef = useRef<{ w: number; h: number } | null>(null);
  const api = useRef<CanvasApi | null>(null);
  /** клеток в штрихе, который ещё идёт: канва шлёт долгий штрих частями */
  const strokeCells = useRef(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = openId ? await openWork(pattern, openId) : await startWork(pattern, Date.now(), !!newMystery, newCanvas ?? suitedCanvas(pattern));
      if (!alive) return;
      if (!s) {
        setBroken(true);
        return;
      }
      // работа до 0.20.0 — без своей канвы: подходящая узору записывается с первой записью работы
      s.canvas ??= suitedCanvas(pattern);
      setCanvasId(s.canvas);
      if (!openId) onStarted?.(s.id);
      s.onSaveError = () => setLine({ text: Platform.OS === 'web' ? T.stitch.saveFailedWeb : T.stitch.saveFailed });
      const first = openingThread(s.state.left, initialThread ?? s.at?.thread);
      if (!openId && !s.at) s.at = firstThreadPosition(pattern, first);
      setChoice(first);
      setShowMap(!s.mystery && s.at?.map === true);
      setSession(s);
    })();
    return () => {
      alive = false;
    };
    // работа открывается один раз на экран; onStarted — новая функция с каждым рендером корня
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pattern, openId, initialThread]);

  const [numbers, setNumbers] = useState<boolean | null>(null);
  const [move, setMove] = useState(0);
  // уход с экрана и сворачивание — запись сразу (docs/04-data-model.md, «Файл стежков»)
  useEffect(() => {
    if (!session) return;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') void session.flush();
    });
    return () => {
      sub.remove();
      leave(session, api, sizeRef);
    };
  }, [session]);

  // музыка — только на этом экране: ждёт первого стежка, уходит вместе с экраном (src/state/music.ts)
  useEffect(() => {
    musicEnter();
    if (settings.sound) soundsReady();
    return musicLeave;
    // звуки готовятся один раз при входе; включённый потом звук создаст их на первом стежке
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => musicEnabled(settings.music), [settings.music]);
  // фон — тоже только здесь, но сразу, без первого стежка: он не мелодия, а комната вокруг
  // (src/state/ambience.ts); выбранный потом — ambienceSet ниже
  useEffect(() => {
    ambienceEnter(settings.ambience);
    return ambienceLeave;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => ambienceSet(settings.ambience), [settings.ambience]);

  // подсказки: одной строкой, пока их не выключили и пока на канве нет другой строки
  const percent = session ? session.state.percent : 0;
  const progress = session?.state.total ? session.state.done * 100 / session.state.total : percent;
  const { selected, target } = session
    ? threadFocus(session.state.left, choice, settings.autoNext)
    : { selected: choice, target: -1 };
  // Читаем камеру один раз после жеста или полёта, не на каждом кадре.
  useEffect(() => {
    if (!session || !size || session.state.finished) return;
    const remember = () => {
      const c = api.current?.camera();
      if (c) session.remember(canvasPosition(c, size.w, size.h, settings.bigNumbers, showMap, selected, pattern));
    };
    const timer = setTimeout(remember, 480);
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') remember();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [session, size, settings.bigNumbers, showMap, selected, move, pattern]);

  const pickThread = (t: number) => {
    // Касание галочки или пипетка на готовой клетке не сбивают автоматический выбор.
    if (settings.autoNext && session?.state.left[t] === 0) return;
    setOutside(null);
    setChoice(t);
  };
  const left = session ? session.state.left[selected] : 0;
  const teaching = settings.hints && player.loaded;
  const canTeach = teaching && !!session && !session.state.finished && !broken && !!size && !!font
    && !panel && !pickerOpen && !pendingFill;
  const message = line?.pick === selected ? null : line;
  const checkOutside = canTeach && settings.outsideHint && !message && !player.player.hints.includes('outside');
  const longBar = !!size && scrolls(pattern.threads.length, size.w);
  const sewn = session?.state.done;
  // Ждём остановки камеры. Видимость проверяем по экрану, без поиска по всему узору.
  useEffect(() => {
    if (!checkOutside || !numbers || !session || !size || !left) return;
    const timer = setTimeout(() => {
      const c = api.current?.camera();
      if (c) setOutside(threadInView(pattern, session.state.stitched, selected, c, size.w, size.h, showMap) ? null : selected);
    }, 480);
    return () => clearTimeout(timer);
  }, [checkOutside, numbers, session, size, left, pattern, selected, showMap, move, sewn]);
  const wholeTip = canTeach && numbers && settings.fill && pic?.id === 'first-picture' && session
    && wholeThreadFill(pattern, session.state.stitched, selected, left);
  const finishTip = wholeTip && session && left === session.state.total - session.state.done;
  const topic = !canTeach || numbers === null ? null
    : message ? message.tip ?? (message.pick !== undefined ? 'hold' : null)
      : !numbers ? 'overview' : settings.outsideHint && left > 0 && outside === selected ? 'outside'
        : finishTip ? 'finish' : wholeTip ? 'whole' : undefined;
  const { hint, act } = useCanvasHint({
    taps, percent, left, teachFill: settings.fill && pic?.id === 'first-picture' && !!sewn,
  }, teaching, topic);

  // стежок: шорох и щелчок вибрации — канва зовёт не чаще 20 раз в секунду
  const tick = () => {
    if (settings.sound) play('stitch');
    if (settings.haptics && Platform.OS !== 'web') void Haptics.selectionAsync();
  };

  const after = (s: WorkSession, thread: number) => {
    // После быстрого приближения отложенная запись могла застать переход.
    // Запоминаем положение вместе со штрихом, не добавляя отдельную запись на диск.
    const camera = api.current?.camera();
    if (camera && size && !s.state.finished) {
      s.at = canvasPosition(camera, size.w, size.h, settings.bigNumbers, showMap, selected, pattern);
    }
    setVersion((v) => v + 1);
    if (s.state.left[thread] === 0 && justDone !== thread) {
      setJustDone(thread);
      setTimeout(() => setJustDone((j) => (j === thread ? null : j)), 1000);
      // нить готова — тихий звон, и у последней нити тоже: звук «готово» и вибрация — на «Готово»,
      // когда работа встаёт в рамку (разбор оформления 31.10.2026, Б5)
      if (settings.sound) play('thread');
    }
    if (s.state.finished) {
      setFinishing(true);
      hud.set(withTiming(0, { duration: 300 }));
      // «Меньше движения»: без отдаления канвы и с короткой паузой — последний стежок виден, и сразу «Готово»
      api.current?.fit(less ? 0 : 800);
      void s.flush(true).then(() => setTimeout(() => onDone(s.id), less ? 400 : 1200));
      return;
    }
    if (s.state.left[thread] === 0 && settings.autoNext) {
      const n = nextThread(s.state.left, thread);
      if (n >= 0) setChoice(n);
    }
  };

  const onStroke = (thread: number, cells: number[], final: boolean) => {
    if (!session) return;
    session.stitch(thread, cells, Date.now(), final);
    if (cells.length) musicStitch();
    strokeCells.current += cells.length;
    if (final) {
      const a = strokeAction(strokeCells.current);
      strokeCells.current = 0;
      if (a === 'tap') setTaps((n) => n + 1);
      act(a);
      setLine(null);
      after(session, thread);
    }
  };

  const onForeign = (cell: number) => {
    const t = pattern.cells[cell];
    setLine({ text: T.stitch.foreign(t + 1, threadLabel(pattern.threads[t])), pick: t });
  };

  // пипетка — короткая вибрация, без шороха стежка: стежка нет (docs/specs/2026-09-canvas.md; Б12)
  const onPick = (cell: number) => {
    act('hold');
    pickThread(pattern.cells[cell]);
    setLine(null);
    if (settings.haptics && Platform.OS !== 'web') void Haptics.selectionAsync();
  };

  const applyFill = (t: number, region: number[]) => {
    if (!session || !region.length) return;
    setLine(null);
    const ok = session.stitch(t, region, Date.now(), true);
    api.current?.stitch(ok);
    if (ok.length) {
      act('fill');
      tick();
      musicStitch();
    }
    after(session, t);
    // Предложить общий вид только там, где он действительно доступен по нажатию.
    if (ok.length && settings.hints && pic?.id === 'first-picture' && size && separateCorners(pattern, session.state.stitched, t)) {
      const c = api.current?.camera();
      if (c && cornerView(pattern.w, pattern.h, size.w, size.h, c.s, settings.bigNumbers, showMap)) {
        setLine({ text: T.stitch.allCorners, tip: 'allCorners' });
      }
    }
  };

  const onFill = (cell: number) => {
    if (!session || pendingFill || !settings.fill) return;
    const thread = pattern.cells[cell];
    const { stitched, total, done } = session.state;
    const cells = fillRegion(pattern, stitched, cell);
    const result = fillPreview(total, done, cells.length, settings.confirmFill);
    if (result === null) applyFill(thread, cells);
    else setPendingFill({ thread, cells, done, percent: result });
  };

  const declineFill = () => {
    if (pendingFill && session && settings.hints && settings.confirmFill && pendingFill.done === session.state.done
      && !fillWillAsk(pendingFill.cells.length)) setLine({ text: T.stitch.boundary, tip: 'boundary' });
    setPendingFill(null);
  };

  const acceptFill = () => {
    setPendingFill(null);
    // Пока окно открывается, мог прийти ещё один штрих. Не применять устаревшее предложение дважды.
    if (!session || !pendingFill || session.state.done !== pendingFill.done
        || selected !== pendingFill.thread || !settings.fill) return;
    applyFill(pendingFill.thread, pendingFill.cells);
  };

  const where = () => {
    if (!session || !size) return;
    act('where');
    setOutside(null);
    const t = threadFocus(session.state.left, choice, settings.autoNext).target;
    if (t < 0) return;
    if (t !== selected) setChoice(t);
    const c: Camera = api.current?.camera() ?? { s: 1, tx: 0, ty: 0 };
    const g = nearestGroup(pattern, session.state.stitched, t, (size.w / 2 - c.tx) / c.s, (size.h / 2 - c.ty) / c.s);
    if (g) {
      // Убираем предложение выбрать чужую нить от прежнего касания.
      const first = pic?.id === 'first-picture';
      const count = first ? fillRegion(pattern, session.state.stitched, g.cells[0]).length : 0;
      const corners = first && separateCorners(pattern, session.state.stitched, t);
      const view = corners && cornerView(pattern.w, pattern.h, size.w, size.h, c.s, settings.bigNumbers, showMap);
      const focus = corners && !view && !settings.bigNumbers && c.s < OPEN_DP
        ? centerOn(g.cx, g.cy, OPEN_DP, size.w, size.h) : undefined;
      const tip = settings.hints && settings.fill && count > 1 && !finishTip;
      setLine(tip ? {
        tip: view ? 'corners' : 'group',
        text: view ? T.stitch.corners(count) : T.stitch.group(count, fillWillAsk(count, settings.confirmFill)),
      } : null);
      api.current?.flyTo(g, view || focus);
      setMove((n) => n + 1);
    }
  };

  const tips = mouse ? T.stitch.hintsMouse : T.stitch.hints;
  // «Выбрать», имя нити и ошибки остаются доступны и без обучения.
  const hintText = hint === 'outside' ? T.stitch.outside(selected + 1)
    : hint && hint in tips ? tips[hint as keyof typeof tips] : null;
  const shown = message ? (!message.tip || hint === message.tip ? message : null)
    : hintText ? { text: hintText } : null;
  const hintID = message ? 'hint' : `hint-${hint}`;
  // Три катушки оставляют рядом свободное место. Отдаём его совету, не меняя размер канвы.
  const beside = THREAD_PADDING * 2 + THREAD_ITEM * pattern.threads.length;
  const sideHint = !mouse && pic?.id === 'first-picture' && shown && shown.pick === undefined
    && size && size.w - beside - 8 >= 160 * Math.max(1, fontScale) && shown.text.length <= 70;
  // «Тайна»: до последнего стежка ни названия, ни «О картине», ни мини-карты, ни силуэта издалека
  const mystery = !!newMystery || !!session?.mystery;
  const about = !mystery && !!pic && hasAbout(pic);

  const right = (
    <View style={styles.right}>
      <View style={styles.tally}>
        <Txt dim testID="percent">{T.common.percent(progress)}</Txt>
        {mystery && !secretTitle && session ? (
          <Txt style={styles.amount} testID="mystery-amount">{T.mystery.amount(session.state.done, session.state.total)}</Txt>
        ) : null}
      </View>
      <Pressable onPress={() => setPanel(panel ? null : 'menu')} hitSlop={10} accessibilityRole="button"
        accessibilityLabel={T.stitch.menu} style={styles.menuBtn} testID="menu">
        <Icon name="more" color={theme.text} />
      </Pressable>
    </View>
  );

  return (
    <Screen title={mystery ? (secretTitle ?? T.mystery.title) : title} onBack={onBack} wide right={right}>
      <View style={[styles.canvas, { backgroundColor: theme.dark ? field.dark : field.light }]} onLayout={(e) => {
        const next = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
        sizeRef.current = next;
        setSize(next);
      }} testID="canvas">
        {/* Палитра появляется до первого кадра. Непрозрачная канва сама закроет надпись. */}
        {!broken ? (
          <View style={[StyleSheet.absoluteFill, styles.underlay]} aria-hidden={numbers !== null}>
            <View style={[styles.wait, { backgroundColor: theme.surface }]}>
              {(!session || !font || !size) ? <ActivityIndicator color={theme.accent} /> : null}
              <Txt>{T.common.loading}</Txt>
            </View>
          </View>
        ) : null}
        {broken ? <Txt style={styles.msg}>{T.stitch.broken}</Txt>
          : size && font && session ? (
            <StitchCanvas canvas={look}
              pattern={pattern} stitched={session.state.stitched} selected={selected}
              mosaic={settings.style === 'mosaic'} hatch={settings.highlight === 'hatch'}
              bigNumbers={settings.bigNumbers} fill={settings.fill} font={font}
              width={size.w} height={size.h} apiRef={api} dark={theme.dark} mystery={mystery} showMap={showMap}
              suspendKeys={!!pendingFill || pickerOpen}
              initial={openCamera(pattern.w, pattern.h, size.w, size.h, settings.bigNumbers, session.at, pic?.id === 'first-picture')}
              onStroke={onStroke} onForeign={onForeign} onPick={onPick} onFill={onFill} onTick={tick}
              onNumbers={setNumbers}
              onCamera={() => { setOutside(null); setLine(null); act('camera'); setMove((n) => n + 1); }}
            />
          ) : null}
        {/* доля вышитого — тонкой линией кумачом по верху канвы: прогресс виден краем глаза (3.5) */}
        <View style={[styles.progress, { width: `${progress}%`, backgroundColor: theme.accent }]} testID="progress-line" />
        {shown && !finishing && !sideHint ? (
          // строка поверх канвы приходит снизу и уходит вниз, а не появляется рывком (3.7); новый текст —
          // в той же строке: две строки разом, уходящая и новая, путали бы и глаз, и сценарий
          <Animated.View entering={Platform.OS === 'web' ? undefined : FadeInDown.duration(180)}
            exiting={Platform.OS === 'web' ? undefined : FadeOutDown.duration(180)}
            style={[styles.line, { backgroundColor: theme.surface, borderColor: theme.border }, shown.pick === undefined && styles.through]}
            testID={hintID}>
            <View style={styles.message}>
              <Txt style={styles.lineText}>{shown.text}</Txt>
              {hint === 'hold' ? <Txt dim style={styles.holdTip} testID="hint-hold">{tips.hold}</Txt> : null}
            </View>
            {shown.pick !== undefined ? (
              <Button small kind="secondary" label={T.stitch.pick} testID="pick"
                onPress={() => { pickThread(shown.pick!); setLine(null); }} />
            ) : null}
          </Animated.View>
        ) : null}
        {panel ? (
          <Pressable style={styles.backdrop} onPress={() => setPanel(null)} accessibilityLabel={T.stitch.close} testID="panel-close">
            <Pressable style={[styles.panel, panel === 'about' && styles.aboutPanel, { backgroundColor: theme.surface, borderColor: theme.border }]}
              onPress={() => undefined} testID={panel === 'menu' ? 'menu-panel' : 'about-panel'}>
              {panel === 'menu' ? (
                <>
                  {about ? <Button kind="ghost" label={T.stitch.about} onPress={() => setPanel('about')} testID="menu-about" /> : null}
                  <Txt dim style={styles.panelLabel}>{T.stitch.style}</Txt>
                  <Segmented<StitchStyle> value={settings.style} onChange={(v) => update({ style: v })} testID="menu-style"
                    options={[{ id: 'cross', label: T.stitch.styles.cross }, { id: 'mosaic', label: T.stitch.styles.mosaic }]} />
                  {hasMusic ? (
                    <ToggleRow label={T.stitch.music} value={settings.music} testID="menu-music"
                      onChange={(v) => { update({ music: v }); if (v) musicStart(); else musicEnabled(false); }} />
                  ) : null}
                  {hasMusic && settings.music ? (
                    <Button kind="ghost" small label={T.stitch.nextTrack} onPress={musicNext} testID="menu-next-track" />
                  ) : null}
                  <Txt dim style={styles.panelLabel}>{T.stitch.ambience}</Txt>
                  <Segmented<Ambience> value={settings.ambience} onChange={(v) => update({ ambience: v })} testID="menu-ambience"
                    options={[
                      { id: 'off', label: T.settings.ambiences.off }, { id: 'rain', label: T.settings.ambiences.rain },
                      { id: 'fire', label: T.settings.ambiences.fire },
                    ]} />
                  <CanvasPicker value={canvasId} testID="menu-canvas" onChange={(id) => {
                    setCanvasId(id);
                    if (session) void session.setCanvas(id);
                  }} />
                  {onLooks ? <Button kind="ghost" label={T.stitch.looks} onPress={() => { setPanel(null); onLooks(selected); }} testID="menu-looks" /> : null}
                  {onSettings ? <Button kind="ghost" label={T.stitch.settings} onPress={() => { setPanel(null); onSettings(selected); }} testID="menu-settings" /> : null}
                </>
              ) : (
                <ScrollView contentContainerStyle={styles.aboutBody}>
                  {pic ? <PicAbout pic={pic} /> : null}
                  <Button kind="secondary" small label={T.stitch.close} onPress={() => setPanel(null)} testID="about-close" />
                </ScrollView>
              )}
            </Pressable>
          </Pressable>
        ) : null}
      </View>
      <Dialog onClose={declineFill} notice={pendingFill ? {
        title: T.stitch.fillTitle,
        text: T.stitch.fillAmount(pendingFill.cells.length, pendingFill.percent, pendingFill.done, session?.state.total),
        choice: {
          accept: T.stitch.fillAll, decline: T.stitch.fillByHand, onAccept: acceptFill,
          skip: {
            label: T.stitch.skipConfirm, checked: !settings.confirmFill,
            onChange: skip => update({ confirmFill: !skip }),
          },
          preview: font && session ? {
            label: T.stitch.showGroup,
            title: T.stitch.threadName(pendingFill.thread + 1, threadLabel(pattern.threads[pendingFill.thread])),
            caption: T.stitch.future,
            content: <FillPreview pattern={pattern} stitched={session.state.stitched} group={pendingFill.cells} mystery={mystery} font={font} />,
          } : undefined,
        },
      } : null} />
      <Animated.View style={[styles.bar, hudStyle, finishing && styles.off]}>
        {/* «Где ещё?» — лупа и остаток нити в «пилюле» (разбор оформления 31.10.2026, 3.6) */}
        <View style={styles.tools}>
          <Pressable onPress={where} disabled={target < 0} accessibilityRole="button" testID="where"
            style={({ pressed }) => [styles.where, longBar && styles.tight, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.8 : 1 }]}>
            {!longBar || size.w >= 380 ? <Icon name="search" color={theme.text} size={20} /> : null}
            <Txt bold style={styles.whereText}>
              {target < 0 ? T.stitch.where : target !== selected ? T.stitch.findThread(target + 1) : `${T.stitch.where} ${left}`}
            </Txt>
          </Pressable>
          {!mystery ? (
            <Pressable onPress={() => setShowMap(open => !open)} accessibilityRole="button"
              accessibilityState={{ expanded: showMap }} testID="toggle-map"
              style={({ pressed }) => [styles.where, longBar && styles.tight, { backgroundColor: theme.surface, borderColor: showMap ? theme.accent : theme.border, opacity: pressed ? 0.8 : 1 }]}>
              <Txt bold style={styles.whereText}>{showMap ? T.stitch.hideMap : T.stitch.map}</Txt>
            </Pressable>
          ) : null}
          {session && longBar && selected >= 0 ? (
            <AllThreads threads={pattern.threads} left={session.state.left} selected={selected} autoNext={settings.autoNext}
              open={pickerOpen} setOpen={setPickerOpen} onSelect={(t) => { pickThread(t); setLine(null); }} />
          ) : null}
        </View>
        {session ? (
          <ThreadBar threads={pattern.threads} left={session.state.left} selected={selected} stay={justDone}
            onSelect={(t) => { pickThread(t); setLine(null); }}
            onLong={(t) => setLine({ text: T.stitch.threadName(t + 1, threadLabel(pattern.threads[t])) })} />
        ) : null}
        {sideHint && !finishing ? (
          <View pointerEvents="none" style={[styles.sideHint, { left: beside }]} testID={hintID}>
            <Txt style={styles.sideText}>{shown.text}</Txt>
          </View>
        ) : null}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1, overflow: 'hidden' },
  msg: { margin: 24 },
  underlay: { pointerEvents: 'none', alignItems: 'center', justifyContent: 'center' },
  wait: { padding: 12, gap: 8, borderRadius: 6 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tally: { alignItems: 'flex-end' },
  amount: { fontSize: 13 },
  menuBtn: { width: 30, height: 40, alignItems: 'center', justifyContent: 'center' },
  // строка — поверх канвы: её появление не меняет размер канвы и не сдвигает клетки
  line: { position: 'absolute', left: 8, right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
  message: { flex: 1, gap: 4 },
  lineText: { fontSize: 15 },
  holdTip: { fontSize: 14, lineHeight: 18 },
  progress: { position: 'absolute', left: 0, top: 0, height: 2, pointerEvents: 'none' },
  // строка без кнопки не мешает вышивать клетки под ней
  through: { pointerEvents: 'none' },
  off: { pointerEvents: 'none' },
  backdrop: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20, 20, 24, 0.25)' },
  panel: { position: 'absolute', top: 8, right: 8, width: 260, maxWidth: '92%', borderWidth: 1, borderRadius: 8, padding: 12, gap: 8 },
  // «О картине» — по высоте текста, не больше 85 % канвы (разбор оформления 31.10.2026, Б3: была во всю высоту)
  aboutPanel: { left: 8, width: undefined, maxWidth: 520, maxHeight: '85%' },
  panelLabel: { fontSize: 13, marginTop: 4 },
  aboutBody: { gap: 8 },
  bar: { paddingTop: 6 },
  tools: { flexDirection: 'row', alignItems: 'center', paddingRight: 10 },
  where: {
    flexShrink: 1, marginLeft: 10, marginBottom: 4, flexDirection: 'row', alignItems: 'center', gap: 8,
    minHeight: 42, paddingHorizontal: 14, borderRadius: 21, borderWidth: 1,
  },
  tight: { marginLeft: 6, paddingHorizontal: 8, gap: 4 },
  sideHint: { position: 'absolute', right: 8, bottom: 0, top: 52, justifyContent: 'center', maxWidth: 420 },
  sideText: { fontSize: 14, lineHeight: 17 },
  whereText: { fontSize: 15, flexShrink: 1, textAlign: 'center' },
});
