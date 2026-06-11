export const artifactTypes = [
  "api",
  "atom",
  "event",
  "helper",
  "molecule",
  "model",
  "module",
  "organism",
  "template",
  "page",
  "lib",
  "hook",
  "domain",
  "service",
  "state",
  "subdomain",
] as const;

export type ArtifactType = (typeof artifactTypes)[number];
export type GenerationScope =
  | { kind: "global" }
  | { kind: "domain"; target: string }
  | { kind: "module"; moduleName: string }
  | { kind: "domainModule"; moduleName: string; target: string };

export type GenerationRequest = {
  ai?: boolean;
  names: string;
  prompt?: string;
  scope: GenerationScope;
  type: ArtifactType;
  validate?: boolean;
};

const scopedOnlyTypes = new Set<ArtifactType>([
  "api",
  "event",
  "helper",
  "model",
  "state",
]);
const moduleTypes = new Set<ArtifactType>([
  "atom",
  "hook",
  "lib",
  "molecule",
  "organism",
  "page",
  "service",
  "template",
]);
const domainTypes = new Set<ArtifactType>([
  "api",
  "atom",
  "event",
  "helper",
  "hook",
  "lib",
  "model",
  "module",
  "molecule",
  "organism",
  "page",
  "service",
  "state",
  "template",
]);

export const availableScopes = (type: ArtifactType): GenerationScope["kind"][] => {
  if (type === "subdomain") return ["domain"];
  if (scopedOnlyTypes.has(type)) return ["domain"];
  if (type === "domain") return ["global"];
  if (type === "module") return ["global", "domain"];

  const result: GenerationScope["kind"][] = ["global"];
  if (domainTypes.has(type)) result.push("domain");
  if (moduleTypes.has(type)) result.push("module", "domainModule");
  return result;
};

export const buildGenerationArgs = ({
  ai = false,
  names,
  prompt,
  scope,
  type,
  validate = false,
}: GenerationRequest): string[] => {
  const args = ["--type", type];

  if (scope.kind === "domain") {
    args.push("--for", scope.target);
  } else if (scope.kind === "module") {
    args.push("--module", scope.moduleName);
  } else if (scope.kind === "domainModule") {
    args.push("--module", scope.moduleName, "--for", scope.target);
  }

  args.push("--name", names);

  if (ai) {
    args.push("--ai");
    if (prompt) args.push("--prompt", prompt);
    if (validate) args.push("--validate");
  }

  return args;
};
