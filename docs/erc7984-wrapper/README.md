# ERC7984 Wrapper (ERC7984 ↔ ERC20)

Wrap a public ERC20 into a confidential ERC7984-style token, then unwrap back with controlled disclosure.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example erc7984-wrapper output/erc7984-wrapper
```

Then inside the generated repo:

```bash
cd output/erc7984-wrapper
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Why This Is Tricky

Wrapping/unwrapping often requires *some* public information (e.g., ERC20 balances).
Keep decryption paths explicit and minimize what becomes public.

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="ERC20ToERC7984Wrapper.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

/* solhint-disable gas-indexed-events */

import {FHE, externalEuint64, euint64} from "@fhevm/solidity/lib/FHE.sol";

import {ERC7984} from "./ERC7984.sol";

/// @title IERC20Metadata (minimal)
/// @author Zama
/// @notice Minimal ERC20 interface (plus `decimals`) used by this example.
interface IERC20Metadata {
    /// @notice Returns the token decimals.
    /// @return The token decimals.
    function decimals() external view returns (uint8);

    /// @notice Returns the balance of `account`.
    /// @param account Account address.
    /// @return The account balance.
    function balanceOf(address account) external view returns (uint256);

    /// @notice Transfers `value` tokens to `to`.
    /// @param to Recipient.
    /// @param value Amount.
    /// @return True on success.
    function transfer(address to, uint256 value) external returns (bool);

