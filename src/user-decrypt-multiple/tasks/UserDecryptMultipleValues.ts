import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

function parseBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "string") {
    throw new Error(`Argument --${label} must be a string`);
  }
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`Argument --${label} must be true|false`);
}

async function resolveDeploymentAddress(
  hre: HardhatRuntimeEnvironment,
  name: string,
  explicit?: string,
): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get(name);
  return deployment.address;
}

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the UserDecryptMultipleValues address")
  .addOptionalParam("address", "Optionally specify the UserDecryptMultipleValues address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveDeploymentAddress(hre, "UserDecryptMultipleValues", taskArguments.address);
    console.log("UserDecryptMultipleValues address is " + address);
  });

/**
 * Initialize the contract with clear inputs.
 *
 * The contract computes:
 * - encryptedBool = a ^ false  => a
 * - encryptedUint32 = b + 1
 * - encryptedUint64 = c + 1
 *
 * Example:
 *   - npx hardhat --network localhost task:initialize --a true --b 123456 --c 78901234567
 *   - npx hardhat --network sepolia task:initialize --a true --b 123456 --c 78901234567
 */
task("task:initialize", "Calls UserDecryptMultipleValues.initialize(a, b, c)")
  .addOptionalParam("address", "Optionally specify the UserDecryptMultipleValues address")
  .addParam("a", "true|false")
  .addParam("b", "uint32")
  .addParam("c", "uint64")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const a = parseBoolean(taskArguments.a, "a");
    const b = Number.parseInt(taskArguments.b, 10);
    const c = Number.parseInt(taskArguments.c, 10);

    if (!Number.isInteger(b) || b < 0) throw new Error("Argument --b must be a non-negative integer");
    if (!Number.isInteger(c) || c < 0) throw new Error("Argument --c must be a non-negative integer");

    const address = await resolveDeploymentAddress(hre, "UserDecryptMultipleValues", taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("UserDecryptMultipleValues", address);

    const tx = await contract.connect(caller).initialize(a, b, c);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Read ciphertext handles.
 */
task("task:encrypted", "Prints encrypted handles from UserDecryptMultipleValues")
  .addOptionalParam("address", "Optionally specify the UserDecryptMultipleValues address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const address = await resolveDeploymentAddress(hre, "UserDecryptMultipleValues", taskArguments.address);
    const contract = await ethers.getContractAt("UserDecryptMultipleValues", address);

    const encryptedBool = await contract.encryptedBool();
    const encryptedUint32 = await contract.encryptedUint32();
    const encryptedUint64 = await contract.encryptedUint64();

    console.log(`UserDecryptMultipleValues: ${address}`);
    console.log(`encryptedBool  handle: ${encryptedBool}`);
    console.log(`encryptedUint32 handle: ${encryptedUint32}`);
    console.log(`encryptedUint64 handle: ${encryptedUint64}`);
  });

/**
 * User decrypt the 3 ciphertexts.
 *
 * Example:
 *   - npx hardhat --network localhost task:decrypt
 *   - npx hardhat --network sepolia task:decrypt
 */
task("task:decrypt", "User-decrypts (bool, uint32, uint64) from UserDecryptMultipleValues")
  .addOptionalParam("address", "Optionally specify the UserDecryptMultipleValues address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const address = await resolveDeploymentAddress(hre, "UserDecryptMultipleValues", taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("UserDecryptMultipleValues", address);

    const encryptedBool = await contract.encryptedBool();
    const encryptedUint32 = await contract.encryptedUint32();
    const encryptedUint64 = await contract.encryptedUint64();

    if (
      encryptedBool === ethers.ZeroHash &&
      encryptedUint32 === ethers.ZeroHash &&
      encryptedUint64 === ethers.ZeroHash
    ) {
      console.log(`UserDecryptMultipleValues: ${address}`);
      console.log("All handles are 0x00..00 (uninitialized)");
      return;
    }

    const clearBool = await fhevm.userDecryptEbool(encryptedBool, address, caller);
    const clearUint32 = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedUint32, address, caller);
    const clearUint64 = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedUint64, address, caller);

    console.log(`UserDecryptMultipleValues: ${address}`);
    console.log(`Clear bool  : ${clearBool}`);
    console.log(`Clear uint32: ${clearUint32}`);
    console.log(`Clear uint64: ${clearUint64}`);
  });
