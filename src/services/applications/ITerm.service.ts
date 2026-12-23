import { DR } from '@aneuhold/core-ts-lib';
import OsaScriptBuilder from '../../utils/OsaScriptBuilder.js';
import CLIService from '../CLI.service.js';
import { OsaScriptTellBlock } from '../../utils/OsaScriptBuilder.types.js';
import {
  MainScriptsConfigPane,
  MainScriptsConfigPaneSplitDirection
} from '../Config.service.types.js';

export default class ITermService {
  /**
   * Opens a new iTerm tab in the current window and lays it out as the given
   * panes. The first pane is the new tab, and each later pane splits an
   * earlier pane. Every pane is `cd`'d into `cwd`, then runs its command if
   * it has one.
   *
   * @param panes The panes to open, in order.
   * @param cwd The working directory for every pane.
   */
  static async openNewTabWithPanes(
    panes: MainScriptsConfigPane[],
    cwd: string
  ) {
    // Each pane's session is stored in S1, S2, ... because `split` returns
    // the new session.
    const paneSections = panes.flatMap((pane, index) => {
      const session = `S${index + 1}`;
      const splitDirection =
        pane.split === MainScriptsConfigPaneSplitDirection.Below
          ? 'horizontally'
          : 'vertically';
      const shellCommand = pane.command
        ? `cd ${cwd} && ${pane.command}`
        : `cd ${cwd}`;
      return [
        index === 0
          ? `set ${session} to T's current session`
          : `tell S${pane.splitFrom ?? index} to set ${session} to (split ${splitDirection} with default profile)`,
        `write ${session} text "${ITermService.#escapeAppleScriptString(shellCommand)}"`
      ];
    });

    const newTabTellBlock: OsaScriptTellBlock = {
      tellCommand: 'W',
      sections: ['set T to (create tab with default profile)', ...paneSections]
    };

    const iTermApplicationTellBlock: OsaScriptTellBlock = {
      tellCommand: 'application "iTerm"',
      sections: [
        'activate',
        'set W to current window',
        'if W = missing value then set W to create window with default profile',
        newTabTellBlock
      ]
    };

    const osaScriptBuilder = new OsaScriptBuilder();
    osaScriptBuilder.addTellBlock(iTermApplicationTellBlock);
    const osaScript = osaScriptBuilder.getFullCommand();
    DR.logger.verbose.info(`OsaScript: ${osaScript}`);
    await CLIService.execCmd(osaScript);
  }

  /**
   * Escapes backslashes and double quotes so the value can be placed inside
   * an AppleScript string literal.
   *
   * @param value The raw string to escape.
   */
  static #escapeAppleScriptString(value: string): string {
    return value.replace(/[\\"]/g, '\\$&');
  }
}
