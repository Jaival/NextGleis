import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Flap } from './Flap';
import type { Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

// A clock time on the cells of a split-flap display. The row carries the
// accessibility label.
export function FlapTime({ time, color }: { time: string; color?: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.row}>
      {[...time].map((char, index) =>
        char === ':' ? (
          <Text key={index} style={styles.digit}>
            :
          </Text>
        ) : (
          <Flap key={index} value={char} style={styles.cell}>
            <Text style={[styles.digit, color !== undefined && { color }]}>{char}</Text>
            <View style={styles.seam} />
          </Flap>
        ),
      )}
    </View>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    cell: {
      minWidth: 26,
      paddingHorizontal: 4,
      paddingVertical: 2,
      alignItems: 'center',
      backgroundColor: colors.muted,
    },
    digit: { ...type.title, color: colors.foreground, fontVariant: ['tabular-nums'] },
    seam: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: '50%',
      height: 1,
      backgroundColor: colors.card,
    },
  });
}
