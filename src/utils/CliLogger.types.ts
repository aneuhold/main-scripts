/**
 * Handle to one live loading indicator. The handle is intentionally dumb. All
 * spinner coordination lives inside {@link CliLogger}.
 */
export type CliLoggerSpinner = {
  /** Replaces the status text shown next to the spinner. */
  update: (text: string) => void;
  /** Signals activity: hides the spinner if shown and restarts any delay. */
  poke: () => void;
  /** Stops the spinner and prints a success line. */
  succeed: (text?: string) => void;
  /** Stops the spinner and prints a failure line. */
  fail: (text?: string) => void;
  /** Stops the spinner without printing a result line. */
  stop: () => void;
};
