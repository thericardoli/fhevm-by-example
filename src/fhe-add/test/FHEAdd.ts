import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import { FHEAdd, FHEAdd__factory } from "../types";

type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
};

async function deployFixture() {
  // Contracts are deployed using the first signer/account by default
  const factory = (await ethers.getContractFactory("FHEAdd")) as FHEAdd__factory;
  const fheAdd = (await factory.deploy()) as FHEAdd;
  const fheAdd_address = await fheAdd.getAddress();

  return { fheAdd, fheAdd_address };
}

/**
 * @section Permissions & FHE operation flow
 * @dev This test suite demonstrates:
 *      1. Input import via setA/setB (each requires allowThis for contract to retain permission)
 *      2. FHE computation via computeAPlusB (contract executes, caller gets result permission)
 *      3. User decryption to verify correctness (caller must have been granted allow)
 */
describe("FHEAdd", function () {
  let contract: FHEAdd;
  let contractAddress: string;
  let signers: Signers;
  let bob: HardhatEthersSigner;

  before(async function () {
    /**
     * @dev This test suite requires the FHEVM mock environment.
     *      For real network testing, use Hardhat tasks instead (see tasks/ folder).
     */
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { owner: ethSigners[0], alice: ethSigners[1] };
    bob = ethSigners[2];
  });

  beforeEach(async function () {
    // Deploy a fresh contract for each test to ensure isolated state
    const deployment = await deployFixture();
    contractAddress = deployment.fheAdd_address;
    contract = deployment.fheAdd;
  });

  // DOCGEN_COMMAND: group=quickstart step=1
  // npm install
  // DOCGEN_COMMAND: group=quickstart step=2
  // npm run create-example fhe-add
  // DOCGEN_COMMAND: group=quickstart step=3
  // cd output/fhevm-example-fhe-add
  // DOCGEN_COMMAND: group=quickstart step=4
  // npm install
  // DOCGEN_COMMAND: group=quickstart step=5
  // npm run compile
  // DOCGEN_COMMAND: group=quickstart step=6
  // npm run test

  /**
   * @section Happy path: encrypted addition with correct permissions
   * @dev Demonstrates the complete flow:
   *      1. Alice encrypts and sets both operands (bound to contract + Alice's address)
   *      2. Bob calls computeAPlusB (contract executes FHE.add; Bob gets permission on result)
   *      3. Bob decrypts the result using user decryption
   *
   *      Key insight: Bob can compute and decrypt the result even though he never had
   *      permission on the input handles (_a, _b). Only the contract needs input permissions.
   */
  it("a + b should succeed", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    let tx;

    // Test values: 80 + 123 = 203
    const a = 80;
    const b = 123;

    /**
     * @dev Alice creates encrypted inputs bound to (contractAddress, alice.address).
     *      The inputProof ensures the ciphertext is valid for this specific (contract, user) pair.
     *      If a different signer tries to submit this proof, FHE.fromExternal will revert.
     */
    const inputA = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(a).encrypt();
    tx = await contract.connect(signers.alice).setA(inputA.handles[0], inputA.inputProof);
    await tx.wait();

    const inputB = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(b).encrypt();
    tx = await contract.connect(signers.alice).setB(inputB.handles[0], inputB.inputProof);
    await tx.wait();

    /**
     * @dev Bob calls computeAPlusB even though he has no permission on _a or _b.
     *      This works because the CONTRACT (not Bob) executes FHE.add.
     *      The contract has allowThis permission on both _a and _b from setA/setB.
     *      Bob receives allow permission on the result (_a_plus_b).
     */
    tx = await contract.connect(bob).computeAPlusB();
    await tx.wait();

    // Retrieve the encrypted result handle (this is NOT the plaintext)
    const encryptedAplusB = await contract.result();

    /**
     * @dev User decryption: Bob decrypts the result off-chain.
     *      This requires Bob to have been granted allow(_a_plus_b, bob) in computeAPlusB.
     *      Without that permission, userDecryptEuint would fail.
     */
    const clearAplusB = await fhevm.userDecryptEuint(FhevmType.euint8, encryptedAplusB, contractAddress, bob);

    expect(clearAplusB).to.equal(a + b);
  });

  it("setA should revert when sender does not match input proof", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    const inputA = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(80).encrypt();

    await expect(contract.connect(bob).setA(inputA.handles[0], inputA.inputProof)).to.be.reverted;
  });
});
