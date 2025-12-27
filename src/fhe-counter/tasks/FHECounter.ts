import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

async function resolveAddress(hre: HardhatRuntimeEnvironment, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get("FHECounter");
  return deployment.address;
}

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the FHECounter address")
  .addOptionalParam("address", "Optionally specify the FHECounter address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveAddress(hre, taskArguments.address);
    console.log("FHECounter address is " + address);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:decrypt-count
 *   - npx hardhat --network sepolia task:decrypt-count
 */
task("task:decrypt-count", "Calls getCount() and user-decrypts it")
  .addOptionalParam("address", "Optionally specify the FHECounter address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("FHECounter", address);
    const encrypted = await contract.getCount();

    if (encrypted === ethers.ZeroHash) {
      console.log(`FHECounter: ${address}`);
      console.log(`Encrypted count: ${encrypted}`);
      console.log("Clear count    : 0 (uninitialized)");
      return;
    }

    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, address, caller);
    console.log(`FHECounter: ${address}`);
    console.log(`Encrypted count: ${encrypted}`);
    console.log(`Clear count    : ${clear}`);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:increment --value 2
 *   - npx hardhat --network sepolia task:increment --value 2
 */
task("task:increment", "Encrypts a uint32 and calls increment(handle, proof)")
  .addOptionalParam("address", "Optionally specify the FHECounter address")
  .addParam("value", "The increment value (uint32)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) throw new Error("Argument --value must be a non-negative integer");

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("FHECounter", address);

    const encryptedInput = await fhevm.createEncryptedInput(address, caller.address).add32(value).encrypt();
    const tx = await contract.connect(caller).increment(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:decrement --value 1
 *   - npx hardhat --network sepolia task:decrement --value 1
 */
task("task:decrement", "Encrypts a uint32 and calls decrement(handle, proof)")
  .addOptionalParam("address", "Optionally specify the FHECounter address")
  .addParam("value", "The decrement value (uint32)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) throw new Error("Argument --value must be a non-negative integer");

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("FHECounter", address);

    const encryptedInput = await fhevm.createEncryptedInput(address, caller.address).add32(value).encrypt();
    const tx = await contract.connect(caller).decrement(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });
