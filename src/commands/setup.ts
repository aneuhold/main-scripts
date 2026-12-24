import { DR } from '@aneuhold/core-ts-lib';
import path from 'path';
import ITermService from '../services/applications/ITerm.service.js';
import { ProjectConfigService } from '../services/ProjectConfig.service.js';
import { SetupProfileService } from '../services/SetupProfile.service.js';
import CurrentEnv from '../utils/CurrentEnv.js';
import { TerminalType } from '../utils/CurrentEnv.types.js';

/**
 * Sets up the development environment in the current directory by opening the
 * panes of a setup profile. When `paneSplits` or `paneCommands` is given, the
 * panes they describe replace the profile's panes, and no project config is
 * needed.
 *
 * @param profileName Name of the setup profile to use, or `true` to only list the available profiles. Defaults to the project's first one.
 * @param paneSplits Comma-separated split per pane, starting with an empty entry for the first pane (e.g. `",right,below:1"`).
 * @param paneCommands One command per pane.
 */
export default async function setup(
  profileName?: string | true,
  paneSplits?: string,
  paneCommands?: string[]
): Promise<void> {
  const project = await ProjectConfigService.getCurrentProject();
  DR.logger.verbose.info(
    `Project found for setup was ${JSON.stringify(project)}`
  );

  if (profileName === true) {
    DR.logger.info(SetupProfileService.describeProfiles(project));
    return;
  }

  const panes = SetupProfileService.getPanes(
    project,
    profileName,
    paneSplits,
    paneCommands
  );
  if (!panes) {
    return;
  }

  if (CurrentEnv.terminal() !== TerminalType.ITerm2) {
    DR.logger.error('Setup panes are only supported in iTerm2.');
    return;
  }

  DR.logger.info(`Setting up ${CurrentEnv.folderName()}...`);
  await ITermService.openNewTabWithPanes(panes, path.resolve('.'));
}
