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

async function resolveUnderlyingDecimals(hre: HardhatRuntimeEnvironment, tokenAddress: string): Promise<number> {
  const token = await hre.ethers.getContractAt("ExampleERC20Token", tokenAddress);
  const decimals: bigint = await token.decimals();
  return Number(decimals);
}

/**
 * Print deployed contract addresses.
 *
 * Example:
 *   - npx hardhat --network localhost wrapper:address
 */
task("wrapper:address", "Prints the ERC20ToERC7984Wrapper and underlying token addresses")
  .addOptionalParam("wrapper", "Optionally specify the wrapper address")
  .addOptionalParam("token", "Optionally specify the underlying ERC20 token address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const wrapperAddress = await resolveDeploymentAddress(hre, "ERC20ToERC7984Wrapper", taskArguments.wrapper);
    const tokenAddress = await resolveDeploymentAddress(hre, "ExampleERC20Token", taskArguments.token);

    console.log("ERC20ToERC7984Wrapper address is " + wrapperAddress);
    console.log("ExampleERC20Token address is " + tokenAddress);
  });

/**
 * Wrap ERC20 into the confidential wrapper token.
 *
 * Example:
 *   - npx hardhat --network localhost wrapper:wrap --amount 10
 */
task("wrapper:wrap", "Deposits ERC20 and mints confidential ERC7984 balance")
  .addOptionalParam("wrapper", "Optionally specify the wrapper address")
  .addOptionalParam("token", "Optionally specify the underlying ERC20 token address")
  .addOptionalParam("to", "Recipient of wrapped tokens (defaults to caller)")
  .addParam("amount", "Amount to wrap in whole tokens (e.g. 10, 0.5)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const wrapperAddress = await resolveDeploymentAddress(hre, "ERC20ToERC7984Wrapper", taskArguments.wrapper);
    const tokenAddress = await resolveDeploymentAddress(hre, "ExampleERC20Token", taskArguments.token);
    const [caller] = await ethers.getSigners();
    const to = taskArguments.to || caller.address;

    const decimals = await resolveUnderlyingDecimals(hre, tokenAddress);
    const underlyingAmount = ethers.parseUnits(taskArguments.amount, decimals);

    console.log(`ExampleERC20Token: ${tokenAddress}`);
    console.log(`ERC20ToERC7984Wrapper: ${wrapperAddress}`);
    console.log(`Wrapping ${taskArguments.amount} tokens (${underlyingAmount} base units) to ${to}...`);

    await fhevm.initializeCLIApi();

    const token = await ethers.getContractAt("ExampleERC20Token", tokenAddress);
    const allowance: bigint = await token.allowance(caller.address, wrapperAddress);
    if (allowance < underlyingAmount) {
      const approveTx = await token.connect(caller).approve(wrapperAddress, underlyingAmount);
      console.log(`Approve tx:${approveTx.hash}...`);
      await approveTx.wait();
    }

    const wrapper = await ethers.getContractAt("ERC20ToERC7984Wrapper", wrapperAddress);
    const tx = await wrapper.connect(caller).wrapTo(to, underlyingAmount);
    console.log(`Wrap tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Request an unwrap: burn confidential balance and start the public decryption flow.
 *
 * Example:
 *   - npx hardhat --network localhost wrapper:request-unwrap --amount 4
 */
task("wrapper:request-unwrap", "Burns confidential balance and emits an UnwrapRequested event (step 1)")
  .addOptionalParam("wrapper", "Optionally specify the wrapper address")
  .addOptionalParam("token", "Optionally specify the underlying ERC20 token address")
  .addParam("amount", "Underlying amount to unwrap in whole tokens (e.g. 4, 0.5)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const wrapperAddress = await resolveDeploymentAddress(hre, "ERC20ToERC7984Wrapper", taskArguments.wrapper);
    const tokenAddress = await resolveDeploymentAddress(hre, "ExampleERC20Token", taskArguments.token);
    const [caller] = await ethers.getSigners();

    const decimals = await resolveUnderlyingDecimals(hre, tokenAddress);
    const underlyingAmount = ethers.parseUnits(taskArguments.amount, decimals);

    const wrapper = await ethers.getContractAt("ERC20ToERC7984Wrapper", wrapperAddress);
    const rate: bigint = await wrapper.rate();

    if (underlyingAmount % rate !== 0n) {
      throw new Error(`Amount is not a multiple of rate=${rate.toString()} base units`);
    }
    const wrappedAmount = underlyingAmount / rate;
    if (wrappedAmount > (1n << 64n) - 1n) {
      throw new Error("Wrapped amount does not fit into uint64");
    }

    console.log(`ERC20ToERC7984Wrapper: ${wrapperAddress}`);
    console.log(`Requesting unwrap of ${taskArguments.amount} tokens -> wrappedAmount=${wrappedAmount}...`);

    if (wrappedAmount > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error("Wrapped amount is too large for this CLI task (uint64 but not a safe JS number)");
    }

    const encryptedInput = await fhevm
      .createEncryptedInput(wrapperAddress, caller.address)
      .add64(Number(wrappedAmount))
      .encrypt();

    const tx = await wrapper.connect(caller).requestUnwrap(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Request tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);

    const events = await wrapper.queryFilter(
      wrapper.filters.UnwrapRequested(),
      receipt?.blockNumber,
      receipt?.blockNumber,
    );
    if (events.length > 0) {
      const unwrapId = events[0].args?.unwrapId;
      console.log(`UnwrapRequested event emitted with unwrapId: ${unwrapId}`);
      console.log(
        `\nNext step: wait for decryption proof then run wrapper:finalize-unwrap --unwrap-id ${unwrapId} ...`,
      );
    }
  });

/**
 * Finalize an unwrap: provide the decryption proof to release ERC20.
 *
 * Example:
 *   - npx hardhat --network localhost wrapper:finalize-unwrap --unwrap-id 1 --clear-wrapped-amount 4000000 --proof 0x...
 */
task("wrapper:finalize-unwrap", "Finalizes unwrap with decryption proof (step 2)")
  .addOptionalParam("wrapper", "Optionally specify the wrapper address")
  .addParam("unwrapId", "The unwrap ID from UnwrapRequested event")
  .addParam("clearWrappedAmount", "The decrypted clear wrapped amount (uint64, wrapper token units)")
  .addParam("proof", "The decryption proof from KMS")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const unwrapId = Number.parseInt(taskArguments.unwrapId, 10);
    const clearWrappedAmount = BigInt(taskArguments.clearWrappedAmount);

    const wrapperAddress = await resolveDeploymentAddress(hre, "ERC20ToERC7984Wrapper", taskArguments.wrapper);
    const [caller] = await ethers.getSigners();

    console.log(`ERC20ToERC7984Wrapper: ${wrapperAddress}`);
    console.log(`Finalizing unwrap ${unwrapId} with clearWrappedAmount=${clearWrappedAmount}...`);

    const wrapper = await ethers.getContractAt("ERC20ToERC7984Wrapper", wrapperAddress);
    const abiEncodedClear = ethers.AbiCoder.defaultAbiCoder().encode(["uint64"], [clearWrappedAmount]);

    const tx = await wrapper.connect(caller).finalizeUnwrap(unwrapId, abiEncodedClear, taskArguments.proof);
    console.log(`Finalize tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Query underlying ERC20 balance.
 *
 * Example:
 *   - npx hardhat --network localhost wrapper:erc20-balance --account 0x...
 */
task("wrapper:erc20-balance", "Queries the underlying ERC20 balance of an account")
  .addOptionalParam("wrapper", "Optionally specify the wrapper address")
  .addOptionalParam("token", "Optionally specify the underlying token address")
  .addOptionalParam("account", "Account to query (defaults to caller)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const wrapperAddress = await resolveDeploymentAddress(hre, "ERC20ToERC7984Wrapper", taskArguments.wrapper);
    const tokenAddress = await resolveDeploymentAddress(hre, "ExampleERC20Token", taskArguments.token);
    const [caller] = await ethers.getSigners();
    const account = taskArguments.account || caller.address;

    console.log(`ERC20ToERC7984Wrapper: ${wrapperAddress}`);
    console.log(`ExampleERC20Token: ${tokenAddress}`);
    console.log(`Querying ERC20 balance for: ${account}`);

    const token = await ethers.getContractAt("ExampleERC20Token", tokenAddress);
    const balance = await token.balanceOf(account);

    console.log(`ERC20 balance: ${balance}`);
  });

/**
 * Query ERC7984 confidential balance (wrapper token) and decrypt it.
 *
 * Example:
 *   - npx hardhat --network localhost wrapper:erc7984-balance --account 0x...
 */
task("wrapper:erc7984-balance", "Queries and decrypts the confidential wrapper balance of an account")
  .addOptionalParam("wrapper", "Optionally specify the wrapper address")
  .addOptionalParam("account", "Account to query (defaults to caller)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const wrapperAddress = await resolveDeploymentAddress(hre, "ERC20ToERC7984Wrapper", taskArguments.wrapper);
    const [caller] = await ethers.getSigners();
    const account = taskArguments.account || caller.address;

    console.log(`ERC20ToERC7984Wrapper: ${wrapperAddress}`);
    console.log(`Querying ERC7984 balance for: ${account}`);

    const wrapper = await ethers.getContractAt("ERC20ToERC7984Wrapper", wrapperAddress);
    const encryptedBalance = await wrapper.confidentialBalanceOf(account);

    if (encryptedBalance === ethers.ZeroHash) {
      console.log(`Encrypted balance: ${encryptedBalance}`);
      console.log("Clear balance    : 0 (no balance)");
      return;
    }

    const clearBalance = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBalance, wrapperAddress, caller);

    console.log(`Encrypted balance: ${encryptedBalance}`);
    console.log(`Clear balance    : ${clearBalance}`);
  });

/**
 * Query pending unwrap status.
 *
 * Example:
 *   - npx hardhat --network localhost wrapper:pending-unwrap --unwrap-id 1
 */
task("wrapper:pending-unwrap", "Queries pending unwrap status")
  .addOptionalParam("wrapper", "Optionally specify the wrapper address")
  .addParam("unwrapId", "The unwrap ID to query")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const unwrapId = Number.parseInt(taskArguments.unwrapId, 10);

    const wrapperAddress = await resolveDeploymentAddress(hre, "ERC20ToERC7984Wrapper", taskArguments.wrapper);

    console.log(`ERC20ToERC7984Wrapper: ${wrapperAddress}`);
    console.log(`Querying pending unwrap ${unwrapId}...`);

    const wrapper = await ethers.getContractAt("ERC20ToERC7984Wrapper", wrapperAddress);
    const [user, encryptedAmount, finalized] = await wrapper.pendingUnwrap(unwrapId);

    console.log(`User           : ${user}`);
    console.log(`EncryptedAmount: ${encryptedAmount}`);
    console.log(`Finalized      : ${finalized}`);
  });
