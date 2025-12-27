import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

async function resolveAddress(hre: HardhatRuntimeEnvironment, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get("HeadsOrTails");
  return deployment.address;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`Argument --${label} must be a string`);
  return value;
}

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the HeadsOrTails address")
  .addOptionalParam("address", "Optionally specify the HeadsOrTails address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveAddress(hre, taskArguments.address);
    console.log("HeadsOrTails address is " + address);
  });

/**
 * Create a new game and print the gameId and encrypted handle from the GameCreated event.
 *
 * Example:
 *   - npx hardhat --network localhost task:play
 *   - npx hardhat --network sepolia task:play
 */
task("task:play", "Creates a new HeadsOrTails game (emits GameCreated)")
  .addOptionalParam("address", "Optionally specify the HeadsOrTails address")
  .addOptionalParam("heads", "Address choosing Heads (defaults to signer[1])")
  .addOptionalParam("tails", "Address choosing Tails (defaults to signer[2])")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const address = await resolveAddress(hre, taskArguments.address);
    const signers = await ethers.getSigners();

    const heads = taskArguments.heads ? requireString(taskArguments.heads, "heads") : signers[1].address;
    const tails = taskArguments.tails ? requireString(taskArguments.tails, "tails") : signers[2].address;

    if (!ethers.isAddress(heads)) throw new Error("Argument --heads must be an address");
    if (!ethers.isAddress(tails)) throw new Error("Argument --tails must be an address");

    const contract = await ethers.getContractAt("HeadsOrTails", address);
    const tx = await contract.headsOrTails(heads, tails);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    const parsed = receipt?.logs
      .map((l) => {
        try {
          return contract.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .filter((x) => x.name === "GameCreated");

    if (!parsed || parsed.length !== 1) throw new Error("Expected exactly one GameCreated event");

    const ev = parsed[0];
    console.log(`HeadsOrTails: ${address}`);
    console.log(`gameId: ${ev.args[0].toString()}`);
    console.log(`headsPlayer: ${ev.args[1]}`);
    console.log(`tailsPlayer: ${ev.args[2]}`);
    console.log(`encryptedHasHeadsWon: ${ev.args[3]}`);
  });

/**
 * Reveal a game by asking the relayer to publicly decrypt the ciphertext, then verifying the proof on-chain.
 *
 * Example:
 *   - npx hardhat --network localhost task:reveal --game-id 1
 *   - npx hardhat --network sepolia task:reveal --game-id 1
 */
task("task:reveal", "Public-decrypts the result and records the winner on-chain")
  .addOptionalParam("address", "Optionally specify the HeadsOrTails address")
  .addParam("gameId", "The game id")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const gameId = Number.parseInt(taskArguments.gameId as string, 10);
    if (!Number.isInteger(gameId) || gameId <= 0) throw new Error("Argument --game-id must be a positive integer");

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const contract = await ethers.getContractAt("HeadsOrTails", address);

    const encrypted = await contract.hasHeadsWon(gameId);

    const publicDecryptResults = await fhevm.publicDecrypt([encrypted]);
    const abiEncodedClearGameResult = publicDecryptResults.abiEncodedClearValues;
    const decryptionProof = publicDecryptResults.decryptionProof;

    const tx = await contract.recordAndVerifyWinner(gameId, abiEncodedClearGameResult, decryptionProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();

    const winner = await contract.getWinner(gameId);
    console.log(`HeadsOrTails: ${address}`);
    console.log(`gameId: ${gameId}`);
    console.log(`winner: ${winner}`);
  });
