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

task("antipatterns:address", "Prints the BadPractices address")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    console.log("BadPractices address is " + address);
  });

task("antipatterns:set-my-secret", "Encrypts --value and calls setMySecret")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addParam("value", "The clear uint32 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) throw new Error("Argument --value must be a non-negative integer");

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    const encryptedInput = await fhevm.createEncryptedInput(address, caller.address).add32(value).encrypt();
    const tx = await contract.connect(caller).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("antipatterns:decrypt-my-secret", "Calls badView() and user-decrypts the returned handle")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    const encrypted = await contract.connect(caller).badView();
    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, address, caller);

    console.log(`Encrypted handle: ${encrypted}`);
    console.log(`Clear value     : ${clear}`);
  });

task("antipatterns:bad-missing-allow-this", "Calls bad_missingAllowThisOnOutput and then attempts user-decrypt")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addParam("value", "The clear uint32 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) throw new Error("Argument --value must be a non-negative integer");

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    const encryptedInput = await fhevm.createEncryptedInput(address, caller.address).add32(value).encrypt();
    const tx = await contract
      .connect(caller)
      .badMissingAllowThisOnOutput(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();

    const out = await contract.badNoAllowThisOut();
    console.log(`Output handle: ${out}`);

    try {
      const clear = await fhevm.userDecryptEuint(FhevmType.euint32, out, address, caller);
      console.log(`Unexpectedly decrypted: ${clear}`);
    } catch (err) {
      console.log(`Expected failure when user-decrypting (missing allowThis).`);
      console.log(String(err));
    }
  });

task("antipatterns:bad-missing-allow-user", "Calls bad_missingAllowUserOnOutput and then attempts user-decrypt")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addParam("value", "The clear uint32 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) throw new Error("Argument --value must be a non-negative integer");

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    const encryptedInput = await fhevm.createEncryptedInput(address, caller.address).add32(value).encrypt();
    const tx = await contract
      .connect(caller)
      .badMissingAllowUserOnOutput(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();

    const out = await contract.badNoAllowUserOut();
    console.log(`Output handle: ${out}`);

    try {
      const clear = await fhevm.userDecryptEuint(FhevmType.euint32, out, address, caller);
      console.log(`Unexpectedly decrypted: ${clear}`);
    } catch (err) {
      console.log(`Expected failure when user-decrypting (missing allow(user)).`);
      console.log(String(err));
    }
  });

task("antipatterns:public-decrypt-demo", "Creates a publicly decryptable bool and finalizes it (good + bad)")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addOptionalParam("value", "Optional: use a deterministic bool (true|false) instead of RNG")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    if (taskArguments.value !== undefined) {
      const v = parseBoolean(taskArguments.value, "value");
      await (await contract.connect(caller).createPublicBoolFromClear(v)).wait();
    } else {
      await (await contract.connect(caller).createPublicBool()).wait();
    }
    const handle = await contract.publicBool();
    console.log(`Public bool handle: ${handle}`);

    const results = await fhevm.publicDecrypt([handle]);
    const clear = results.clearValues[handle] as boolean;
    console.log(`Relayer clear value: ${clear}`);

    await (
      await contract.goodFinalizePublicBoolWithProofCheck(results.abiEncodedClearValues, results.decryptionProof)
    ).wait();
    console.log(`On-chain lastRevealedBool: ${await contract.lastRevealedBool()}`);
    console.log(`On-chain lastBranch      : ${await contract.lastBranch()}`);

    const forgedAbi = ethers.AbiCoder.defaultAbiCoder().encode(["bool"], [!clear]);
    await (await contract.badFinalizePublicBoolNoProofCheck(forgedAbi, "0x")).wait();
    console.log(`After BAD finalize (no proof check), lastRevealedBool: ${await contract.lastRevealedBool()}`);
  });

task("antipatterns:loop-demo", "Creates a publicly decryptable bounded uint8 and runs the loop anti-pattern")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addOptionalParam("upper", "Upper bound (exclusive, power of two)", "8")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const upper = Number.parseInt(taskArguments.upper, 10);
    const isPowerOfTwo = Number.isInteger(upper) && upper > 0 && (upper & (upper - 1)) === 0;
    if (!Number.isInteger(upper) || upper <= 0 || upper > 255 || !isPowerOfTwo) {
      throw new Error("Argument --upper must be a power of two in [1, 255]");
    }

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    await (await contract.connect(caller).createLoopSecret(upper)).wait();
    const handle = await contract.loopSecret();
    console.log(`Loop secret handle: ${handle}`);

    const results = await fhevm.publicDecrypt([handle]);
    const clear = results.clearValues[handle] as bigint;
    console.log(`Relayer clear value: ${clear}`);

    await (
      await contract.connect(caller).badLoopDependsOnClear(results.abiEncodedClearValues, results.decryptionProof)
    ).wait();
    console.log(`On-chain lastLoopIters: ${await contract.lastLoopIters()}`);
  });
