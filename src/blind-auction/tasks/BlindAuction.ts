import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import { ethers as EthersT } from "ethers";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

async function resolveAddress(hre: HardhatRuntimeEnvironment, name: string, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get(name);
  return deployment.address;
}

function parseSignerIndex(value: unknown): number {
  if (value === undefined) return 0;
  if (typeof value !== "string") throw new Error("Argument --signer must be a string");
  const idx = Number.parseInt(value, 10);
  if (!Number.isInteger(idx) || idx < 0) throw new Error("Argument --signer must be a non-negative integer");
  return idx;
}

async function resolveSigner(hre: HardhatRuntimeEnvironment, idx: number) {
  const signers = await hre.ethers.getSigners();
  if (idx >= signers.length) {
    throw new Error(`Signer index ${idx} is out of range (have ${signers.length} signers)`);
  }
  return signers[idx];
}

task("blind-auction:addresses", "Prints the BlindAuction example addresses")
  .addOptionalParam("token", "Optionally specify the ExampleERC7984Token address")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const token = await resolveAddress(hre, "ExampleERC7984Token", args.token);
    const auction = await resolveAddress(hre, "ConfidentialBlindAuction", args.auction);
    console.log(`ExampleERC7984Token      : ${token}`);
    console.log(`ConfidentialBlindAuction : ${auction}`);
  });

task("blind-auction:signers", "Prints signer addresses (by index)")
  .addOptionalParam("count", "How many signers to print (default: 5)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const countRaw = args.count ?? "5";
    if (typeof countRaw !== "string") throw new Error("Argument --count must be a string");
    const count = Number.parseInt(countRaw, 10);
    if (!Number.isInteger(count) || count <= 0) throw new Error("Argument --count must be a positive integer");

    const signers = await hre.ethers.getSigners();
    for (let i = 0; i < Math.min(count, signers.length); i++) {
      console.log(`signer[${i}]: ${signers[i].address}`);
    }
  });

task("blind-auction:fund", "Sends ETH to a recipient to pay for gas (Sepolia helper)")
  .addOptionalParam("to", "Recipient address")
  .addOptionalParam("tosigner", "Recipient signer index (alternative to --to)")
  .addOptionalParam("fromsigner", "Sender signer index (default: 0)")
  .addOptionalParam("amount", "Amount in ETH (default: 0.02)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const fromIdx = parseSignerIndex(args.fromsigner);
    const from = await resolveSigner(hre, fromIdx);

    let to = args.to as string | undefined;
    if (!to) {
      const toIdx = parseSignerIndex(args.tosigner);
      const toSigner = await resolveSigner(hre, toIdx);
      to = toSigner.address;
    }

    const amountEthRaw = (args.amount ?? "0.02") as string;
    if (typeof amountEthRaw !== "string") throw new Error("Argument --amount must be a string");
    const value = ethers.parseEther(amountEthRaw);

    const tx = await from.sendTransaction({ to, value });
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("blind-auction:register", "Registers the caller as a bidder")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const auctionAddr = await resolveAddress(hre, "ConfidentialBlindAuction", args.auction);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const auction = await ethers.getContractAt("ConfidentialBlindAuction", auctionAddr);
    const tx = await auction.connect(caller).register();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("blind-auction:mint", "Mints confidential bid tokens to a recipient (deployer-only)")
  .addOptionalParam("token", "Optionally specify the ExampleERC7984Token address")
  .addParam("to", "Recipient address")
  .addParam("amount", "Clear uint64 amount")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    const tokenAddr = args.token ? (args.token as string) : (await deployments.get("ExampleERC7984Token")).address;
    const to = args.to as string;
    const amount = Number.parseInt(args.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) throw new Error("Argument --amount must be a non-negative integer");

    await fhevm.initializeCLIApi();

    const [deployer] = await ethers.getSigners();
    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddr);

    const encryptedInput = await fhevm.createEncryptedInput(tokenAddr, deployer.address).add64(amount).encrypt();
    const tx = await token.connect(deployer).mint(to, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("blind-auction:bid", "Encrypts amount and bids via confidentialTransferAndCall(token -> auction)")
  .addOptionalParam("token", "Optionally specify the ExampleERC7984Token address")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .addParam("amount", "Clear uint64 bid amount")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    const tokenAddr = args.token ? (args.token as string) : (await deployments.get("ExampleERC7984Token")).address;
    const auctionAddr = args.auction
      ? (args.auction as string)
      : (await deployments.get("ConfidentialBlindAuction")).address;

    const amount = Number.parseInt(args.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) throw new Error("Argument --amount must be a non-negative integer");

    await fhevm.initializeCLIApi();

    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddr);

    const encryptedInput = await fhevm.createEncryptedInput(tokenAddr, caller.address).add64(amount).encrypt();
    const tx = await token
      .connect(caller)
      [
        "confidentialTransferAndCall(address,bytes32,bytes,bytes)"
      ](auctionAddr, encryptedInput.handles[0], encryptedInput.inputProof, "0x");
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("blind-auction:close", "Closes the auction (after end time)")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const auctionAddr = await resolveAddress(hre, "ConfidentialBlindAuction", args.auction);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const auction = await ethers.getContractAt("ConfidentialBlindAuction", auctionAddr);

    // Convenience for local development: if we're on a local chain, we can warp time to pass the auction end.
    const net = await ethers.provider.getNetwork();
    if (net.chainId === 31337n) {
      const end: bigint = await auction.end();
      const latest = await ethers.provider.getBlock("latest");
      const now = BigInt(latest?.timestamp ?? 0);
      if (now < end) {
        await ethers.provider.send("evm_setNextBlockTimestamp", [Number(end + 1n)]);
        await ethers.provider.send("evm_mine", []);
      }
    }

    const tx = await auction.connect(caller).close();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("blind-auction:reveal-winner", "Public-decrypts winnerId and prints proof payload")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;
    const auctionAddr = await resolveAddress(hre, "ConfidentialBlindAuction", args.auction);
    const auction = await ethers.getContractAt("ConfidentialBlindAuction", auctionAddr);

    await fhevm.initializeCLIApi();

    const encWinnerId: string = await auction.encryptedWinnerId();
    const results = await fhevm.publicDecrypt([encWinnerId]);

    const decoded = EthersT.AbiCoder.defaultAbiCoder().decode(["uint32"], results.abiEncodedClearValues)[0] as bigint;

    console.log(`Encrypted winnerId handle: ${encWinnerId}`);
    console.log(`Clear winnerId          : ${decoded.toString()}`);
    console.log(`abiEncodedClearValues   : ${results.abiEncodedClearValues}`);
    console.log(`decryptionProof         : ${results.decryptionProof}`);
  });

