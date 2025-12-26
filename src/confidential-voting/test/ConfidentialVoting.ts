/**
 * @title Confidential Voting
 * @chapter confidential-voting
 * @category Applications
 * @repo confidential-voting
 * @order 60
 * @description One-address-one-vote yes/no voting where per-user votes stay private but the final tally can be publicly revealed and verified.
 *
 * @doc Key Idea
 * Votes are encrypted inputs; the contract only maintains encrypted tallies. After close, tallies become publicly decryptable and anyone can
 * produce a (clear values + proof) pair which the contract verifies on-chain.
 */
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { ethers as EthersT } from "ethers";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import { ConfidentialVoting, ConfidentialVoting__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture(durationSeconds: number = 60) {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const latest = await ethers.provider.getBlock("latest");
  const start = BigInt(latest?.timestamp ?? Math.floor(Date.now() / 1000));
  const end = start + BigInt(durationSeconds);

  const factory = (await ethers.getContractFactory("ConfidentialVoting")) as ConfidentialVoting__factory;
  const voting = (await factory.connect(deployer).deploy(start, end)) as ConfidentialVoting;
  const votingAddress = await voting.getAddress();

  return {
    signers: { deployer, alice, bob } satisfies Signers,
    voting,
    votingAddress,
    start: Number(start),
    end: Number(end),
  };
}

async function voteYesNo(voting: ConfidentialVoting, votingAddress: string, voter: HardhatEthersSigner, yes: boolean) {
  const enc = await hre.fhevm.createEncryptedInput(votingAddress, voter.address).addBool(yes).encrypt();
  await (await voting.connect(voter).vote(1, enc.handles[0], enc.inputProof)).wait();
}

describe("ConfidentialVoting", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error("This hardhat test suite cannot run on Sepolia Testnet");
    }
  });

  it("tallies encrypted votes and verifies a public decryption proof on-chain", async function () {
    const { signers, voting, votingAddress, end } = await deployFixture(3600);

    await (await voting.connect(signers.alice).register()).wait();
    await (await voting.connect(signers.bob).register()).wait();

    await voteYesNo(voting, votingAddress, signers.alice, true);
    await voteYesNo(voting, votingAddress, signers.bob, false);

    expect(await voting.proposalExists(1)).to.eq(true);
    expect(await voting.isClosed(1)).to.eq(false);
    expect((await voting.result(1))[2]).to.eq(false);

    await time.increaseTo(end + 1);
    await (await voting.close(1)).wait();
    expect(await voting.isClosed(1)).to.eq(true);

    const [yesCountEnc, noCountEnc] = await voting.encryptedTallies(1);
    const results = await hre.fhevm.publicDecrypt([yesCountEnc, noCountEnc]);

    await (await voting.recordAndVerifyResult(1, results.abiEncodedClearValues, results.decryptionProof)).wait();

    const [yes, no, recorded] = await voting.result(1);
    expect(recorded).to.eq(true);
    expect(yes).to.eq(1);
    expect(no).to.eq(1);
  });

  it("reverts on invalid voting window config", async function () {
    const factory = (await ethers.getContractFactory("ConfidentialVoting")) as ConfidentialVoting__factory;
    const latest = await ethers.provider.getBlock("latest");
    const start = BigInt(latest?.timestamp ?? Math.floor(Date.now() / 1000));
    await expect(factory.deploy(start, start)).to.be.revertedWithCustomError(factory, "InvalidVotingConfig");
  });

  it("tracks voter registration and rejects double registration", async function () {
    const { signers, voting, start, end } = await deployFixture(3600);
    expect(await voting.start()).to.eq(BigInt(start));
    expect(await voting.end()).to.eq(BigInt(end));
    expect(await voting.registeredCount()).to.eq(0);
    expect(await voting.isRegistered(signers.alice.address)).to.eq(false);

    await (await voting.connect(signers.alice).register()).wait();
    expect(await voting.registeredCount()).to.eq(1);
    expect(await voting.isRegistered(signers.alice.address)).to.eq(true);

    await expect(voting.connect(signers.alice).register()).to.be.revertedWithCustomError(voting, "AlreadyRegistered");
  });

  it("reverts on voting without registration", async function () {
    const { signers, voting, votingAddress } = await deployFixture(3600);
    await expect(voteYesNo(voting, votingAddress, signers.alice, true)).to.be.revertedWithCustomError(
      voting,
      "NotRegistered",
    );
  });

  it("reverts on voting outside the voting window (VotingNotOpen)", async function () {
    const { signers, voting, votingAddress, end } = await deployFixture(30);

    await (await voting.connect(signers.alice).register()).wait();
    await time.increaseTo(end + 1);
    await expect(voteYesNo(voting, votingAddress, signers.alice, true)).to.be.revertedWithCustomError(
      voting,
      "VotingNotOpen",
    );
  });

  it("reverts on double voting", async function () {
    const { signers, voting, votingAddress } = await deployFixture(3600);

    await (await voting.connect(signers.alice).register()).wait();

    await voteYesNo(voting, votingAddress, signers.alice, true);
    await expect(voteYesNo(voting, votingAddress, signers.alice, false)).to.be.revertedWithCustomError(
      voting,
      "AlreadyVoted",
    );
  });

  it("reverts on closing before end time and on closing unknown proposal", async function () {
    const { voting } = await deployFixture(3600);
    await expect(voting.close(1)).to.be.revertedWithCustomError(voting, "VotingNotClosed");

    const { voting: voting2, end } = await deployFixture(30);
    await time.increaseTo(end + 1);
    await expect(voting2.close(1)).to.be.revertedWithCustomError(voting2, "ProposalNotFound");
  });

  it("reverts on reading tallies for an unknown proposal", async function () {
    const { voting } = await deployFixture(3600);
    await expect(voting.encryptedTallies(1)).to.be.revertedWithCustomError(voting, "ProposalNotFound");
  });

  it("reverts when recording result before close, and when recording twice", async function () {
    const { signers, voting, votingAddress, end } = await deployFixture(3600);

    await (await voting.connect(signers.alice).register()).wait();
    await voteYesNo(voting, votingAddress, signers.alice, true);

    await expect(voting.recordAndVerifyResult(1, "0x", "0x")).to.be.revertedWithCustomError(voting, "VotingNotClosed");

    await time.increaseTo(end + 1);
    await (await voting.close(1)).wait();

    const [yesCountEnc, noCountEnc] = await voting.encryptedTallies(1);
    const results = await hre.fhevm.publicDecrypt([yesCountEnc, noCountEnc]);

    await (await voting.recordAndVerifyResult(1, results.abiEncodedClearValues, results.decryptionProof)).wait();
    await expect(
      voting.recordAndVerifyResult(1, results.abiEncodedClearValues, results.decryptionProof),
    ).to.be.revertedWithCustomError(voting, "ResultAlreadyRecorded");
  });

  it("reverts when recording results with a forged decryption proof", async function () {
    const { signers, voting, votingAddress, end } = await deployFixture(3600);

    await (await voting.connect(signers.alice).register()).wait();
    await voteYesNo(voting, votingAddress, signers.alice, true);

    await time.increaseTo(end + 1);
    await (await voting.close(1)).wait();

    const [yesCountEnc, noCountEnc] = await voting.encryptedTallies(1);
    const results = await hre.fhevm.publicDecrypt([yesCountEnc, noCountEnc]);

    await expect(
      voting.recordAndVerifyResult(1, results.abiEncodedClearValues, results.decryptionProof + "dead"),
    ).to.be.revertedWithCustomError(
      { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
      "KMSInvalidSigner",
    );
  });
});
