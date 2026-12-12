import { DR } from '@aneuhold/core-ts-lib';
import path from 'path';
import ITermService from '../services/applications/ITerm.service.js';
import CLIService from '../services/CLI.service.js';
import { ProjectConfigService } from '../services/ProjectConfig.service.js';
import CurrentEnv from '../utils/CurrentEnv.js';
import {
  MainScriptsConfigPane,
  MainScriptsConfigPaneSplitDirection
} from '../services/Config.service.types.js';
import { TerminalType } from '../utils/CurrentEnv.types.js';

/**
 * Sets up the development environment in the current directory. Runs the
 * project's install command, then opens its panes. When `paneSplits` or
 * `paneCommands` is given, the panes they describe replace
 * `setupConfig.panes`, and no project config is needed.
 *
 * @param paneSplits Comma-separated split per pane, starting with an empty entry for the first pane (e.g. `",right,below"`).
 * @param paneCommands One command per pane.
 */
export default async function setup(
  paneSplits?: string,
  paneCommands?: string[]
): Promise<void> {
  const project = await ProjectConfigService.getCurrentProject();
  DR.logger.verbose.info(
    `Project found for setup was ${JSON.stringify(project)}`
  );

  const panes =
    paneSplits === undefined && paneCommands === undefined
      ? (project?.setupConfig?.panes ?? [])
      : parsePaneSplitsAndCommands(paneSplits, paneCommands);
  if (!panes) {
    return;
  }

  const installCommand = project?.setupConfig?.installCommand;
  const currentFolderName = CurrentEnv.folderName();
  if (!installCommand && panes.length === 0) {
    DR.logger.error(
      project
        ? `There is no setup for the project ${project.folderName}. Add setupConfig to its project config, or pass --pane-splits and --pane-commands.`
        : `There is no project config for the folder ${currentFolderName}. Add one, or pass --pane-splits and --pane-commands.`
    );
    return;
  }
  if (panes.length > 0 && CurrentEnv.terminal() !== TerminalType.ITerm2) {
    DR.logger.error('Setup panes are only supported in iTerm2.');
    return;
  }

  DR.logger.info(`Setting up ${currentFolderName}...`);
  const currentPath = path.resolve('.');

  if (installCommand) {
    DR.logger.info(`Running install command: ${installCommand}`);
    const { output } = await CLIService.execCmd(
      installCommand,
      false,
      currentPath
    );
    console.log(output);
  }

  if (panes.length > 0) {
    await ITermService.openNewTabWithPanes(panes, currentPath);
  }
}

/**
 * Builds panes from the `paneSplits` and `paneCommands` values. Logs an error
 * and returns `undefined` when the values are invalid.
 *
 * @param paneSplits Comma-separated split per pane, starting with an empty entry for the first pane.
 * @param paneCommands One command per pane.
 */
export function parsePaneSplitsAndCommands(
  paneSplits?: string,
  paneCommands?: string[]
): MainScriptsConfigPane[] | undefined {
  if (paneSplits === undefined || paneCommands === undefined) {
    DR.logger.error(
      '--pane-splits and --pane-commands must be given together.'
    );
    return undefined;
  }

  const [firstSplit, ...laterSplits] = paneSplits
    .split(',')
    .map((split) => split.trim());
  const splitDirections = laterSplits.filter(isSplitDirection);
  if (firstSplit !== '') {
    DR.logger.error(
      'The first pane opens a new tab, so --pane-splits must start with a comma.'
    );
    return undefined;
  }
  if (splitDirections.length !== laterSplits.length) {
    DR.logger.error(
      `--pane-splits entries after the first must be one of: ${Object.values(MainScriptsConfigPaneSplitDirection).join(', ')}.`
    );
    return undefined;
  }
  if (paneCommands.length !== laterSplits.length + 1) {
    DR.logger.error(
      `--pane-splits describes ${laterSplits.length + 1} panes but --pane-commands has ${paneCommands.length}. Give one command per pane.`
    );
    return undefined;
  }

  const [firstCommand, ...laterCommands] = paneCommands;
  return [
    { command: firstCommand },
    ...splitDirections.map((split, index) => ({
      split,
      command: laterCommands[index]
    }))
  ];
}

/**
 * Returns true if the given string is a valid
 * {@link MainScriptsConfigPaneSplitDirection}.
 *
 * @param value the string to check
 */
function isSplitDirection(
  value: string
): value is MainScriptsConfigPaneSplitDirection {
  const values: string[] = Object.values(MainScriptsConfigPaneSplitDirection);
  return values.includes(value);
}
