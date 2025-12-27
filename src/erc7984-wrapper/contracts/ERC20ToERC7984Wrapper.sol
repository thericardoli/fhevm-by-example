// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

/* solhint-disable gas-indexed-events */

import {FHE, externalEuint64, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title IERC20Metadata (minimal)
/// @author thericardoli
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

/// @title ERC20ToERC7984Wrapper
/// @author thericardoli
/// @notice Wraps a public ERC20 into a confidential ERC7984-style token.
/// @dev This wrapper is conceptually similar to OpenZeppelin's `ERC7984ERC20Wrapper`:
///      - Wrap (deposit) is a single-step flow: the ERC20 amount is public anyway.
///      - Unwrap (withdraw) is a 2-step flow: ERC7984 amount must be publicly decrypted to release ERC20.
contract ERC20ToERC7984Wrapper is ERC7984, ZamaEthereumConfig {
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
    constructor(IERC20Metadata underlying_, string memory name_, string memory symbol_) ERC7984(name_, symbol_, "") {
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
