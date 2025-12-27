// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title BadCapabilityOperator
 * @author thericardoli
 * @notice Deliberately incorrect operator implementation.
 *
 * This contract shows a real failure mode for the vault/operator call-chain:
 * it returns an output handle but forgets to transiently authorize the caller
 * to use that output in the same transaction.
 */
contract BadCapabilityOperator is ZamaEthereumConfig {
    error NotAllowed();

    /// @notice Adds 1 to an encrypted input handle.
    /// @dev Requires the operator to have permission on the input handle.
    ///      Intentionally missing: FHE.allowTransient(out, msg.sender).
    /// @param secretHandle Encrypted uint32 handle.
    /// @return out Encrypted result handle.
    function addOne(euint32 secretHandle) external returns (euint32 out) {
        if (!FHE.isAllowed(secretHandle, address(this))) revert NotAllowed();

        out = FHE.add(secretHandle, FHE.asEuint32(1));
    }
}
