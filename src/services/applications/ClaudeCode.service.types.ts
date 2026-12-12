/**
 * The kinds of data Claude Code stores on disk for its sessions.
 */
export enum ClaudeStorageKind {
  Scratchpad = 'scratchpad',
  Transcript = 'transcript',
  FileHistory = 'file-history'
}

/**
 * The data one Claude Code session holds in one storage location.
 */
export type ClaudeStorageItem = {
  kind: ClaudeStorageKind;
  /** The session's cwd with non-alphanumerics as `-`. Empty for file history. */
  projectKey: string;
  sessionId: string;
  paths: string[];
  sizeBytes: number;
  modifiedAt: Date;
  isRunning: boolean;
};
