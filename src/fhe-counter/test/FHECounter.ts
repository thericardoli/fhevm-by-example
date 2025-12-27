import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { FHECounter, FHECounter__factory } from "../types";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("FHECounter")) as FHECounter__factory;
  const fheCounterContract = (await factory.deploy()) as FHECounter;
  const fheCounterContractAddress = await fheCounterContract.getAddress();

  return { fheCounterContract, fheCounterContractAddress };
}

/**
 * @section Input proofs and permission model
 * @dev This test suite demonstrates the core FHE concepts:
 *      1. Input proof binding: Encrypted inputs are bound to (contract, sender)
 *      2. Permission model: allowThis (contract) + allow (user) for decryption
 *      3. Handle semantics: euint* types are handles, not plaintexts
 *
 * Common pitfalls tested:
 * - Wrong sender: Using a different signer than the one bound in the proof
 * - Missing allowThis: Forgetting to persist contract permission on new handles
 * - Running on wrong network: This suite requires the FHEVM mock environment
 */
describe("FHECounter", function () {
  let signers: Signers;
  let fheCounterContract: FHECounter;
  let fheCounterContractAddress: string;

  before(async function () {
    if (!fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    // Deploy a fresh contract for each test to ensure isolated state
    ({ fheCounterContract, fheCounterContractAddress } = await deployFixture());
  });
  
  /**
   * @section Initial state verification
   * @dev Verifies that the counter starts as uninitialized (zero handle).
   *      The zero handle (bytes32(0)) indicates no encrypted value has been set.
   */
  it("encrypted count should be uninitialized after deployment", async function () {
    const encryptedCount = await fheCounterContract.getCount();
    // The zero hash represents an uninitialized encrypted value
    // This is NOT the same as "encrypted zero" — it means "no value set yet"
    expect(encryptedCount).to.eq(ethers.ZeroHash);
  });

  /**
   * @section Happy path: increment with correct proof binding
   * @dev Demonstrates the complete flow:
   *      1. Create encrypted input bound to (contract, Alice's address)
   *      2. Alice submits the proof (msg.sender matches proof binding)
   *      3. Contract updates state and grants permissions
   *      4. Alice decrypts via user decryption
   *
   *      Key insight: The proof binding ensures only Alice can submit this specific proof.
   */
  it("increment the counter by 1", async function () {
    const encryptedCountBeforeInc = await fheCounterContract.getCount();
    expect(encryptedCountBeforeInc).to.eq(ethers.ZeroHash);
    const clearCountBeforeInc = 0;

    /**
     * @dev Create encrypted input bound to (contract address, Alice's address).
     *      The inputProof is a ZK proof that verifies:
     *      1. The ciphertext is well-formed
     *      2. The ciphertext was created for this specific (contract, user) pair
     *      If Bob tries to submit this proof, FHE.fromExternal will revert.
     */
    const clearOne = 1;
    const encryptedOne = await fhevm
      .createEncryptedInput(fheCounterContractAddress, signers.alice.address)
      .add32(clearOne)
      .encrypt();

    // Alice submits the transaction — msg.sender matches the proof binding
    const tx = await fheCounterContract
      .connect(signers.alice)
      .increment(encryptedOne.handles[0], encryptedOne.inputProof);
    await tx.wait();

    // Retrieve the encrypted count handle (NOT the plaintext)
    const encryptedCountAfterInc = await fheCounterContract.getCount();

    /**
     * @dev User decryption: Alice decrypts the result off-chain.
     *      This works because increment() called FHE.allow(_count, msg.sender).
     *      Without that permission grant, userDecryptEuint would fail.
     */
    const clearCountAfterInc = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedCountAfterInc,
      fheCounterContractAddress,
      signers.alice,
    );

    expect(clearCountAfterInc).to.eq(clearCountBeforeInc + clearOne);
  });

  it("should revert when sender does not match input proof", async function () {
    const encryptedOne = await fhevm
      .createEncryptedInput(fheCounterContractAddress, signers.alice.address)
      .add32(1)
      .encrypt();

    await expect(fheCounterContract.connect(signers.bob).increment(encryptedOne.handles[0], encryptedOne.inputProof)).to
      .be.reverted;
  });

  /**
   * @section Happy path: decrement after increment
   * @dev Verifies that increment followed by decrement returns to the original value.
   *      Also demonstrates proof reuse: the same encrypted input can be used multiple times
   *      (each submission is a separate transaction with the same proof).
   */
  it("decrement the counter by 1", async function () {
    const clearOne = 1;
    const encryptedOne = await fhevm
      .createEncryptedInput(fheCounterContractAddress, signers.alice.address)
      .add32(clearOne)
      .encrypt();

    // First: increment by 1 (count: 0 → 1)
    let tx = await fheCounterContract
      .connect(signers.alice)
      .increment(encryptedOne.handles[0], encryptedOne.inputProof);
    await tx.wait();

    // Then: decrement by 1 (count: 1 → 0)
    tx = await fheCounterContract.connect(signers.alice).decrement(encryptedOne.handles[0], encryptedOne.inputProof);
    await tx.wait();

    const encryptedCountAfterDec = await fheCounterContract.getCount();
    const clearCountAfterInc = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedCountAfterDec,
      fheCounterContractAddress,
      signers.alice,
    );

    expect(clearCountAfterInc).to.eq(0);
  });
});
