export interface ExampleConfig {
  /**
   * Contract directory to copy into the generated repo (relative to repo root).
   * Example: "contracts/basic" | "contracts/decrypt"
   */
  contractDir: string;

  /**
   * Test directory to copy into the generated repo (relative to repo root).
   * Example: "test/basic" | "test/decrypt"
   */
  testDir: string;

  /**
   * Optional tasks template directory to copy into the generated repo (relative to repo root).
   * If omitted, the generator keeps the template tasks as-is.
   * Example: "tasks/encrypt" | "tasks/decrypt"
   */
  taskDir?: string;

  /**
   * Optional deploy template directory to copy into the generated repo (relative to repo root).
   * If omitted, the generator keeps the template deploy scripts as-is.
   * Example: "deploy/encrypt" | "deploy/decrypt"
   */
  deployDir?: string;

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
    contractDir: "contracts/decrypt",
    testDir: "test/decrypt",
    taskDir: "tasks/decrypt",
    deployDir: "deploy/decrypt",
    description: "Decrypt examples (user + public) for single/multiple values",
  },
  encrypt: {
    contractDir: "contracts/encrypt",
    testDir: "test/encrypt",
    taskDir: "tasks/encrypt",
    deployDir: "deploy/encrypt",
    description: "Encrypt examples for single/multiple values",
  },
  basic: {
    contractDir: "contracts/basic",
    // Only copy the top-level tests in this directory (no recursion) to avoid pulling encrypt/decrypt subtests.
    testDir: "test/basic",
    description: "Basic examples (counter + arithmetic/conditional operations)",
  },
  "access-control": {
    contractDir: "contracts/access-control",
    testDir: "test/access-control",
    taskDir: "tasks/access-control",
    deployDir: "deploy/access-control",
    description: "Design-B access control: ciphertext handles as capabilities + trusted operator call chains",
    readme: "contracts/access-control/README.md",
  },
};
