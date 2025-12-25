# User Decrypt Single Value

Decrypt a single encrypted value as the authorized user, and see which permission mistakes break it.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example decrypt output/decrypt
```

Then inside the generated repo:

```bash
cd output/decrypt
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## What To Watch For

User decryption requires the ciphertext handle to be allowed to:
- the contract (`FHE.allowThis(handle)`) and
- the user (`FHE.allow(handle, user)`).

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="UserDecryptSingleValue.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @custom:chapter fhe-user-decrypt-single-value
 * @custom:category Decryption
 * @custom:repo decrypt
 * @custom:order 10
 * @title UserDecryptSingleValue
 * @author Zama
 * @notice Demonstrates the user decryption mechanism and highlights common permission pitfalls.
 */
contract UserDecryptSingleValue is ZamaEthereumConfig {
    euint32 private _trivialEuint32;

    /**
     * @notice Initializes an encrypted uint32 from a clear value and sets correct FHE permissions.
     * @param value Clear uint32 input.
     */
    function initializeUint32(uint32 value) external {
        // Compute a trivial FHE formula _trivialEuint32 = value + 1
        _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));

        // Grant FHE permissions to:
        // ✅ The contract caller (`msg.sender`): allows them to decrypt `_trivialEuint32`.
        // ✅ The contract itself (`address(this)`): allows it to operate on `_trivialEuint32` and
        //    also enables the caller to perform user decryption.
        //
        // Note: If you forget to call `FHE.allowThis(_trivialEuint32)`, the user will NOT be able
        //       to user decrypt the value! Both the contract and the caller must have FHE permissions
        //       for user decryption to succeed.
        FHE.allowThis(_trivialEuint32);
        FHE.allow(_trivialEuint32, msg.sender);
    }

    /**
     * @notice Initializes an encrypted uint32 but intentionally forgets a required permission (anti-pattern).
     * @param value Clear uint32 input.
     */
    function initializeUint32Wrong(uint32 value) external {
        // Compute a trivial FHE formula _trivialEuint32 = value + 1
        _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));

        // ❌ Common FHE permission mistake:
        // ================================================================
        // We grant FHE permissions to the contract caller (`msg.sender`),
        // expecting they will be able to user decrypt the encrypted value later.
        //
        // However, this will fail! 💥
        // The contract itself (`address(this)`) also needs FHE permissions to allow user decryption.
        // Without granting the contract access using `FHE.allowThis(...)`,
        // the user decryption attempt by the user will not succeed.
        FHE.allow(_trivialEuint32, msg.sender);
    }

    /**
     * @notice Returns the encrypted uint32.
     * @return The encrypted uint32 handle.
     */
    function encryptedUint32() public view returns (euint32) {
        return _trivialEuint32;
    }
}

```

{% endtab %}

{% tab title="UserDecryptSingleValue.ts" %}

```typescript
/**
 * @title User Decrypt Single Value
 * @chapter fhe-user-decrypt-single-value
 * @category Decryption
 * @repo decrypt
 * @order 10
 * @description Decrypt a single encrypted value as the authorized user, and see which permission mistakes break it.
 *
 * @doc What To Watch For
 * User decryption requires the ciphertext handle to be allowed to:
 * - the contract (`FHE.allowThis(handle)`) and
 * - the user (`FHE.allow(handle, user)`).
 */
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import { UserDecryptSingleValue, UserDecryptSingleValue__factory } from "../types";

type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
};

async function deployFixture() {
  // Contracts are deployed using the first signer/account by default
  const factory = (await ethers.getContractFactory("UserDecryptSingleValue")) as UserDecryptSingleValue__factory;
  const userUserDecryptSingleValue = (await factory.deploy()) as UserDecryptSingleValue;
  const userUserDecryptSingleValue_address = await userUserDecryptSingleValue.getAddress();

  return { userUserDecryptSingleValue, userUserDecryptSingleValue_address };
}
describe("UserDecryptSingleValue", function () {
  let contract: UserDecryptSingleValue;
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
    contractAddress = deployment.userUserDecryptSingleValue_address;
    contract = deployment.userUserDecryptSingleValue;
  });

  // ✅ Test should succeed
  it("user decryption should succeed", async function () {
    const tx = await contract.connect(signers.alice).initializeUint32(123456);
    await tx.wait();

    const encryptedUint32 = await contract.encryptedUint32();

    // The FHEVM Hardhat plugin provides a set of convenient helper functions
    // that make it easy to perform FHEVM operations within your Hardhat environment.
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    const clearUint32 = await fhevm.userDecryptEuint(
      FhevmType.euint32, // Specify the encrypted type
      encryptedUint32,
      contractAddress, // The contract address
      signers.alice, // The user wallet
    );

    expect(clearUint32).to.equal(123456 + 1);
  });

  // ❌ Test should fail
  it("user decryption should fail", async function () {
    const tx = await contract.connect(signers.alice).initializeUint32Wrong(123456);
    await tx.wait();

    const encryptedUint32 = await contract.encryptedUint32();

    await expect(
      hre.fhevm.userDecryptEuint(FhevmType.euint32, encryptedUint32, contractAddress, signers.alice),
    ).to.be.rejectedWith(new RegExp("^dapp contract (.+) is not authorized to user decrypt handle (.+)."));
  });
});

```

{% endtab %}

{% endtabs %}

</details>
