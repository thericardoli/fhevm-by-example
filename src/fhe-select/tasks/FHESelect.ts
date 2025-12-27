import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

async function resolveAddress(hre: HardhatRuntimeEnvironment, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get("FHEIfThenElse");
  return deployment.address;
}

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the FHEIfThenElse address")
  .addOptionalParam("address", "Optionally specify the FHEIfThenElse address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveAddress(hre, taskArguments.address);
    console.log("FHEIfThenElse address is " + address);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:set-a --value 80
 *   - npx hardhat --network sepolia task:set-a --value 80
 */
task("task:set-a", "Encrypts a uint8 and calls setA(handle, proof)")
  .addOptionalParam("address", "Optionally specify the FHEIfThenElse address")
  .addParam("value", "The clear uint8 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0 || value > 255) throw new Error("Argument --value must be a uint8");

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("FHEIfThenElse", address);
    const enc = await fhevm.createEncryptedInput(address, caller.address).add8(value).encrypt();

    const tx = await contract.connect(caller).setA(enc.handles[0], enc.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:set-b --value 123
 *   - npx hardhat --network sepolia task:set-b --value 123
 */
task("task:set-b", "Encrypts a uint8 and calls setB(handle, proof)")
  .addOptionalParam("address", "Optionally specify the FHEIfThenElse address")
  .addParam("value", "The clear uint8 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0 || value > 255) throw new Error("Argument --value must be a uint8");

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("FHEIfThenElse", address);
    const enc = await fhevm.createEncryptedInput(address, caller.address).add8(value).encrypt();

    const tx = await contract.connect(caller).setB(enc.handles[0], enc.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:compute
 *   - npx hardhat --network sepolia task:compute
 */
task("task:compute", "Calls computeMax()")
  .addOptionalParam("address", "Optionally specify the FHEIfThenElse address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("FHEIfThenElse", address);
    const tx = await contract.connect(caller).computeMax();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:decrypt
 *   - npx hardhat --network sepolia task:decrypt
 */
task("task:decrypt", "Calls result() and user-decrypts it")
  .addOptionalParam("address", "Optionally specify the FHEIfThenElse address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("FHEIfThenElse", address);
    const encrypted = await contract.result();

    if (encrypted === ethers.ZeroHash) {
      console.log(`FHEIfThenElse: ${address}`);
      console.log(`Encrypted result: ${encrypted}`);
      console.log("Clear result    : 0 (uninitialized)");
      return;
    }

    const clear = await fhevm.userDecryptEuint(FhevmType.euint8, encrypted, address, caller);
    console.log(`FHEIfThenElse: ${address}`);
    console.log(`Encrypted result: ${encrypted}`);
    console.log(`Clear result    : ${clear}`);
  });
