import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment } from "hardhat/types";
import type { TaskArguments } from "hardhat/types";

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the EncryptSingleValue address").setAction(async function (
  _taskArguments: TaskArguments,
  hre: HardhatRuntimeEnvironment,
) {
  const { deployments } = hre;

  const deployment = await deployments.get("EncryptSingleValue");
  console.log("EncryptSingleValue address is " + deployment.address);
});

/**
 * Initialize the contract with an encrypted uint32.
 *
 * Example:
 *   - npx hardhat --network localhost task:initialize --value 42
 *   - npx hardhat --network sepolia task:initialize --value 42
 */
task("task:initialize", "Encrypts a uint32 and calls EncryptSingleValue.initialize")
  .addOptionalParam("address", "Optionally specify the EncryptSingleValue contract address")
  .addParam("value", "The clear uint32 value to encrypt")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error("Argument --value must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("EncryptSingleValue");

    const signers = await ethers.getSigners();
    const caller = signers[0];

    console.log(`EncryptSingleValue: ${deployment.address}`);

    const contract = await ethers.getContractAt("EncryptSingleValue", deployment.address);

    const encryptedInput = await fhevm.createEncryptedInput(deployment.address, caller.address).add32(value).encrypt();

    const tx = await contract.connect(caller).initialize(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Decrypt the stored ciphertext using user decryption.
 *
 * Example:
 *   - npx hardhat --network localhost task:decrypt
 *   - npx hardhat --network sepolia task:decrypt
 */
task("task:decrypt", "Calls encryptedUint32() and user-decrypts it")
  .addOptionalParam("address", "Optionally specify the EncryptSingleValue contract address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("EncryptSingleValue");

    const signers = await ethers.getSigners();
    const caller = signers[0];

    console.log(`EncryptSingleValue: ${deployment.address}`);

    const contract = await ethers.getContractAt("EncryptSingleValue", deployment.address);

    const encrypted = await contract.encryptedUint32();
    if (encrypted === ethers.ZeroHash) {
      console.log(`Encrypted value: ${encrypted}`);
      console.log("Clear value    : 0 (uninitialized)");
      return;
    }

    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, deployment.address, caller);

    console.log(`Encrypted value: ${encrypted}`);
    console.log(`Clear value    : ${clear}`);
  });
