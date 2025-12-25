# Encrypt Single Value

Encrypt one value off-chain, submit it on-chain with an input proof, then decrypt as the authorized user.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example encrypt output/encrypt
```

Then inside the generated repo:

```bash
cd output/encrypt
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Why This Matters

FHEVM ciphertexts are bound to a specific `(contractAddress, sender)` pair. The input proof enforces this binding.

## Common Pitfall

A different sender cannot "forward" someone else's encrypted handles + proof: the contract must reject it.

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="EncryptSingleValue.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, externalEuint32, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @custom:chapter fhe-encrypt-single-value
/// @custom:category Encryption
/// @custom:repo encrypt
/// @custom:order 10
/// @title Encrypt Single Value
/// @notice Demonstrates encrypted input binding to (contract, sender) via input proofs.
contract EncryptSingleValue is ZamaEthereumConfig {
    euint32 private _encryptedEuint32;

    // solhint-disable-next-line no-empty-blocks
    constructor() {}

    function initialize(externalEuint32 inputEuint32, bytes calldata inputProof) external {
        _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);

        // Grant FHE permission to both the contract itself (`address(this)`) and the caller (`msg.sender`),
        // to allow future decryption by the caller (`msg.sender`).
        FHE.allowThis(_encryptedEuint32);
        FHE.allow(_encryptedEuint32, msg.sender);
    }

    function encryptedUint32() public view returns (euint32) {
        return _encryptedEuint32;
    }
}

```

{% endtab %}

{% tab title="EncryptSingleValue.ts" %}

```typescript
/**
 * @title Encrypt Single Value
 * @chapter fhe-encrypt-single-value
 * @category Encryption
 * @repo encrypt
 * @order 10
 * @description Encrypt one value off-chain, submit it on-chain with an input proof, then decrypt as the authorized user.
 *
 * @doc Why This Matters
 * FHEVM ciphertexts are bound to a specific `(contractAddress, sender)` pair. The input proof enforces this binding.
 *
 * @doc Common Pitfall
 * A different sender cannot "forward" someone else's encrypted handles + proof: the contract must reject it.
 */
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import { EncryptSingleValue, EncryptSingleValue__factory } from "../types";

type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
};

async function deployFixture() {
  // Contracts are deployed using the first signer/account by default
  const factory = (await ethers.getContractFactory("EncryptSingleValue")) as EncryptSingleValue__factory;
  const encryptSingleValue = (await factory.deploy()) as EncryptSingleValue;
  const encryptSingleValue_address = await encryptSingleValue.getAddress();

  return { encryptSingleValue, encryptSingleValue_address };
}
describe("EncryptSingleValue", function () {
  let contract: EncryptSingleValue;
  let contractAddress: string;
  let signers: Signers;

  before(async function () {
    // Check whether the tests are running against an FHEVM mock environment
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { owner: ethSigners[0], alice: ethSigners[1] };
  });

  beforeEach(async function () {
    // Deploy a new contract each time we run a new test
    const deployment = await deployFixture();
    contractAddress = deployment.encryptSingleValue_address;
    contract = deployment.encryptSingleValue;
  });

  // ✅ Test should succeed
  it("encryption should succeed", async function () {
    // Use the FHEVM Hardhat plugin runtime environment
    // to perform FHEVM input encryptions.
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    // 🔐 Encryption Process:
    // Values are encrypted locally and bound to a specific contract/user pair.
    // This grants the bound contract FHE permissions to receive and process the encrypted value,
    // but only when it is sent by the bound user.
    const input = fhevm.createEncryptedInput(contractAddress, signers.alice.address);

    // Add a uint32 value to the list of values to encrypt locally.
    input.add32(123456);

    // Perform the local encryption. This operation produces two components:
    // 1. `handles`: an array of FHEVM handles. In this case, a single handle associated with the
    //    locally encrypted uint32 value `123456`.
    // 2. `inputProof`: a zero-knowledge proof that attests the `handles` are cryptographically
    //    bound to the pair `[contractAddress, signers.alice.address]`.
    const enc = await input.encrypt();

    // a 32-bytes FHEVM handle that represents a future Solidity `euint32` value.
    const inputEuint32 = enc.handles[0];
    const inputProof = enc.inputProof;

    // Now `signers.alice.address` can send the encrypted value and its associated zero-knowledge proof
    // to the smart contract deployed at `contractAddress`.
    const tx = await contract.connect(signers.alice).initialize(inputEuint32, inputProof);
    await tx.wait();

    // Let's try to decrypt it to check that everything is ok!
    const encryptedUint32 = await contract.encryptedUint32();

    const clearUint32 = await fhevm.userDecryptEuint(
      FhevmType.euint32, // Specify the encrypted type
      encryptedUint32,
      contractAddress, // The contract address
      signers.alice, // The user wallet
    );

    expect(clearUint32).to.equal(123456);
  });

  // ❌ This test illustrates a very common pitfall
  it("encryption should fail", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(123456).encrypt();

    const inputEuint32 = enc.handles[0];
    const inputProof = enc.inputProof;

    try {
      // Here is a very common error !
      // `contract.initialize` will sign the Ethereum transaction using user `signers.owner`
      // instead of `signers.alice`.
      //
      // In the Solidity contract the following is checked:
      // - Is the contract allowed to manipulate `inputEuint32`? Answer is: ✅ yes!
      // - Is the sender allowed to manipulate `inputEuint32`? Answer is: ❌ no! Only `signers.alice` is!
      const tx = await contract.initialize(inputEuint32, inputProof);
      await tx.wait();
    } catch {
      //console.log(e);
    }
  });
});

```

{% endtab %}

{% endtabs %}

</details>
