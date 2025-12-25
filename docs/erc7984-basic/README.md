# ERC7984 Basic

Mint and decrypt confidential balances using an ERC7984-style token.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example erc7984-basic output/erc7984-basic
```

Then inside the generated repo:

```bash
cd output/erc7984-basic
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## What To Learn

- `confidentialBalanceOf` returns an encrypted handle, not a plaintext balance.
- Users must have permission on their balance handle to decrypt it.

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="ERC7984.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, externalEuint64, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984} from "../interface/IERC7984.sol";
import {FHESafeMath} from "./utils/FHESafeMath.sol";
import {ERC7984Utils} from "./utils/ERC7984Utils.sol";

/// @custom:chapter erc7984-basic
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo erc7984-basic
/// @custom:order 10
/// @title ERC7984
/// @author Zama
/// @notice ERC7984-style confidential fungible token, inspired by OpenZeppelin Confidential Contracts.
/// @dev Learning-focused implementation for this example repo.
abstract contract ERC7984 is IERC7984, ZamaEthereumConfig {
    mapping(address holder => euint64 balance) private _balances;
    mapping(address holder => mapping(address spender => uint48 until)) private _operators;
    euint64 private _totalSupply;

    string private _name;
    string private _symbol;
    string private _contractURI;

    /// @dev The given receiver `receiver` is invalid for transfers.
    error ERC7984InvalidReceiver(address receiver);

    /// @dev The given sender `sender` is invalid for transfers.
    error ERC7984InvalidSender(address sender);

    /// @dev The given holder `holder` is not authorized to spend on behalf of `spender`.
    error ERC7984UnauthorizedSpender(address holder, address spender);

    /// @dev The holder `holder` is trying to send tokens but has a balance of 0.
    error ERC7984ZeroBalance(address holder);

    /// @dev The caller `user` does not have access to the encrypted amount `amount`.
    error ERC7984UnauthorizedUseOfEncryptedAmount(euint64 amount, address user);

    /// @notice Creates an ERC7984 confidential token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    /// @param contractURI_ Contract-level metadata URI.
    constructor(string memory name_, string memory symbol_, string memory contractURI_) {
        _name = name_;
        _symbol = symbol_;
        _contractURI = contractURI_;
    }

    /// @notice Returns the token name.
    /// @return The token name.
    function name() public view virtual returns (string memory) {
        return _name;
    }

    /// @notice Returns the token symbol.
    /// @return The token symbol.
    function symbol() public view virtual returns (string memory) {
        return _symbol;
    }

    /// @notice Returns the number of decimals used.
    /// @return The token decimals.
    function decimals() public view virtual returns (uint8) {
        return 6;
    }

    /// @notice Returns the contract-level metadata URI.
    /// @return The contract URI.
    function contractURI() public view virtual returns (string memory) {
        return _contractURI;
    }

    /// @notice Returns the confidential total supply.
    /// @return The encrypted total supply.
    function confidentialTotalSupply() public view virtual returns (euint64) {
        return _totalSupply;
    }

    /// @notice Returns the confidential balance of `account`.
    /// @param account The account to query.
    /// @return The encrypted balance.
    function confidentialBalanceOf(address account) public view virtual returns (euint64) {
        return _balances[account];
    }

    /// @notice Returns whether `spender` is an operator for `holder`.
    /// @param holder The token holder.
    /// @param spender The operator candidate.
    /// @return True if authorized, false otherwise.
    function isOperator(address holder, address spender) public view virtual returns (bool) {
        return holder == spender || block.timestamp < _operators[holder][spender];
    }

    /// @notice Sets `operator` as an authorized spender until timestamp `until`.
    /// @param operator The operator address.
    /// @param until Authorization expiry (unix seconds).
    function setOperator(address operator, uint48 until) public virtual {
        _setOperator(msg.sender, operator, until);
    }

    /// @notice Transfers an encrypted amount from the caller to `to`.
    /// @param to Recipient address.
    /// @param encryptedAmount Encrypted amount handle.
    /// @param inputProof Proof for the encrypted input.
    /// @return The encrypted amount actually transferred.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) public virtual returns (euint64) {
        return _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /// @notice Transfers an already-authorized encrypted amount from the caller to `to`.
    /// @param to Recipient address.
    /// @param amount Encrypted amount.
    /// @return The encrypted amount actually transferred.
    function confidentialTransfer(address to, euint64 amount) public virtual returns (euint64) {
        require(FHE.isAllowed(amount, msg.sender), ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender));
        return _transfer(msg.sender, to, amount);
    }

    /// @notice Transfers an encrypted amount from `from` to `to` using the caller's operator permission.
    /// @param from Sender address.
    /// @param to Recipient address.
    /// @param encryptedAmount Encrypted amount handle.
    /// @param inputProof Proof for the encrypted input.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) public virtual returns (euint64 transferred) {
        require(isOperator(from, msg.sender), ERC7984UnauthorizedSpender(from, msg.sender));
        transferred = _transfer(from, to, FHE.fromExternal(encryptedAmount, inputProof));
        FHE.allowTransient(transferred, msg.sender);
    }

    /// @notice Transfers an already-authorized encrypted amount from `from` to `to`.
    /// @dev Requires the caller to be an operator for `from`.
    /// @param from Sender address.
    /// @param to Recipient address.
    /// @param amount Encrypted amount.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        euint64 amount
    ) public virtual returns (euint64 transferred) {
        require(FHE.isAllowed(amount, msg.sender), ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender));
        require(isOperator(from, msg.sender), ERC7984UnauthorizedSpender(from, msg.sender));
        transferred = _transfer(from, to, amount);
        FHE.allowTransient(transferred, msg.sender);
    }

    /// @notice Transfers an encrypted amount and calls the receiver hook (ERC7984Receiver).
    /// @param to Recipient address.
    /// @param encryptedAmount Encrypted amount handle.
    /// @param inputProof Proof for the encrypted input.
    /// @param data Arbitrary data forwarded to the receiver.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) public virtual returns (euint64 transferred) {
        transferred = _transferAndCall(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof), data);
        FHE.allowTransient(transferred, msg.sender);
    }

    /// @notice Transfers an already-authorized encrypted amount and calls the receiver hook (ERC7984Receiver).
    /// @param to Recipient address.
    /// @param amount Encrypted amount.
    /// @param data Arbitrary data forwarded to the receiver.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        euint64 amount,
        bytes calldata data
    ) public virtual returns (euint64 transferred) {
        require(FHE.isAllowed(amount, msg.sender), ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender));
        transferred = _transferAndCall(msg.sender, to, amount, data);
        FHE.allowTransient(transferred, msg.sender);
    }

    /// @notice Transfers an encrypted amount from `from` to `to` and calls the receiver hook.
    /// @dev Requires the caller to be an operator for `from`.
    /// @param from Sender address.
    /// @param to Recipient address.
    /// @param encryptedAmount Encrypted amount handle.
    /// @param inputProof Proof for the encrypted input.
    /// @param data Arbitrary data forwarded to the receiver.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) public virtual returns (euint64 transferred) {
        require(isOperator(from, msg.sender), ERC7984UnauthorizedSpender(from, msg.sender));
        transferred = _transferAndCall(from, to, FHE.fromExternal(encryptedAmount, inputProof), data);
        FHE.allowTransient(transferred, msg.sender);
    }

    /// @notice Transfers an already-authorized encrypted amount from `from` to `to` and calls the receiver hook.
    /// @dev Requires the caller to be an operator for `from`.
    /// @param from Sender address.
    /// @param to Recipient address.
    /// @param amount Encrypted amount.
    /// @param data Arbitrary data forwarded to the receiver.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) public virtual returns (euint64 transferred) {
        require(FHE.isAllowed(amount, msg.sender), ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender));
        require(isOperator(from, msg.sender), ERC7984UnauthorizedSpender(from, msg.sender));
        transferred = _transferAndCall(from, to, amount, data);
        FHE.allowTransient(transferred, msg.sender);
    }

    /// @notice Requests that `encryptedAmount` becomes publicly decryptable.
    /// @dev Requires the caller to have access to `encryptedAmount`.
    /// @param encryptedAmount The encrypted amount to disclose.
    function requestDiscloseEncryptedAmount(euint64 encryptedAmount) public virtual {
        require(
            FHE.isAllowed(encryptedAmount, msg.sender),
            ERC7984UnauthorizedUseOfEncryptedAmount(encryptedAmount, msg.sender)
        );

        // Both msg.sender and address(this) must have access to request public disclosure.
        FHE.makePubliclyDecryptable(encryptedAmount);
        emit AmountDiscloseRequested(encryptedAmount, msg.sender);
    }

    /// @notice Discloses a cleartext value for an encrypted amount given a valid proof.
    /// @param encryptedAmount The encrypted amount.
    /// @param cleartextAmount The claimed cleartext value.
    /// @param decryptionProof The proof attesting the cleartext value.
    function discloseEncryptedAmount(
        euint64 encryptedAmount,
        uint64 cleartextAmount,
        bytes calldata decryptionProof
    ) public virtual {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(encryptedAmount);

        bytes memory cleartextMemory = abi.encode(cleartextAmount);
        FHE.checkSignatures(handles, cleartextMemory, decryptionProof);

        emit AmountDisclosed(encryptedAmount, cleartextAmount);
    }

    /// @notice Sets operator authorization for a holder.
    /// @param holder The token holder.
    /// @param operator The operator address.
    /// @param until Authorization expiry (unix seconds).
    function _setOperator(address holder, address operator, uint48 until) internal virtual {
        _operators[holder][operator] = until;
        emit OperatorSet(holder, operator, until);
    }

    /// @notice Mints an encrypted amount to `to`.
    /// @param to Recipient address.
    /// @param amount Encrypted amount.
    /// @return transferred The encrypted amount actually minted.
    function _mint(address to, euint64 amount) internal returns (euint64 transferred) {
        require(to != address(0), ERC7984InvalidReceiver(address(0)));
        return _update(address(0), to, amount);
    }

    /// @notice Burns an encrypted amount from `from`.
    /// @param from Sender address.
    /// @param amount Encrypted amount.
    /// @return transferred The encrypted amount actually burned.
    function _burn(address from, euint64 amount) internal returns (euint64 transferred) {
        require(from != address(0), ERC7984InvalidSender(address(0)));
        return _update(from, address(0), amount);
    }

    /// @notice Transfers an encrypted amount from `from` to `to`.
    /// @param from Sender address.
    /// @param to Recipient address.
    /// @param amount Encrypted amount.
    /// @return transferred The encrypted amount actually transferred.
    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        require(from != address(0), ERC7984InvalidSender(address(0)));
        require(to != address(0), ERC7984InvalidReceiver(address(0)));
        return _update(from, to, amount);
    }

    /// @notice Transfers an encrypted amount and calls the receiver hook.
    /// @param from Sender address.
    /// @param to Recipient address.
    /// @param amount Encrypted amount.
    /// @param data Arbitrary data forwarded to the receiver.
    /// @return transferred The encrypted amount actually transferred.
    function _transferAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) internal returns (euint64 transferred) {
        // Try to transfer amount + replace input with actually transferred amount.
        euint64 sent = _transfer(from, to, amount);

        // Perform callback (returns an encrypted boolean so we can use FHE.select).
        ebool success = ERC7984Utils.checkOnTransferReceived(msg.sender, from, to, sent, data);

        // Try to refund if callback fails.
        euint64 refund = _update(to, from, FHE.select(success, FHE.asEuint64(0), sent));
        transferred = FHE.sub(sent, refund);
    }

    /// @notice Updates balances and total supply for mint/burn/transfer.
    /// @param from Sender address (zero for mint).
    /// @param to Recipient address (zero for burn).
    /// @param amount Encrypted amount.
    /// @return transferred The encrypted amount actually applied.
    function _update(address from, address to, euint64 amount) internal virtual returns (euint64 transferred) {
        ebool success;
        euint64 ptr;

        if (from == address(0)) {
            (success, ptr) = FHESafeMath.tryIncrease(_totalSupply, amount);
            FHE.allowThis(ptr);
            _totalSupply = ptr;
        } else {
            euint64 fromBalance = _balances[from];
            require(FHE.isInitialized(fromBalance), ERC7984ZeroBalance(from));

            (success, ptr) = FHESafeMath.tryDecrease(fromBalance, amount);
            FHE.allowThis(ptr);
            FHE.allow(ptr, from);
            _balances[from] = ptr;
        }

        transferred = FHE.select(success, amount, FHE.asEuint64(0));

        if (to == address(0)) {
            ptr = FHE.sub(_totalSupply, transferred);
            FHE.allowThis(ptr);
            _totalSupply = ptr;
        } else {
            ptr = FHE.add(_balances[to], transferred);
            FHE.allowThis(ptr);
            FHE.allow(ptr, to);
            _balances[to] = ptr;
        }

        if (from != address(0)) FHE.allow(transferred, from);
        if (to != address(0)) FHE.allow(transferred, to);
        FHE.allowThis(transferred);

        emit ConfidentialTransfer(from, to, transferred);
    }
}

