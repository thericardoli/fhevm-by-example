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

task("confidential-voting:address", "Prints the ConfidentialVoting deployment address")
  .addOptionalParam("voting", "Optionally specify the ConfidentialVoting address")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const voting = await resolveAddress(hre, "ConfidentialVoting", args.voting);
    console.log(`ConfidentialVoting : ${voting}`);
  });

task("confidential-voting:signers", "Prints signer addresses (by index)")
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

task("confidential-voting:register", "Registers the caller as an eligible voter")
  .addOptionalParam("voting", "Optionally specify the ConfidentialVoting address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const votingAddr = await resolveAddress(hre, "ConfidentialVoting", args.voting);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const voting = await hre.ethers.getContractAt("ConfidentialVoting", votingAddr);
    const tx = await voting.connect(caller).register();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-voting:vote", "Casts an encrypted yes/no vote on a proposal")
  .addOptionalParam("voting", "Optionally specify the ConfidentialVoting address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .addParam("proposalid", "Clear proposal id (uint32)")
  .addParam("yes", "Vote yes? (true|false)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const votingAddr = await resolveAddress(hre, "ConfidentialVoting", args.voting);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));

    const proposalId = Number.parseInt(args.proposalid as string, 10);
    if (!Number.isInteger(proposalId) || proposalId < 0 || proposalId > 0xffffffff) {
      throw new Error("Argument --proposalid must be a uint32");
    }

    const yesRaw = args.yes as string;
    if (typeof yesRaw !== "string") throw new Error("Argument --yes must be a string");
    const yes = yesRaw.toLowerCase() === "true" ? true : yesRaw.toLowerCase() === "false" ? false : undefined;
    if (yes === undefined) throw new Error("Argument --yes must be true or false");

    await hre.fhevm.initializeCLIApi();

    const voting = await hre.ethers.getContractAt("ConfidentialVoting", votingAddr);

    const net = await hre.ethers.provider.getNetwork();
    if (net.chainId === 31337n) {
      const start: bigint = await voting.start();
      const latest = await hre.ethers.provider.getBlock("latest");
      const now = BigInt(latest?.timestamp ?? 0);
      if (now < start) {
        await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(start + 1n)]);
        await hre.ethers.provider.send("evm_mine", []);
      }
    }

    const enc = await hre.fhevm.createEncryptedInput(votingAddr, caller.address).addBool(yes).encrypt();
    const tx = await voting.connect(caller).vote(proposalId, enc.handles[0], enc.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-voting:close", "Closes a proposal after the voting window and makes tallies publicly decryptable")
  .addOptionalParam("voting", "Optionally specify the ConfidentialVoting address")
  .addParam("proposalid", "Clear proposal id (uint32)")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const votingAddr = await resolveAddress(hre, "ConfidentialVoting", args.voting);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const voting = await hre.ethers.getContractAt("ConfidentialVoting", votingAddr);

    const proposalId = Number.parseInt(args.proposalid as string, 10);
    if (!Number.isInteger(proposalId) || proposalId < 0 || proposalId > 0xffffffff) {
      throw new Error("Argument --proposalid must be a uint32");
    }

    const net = await hre.ethers.provider.getNetwork();
    if (net.chainId === 31337n) {
      const end: bigint = await voting.end();
      const latest = await hre.ethers.provider.getBlock("latest");
      const now = BigInt(latest?.timestamp ?? 0);
      if (now < end) {
        await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(end + 1n)]);
        await hre.ethers.provider.send("evm_mine", []);
      }
    }

    const tx = await voting.connect(caller).close(proposalId);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-voting:reveal-result", "Public-decrypts (yes,no) tallies and prints proof payload")
  .addOptionalParam("voting", "Optionally specify the ConfidentialVoting address")
  .addParam("proposalid", "Clear proposal id (uint32)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const votingAddr = await resolveAddress(hre, "ConfidentialVoting", args.voting);
    const voting = await hre.ethers.getContractAt("ConfidentialVoting", votingAddr);

    const proposalId = Number.parseInt(args.proposalid as string, 10);
    if (!Number.isInteger(proposalId) || proposalId < 0 || proposalId > 0xffffffff) {
      throw new Error("Argument --proposalid must be a uint32");
    }

    await hre.fhevm.initializeCLIApi();

    const [yesCountEnc, noCountEnc] = await voting.encryptedTallies(proposalId);
    const results = await hre.fhevm.publicDecrypt([yesCountEnc, noCountEnc]);

    const decoded = EthersT.AbiCoder.defaultAbiCoder().decode(["uint32", "uint32"], results.abiEncodedClearValues) as [
      bigint,
      bigint,
    ];

    console.log(`Encrypted yesCount handle: ${yesCountEnc}`);
    console.log(`Encrypted noCount handle : ${noCountEnc}`);
    console.log(`Clear yesCount           : ${decoded[0].toString()}`);
    console.log(`Clear noCount            : ${decoded[1].toString()}`);
    console.log(`abiEncodedClearValues    : ${results.abiEncodedClearValues}`);
    console.log(`decryptionProof          : ${results.decryptionProof}`);
  });

task("confidential-voting:record-result", "Records clear results on-chain by verifying a public decrypt proof")
  .addOptionalParam("voting", "Optionally specify the ConfidentialVoting address")
  .addParam("proposalid", "Clear proposal id (uint32)")
  .addParam("abi", "abiEncodedClearValues from task:reveal-result")
  .addParam("proof", "decryptionProof from task:reveal-result")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const votingAddr = await resolveAddress(hre, "ConfidentialVoting", args.voting);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const voting = await hre.ethers.getContractAt("ConfidentialVoting", votingAddr);

    const proposalId = Number.parseInt(args.proposalid as string, 10);
    if (!Number.isInteger(proposalId) || proposalId < 0 || proposalId > 0xffffffff) {
      throw new Error("Argument --proposalid must be a uint32");
    }

    const tx = await voting.connect(caller).recordAndVerifyResult(proposalId, args.abi as string, args.proof as string);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-voting:result", "Prints the recorded clear result (if any)")
  .addOptionalParam("voting", "Optionally specify the ConfidentialVoting address")
  .addParam("proposalid", "Clear proposal id (uint32)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const votingAddr = await resolveAddress(hre, "ConfidentialVoting", args.voting);
    const voting = await hre.ethers.getContractAt("ConfidentialVoting", votingAddr);

    const proposalId = Number.parseInt(args.proposalid as string, 10);
    if (!Number.isInteger(proposalId) || proposalId < 0 || proposalId > 0xffffffff) {
      throw new Error("Argument --proposalid must be a uint32");
    }

    const [yes, no, recorded] = await voting.result(proposalId);
    console.log(`proposalId : ${proposalId}`);
    console.log(`recorded   : ${recorded}`);
    console.log(`yesCount   : ${yes}`);
    console.log(`noCount    : ${no}`);
  });
