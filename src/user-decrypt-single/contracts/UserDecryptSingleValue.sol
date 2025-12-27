// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title User Decryption (Single)
/// @author thericardoli
/// @notice Stores a single encrypted value and demonstrates the permission requirements for user decryption.
/// @dev User decryption is permissioned: it requires both contract permission (`allowThis`) and user permission
/// (`allow`). This example derives the ciphertext from a clear value for simplicity; in production, users typically
/// send proof-bound ciphertexts via `fromExternal`.
contract UserDecryptSingleValue is ZamaEthereumConfig {
    euint32 private _trivialEuint32;

    /// @notice Initializes an encrypted uint32 from a clear value and grants the caller decryption permission.
    /// @dev Sets `_trivialEuint32 = value + 1` in the ciphertext domain, then grants:
    /// - `allowThis(_trivialEuint32)` so the contract keeps persistent permission on the handle.
    /// - `allow(_trivialEuint32, msg.sender)` so the caller can user-decrypt it off-chain.
    /// @param value The clear uint32 input used to derive the ciphertext.
    function initializeUint32(uint32 value) external {
        _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));

        FHE.allowThis(_trivialEuint32);
        FHE.allow(_trivialEuint32, msg.sender);
    }

    /// @notice Initializes an encrypted uint32 but intentionally omits `allowThis` (anti-pattern).
    /// @dev Demonstrates a common failure mode: granting only `allow(handle, user)` is not sufficient for user
    /// decryption; the contract also needs persistent permission on the handle.
    /// @param value The clear uint32 input used to derive the ciphertext.
    function initializeUint32Wrong(uint32 value) external {
        _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));
        FHE.allow(_trivialEuint32, msg.sender);
    }

    /// @notice Returns the stored ciphertext handle (not a plaintext value).
    /// @dev Returning a handle does not reveal the clear value; decryption happens off-chain.
    /// @return The ciphertext handle of `_trivialEuint32`.
    function encryptedUint32() public view returns (euint32) {
        return _trivialEuint32;
    }
}
