This example demonstrates ciphertext handles as capabilities: a vault contract stores a per-user encrypted secret, then
uses a whitelisted operator with `allowTransient` to perform same-transaction computations safely.

{% hint style="info" %} To run this example correctly, make sure the files are placed in the following directories:

- `.sol` file → `<your-project-root-dir>/contracts/`
- `.ts` file → `<your-project-root-dir>/test/`

This ensures Hardhat can compile and test your contracts as expected. {% endhint %}

{% tabs %}

{% tab title="CapabilityVault.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

import { CapabilityOperator } from "./CapabilityOperator.sol";

/**
 * @title CapabilityVault
 * @notice Design-B access-control demo: treat ciphertext handles as capabilities.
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

  address public owner;

  mapping(address => euint32) private _secretOf;
  mapping(address => bool) private _hasSecret;

  mapping(address => euint32) private _lastResultOf;

  mapping(address => bool) public isOperator;

  constructor() {
    owner = msg.sender;
  }

  modifier onlyOwner() {
    if (msg.sender != owner) revert NotOwner();
    _;
  }

  function registerOperator(address operator, bool allowed) external onlyOwner {
    isOperator[operator] = allowed;
  }

  function getMySecret() external view returns (euint32) {
    return _secretOf[msg.sender];
  }

  function getMyLastResult() external view returns (euint32) {
    return _lastResultOf[msg.sender];
  }

  function setMySecret(externalEuint32 input, bytes calldata inputProof) external {
    euint32 secret = FHE.fromExternal(input, inputProof);

    // Persist contract permission and grant user permission.
    FHE.allowThis(secret);
    FHE.allow(secret, msg.sender);

    _secretOf[msg.sender] = secret;
    _hasSecret[msg.sender] = true;
  }

  function computeMySecretPlusOneViaOperator(address operator) external returns (euint32 out) {
    if (!isOperator[operator]) revert OperatorNotWhitelisted();

    if (!_hasSecret[msg.sender]) revert SecretNotSet();
    euint32 secret = _secretOf[msg.sender];

    // Transiently authorize the operator for this transaction.
    FHE.allowTransient(secret, operator);

    // Operator computes `out` in its own contract context and transiently authorizes this vault.
    out = CapabilityOperator(operator).addOne(secret);

    // Persist output permissions in this contract context, then grant user access.
    FHE.allowThis(out);
    FHE.allow(out, msg.sender);

    _lastResultOf[msg.sender] = out;
  }

  function computeMySecretViaOperatorWithoutTransient(address operator) external returns (euint32 out) {
    if (!isOperator[operator]) revert OperatorNotWhitelisted();

    if (!_hasSecret[msg.sender]) revert SecretNotSet();
    euint32 secret = _secretOf[msg.sender];

    // Intentionally missing: FHE.allowTransient(secret, operator)
    out = CapabilityOperator(operator).addOne(secret);
  }

  function computeMySecretViaOperatorWrongTransient(address allowed, address operator) external returns (euint32 out) {
    if (!isOperator[operator]) revert OperatorNotWhitelisted();

    if (!_hasSecret[msg.sender]) revert SecretNotSet();
    euint32 secret = _secretOf[msg.sender];

    // Authorize the wrong address.
    FHE.allowTransient(secret, allowed);
    out = CapabilityOperator(operator).addOne(secret);
  }

  function bad_missingAllowThisOnOutput(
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
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const vaultFactory = await ethers.getContractFactory("CapabilityVault");
  const vault = await vaultFactory.deploy();
  const vaultAddress = await vault.getAddress();

  const operatorFactory = await ethers.getContractFactory("CapabilityOperator");
  const operator = await operatorFactory.deploy();
  const operatorAddress = await operator.getAddress();

  return { vault, vaultAddress, operator, operatorAddress };
}

async function expectRevert(promise: Promise<unknown>) {
  let reverted = false;
  try {
    await promise;
  } catch {
    reverted = true;
  }
  expect(reverted).to.eq(true);
}

describe("CapabilityVault (access-control design B)", function () {
  let signers: Signers;
  let vault: any;
  let vaultAddress: string;
  let operator: any;
  let operatorAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = {
      deployer: ethSigners[0],
      alice: ethSigners[1],
      bob: ethSigners[2],
    };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ vault, vaultAddress, operator, operatorAddress } = await deployFixture());

    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, true)).wait();
  });

  it("setMySecret grants allow + allowThis (caller can user-decrypt secret)", async function () {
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

  it("computeMySecretPlusOneViaOperator: operator call-chain works, output decryptable by user", async function () {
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

  it("reverts for non-whitelisted operator", async function () {
    const clearSecret = 1;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, false)).wait();

    await expectRevert(vault.connect(signers.alice).computeMySecretPlusOneViaOperator(operatorAddress));
  });

  it("reverts when calling operator without allowTransient", async function () {
    const clearSecret = 9;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expectRevert(vault.connect(signers.alice).computeMySecretViaOperatorWithoutTransient(operatorAddress));
  });

  it("reverts when allowTransient is granted to the wrong address", async function () {
    const clearSecret = 7;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expectRevert(
      vault.connect(signers.alice).computeMySecretViaOperatorWrongTransient(signers.bob.address, operatorAddress),
    );
  });

  it("bad_missingAllowThisOnOutput: tx succeeds but userDecrypt must fail", async function () {
    const clearSecret = 77;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (
      await vault
        .connect(signers.alice)
        .bad_missingAllowThisOnOutput(encryptedInput.handles[0], encryptedInput.inputProof)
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
});
```

{% endtab %}

{% endtabs %}
