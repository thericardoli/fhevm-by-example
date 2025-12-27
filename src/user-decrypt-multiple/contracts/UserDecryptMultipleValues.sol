// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, ebool, euint32, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title User Decryption (Multiple)
/// @author thericardoli
/// @notice Stores multiple ciphertext handles and demonstrates that permissions are granted per-handle.
/// @dev User decryption requires both contract permission (`allowThis`) and user permission (`allow`) on each handle.
contract UserDecryptMultipleValues is ZamaEthereumConfig {
    ebool private _encryptedBool;
    euint32 private _encryptedUint32;
    euint64 private _encryptedUint64;

    /// @notice Initializes three ciphertext handles from clear inputs and grants the caller decryption permission.
    /// @dev Computes simple ciphertext-domain formulas:
    /// - `_encryptedBool = a XOR false`
    /// - `_encryptedUint32 = b + 1`
    /// - `_encryptedUint64 = c + 1`
    /// Then grants `allowThis + allow(msg.sender)` on each handle.
    /// @param a Clear boolean input used to derive `_encryptedBool`.
    /// @param b Clear uint32 input used to derive `_encryptedUint32`.
    /// @param c Clear uint64 input used to derive `_encryptedUint64`.
    function initialize(bool a, uint32 b, uint64 c) external {
        _encryptedBool = FHE.xor(FHE.asEbool(a), FHE.asEbool(false));
        _encryptedUint32 = FHE.add(FHE.asEuint32(b), FHE.asEuint32(1));
        _encryptedUint64 = FHE.add(FHE.asEuint64(c), FHE.asEuint64(1));

        FHE.allowThis(_encryptedBool);
        FHE.allowThis(_encryptedUint32);
        FHE.allowThis(_encryptedUint64);

        FHE.allow(_encryptedBool, msg.sender);
        FHE.allow(_encryptedUint32, msg.sender);
        FHE.allow(_encryptedUint64, msg.sender);
    }

    /// @notice Returns the stored ciphertext handle for the boolean value (not plaintext).
    /// @return The ciphertext handle of `_encryptedBool`.
    function encryptedBool() public view returns (ebool) {
        return _encryptedBool;
    }

    /// @notice Returns the stored ciphertext handle for the uint32 value (not plaintext).
    /// @return The ciphertext handle of `_encryptedUint32`.
    function encryptedUint32() public view returns (euint32) {
        return _encryptedUint32;
    }

    /// @notice Returns the stored ciphertext handle for the uint64 value (not plaintext).
    /// @return The ciphertext handle of `_encryptedUint64`.
    function encryptedUint64() public view returns (euint64) {
        return _encryptedUint64;
    }
}
