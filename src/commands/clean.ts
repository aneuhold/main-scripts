import { DR, ErrorUtils } from '@aneuhold/core-ts-lib';
import { checkbox, confirm } from '@inquirer/prompts';
import fs from 'fs-extra';
import ClaudeCodeService from '../services/applications/ClaudeCode.service.js';
import CLIService from '../services/CLI.service.js';
import GitService from '../services/applications/Git.service.js';
import type { ClaudeStorageItem } from '../services/applications/ClaudeCode.service.types.js';

/**
 * Different things that can be cleaned.
 */
enum CleanTarget {
  Branches = 'branches',
  ClaudeStorage = 'claude-storage'
}

/**
 * The main entry-point for the `clean` command.
 *
 * @param cleanTarget The target to clean.
 */
export default async function clean(cleanTarget?: string): Promise<void> {
  if (!cleanTarget) {
    DR.logger.error(
      `No target was specified. See below for a list of valid targets:`
    );
    logValidCleanTargets();
    return;
  }

  const normalizedTarget = cleanTarget.toLowerCase();

  if (!isCleanTarget(normalizedTarget)) {
    DR.logger.error(
      `The target "${normalizedTarget}" is not a valid target. See below ` +
        `for a list of valid targets:`
    );
    logValidCleanTargets();
    return;
  }

  switch (normalizedTarget) {
    case CleanTarget.Branches:
      await cleanBranches();
      break;
    case CleanTarget.ClaudeStorage:
      await cleanClaudeStorage();
      break;
  }
}

/**
 * Returns true if the given string is a valid {@link CleanTarget}.
 *
 * @param value the string to check
 */
function isCleanTarget(value: string): value is CleanTarget {
  const values: string[] = Object.values(CleanTarget);
  return values.includes(value);
}

/**
 * Runs `git fetch --prune` to remove stale remote-tracking references, then
 * deletes every local branch besides `main` and the branches checked out in
 * a worktree.
 */
async function cleanBranches() {
  DR.logger.success(`Fetching and pruning remote-tracking references...`);
  // git fetch writes progress to stderr even when it succeeds, so the output
  // is logged without checking whether the command completed.
  const { output: fetchOutput } = await CLIService.execCmd(
    `git fetch --prune`,
    false
  );
  DR.logger.info(fetchOutput);

  const worktreeBranchNames = new Set(
    (await GitService.getWorktreesInfo()).map(({ branch }) => branch)
  );
  const { output: branchOutput } = await CLIService.execCmd(
    `git branch --format="%(refname:short)"`
  );
  const branchNames = branchOutput
    .split('\n')
    .map((branchName) => branchName.trim())
    .filter(
      (branchName) =>
        branchName &&
        branchName !== 'main' &&
        !worktreeBranchNames.has(branchName)
    );
  if (branchNames.length === 0) {
    DR.logger.info('No branches to remove.');
    return;
  }

  DR.logger.success(
    `Removing all git branches besides the main branch and branches checked out in a worktree...`
  );
  const { output } = await CLIService.execCmd(
    `git branch -D ${branchNames.join(' ')}`
  );
  DR.logger.info(output);
}

/**
 * Prompts for which kinds of Claude Code storage to clean, then for which
 * items of each kind, and deletes the chosen items after a confirmation.
 */
async function cleanClaudeStorage() {
  const items = await ClaudeCodeService.listStorage();
  if (items.length === 0) {
    DR.logger.info('No Claude Code storage was found.');
    return;
  }

  const itemsByKind = Map.groupBy(items, ({ kind }) => kind);
  const selectedKinds = await checkbox({
    message: 'Select the kinds of storage to clean:',
    choices: [...itemsByKind].map(([kind, kindItems]) => ({
      name: `${kind} (${kindItems.length} items, ${ClaudeCodeService.formatTotalSizeOfStorageItems(kindItems)})`,
      value: kind
    }))
  });

  const selectedItems: ClaudeStorageItem[] = [];
  for (const kind of selectedKinds) {
    const kindItems = itemsByKind.get(kind) ?? [];
    selectedItems.push(
      ...(await checkbox({
        message: `Select the ${kind} items to delete:`,
        choices: kindItems.map((item) => ({
          name: ClaudeCodeService.formatClaudeStorageItem(item),
          value: item
        })),
        pageSize: 20
      }))
    );
  }

  if (selectedItems.length === 0) {
    DR.logger.info('No items selected.');
    return;
  }

  const shouldDelete = await confirm({
    message: `Delete ${selectedItems.length} items (${ClaudeCodeService.formatTotalSizeOfStorageItems(selectedItems)})?`,
    default: false
  });
  if (!shouldDelete) {
    return;
  }

  const deletedItems: ClaudeStorageItem[] = [];
  for (const item of selectedItems) {
    try {
      await Promise.all(item.paths.map((itemPath) => fs.remove(itemPath)));
      deletedItems.push(item);
    } catch (error) {
      DR.logger.error(
        `Failed to delete ${item.sessionId}: ${ErrorUtils.getErrorString(error)}`
      );
    }
  }

  DR.logger.success(
    `Deleted ${deletedItems.length} items, freeing ${ClaudeCodeService.formatTotalSizeOfStorageItems(deletedItems)}.`
  );
}

/**
 * Logs the valid clean targets to the console.
 */
function logValidCleanTargets() {
  Object.values(CleanTarget).forEach((printTarget) => {
    console.log(`- ${printTarget}\n`);
  });
}
