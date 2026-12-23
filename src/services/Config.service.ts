import { DR, ErrorUtils, FileSystemService } from '@aneuhold/core-ts-lib';
import { cosmiconfig } from 'cosmiconfig';
import { access, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  MainScriptsConfig,
  MainScriptsConfigProject
} from './Config.service.types.js';

/**
 * Service for loading user configuration using cosmiconfig.
 * Searches for configuration in the user's home directory.
 */
export class ConfigService {
  static #cachedConfig: MainScriptsConfig | null = null;
  static readonly #MODULE_NAME = 'tb-main-scripts';

  /**
   * Default configuration with all required fields.
   */
  static readonly #DEFAULT_CONFIG: MainScriptsConfig = {
    projects: {},
    worktreeBaseDir: '../',
    vsCodeAlternativeCommand: 'code'
  };

  /**
   * Load user configuration using cosmiconfig.
   * Configuration can be provided in ~/.config/tb-main-scripts.json
   */
  static async loadConfig(): Promise<MainScriptsConfig> {
    if (this.#cachedConfig) {
      return this.#cachedConfig;
    }

    const explorer = cosmiconfig(this.#MODULE_NAME, {
      searchPlaces: [
        `.config/${this.#MODULE_NAME}.json`,
        // Project directory configs (for dev dependency usage)
        `.${this.#MODULE_NAME}.json`,
        // package.json field
        'package.json'
      ],
      // The search strategy is what allows it to look in multiple locations starting at the
      // current directory then moving up until the home directory.
      searchStrategy: 'global'
    });

    try {
      const result = await explorer.search();

      DR.logger.verbose.info(
        `Cosmiconfig search result: ${JSON.stringify(result)}`
      );

      const rawConfig: unknown = result?.config;
      const userConfig = ConfigService.#isMainScriptsConfig(rawConfig)
        ? rawConfig
        : undefined;

      // Merge user config with defaults
      this.#cachedConfig = {
        ...ConfigService.#DEFAULT_CONFIG,
        ...userConfig
      };

      if (result?.filepath) {
        DR.logger.verbose.info(`Loaded config from: ${result.filepath}`);
      }
    } catch (error) {
      DR.logger.verbose.error(
        `Failed to load config: ${ErrorUtils.getErrorString(error)}`
      );

      // Purposefully spread to ensure it is a new object
      this.#cachedConfig = { ...ConfigService.#DEFAULT_CONFIG };
    }

    return this.#cachedConfig;
  }

  /**
   * Clears the cached configuration.
   * Useful for testing to ensure fresh config loads.
   */
  static clearCache(): void {
    this.#cachedConfig = null;
  }

  /**
   * Gets the path to the default config file location in the home directory.
   */
  static getHomeDirectoryConfigPath(): string {
    return path.join(os.homedir(), '.config', `${this.#MODULE_NAME}.json`);
  }

  /**
   * Checks if a config file exists at the default location.
   */
  static async configExistsAtHomeDirectory(): Promise<boolean> {
    try {
      await access(this.getHomeDirectoryConfigPath());
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Initializes a new config file with default values at the default location.
   *
   * @returns The path to the created config file, or null if it already exists
   */
  static async initConfigFile(): Promise<string | null> {
    const configPath = this.getHomeDirectoryConfigPath();
    const configExists = await this.configExistsAtHomeDirectory();

    if (configExists) {
      return null;
    }

    const configDir = path.dirname(configPath);
    await FileSystemService.checkOrCreateFolder(configDir);

    const defaultConfig = { ...ConfigService.#DEFAULT_CONFIG };
    const configContent = JSON.stringify(defaultConfig, null, 2);

    await writeFile(configPath, configContent, 'utf-8');
    return configPath;
  }

  /**
   * Adds or updates a project configuration in the config file.
   * Creates the config file if it doesn't exist.
   *
   * There's a bug in here where it doesn't start with the home directory config. It could
   * potentially start with the project local config if it exists, which is not desired. Can
   * fix later.
   *
   * @param folderName The name of the project folder
   */
  static async addProjectConfig(folderName: string): Promise<string> {
    // Ensure config file exists
    await this.initConfigFile();
    const config = await this.loadConfig();

    // Add or update the project
    if (!config.projects) {
      config.projects = {};
    }
    const projectConfig = this.#createProjectTemplate(folderName);
    config.projects[folderName] = projectConfig;

    // Write back to file
    const configPath = this.getHomeDirectoryConfigPath();
    const configContent = JSON.stringify(config, null, 2);
    await writeFile(configPath, configContent, 'utf-8');

    return configPath;
  }

  /**
   * Type guard that checks whether an unknown value matches the
   * {@link MainScriptsConfig} shape. Every field is optional, so any non-null
   * object qualifies.
   *
   * @param value the value to narrow
   */
  static #isMainScriptsConfig(value: unknown): value is MainScriptsConfig {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  /**
   * Creates a template project configuration with all possible options.
   *
   * @param folderName The name of the project folder
   * @returns A complete project configuration template
   */
  static #createProjectTemplate(folderName: string): MainScriptsConfigProject {
    return {
      folderName,
      solutionFilePath: '',
      packageJsonPaths: [],
      nodemonArgs: {},
      worktreeConfig: {
        extraFilesToCopy: [],
        postCreateCommands: [],
        autoSetup: false,
        openEditorOnCreate: true
      },
      setupProfiles: [
        {
          name: 'default',
          panes: []
        }
      ]
    };
  }
}
