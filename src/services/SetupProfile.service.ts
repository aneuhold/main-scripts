import { DR } from '@aneuhold/core-ts-lib';
import {
  MainScriptsConfigPane,
  MainScriptsConfigPaneSplitDirection,
  MainScriptsConfigProject
} from './Config.service.types.js';

/**
 * Service for determining which panes a project setup should open.
 */
export class SetupProfileService {
  /**
   * Gets the panes of a setup profile. When `paneSplits` or
   * `paneCommands` is given, the panes they describe replace the profile's
   * panes. Logs an error and returns `undefined` when the profile doesn't
   * exist, a pane is invalid, or there are no panes.
   *
   * @param project The project to get the profile from, if there is one.
   * @param profileName Defaults to the project's first profile.
   * @param paneSplits Comma-separated split per pane, starting with an empty entry for the first pane. An entry can name the pane it splits (e.g. `",right,below:1"`).
   * @param paneCommands One command per pane.
   */
  static getPanes(
    project?: MainScriptsConfigProject,
    profileName?: string,
    paneSplits?: string,
    paneCommands?: string[]
  ): MainScriptsConfigPane[] | undefined {
    const profiles = project?.setupProfiles ?? [];
    const profile =
      profileName === undefined
        ? profiles.at(0)
        : profiles.find(({ name }) => name === profileName);
    if (profileName !== undefined && !profile) {
      DR.logger.error(
        SetupProfileService.describeProfiles(project, profileName)
      );
      return undefined;
    }

    const panes =
      paneSplits === undefined && paneCommands === undefined
        ? (profile?.panes ?? [])
        : SetupProfileService.#parsePanes(paneSplits, paneCommands);
    if (!panes || !SetupProfileService.#arePanesValid(panes)) {
      return undefined;
    }

    if (panes.length === 0) {
      DR.logger.error(
        'There are no panes to set up. Add a profile with panes to setupProfiles in the project config, or pass --pane-splits and --pane-commands.'
      );
      return undefined;
    }
    return panes;
  }

  /**
   * Describes every setup profile of a project as text, with the position and
   * command of each pane. Starts by saying that no profile was provided, or that
   * the provided one doesn't exist.
   *
   * @param project The project to get the profiles from, if there is one.
   * @param unknownName The provided profile name that doesn't exist, if there is one.
   */
  static describeProfiles(
    project?: MainScriptsConfigProject,
    unknownName?: string
  ): string {
    const reason =
      unknownName === undefined
        ? 'No profile provided.'
        : `There is no setup profile named "${unknownName}".`;
    const profiles = project?.setupProfiles ?? [];
    if (profiles.length === 0) {
      return `${reason} There are no setup profiles. Add one to setupProfiles in the project config.`;
    }

    const descriptions = profiles
      .map(({ name, panes = [] }, index) => {
        const title = index === 0 ? `${name} (default)` : name;
        const paneLines = panes.map(SetupProfileService.#describePane);
        return [title, ...(paneLines.length ? paneLines : ['  no panes'])].join(
          '\n'
        );
      })
      .join('\n\n');
    return `${reason} Available profiles are:\n\n${descriptions}`;
  }

  /**
   * Describes a pane as a numbered line with its position and command.
   *
   * @param pane The pane to describe.
   * @param index The index of the pane in its profile.
   */
  static #describePane(pane: MainScriptsConfigPane, index: number): string {
    const { split = '(missing split)', splitFrom = index, command } = pane;
    const position =
      index === 0
        ? 'new tab'
        : `${split === MainScriptsConfigPaneSplitDirection.Right ? 'right of' : split} ${splitFrom}`;
    return `  ${index + 1}. ${position}${command ? `: ${command}` : ''}`;
  }

  /**
   * Builds panes from the `paneSplits` and `paneCommands` values. Logs an
   * error and returns `undefined` when the values can't be parsed.
   *
   * @param paneSplits Comma-separated split per pane.
   * @param paneCommands One command per pane.
   */
  static #parsePanes(
    paneSplits?: string,
    paneCommands?: string[]
  ): MainScriptsConfigPane[] | undefined {
    if (paneSplits === undefined || paneCommands === undefined) {
      DR.logger.error(
        '--pane-splits and --pane-commands must be given together.'
      );
      return undefined;
    }

    const entries = paneSplits.split(',').map((entry) => entry.trim());
    if (entries[0] !== '') {
      DR.logger.error(
        'The first pane opens a new tab, so --pane-splits must start with a comma.'
      );
      return undefined;
    }
    if (paneCommands.length !== entries.length) {
      DR.logger.error(
        `--pane-splits describes ${entries.length} panes but --pane-commands has ${paneCommands.length}. Give one command per pane.`
      );
      return undefined;
    }

    return entries.map((entry, index) => {
      const [split, splitFrom] = entry.split(':', 2);
      return {
        split: SetupProfileService.#isSplitDirection(split) ? split : undefined,
        splitFrom: entry.includes(':') ? Number(splitFrom) : undefined,
        command: paneCommands[index]
      };
    });
  }

  /**
   * Returns true if the first pane has no split, and every later pane splits
   * an earlier one in a known direction. Logs an error for the first pane that
   * doesn't.
   *
   * @param panes The panes to check, in order.
   */
  static #arePanesValid(panes: MainScriptsConfigPane[]): boolean {
    return panes.every(({ split, splitFrom }, index) => {
      if (index === 0) {
        if (split === undefined && splitFrom === undefined) {
          return true;
        }
        DR.logger.error('Pane 1 opens a new tab, so it cannot have a split.');
        return false;
      }
      if (!SetupProfileService.#isSplitDirection(split)) {
        DR.logger.error(
          `The split for pane ${index + 1} must be one of: ${Object.values(MainScriptsConfigPaneSplitDirection).join(', ')}.`
        );
        return false;
      }
      if (
        splitFrom !== undefined &&
        (!Number.isInteger(splitFrom) || splitFrom < 1 || splitFrom > index)
      ) {
        DR.logger.error(
          `Pane ${index + 1} must split from an earlier pane, numbered 1 to ${index}.`
        );
        return false;
      }
      return true;
    });
  }

  /**
   * Returns true if the given value is a valid
   * {@link MainScriptsConfigPaneSplitDirection}.
   *
   * @param value The value to check.
   */
  static #isSplitDirection(
    value?: string
  ): value is MainScriptsConfigPaneSplitDirection {
    const values: (string | undefined)[] = Object.values(
      MainScriptsConfigPaneSplitDirection
    );
    return values.includes(value);
  }
}