    /// @notice Transfers `value` tokens from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param value Amount.
    /// @return True on success.
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

/// @custom:chapter erc7984-wrapper
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo erc7984-wrapper
/// @custom:order 20
/// @title ERC20ToERC7984Wrapper
/// @author Zama
/// @notice Wraps a public ERC20 into a confidential ERC7984-style token.
/// @dev This wrapper is conceptually similar to OpenZeppelin's `ERC7984ERC20Wrapper`:
///      - Wrap (deposit) is a single-step flow: the ERC20 amount is public anyway.
///      - Unwrap (withdraw) is a 2-step flow: ERC7984 amount must be publicly decrypted to release ERC20.
contract ERC20ToERC7984Wrapper is ERC7984 {
    struct PendingUnwrap {
        address user;
        bool finalized;
        euint64 encryptedAmount;
    }

    IERC20Metadata private _underlying;
    uint64 private _rate;

    uint256 private _unwrapId;
    mapping(uint256 unwrapId => PendingUnwrap unwrap_) private _pending;

    /// @notice Emitted after a successful wrap (ERC20 deposit -> ERC7984 mint).
    /// @param from Depositor.
    /// @param to Recipient of the confidential balance.
    /// @param underlyingAmount ERC20 amount deposited (base units).
    /// @param wrappedAmount ERC7984 amount minted (token units, 6 decimals).
    event Wrapped(address indexed from, address indexed to, uint256 underlyingAmount, uint64 wrappedAmount);

    /// @notice Emitted when an unwrap is requested and the ciphertext is made publicly decryptable.
    /// @param unwrapId Unwrap id.
    /// @param user Unwrap requester.
    /// @param encryptedAmount Ciphertext handle (ERC7984 amount).
    event UnwrapRequested(uint256 indexed unwrapId, address indexed user, euint64 indexed encryptedAmount);

    /// @notice Emitted when an unwrap is finalized and ERC20 is released.
    /// @param unwrapId Unwrap id.
    /// @param user Unwrap requester.
    /// @param clearWrappedAmount Clear ERC7984 amount burned (token units).
    /// @param underlyingAmount ERC20 amount transferred (base units).
    event Unwrapped(
        uint256 indexed unwrapId,
        address indexed user,
        uint64 clearWrappedAmount,
        uint256 underlyingAmount
    );

    error UnsupportedUnderlyingDecimals(uint8 decimals);
    error InvalidUnderlyingAmount(uint256 amount, uint64 rate);
    error AmountTooLarge(uint256 amount);

    error InvalidUnwrapId(uint256 unwrapId);
    error UnwrapAlreadyFinalized(uint256 unwrapId);
    error NotUnwrapOwner(uint256 unwrapId);

    error ERC20TransferFailed();

    /// @notice Creates a new wrapper token.
    /// @param underlying_ Underlying ERC20 token to wrap.
    /// @param name_ Wrapper token name.
    /// @param symbol_ Wrapper token symbol.
    constructor(IERC20Metadata underlying_, string memory name_, string memory symbol_) ERC7984(name_, symbol_) {
        _underlying = underlying_;
        uint8 underlyingDecimals = underlying_.decimals();
        uint8 wrappedDecimals = 6;

        // This example uses a fixed 6-decimals ERC7984 token, so we require an ERC20 with >= 6 decimals.
        if (underlyingDecimals < wrappedDecimals) revert UnsupportedUnderlyingDecimals(underlyingDecimals);

        _rate = _pow10(underlyingDecimals - wrappedDecimals);
    }

    /// @notice Returns the underlying ERC20 token address.
    /// @return The underlying token.
    function underlying() external view returns (IERC20Metadata) {
        return _underlying;
    }

    /// @notice Conversion rate from ERC7984 units to underlying base units.
    /// @dev `underlyingAmount = wrappedAmount * rate`.
    /// @return The rate.
    function rate() external view returns (uint64) {
        return _rate;
    }

    /// @notice Wraps ERC20 into confidential token.
    /// @param underlyingAmount Amount to deposit in underlying base units.
    function wrap(uint256 underlyingAmount) external {
        wrapTo(msg.sender, underlyingAmount);
    }

    /// @notice Wraps ERC20 into confidential token for a chosen recipient.
    /// @param to Recipient of the confidential balance.
    /// @param underlyingAmount Amount to deposit in underlying base units.
    function wrapTo(address to, uint256 underlyingAmount) public {
        if (underlyingAmount % _rate != 0) revert InvalidUnderlyingAmount(underlyingAmount, _rate);

        uint256 wrappedAmount256 = underlyingAmount / _rate;
        if (wrappedAmount256 > type(uint64).max) revert AmountTooLarge(wrappedAmount256);
        uint64 wrappedAmount = uint64(wrappedAmount256);

        if (!_underlying.transferFrom(msg.sender, address(this), underlyingAmount)) revert ERC20TransferFailed();

        euint64 encrypted = FHE.asEuint64(wrappedAmount);
        _mint(to, encrypted);
        emit Wrapped(msg.sender, to, underlyingAmount, wrappedAmount);
    }

    /// @notice Requests an unwrap: burns a confidential amount and starts the public decryption flow.
    /// @dev This is the privacy-reducing step: it opts the ciphertext into public decryption.
    /// @param encryptedAmount Encrypted unwrap amount (external input).
    /// @param inputProof Proof for the encrypted input.
    /// @return unwrapId New unwrap id.
    function requestUnwrap(
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (uint256 unwrapId) {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);

        _burn(msg.sender, amount);

        unwrapId = ++_unwrapId;
        _pending[unwrapId] = PendingUnwrap({user: msg.sender, encryptedAmount: amount, finalized: false});

        FHE.makePubliclyDecryptable(amount);
        emit UnwrapRequested(unwrapId, msg.sender, amount);
    }

    /// @notice Finalizes an unwrap: verifies a public decryption proof and releases the underlying ERC20.
    /// @param unwrapId Unwrap id returned by the UnwrapRequested event.
    /// @param abiEncodedClearWrappedAmount ABI-encoded uint64 clear wrapped amount.
    /// @param decryptionProof KMS proof.
    function finalizeUnwrap(
        uint256 unwrapId,
        bytes calldata abiEncodedClearWrappedAmount,
        bytes calldata decryptionProof
    ) external {
        PendingUnwrap storage u = _pending[unwrapId];
        if (u.user == address(0)) revert InvalidUnwrapId(unwrapId);
        if (u.finalized) revert UnwrapAlreadyFinalized(unwrapId);
        if (u.user != msg.sender) revert NotUnwrapOwner(unwrapId);

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(u.encryptedAmount);
        FHE.checkSignatures(handles, abiEncodedClearWrappedAmount, decryptionProof);

        uint64 clearWrapped = abi.decode(abiEncodedClearWrappedAmount, (uint64));
        uint256 underlyingAmount = uint256(clearWrapped) * uint256(_rate);

        u.finalized = true;
        if (!_underlying.transfer(u.user, underlyingAmount)) revert ERC20TransferFailed();

        emit Unwrapped(unwrapId, u.user, clearWrapped, underlyingAmount);
    }

    /// @notice Returns pending unwrap info.
    /// @param unwrapId Unwrap id.
    /// @return user Unwrap requester.
    /// @return encryptedAmount Ciphertext handle (wrapped amount).
    /// @return finalized Whether already finalized.
    function pendingUnwrap(
        uint256 unwrapId
    ) external view returns (address user, euint64 encryptedAmount, bool finalized) {
        PendingUnwrap storage u = _pending[unwrapId];
        return (u.user, u.encryptedAmount, u.finalized);
    }

    /// @notice Returns `10 ** exp` as a uint64.
    /// @param exp Exponent.
    /// @return The power of ten.
    function _pow10(uint8 exp) private pure returns (uint64) {
        uint64 result = 1;
        for (uint8 i = 0; i < exp; ++i) {
            result *= 10;
        }
        return result;
    }
}

```

{% endtab %}

{% tab title="ERC7984.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, externalEuint64, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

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

/// @custom:chapter erc7984-wrapper
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo erc7984-wrapper
/// @custom:order 20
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

/// @custom:chapter erc7984-wrapper
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo erc7984-wrapper
/// @custom:order 20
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

{% tab title="ExampleERC20Token.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ExampleERC20} from "./ExampleERC20.sol";

/// @custom:chapter erc7984-wrapper
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo erc7984-wrapper
/// @custom:order 20
/// @title ExampleERC20Token
/// @author Zama
/// @notice Mintable ERC20 used as an underlying asset for the wrapper example.
contract ExampleERC20Token is ExampleERC20 {
    error NotOwner();

    address private _owner;

    /// @notice Creates a mintable ERC20 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    /// @param decimals_ Token decimals.
    constructor(string memory name_, string memory symbol_, uint8 decimals_) ExampleERC20(name_, symbol_, decimals_) {
        _owner = msg.sender;
    }

    /// @notice Returns the token owner.
    /// @return The owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Mints tokens to `to`.
    /// @dev For demo/testing only.
    /// @param to Recipient.
    /// @param value Amount in underlying base units.
    function mint(address to, uint256 value) external {
        if (msg.sender != _owner) revert NotOwner();
        _mint(to, value);
    }
}

```

{% endtab %}

{% tab title="ERC7984Wrapper.ts" %}

```typescript
/**
 * @title ERC7984 Wrapper (ERC7984 ↔ ERC20)
 * @chapter erc7984-wrapper
 * @category ERC7984 (Confidential Tokens)
 * @repo erc7984-wrapper
 * @order 20
 * @description Wrap a public ERC20 into a confidential ERC7984-style token, then unwrap back with controlled disclosure.
 *
 * @doc Why This Is Tricky
 * Wrapping/unwrapping often requires *some* public information (e.g., ERC20 balances).
 * Keep decryption paths explicit and minimize what becomes public.
 */
import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import {
  ERC20ToERC7984Wrapper,
  ERC20ToERC7984Wrapper__factory,
  ExampleERC20Token,
  ExampleERC20Token__factory,
} from "../types";

const TOKEN_DECIMALS = 18;

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC20Token")) as ExampleERC20Token__factory;
  const token = (await tokenFactory
    .connect(deployer)
    .deploy("Example ERC20", "TKN", TOKEN_DECIMALS)) as ExampleERC20Token;
  const tokenAddr = await token.getAddress();

  const wrapperFactory = (await ethers.getContractFactory("ERC20ToERC7984Wrapper")) as ERC20ToERC7984Wrapper__factory;
  const wrapper = (await wrapperFactory
    .connect(deployer)
    .deploy(tokenAddr, "Confidential Wrapped TKN", "cwTKN")) as ERC20ToERC7984Wrapper;
  const wrapperAddr = await wrapper.getAddress();

  return { signers: { deployer, alice, bob }, token, tokenAddr, wrapper, wrapperAddr };
}

describe("ERC20 to ERC7984 Wrapper", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should wrap ERC20 into a confidential ERC7984 balance (single-step)", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const hundred = ethers.parseUnits("100", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, hundred)).wait();

    const ten = ethers.parseUnits("10", TOKEN_DECIMALS);
    await (await token.connect(signers.alice).approve(wrapperAddr, ten)).wait();
    await (await wrapper.connect(signers.alice).wrap(ten)).wait();

    expect(await token.balanceOf(wrapperAddr)).to.eq(ten);

    const encryptedBal = await wrapper.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBal, wrapperAddr, signers.alice);

    const rate: bigint = await wrapper.rate();
    expect(clearBal).to.eq(ten / rate);
  });

  it("should unwrap back to ERC20 (2-step: request + finalize)", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const hundred = ethers.parseUnits("100", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, hundred)).wait();

    const ten = ethers.parseUnits("10", TOKEN_DECIMALS);
    await (await token.connect(signers.alice).approve(wrapperAddr, ten)).wait();
    await (await wrapper.connect(signers.alice).wrap(ten)).wait();

    const rate: bigint = await wrapper.rate();
    const underlyingUnwrap = ethers.parseUnits("4", TOKEN_DECIMALS);
    const wrappedUnwrap = underlyingUnwrap / rate;

    const unwrapInput = await fhevm
      .createEncryptedInput(wrapperAddr, signers.alice.address)
      .add64(Number(wrappedUnwrap))
      .encrypt();

    await (await wrapper.connect(signers.alice).requestUnwrap(unwrapInput.handles[0], unwrapInput.inputProof)).wait();

    const [, encryptedAmount] = await wrapper.pendingUnwrap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([encryptedAmount]);
    await (
      await wrapper
        .connect(signers.alice)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof)
    ).wait();

    expect(await token.balanceOf(wrapperAddr)).to.eq(ten - underlyingUnwrap);
    expect(await token.balanceOf(signers.alice.address)).to.eq(hundred - ten + underlyingUnwrap);

    const encryptedBal = await wrapper.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBal, wrapperAddr, signers.alice);
    expect(clearBal).to.eq((ten - underlyingUnwrap) / rate);
  });

  it("should reject finalize unwrap from non-owner", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const hundred = ethers.parseUnits("100", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, hundred)).wait();

    const ten = ethers.parseUnits("10", TOKEN_DECIMALS);
    await (await token.connect(signers.alice).approve(wrapperAddr, ten)).wait();
    await (await wrapper.connect(signers.alice).wrap(ten)).wait();

    const rate: bigint = await wrapper.rate();
    const underlyingUnwrap = ethers.parseUnits("4", TOKEN_DECIMALS);
    const wrappedUnwrap = underlyingUnwrap / rate;

    const unwrapInput = await fhevm
      .createEncryptedInput(wrapperAddr, signers.alice.address)
      .add64(Number(wrappedUnwrap))
      .encrypt();

    await (await wrapper.connect(signers.alice).requestUnwrap(unwrapInput.handles[0], unwrapInput.inputProof)).wait();

    const [, encryptedAmount] = await wrapper.pendingUnwrap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([encryptedAmount]);

    await expect(
      wrapper
        .connect(signers.bob)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(wrapper, "NotUnwrapOwner");
  });

  it("should reject double finalize unwrap", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const hundred = ethers.parseUnits("100", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, hundred)).wait();

    const ten = ethers.parseUnits("10", TOKEN_DECIMALS);
    await (await token.connect(signers.alice).approve(wrapperAddr, ten)).wait();
    await (await wrapper.connect(signers.alice).wrap(ten)).wait();

    const rate: bigint = await wrapper.rate();
    const underlyingUnwrap = ethers.parseUnits("4", TOKEN_DECIMALS);
    const wrappedUnwrap = underlyingUnwrap / rate;

    const unwrapInput = await fhevm
      .createEncryptedInput(wrapperAddr, signers.alice.address)
      .add64(Number(wrappedUnwrap))
      .encrypt();

    await (await wrapper.connect(signers.alice).requestUnwrap(unwrapInput.handles[0], unwrapInput.inputProof)).wait();

    const [, encryptedAmount] = await wrapper.pendingUnwrap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([encryptedAmount]);

    await (
      await wrapper
        .connect(signers.alice)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof)
    ).wait();

    await expect(
      wrapper
        .connect(signers.alice)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(wrapper, "UnwrapAlreadyFinalized");
  });

  it("should reject wrap amounts not divisible by rate", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const one = ethers.parseUnits("1", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, one + 1n)).wait();
    await (await token.connect(signers.alice).approve(wrapperAddr, one + 1n)).wait();

    await expect(wrapper.connect(signers.alice).wrap(one + 1n)).to.be.revertedWithCustomError(
      wrapper,
      "InvalidUnderlyingAmount",
    );
  });
});

```

{% endtab %}

{% endtabs %}

</details>
