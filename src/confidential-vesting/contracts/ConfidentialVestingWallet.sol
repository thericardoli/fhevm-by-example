// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, externalEuint64, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

/// @custom:chapter confidential-vesting
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo confidential-vesting
/// @custom:order 45
/// @title ConfidentialVestingWallet
/// @author Zama
/// @notice Linear vesting for an ERC7984-style confidential token.
/// @dev The vesting math is done on encrypted values using FHE.mul / FHE.div with clear constants.
contract ConfidentialVestingWallet is ZamaEthereumConfig {
    error NotOwner();
    error ZeroAddress();
    error AllocationNotInitialized();
    error AllocationAlreadyInitialized();

    IERC7984 private _token;
    address private _owner;
    address private _beneficiary;
    uint64 private _start;
    uint64 private _duration;

    bool private _allocationInitialized;
    euint64 private _totalAllocation;
    euint64 private _released;

    /// @notice Emitted when the vesting allocation is initialized.
    /// @param totalAllocation Encrypted total allocation.
    event AllocationInitialized(euint64 indexed totalAllocation);

    /// @notice Emitted when tokens are released.
    /// @param encryptedAmount Encrypted amount released.
    event Released(euint64 indexed encryptedAmount);

    /// @notice Creates a vesting wallet.
    /// @param token_ ERC7984-style token address.
    /// @param beneficiary_ Beneficiary.
    /// @param start_ Vesting start timestamp.
    /// @param duration_ Vesting duration in seconds.
    constructor(IERC7984 token_, address beneficiary_, uint64 start_, uint64 duration_) {
        if (address(token_) == address(0) || beneficiary_ == address(0)) revert ZeroAddress();
        _token = token_;
        _beneficiary = beneficiary_;
        _start = start_;
        _duration = duration_;
        _owner = msg.sender;
    }

    /// @notice Returns the vested token.
    /// @return token_ Vested token.
    function token() external view returns (IERC7984) {
        return _token;
    }

    /// @notice Returns the vesting owner.
    /// @return owner_ Owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Returns the beneficiary.
    /// @return beneficiary_ Beneficiary address.
    function beneficiary() external view returns (address) {
        return _beneficiary;
    }

    /// @notice Returns the vesting start timestamp.
    /// @return start_ Start timestamp.
    function start() external view returns (uint64) {
        return _start;
    }

    /// @notice Returns the vesting duration.
    /// @return duration_ Vesting duration in seconds.
    function duration() external view returns (uint64) {
        return _duration;
    }

    /// @notice Sets the total vested allocation (encrypted) to be released over time.
    /// @dev This example keeps allocation separate from funding: fund this wallet by minting/transferring token to it.
    /// @param encryptedTotal Encrypted total allocation.
    /// @param inputProof Proof for `encryptedTotal`.
    function initializeAllocation(externalEuint64 encryptedTotal, bytes calldata inputProof) external {
        if (msg.sender != _owner) revert NotOwner();
        if (_allocationInitialized) revert AllocationAlreadyInitialized();

        euint64 total = FHE.fromExternal(encryptedTotal, inputProof);
        _totalAllocation = total;
        _released = FHE.asEuint64(0);
        _allocationInitialized = true;

        FHE.allowThis(_totalAllocation);
        FHE.allow(_totalAllocation, _beneficiary);
        FHE.allowThis(_released);
        FHE.allow(_released, _beneficiary);

        emit AllocationInitialized(_totalAllocation);
    }

    /// @notice Returns the encrypted total allocation.
    /// @return allocation Encrypted allocation.
    function totalAllocation() external view returns (euint64) {
        return _totalAllocation;
    }

    /// @notice Returns the encrypted amount released so far.
    /// @return releasedAmount Encrypted released amount.
    function released() external view returns (euint64) {
        return _released;
    }

    /// @notice Computes and releases the currently releasable vested amount to the beneficiary.
    /// @return releasedAmount Encrypted amount released.
    function release() external returns (euint64 releasedAmount) {
        if (!_allocationInitialized) revert AllocationNotInitialized();
        euint64 vested = _vestedAmount();
        // Prevent underflow in the encrypted domain (e.g. if `released` exceeds `vested` due to rounding).
        ebool ok = FHE.le(_released, vested);
        euint64 releasable = FHE.select(ok, FHE.sub(vested, _released), FHE.asEuint64(0));

        // Update released = released + releasable
        _released = FHE.add(_released, releasable);
        FHE.allowThis(_released);
        FHE.allow(_released, _beneficiary);

        // Ensure this vesting wallet can use `releasable` as the transfer amount.
        FHE.allowThis(releasable);
        FHE.allow(releasable, address(_token));
        _token.confidentialTransfer(_beneficiary, releasable);

        emit Released(releasable);
        return releasable;
    }

    /// @notice Computes the encrypted vested amount at the current timestamp.
    /// @return vestedAmount Encrypted vested amount.
    function _vestedAmount() internal returns (euint64) {
        if (block.timestamp < _start) {
            return FHE.asEuint64(0);
        }

        uint64 elapsed = uint64(block.timestamp) - _start;
        if (_duration == 0 || elapsed + 1 > _duration) {
            return _totalAllocation;
        }

        // vested = total * elapsed / duration
        euint64 mul = FHE.mul(_totalAllocation, elapsed);
        return FHE.div(mul, _duration);
    }
}