```

{% endtab %}

{% tab title="ExampleERC7984Token.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, externalEuint64, euint64} from "@fhevm/solidity/lib/FHE.sol";

import {ERC7984} from "./ERC7984.sol";

/// @custom:chapter erc7984-basic
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo erc7984-basic
/// @custom:order 10
/// @title ExampleERC7984Token
/// @author Zama
/// @notice Mintable ERC7984-style token for testing/demo purposes.
contract ExampleERC7984Token is ERC7984 {
    error NotOwner();
    address private _owner;

    /// @notice Creates a mintable ERC7984 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    /// @param contractURI_ Optional contract-level URI.
    constructor(
        string memory name_,
        string memory symbol_,
        string memory contractURI_
    ) ERC7984(name_, symbol_, contractURI_) {
        _owner = msg.sender;
    }

    /// @notice Returns the token owner.
    /// @return The owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Mints confidential tokens to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted amount.
    /// @param inputProof Proof for the encrypted input.
    /// @return mintedAmount Encrypted amount actually minted.
    function mint(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 mintedAmount) {
        if (msg.sender != _owner) revert NotOwner();
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        return _mint(to, amount);
    }
}

```

{% endtab %}

{% tab title="ERC7984Basic.ts" %}

```typescript
/**
 * @title ERC7984 Basic
 * @chapter erc7984-basic
 * @category ERC7984 (Confidential Tokens)
 * @repo erc7984-basic
 * @order 10
 * @description Mint and decrypt confidential balances using an ERC7984-style token.
 *
 * @doc What To Learn
 * - `confidentialBalanceOf` returns an encrypted handle, not a plaintext balance.
 * - Users must have permission on their balance handle to decrypt it.
 */
import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import { ExampleERC7984Token, ExampleERC7984Token__factory } from "../types";

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN", "")) as ExampleERC7984Token;
  const tokenAddr = await token.getAddress();

  return { signers: { deployer, alice, bob }, token, tokenAddr };
}

describe("ERC7984 Basic", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should mint confidential tokens", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 100 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Check Alice's balance
    const encBal = await token.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.eq(100);
  });

  it("should transfer confidential tokens", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 100 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Alice transfers 30 tokens to Bob
    const transferInput = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(30).encrypt();
    await (
      await token
        .connect(signers.alice)
        [
          "confidentialTransfer(address,bytes32,bytes)"
        ](signers.bob.address, transferInput.handles[0], transferInput.inputProof)
    ).wait();

    // Check balances
    const aliceEncBal = await token.confidentialBalanceOf(signers.alice.address);
    const aliceClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, aliceEncBal, tokenAddr, signers.alice);
    expect(aliceClearBal).to.eq(70);

    const bobEncBal = await token.confidentialBalanceOf(signers.bob.address);
    const bobClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, bobEncBal, tokenAddr, signers.bob);
    expect(bobClearBal).to.eq(30);
  });

  it("should handle insufficient balance (transfer amount > balance)", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 50 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(50).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Alice tries to transfer 100 tokens to Bob (more than she has)
    const transferInput = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(100).encrypt();
    await (
      await token
        .connect(signers.alice)
        [
          "confidentialTransfer(address,bytes32,bytes)"
        ](signers.bob.address, transferInput.handles[0], transferInput.inputProof)
    ).wait();

    // Alice's balance should remain 50 (transfer silently fails due to FHE.select)
    const aliceEncBal = await token.confidentialBalanceOf(signers.alice.address);
    const aliceClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, aliceEncBal, tokenAddr, signers.alice);
    expect(aliceClearBal).to.eq(50);

    // Bob's balance should be 0
    const bobEncBal = await token.confidentialBalanceOf(signers.bob.address);
    const bobClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, bobEncBal, tokenAddr, signers.bob);
    expect(bobClearBal).to.eq(0);
  });

  it("should set and use operator", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 100 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Alice authorizes Bob as operator until far future
    const futureTimestamp = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
    await (await token.connect(signers.alice).setOperator(signers.bob.address, futureTimestamp)).wait();

    expect(await token.isOperator(signers.alice.address, signers.bob.address)).to.equal(true);

    // Bob transfers 20 tokens from Alice to himself
    const transferInput = await fhevm.createEncryptedInput(tokenAddr, signers.bob.address).add64(20).encrypt();
    await (
      await token
        .connect(signers.bob)
        [
          "confidentialTransferFrom(address,address,bytes32,bytes)"
        ](signers.alice.address, signers.bob.address, transferInput.handles[0], transferInput.inputProof)
    ).wait();

    // Check balances
    const aliceEncBal = await token.confidentialBalanceOf(signers.alice.address);
    const aliceClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, aliceEncBal, tokenAddr, signers.alice);
    expect(aliceClearBal).to.eq(80);

    const bobEncBal = await token.confidentialBalanceOf(signers.bob.address);
    const bobClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, bobEncBal, tokenAddr, signers.bob);
    expect(bobClearBal).to.eq(20);
  });

  it("should reject unauthorized operator", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 100 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Bob is not authorized
    expect(await token.isOperator(signers.alice.address, signers.bob.address)).to.equal(false);

    // Bob tries to transfer from Alice (should fail)
    const transferInput = await fhevm.createEncryptedInput(tokenAddr, signers.bob.address).add64(20).encrypt();
    await expect(
      token
        .connect(signers.bob)
        [
          "confidentialTransferFrom(address,address,bytes32,bytes)"
        ](signers.alice.address, signers.bob.address, transferInput.handles[0], transferInput.inputProof),
    ).to.be.revertedWithCustomError(token, "ERC7984UnauthorizedSpender");
  });
});

```

{% endtab %}

{% endtabs %}

</details>
