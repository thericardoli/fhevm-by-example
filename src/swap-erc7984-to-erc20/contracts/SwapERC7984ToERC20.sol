// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {IERC7984Receiver} from "@openzeppelin/confidential-contracts/interfaces/IERC7984Receiver.sol";
import {ExampleERC20} from "./ExampleERC20.sol";

/// @title SwapERC7984ToERC20
/// @author thericardoli
/// @notice 2-step swap from confidential ERC7984 token to public ERC20.
/// @dev Uses public decryption + on-chain proof verification.
contract SwapERC7984ToERC20 is ZamaEthereumConfig, IERC7984Receiver {
    struct PendingSwap {
        address user;
        bool finalized;
        euint64 encryptedAmount;
    }

    IERC7984 private _tokenIn;
    ExampleERC20 private _tokenOut;

    uint256 private _swapId;
    mapping(uint256 swapId => PendingSwap swap) private _pending;

    /// @notice Emitted when a swap is requested and the ciphertext is made publicly decryptable.
    /// @param swapId Swap id.
    /// @param user Swap requester.
    /// @param encryptedAmount Ciphertext handle.
    event SwapRequested(uint256 indexed swapId, address indexed user, euint64 indexed encryptedAmount);

    /// @notice Emitted when a swap is finalized.
    /// @param swapId Swap id.
    /// @param user Swap requester.
    /// @param clearAmount Clear amount paid.
    event Swapped(uint256 indexed swapId, address indexed user, uint64 indexed clearAmount);

    error InvalidSwapId(uint256 swapId);
    error SwapAlreadyFinalized(uint256 swapId);
    error NotSwapOwner(uint256 swapId);
    error InvalidToken(address caller);

    /// @notice Creates a swap contract.
    /// @param tokenIn_ Confidential input token.
    /// @param tokenOut_ Public output token.
    constructor(IERC7984 tokenIn_, ExampleERC20 tokenOut_) {
        _tokenIn = tokenIn_;
        _tokenOut = tokenOut_;
    }

    /// @notice Returns the confidential input token.
    /// @return tokenIn_ Confidential token.
    function tokenIn() external view returns (IERC7984) {
        return _tokenIn;
    }

    /// @notice Returns the public output token.
    /// @return tokenOut_ Public token.
    function tokenOut() external view returns (ExampleERC20) {
        return _tokenOut;
    }

    /// @notice ERC7984 transfer-and-call hook.
    /// @param operator The caller of the token transfer.
    /// @param from Token sender.
    /// @param encryptedAmount Encrypted amount received.
    /// @param data Extra calldata.
    /// @return Selector on success.
    function onConfidentialTransferReceived(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (ebool) {
        operator;
        data;

        if (msg.sender != address(_tokenIn)) revert InvalidToken(msg.sender);

        uint256 swapId = ++_swapId;
        _pending[swapId] = PendingSwap({user: from, encryptedAmount: encryptedAmount, finalized: false});

        FHE.makePubliclyDecryptable(encryptedAmount);
        emit SwapRequested(swapId, from, encryptedAmount);
        ebool accepted = FHE.asEbool(true);
        FHE.allow(accepted, msg.sender); // allow tokenIn contract to use the callback result
        return accepted;
    }

    /// @notice Finalizes a swap by verifying the decryption proof and paying out ERC20 1:1.
    /// @param swapId Swap id.
    /// @param abiEncodedClearAmount ABI-encoded uint64 clear amount.
    /// @param decryptionProof KMS proof.
    function finalizeSwap(
        uint256 swapId,
        bytes calldata abiEncodedClearAmount,
        bytes calldata decryptionProof
    ) external {
        PendingSwap storage s = _pending[swapId];
        if (s.user == address(0)) revert InvalidSwapId(swapId);
        if (s.finalized) revert SwapAlreadyFinalized(swapId);
        if (s.user != msg.sender) revert NotSwapOwner(swapId);

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(s.encryptedAmount);
        FHE.checkSignatures(handles, abiEncodedClearAmount, decryptionProof);

        uint64 clear = abi.decode(abiEncodedClearAmount, (uint64));
        s.finalized = true;

        // 1:1 payout (decimals aligned to 6 in this example).
        _tokenOut.transfer(msg.sender, uint256(clear));
        emit Swapped(swapId, msg.sender, clear);
    }

    /// @notice Returns pending swap info.
    /// @param swapId Swap id.
    /// @return user Swap requester.
    /// @return encryptedAmount Ciphertext handle.
    /// @return finalized Whether already finalized.
    function pendingSwap(uint256 swapId) external view returns (address user, euint64 encryptedAmount, bool finalized) {
        PendingSwap storage s = _pending[swapId];
        return (s.user, s.encryptedAmount, s.finalized);
    }
}
