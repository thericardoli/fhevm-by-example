// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title FHEIfThenElse
/// @author thericardoli
/// @notice Encrypted conditionals using FHE.select — branching without revealing the condition.
/// @dev Demonstrates encrypted comparison (`ebool`) + encrypted selection to compute `max(a,b)` without revealing the
/// comparison result.
contract FHEIfThenElse is ZamaEthereumConfig {
    euint8 private _a;
    euint8 private _b;
    euint8 private _max;

    /// @notice Imports an encrypted `uint8` and stores it as `_a`.
    /// @param inputA Encrypted external handle for `uint8`.
    /// @param inputProof Proof binding the ciphertext to (contract, sender).
    function setA(externalEuint8 inputA, bytes calldata inputProof) external {
        _a = FHE.fromExternal(inputA, inputProof);
        FHE.allowThis(_a);
    }

    /// @notice Imports an encrypted `uint8` and stores it as `_b`.
    /// @param inputB Encrypted external handle for `uint8`.
    /// @param inputProof Proof binding the ciphertext to (contract, sender).
    function setB(externalEuint8 inputB, bytes calldata inputProof) external {
        _b = FHE.fromExternal(inputB, inputProof);
        FHE.allowThis(_b);
    }

    /// @notice Computes the encrypted maximum `max(_a,_b)` and grants the caller permission to decrypt the result.
    /// @dev Both branches are evaluated and selected to avoid leaking the condition via timing (no short-circuit).
    /// The result is a new handle, so it must be granted `allowThis + allow(msg.sender)`.
    function computeMax() external {
        // a >= b
        // solhint-disable-next-line var-name-mixedcase
        ebool _a_ge_b = FHE.ge(_a, _b);

        // a >= b ? a : b
        _max = FHE.select(_a_ge_b, _a, _b);

        FHE.allowThis(_max);
        FHE.allow(_max, msg.sender);
    }

    /// @notice Returns the encrypted max handle (not a plaintext value).
    /// @return The ciphertext handle of `_max`.
    function result() public view returns (euint8) {
        return _max;
    }
}
