import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import * as vscode from "vscode";
import {
  ArtifactType,
  GenerationScope,
  artifactTypes,
  availableScopes,
  buildGenerationArgs,
} from "./command.js";
import { inspectSetup } from "./setup.js";

const output = vscode.window.createOutputChannel("Atomic Bomb");
const terminalName = "Atomic Bomb";

const scopeLabels: Record<GenerationScope["kind"], string> = {
  global: "Global",
  domain: "Domain or subdomain",
  module: "Module",
  domainModule: "Module in domain or subdomain",
};

const getWorkspaceFolder = async (
  resource?: vscode.Uri,
): Promise<vscode.WorkspaceFolder | undefined> => {
  if (resource) {
    const folder = vscode.workspace.getWorkspaceFolder(resource);
    if (folder) return folder;
  }

  const folders = vscode.workspace.workspaceFolders || [];
  if (folders.length === 1) return folders[0];
  if (folders.length === 0) {
    void vscode.window.showErrorMessage(
      "Open a project folder before running Atomic Bomb.",
    );
    return undefined;
  }

  const selected = await vscode.window.showWorkspaceFolderPick({
    placeHolder: "Select the project to modify",
  });
  return selected;
};

const executableFor = (workspaceRoot: string): string => {
  const configured = vscode.workspace
    .getConfiguration("atomicBomb")
    .get<string>("executablePath", "")
    .trim();
  if (configured) return configured;

  const localBinary = path.join(
    workspaceRoot,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "atomic-bomb.cmd" : "atomic-bomb",
  );
  return fs.existsSync(localBinary) ? localBinary : "atomic-bomb";
};

