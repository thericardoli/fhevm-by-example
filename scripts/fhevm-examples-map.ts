export interface ExampleConfig {
  /**
   * Example directory to overlay into the generated repo (relative to repo root).
   * Contents are copied into the template root (e.g. `contracts/`, `test/`, `deploy/`, `tasks/`, plus any extra dirs).
   * Example: "src/basic" | "src/decrypt"
   */
  exampleDir: string;

  description: string;
  readme?: string;
}

/**
 * Map of example names to their contract/test directories.
 *
 * NOTE: `contractDir`/`testDir` are directories (not files).
 */
export const EXAMPLES_MAP: Record<string, ExampleConfig> = {
  // Directory-level aliases (often what people expect to generate)
  decrypt: {
    exampleDir: "src/decrypt",
    description: "Decrypt examples (user + public) for single/multiple values",
  },
  encrypt: {
    exampleDir: "src/encrypt",
    description: "Encrypt examples for single/multiple values",
  },
  basic: {
    exampleDir: "src/basic",
    description: "Basic examples (counter + arithmetic/conditional operations)",
  },
  "access-control": {
    exampleDir: "src/access-control",
    description: "Design-B access control: ciphertext handles as capabilities + trusted operator call chains",
    readme: "src/access-control/README.md",
  },
};
