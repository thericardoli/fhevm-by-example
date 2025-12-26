// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {IERC7984Receiver} from "@openzeppelin/confidential-contracts/interfaces/IERC7984Receiver.sol";

/// @custom:chapter confidential-dutch-auction
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo confidential-dutch-auction
/// @custom:order 60
/// @title ConfidentialDutchAuction
/// @author Zama
/// @notice Dutch auction selling `tokenOut` for `tokenIn`, where amounts are confidential but pricing is public.
/// @dev Buy flow uses ERC7984 transfer-and-call: buyer transfers encrypted `amountIn` to the auction, which settles
/// fill/refund using encrypted arithmetic (no branching on secrets).
contract ConfidentialDutchAuction is ZamaEthereumConfig, IERC7984Receiver {
    error NotSeller();
    error NotTokenIn();
    error AuctionNotOpen();
    error AuctionNotClosed();
    error AuctionAlreadyClosed();
    error ProceedsAlreadyClaimed();
    error RemainingAlreadyRecorded();
    error InvalidAuctionConfig();

    IERC7984 private _tokenIn;
    IERC7984 private _tokenOut;
    address private _seller;

    uint64 private _start;
    uint64 private _end;
    uint64 private _startPrice;
    uint64 private _endPrice;

    euint64 private _remainingOutAtClose;
    uint64 private _remainingOutClear;
    uint8 private _flags;

    /// @notice Emitted when a buy is settled.
    /// @param buyer Buyer address (public).
    /// @param price Current clear price (tokenIn per tokenOut).
    /// @param amountIn Encrypted amount of tokenIn received (can be 0).
    /// @param fillOut Encrypted amount of tokenOut delivered (can be 0).
    /// @param refundIn Encrypted amount of tokenIn refunded (can be 0).
    event Bought(
        address indexed buyer,
        uint64 indexed price,
        euint64 indexed amountIn,
        euint64 fillOut,
        euint64 refundIn
    );

    /// @notice Emitted when the auction is closed.
    /// @param remainingOutAtClose Encrypted remaining tokenOut inventory (publicly decryptable after close).
    event Closed(euint64 indexed remainingOutAtClose);

    /// @notice Emitted when remaining inventory is publicly revealed and recorded.
    /// @param remainingOutClear Clear remaining tokenOut amount.
    event RemainingRecorded(uint64 indexed remainingOutClear);

    /// @notice Emitted when the seller claims proceeds (tokenIn) after close.
    /// @param amount Encrypted amount transferred.
    event ProceedsClaimed(euint64 indexed amount);

    /// @notice Creates a confidential Dutch auction.
    /// @param tokenIn_ Confidential payment token.
    /// @param tokenOut_ Confidential sold token.
    /// @param seller_ Auction seller.
    /// @param start_ Start timestamp.
    /// @param end_ End timestamp.
    /// @param startPrice_ Start price in tokenIn per tokenOut (clear).
    /// @param endPrice_ End price in tokenIn per tokenOut (clear).
    constructor(
        IERC7984 tokenIn_,
        IERC7984 tokenOut_,
        address seller_,
        uint64 start_,
        uint64 end_,
        uint64 startPrice_,
        uint64 endPrice_
    ) {
        if (
            address(tokenIn_) == address(0) ||
            address(tokenOut_) == address(0) ||
            seller_ == address(0) ||
            end_ < start_ ||
            end_ == start_ ||
            startPrice_ < endPrice_ ||
            endPrice_ == 0
        ) {
            revert InvalidAuctionConfig();
        }

        _tokenIn = tokenIn_;
        _tokenOut = tokenOut_;
        _seller = seller_;
        _start = start_;
        _end = end_;
        _startPrice = startPrice_;
        _endPrice = endPrice_;
    }

    /// @notice Returns the payment token.
    /// @return tokenIn_ The payment token.
    function tokenIn() external view returns (IERC7984 tokenIn_) {
        return _tokenIn;
    }

    /// @notice Returns the sold token.
    /// @return tokenOut_ The sold token.
    function tokenOut() external view returns (IERC7984 tokenOut_) {
        return _tokenOut;
    }

    /// @notice Returns the seller.
    /// @return seller_ The seller address.
    function seller() external view returns (address seller_) {
        return _seller;
    }

    /// @notice Returns the start timestamp.
    /// @return start_ The start timestamp.
    function start() external view returns (uint64 start_) {
        return _start;
    }

    /// @notice Returns the end timestamp.
    /// @return end_ The end timestamp.
    function end() external view returns (uint64 end_) {
        return _end;
    }

    /// @notice Returns the configured start price.
    /// @return startPrice_ The start price (tokenIn per tokenOut).
    function startPrice() external view returns (uint64 startPrice_) {
        return _startPrice;
    }

    /// @notice Returns the configured end price.
    /// @return endPrice_ The end price (tokenIn per tokenOut).
    function endPrice() external view returns (uint64 endPrice_) {
        return _endPrice;
    }

    /// @notice Returns whether the auction is closed.
    /// @return closed_ True if closed.
    function isClosed() external view returns (bool closed_) {
        return (_flags & 1) != 0;
    }

    /// @notice Returns the current clear price (tokenIn per tokenOut), clamped to the end price.
    /// @return price_ Current price (tokenIn per tokenOut).
    function currentPrice() public view returns (uint64 price_) {
        return _priceAt(uint64(block.timestamp));
    }

    /// @notice Returns the encrypted remaining tokenOut inventory snapshot taken at `close()`.
    /// @dev Publicly decryptable after close.
    /// @return remainingOutAtClose_ Encrypted remaining inventory snapshot.
    function encryptedRemainingOutAtClose() external view returns (euint64 remainingOutAtClose_) {
        return _remainingOutAtClose;
    }

    /// @notice Returns the recorded clear remaining inventory (after `recordAndVerifyRemainingOut`).
    /// @return remainingOut_ Clear remaining inventory (0 until recorded).
    function remainingOutRecorded() external view returns (uint64 remainingOut_) {
        return _remainingOutClear;
    }

    /// @notice ERC7984 transfer-and-call hook: receives tokenIn and settles tokenOut + refund.
    /// @param operator The caller of the token transfer.
    /// @param from The buyer address.
    /// @param encryptedAmount The encrypted amount of tokenIn received.
    /// @param data Opaque calldata (unused).
    /// @return selector The IERC7984Receiver selector on success.
    function onConfidentialTransferReceived(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (ebool) {
        operator;
        data;

        if (msg.sender != address(_tokenIn)) revert NotTokenIn();
        if ((_flags & 1) != 0) revert AuctionAlreadyClosed();
        if (block.timestamp < _start || block.timestamp + 1 > _end) revert AuctionNotOpen();

        uint64 price = currentPrice();

        // Available inventory is the auction's tokenOut balance.
        euint64 availableOut = _tokenOut.confidentialBalanceOf(address(this));

        // wantOut = amountIn / price
        euint64 wantOut = FHE.div(encryptedAmount, price);

        // fillOut = min(wantOut, availableOut)
        ebool full = FHE.le(wantOut, availableOut);
        euint64 fillOut = FHE.select(full, wantOut, availableOut);
        FHE.allowThis(fillOut);

        // spentIn = fillOut * price
        euint64 spentIn = FHE.mul(fillOut, price);
        FHE.allowThis(spentIn);

        // refundIn = max(amountIn - spentIn, 0) (defensive)
        ebool ok = FHE.le(spentIn, encryptedAmount);
        euint64 refundIn = FHE.select(ok, FHE.sub(encryptedAmount, spentIn), FHE.asEuint64(0));
        FHE.allowThis(refundIn);

        // Deliver tokenOut (or 0) to buyer.
        FHE.allow(fillOut, address(_tokenOut));
        _tokenOut.confidentialTransfer(from, fillOut);

        // Refund unused tokenIn (or 0).
        FHE.allow(refundIn, address(_tokenIn));
        _tokenIn.confidentialTransfer(from, refundIn);

        emit Bought(from, price, encryptedAmount, fillOut, refundIn);
        ebool accepted = FHE.asEbool(true);
        FHE.allow(accepted, msg.sender); // allow token contract to use the callback result
        return accepted;
    }

    /// @notice Closes the auction after the end timestamp and snapshots remaining inventory.
    function close() external {
        if ((_flags & 1) != 0) revert AuctionAlreadyClosed();
        if (block.timestamp < _end) revert AuctionNotClosed();

        _flags |= 1;

        _remainingOutAtClose = _tokenOut.confidentialBalanceOf(address(this));
        FHE.makePubliclyDecryptable(_remainingOutAtClose);

        emit Closed(_remainingOutAtClose);
    }

    /// @notice Verifies a public decrypt proof for the remaining inventory and records the clear value.
    /// @param abiEncodedClearRemaining ABI-encoded clear remaining amount (uint64).
    /// @param decryptionProof KMS proof.
    function recordAndVerifyRemainingOut(
        bytes calldata abiEncodedClearRemaining,
        bytes calldata decryptionProof
    ) external {
        if ((_flags & 1) == 0) revert AuctionNotClosed();
        if ((_flags & 4) != 0) revert RemainingAlreadyRecorded();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(_remainingOutAtClose);
        FHE.checkSignatures(handles, abiEncodedClearRemaining, decryptionProof);

        _remainingOutClear = abi.decode(abiEncodedClearRemaining, (uint64));
        _flags |= 4;

        emit RemainingRecorded(_remainingOutClear);
    }

    /// @notice Seller claims all tokenIn proceeds after close.
    /// @return paid Encrypted amount transferred to the seller.
    function claimProceeds() external returns (euint64 paid) {
        if (msg.sender != _seller) revert NotSeller();
        if ((_flags & 1) == 0) revert AuctionNotClosed();
        if ((_flags & 2) != 0) revert ProceedsAlreadyClaimed();

        _flags |= 2;

        euint64 bal = _tokenIn.confidentialBalanceOf(address(this));
        FHE.allow(bal, address(_tokenIn));
        paid = _tokenIn.confidentialTransfer(_seller, bal);

        emit ProceedsClaimed(paid);
    }

    /// @notice Computes the linear price at timestamp `ts`.
    /// @dev Returns startPrice for ts <= start, and endPrice for ts >= end-1 (clamped).
    /// @param ts Timestamp to price.
    /// @return price_ Price (tokenIn per tokenOut).
    function _priceAt(uint64 ts) internal view returns (uint64) {
        if (ts < _start || ts == _start) return _startPrice;
        if (ts + 1 > _end || ts + 1 == _end) return _endPrice;

        uint256 duration = uint256(_end) - uint256(_start);
        uint256 elapsed = uint256(ts) - uint256(_start);
        uint256 delta = uint256(_startPrice) - uint256(_endPrice);

        uint256 dec = (delta * elapsed) / duration;
        uint256 price = uint256(_startPrice) - dec;
        if (price < uint256(_endPrice)) return _endPrice;
        return uint64(price);
    }
}
