// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint8, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title FHE Addition
/// @author thericardoli
/// @notice Encrypted addition with separate input setters and a compute function.
/// @dev Demonstrates:
/// - `FHE.add` returns a new ciphertext handle (no in-place update).
/// - The contract performs the FHE operation (callers do not need permission on input handles).
/// - Permissions are required on both inputs (contract `allowThis`) and outputs (`allowThis + allow(user)`).
contract FHEAdd is ZamaEthereumConfig {
    euint8 private _a;
    euint8 private _b;
    // solhint-disable-next-line var-name-mixedcase
    euint8 private _a_plus_b;

    /// @notice Imports an encrypted uint8 and stores it as operand A.
    /// @dev Proof binds to `(address(this), msg.sender)`. `allowThis` retains contract permission on `_a` so
    /// `computeAPlusB()` can later use it.
    /// @param inputA Encrypted uint8 handle.
    /// @param inputProof Proof binding ciphertext to (contract, sender).
    function setA(externalEuint8 inputA, bytes calldata inputProof) external {
        _a = FHE.fromExternal(inputA, inputProof);
        FHE.allowThis(_a);
    }

    /// @notice Imports an encrypted uint8 and stores it as operand B.
    /// @dev Proof binds to `(address(this), msg.sender)`. `allowThis` retains contract permission on `_b` so
    /// `computeAPlusB()` can later use it.
    /// @param inputB Encrypted uint8 handle.
    /// @param inputProof Proof binding ciphertext to (contract, sender).
    function setB(externalEuint8 inputB, bytes calldata inputProof) external {
        _b = FHE.fromExternal(inputB, inputProof);
        FHE.allowThis(_b);
    }

    /// @notice Computes _a + _b and grants caller permission to decrypt result.
    /// @dev The caller does not need permission on `_a/_b`; the contract executes `FHE.add` using its own
    /// permissions. The result is a new handle, so it must be granted:
    /// - `allowThis` so the contract can reuse the result later.
    /// - `allow(msg.sender)` so the caller can user-decrypt it off-chain.
    ///
    /// Failure modes:
    /// - If the contract does not have permission on `_a` or `_b` (e.g., missing `allowThis` in setters),
    ///   this function will revert.
    function computeAPlusB() external {
        _a_plus_b = FHE.add(_a, _b);
        FHE.allowThis(_a_plus_b);
        FHE.allow(_a_plus_b, msg.sender);
    }

    /// @notice Returns the encrypted sum handle (not a plaintext value).
    /// @return Ciphertext handle of `_a_plus_b`.
    function result() public view returns (euint8) {
        return _a_plus_b;
    }
}
