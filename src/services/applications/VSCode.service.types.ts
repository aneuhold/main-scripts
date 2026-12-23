/**
 * Represents information about a VS Code workspace storage directory.
 */
export type WorkspaceStorageInfo = {
  /** The hash-based directory name for this workspace */
  storageHash: string;
  /** The absolute path to the workspace storage directory */
  storagePath: string;
  /** The path of the workspace folder or `.code-workspace` file */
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
