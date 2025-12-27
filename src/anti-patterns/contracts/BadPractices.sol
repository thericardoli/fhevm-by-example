// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @custom:chapter anti-patterns
 */

/**
 * @title BadPractices
 * @author thericardoli
 * @notice A deliberately flawed contract that demonstrates common FHEVM anti-patterns.
 */
contract BadPractices is ZamaEthereumConfig {
    /// @notice Per-user secret (ciphertext handle). Returning this from a view does NOT reveal plaintext.
    mapping(address user => euint32 secret) private _secretOf;

    /// @notice Anti-pattern outputs for permission mistakes.
    euint32 private _badNoAllowThisOut;
    euint32 private _badNoAllowUserOut;

    /// @notice ❌ Anti-pattern: encrypted state marked `public` (increases exposure surface).
    euint32 public publicSecret;

    /// @notice Last publicly-decryptable random bool handle.
    ebool private _publicBool;

    /// @notice Public plaintext derived from a decrypted value (used to demonstrate leakage).
    bool public lastRevealedBool;
    /// @notice Branch identifier derived from a decrypted value (1/2).
    uint256 public lastBranch;

    /// @notice Publicly decryptable random bounded uint8 used for the loop anti-pattern.
    euint8 private _loopSecret;
    /// @notice Iterations executed in `badLoopDependsOnClear` (leaks the decrypted value).
    uint256 public lastLoopIters;

    /**
     * @notice Stores the caller's secret with the correct permissions.
     * @param inputEncrypted The caller-encrypted value (handle).
     * @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
     */
    function setMySecret(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 secret = FHE.fromExternal(inputEncrypted, inputProof);
        FHE.allowThis(secret);
        FHE.allow(secret, msg.sender);
        _secretOf[msg.sender] = secret;
    }

    /**
     * @notice ❌ Anti-pattern: expecting a view to return a plaintext.
     * @dev This returns a ciphertext handle (still encrypted); without permissions you cannot decrypt it.
     * @return The encrypted handle for the caller's secret.
     */
    function badView() external view returns (euint32) {
        return _secretOf[msg.sender];
    }

    /**
     * @notice ❌ Anti-pattern: forget `allowThis` on an output ciphertext.
     * @dev The tx can succeed, but user-decryption will fail because the contract lacks permission.
     * @param inputEncrypted The caller-encrypted value (handle).
     * @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
     */
    function badMissingAllowThisOnOutput(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
        euint32 out = FHE.add(a, FHE.asEuint32(1));
        FHE.allow(out, msg.sender);
        _badNoAllowThisOut = out;
    }

    /**
     * @notice Returns the last output handle from `bad_missingAllowThisOnOutput`.
     * @return Encrypted handle.
     */
    function badNoAllowThisOut() external view returns (euint32) {
        return _badNoAllowThisOut;
    }

    /**
     * @notice ❌ Anti-pattern: forget `allow(user)` on an output ciphertext.
     * @dev The contract can keep using it, but the user cannot user-decrypt.
     * @param inputEncrypted The caller-encrypted value (handle).
     * @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
     */
    function badMissingAllowUserOnOutput(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
        euint32 out = FHE.add(a, FHE.asEuint32(1));
        FHE.allowThis(out);
        _badNoAllowUserOut = out;
    }

    /**
     * @notice Returns the last output handle from `bad_missingAllowUserOnOutput`.
     * @return Encrypted handle.
     */
    function badNoAllowUserOut() external view returns (euint32) {
        return _badNoAllowUserOut;
    }

    /**
     * @notice ❌ Anti-pattern: cross-user ciphertext usage.
     * @dev If a different msg.sender tries to submit someone else's (handle, proof), the call should revert.
     * @param inputEncrypted The user-encrypted value (handle).
     * @param inputProof Proof bound to a specific sender.
     */
    function crossUserDecrypt(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
        euint32 out = FHE.add(a, FHE.asEuint32(1));
        FHE.allowThis(out);
        FHE.allow(out, msg.sender);
        _secretOf[msg.sender] = out;
    }

    /**
     * @notice ❌ Anti-pattern: public encrypted state variable.
     * @dev Anyone can read the ciphertext handle via the auto-generated getter.
     * @param inputEncrypted The caller-encrypted value (handle).
     * @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
     */
    function setPublicSecret(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 secret = FHE.fromExternal(inputEncrypted, inputProof);
        FHE.allowThis(secret);
        FHE.allow(secret, msg.sender);
        publicSecret = secret;
    }

    /**
     * @notice Creates a publicly decryptable random bool.
     * @dev This is used to demonstrate how public decryption can leak data if misused.
     * @return The encrypted handle.
     */
    function createPublicBool() external returns (ebool) {
        ebool v = FHE.randEbool();
        _publicBool = v;
        FHE.makePubliclyDecryptable(v);
        return v;
    }

    /**
     * @notice Creates a publicly decryptable bool from a clear value.
     * @dev This helper makes demos/tests deterministic (no reliance on RNG output).
     * @param clear The clear value to encrypt.
     * @return The encrypted handle.
     */
    function createPublicBoolFromClear(bool clear) external returns (ebool) {
        ebool v = FHE.asEbool(clear);
        _publicBool = v;
        FHE.makePubliclyDecryptable(v);
        return v;
    }

    /**
     * @notice Returns the last publicly decryptable bool handle.
     * @return The encrypted handle.
     */
    function publicBool() external view returns (ebool) {
        return _publicBool;
    }

    /**
     * @notice ❌ Anti-pattern: accept public-decrypt results without verifying the proof.
     * @param abiEncodedClearBool ABI-encoded clear bool.
     * @param decryptionProof Unused.
     */
    function badFinalizePublicBoolNoProofCheck(
        bytes calldata abiEncodedClearBool,
        bytes calldata decryptionProof
    ) external {
        decryptionProof;
        bool clear = abi.decode(abiEncodedClearBool, (bool));
        lastRevealedBool = clear;
        lastBranch = clear ? 1 : 2;
    }

    /**
     * @notice Verifies the public-decrypt proof for the stored bool.
     * @param abiEncodedClearBool ABI-encoded clear bool.
     * @param decryptionProof Proof that `abiEncodedClearBool` matches `_publicBool`.
     */
    function goodFinalizePublicBoolWithProofCheck(
        bytes calldata abiEncodedClearBool,
        bytes calldata decryptionProof
    ) external {
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(_publicBool);
        FHE.checkSignatures(cts, abiEncodedClearBool, decryptionProof);

        bool clear = abi.decode(abiEncodedClearBool, (bool));
        lastRevealedBool = clear;
        lastBranch = clear ? 1 : 2;
    }

    /**
     * @notice Creates a publicly decryptable random bounded uint8.
     * @dev The mock RNG requires `upperBound` to be a power of two.
     * @param upperBound Exclusive upper bound (power of two, must be > 0).
     * @return The encrypted handle.
     */
    function createLoopSecret(uint8 upperBound) external returns (euint8) {
        euint8 v = FHE.randEuint8(upperBound);
        _loopSecret = v;
        FHE.makePubliclyDecryptable(v);
        return v;
    }

    /**
     * @notice Returns the last loop secret handle.
     * @return The encrypted handle.
     */
    function loopSecret() external view returns (euint8) {
        return _loopSecret;
    }

    /**
     * @notice ❌ Anti-pattern: loop iteration count depends on a revealed value.
     * @dev Even if the proof is valid, the execution path (and gas) depends on the clear value.
     * @param abiEncodedClearUint8 ABI-encoded clear uint8.
     * @param decryptionProof Proof that `abiEncodedClearUint8` matches `_loopSecret`.
     */
    function badLoopDependsOnClear(bytes calldata abiEncodedClearUint8, bytes calldata decryptionProof) external {
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(_loopSecret);
        FHE.checkSignatures(cts, abiEncodedClearUint8, decryptionProof);

        uint8 clear = abi.decode(abiEncodedClearUint8, (uint8));

        uint256 i = 0;
        for (; i < 255; ++i) {
            if (i == clear) break;
        }
        lastLoopIters = i;
    }
}
