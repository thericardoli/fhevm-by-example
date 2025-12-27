import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment } from "hardhat/types";
import type { TaskArguments } from "hardhat/types";

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the ProofVerifier address").setAction(async function (
  _taskArguments: TaskArguments,
  hre: HardhatRuntimeEnvironment,
) {
  const { deployments } = hre;
  const deployment = await deployments.get("ProofVerifier");
  console.log("ProofVerifier address is " + deployment.address);
});

/**
 * Encrypts two uint32 values and calls ProofVerifier.verifyAddition.
 *
 * Example:
 *   - npx hardhat --network localhost task:verify-addition --a 10 --b 32
 *   - npx hardhat --network sepolia task:verify-addition --a 10 --b 32
 */
task("task:verify-addition", "Encrypts (a,b) and calls ProofVerifier.verifyAddition")
  .addOptionalParam("address", "Optionally specify the ProofVerifier contract address")
  .addParam("a", "First clear uint32")
  .addParam("b", "Second clear uint32")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    const a = Number.parseInt(taskArguments.a, 10);
    const b = Number.parseInt(taskArguments.b, 10);
    if (!Number.isInteger(a) || a < 0 || !Number.isInteger(b) || b < 0) {
      throw new Error("Arguments --a and --b must be non-negative integers");
    }

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("ProofVerifier");

    const signers = await ethers.getSigners();
    const caller = signers[0];

    console.log(`ProofVerifier: ${deployment.address}`);

    const contract = await ethers.getContractAt("ProofVerifier", deployment.address);

    const encryptedInput = await fhevm
      .createEncryptedInput(deployment.address, caller.address)
      .add32(a)
      .add32(b)
      .encrypt();

    const tx = await contract
      .connect(caller)
      .verifyAddition(encryptedInput.handles[0], encryptedInput.handles[1], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Decrypts the caller's last encrypted sum.
 *
 * Example:
 *   - npx hardhat --network localhost task:decrypt-last-sum
 *   - npx hardhat --network sepolia task:decrypt-last-sum
 */
task("task:decrypt-last-sum", "Calls getMyLastSum() and user-decrypts it")
  .addOptionalParam("address", "Optionally specify the ProofVerifier contract address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("ProofVerifier");

    const signers = await ethers.getSigners();
    const caller = signers[0];

    console.log(`ProofVerifier: ${deployment.address}`);

    const contract = await ethers.getContractAt("ProofVerifier", deployment.address);

    const encrypted = await contract.connect(caller).getMyLastSum();
    if (encrypted === ethers.ZeroHash) {
      console.log(`Encrypted value: ${encrypted}`);
      console.log("Clear value    : 0 (uninitialized)");
      return;
    }

    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, deployment.address, caller);
    console.log(`Encrypted value: ${encrypted}`);
    console.log(`Clear value    : ${clear}`);
  });
