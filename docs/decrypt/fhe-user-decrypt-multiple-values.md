# User Decrypt Multiple Values

Decrypt multiple ciphertexts and understand how permissions must be granted per-handle.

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

## Key Point

Each ciphertext handle is its own capability; permissions must be granted for *each* handle you want to decrypt/use.

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="UserDecryptMultipleValues.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, ebool, euint32, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @custom:chapter fhe-user-decrypt-multiple-values
 * @custom:category Decryption
 * @custom:repo decrypt
 * @custom:order 20
 * @title UserDecryptMultipleValues
 * @author Zama
 * @notice Demonstrates user decryption for multiple encrypted values.
 */
contract UserDecryptMultipleValues is ZamaEthereumConfig {
    ebool private _encryptedBool; // = 0 (uninitizalized)
    euint32 private _encryptedUint32; // = 0 (uninitizalized)
    euint64 private _encryptedUint64; // = 0 (uninitizalized)

    /**
     * @notice Initializes three encrypted values from clear inputs.
     * @param a Clear boolean input.
     * @param b Clear uint32 input.
     * @param c Clear uint64 input.
     */
    function initialize(bool a, uint32 b, uint64 c) external {
        // Compute 3 trivial FHE formulas

        // _encryptedBool = a ^ false
        _encryptedBool = FHE.xor(FHE.asEbool(a), FHE.asEbool(false));

        // _encryptedUint32 = b + 1
        _encryptedUint32 = FHE.add(FHE.asEuint32(b), FHE.asEuint32(1));

        // _encryptedUint64 = c + 1
        _encryptedUint64 = FHE.add(FHE.asEuint64(c), FHE.asEuint64(1));

        // see `DecryptSingleValue.sol` for more detailed explanations
        // about FHE permissions and asynchronous user decryption requests.
        FHE.allowThis(_encryptedBool);
        FHE.allowThis(_encryptedUint32);
        FHE.allowThis(_encryptedUint64);

        FHE.allow(_encryptedBool, msg.sender);
        FHE.allow(_encryptedUint32, msg.sender);
        FHE.allow(_encryptedUint64, msg.sender);
    }

    /**
     * @notice Returns the encrypted boolean.
     * @return The encrypted boolean handle.
     */
    function encryptedBool() public view returns (ebool) {
        return _encryptedBool;
    }

    /**
     * @notice Returns the encrypted uint32.
     * @return The encrypted uint32 handle.
     */
    function encryptedUint32() public view returns (euint32) {
        return _encryptedUint32;
    }

    /**
     * @notice Returns the encrypted uint64.
     * @return The encrypted uint64 handle.
     */
    function encryptedUint64() public view returns (euint64) {
        return _encryptedUint64;
    }
}

```

{% endtab %}

{% tab title="UserDecryptMultipleValues.ts" %}

```typescript
/**
 * @title User Decrypt Multiple Values
 * @chapter fhe-user-decrypt-multiple-values
 * @category Decryption
 * @repo decrypt
 * @order 20
 * @description Decrypt multiple ciphertexts and understand how permissions must be granted per-handle.
 *
 * @doc Key Point
 * Each ciphertext handle is its own capability; permissions must be granted for *each* handle you want to decrypt/use.
 */
import { HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { utils as fhevm_utils } from "@fhevm/mock-utils";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import { UserDecryptMultipleValues, UserDecryptMultipleValues__factory } from "../types";

type HexString = `0x${string}`;

type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
};

async function deployFixture() {
  // Contracts are deployed using the first signer/account by default
  const factory = (await ethers.getContractFactory("UserDecryptMultipleValues")) as UserDecryptMultipleValues__factory;
  const userDecryptMultipleValues = (await factory.deploy()) as UserDecryptMultipleValues;
  const userDecryptMultipleValues_address = await userDecryptMultipleValues.getAddress();

  return { userDecryptMultipleValues, userDecryptMultipleValues_address };
}
describe("UserDecryptMultipleValues", function () {
  let contract: UserDecryptMultipleValues;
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
    contractAddress = deployment.userDecryptMultipleValues_address;
    contract = deployment.userDecryptMultipleValues;
  });

  // ✅ Test should succeed
  it("user decryption should succeed", async function () {
    const tx = await contract.connect(signers.alice).initialize(true, 123456, 78901234567);
    await tx.wait();

    const encryptedBool = (await contract.encryptedBool()) as HexString;
    const encryptedUint32 = (await contract.encryptedUint32()) as HexString;
    const encryptedUint64 = (await contract.encryptedUint64()) as HexString;

    // The FHEVM Hardhat plugin provides a set of convenient helper functions
    // that make it easy to perform FHEVM operations within your Hardhat environment.
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    const aliceKeypair = fhevm.generateKeypair();

    const startTimestamp = fhevm_utils.timestampNow();
    const durationDays = 365;

    const aliceEip712 = fhevm.createEIP712(aliceKeypair.publicKey, [contractAddress], startTimestamp, durationDays);
    const aliceSignature = await signers.alice.signTypedData(
      aliceEip712.domain,
      { UserDecryptRequestVerification: aliceEip712.types.UserDecryptRequestVerification },
      aliceEip712.message,
    );

    const decrytepResults = await fhevm.userDecrypt(
      [
        { handle: encryptedBool, contractAddress: contractAddress },
        { handle: encryptedUint32, contractAddress: contractAddress },
        { handle: encryptedUint64, contractAddress: contractAddress },
      ],
      aliceKeypair.privateKey,
      aliceKeypair.publicKey,
      aliceSignature,
      [contractAddress],
      signers.alice.address,
      startTimestamp,
      durationDays,
    );

    expect(decrytepResults[encryptedBool]).to.equal(true);
    expect(decrytepResults[encryptedUint32]).to.equal(123456 + 1);
    expect(decrytepResults[encryptedUint64]).to.equal(78901234567 + 1);
  });
});

```

{% endtab %}

{% endtabs %}

</details>
