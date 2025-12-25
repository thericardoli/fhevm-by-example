# Access Control: ciphertext handles as capabilities

Use `allowTransient` to safely compose same-transaction computations across a Vault → Operator call chain.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example access-control output/access-control
```

Then inside the generated repo:

```bash
cd output/access-control
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Pattern Summary

- Vault stores a per-user ciphertext handle and persists permissions via `allowThis`.
- Vault transiently authorizes a whitelisted operator on the input handle for the current tx only.
- Operator computes an output handle and transiently authorizes the vault on that output.
- Vault persists + grants the output handle to the user (`allowThis`, `allow`).

## Why `allowTransient` Is Not a Sandbox

If you transiently authorize an operator on a handle, that operator can compute arbitrarily with it *in the same tx*.
Treat operators as trusted/whitelisted components.

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="BadCapabilityOperator.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @custom:chapter access-control
 * @custom:category Access Control
 * @custom:repo access-control
 * @custom:order 10
 * @title BadCapabilityOperator
 * @author Zama
 * @notice Deliberately incorrect operator implementation.
 *
 * This contract shows a real failure mode for the vault/operator call-chain:
 * it returns an output handle but forgets to transiently authorize the caller
 * to use that output in the same transaction.
 */
contract BadCapabilityOperator is ZamaEthereumConfig {
    error NotAllowed();

    /// @notice Adds 1 to an encrypted input handle.
    /// @dev Requires the operator to have permission on the input handle.
    ///      Intentionally missing: FHE.allowTransient(out, msg.sender).
    /// @param secretHandle Encrypted uint32 handle.
    /// @return out Encrypted result handle.
    function addOne(euint32 secretHandle) external returns (euint32 out) {
        if (!FHE.isAllowed(secretHandle, address(this))) revert NotAllowed();

        out = FHE.add(secretHandle, FHE.asEuint32(1));
    }
}

```

{% endtab %}

{% tab title="CapabilityOperator.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @custom:chapter access-control
 * @custom:category Access Control
 * @custom:repo access-control
 * @custom:order 10
 * @title CapabilityOperator
 * @author Zama
 * @notice A trusted, stateless operator contract.
 *
 * The operator is meant to be called by another contract (the "Vault") that:
 * - grants this contract transient permission on an input handle, and
 * - expects this contract to grant transient permission back on the output handle.
 *
 * This contract is intentionally minimal so you can focus on access-control semantics.
 */
contract CapabilityOperator is ZamaEthereumConfig {
    error NotAllowed();

    /// @notice Adds 1 to an encrypted input handle.
    /// @dev Requires the operator to have permission on `secretHandle`.
    ///      On success, transiently authorizes the caller (the vault) on the output handle.
    /// @param secretHandle Encrypted uint32 handle.
    /// @return out Encrypted result handle.
    function addOne(euint32 secretHandle) external returns (euint32 out) {
        if (!FHE.isAllowed(secretHandle, address(this))) {
            revert NotAllowed();
        }

        out = FHE.add(secretHandle, FHE.asEuint32(1));

        // The output handle is created in *this* contract context.
        // Transiently authorize the calling contract to use it during the same tx,
        // so it can persist it with `allowThis` and store it.
        FHE.allowTransient(out, msg.sender);
    }
}

```

{% endtab %}

