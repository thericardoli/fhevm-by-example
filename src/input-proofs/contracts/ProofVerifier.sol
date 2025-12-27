// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ProofVerifier
/// @author thericardoli
/// @notice Demonstrates why Input Proofs are mandatory when importing external ciphertexts with
///         FHE.fromExternal.
/// @dev Stores the last encrypted sum per user so they can decrypt it later.
contract ProofVerifier is ZamaEthereumConfig {
    error MissingInputProof();

    mapping(address account => euint32 sum) private _lastSumOf;

    /// @notice Returns the last encrypted sum computed for the caller.
    /// @return sum The last encrypted sum for msg.sender.
    function getMyLastSum() external view returns (euint32) {
        return _lastSumOf[msg.sender];
    }

    /// @notice Verifies two external ciphertexts using the provided input proof, adds them,
    ///         and stores the encrypted sum.
    /// @param a External encrypted uint32, produced off-chain for this contract and this caller.
    /// @param b External encrypted uint32, produced off-chain for this contract and this caller.
    /// @param inputProof Zero-knowledge proof generated alongside `a` and `b` that binds them to
    ///                  (address(this), msg.sender).
    function verifyAddition(externalEuint32 a, externalEuint32 b, bytes calldata inputProof) external {
        if (inputProof.length == 0) revert MissingInputProof();

        euint32 aa = FHE.fromExternal(a, inputProof);
        euint32 bb = FHE.fromExternal(b, inputProof);

        euint32 sum = FHE.add(aa, bb);

        // Persist permissions: contract keeps it, caller can decrypt.
        FHE.allowThis(sum);
        FHE.allow(sum, msg.sender);

        _lastSumOf[msg.sender] = sum;
    }
}
