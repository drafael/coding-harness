// Loaded explicitly by Pi from a temporary copy of the compiled module.
// Keep this bridge self-contained: it must not import the evaluator or fixtures.
const tools = {
  repo_list: ["List the files in the disposable repository.", []],
  repo_read: ["Read one repository file by its exact name.", ["file"]],
  repo_edit: [
    "Replace one unique exact oldText with newText in an editable file.",
    ["file", "oldText", "newText"],
  ],
  repo_test: ["Run strict TypeScript and the public reproduction on the current files.", []],
} as const;
export const toolNames = Object.keys(tools);

// Minimal subset of the managed Pi extension API, not a package dependency.
type Pi = {
  registerTool(tool: {
    name: string;
    label: string;
    description: string;
    executionMode: "sequential";
    parameters: object;
    execute(id: string, args: unknown): Promise<unknown>;
  }): void;
  getActiveTools(): string[];
  on(event: "context" | "session_shutdown", check: () => void): void;
};

export default function register(pi: Pi) {
  const send = process.send?.bind(process);
  if (!send) process.exit(76);
  if (!process.connected) process.exit(79);
  // As in Next Shift, stop on parent loss but release the IPC reference on normal shutdown.
  const parentLost = () => process.exit(79);
  process.once("disconnect", parentLost);
  pi.on("session_shutdown", () => {
    process.off("disconnect", parentLost);
  });
  const limit = Number(process.env.HARNESS_TURNS);
  let turns = 0;
  // Pi awaits context transformation before each assistant turn. Abort before
  // sending another request, not after observing it in the JSON event stream.
  pi.on("context", () => {
    const active = pi.getActiveTools();
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      active.length !== toolNames.length ||
      toolNames.some((name) => !active.includes(name))
    )
      process.exit(76);
    if (++turns > limit) process.exit(75);
  });
  for (const [name, [description, required]] of Object.entries(tools)) {
    pi.registerTool({
      name,
      label: name,
      description,
      executionMode: "sequential",
      parameters: {
        type: "object",
        properties: Object.fromEntries(required.map((key) => [key, { type: "string" }])),
        required,
        additionalProperties: false,
      },
      async execute(_id, args) {
        // Sequential execution means exactly one response can be outstanding.
        const text = await new Promise<string>((resolve, reject) => {
          const receive = (reply: unknown) => {
            if (typeof reply === "string") resolve(reply);
            else reject(Error("Invalid repository reply"));
          };
          process.once("message", receive);
          send({ name, args }, (error: Error | null) => {
            if (error) {
              process.off("message", receive);
              reject(error);
            }
          });
        });
        return { content: [{ type: "text", text }], details: {} };
      },
    });
  }
}
