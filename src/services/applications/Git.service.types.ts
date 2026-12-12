/**
 * A git worktree, as listed by `git worktree list`.
 */
export type WorktreeInfo = {
  path: string;
  branch: string;
  commit: string;
  isMain: boolean;
};