task("blind-auction:record-winner", "Records winner on-chain by verifying a public decrypt proof")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .addParam("abi", "abiEncodedClearValues from task:reveal-winner")
  .addParam("proof", "decryptionProof from task:reveal-winner")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const auctionAddr = await resolveAddress(hre, "ConfidentialBlindAuction", args.auction);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const auction = await ethers.getContractAt("ConfidentialBlindAuction", auctionAddr);

    const tx = await auction.connect(caller).recordAndVerifyWinner(args.abi as string, args.proof as string);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("blind-auction:winner", "Prints the recorded winner address")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const auctionAddr = await resolveAddress(hre, "ConfidentialBlindAuction", args.auction);
    const auction = await ethers.getContractAt("ConfidentialBlindAuction", auctionAddr);
    console.log(`Winner: ${await auction.winner()}`);
  });

task("blind-auction:claim-proceeds", "Seller claims the encrypted highest bid")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const auctionAddr = await resolveAddress(hre, "ConfidentialBlindAuction", args.auction);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const auction = await ethers.getContractAt("ConfidentialBlindAuction", auctionAddr);
    const tx = await auction.connect(caller).claimProceeds();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("blind-auction:claim-refund", "Bidder claims their refund (losers only)")
  .addOptionalParam("auction", "Optionally specify the ConfidentialBlindAuction address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const auctionAddr = await resolveAddress(hre, "ConfidentialBlindAuction", args.auction);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const auction = await ethers.getContractAt("ConfidentialBlindAuction", auctionAddr);
    const tx = await auction.connect(caller).claimRefund();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("blind-auction:decrypt-balance", "User-decrypts a confidential balance (debug helper)")
  .addOptionalParam("token", "Optionally specify the ExampleERC7984Token address")
  .addOptionalParam("account", "Account address; defaults to caller")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    const tokenAddr = args.token ? (args.token as string) : (await deployments.get("ExampleERC7984Token")).address;
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const account = args.account ? (args.account as string) : caller.address;

    await fhevm.initializeCLIApi();

    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddr);
    const encrypted = await token.confidentialBalanceOf(account);

    const clear = await fhevm.userDecryptEuint(FhevmType.euint64, encrypted, tokenAddr, caller);
    console.log(`Account: ${account}`);
    console.log(`Encrypted balance: ${encrypted}`);
    console.log(`Clear balance    : ${clear}`);
  });
