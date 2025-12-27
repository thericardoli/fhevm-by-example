// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract HeadsOrTails is ZamaEthereumConfig {
    /// @notice Reverts when a required player address is the zero address.
    error ZeroAddress();
    /// @notice Reverts when both players are the same address.
    error SamePlayer();
    /// @notice Reverts when querying a winner for a game that has not been revealed yet.
    error GameNotRevealed();
    /// @notice Reverts when attempting to reveal a game that has already been revealed.
    error GameAlreadyRevealed();

    /// @notice Monotonic counter used to assign unique IDs to games (starting from 1).
    uint256 private counter;

    /// @notice Defines the entire state for a single Heads or Tails game.
    struct Game {
        /// @notice The address of the player who chose Heads.
        address headsPlayer;
        /// @notice The address of the player who chose Tails.
        address tailsPlayer;
        /// @notice Encrypted result (publicly decryptable). `true` means Heads won; `false` means Tails won.
        ebool encryptedHasHeadsWon;
        /// @notice Winner address, set after public decryption proof verification.
        address winner;
    }

    /// @notice Mapping of gameId to game state.
    mapping(uint256 gameId => Game game) public games;

    /// @notice Emitted when a new game is created.
    /// @dev `encryptedHasHeadsWon` is a ciphertext handle (not the plaintext result).
    /// @param gameId The unique identifier for the game.
    /// @param headsPlayer The address choosing Heads.
    /// @param tailsPlayer The address choosing Tails.
    /// @param encryptedHasHeadsWon The ciphertext handle storing the result.
    event GameCreated(
        uint256 indexed gameId,
        address indexed headsPlayer,
        address indexed tailsPlayer,
        ebool encryptedHasHeadsWon
    );

    /// @notice Creates a new game and makes the encrypted result publicly decryptable.
    /// @dev The result is generated on-chain as a ciphertext (`FHE.randEbool()`), then marked publicly decryptable via
    /// `FHE.makePubliclyDecryptable`. Anyone can later request public decryption from the relayer.
    /// @param headsPlayer The player address choosing Heads.
    /// @param tailsPlayer The player address choosing Tails.
    function headsOrTails(address headsPlayer, address tailsPlayer) external {
        if (headsPlayer == address(0) || tailsPlayer == address(0)) revert ZeroAddress();
        if (headsPlayer == tailsPlayer) revert SamePlayer();

        ebool headsOrTailsResult = FHE.randEbool();

        ++counter;

        // gameId > 0
        uint256 gameId = counter;
        games[gameId] = Game({
            headsPlayer: headsPlayer,
            tailsPlayer: tailsPlayer,
            encryptedHasHeadsWon: headsOrTailsResult,
            winner: address(0)
        });

        // We make the result publicly decryptable.
        FHE.makePubliclyDecryptable(headsOrTailsResult);

        emit GameCreated(gameId, headsPlayer, tailsPlayer, games[gameId].encryptedHasHeadsWon);
    }

    /// @notice Returns the number of games created so far.
    /// @return The number of games created.
    function getGamesCount() public view returns (uint256) {
        return counter;
    }

    /// @notice Returns the encrypted handle that stores the game result (not plaintext).
    /// @param gameId The ID of the game.
    /// @return The encrypted result (ebool handle).
    function hasHeadsWon(uint256 gameId) public view returns (ebool) {
        return games[gameId].encryptedHasHeadsWon;
    }

    /// @notice Returns the winner address for a revealed game.
    /// @param gameId The ID of the game.
    /// @return The winner address.
    function getWinner(uint256 gameId) public view returns (address) {
        if (games[gameId].winner == address(0)) revert GameNotRevealed();
        return games[gameId].winner;
    }

    /// @notice Verifies a public decryption proof and records the winner on-chain.
    /// @dev `abiEncodedClearGameResult` must be `abi.encode(bool)` for the stored ciphertext handle. This function
    /// reverts if `FHE.checkSignatures` fails.
    /// @param gameId The ID of the game to settle.
    /// @param abiEncodedClearGameResult ABI-encoded clear value (`bool`) associated with the proof.
    /// @param decryptionProof Relayer proof attesting the provided clear value is the decryption of the ciphertext.
    function recordAndVerifyWinner(
        uint256 gameId,
        bytes calldata abiEncodedClearGameResult,
        bytes calldata decryptionProof
    ) external {
        if (games[gameId].winner != address(0)) revert GameAlreadyRevealed();

        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(games[gameId].encryptedHasHeadsWon);

        FHE.checkSignatures(cts, abiEncodedClearGameResult, decryptionProof);

        bool decodedClearGameResult = abi.decode(abiEncodedClearGameResult, (bool));
        address winner = decodedClearGameResult ? games[gameId].headsPlayer : games[gameId].tailsPlayer;

        games[gameId].winner = winner;
    }
}
