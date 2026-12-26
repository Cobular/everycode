export interface SegmentedChoiceProps {
  labels: readonly string[];
  /** -1 for none. */
  selected: number;
  onSelect(index: number): void;
}
