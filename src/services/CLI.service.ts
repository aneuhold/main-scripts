import { DR, ErrorUtils, sleep } from '@aneuhold/core-ts-lib';
import { select } from '@inquirer/prompts';
import { ExecOptions, exec as normalExec, spawn } from 'child_process';
import util from 'util';
import CurrentEnv from '../utils/CurrentEnv.js';
import { OperatingSystemType } from '../utils/CurrentEnv.types.js';
import { ExecCmdReturnType } from './CLI.service.types.js';

/**
 * A service which can be used to interact with the command line on the current
 * system.
 */
export default class CLIService {
  static #POWERSHELL_PREFIX = `pwsh -NoProfile -Command `;

  /**
   * The promisified version of the {@link normalExec} function.
   */
  static #execute = util.promisify(normalExec);

  /**
   * Executes the given command in a shell environment. Spins up a separate
   * process to execute the command and returns a promise once it is completely
   * finished.
   *
   * The shell environment chosen is determined by the `CurrentEnv` class.
   *
   * Success/failure is determined by exit code: 0 = success, non-zero = failure.
   * Commands that write to stderr but exit with code 0 are still considered successful.
   *
   * @param cmd the command to run. This is ran as a normal execution where the
   * output is all returned at once after completion. For example this could be
   * `ls -a`.
   *
   * @param logError if set to false, it will not output a log if an error
   * occurs in `stderr` when executing the function. This can be useful if
   * a command regularly outputs an error even when it succeeds. This  only
   * applies to commands ran with normal execution.
   *
   * @param cwd the current working directory to run the command in. If not
   * provided, it will use the current working directory of the process.
   *
   * @param useProfile if set to true will use the current profile or zshrc of
   * the shell environment. By default this is false.
   *
   * @returns an object that holds the output and true if the command completed
   * successfully (exit code 0) or false if it did not (non-zero exit code).
   */
  static async execCmd(
    cmd: string,
    logError = false,
    cwd?: string,
    useProfile = false
  ): Promise<ExecCmdReturnType> {
    const execOptions: ExecOptions = {};
    if (cwd) {
      execOptions.cwd = cwd;
    }

    let commandToExecute = cmd;

    // Set the powershell prefix if the current OS is Windows so that
    // the profile is not ran before the command.
    if (CurrentEnv.os === OperatingSystemType.Windows && !useProfile) {
      commandToExecute = `${CLIService.#POWERSHELL_PREFIX}${cmd}`;
    } else if (CurrentEnv.os === OperatingSystemType.Windows && useProfile) {
      execOptions.shell = 'pwsh';
    }

    DR.logger.verbose.info(`Executing command: ${commandToExecute}`);
    try {
      const { stdout, stderr } = await CLIService.#execute(
        commandToExecute,
        execOptions
      );

      // Convert stdout and stderr to strings to handle Buffer types
      const stdoutStr = stdout.toString().trim() || '';
      const stderrStr = stderr.toString().trim() || '';

      let combinedOutput = '';
      if (stdoutStr) {
        DR.logger.verbose.info(
          `Standard output from command "${cmd}":\\n${stdoutStr}`
        );
        combinedOutput += stdoutStr;
      }

      if (stderrStr && logError) {
        DR.logger.error(
          `Error output (stderr) from command "${cmd}":\\n${stderrStr}`
        );
        if (stdoutStr) {
          combinedOutput += '\\n--- stderr ---\\n';
        }
        combinedOutput += stderrStr;
      }

      return {
        didComplete: true,
        output: combinedOutput || ''
      };
    } catch (err) {
      // Command failed with non-zero exit code
      const errorMessage = ErrorUtils.getErrorString(err);
      DR.logger.verbose
        .error(`There was an error executing the "exec" function. Details are printed below:
        ${errorMessage}`);

      return {
        didComplete: false,
        output: errorMessage
      };
    }
  }

  /**
   * Executes the given command but fulfills the
   * promise when either the command completes, or the given number of ms have
   * passed. Whichever comes first.
   *
   * @param command the command to execute
   * @param ms the number of milliseconds to wait. This is 5 seconds by default.
   */
  static async execCmdWithTimeout(
    command: string,
    ms = 5000
  ): Promise<ExecCmdReturnType> {
    const sleepPromise: Promise<ExecCmdReturnType> = sleep(ms).then(() => {
      return {
        didComplete: false,
        output: `Command ended after ${ms} ms.`
      };
    });
    return Promise.any([sleepPromise, CLIService.execCmd(command)]);
  }

  /**
   * Spawns a new process where the command is ran as a stream where all
   *  output is streamed to the console.
   * This is helpful for long-running commands or commands
   * that output a lot of data. For example `yarn` or `npm install`.
   * All of the output from this is logged by default because of the listeners
   * involved. This could be changed in the future though.
   *
   * @param cmd the command to run. This is the the first argument passed to the
   * `spawn` function. For example this could be `npm`.
   * @param args the arguments to pass to the command. For example this could be
   * `['install', 'react']`.
   * @param currentWorkingDirectory the current working directory to spawn the
   * command in. If not provided, it will use the current working directory.
   */
  static async spawnCmd(
    cmd: string,
    args?: string[],
    currentWorkingDirectory?: string
  ): Promise<ExecCmdReturnType> {
    return new Promise((resolve) => {
      let output = '';
      const execOptions: ExecOptions = {
        cwd: currentWorkingDirectory
      };
      const spawnedCmd = spawn(cmd, args, execOptions);

      spawnedCmd.on('error', (err) => {
        const errorMessage = ErrorUtils.getErrorString(err);
        DR.logger
          .error(`There was an error executing the "spawn" function. Details are printed below:
      ${errorMessage}`);
        resolve({
          didComplete: false,
          output: errorMessage
        });
      });
      spawnedCmd.stdout.on('data', (data: Buffer) => {
        const text = data.toString();
        output += text;
        DR.logger.info(text, true);
      });
      spawnedCmd.stderr.on('data', (data: Buffer) => {
        const text = data.toString();
        output += text;
        DR.logger.info(text, true);
      });
      spawnedCmd.on('close', (exitCode) => {
        DR.logger.info(`Command "${cmd}" exited with code ${exitCode}`);
        resolve({
          didComplete: true,
          output
        });
      });
    });
  }

  /**
   * Presents a list of options to the user and returns the selected option using inquirer
   *
   * @param options the list of options to present to the user
   * @param message the prompt message to display; defaults to a generic prompt
   * @param alwaysPrompt if set to true, a lone option is presented instead of
   * being returned outright. Use this where the list itself is what the user
   * came to see.
   */
  static async selectFromList(
    options: string[],
    message = 'Select an option',
    alwaysPrompt = false
  ): Promise<string> {
    if (options.length === 0) throw new Error('No options provided');
    if (options.length === 1 && !alwaysPrompt) return options[0];

    const answer = await select({
      message,
      choices: options.map((option) => ({ name: option, value: option }))
    });

    return answer;
  }
}
