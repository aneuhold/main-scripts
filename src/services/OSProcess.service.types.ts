export type ProcessInfo = {
  pid: number;
  /** The name the process runs under, with any path and login `-` prefix removed. */
  commandName: string;
  /**
   * Identifies the terminal the process is attached to, undefined when it is
   * attached to none. Check whether it is set, compare it against another
   * process's value to find the ones sharing a terminal, or show it as a
   * label. Its shape differs by OS, so nothing is read out of it or built
   * from it. Values look like:
   *
   * - Mac: `ttys003`
   * - Linux: `pts/3` or `tty1`
   * - Windows: `30796`, the PID of the terminal host it descends from
   *
   * Only present when {@link ProcessDetail.TerminalId} is requested.
   */
  terminalId?: string;
  /**
   * Whether the process heads its own group rather than belonging to a group
   * another process heads.
   *
   * Only present when {@link ProcessDetail.LeadsOwnGroup} is requested.
   */
  leadsOwnGroup?: boolean;
  /** Only present when {@link ProcessDetail.Cwd} is requested. */
  cwd?: string;
  /** Only present when {@link ProcessDetail.MemoryBytes} is requested. */
  memoryBytes?: number;
};

/**
 * A piece of information about a process that costs a lookup beyond the
 * listing itself, and so is gathered only when it is asked for.
 */
export enum ProcessDetail {
  TerminalId = 'terminalId',
  LeadsOwnGroup = 'leadsOwnGroup',
  Cwd = 'cwd',
  MemoryBytes = 'memoryBytes'
}
