// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, externalEuint32, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title EncryptSingleValue
/// @author thericardoli
/// @notice Imports a single encrypted input via FHE.fromExternal and stores it on-chain.
/// @dev The input proof binds the ciphertext to `(address(this), msg.sender)` and prevents forwarding attacks
/// (replaying an encrypted input from a different sender or to a different contract).
contract EncryptSingleValue is ZamaEthereumConfig {
    euint32 private _encryptedEuint32;

    /// @notice Stores an encrypted uint32 imported from the caller with a proof.
    /// @dev Grants both contract and caller permissions on the stored handle to enable user decryption.
    /// @param inputEuint32 Encrypted external handle for `uint32`.
    /// @param inputProof Proof binding the ciphertext to (contract, sender).
    function initialize(externalEuint32 inputEuint32, bytes calldata inputProof) external {
        _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);

        // Grant FHE permission to both the contract itself (`address(this)`) and the caller (`msg.sender`),
        // to allow future decryption by the caller (`msg.sender`).
        FHE.allowThis(_encryptedEuint32);
        FHE.allow(_encryptedEuint32, msg.sender);
    }

    /// @notice Returns the stored encrypted handle.
    /// @dev Returning a handle does not reveal the clear value; decryption happens off-chain.
    /// @return The ciphertext handle of `_encryptedEuint32` (not a plaintext value).
    function encryptedUint32() public view returns (euint32) {
        return _encryptedEuint32;
    }
}
