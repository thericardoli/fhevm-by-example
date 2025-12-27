/**
 * @chapter basic
 * @slug fhe-select
 * @title FHE Select (Encrypted If-Then-Else)
 * @description Encrypted conditionals using FHE.select — branching without revealing the condition.
 * @tags basic,operations,conditionals
 * @learn How to compare ciphertexts with FHE.ge and keep the result encrypted (ebool)
 * @learn How FHE.select enables encrypted branching without revealing the chosen branch
 * @learn How to validate correctness by decrypting the output handle in tests
 * @prereq Read FHE Counter first (input proofs + permissions)
 * @related basic/fhe-counter.md
 * @related basic/fhe-add.md
 */
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import { FHEIfThenElse, FHEIfThenElse__factory } from "../types";

type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
};

async function deployFixture() {
  // Contracts are deployed using the first signer/account by default
  const factory = (await ethers.getContractFactory("FHEIfThenElse")) as FHEIfThenElse__factory;
  const fheIfThenElse = (await factory.deploy()) as FHEIfThenElse;
  const fheIfThenElse_address = await fheIfThenElse.getAddress();

  return { fheIfThenElse, fheIfThenElse_address };
}

/**
 * @pitfall id=no-short-circuit
 * @title No short-circuit evaluation
 * @symptom Gas usage or runtime seems higher than a normal if/else
 * @cause FHE.select evaluates both branches, then selects, to avoid leaking the condition via timing
 * @fix Design branches to be similarly “work-like”; avoid huge asymmetric computations
 */
/**
 * @pitfall id=missing-allow-on-result
 * @title Missing allow on result
 * @symptom computeMax() succeeds, but caller cannot decrypt result()
 * @cause The caller was not granted FHE.allow(resultHandle, msg.sender)
 * @fix Call FHE.allow(resultHandle, msg.sender) for the user that needs to decrypt
 */
describe("FHEIfThenElse", function () {
  let contract: FHEIfThenElse;
  let contractAddress: string;
  let signers: Signers;
  let bob: HardhatEthersSigner;

  before(async function () {
    // Check whether the tests are running against an FHEVM mock environment
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { owner: ethSigners[0], alice: ethSigners[1] };
    bob = ethSigners[2];
  });

  beforeEach(async function () {
    // Deploy a new contract each time we run a new test
    const deployment = await deployFixture();
    contractAddress = deployment.fheIfThenElse_address;
    contract = deployment.fheIfThenElse;
  });

  // DOCGEN_COMMAND: group=quickstart step=1
  // npm install
  // DOCGEN_COMMAND: group=quickstart step=2
  // npm run create-example fhe-select
  // DOCGEN_COMMAND: group=quickstart step=3
  // cd output/fhevm-example-fhe-select
  // DOCGEN_COMMAND: group=quickstart step=4
  // npm install
  // DOCGEN_COMMAND: group=quickstart step=5
  // npm run compile
  // DOCGEN_COMMAND: group=quickstart step=6
  // npm run test

  it("a >= b ? a : b should succeed", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    let tx;

    // Let's compute `a >= b ? a : b`
    const a = 80;
    const b = 123;

    // Alice encrypts and sets `a` as 80
    const inputA = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(a).encrypt();
    tx = await contract.connect(signers.alice).setA(inputA.handles[0], inputA.inputProof);
    await tx.wait();

    // Alice encrypts and sets `b` as 203
    const inputB = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(b).encrypt();
    tx = await contract.connect(signers.alice).setB(inputB.handles[0], inputB.inputProof);
    await tx.wait();

    // Why Bob has FHE permissions to execute the operation in this case ?
    // See `computeAPlusB()` in `FHEAdd.sol` for a detailed answer
    tx = await contract.connect(bob).computeMax();
    await tx.wait();

    const encryptedMax = await contract.result();

    const clearMax = await fhevm.userDecryptEuint(
      FhevmType.euint8, // Specify the encrypted type
      encryptedMax,
      contractAddress, // The contract address
      bob, // The user wallet
    );

    expect(clearMax).to.equal(a >= b ? a : b);
  });

  it("setA should revert when sender does not match input proof", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    const inputA = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(80).encrypt();

    await expect(contract.connect(bob).setA(inputA.handles[0], inputA.inputProof)).to.be.reverted;
  });
});
