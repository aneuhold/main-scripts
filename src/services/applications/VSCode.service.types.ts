/**
 * Represents information about a VS Code workspace storage directory.
 */
export type WorkspaceStorageInfo = {
  /** The hash-based directory name for this workspace */
  storageHash: string;
  /** The absolute path to the workspace storage directory */
  storagePath: string;
  /** The workspace folder path */
  workspacePath: string;
};

/**
 * Supported editor types for workspace storage
 */
export enum VSCodeEditorType {
  VSCode = 'VSCode',
  VSCodeInsiders = 'VSCodeInsiders',
  Cursor = 'Cursor',
  Windsurf = 'Windsurf'
}