{% tab title="CapabilityVault.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {CapabilityOperator} from "./CapabilityOperator.sol";

/**
 * @custom:chapter access-control
 * @custom:category Access Control
 * @custom:repo access-control
 * @custom:order 10
 * @title CapabilityVault
 * @author Zama
 * @notice Treat ciphertext handles as capabilities.
 *
 * Each user stores their own encrypted secret in the vault.
 * To compute on it via an operator contract, the vault:
 * - transiently authorizes the operator to use the secret handle in the same tx,
 * - calls the operator, which creates an output handle and transiently authorizes the vault,
 * - then persists and grants the output handle to the user.
 */
contract CapabilityVault is ZamaEthereumConfig {
    error NotOwner();
    error OperatorNotWhitelisted();
    error SecretNotSet();
    error OutputNotAllowedToVault();

    /// @notice Vault owner (admin) who can whitelist operators.
    address public owner;

    /// @notice Per-user secret handle.
    mapping(address user => euint32 secret) private _secretOf;
    /// @notice Tracks whether a user has set a secret.
    mapping(address user => bool hasSecret) private _hasSecret;

    /// @notice Per-user last computed result handle.
    mapping(address user => euint32 lastResult) private _lastResultOf;

    /// @notice Whitelisted operator contracts.
    mapping(address operator => bool allowed) public isOperator;

    /// @notice Sets deployer as the vault owner.
    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    /// @notice Whitelists or de-whitelists an operator.
    /// @param operator Operator contract address.
    /// @param allowed Whether the operator is allowed.
    function registerOperator(address operator, bool allowed) external onlyOwner {
        isOperator[operator] = allowed;
    }

    /// @notice Returns the caller's secret handle.
    /// @return secret The encrypted handle.
    function getMySecret() external view returns (euint32) {
        return _secretOf[msg.sender];
    }

    /// @notice Returns the caller's last result handle.
    /// @return lastResult The encrypted handle.
    function getMyLastResult() external view returns (euint32) {
        return _lastResultOf[msg.sender];
    }

    /// @notice Stores the caller's encrypted secret.
    /// @param input The caller-encrypted value (handle).
    /// @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
    function setMySecret(externalEuint32 input, bytes calldata inputProof) external {
        euint32 secret = FHE.fromExternal(input, inputProof);

        // Persist contract permission and grant user permission.
        FHE.allowThis(secret);
        FHE.allow(secret, msg.sender);

        _secretOf[msg.sender] = secret;
        _hasSecret[msg.sender] = true;
    }

    /// @notice Computes secret+1 via a trusted operator in the same transaction.
    /// @param operator Whitelisted operator address.
    /// @return out Encrypted output handle.
    function computeMySecretPlusOneViaOperator(address operator) external returns (euint32 out) {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Transiently authorize the operator for this transaction.
        FHE.allowTransient(secret, operator);

        // Operator computes `out` in its own contract context and transiently authorizes this vault.
        out = CapabilityOperator(operator).addOne(secret);

        // The operator must transiently authorize this vault on the output handle.
        if (!FHE.isAllowed(out, address(this))) revert OutputNotAllowedToVault();

        // Persist output permissions in this contract context, then grant user access.
        FHE.allowThis(out);
        FHE.allow(out, msg.sender);

        _lastResultOf[msg.sender] = out;
    }

    /// @notice Transiently authorizes an operator on the caller's secret for this transaction only.
    /// @param operator Whitelisted operator address.
    function grantMySecretTransientToOperator(address operator) external {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Transiently authorize the operator for *this* transaction only.
        FHE.allowTransient(secret, operator);
    }

    /// @notice Demonstrates failure: missing allowTransient on the input.
    /// @param operator Whitelisted operator address.
    /// @return out Encrypted output handle.
    function computeMySecretViaOperatorWithoutTransient(address operator) external returns (euint32 out) {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Intentionally missing: FHE.allowTransient(secret, operator)
        out = CapabilityOperator(operator).addOne(secret);
    }

    /// @notice Demonstrates failure: allowTransient granted to the wrong address.
    /// @param allowed Address incorrectly authorized.
    /// @param operator Whitelisted operator address.
    /// @return out Encrypted output handle.
    function computeMySecretViaOperatorWrongTransient(
        address allowed,
        address operator
    ) external returns (euint32 out) {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Authorize the wrong address.
        FHE.allowTransient(secret, allowed);
        out = CapabilityOperator(operator).addOne(secret);
    }

    /// @notice Demonstrates failure: output missing allowThis (tx can succeed but later decrypt fails).
    /// @param input The caller-encrypted value (handle).
    /// @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
    /// @return out Encrypted output handle.
    function badMissingAllowThisOnOutput(
        externalEuint32 input,
        bytes calldata inputProof
    ) external returns (euint32 out) {
        euint32 ciphertext = FHE.fromExternal(input, inputProof);

        out = FHE.add(ciphertext, FHE.asEuint32(1));

        // Intentionally missing: FHE.allowThis(out)
        FHE.allow(out, msg.sender);

        _lastResultOf[msg.sender] = out;
    }
}

```

{% endtab %}

{% tab title="CapabilityVault.ts" %}

```typescript
/**
 * @title Access Control: ciphertext handles as capabilities
 * @chapter access-control
 * @category Access Control
 * @repo access-control
 * @order 10
 * @description Use `allowTransient` to safely compose same-transaction computations across a Vault → Operator call chain.
 *
 * @doc Pattern Summary
 * - Vault stores a per-user ciphertext handle and persists permissions via `allowThis`.
 * - Vault transiently authorizes a whitelisted operator on the input handle for the current tx only.
 * - Operator computes an output handle and transiently authorizes the vault on that output.
 * - Vault persists + grants the output handle to the user (`allowThis`, `allow`).
 *
 * @doc Why `allowTransient` Is Not a Sandbox
 * If you transiently authorize an operator on a handle, that operator can compute arbitrarily with it *in the same tx*.
 * Treat operators as trusted/whitelisted components.
 */
import { expect } from "chai";
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import {
  BadCapabilityOperator__factory,
  CapabilityOperator,
  CapabilityOperator__factory,
  CapabilityVault,
  CapabilityVault__factory,
} from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const vaultFactory = (await ethers.getContractFactory("CapabilityVault")) as CapabilityVault__factory;
  const vault = (await vaultFactory.deploy()) as CapabilityVault;
  const vaultAddress = await vault.getAddress();

  const operatorFactory = (await ethers.getContractFactory("CapabilityOperator")) as CapabilityOperator__factory;
  const operator = (await operatorFactory.deploy()) as CapabilityOperator;
  const operatorAddress = await operator.getAddress();

  const badOperatorFactory = (await ethers.getContractFactory(
    "BadCapabilityOperator",
  )) as BadCapabilityOperator__factory;
  const badOperator = await badOperatorFactory.deploy();
  const badOperatorAddress = await badOperator.getAddress();

  return { vault, vaultAddress, operator, operatorAddress, badOperatorAddress };
}

