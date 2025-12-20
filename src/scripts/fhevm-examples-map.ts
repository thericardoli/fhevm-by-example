export interface ExampleConfig {
  /**
   * Contract directory to copy into the generated repo (relative to repo root).
   * Example: "src/contracts/basic" | "src/contracts/decrypt"
   */
  contractDir: string;

  /**
   * Test directory to copy into the generated repo (relative to repo root).
   * Example: "src/test/basic" | "src/test/decrypt"
   */
  testDir: string;

  /**
   * Optional tasks template directory to copy into the generated repo (relative to repo root).
   * If omitted, the generator keeps the template tasks as-is.
   * Example: "src/tasks/encrypt" | "src/tasks/decrypt"
   */
  taskDir?: string;

  /**
   * Optional deploy template directory to copy into the generated repo (relative to repo root).
   * If omitted, the generator keeps the template deploy scripts as-is.
   * Example: "src/deploy/encrypt" | "src/deploy/decrypt"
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
    contractDir: "src/contracts/decrypt",
    testDir: "src/test/decrypt",
    taskDir: "src/tasks/decrypt",
    deployDir: "src/deploy/decrypt",
    description: "Decrypt examples (user + public) for single/multiple values",
  },
  encrypt: {
    contractDir: "src/contracts/encrypt",
    testDir: "src/test/encrypt",
    taskDir: "src/tasks/encrypt",
    deployDir: "src/deploy/encrypt",
    description: "Encrypt examples for single/multiple values",
  },
  basic: {
    contractDir: "src/contracts/basic",
    // Only copy the top-level tests in this directory (no recursion) to avoid pulling encrypt/decrypt subtests.
    testDir: "src/test/basic",
    description: "Basic examples (counter + arithmetic/conditional operations)",
  },
  "access-control": {
    contractDir: "src/contracts/access-control",
    testDir: "src/test/access-control",
    taskDir: "src/tasks/access-control",
    deployDir: "src/deploy/access-control",
    description: "Design-B access control: ciphertext handles as capabilities + trusted operator call chains",
    readme: "src/contracts/access-control/README.md",
  },
};