const quoteForShell = (value: string): string => {
  if (process.platform === "win32") {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return `'${value.replaceAll("'", "'\\''")}'`;
};

const commandLineFor = (executable: string, args: string[]): string =>
  [executable, ...args].map(quoteForShell).join(" ");

const terminalFor = (workspace: vscode.WorkspaceFolder): vscode.Terminal =>
  vscode.window.terminals.find((item) => item.name === terminalName) ||
  vscode.window.createTerminal({
    cwd: workspace.uri.fsPath,
    name: terminalName,
  });

const runInTerminal = (
  workspace: vscode.WorkspaceFolder,
  args: string[],
): void => {
  const executable = executableFor(workspace.uri.fsPath);
  const terminal = terminalFor(workspace);
  terminal.show();
  terminal.sendText(commandLineFor(executable, args), true);
};

const installLocalCli = async (
  workspace: vscode.WorkspaceFolder,
): Promise<boolean> => {
  const { packageManager } = inspectSetup(workspace.uri.fsPath);
  const executable = packageManager;
  const args =
    packageManager === "yarn"
      ? ["add", "--dev", "atomic-bomb"]
      : ["install", "--save-dev", "atomic-bomb"];

  return runProcess(
    workspace,
    executable,
    args,
    "Install Atomic Bomb",
  );
};

const runProcess = async (
  workspace: vscode.WorkspaceFolder,
  executable: string,
  args: string[],
  title: string,
): Promise<boolean> => {
  output.appendLine(`\n> ${commandLineFor(executable, args)}`);
  if (
    vscode.workspace
      .getConfiguration("atomicBomb")
      .get<boolean>("revealOutput", true)
  ) {
    output.show(true);
  }

  return vscode.window.withProgress(
    {
      cancellable: true,
      location: vscode.ProgressLocation.Notification,
      title,
    },
    (_, token) =>
      new Promise<boolean>((resolve) => {
        let cancelled = false;
        let settled = false;
        const child = spawn(executable, args, {
          cwd: workspace.uri.fsPath,
          env: {
            ...process.env,
            FORCE_COLOR: "0",
          },
          shell: false,
        });

        child.stdout.on("data", (chunk: Buffer) => output.append(chunk.toString()));
        child.stderr.on("data", (chunk: Buffer) => output.append(chunk.toString()));
        child.on("error", (error) => {
          if (settled) return;
          settled = true;
          output.appendLine(error.message);
          void vscode.window.showErrorMessage(
            `Atomic Bomb could not start: ${error.message}`,
          );
          resolve(false);
        });
        child.on("close", (code) => {
          if (settled) return;
          settled = true;
          if (cancelled) {
            output.appendLine("Atomic Bomb command cancelled.");
            resolve(false);
            return;
          }
          if (code === 0) {
            void vscode.window.showInformationMessage(`${title} completed.`);
            resolve(true);
            return;
          }
          void vscode.window.showErrorMessage(
            `Atomic Bomb exited with code ${code ?? "unknown"}. See the output channel for details.`,
          );
          resolve(false);
        });
        token.onCancellationRequested(() => {
          cancelled = true;
          child.kill();
        });
      }),
  );
};

const runCaptured = async (
  workspace: vscode.WorkspaceFolder,
  args: string[],
  title: string,
): Promise<boolean> =>
  runProcess(workspace, executableFor(workspace.uri.fsPath), args, title);

const requiredInput = async (
  prompt: string,
  placeHolder: string,
): Promise<string | undefined> =>
  vscode.window.showInputBox({
    ignoreFocusOut: true,
    placeHolder,
    prompt,
    validateInput: (value) =>
      value.trim() ? undefined : "A value is required.",
  });

const chooseScope = async (
  type: ArtifactType,
): Promise<GenerationScope | undefined> => {
  const kinds = availableScopes(type);
  const selected =
    kinds.length === 1
      ? kinds[0]
      : await vscode.window
          .showQuickPick(
            kinds.map((scopeKind) => ({
              label: scopeLabels[scopeKind],
              scopeKind,
            })),
            {
              placeHolder: "Select where to create the artifact",
            },
          )
          .then((item) => item?.scopeKind);

  if (!selected) return undefined;
  if (selected === "global") return { kind: "global" };

  if (selected === "module") {
    const moduleName = await requiredInput(
      "Existing or new module name",
      "OrderManager",
    );
    return moduleName
      ? { kind: "module", moduleName: moduleName.trim() }
      : undefined;
  }

  const requiresSubdomain =
    selected === "domain" && type !== "module" && type !== "subdomain";
  const target = await vscode.window.showInputBox({
    ignoreFocusOut: true,
    placeHolder:
      type === "subdomain"
        ? "Orders"
        : requiresSubdomain
          ? "Orders/Sales"
          : "Orders or Orders/Sales",
    prompt:
      type === "subdomain"
        ? "Parent domain"
        : requiresSubdomain
          ? "Domain/subdomain path"
          : "Domain or domain/subdomain path",
    validateInput: (value) => {
      const parts = value
        .split("/")
        .map((part) => part.trim())
        .filter(Boolean);
      const validLength = requiresSubdomain
        ? parts.length === 2
        : type === "subdomain"
          ? parts.length === 1
          : parts.length === 1 || parts.length === 2;
      return validLength
        ? undefined
        : requiresSubdomain
          ? "Use a Domain/Subdomain path."
          : "Use Domain or Domain/Subdomain.";
    },
  });
  if (!target) return undefined;

  if (selected === "domain") {
    return { kind: "domain", target: target.trim() };
  }

  const moduleName = await requiredInput(
    "Existing or new module name",
    "OrderManager",
  );
  return moduleName
    ? {
        kind: "domainModule",
        moduleName: moduleName.trim(),
        target: target.trim(),
      }
    : undefined;
};

const createArtifact = async (resource?: vscode.Uri): Promise<void> => {
  const workspace = await getWorkspaceFolder(resource);
  if (!workspace) return;

  const selectedType = await vscode.window.showQuickPick(
    artifactTypes.map((type) => ({ label: type, type })),
    {
      placeHolder: "Select an Atomic Bomb artifact type",
    },
  );
  if (!selectedType) return;
  const type = selectedType.type;

  const scope = await chooseScope(type);
  if (!scope) return;

  const names = await requiredInput(
    "Artifact name, or comma-separated names",
    type === "atom" ? "Button" : "Order Summary",
  );
  if (!names) return;

  const useAi = await vscode.window.showQuickPick(["No", "Yes"], {
    placeHolder: "Use configured AI-assisted generation?",
  });
  if (!useAi) return;

  let prompt: string | undefined;
  let validate = false;
  if (useAi === "Yes") {
    prompt = await vscode.window.showInputBox({
      ignoreFocusOut: true,
      placeHolder: "Optional implementation requirements",
      prompt: "AI prompt",
    });
    if (prompt === undefined) return;
    const validationChoice = await vscode.window.showQuickPick(["Yes", "No"], {
      placeHolder: "Run AI validation after generation?",
    });
    if (!validationChoice) return;
    validate = validationChoice === "Yes";
  }

  const args = buildGenerationArgs({
    ai: useAi === "Yes",
    names: names.trim(),
    prompt: prompt?.trim() || undefined,
    scope,
    type,
    validate,
  });
  const succeeded = await runCaptured(
    workspace,
    args,
    `Create ${type}${names.includes(",") ? "s" : ""}`,
  );
  if (succeeded) {
    await vscode.commands.executeCommand(
      "workbench.files.action.refreshFilesExplorer",
    );
  }
};

const configurePlatform = async (resource?: vscode.Uri): Promise<void> => {
  const workspace = await getWorkspaceFolder(resource);
  if (!workspace) return;

  const platform = await requiredInput(
    "Template platform name",
    "react-ts",
  );
  if (!platform) return;
  runInTerminal(workspace, ["--platform", platform.trim()]);
};

const checkSetup = async (
  resource?: vscode.Uri,
  automatic = false,
): Promise<void> => {
  const workspace = await getWorkspaceFolder(resource);
  if (!workspace) return;

  let state = inspectSetup(workspace.uri.fsPath);
  const configuredExecutable = vscode.workspace
    .getConfiguration("atomicBomb", workspace.uri)
    .get<string>("executablePath", "")
    .trim();

  if (!state.localExecutable && !configuredExecutable) {
    const choice = await vscode.window.showWarningMessage(
      "Atomic Bomb is not installed in this workspace.",
      automatic ? "Install" : "Install locally",
      "Use executable path",
      "Not now",
    );

    if (choice === "Use executable path") {
      await vscode.commands.executeCommand(
        "workbench.action.openSettings",
        "atomicBomb.executablePath",
      );
      return;
    }
    if (choice === "Install" || choice === "Install locally") {
      const installed = await installLocalCli(workspace);
      if (!installed) return;
      state = inspectSetup(workspace.uri.fsPath);
    } else {
      return;
    }
  }

  if (!state.configured) {
    const choice = await vscode.window.showInformationMessage(
      "Atomic Bomb is installed but this workspace has no platform configuration.",
      "Configure platform",
      "Not now",
    );
    if (choice === "Configure platform") {
      await configurePlatform(workspace.uri);
    }
    return;
  }

  if (!automatic) {
    void vscode.window.showInformationMessage(
      "Atomic Bomb is installed and configured for this workspace.",
    );
  }
};

const updateSkills = async (resource?: vscode.Uri): Promise<void> => {
  const workspace = await getWorkspaceFolder(resource);
  if (!workspace) return;
  await runCaptured(workspace, ["--update"], "Update Atomic Bomb skills");
};

const removeArtifact = async (resource?: vscode.Uri): Promise<void> => {
  const workspace = await getWorkspaceFolder(resource);
  if (!workspace) return;
  const name = await requiredInput("Generated artifact name", "Button");
  if (!name) return;

  const confirmed = await vscode.window.showWarningMessage(
    `Remove generated artifact "${name.trim()}"?`,
    { modal: true },
    "Remove",
  );
  if (confirmed !== "Remove") return;

  const succeeded = await runCaptured(
    workspace,
    ["--remove", name.trim()],
    `Remove ${name.trim()}`,
  );
  if (succeeded) {
    await vscode.commands.executeCommand(
      "workbench.files.action.refreshFilesExplorer",
    );
  }
};

const clean = async (resource?: vscode.Uri): Promise<void> => {
  const workspace = await getWorkspaceFolder(resource);
  if (!workspace) return;
  runInTerminal(workspace, ["--clean"]);
};

const exportStructure = async (resource?: vscode.Uri): Promise<void> => {
  const workspace = await getWorkspaceFolder(resource);
  if (!workspace) return;
  const destination = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.joinPath(workspace.uri, "atomic-structure.json"),
    filters: { JSON: ["json"] },
    saveLabel: "Export",
  });
  if (!destination) return;

  await runCaptured(
    workspace,
    ["--export", destination.fsPath],
    "Export Atomic Bomb structure",
  );
};

