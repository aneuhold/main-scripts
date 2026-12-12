/**
 * Full configuration schema for user config files.
 *
 * If updating, make sure to also update the main readme documentation.
 */
export type MainScriptsConfig = {
  projects?: Record<string, MainScriptsConfigProject>;
  worktreeBaseDir?: string;
  vsCodeAlternativeCommand?: string;
  img?: MainScriptsConfigImg;
  homelab?: MainScriptsConfigHomelab;
};

/**
 * Configuration for the `tb img` command that uploads images to Cloudflare R2.
 *
 * If updating, make sure to also update the main readme documentation.
 */
export type MainScriptsConfigImg = {
  /** Folder that `tb img` scans for files to upload. Supports `~`. */
  pickerDir: string;
  r2: {
    accountId: string;
    bucketName: string;
    accessKeyId: string;
    secretAccessKey: string;
    /** Public URL base, e.g. https://pub-xxxx.r2.dev (no trailing slash). */
    publicUrlBase: string;
  };
};

/**
 * User-configurable project properties (excludes functions like setup/refresh).
 *
 * If updating, make sure to also update the main readme documentation.
 */
export type MainScriptsConfigProject = {
  folderName: string;
  solutionFilePath?: string;
  packageJsonPaths?: string[];
  vsCodeAlternativeCommand?: string;
  /**
   * Can be set to provide nodemon arguments for when using
   */
  nodemonArgs?: { [relativeFolderPath: string]: string[] };
  worktreeConfig?: {
    /**
     * Extra files to copy into new worktrees that would normally be ignored. This can be a glob
     * pattern or file names directly. For example `[".env", "environments/*"]`.
     *
     * These are copied after the worktree is created, but before any post-create commands are run.
     */
    extraFilesToCopy?: string[];
    /**
     * Commands to run after creating a new worktree and copying the extra files.
     */
    postCreateCommands?: string[];
    /**
     * Indicates if the `setup` command should be run automatically after creating a new worktree.
     *
     * If true, it runs after copying extra files, and running post-create commands.
     */
    autoSetup?: boolean;
  };
  /**
   * Configuration for the `tb setup` command, for projects that don't have a
   * built-in setup function.
   */
  setupConfig?: {
    /**
     * Optional command to run first, in the current terminal, before any new
     * tabs are opened. Typically an install command like `yarn` or `pnpm i`.
     */
    installCommand?: string;
    /**
     * Terminal panes to open after the install command. The first pane opens
     * a new tab, and each later pane splits the pane before it. Every pane is
     * `cd`'d into the working directory, then runs its command if it has one.
     *
     * Only supported in iTerm2.
     */
    panes?: MainScriptsConfigPane[];
  };
};

/**
 * A terminal pane opened by the `tb setup` command.
 *
 * If updating, make sure to also update the main readme documentation.
 */
export type MainScriptsConfigPane = {
  /**
   * Where this pane opens relative to the pane before it. Omitted for the
   * first pane, which opens a new tab.
   */
  split?: MainScriptsConfigPaneSplitDirection;
  /** Command to run in the pane after `cd`'ing into the working directory. */
  command?: string;
};

/**
 * The direction a pane splits from the pane before it.
 */
export enum MainScriptsConfigPaneSplitDirection {
  Right = 'right',
  Below = 'below'
}

/**
 * Home lab configuration stored in the user's config file. Keeps secrets
 * (passwords) out of the repository and off the Pi.
 *
 * If updating, make sure to also update the main readme documentation.
 */
export type MainScriptsConfigHomelab = {
  pihole?: {
    /**
     * Pi-hole web UI and API password. Written to the Pi-hole and monitoring
     * stacks' .env files on deploy.
     */
    webPassword?: string;
  };
  networkMonitoring?: {
    /**
     * Names for network devices, keyed by MAC address (e.g.
     * `"d4:ad:fc:56:83:14": "Govee Hex Lights"`). Override the names Pi-hole
     * learns from the router.
     */
    deviceNames?: Record<string, string>;
  };
  grafana?: {
    /** Grafana admin password. Written to the Pi's .env on deploy. */
    adminPassword?: string;
  };
  influxdb?: {
    /** InfluxDB admin UI password. Written to the Pi's .env on deploy. */
    adminPassword?: string;
    /**
     * InfluxDB admin token, shared with the Pi-hole collector (writes) and
     * Grafana (reads). Written to the Pi's .env on deploy.
     */
    adminToken?: string;
  };
  /**
   * Per-machine SSH credential overrides, keyed by the machine identifier (the
   * stable machine name). Any field set here overrides that machine's built-in
   * default.
   */
  machineCreds?: Record<string, { user?: string }>;
};
