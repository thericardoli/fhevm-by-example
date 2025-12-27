// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title FHE Counter
/// @author thericardoli
/// @notice Stores an encrypted counter and lets users update it with proof-bound encrypted inputs.
/// @dev Demonstrates:
/// - Input proof binding via `FHE.fromExternal(handle, inputProof)` (bound to `(address(this), msg.sender)`).
/// - Handle semantics: `euint32` is a ciphertext handle, not a plaintext integer.
/// - Permission model: every operation produces a new handle with ephemeral permission, so results must be granted
///   `allowThis + allow(user)` to enable future use and user decryption.
/// Omits overflow/underflow checks for clarity; add them in production.
contract FHECounter is ZamaEthereumConfig {
    euint32 private _count;

    /// @notice Returns the encrypted count handle (not a plaintext value).
    /// @dev Returning a handle does not reveal the clear count; decryption happens off-chain with permissions.
    /// @return The ciphertext handle of the current counter value.
    function getCount() external view returns (euint32) {
        return _count;
    }

    /// @notice Increments counter by an encrypted value.
    /// @dev The input proof must be bound to `(address(this), msg.sender)`; otherwise `fromExternal` reverts.
    /// Updates produce a new handle, which is granted:
    /// - `allowThis` so the contract can use the new state later.
    /// - `allow(msg.sender)` so the caller can user-decrypt the new state.
    /// @param inputEuint32 Encrypted uint32 handle.
    /// @param inputProof Proof binding ciphertext to (contract, sender).
    function increment(externalEuint32 inputEuint32, bytes calldata inputProof) external {
        euint32 encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
        _count = FHE.add(_count, encryptedEuint32);
        FHE.allowThis(_count);
        FHE.allow(_count, msg.sender);
    }

    /// @notice Decrements counter by an encrypted value.
    /// @dev The input proof must be bound to `(address(this), msg.sender)`; otherwise `fromExternal` reverts.
    /// Updates produce a new handle, which is granted:
    /// - `allowThis` so the contract can use the new state later.
    /// - `allow(msg.sender)` so the caller can user-decrypt the new state.
    /// @param inputEuint32 Encrypted uint32 handle.
    /// @param inputProof Proof binding ciphertext to (contract, sender).
    function decrement(externalEuint32 inputEuint32, bytes calldata inputProof) external {
        euint32 encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
        _count = FHE.sub(_count, encryptedEuint32);
        FHE.allowThis(_count);
        FHE.allow(_count, msg.sender);
    }
}
