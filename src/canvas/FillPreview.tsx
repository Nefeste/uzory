import type { SkFont } from '@shopify/react-native-skia';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Pattern } from '../engine/pattern';
import { fillPlan } from './fillPlan';
import { StitchCanvas, type CanvasApi } from './StitchCanvas';

/** Монтируется только по запросу игрока. У рабочей канвы свой независимый экземпляр. */
export function FillPreview({ pattern, stitched, group, mystery, font }: {
  pattern: Pattern;
  stitched: Uint8Array;
  group: readonly number[];
  mystery: boolean;
  font: SkFont;
}) {
  const api = useRef<CanvasApi | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const plan = useMemo(() => fillPlan(pattern, stitched, group, mystery), [pattern, stitched, group, mystery]);
  return (
    <View style={{ flex: 1, overflow: 'hidden' }} pointerEvents="none" testID="fill-preview"
      onLayout={({ nativeEvent: { layout } }) => setSize({ w: layout.width, h: layout.height })}>
      {size.w > 24 && size.h > 24 ? (
        <StitchCanvas pattern={plan.pattern} stitched={plan.stitched} selected={-1} font={font}
          width={size.w} height={size.h} apiRef={api} initial="fit" viewOnly fixed ghost
          mosaic={false} hatch={false} bigNumbers={false} fill={false} />
      ) : null}
    </View>
  );
}
