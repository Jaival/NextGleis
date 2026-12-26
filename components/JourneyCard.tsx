import { memo } from 'react';
import { ConnectionRow as AnzeigerRow } from './anzeiger/ConnectionRow';
import { ConnectionRow as NetzplanRow } from './netzplan/ConnectionRow';
import { useTheme } from '@/lib/useTheme';
import type { Journey } from '@/types';

export type JourneyCardProps = {
  journey: Journey;
  // The screen's clock; see useNow.
  now: string;
  onOpen: (journey: Journey) => void;
  // Where it goes, for a list that mixes connections between different stops.
  title?: string;
  // When its reminder rings, if it has one.
  reminderAt?: string;
};

// One connection in a list, drawn by the design in use. Tapping opens the
// connection's own screen with every change.
function JourneyCardBase(props: JourneyCardProps) {
  const { skin } = useTheme();
  return skin === 'anzeiger' ? <AnzeigerRow {...props} /> : <NetzplanRow {...props} />;
}

// `now` moves every 15 seconds, so every card re-renders on each tick; what the
// memo saves is the re-render when only the parent does (a menu opening, a
// refetch that returned the same connections).
export const JourneyCard = memo(JourneyCardBase);
