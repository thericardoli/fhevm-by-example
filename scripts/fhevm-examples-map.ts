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
  // Core concepts (one repo per concept)
  "fhe-counter": {
    exampleDir: "src/fhe-counter",
    description: 'FHE "Hello World": encrypted counter with fromExternal proofs and allowThis/allow permissions',
  },
  "fhe-add": {
    exampleDir: "src/fhe-add",
    description: "FHE arithmetic: encrypted addition and permission patterns",
  },
  "fhe-select": {
    exampleDir: "src/fhe-select",
    description: "FHE conditional logic: select/max patterns using FHE.ge + FHE.select",
  },
  "encrypt-single-value": {
    exampleDir: "src/encrypt-single-value",
    description: "Encrypt a single value: fromExternal proof binding and safe storage patterns",
  },
  "encrypt-multiple-values": {
    exampleDir: "src/encrypt-multiple-values",
    description: "Encrypt multiple values: bundling handles and using one proof safely",
  },
  "user-decrypt-single": {
    exampleDir: "src/user-decrypt-single",
    description: "User decryption (single): allowThis + allow requirements and failure modes",
  },
  "user-decrypt-multiple": {
    exampleDir: "src/user-decrypt-multiple",
    description: "User decryption (multiple): batch patterns and per-handle permissions",
  },
  "public-decrypt-single": {
    exampleDir: "src/public-decrypt-single",
    description: "Public decrypt (single): making results public with on-chain verification",
  },
  "public-decrypt-multiple": {
    exampleDir: "src/public-decrypt-multiple",
    description: "Public decrypt (multiple): ordering/ABI encoding and multi-handle verification",
  },

  "access-control": {
    exampleDir: "src/access-control",
    description: "Design-B access control: ciphertext handles as capabilities + trusted operator call chains",
    readme: "src/access-control/README.md",
  },

  // ERC7984 examples (split from confidential-contract)
  "erc7984-basic": {
    exampleDir: "src/erc7984-basic",
    description: "Basic ERC7984 confidential fungible token implementation",
  },
  "erc7984-wrapper": {
    exampleDir: "src/erc7984-wrapper",
    description: "ERC20 to ERC7984 wrapper with public decryption for unwrap finalization",
  },
  "swap-erc7984-to-erc20": {
    exampleDir: "src/swap-erc7984-to-erc20",
    description: "Swap confidential ERC7984 to public ERC20 using public decryption",
  },
  "swap-erc7984-to-erc7984": {
    exampleDir: "src/swap-erc7984-to-erc7984",
    description: "Atomic 1:1 swap between two ERC7984 tokens (no decryption needed)",
  },
  "confidential-vesting": {
    exampleDir: "src/confidential-vesting",
    description: "Linear vesting of confidential ERC7984 tokens with encrypted allocation",
  },

  "input-proofs": {
    exampleDir: "src/input-proofs",
    description:
      "Input proofs for FHE.fromExternal: proof presence, handle coverage, and binding to (contract, sender)",
  },

  "anti-patterns": {
    exampleDir: "src/anti-patterns",
    description:
      "Common FHEVM anti-patterns: ciphertext handles in views, ACL mistakes, public state exposure, and public decryption pitfalls",
  },

  "blind-auction": {
    exampleDir: "src/blind-auction",
    description: "Confidential blind auction: sealed encrypted bids, public winner reveal, and encrypted settlement",
  },

  "confidential-dutch-auction": {
    exampleDir: "src/confidential-dutch-auction",
    description: "Confidential Dutch auction: time-based price curve with encrypted fills, caps, and refunds",
  },

  "confidential-voting": {
    exampleDir: "src/confidential-voting",
    description: "Encrypted yes/no voting with verifiable public tally reveal (no per-user vote disclosure)",
  },
};
