import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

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
 *   - npx hardhat --network anvil task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the UserDecryptSingleValue address")
  .addOptionalParam("address", "Optionally specify the UserDecryptSingleValue address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveDeploymentAddress(hre, "UserDecryptSingleValue", taskArguments.address);
    console.log("UserDecryptSingleValue address is " + address);
  });

/**
 * Example:
 *   - npx hardhat --network anvil task:addresses
 */
task("task:addresses", "Prints all decrypt example contract addresses").setAction(async function (
  _taskArguments: TaskArguments,
  hre: HardhatRuntimeEnvironment,
) {
  const names = ["UserDecryptSingleValue", "UserDecryptMultipleValues", "HeadsOrTails", "HighestDieRoll"];

  for (const name of names) {
    try {
      const deployment = await hre.deployments.get(name);
      console.log(`${name} address is ${deployment.address}`);
    } catch {
      console.log(`${name} address is <not deployed>`);
    }
  }
});

/**
 * Initialize using the correct permission pattern.
 *
 * Example:
 *   - npx hardhat --network anvil task:initialize --value 41
 */
task("task:initialize", "Calls initializeUint32(value) (correct allowThis+allow)")
  .addOptionalParam("address", "Optionally specify the UserDecryptSingleValue address")
  .addParam("value", "The clear uint32 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error("Argument --value must be a non-negative integer");
    }

    const address = await resolveDeploymentAddress(hre, "UserDecryptSingleValue", taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("UserDecryptSingleValue", address);

    const tx = await contract.connect(caller).initializeUint32(value);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Initialize using the intentionally wrong permission pattern.
 *
 * Example:
 *   - npx hardhat --network anvil task:initialize-wrong --value 41
 */
task("task:initialize-wrong", "Calls initializeUint32Wrong(value) (missing allowThis)")
  .addOptionalParam("address", "Optionally specify the UserDecryptSingleValue address")
  .addParam("value", "The clear uint32 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error("Argument --value must be a non-negative integer");
    }

    const address = await resolveDeploymentAddress(hre, "UserDecryptSingleValue", taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("UserDecryptSingleValue", address);

    const tx = await contract.connect(caller).initializeUint32Wrong(value);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Read the ciphertext handle.
 *
 * Example:
 *   - npx hardhat --network anvil task:encrypted
 */
task("task:encrypted", "Calls encryptedUint32() and prints the ciphertext handle")
  .addOptionalParam("address", "Optionally specify the UserDecryptSingleValue address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const address = await resolveDeploymentAddress(hre, "UserDecryptSingleValue", taskArguments.address);
    const contract = await ethers.getContractAt("UserDecryptSingleValue", address);

    const encrypted = await contract.encryptedUint32();
    console.log(`UserDecryptSingleValue: ${address}`);
    console.log(`Encrypted uint32 handle: ${encrypted}`);
  });

/**
 * User decrypt the ciphertext.
 * Requires that the caller has permission; the "wrong" initializer will make this fail.
 *
 * Example:
 *   - npx hardhat --network anvil task:decrypt
 */
task("task:decrypt", "Calls encryptedUint32() and user-decrypts it")
  .addOptionalParam("address", "Optionally specify the UserDecryptSingleValue address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const address = await resolveDeploymentAddress(hre, "UserDecryptSingleValue", taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("UserDecryptSingleValue", address);
    const encrypted = await contract.encryptedUint32();

    if (encrypted === ethers.ZeroHash) {
      console.log(`UserDecryptSingleValue: ${address}`);
      console.log(`Encrypted uint32 handle: ${encrypted}`);
      console.log("Clear value: 0 (uninitialized)");
      return;
    }

    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, address, caller);

    console.log(`UserDecryptSingleValue: ${address}`);
    console.log(`Encrypted uint32 handle: ${encrypted}`);
    console.log(`Clear value: ${clear}`);
  });
