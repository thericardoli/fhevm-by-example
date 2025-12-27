import { ethers as EthersT } from "ethers";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

async function resolveAddress(hre: HardhatRuntimeEnvironment, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get("HighestDieRoll");
  return deployment.address;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`Argument --${label} must be a string`);
  return value;
}

function normalizeD8(x: number): number {
  return (x % 8) + 1;
}

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the HighestDieRoll address")
  .addOptionalParam("address", "Optionally specify the HighestDieRoll address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveAddress(hre, taskArguments.address);
    console.log("HighestDieRoll address is " + address);
  });

/**
 * Create a new game and print the gameId and encrypted handles from the GameCreated event.
 *
 * Example:
 *   - npx hardhat --network localhost task:play
 *   - npx hardhat --network sepolia task:play
 */
task("task:play", "Creates a new HighestDieRoll game (emits GameCreated)")
  .addOptionalParam("address", "Optionally specify the HighestDieRoll address")
  .addOptionalParam("a", "Address of player A (defaults to signer[1])")
  .addOptionalParam("b", "Address of player B (defaults to signer[2])")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const address = await resolveAddress(hre, taskArguments.address);
    const signers = await ethers.getSigners();

    const playerA = taskArguments.a ? requireString(taskArguments.a, "a") : signers[1].address;
    const playerB = taskArguments.b ? requireString(taskArguments.b, "b") : signers[2].address;

    if (!ethers.isAddress(playerA)) throw new Error("Argument --a must be an address");
    if (!ethers.isAddress(playerB)) throw new Error("Argument --b must be an address");

    const contract = await ethers.getContractAt("HighestDieRoll", address);
    const tx = await contract.highestDieRoll(playerA, playerB);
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
    console.log(`HighestDieRoll: ${address}`);
    console.log(`gameId: ${ev.args[0].toString()}`);
    console.log(`playerA: ${ev.args[1]}`);
    console.log(`playerB: ${ev.args[2]}`);
    console.log(`playerAEncryptedDieRoll: ${ev.args[3]}`);
    console.log(`playerBEncryptedDieRoll: ${ev.args[4]}`);
  });

/**
 * Reveal a game by asking the relayer to publicly decrypt both ciphertexts, then verifying the proof on-chain.
 *
 * Example:
 *   - npx hardhat --network localhost task:reveal --game-id 1
 *   - npx hardhat --network sepolia task:reveal --game-id 1
 */
task("task:reveal", "Public-decrypts both die rolls and records the winner on-chain")
  .addOptionalParam("address", "Optionally specify the HighestDieRoll address")
  .addParam("gameId", "The game id")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const gameId = Number.parseInt(taskArguments.gameId as string, 10);
    if (!Number.isInteger(gameId) || gameId <= 0) throw new Error("Argument --game-id must be a positive integer");

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const contract = await ethers.getContractAt("HighestDieRoll", address);

    const encA = await contract.getPlayerADieRoll(gameId);
    const encB = await contract.getPlayerBDieRoll(gameId);

    const publicDecryptResults = await fhevm.publicDecrypt([encA, encB]);
    const abiEncodedClearValues = publicDecryptResults.abiEncodedClearValues;
    const decryptionProof = publicDecryptResults.decryptionProof;

    const tx = await contract.recordAndVerifyWinner(gameId, abiEncodedClearValues, decryptionProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();

    const [rawA, rawB] = EthersT.AbiCoder.defaultAbiCoder().decode(["uint8", "uint8"], abiEncodedClearValues) as [
      bigint,
      bigint,
    ];
    const d8A = normalizeD8(Number(rawA));
    const d8B = normalizeD8(Number(rawB));

    const winner = await contract.getWinner(gameId);

    console.log(`HighestDieRoll: ${address}`);
    console.log(`gameId: ${gameId}`);
    console.log(`d8(A): ${d8A}`);
    console.log(`d8(B): ${d8B}`);
    console.log(`winner: ${winner} (0x00..00 means draw)`);
  });
