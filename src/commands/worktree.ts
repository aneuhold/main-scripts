import {
  DR,
  ErrorUtils,
  FileSystemService,
  GlobMatchingService
} from '@aneuhold/core-ts-lib';
import { select } from '@inquirer/prompts';
import { copy } from 'fs-extra';
import path from 'path';
import GitService from '../services/applications/Git.service.js';
import VSCodeService from '../services/applications/VSCode.service.js';
import CLIService from '../services/CLI.service.js';
import { ConfigService } from '../services/Config.service.js';
import { ProjectConfigService } from '../services/ProjectConfig.service.js';
import { SetupProfileService } from '../services/SetupProfile.service.js';
import open from './open.js';
import setup from './setup.js';

/**
 * Creates a new worktree with optional branch name.
 * If no branch name provided, uses smart defaults.
 *
 * @param branchName Optional branch name. If not provided, creates worktree on main or temp branch
 * @param forceSetup Whether to run project setup regardless of `worktreeConfig.autoSetup`
 * @param profileName Name of the setup profile, passed to project setup. Giving it also runs setup. `true` only lists the available profiles, without creating a worktree.
 * @param paneSplits Comma-separated split per pane, passed to project setup. Giving it also runs setup.
 * @param paneCommands One command per pane, passed to project setup. Giving it also runs setup.
 */
export async function addWorktree(
  branchName?: string,
  forceSetup = false,
  profileName?: string | true,
  paneSplits?: string,
  paneCommands?: string[]
): Promise<void> {
  try {
    const project = await ProjectConfigService.getCurrentProject();

    if (profileName === true) {
      DR.logger.info(SetupProfileService.describeProfiles(project));
      return;
    }

    // Validate setup options before creating anything
    const hasSetupOptions =
      profileName !== undefined ||
      paneSplits !== undefined ||
      paneCommands !== undefined;
    if (
      hasSetupOptions &&
      !SetupProfileService.getPanes(
        project,
        profileName,
        paneSplits,
        paneCommands
      )
    ) {
      return;
    }

    const config = await ConfigService.loadConfig();

    // Validate we're in a git repository
    const { didComplete: isGitRepo } = await CLIService.execCmd(
      'git rev-parse --git-dir'
    );
    if (!isGitRepo) {
      DR.logger.error('Not in a git repository');
      return;
    }

    // Determine branch name if not provided
    let targetBranch = branchName;
    if (!targetBranch) {
      targetBranch = await getSmartDefaultBranch();
    }

    // Use the main worktree's folder name as the prefix so that creating a
    // worktree from within another worktree doesn't stack names like
    // `repo-wt-foo-wt-bar`.
    const mainWorktreePath = await GitService.getMainWorktreePath();
    const mainFolder = path.basename(mainWorktreePath);

    // Calculate target path
    const worktreeName = `${mainFolder}-wt-${targetBranch}`;
    const baseDir = config.worktreeBaseDir || '../';
    const targetPath = path.resolve(process.cwd(), baseDir, worktreeName);

    DR.logger.info(
      `Creating worktree for branch '${targetBranch}' at ${targetPath}...`
    );

    // Create worktree with new branch
    await GitService.addWorktree(targetBranch, targetPath);

    // Change to the new worktree directory
    process.chdir(targetPath);
    DR.logger.info(`Changed directory to: ${targetPath}`);

    // Copy extra files if configured
    if (project?.worktreeConfig?.extraFilesToCopy) {
      await copyExtraFiles(project.worktreeConfig.extraFilesToCopy);
    }

    // Copy VS Code workspace storage from the source workspace to the worktree
    try {
      await VSCodeService.copyWorkspaceStorage(mainWorktreePath, targetPath, {
        // Exclude chat sessions as they can be large and are typically not needed
        // exclude: ['chatSessions', 'chatEditingSessions']
      });
    } catch (error) {
      DR.logger.warn(
        `Could not copy VS Code workspace storage: ${ErrorUtils.getErrorString(error)}`
      );
      DR.logger.info(
        'This is not critical - VS Code will create fresh settings when you open the worktree.'
      );
    }

    // Run postCreate commands if configured
    if (project?.worktreeConfig?.postCreateCommands) {
      DR.logger.info('Running post-create commands...');
      for (const cmd of project.worktreeConfig.postCreateCommands) {
        DR.logger.info(`Running: ${cmd}`);
        const { output } = await CLIService.execCmd(cmd, false, targetPath);
        console.log(output);
      }
    }

    // Run setup if autoSetup is true, or if the caller forced it via --setup
    // or a setup option
    const shouldRunSetup =
      forceSetup || hasSetupOptions || !!project?.worktreeConfig?.autoSetup;
    if (shouldRunSetup) {
      DR.logger.info('Running project setup...');
      try {
        await setup(profileName, paneSplits, paneCommands);
      } catch (error) {
        DR.logger.error(`Setup failed: ${ErrorUtils.getErrorString(error)}`);
        DR.logger.warn('Worktree created but setup encountered errors');
      }
    }

    // Open the project in the appropriate editor
    if (project?.worktreeConfig?.openEditorOnCreate ?? true) {
      await open();
    }

    DR.logger.success(`Worktree created successfully at: ${targetPath}
cd ${targetPath}`);
  } catch (error) {
    DR.logger.error(
      `Failed to create worktree: ${ErrorUtils.getErrorString(error)}`
    );
  }
}

