import { useEffect, useState } from 'react';
import { type HintAction, type HintId, type HintState, hintsAfter, nextHint, rememberHints } from '../engine/hints';
import { usePlayer } from './player';

/** Показываем один совет за раз. Уход с экрана или пауза в игре не сбрасывают историю. */
export function useCanvasHint(state: Omit<HintState, 'done'>, enabled: boolean, topic?: HintId | null) {
  const { player: { hints: done }, update } = usePlayer();
  const [active, setActive] = useState<HintId | null>(null);
  const [visible, setVisible] = useState(false);
  const next = enabled ? nextHint({ ...state, done }, active, topic) : null;

  useEffect(() => {
    // Первое касание двойного жеста ещё не повод показывать и списывать совет о кисти.
    const timer = setTimeout(() => {
      setActive(next);
      setVisible(!!next);
    }, next === 'brush' ? 350 : 0);
    return () => clearTimeout(timer);
  }, [next]);

  const hint = visible && active === next ? active : null;
  useEffect(() => {
    if (!hint) return;
    update(p => ({ hints: rememberHints(p.hints, hint) }));
    // Убираем текст, сохраняя тему до смены ситуации. Без ввода не запускаем череду советов.
    const timer = setTimeout(() => setVisible(false), 8000);
    return () => clearTimeout(timer);
  }, [hint, update]);

  const act = (action: HintAction) => {
    if (!enabled) return;
    if (active && hintsAfter([], action).includes(active)) setActive(null);
    if (hintsAfter(done, action).length !== done.length) {
      update(p => ({ hints: hintsAfter(p.hints, action) }));
    }
  };
  return { hint, act };
}
