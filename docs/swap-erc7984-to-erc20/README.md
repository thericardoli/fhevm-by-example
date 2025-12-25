# Swap ERC7984 → ERC20

Swap a confidential amount into a public ERC20 payout using a two-step flow with public decryption.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example swap-erc7984-to-erc20 output/swap-erc7984-to-erc20
```

Then inside the generated repo:

```bash
cd output/swap-erc7984-to-erc20
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Takeaway

Anytime you bridge confidential → public, be explicit about what gets revealed and when, and validate proofs carefully.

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

/// @custom:chapter swap-erc7984-to-erc20
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo swap-erc7984-to-erc20
/// @custom:order 30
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

{% tab title="ExampleERC20.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

/* solhint-disable gas-indexed-events */

/// @custom:chapter swap-erc7984-to-erc20
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo swap-erc7984-to-erc20
/// @custom:order 30
/// @title ExampleERC20
/// @author Zama
/// @notice Minimal ERC20 used by the confidential-contract example.
contract ExampleERC20 {
    error ERC20ZeroAddress();
    error ERC20InsufficientBalance(address from);
    error ERC20InsufficientAllowance(address spender);

    /// @notice Emitted when tokens are moved from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param value Amount transferred.
    event Transfer(address indexed from, address indexed to, uint256 value);

    /// @notice Emitted when `owner` sets an allowance for `spender`.
    /// @param owner Token owner.
    /// @param spender Approved spender.
    /// @param value Allowance amount.
    event Approval(address indexed owner, address indexed spender, uint256 value);

    string private _name;
    string private _symbol;
    uint8 private _decimals;

    uint256 private _totalSupply;
    mapping(address account => uint256 balance) private _balances;
    mapping(address owner => mapping(address spender => uint256 allowance)) private _allowances;

    /// @notice Creates an ERC20 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    /// @param decimals_ Token decimals.
    constructor(string memory name_, string memory symbol_, uint8 decimals_) {
        _name = name_;
        _symbol = symbol_;
        _decimals = decimals_;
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
    function decimals() external view returns (uint8) {
        return _decimals;
    }

    /// @notice Returns the total supply.
    /// @return The total supply.
    function totalSupply() external view returns (uint256) {
        return _totalSupply;
    }

    /// @notice Returns the balance of `account`.
    /// @param account Account address.
    /// @return The account balance.
    function balanceOf(address account) external view returns (uint256) {
        return _balances[account];
    }

    /// @notice Returns the allowance from `owner` to `spender`.
    /// @param owner Token owner.
    /// @param spender Approved spender.
    /// @return The allowance amount.
    function allowance(address owner, address spender) external view returns (uint256) {
        return _allowances[owner][spender];
    }

    /// @notice Transfers `value` tokens to `to`.
    /// @param to Recipient address.
    /// @param value Amount to transfer.
    /// @return True on success.
    function transfer(address to, uint256 value) external returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    /// @notice Approves `spender` to spend up to `value` tokens.
    /// @param spender Spender address.
    /// @param value Allowance amount.
    /// @return True on success.
    function approve(address spender, uint256 value) external returns (bool) {
        if (spender == address(0)) revert ERC20ZeroAddress();
        _allowances[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    /// @notice Transfers `value` tokens from `from` to `to` using the caller's allowance.
    /// @param from Sender address.
    /// @param to Recipient address.
    /// @param value Amount to transfer.
    /// @return True on success.
    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = _allowances[from][msg.sender];
        if (allowed < value) revert ERC20InsufficientAllowance(msg.sender);
        unchecked {
            _allowances[from][msg.sender] = allowed - value;
        }
        _transfer(from, to, value);
        return true;
    }

    /// @notice Internal transfer.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param value Amount.
    function _transfer(address from, address to, uint256 value) internal {
        if (from == address(0) || to == address(0)) revert ERC20ZeroAddress();
        uint256 bal = _balances[from];
        if (bal < value) revert ERC20InsufficientBalance(from);
        unchecked {
            _balances[from] = bal - value;
            _balances[to] += value;
        }
        emit Transfer(from, to, value);
    }

    /// @notice Internal mint.
    /// @param to Recipient.
    /// @param value Amount.
    function _mint(address to, uint256 value) internal {
        if (to == address(0)) revert ERC20ZeroAddress();
        _totalSupply += value;
        _balances[to] += value;
        emit Transfer(address(0), to, value);
    }

    /// @notice Internal burn.
    /// @param from Holder.
    /// @param value Amount.
    function _burn(address from, uint256 value) internal {
        if (from == address(0)) revert ERC20ZeroAddress();
        uint256 bal = _balances[from];
        if (bal < value) revert ERC20InsufficientBalance(from);
        unchecked {
            _balances[from] = bal - value;
            _totalSupply -= value;
        }
        emit Transfer(from, address(0), value);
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

/// @custom:chapter swap-erc7984-to-erc20
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo swap-erc7984-to-erc20
/// @custom:order 30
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

{% tab title="ExamplePaymentERC20.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ExampleERC20} from "./ExampleERC20.sol";

/// @custom:chapter swap-erc7984-to-erc20
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo swap-erc7984-to-erc20
/// @custom:order 30
/// @title ExamplePaymentERC20
/// @author Zama
/// @notice Mintable ERC20 used as the swap payout token in this example.
contract ExamplePaymentERC20 is ExampleERC20 {
    error NotOwner();
    address private _owner;

    /// @notice Creates the payment token.
    constructor() ExampleERC20("Example Payment Token", "PAY", 6) {
        _owner = msg.sender;
    }

    /// @notice Returns the token owner.
    /// @return The owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Mints ERC20 to `to`.
    /// @param to Recipient.
    /// @param value Amount to mint.
    function mint(address to, uint256 value) external {
        if (msg.sender != _owner) revert NotOwner();
        _mint(to, value);
    }
}

```

{% endtab %}

{% tab title="SwapERC7984ToERC20.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984, IERC7984Receiver} from "./ERC7984.sol";
import {ExampleERC20} from "./ExampleERC20.sol";

/// @custom:chapter swap-erc7984-to-erc20
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo swap-erc7984-to-erc20
/// @custom:order 30
/// @title SwapERC7984ToERC20
/// @author Zama
/// @notice 2-step swap from confidential ERC7984 token to public ERC20.
/// @dev Uses public decryption + on-chain proof verification.
contract SwapERC7984ToERC20 is ZamaEthereumConfig {
    struct PendingSwap {
        address user;
        bool finalized;
        euint64 encryptedAmount;
    }

    IERC7984 private _tokenIn;
    ExampleERC20 private _tokenOut;

    uint256 private _swapId;
    mapping(uint256 swapId => PendingSwap swap) private _pending;

    /// @notice Emitted when a swap is requested and the ciphertext is made publicly decryptable.
    /// @param swapId Swap id.
    /// @param user Swap requester.
    /// @param encryptedAmount Ciphertext handle.
    event SwapRequested(uint256 indexed swapId, address indexed user, euint64 indexed encryptedAmount);

    /// @notice Emitted when a swap is finalized.
    /// @param swapId Swap id.
    /// @param user Swap requester.
    /// @param clearAmount Clear amount paid.
    event Swapped(uint256 indexed swapId, address indexed user, uint64 indexed clearAmount);

    error InvalidSwapId(uint256 swapId);
    error SwapAlreadyFinalized(uint256 swapId);
    error NotSwapOwner(uint256 swapId);
    error InvalidToken(address caller);

    /// @notice Creates a swap contract.
    /// @param tokenIn_ Confidential input token.
    /// @param tokenOut_ Public output token.
    constructor(IERC7984 tokenIn_, ExampleERC20 tokenOut_) {
        _tokenIn = tokenIn_;
        _tokenOut = tokenOut_;
    }

    /// @notice Returns the confidential input token.
    /// @return tokenIn_ Confidential token.
    function tokenIn() external view returns (IERC7984) {
        return _tokenIn;
    }

    /// @notice Returns the public output token.
    /// @return tokenOut_ Public token.
    function tokenOut() external view returns (ExampleERC20) {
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

        uint256 swapId = ++_swapId;
        _pending[swapId] = PendingSwap({user: from, encryptedAmount: encryptedAmount, finalized: false});

        FHE.makePubliclyDecryptable(encryptedAmount);
        emit SwapRequested(swapId, from, encryptedAmount);
        return IERC7984Receiver.onERC7984Received.selector;
    }

    /// @notice Finalizes a swap by verifying the decryption proof and paying out ERC20 1:1.
    /// @param swapId Swap id.
    /// @param abiEncodedClearAmount ABI-encoded uint64 clear amount.
    /// @param decryptionProof KMS proof.
    function finalizeSwap(
        uint256 swapId,
        bytes calldata abiEncodedClearAmount,
        bytes calldata decryptionProof
    ) external {
        PendingSwap storage s = _pending[swapId];
        if (s.user == address(0)) revert InvalidSwapId(swapId);
        if (s.finalized) revert SwapAlreadyFinalized(swapId);
        if (s.user != msg.sender) revert NotSwapOwner(swapId);

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(s.encryptedAmount);
        FHE.checkSignatures(handles, abiEncodedClearAmount, decryptionProof);

        uint64 clear = abi.decode(abiEncodedClearAmount, (uint64));
        s.finalized = true;

        // 1:1 payout (decimals aligned to 6 in this example).
        _tokenOut.transfer(msg.sender, uint256(clear));
        emit Swapped(swapId, msg.sender, clear);
    }

    /// @notice Returns pending swap info.
    /// @param swapId Swap id.
    /// @return user Swap requester.
    /// @return encryptedAmount Ciphertext handle.
    /// @return finalized Whether already finalized.
    function pendingSwap(uint256 swapId) external view returns (address user, euint64 encryptedAmount, bool finalized) {
        PendingSwap storage s = _pending[swapId];
        return (s.user, s.encryptedAmount, s.finalized);
    }
}

```

{% endtab %}

{% tab title="SwapERC7984ToERC20.ts" %}

```typescript
/**
 * @title Swap ERC7984 → ERC20
 * @chapter swap-erc7984-to-erc20
 * @category ERC7984 (Confidential Tokens)
 * @repo swap-erc7984-to-erc20
 * @order 30
 * @description Swap a confidential amount into a public ERC20 payout using a two-step flow with public decryption.
 *
 * @doc Takeaway
 * Anytime you bridge confidential → public, be explicit about what gets revealed and when, and validate proofs carefully.
 */
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers as EthersT } from "ethers";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import {
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
  ExamplePaymentERC20,
  ExamplePaymentERC20__factory,
  SwapERC7984ToERC20,
  SwapERC7984ToERC20__factory,
} from "../types";

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN")) as ExampleERC7984Token;
  const tokenAddr = await token.getAddress();

  const payFactory = (await ethers.getContractFactory("ExamplePaymentERC20")) as ExamplePaymentERC20__factory;
  const pay = (await payFactory.connect(deployer).deploy()) as ExamplePaymentERC20;
  const payAddr = await pay.getAddress();

  const swapFactory = (await ethers.getContractFactory("SwapERC7984ToERC20")) as SwapERC7984ToERC20__factory;
  const swap = (await swapFactory.connect(deployer).deploy(tokenAddr, payAddr)) as SwapERC7984ToERC20;
  const swapAddr = await swap.getAddress();

  return { signers: { deployer, alice, bob }, token, tokenAddr, pay, payAddr, swap, swapAddr };
}

describe("Swap ERC7984 to ERC20", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should swap ERC7984 to ERC20 (request + finalize)", async function () {
    const { signers, token, tokenAddr, pay, swap, swapAddr } = await deployFixture();

    // Mint 100 cTKN to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Fund swap contract with PAY tokens
    await (await pay.connect(signers.deployer).mint(swapAddr, 1_000)).wait();

    // Step 1: Alice requests swap by transferring 7 cTKN to swap contract
    const enc7 = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(7).encrypt();
    await (
      await token
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc7.handles[0], enc7.inputProof, "0x")
    ).wait();

    // Check pending swap
    const [swapUser, swapEncryptedAmount] = await swap.pendingSwap(1);
    expect(swapUser).to.eq(signers.alice.address);

    // Step 2: Finalize with public decryption proof
    const publicDecryptResults = await fhevm.publicDecrypt([swapEncryptedAmount]);
    await (
      await swap
        .connect(signers.alice)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof)
    ).wait();

    // Check Alice received 7 PAY tokens
    expect(await pay.balanceOf(signers.alice.address)).to.eq(7);
  });

  it("should reject swap with invalid decryption proof", async function () {
    const { signers, token, tokenAddr, pay, swap, swapAddr } = await deployFixture();

    // Mint and request swap
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();
    await (await pay.connect(signers.deployer).mint(swapAddr, 1_000)).wait();

    const enc7 = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(7).encrypt();
    await (
      await token
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc7.handles[0], enc7.inputProof, "0x")
    ).wait();

    const [, swapEncryptedAmount] = await swap.pendingSwap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([swapEncryptedAmount]);

    // Tamper with the proof
    await expect(
      swap
        .connect(signers.alice)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof + "dead"),
    ).to.be.revertedWithCustomError(
      { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
      "KMSInvalidSigner",
    );
  });

  it("should reject finalize from non-owner", async function () {
    const { signers, token, tokenAddr, pay, swap, swapAddr } = await deployFixture();

    // Mint and request swap as Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();
    await (await pay.connect(signers.deployer).mint(swapAddr, 1_000)).wait();

    const enc7 = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(7).encrypt();
    await (
      await token
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc7.handles[0], enc7.inputProof, "0x")
    ).wait();

    const [, swapEncryptedAmount] = await swap.pendingSwap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([swapEncryptedAmount]);

    // Bob tries to finalize Alice's swap (should fail)
    await expect(
      swap
        .connect(signers.bob)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(swap, "NotSwapOwner");
  });

  it("should reject double finalize", async function () {
    const { signers, token, tokenAddr, pay, swap, swapAddr } = await deployFixture();

    // Mint and request swap
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();
    await (await pay.connect(signers.deployer).mint(swapAddr, 1_000)).wait();

    const enc7 = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(7).encrypt();
    await (
      await token
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc7.handles[0], enc7.inputProof, "0x")
    ).wait();

    const [, swapEncryptedAmount] = await swap.pendingSwap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([swapEncryptedAmount]);

    // First finalize succeeds
    await (
      await swap
        .connect(signers.alice)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof)
    ).wait();

    // Second finalize should fail
    await expect(
      swap
        .connect(signers.alice)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(swap, "SwapAlreadyFinalized");
  });
});

```

{% endtab %}

{% endtabs %}

</details>
