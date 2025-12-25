# Swap ERC7984 → ERC7984

Swap between two confidential tokens without public decryption.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example swap-erc7984-to-erc7984 output/swap-erc7984-to-erc7984
```

Then inside the generated repo:

```bash
cd output/swap-erc7984-to-erc7984
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Key Idea

When both sides are confidential, you can often avoid revealing amounts publicly—keep the flow encrypted end-to-end.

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

/// @custom:chapter swap-erc7984-to-erc7984
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo swap-erc7984-to-erc7984
/// @custom:order 40
/// @title IERC7984 (minimal)
/// @author Zama
/// @notice Minimal ERC7984-style interface used in this example.
interface IERC7984 {
    /// @notice Emitted when confidential tokens are moved from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount transferred.
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 indexed amount);

    /// @notice Emitted when `holder` authorizes `operator` until `until`.
    /// @param holder Token holder.
    /// @param operator Authorized operator.
    /// @param until Expiration timestamp (exclusive).
    event OperatorSet(address indexed holder, address indexed operator, uint48 indexed until);

    /// @notice Emitted when an encrypted amount is publicly disclosed.
    /// @param encryptedAmount Ciphertext handle.
    /// @param cleartextAmount Clear value.
    event AmountDisclosed(euint64 indexed encryptedAmount, uint64 indexed cleartextAmount);

    /// @notice Returns the token name.
    /// @return The token name.
    function name() external view returns (string memory);

    /// @notice Returns the token symbol.
    /// @return The token symbol.
    function symbol() external view returns (string memory);

    /// @notice Returns the token decimals.
    /// @return The token decimals.
    function decimals() external view returns (uint8);

    /// @notice Returns the confidential total supply.
    /// @return The confidential total supply.
    function confidentialTotalSupply() external view returns (euint64);

    /// @notice Returns the confidential balance of `account`.
    /// @param account Account address.
    /// @return The confidential balance.
    function confidentialBalanceOf(address account) external view returns (euint64);

    /// @notice Returns true if `spender` is authorized to move funds for `holder`.
    /// @param holder Token holder.
    /// @param spender Spender/operator.
    /// @return True if authorized.
    function isOperator(address holder, address spender) external view returns (bool);

    /// @notice Sets `operator` authorization until `until`.
    /// @param operator Operator address.
    /// @param until Expiration timestamp (exclusive).
    function setOperator(address operator, uint48 until) external;

    /// @notice Transfers an encrypted input amount to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount to `to` and calls `onERC7984Received` on `to` if it is a contract.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` to `to` and calls `onERC7984Received` on `to` if it is a contract.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred);
}

/// @title IERC7984Receiver
/// @author Zama
/// @notice Receiver interface for the transfer-and-call pattern.
interface IERC7984Receiver {
    /// @notice Called by an ERC7984 token after `confidentialTransferAndCall`.
    /// @dev Must return `IERC7984Receiver.onERC7984Received.selector` to accept.
    /// @param operator The caller of the token transfer.
    /// @param from Original token sender.
    /// @param encryptedAmount Encrypted amount transferred.
    /// @param data Opaque data forwarded from the token call.
    /// @return The function selector on success.
    function onERC7984Received(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (bytes4);
}

/// @title ERC7984
/// @author Zama
/// @notice Minimal ERC7984-style confidential fungible token.
/// @dev This is a learning-focused implementation (not a production-ready token).
abstract contract ERC7984 is IERC7984, ZamaEthereumConfig {
    mapping(address holder => euint64 balance) private _balances;
    mapping(address holder => mapping(address operator => uint48)) private _operators;
    euint64 private _totalSupply;

    string private _name;
    string private _symbol;

    error ERC7984InvalidReceiver(address receiver);
    error ERC7984InvalidSender(address sender);
    error ERC7984UnauthorizedSpender(address holder, address spender);
    error ERC7984UnauthorizedUseOfEncryptedAmount(euint64 amount, address user);
    error ERC7984ReceiverRejected(address receiver);

    /// @notice Creates a confidential token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    constructor(string memory name_, string memory symbol_) {
        _name = name_;
        _symbol = symbol_;
    }

    /// @notice Returns the token name.
    /// @return The token name.
    function name() external view returns (string memory) {
        return _name;
    }

    /// @notice Returns the token symbol.
    /// @return The token symbol.
    function symbol() external view returns (string memory) {
        return _symbol;
    }

    /// @notice Returns the token decimals.
    /// @return The token decimals.
    function decimals() external pure returns (uint8) {
        return 6;
    }

    /// @notice Returns the confidential total supply.
    /// @return The confidential total supply.
    function confidentialTotalSupply() external view returns (euint64) {
        return _totalSupply;
    }

    /// @notice Returns the confidential balance of `account`.
    /// @param account Account address.
    /// @return The confidential balance.
    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    /// @notice Returns true if `spender` is authorized to move funds for `holder`.
    /// @param holder Token holder.
    /// @param spender Spender/operator.
    /// @return True if authorized.
    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp < _operators[holder][spender];
    }

    /// @notice Sets `operator` authorization until `until` (exclusive).
    /// @param operator Operator address.
    /// @param until Expiration timestamp (exclusive).
    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    /// @notice Transfers an encrypted input amount to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred) {
        return _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /// @notice Transfers `amount` to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        return _transfer(msg.sender, to, amount);
    }

    /// @notice Transfers an encrypted input amount from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred) {
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        return _transfer(from, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        return _transfer(from, to, amount);
    }

    /// @notice Transfers an encrypted input amount to `to` and calls `onERC7984Received` on `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred) {
        transferred = _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
        _checkOnTransferReceived(msg.sender, msg.sender, to, transferred, data);
    }

    /// @notice Transfers `amount` to `to` and calls `onERC7984Received` on `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        transferred = _transfer(msg.sender, to, amount);
        _checkOnTransferReceived(msg.sender, msg.sender, to, transferred, data);
    }

    /// @notice Transfers an encrypted input amount from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        transferred = _transfer(from, to, FHE.fromExternal(encryptedAmount, inputProof));
        _checkOnTransferReceived(msg.sender, from, to, transferred, data);
    }

    /// @notice Transfers `amount` from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        transferred = _transfer(from, to, amount);
        _checkOnTransferReceived(msg.sender, from, to, transferred, data);
    }

    /// @notice Requests public disclosure of an encrypted amount (public decryption).
    /// @dev The caller must have FHE permission on `encryptedAmount`.
    /// @param encryptedAmount Ciphertext handle.
    function requestDiscloseEncryptedAmount(euint64 encryptedAmount) external {
        if (!FHE.isAllowed(encryptedAmount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(encryptedAmount, msg.sender);
        }

        FHE.makePubliclyDecryptable(encryptedAmount);
    }

    /// @notice Verifies a public decryption proof and emits the clear amount.
    /// @param encryptedAmount Ciphertext handle.
    /// @param abiEncodedCleartext ABI-encoded clear value (uint64).
    /// @param decryptionProof KMS proof.
    function discloseEncryptedAmount(
        euint64 encryptedAmount,
        bytes calldata abiEncodedCleartext,
        bytes calldata decryptionProof
    ) external {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(encryptedAmount);
        FHE.checkSignatures(handles, abiEncodedCleartext, decryptionProof);

        uint64 cleartextAmount = abi.decode(abiEncodedCleartext, (uint64));
        emit AmountDisclosed(encryptedAmount, cleartextAmount);
    }

    /// @notice Mints `amount` tokens to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually minted.
    function _mint(address to, euint64 amount) internal returns (euint64 transferred) {
        if (to == address(0)) revert ERC7984InvalidReceiver(address(0));
        return _update(address(0), to, amount);
    }

    /// @notice Burns `amount` tokens from `from`.
    /// @param from Holder.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually burned.
    function _burn(address from, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0)) revert ERC7984InvalidSender(address(0));
        return _update(from, address(0), amount);
    }

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0)) revert ERC7984InvalidSender(address(0));
        if (to == address(0)) revert ERC7984InvalidReceiver(address(0));
        return _update(from, to, amount);
    }

    /// @notice If `to` is a contract, calls `onERC7984Received`.
    /// @param operator Caller of the transfer.
    /// @param from Token sender.
    /// @param to Token recipient.
    /// @param encryptedAmount Encrypted amount transferred.
    /// @param data Opaque calldata forwarded to the recipient.
    function _checkOnTransferReceived(
        address operator,
        address from,
        address to,
        euint64 encryptedAmount,
        bytes calldata data
    ) internal {
        if (to.code.length == 0) return;

        try IERC7984Receiver(to).onERC7984Received(operator, from, encryptedAmount, data) returns (bytes4 retval) {
            if (retval != IERC7984Receiver.onERC7984Received.selector) {
                revert ERC7984ReceiverRejected(to);
            }
        } catch {
            revert ERC7984ReceiverRejected(to);
        }
    }

    /// @notice Updates balances and total supply for mint/burn/transfer.
    /// @param from Sender (zero for mint).
    /// @param to Recipient (zero for burn).
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount effectively moved.
    function _update(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        // Mint
        if (from == address(0)) {
            euint64 newSupply = FHE.add(_totalSupply, amount);
            FHE.allowThis(newSupply);
            _totalSupply = newSupply;

            euint64 newToBal = FHE.add(_balances[to], amount);
            FHE.allowThis(newToBal);
            FHE.allow(newToBal, to);
            _balances[to] = newToBal;

            transferred = amount;
            FHE.allowThis(transferred);
            FHE.allow(transferred, to);
            emit ConfidentialTransfer(address(0), to, transferred);
            return transferred;
        }

        // Burn / Transfer
        euint64 fromBal = _balances[from];
        ebool ok = FHE.le(amount, fromBal);

        euint64 newFromBal = FHE.select(ok, FHE.sub(fromBal, amount), fromBal);
        FHE.allowThis(newFromBal);
        FHE.allow(newFromBal, from);
        _balances[from] = newFromBal;

        transferred = FHE.select(ok, amount, FHE.asEuint64(0));

        if (to == address(0)) {
            euint64 newSupply2 = FHE.sub(_totalSupply, transferred);
            FHE.allowThis(newSupply2);
            _totalSupply = newSupply2;
        } else {
            euint64 newToBal2 = FHE.add(_balances[to], transferred);
            FHE.allowThis(newToBal2);
            FHE.allow(newToBal2, to);
            _balances[to] = newToBal2;
        }

        FHE.allowThis(transferred);
        FHE.allow(transferred, from);
        if (to != address(0)) FHE.allow(transferred, to);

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

/// @custom:chapter swap-erc7984-to-erc7984
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo swap-erc7984-to-erc7984
/// @custom:order 40
/// @title ExampleERC7984Token
/// @author Zama
/// @notice Mintable ERC7984-style token for testing/demo purposes.
contract ExampleERC7984Token is ERC7984 {
    error NotOwner();
    address private _owner;

    /// @notice Creates a mintable ERC7984 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    constructor(string memory name_, string memory symbol_) ERC7984(name_, symbol_) {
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

{% tab title="SwapERC7984ToERC7984.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984, IERC7984Receiver} from "./ERC7984.sol";

/// @custom:chapter swap-erc7984-to-erc7984
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo swap-erc7984-to-erc7984
/// @custom:order 40
/// @title SwapERC7984ToERC7984
/// @author Zama
/// @notice 1:1 swap between two confidential ERC7984-style tokens.
/// @dev No public decryption is needed: the same encrypted amount can be used to transfer the output token.
///      IMPORTANT: In this learning-focused ERC7984 implementation, transfers may "silently fail" by transferring 0
///      if the sender has insufficient balance. This means the swap contract must be funded with enough tokenOut,
///      otherwise users could receive a 0-value transfer.
contract SwapERC7984ToERC7984 is ZamaEthereumConfig {
    IERC7984 private _tokenIn;
    IERC7984 private _tokenOut;

    /// @notice Emitted when a swap is executed.
    /// @param user Swap requester.
    /// @param encryptedAmount Encrypted amount paid.
    event Swapped(address indexed user, euint64 indexed encryptedAmount);

    error InvalidToken(address caller);

    /// @notice Creates a swap contract.
    /// @param tokenIn_ Confidential input token.
    /// @param tokenOut_ Confidential output token.
    constructor(IERC7984 tokenIn_, IERC7984 tokenOut_) {
        _tokenIn = tokenIn_;
        _tokenOut = tokenOut_;
    }

    /// @notice Returns the confidential input token.
    /// @return tokenIn_ Confidential token.
    function tokenIn() external view returns (IERC7984) {
        return _tokenIn;
    }

    /// @notice Returns the confidential output token.
    /// @return tokenOut_ Confidential token.
    function tokenOut() external view returns (IERC7984) {
        return _tokenOut;
    }

    /// @notice ERC7984 transfer-and-call hook.
    /// @param operator The caller of the token transfer.
    /// @param from Token sender.
    /// @param encryptedAmount Encrypted amount received.
    /// @param data Extra calldata.
    /// @return Selector on success.
    function onERC7984Received(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (bytes4) {
        operator;
        data;

        if (msg.sender != address(_tokenIn)) revert InvalidToken(msg.sender);

        // `encryptedAmount` was created in tokenIn; allow tokenOut to use it.
        FHE.allow(encryptedAmount, address(_tokenOut));
        euint64 paid = _tokenOut.confidentialTransfer(from, encryptedAmount);
        emit Swapped(from, paid);
        return IERC7984Receiver.onERC7984Received.selector;
    }
}

```

{% endtab %}

{% tab title="SwapERC7984ToERC7984.ts" %}

```typescript
/**
 * @title Swap ERC7984 → ERC7984
 * @chapter swap-erc7984-to-erc7984
 * @category ERC7984 (Confidential Tokens)
 * @repo swap-erc7984-to-erc7984
 * @order 40
 * @description Swap between two confidential tokens without public decryption.
 *
 * @doc Key Idea
 * When both sides are confidential, you can often avoid revealing amounts publicly—keep the flow encrypted end-to-end.
 */
import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import {
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
  SwapERC7984ToERC7984,
  SwapERC7984ToERC7984__factory,
} from "../types";

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const tokenA = (await tokenFactory.connect(deployer).deploy("Confidential Token A", "cTKA")) as ExampleERC7984Token;
  const tokenB = (await tokenFactory.connect(deployer).deploy("Confidential Token B", "cTKB")) as ExampleERC7984Token;

  const tokenAAddr = await tokenA.getAddress();
  const tokenBAddr = await tokenB.getAddress();

  const swapFactory = (await ethers.getContractFactory("SwapERC7984ToERC7984")) as SwapERC7984ToERC7984__factory;
  const swap = (await swapFactory.connect(deployer).deploy(tokenAAddr, tokenBAddr)) as SwapERC7984ToERC7984;
  const swapAddr = await swap.getAddress();

  return { signers: { deployer, alice, bob }, tokenA, tokenAAddr, tokenB, tokenBAddr, swap, swapAddr };
}

describe("Swap ERC7984 to ERC7984", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should swap ERC7984 to ERC7984 (1:1, atomic, no decryption)", async function () {
    const { signers, tokenA, tokenAAddr, tokenB, tokenBAddr, swapAddr } = await deployFixture();

    // Mint 100 Token A to Alice
    const mintInputA = await fhevm.createEncryptedInput(tokenAAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await tokenA.connect(signers.deployer).mint(signers.alice.address, mintInputA.handles[0], mintInputA.inputProof)
    ).wait();

    // Fund swap contract with 100 Token B
    const mintInputB = await fhevm.createEncryptedInput(tokenBAddr, signers.deployer.address).add64(100).encrypt();
    await (await tokenB.connect(signers.deployer).mint(swapAddr, mintInputB.handles[0], mintInputB.inputProof)).wait();

    // Alice swaps 3 Token A for Token B
    const enc3 = await fhevm.createEncryptedInput(tokenAAddr, signers.alice.address).add64(3).encrypt();
    await (
      await tokenA
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc3.handles[0], enc3.inputProof, "0x")
    ).wait();

    // Check Alice's Token A balance (100 - 3 = 97)
    const aBalEnc = await tokenA.confidentialBalanceOf(signers.alice.address);
    const aBal = await fhevm.userDecryptEuint(FhevmType.euint64, aBalEnc, tokenAAddr, signers.alice);
    expect(aBal).to.eq(97);

    // Check Alice's Token B balance (0 + 3 = 3)
    const bBalEnc = await tokenB.confidentialBalanceOf(signers.alice.address);
    const bBal = await fhevm.userDecryptEuint(FhevmType.euint64, bBalEnc, tokenBAddr, signers.alice);
    expect(bBal).to.eq(3);
  });

  it("should handle multiple swaps", async function () {
    const { signers, tokenA, tokenAAddr, tokenB, tokenBAddr, swapAddr } = await deployFixture();

    // Mint 100 Token A to Alice
    const mintInputA = await fhevm.createEncryptedInput(tokenAAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await tokenA.connect(signers.deployer).mint(signers.alice.address, mintInputA.handles[0], mintInputA.inputProof)
    ).wait();

    // Fund swap contract with 100 Token B
    const mintInputB = await fhevm.createEncryptedInput(tokenBAddr, signers.deployer.address).add64(100).encrypt();
    await (await tokenB.connect(signers.deployer).mint(swapAddr, mintInputB.handles[0], mintInputB.inputProof)).wait();

    // Swap 10
    const enc10 = await fhevm.createEncryptedInput(tokenAAddr, signers.alice.address).add64(10).encrypt();
    await (
      await tokenA
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc10.handles[0], enc10.inputProof, "0x")
    ).wait();

    // Swap 20 more
    const enc20 = await fhevm.createEncryptedInput(tokenAAddr, signers.alice.address).add64(20).encrypt();
    await (
      await tokenA
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc20.handles[0], enc20.inputProof, "0x")
    ).wait();

    // Check Alice's Token A balance (100 - 10 - 20 = 70)
    const aBalEnc = await tokenA.confidentialBalanceOf(signers.alice.address);
    const aBal = await fhevm.userDecryptEuint(FhevmType.euint64, aBalEnc, tokenAAddr, signers.alice);
    expect(aBal).to.eq(70);

    // Check Alice's Token B balance (0 + 10 + 20 = 30)
    const bBalEnc = await tokenB.confidentialBalanceOf(signers.alice.address);
    const bBal = await fhevm.userDecryptEuint(FhevmType.euint64, bBalEnc, tokenBAddr, signers.alice);
    expect(bBal).to.eq(30);
  });

  it("should reject swap from wrong token", async function () {
    const { signers, tokenB, tokenBAddr, swapAddr } = await deployFixture();

    // Mint Token B to Alice (instead of Token A)
    const mintInputB = await fhevm.createEncryptedInput(tokenBAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await tokenB.connect(signers.deployer).mint(signers.alice.address, mintInputB.handles[0], mintInputB.inputProof)
    ).wait();

    // Fund swap with Token B
    const fundB = await fhevm.createEncryptedInput(tokenBAddr, signers.deployer.address).add64(100).encrypt();
    await (await tokenB.connect(signers.deployer).mint(swapAddr, fundB.handles[0], fundB.inputProof)).wait();

    // Alice tries to swap Token B (but swap expects Token A)
    const enc5 = await fhevm.createEncryptedInput(tokenBAddr, signers.alice.address).add64(5).encrypt();

    await expect(
      tokenB
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc5.handles[0], enc5.inputProof, "0x"),
    )
      .to.be.revertedWithCustomError(tokenB, "ERC7984ReceiverRejected")
      .withArgs(swapAddr);
  });
});

```

{% endtab %}

{% endtabs %}

</details>
