// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title CapabilityOperator
 * @author thericardoli
 * @notice A trusted, stateless operator contract.
 *
 * The operator is meant to be called by another contract (the "Vault") that:
 * - grants this contract transient permission on an input handle, and
 * - expects this contract to grant transient permission back on the output handle.
 *
 * This contract is intentionally minimal so you can focus on access-control semantics.
 */
contract CapabilityOperator is ZamaEthereumConfig {
    error NotAllowed();

    /// @notice Adds 1 to an encrypted input handle.
    /// @dev Requires the operator to have permission on `secretHandle`.
    ///      On success, transiently authorizes the caller (the vault) on the output handle.
    /// @param secretHandle Encrypted uint32 handle.
    /// @return out Encrypted result handle.
    function addOne(euint32 secretHandle) external returns (euint32 out) {
        if (!FHE.isAllowed(secretHandle, address(this))) {
            revert NotAllowed();
        }

        out = FHE.add(secretHandle, FHE.asEuint32(1));

        // The output handle is created in *this* contract context.
        // Transiently authorize the calling contract to use it during the same tx,
        // so it can persist it with `allowThis` and store it.
        FHE.allowTransient(out, msg.sender);
    }
}
