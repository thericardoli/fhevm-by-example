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
 * Print the deployed ExampleERC7984Token address.
 *
 * Example:
 *   - npx hardhat --network localhost erc7984:address
 *   - npx hardhat --network sepolia erc7984:address
 */
task("erc7984:address", "Prints the ExampleERC7984Token address")
  .addOptionalParam("token", "Optionally specify the token address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.token);
    console.log("ExampleERC7984Token address is " + address);
  });

/**
 * Mint confidential tokens to a recipient.
 *
 * Example:
 *   - npx hardhat --network localhost erc7984:mint --to 0x... --amount 1000
 */
task("erc7984:mint", "Mints confidential tokens to the specified address")
  .addOptionalParam("token", "Optionally specify the token address")
  .addParam("to", "Recipient address")
  .addParam("amount", "Amount to mint (clear value)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(taskArguments.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const tokenAddress = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.token);
    const [caller] = await ethers.getSigners();

    console.log(`ExampleERC7984Token: ${tokenAddress}`);
    console.log(`Minting ${amount} tokens to ${taskArguments.to}...`);

    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddress);

    const encryptedInput = await fhevm.createEncryptedInput(tokenAddress, caller.address).add64(amount).encrypt();

    const tx = await token.connect(caller).mint(taskArguments.to, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Query the confidential balance of an account and user-decrypt it.
 *
 * Example:
 *   - npx hardhat --network localhost erc7984:balance --account 0x...
 */
task("erc7984:balance", "Queries and decrypts the confidential balance of an account")
  .addOptionalParam("token", "Optionally specify the token address")
  .addOptionalParam("account", "Account to query (defaults to caller)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const tokenAddress = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.token);
    const signers = await ethers.getSigners();
    const caller = signers[0];
    const account = taskArguments.account || caller.address;
    const decrypter = signers.find((s) => s.address.toLowerCase() === account.toLowerCase());

    console.log(`ExampleERC7984Token: ${tokenAddress}`);
    console.log(`Querying balance for: ${account}`);

    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddress);
    const encryptedBalance = await token.confidentialBalanceOf(account);

    if (encryptedBalance === ethers.ZeroHash) {
      console.log(`Encrypted balance: ${encryptedBalance}`);
      console.log("Clear balance    : 0 (no balance)");
      return;
    }

    if (!decrypter) {
      console.log(`Encrypted balance: ${encryptedBalance}`);
      console.log(
        `Clear balance    : <cannot decrypt without the private key for ${account}; configure MNEMONIC/PRIVATE_KEY for this address>`,
      );
      return;
    }

    console.log(`Decrypting as    : ${decrypter.address}`);
    // The relayer validates `startTimestamp` against its own wall-clock time. To avoid occasional
    // "Timestamp must not be in the future" errors due to small clock skews, we backdate it.
    const validity = {
      startTimestamp: Math.floor(Date.now() / 1000) - 300,
      durationDays: 7,
    };
    const clearBalance = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBalance, tokenAddress, decrypter, {
      validity,
    });

    console.log(`Encrypted balance: ${encryptedBalance}`);
    console.log(`Clear balance    : ${clearBalance}`);
  });

/**
 * Transfer confidential tokens to a recipient.
 *
 * Example:
 *   - npx hardhat --network localhost erc7984:transfer --to 0x... --amount 50
 */
task("erc7984:transfer", "Transfers confidential tokens to the specified address")
  .addOptionalParam("token", "Optionally specify the token address")
  .addParam("to", "Recipient address")
  .addParam("amount", "Amount to transfer (clear value)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(taskArguments.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const tokenAddress = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.token);
    const [caller] = await ethers.getSigners();

    console.log(`ExampleERC7984Token: ${tokenAddress}`);
    console.log(`Transferring ${amount} tokens to ${taskArguments.to}...`);

    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddress);

    const encryptedInput = await fhevm.createEncryptedInput(tokenAddress, caller.address).add64(amount).encrypt();

    const tx = await token
      .connect(caller)
      [
        "confidentialTransfer(address,bytes32,bytes)"
      ](taskArguments.to, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Set an operator for the caller's tokens.
 *
 * Example:
 *   - npx hardhat --network localhost erc7984:set-operator --operator 0x... --until 1893456000
 */
task("erc7984:set-operator", "Sets an operator for the caller's tokens")
  .addOptionalParam("token", "Optionally specify the token address")
  .addParam("operator", "Operator address")
  .addParam("until", "Authorization expiration timestamp (unix seconds)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const until = Number.parseInt(taskArguments.until, 10);
    if (!Number.isInteger(until) || until < 0) {
      throw new Error("Argument --until must be a non-negative integer");
    }

    const tokenAddress = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.token);
    const [caller] = await ethers.getSigners();

    console.log(`ExampleERC7984Token: ${tokenAddress}`);
    console.log(`Setting operator ${taskArguments.operator} until ${until}...`);

    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddress);

    const tx = await token.connect(caller).setOperator(taskArguments.operator, until);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });
