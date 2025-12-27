// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {
    FHE,
    externalEbool,
    externalEuint32,
    externalEaddress,
    ebool,
    euint32,
    eaddress
} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title EncryptMultipleValues
/// @author thericardoli
/// @notice Imports multiple encrypted inputs in one call using a single input proof.
/// @dev Handles are positional: the client `add*()` order must match the contract parameter order. The shared proof is
/// bound to `(address(this), msg.sender)` for the whole bundle.
contract EncryptMultipleValues is ZamaEthereumConfig {
    ebool private _encryptedEbool;
    euint32 private _encryptedEuint32;
    eaddress private _encryptedEaddress;

    /// @notice Stores three encrypted values imported from the caller with a shared proof.
    /// @dev The proof must match the whole handle bundle and be bound to `(address(this), msg.sender)`. Each stored
    /// handle is granted `allowThis + allow(msg.sender)` to enable user decryption.
    /// @param inputEbool Encrypted external handle for `bool`.
    /// @param inputEuint32 Encrypted external handle for `uint32`.
    /// @param inputEaddress Encrypted external handle for `address`.
    /// @param inputProof Proof binding the ciphertext bundle to (contract, sender).
    function initialize(
        externalEbool inputEbool,
        externalEuint32 inputEuint32,
        externalEaddress inputEaddress,
        bytes calldata inputProof
    ) external {
        _encryptedEbool = FHE.fromExternal(inputEbool, inputProof);
        _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
        _encryptedEaddress = FHE.fromExternal(inputEaddress, inputProof);

        // For each of the 3 values:
        // Grant FHE permission to both the contract itself (`address(this)`) and the caller (`msg.sender`),
        // to allow future decryption by the caller (`msg.sender`).

        FHE.allowThis(_encryptedEbool);
        FHE.allow(_encryptedEbool, msg.sender);

        FHE.allowThis(_encryptedEuint32);
        FHE.allow(_encryptedEuint32, msg.sender);

        FHE.allowThis(_encryptedEaddress);
        FHE.allow(_encryptedEaddress, msg.sender);
    }

    /// @notice Returns the stored encrypted bool handle.
    /// @return The ciphertext handle of `_encryptedEbool` (not a plaintext value).
    function encryptedBool() public view returns (ebool) {
        return _encryptedEbool;
    }

    /// @notice Returns the stored encrypted uint32 handle.
    /// @return The ciphertext handle of `_encryptedEuint32` (not a plaintext value).
    function encryptedUint32() public view returns (euint32) {
        return _encryptedEuint32;
    }

    /// @notice Returns the stored encrypted address handle.
    /// @return The ciphertext handle of `_encryptedEaddress` (not a plaintext value).
    function encryptedAddress() public view returns (eaddress) {
        return _encryptedEaddress;
    }
}