const importStructure = async (resource?: vscode.Uri): Promise<void> => {
  const workspace = await getWorkspaceFolder(resource);
  if (!workspace) return;
  const selected = await vscode.window.showOpenDialog({
    canSelectMany: false,
    defaultUri: workspace.uri,
    filters: { JSON: ["json"] },
    openLabel: "Import",
  });
  if (!selected?.[0]) return;

  const succeeded = await runCaptured(
    workspace,
    ["--from", selected[0].fsPath],
    "Import Atomic Bomb structure",
  );
  if (succeeded) {
    await vscode.commands.executeCommand(
      "workbench.files.action.refreshFilesExplorer",
    );
  }
};

export const activate = (context: vscode.ExtensionContext): void => {
  context.subscriptions.push(
    output,
    vscode.commands.registerCommand(
      "atomicBomb.createArtifact",
      createArtifact,
    ),
    vscode.commands.registerCommand(
      "atomicBomb.configurePlatform",
      configurePlatform,
    ),
    vscode.commands.registerCommand("atomicBomb.updateSkills", updateSkills),
    vscode.commands.registerCommand(
      "atomicBomb.removeArtifact",
      removeArtifact,
    ),
    vscode.commands.registerCommand("atomicBomb.clean", clean),
    vscode.commands.registerCommand(
      "atomicBomb.exportStructure",
      exportStructure,
    ),
    vscode.commands.registerCommand(
      "atomicBomb.importStructure",
      importStructure,
    ),
    vscode.commands.registerCommand("atomicBomb.checkSetup", checkSetup),
  );

  const workspace = vscode.workspace.workspaceFolders?.[0];
  if (workspace) {
    const setupKey = `setupChecked:${workspace.uri.toString()}:${context.extension.packageJSON.version}`;
    if (!context.globalState.get<boolean>(setupKey)) {
      void context.globalState.update(setupKey, true).then(() => {
        void checkSetup(workspace.uri, true);
      });
    }
  }
};

export const deactivate = (): void => {};
