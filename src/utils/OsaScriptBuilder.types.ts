/**
 * One section of an OSA script: a tell block or a plain command.
 */
export type OsaScriptSection = OsaScriptTellBlock | OsaScriptCommand;

/**
 * A `tell` block that can be executed in an OSA script.
 */
export type OsaScriptTellBlock = {
  /**
   * The command that goes after the `tell` keyword in the first line of the
   * block.
   */
  tellCommand: string;
  sections: OsaScriptSection[];
};

/**
 * A plain command that can be executed in an OSA script.
 */
export type OsaScriptCommand = string;
