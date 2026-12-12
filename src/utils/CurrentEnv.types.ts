/**
 * The type of shell that the current environment is running.
 *
 * The actual string is the command used to start that shell.
 */
export enum ShellType {
  PowerShellCore = 'pwsh',
  PowerShellDesktop = 'powershell',
  Bash = 'bash',
  Fish = 'fish',
  Zsh = 'zsh',
  CommandPrompt = 'cmd',
  Unknown = 'unknown'
}

/**
 * The operating system that the current environment is running on.
 */
export enum OperatingSystemType {
  Windows,
  MacOSX,
  Linux,
  Unknown
}

/**
 * The type of terminal that the current environment is running.
 */
export enum TerminalType {
  WindowsTerminal,
  ITerm2,
  Unknown
}