describe("CapabilityVault", function () {
  let signers: Signers;
  let vault: CapabilityVault;
  let vaultAddress: string;
  let operator: CapabilityOperator;
  let operatorAddress: string;
  let badOperatorAddress: string;

  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error("This hardhat test suite cannot run on Sepolia Testnet");
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = {
      deployer: ethSigners[0],
      alice: ethSigners[1],
      bob: ethSigners[2],
    };
  });

  beforeEach(async function () {
    ({ vault, vaultAddress, operator, operatorAddress, badOperatorAddress } = await deployFixture());

    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, true)).wait();
  });

  it("setMySecret grants allow + allowThis (caller can userDecrypt secret)", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 123;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    const secretHandle = await vault.connect(signers.alice).getMySecret();
    const decrypted = await fhevm.userDecryptEuint(FhevmType.euint32, secretHandle, vaultAddress, signers.alice);
    expect(decrypted).to.eq(clearSecret);
  });

  it("computeMySecretPlusOneViaOperator works with allowTransient in the same tx call chain", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 41;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await (await vault.connect(signers.alice).computeMySecretPlusOneViaOperator(operatorAddress)).wait();

    const outHandle = await vault.connect(signers.alice).getMyLastResult();
    const decrypted = await fhevm.userDecryptEuint(FhevmType.euint32, outHandle, vaultAddress, signers.alice);
    expect(decrypted).to.eq(clearSecret + 1);
  });

  it("reverts when operator is not whitelisted", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 1;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, false)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretPlusOneViaOperator(operatorAddress),
    ).to.be.revertedWithCustomError(vault, "OperatorNotWhitelisted");
  });

  it("reverts when calling operator without allowTransient", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 9;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretViaOperatorWithoutTransient(operatorAddress),
    ).to.be.revertedWithCustomError(operator, "NotAllowed");
  });

  it("reverts when allowTransient is granted to the wrong address", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 7;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretViaOperatorWrongTransient(signers.bob.address, operatorAddress),
    ).to.be.revertedWithCustomError(operator, "NotAllowed");
  });

  it("allowTransient does not persist across transactions (grant in tx1, use in tx2 fails)", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 5;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    // tx1: grant transient permission, but do not call the operator yet.
    await (await vault.connect(signers.alice).grantMySecretTransientToOperator(operatorAddress)).wait();

    // tx2: calling the operator directly must fail because transient permissions expired.
    const secretHandle = await vault.connect(signers.alice).getMySecret();
    await expect(operator.connect(signers.alice).addOne(secretHandle)).to.be.revertedWithCustomError(
      operator,
      "NotAllowed",
    );
  });

  it("userDecrypt fails for a different user even if they know the handle", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 88;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    const secretHandle = await vault.connect(signers.alice).getMySecret();

    // Alice can decrypt (sanity check).
    const decryptedByAlice = await fhevm.userDecryptEuint(FhevmType.euint32, secretHandle, vaultAddress, signers.alice);
    expect(decryptedByAlice).to.eq(clearSecret);

    // Bob cannot decrypt Alice's handle.
    await expect(fhevm.userDecryptEuint(FhevmType.euint32, secretHandle, vaultAddress, signers.bob)).to.be.rejected;
  });

  it("badMissingAllowThisOnOutput: tx succeeds but userDecrypt must fail", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 77;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (
      await vault
        .connect(signers.alice)
        .badMissingAllowThisOnOutput(encryptedInput.handles[0], encryptedInput.inputProof)
    ).wait();

    const outHandle = await vault.connect(signers.alice).getMyLastResult();

    let failed = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint32, outHandle, vaultAddress, signers.alice);
    } catch {
      failed = true;
    }

    expect(failed).to.eq(true);
  });

  it("registerOperator reverts for non-owner", async function () {
    await expect(vault.connect(signers.alice).registerOperator(operatorAddress, true)).to.be.revertedWithCustomError(
      vault,
      "NotOwner",
    );
  });

  it("reverts with SecretNotSet when computing before setting a secret", async function () {
    await expect(
      vault.connect(signers.alice).computeMySecretPlusOneViaOperator(operatorAddress),
    ).to.be.revertedWithCustomError(vault, "SecretNotSet");
  });

  it("reverts when operator does not transiently authorize the output handle back to the vault", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 2;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await (await vault.connect(signers.deployer).registerOperator(badOperatorAddress, true)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretPlusOneViaOperator(badOperatorAddress),
    ).to.be.revertedWithCustomError(vault, "OutputNotAllowedToVault");
  });
});

```

{% endtab %}

{% endtabs %}

</details>