/**
 * Gets smart default branch name based on current branch.
 * If on main/master, creates temp branch. Otherwise, creates worktree on main.
 *
 * @returns The branch name to use
 */
async function getSmartDefaultBranch(): Promise<string> {
  // Get current branch name
  const { output: currentBranch } = await CLIService.execCmd(
    'git branch --show-current'
  );
  const branch = currentBranch.trim();

  // Check if we're on main or master
  if (branch === 'main' || branch === 'master') {
    // Find next available temp branch
    for (let tempNum = 1; tempNum < 1000; tempNum++) {
      const tempBranch = `temp${tempNum}`;
      const { didComplete } = await CLIService.execCmd(
        `git show-ref --verify refs/heads/${tempBranch}`
      );
      if (!didComplete) {
        // Branch doesn't exist, use it
        return tempBranch;
      }
    }
    // Fallback if we somehow can't find an available temp branch
    return `temp-${Date.now()}`;
  }

  // Return main or master (check which exists)
  const { didComplete: hasMain } = await CLIService.execCmd(
    'git show-ref --verify refs/heads/main'
  );
  if (hasMain) {
    return 'main';
  }
  return 'master';
}

/**
 * Copies extra files from the main project directory to the worktree.
 *
 * @param patterns File names or glob patterns to copy
 */
async function copyExtraFiles(patterns: string[]): Promise<void> {
  try {
    const mainWorktreePath = await GitService.getMainWorktreePath();
    const currentPath = process.cwd();

    DR.logger.info('Copying extra files...');

    // Get all files from main worktree
    const allFiles = await FileSystemService.getAllFilePaths(mainWorktreePath);

    // Get matching files using GlobMatchingService
    const matchingFiles = GlobMatchingService.getMatchingFiles(
      allFiles,
      mainWorktreePath,
      patterns,
      []
    );

    if (matchingFiles.length === 0) {
      DR.logger.verbose.info('No files matched the provided patterns');
      return;
    }

    for (const sourcePath of matchingFiles) {
      try {
        const relativePath = path.relative(mainWorktreePath, sourcePath);
        const destPath = path.join(currentPath, relativePath);

        DR.logger.verbose.info(`Copying ${relativePath}...`);
        await copy(sourcePath, destPath, { overwrite: true });
      } catch (fileError) {
        DR.logger.verbose.error(
          `Error copying file: ${ErrorUtils.getErrorString(fileError)}`
        );
      }
    }

    DR.logger.success(`Copied ${matchingFiles.length} files`);
  } catch (error) {
    DR.logger.error(
      `Failed to copy extra files: ${ErrorUtils.getErrorString(error)}`
    );
  }
}

/**
 * Lists all worktrees in a table format.
 */
export async function listWorktrees(): Promise<void> {
  try {
    const worktrees = await GitService.getWorktreesInfo();

    if (worktrees.length === 0) {
      DR.logger.info('No worktrees found');
      return;
    }

    // Format worktrees for console.table
    const tableData = worktrees.map((wt) => ({
      Status: wt.isMain ? 'Base' : 'Worktree',
      Branch: wt.branch || '(detached)',
      Commit: wt.commit.slice(0, 8),
      Path: wt.path
    }));

    console.log('\n');
    console.table(tableData);
  } catch (error) {
    DR.logger.error(
      `Failed to list worktrees: ${ErrorUtils.getErrorString(error)}`
    );
  }
}

/**
 * Removes a worktree using an interactive selection menu.
 *
 * @param force Whether to force removal even with uncommitted changes
 */
export async function removeWorktree(force = false): Promise<void> {
  try {
    const worktrees = await GitService.getWorktreesInfo();

    // Filter out main worktree - can't remove it
    const removableWorktrees = worktrees.filter((wt) => !wt.isMain);

    if (removableWorktrees.length === 0) {
      DR.logger.info('No worktrees to remove (only main worktree exists)');
      return;
    }

    // Create choices for the prompt
    const choices = removableWorktrees.map((wt) => ({
      name: `${wt.branch || '(detached)'} - ${wt.path}`,
      value: wt
    }));

    // Show interactive prompt
    const { path: targetPath, branch } = await select({
      message: 'Select a worktree to remove:',
      choices
    });

    DR.logger.info(`Removing worktree at: ${targetPath}`);

    // Windows of unrelated repos can also show main or master in their title, so
    // those branches aren't used to find windows
    const isDefaultBranch = branch === 'main' || branch === 'master';
    await VSCodeService.closeEditorWindows(
      targetPath,
      isDefaultBranch ? undefined : branch
    );

    // Remove worktree (git will handle dirty check unless --force is used)
    await GitService.removeWorktree(targetPath, force);

    // Also remove the VS Code workspace storage for everything in this worktree
    try {
      const deletedPaths =
        await VSCodeService.deleteWorkspacesInDirectory(targetPath);
      for (const deletedPath of deletedPaths) {
        DR.logger.verbose.info(
          `Removed VS Code workspace storage for: ${deletedPath}`
        );
      }
    } catch (storageError) {
      DR.logger.verbose.warn(
        `Could not remove VS Code workspace storage: ${ErrorUtils.getErrorString(storageError)}`
      );
    }

    DR.logger.success(`Worktree removed: ${targetPath}`);
  } catch (error) {
    DR.logger.error(
      `Failed to remove worktree: ${ErrorUtils.getErrorString(error)}`
    );
  }
}
