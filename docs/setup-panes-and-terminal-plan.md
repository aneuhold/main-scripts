# Setup panes plan

Rework `setupConfig` so it describes an ordered list of terminal panes, and expose the panes on `tb setup` and `tb wt add`. The terminal is still detected with `CurrentEnv.terminal()`; there is no option for it.

## Target shape

Config (`tb-main-scripts.json`):

```json
{
  "projects": {
    "my-project": {
      "folderName": "my-project",
      "setupConfig": {
        "installCommand": "pnpm i",
        "panes": [
          {},
          { "split": "right", "command": "pnpm build && pnpm dev" },
          { "split": "below", "command": "pnpm test:watch" }
        ]
      }
    }
  }
}
```

CLI equivalent of the panes above:

```
tb setup --pane-splits ",right,below" --pane-commands "" "pnpm build && pnpm dev" "pnpm test:watch"
tb wt feat --pane-splits ",right,below" --pane-commands "" "pnpm build && pnpm dev" "pnpm test:watch"
```

Rules:

- The first pane is a new tab and has no `split`. Each later pane splits the pane before it.
- A pane with no `command` (or `""` on the CLI) is only `cd`'d into the working directory.
- The terminal is detected with `CurrentEnv.terminal()`. Each supported terminal produces the same layout.
- If `--pane-splits` / `--pane-commands` are given, they replace `setupConfig.panes` for that run.
- `tb wt add` runs setup when `-s` is passed, `worktreeConfig.autoSetup` is true, or either pane flag is given.

## Steps

### 1. Config types

`src/services/Config.service.ts`

- Add a `PaneSplit` string enum (`Right = 'right'`, `Below = 'below'`) and a `MainScriptsConfigPane` type (`split?: PaneSplit`, `command?: string`). Follow the existing `MainScriptsConfigImg` / `MainScriptsConfigHomelab` naming and ordering (higher-level types first).
- In `setupConfig`, replace `newTabVerticalSplitCommands` with `panes?: MainScriptsConfigPane[]`. Update the JSDoc.
- In `#createProjectTemplate`, replace `newTabVerticalSplitCommands: []` with `panes: []`.

### 2. iTerm pane layout

`src/services/applications/ITerm.service.ts`

- Replace `openNewTabSplitVerticallyAndRunCommand(command, cwd)` with `openNewTabWithPanes(panes: MainScriptsConfigPane[], cwd: string)`.
  - Create the tab as it does now.
  - Then, for each pane after the first, split the session created for the previous pane: `split vertically with default profile` for `right`, `split horizontally with default profile` for `below`.
  - Store each result in a variable (`S1`, `S2`, ...), because `split ...` returns the new session.
  - Write `cd <cwd>` to every session, followed by ` && <command>` when the pane has a command.
- Escape `\` and `"` in `cwd` and commands before interpolating them into the AppleScript string literal. `OsaScriptBuilder` only handles the shell's single quotes.

### 3. Setup takes options

`src/services/ProjectConfig.service.ts`

- Add an exported `SetupOptions` type: `paneSplits?: string`, `paneCommands?: string[]`. These are the raw Commander values, so both commands pass them straight through. Change `Project.setup` to `(options?: SetupOptions) => Promise<void>`.
- `#buildSetupFromConfig`:
  - Return a setup function for every configured project, so that panes given only on the CLI work for a project with no `setupConfig`. Move the "nothing to do" check inside the function: after resolving panes, if there is no install command and no panes, log that and return.
  - Resolve panes. If either pane flag is given, build the list from the CLI values. Otherwise use `setupConfig.panes ?? []`.
  - When panes exist, switch on `CurrentEnv.terminal()`:
    - `TerminalType.ITerm2` calls `ITermService.openNewTabWithPanes`.
    - Any other terminal logs an error that the detected terminal is unsupported, before the install command runs (as the current iTerm2 check does). Adding support for another terminal means adding a case here.
  - Keep the current order: the install command first, then panes.
- Add a private static that builds panes from the CLI values. It validates:
  - both flags are present together;
  - after splitting on `,`, the splits and commands have the same length;
  - index 0 is empty;
  - every later entry is a `PaneSplit`, checked with a private type guard (no `as`).

  It logs an error and returns `undefined` on invalid input, and setup stops.

### 4. Commands

`src/commands/setup.ts`

- Take `SetupOptions` and pass them to `project.setup(options)`.

`src/commands/worktree.ts`

- Remove `AddWorktreeOptions`. `addWorktree` becomes `addWorktree(branchName?: string, forceSetup = false, setupOptions: SetupOptions = {})`, matching how `removeWorktree(force = false)` takes its flag. `index.ts` passes `options.setup ?? false` and `{ paneSplits, paneCommands }`.
- Pass the options to `project.setup(options)`.
- Add `paneSplits` and `paneCommands` to the `shouldRunSetup` condition, so either pane flag runs setup on its own.
- Update the existing "Requested setup via --setup, but no setup is configured" branch. With step 3, `setup` exists whenever the project is configured, so this now means "no project config found".

`src/index.ts`

- Add `--pane-splits <splits>` and `--pane-commands <commands...>` to both `setup` and `worktree add`, through one small local function that takes a `Command` and adds the two options, so the definitions aren't duplicated.
- `setup` passes its options object through as `SetupOptions`. `worktree add` destructures it as described in the `worktree.ts` section.

### 5. Docs

`readme.md`

- `setupConfig`: replace `newTabVerticalSplitCommands` with `panes`.
- Commands: add the two flags under `tb setup` and `tb worktree add`, with the `",right,below"` example.

### 6. Validation

Run `pnpm lint --fix`, `pnpm check` and `pnpm test`, and fix any issues.

## Breaking change

`newTabVerticalSplitCommands` is removed and is no longer read. Existing configs need converting:

```json
"newTabVerticalSplitCommands": ["pnpm check"]
```

becomes

```json
"panes": [{}, { "split": "right", "command": "pnpm check" }]
```

Your `~/.config/tb-main-scripts.json` uses `newTabVerticalSplitCommands` at least once, so it needs this update when the change ships.

## Out of scope

- Windows Terminal support. Only iTerm2 is supported.
- New specs for `ProjectConfigService` or `ITermService`.
