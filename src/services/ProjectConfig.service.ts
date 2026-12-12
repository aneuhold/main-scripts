import CurrentEnv from '../utils/CurrentEnv.js';
import GitService from './applications/Git.service.js';
import { ConfigService } from './Config.service.js';
import { MainScriptsConfigProject } from './Config.service.types.js';

/**
 * Service for loading project configurations from user config.
 */
export class ProjectConfigService {
  /**
   * Get all user-configured projects, keyed by folder name.
   */
  static async getProjects(): Promise<
    Record<string, MainScriptsConfigProject>
  > {
    const userConfig = await ConfigService.loadConfig();
    return userConfig.projects ?? {};
  }

  /**
   * Get a specific project by folder name.
   *
   * @param folderName The name of the folder/project to retrieve
   */
  static async getProject(
    folderName: string
  ): Promise<MainScriptsConfigProject | undefined> {
    const projects = await this.getProjects();
    return projects[folderName];
  }

  /**
   * Get the project configuration for the current directory, checking both
   * direct folder name match and worktree association.
   */
  static async getCurrentProject(): Promise<
    MainScriptsConfigProject | undefined
  > {
    const currentFolder = CurrentEnv.folderName();

    const project = await this.getProject(currentFolder);
    if (project) return project;

    const mainProjectFolder = await GitService.getMainProjectFromWorktree();
    if (mainProjectFolder) {
      return await this.getProject(mainProjectFolder);
    }

    return undefined;
  }
}
