import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { duration, easing } from '@/lib/motion';

type Props = { style?: StyleProp<ViewStyle>; children: ReactNode };

// Edge-on when it mounts, then turns to the front. A shared value, because its
// start is part of the first draw. With an `entering` or a CSS animation Android
// drew the new value flat for a frame before it turned.
function TurningFlap({ style, children }: Props) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const ms = reduced ? duration.fast : duration.base;
    progress.set(
      withTiming(1, {
        duration: ms,
        easing: reduced ? easing.out : easing.turn,
        // The default would skip the fade below as well.
        reduceMotion: ReduceMotion.Never,
      }),
    );
    const timer = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(timer);
  }, [progress, reduced]);

  // Reduce motion: the change still shows, without the turn.
  const turn = useAnimatedStyle(() =>
    reduced
      ? { opacity: progress.get() }
      : { transform: [{ perspective: 400 }, { rotateX: `${90 * (1 - progress.get())}deg` }] },
  );

  // A plain view after the turn. React still holds the animated style's edge-on
  // start, and a theme change could put it back and hide the new time.
  if (done) return <View style={style}>{children}</View>;
  return <Animated.View style={[style, turn]}>{children}</Animated.View>;
}

// One flap of the display: it turns over when `value` changes. A flap that was
// not on screen with another value stays still, so a board that loads or scrolls
// does not flicker.
export function Flap({ value, ...props }: Props & { value: string }) {
  const [shown, setShown] = useState({ value, turns: 0 });
  if (shown.value !== value) setShown({ value, turns: shown.turns + 1 });

  if (shown.turns === 0) return <View {...props} />;
  // The key makes each new value a new flap.
  return <TurningFlap key={shown.turns} {...props} />;
}
