import type { DayKey, Muscle } from '@/domain/types';

/** The shapes every chart in the app takes. See index.ts for the components. */

export interface LinePoint {
  day: DayKey;
  value: number;
  /** Extra line in the tooltip and table, e.g. "80 kg × 5". */
  detail?: string;
}

export interface LineSeries {
  name: string;
  /** Oldest first. */
  points: readonly LinePoint[];
  /**
   * line: joined points with a marker on each (or only the last when crowded)
   * dots: loose points without a line, e.g. raw weigh-ins behind an average
   */
  look?: 'line' | 'dots';
  /**
   * Which colour slot, 1 to 3. Give the same thing the same slot in every
   * chart. Defaults to the position in the list. 'quiet' is grey, for context.
   */
  slot?: 1 | 2 | 3 | 'quiet';
}

/** A shaded range to aim for. */
export interface Band {
  min: number;
  max: number;
  label: string;
}

/** A dashed horizontal line with a name. */
export interface Reference {
  value: number;
  label: string;
}

/** Something that happened on a day, drawn as a thin vertical line. */
export interface Mark {
  day: DayKey;
  label: string;
}

interface Shared {
  /** What the chart shows. Read out by VoiceOver and used as the table's caption. */
  label: string;
  /** Full value with unit for tooltips and the table: "82.5 kg". */
  format: (value: number) => string;
  /** Short value for the axis. Defaults to `format`. */
  axisFormat?: (value: number) => string;
  band?: Band;
  reference?: Reference;
  /** Height of the drawing in pixels. */
  height?: number;
}

export interface LineChartProps extends Shared {
  /** One to three series on one shared scale. Never two scales in one chart. */
  series: readonly LineSeries[];
  /** First and last day shown. Defaults to the first and last point. */
  from?: DayKey;
  to?: DayKey;
  marks?: readonly Mark[];
  /** Start the vertical axis at zero. Off by default for lines. */
  fromZero?: boolean;
}

export interface Bar {
  key: string;
  /** Under the bar, short: "3 Feb". */
  label: string;
  /** Tooltip and table heading, long: "Week of 3 February". Defaults to label. */
  title?: string;
  value: number;
  detail?: string;
  /** The week or month still going on: drawn lighter. */
  unfinished?: boolean;
}

export interface BarChartProps extends Shared {
  /** Oldest first. The vertical axis always starts at zero. */
  bars: readonly Bar[];
}

export interface SparklineProps {
  values: readonly number[];
  /** Full sentence for VoiceOver: "Bench press max, up 6 kg in 3 months". */
  label: string;
  width?: number;
  height?: number;
}

/**
 * How a muscle is filled in on the body map.
 *  - under / in / over: this week's sets against the goal
 *  - none: trained, but there's no goal to compare with
 *  - direct / helper: what an exercise trains
 *  - picked: chosen by the user
 * Leave a muscle out to draw it plain.
 */
export type MuscleFill = 'under' | 'in' | 'over' | 'none' | 'direct' | 'helper' | 'picked';

export interface BodyMapProps {
  fills: Partial<Record<Muscle, MuscleFill>>;
  /** Full sentence for VoiceOver, e.g. "On target: chest, lats. Under target: calves." */
  label: string;
  /** Makes the muscles tappable. */
  onSelect?: (muscle: Muscle) => void;
  /** Front and back next to each other (default), or only one of them. */
  view?: 'both' | 'front' | 'back';
}
