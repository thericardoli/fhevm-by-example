# Confidential Vesting Wallet

Linear vesting where allocations and released amounts remain encrypted.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example confidential-vesting output/confidential-vesting
```

Then inside the generated repo:

```bash
cd output/confidential-vesting
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Key Idea

You can compute vesting math on ciphertexts with clear constants, then only reveal what the beneficiary is allowed to decrypt.

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="ConfidentialVestingWallet.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, externalEuint64, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984} from "./ERC7984.sol";

/// @custom:chapter confidential-vesting
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo confidential-vesting
/// @custom:order 45
/// @title ConfidentialVestingWallet
/// @author Zama
/// @notice Linear vesting for an ERC7984-style confidential token.
/// @dev The vesting math is done on encrypted values using FHE.mul / FHE.div with clear constants.
contract ConfidentialVestingWallet is ZamaEthereumConfig {
    error NotOwner();
    error ZeroAddress();
    error AllocationNotInitialized();
    error AllocationAlreadyInitialized();

    IERC7984 private _token;
    address private _owner;
    address private _beneficiary;
    uint64 private _start;
    uint64 private _duration;

    bool private _allocationInitialized;
    euint64 private _totalAllocation;
    euint64 private _released;

    /// @notice Emitted when the vesting allocation is initialized.
    /// @param totalAllocation Encrypted total allocation.
    event AllocationInitialized(euint64 indexed totalAllocation);

    /// @notice Emitted when tokens are released.
    /// @param encryptedAmount Encrypted amount released.
    event Released(euint64 indexed encryptedAmount);

    /// @notice Creates a vesting wallet.
    /// @param token_ ERC7984-style token address.
    /// @param beneficiary_ Beneficiary.
    /// @param start_ Vesting start timestamp.
    /// @param duration_ Vesting duration in seconds.
    constructor(IERC7984 token_, address beneficiary_, uint64 start_, uint64 duration_) {
        if (address(token_) == address(0) || beneficiary_ == address(0)) revert ZeroAddress();
        _token = token_;
        _beneficiary = beneficiary_;
        _start = start_;
        _duration = duration_;
        _owner = msg.sender;
    }

    /// @notice Returns the vested token.
    /// @return token_ Vested token.
    function token() external view returns (IERC7984) {
        return _token;
    }

    /// @notice Returns the vesting owner.
    /// @return owner_ Owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Returns the beneficiary.
    /// @return beneficiary_ Beneficiary address.
    function beneficiary() external view returns (address) {
        return _beneficiary;
    }

    /// @notice Returns the vesting start timestamp.
    /// @return start_ Start timestamp.
    function start() external view returns (uint64) {
        return _start;
    }

    /// @notice Returns the vesting duration.
    /// @return duration_ Vesting duration in seconds.
    function duration() external view returns (uint64) {
        return _duration;
    }

    /// @notice Sets the total vested allocation (encrypted) to be released over time.
    /// @dev This example keeps allocation separate from funding: fund this wallet by minting/transferring token to it.
    /// @param encryptedTotal Encrypted total allocation.
    /// @param inputProof Proof for `encryptedTotal`.
    function initializeAllocation(externalEuint64 encryptedTotal, bytes calldata inputProof) external {
        if (msg.sender != _owner) revert NotOwner();
        if (_allocationInitialized) revert AllocationAlreadyInitialized();

        euint64 total = FHE.fromExternal(encryptedTotal, inputProof);
        _totalAllocation = total;
        _released = FHE.asEuint64(0);
        _allocationInitialized = true;

        FHE.allowThis(_totalAllocation);
        FHE.allow(_totalAllocation, _beneficiary);
        FHE.allowThis(_released);
        FHE.allow(_released, _beneficiary);

        emit AllocationInitialized(_totalAllocation);
    }

    /// @notice Returns the encrypted total allocation.
    /// @return allocation Encrypted allocation.
    function totalAllocation() external view returns (euint64) {
        return _totalAllocation;
    }

    /// @notice Returns the encrypted amount released so far.
    /// @return releasedAmount Encrypted released amount.
    function released() external view returns (euint64) {
        return _released;
    }

    /// @notice Computes and releases the currently releasable vested amount to the beneficiary.
    /// @return releasedAmount Encrypted amount released.
    function release() external returns (euint64 releasedAmount) {
        if (!_allocationInitialized) revert AllocationNotInitialized();
        euint64 vested = _vestedAmount();
        // Prevent underflow in the encrypted domain (e.g. if `released` exceeds `vested` due to rounding).
        ebool ok = FHE.le(_released, vested);
        euint64 releasable = FHE.select(ok, FHE.sub(vested, _released), FHE.asEuint64(0));

        // Update released = released + releasable
        _released = FHE.add(_released, releasable);
        FHE.allowThis(_released);
        FHE.allow(_released, _beneficiary);

        // Ensure this vesting wallet can use `releasable` as the transfer amount.
        FHE.allowThis(releasable);
        FHE.allow(releasable, address(_token));
        _token.confidentialTransfer(_beneficiary, releasable);

        emit Released(releasable);
        return releasable;
    }

    /// @notice Computes the encrypted vested amount at the current timestamp.
    /// @return vestedAmount Encrypted vested amount.
    function _vestedAmount() internal returns (euint64) {
        if (block.timestamp < _start) {
            return FHE.asEuint64(0);
        }

        uint64 elapsed = uint64(block.timestamp) - _start;
        if (_duration == 0 || elapsed + 1 > _duration) {
            return _totalAllocation;
        }

        // vested = total * elapsed / duration
        euint64 mul = FHE.mul(_totalAllocation, elapsed);
        return FHE.div(mul, _duration);
    }
}

```

{% endtab %}

{% tab title="ERC7984.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, externalEuint64, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @custom:chapter confidential-vesting
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo confidential-vesting
/// @custom:order 45
/// @title IERC7984 (minimal)
/// @author Zama
/// @notice Minimal ERC7984-style interface used in this example.
interface IERC7984 {
    /// @notice Emitted when confidential tokens are moved from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount transferred.
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 indexed amount);

    /// @notice Emitted when `holder` authorizes `operator` until `until`.
    /// @param holder Token holder.
    /// @param operator Authorized operator.
    /// @param until Expiration timestamp (exclusive).
    event OperatorSet(address indexed holder, address indexed operator, uint48 indexed until);

    /// @notice Emitted when an encrypted amount is publicly disclosed.
    /// @param encryptedAmount Ciphertext handle.
    /// @param cleartextAmount Clear value.
    event AmountDisclosed(euint64 indexed encryptedAmount, uint64 indexed cleartextAmount);

    /// @notice Returns the token name.
    /// @return The token name.
    function name() external view returns (string memory);

    /// @notice Returns the token symbol.
    /// @return The token symbol.
    function symbol() external view returns (string memory);

    /// @notice Returns the token decimals.
    /// @return The token decimals.
    function decimals() external view returns (uint8);

    /// @notice Returns the confidential total supply.
    /// @return The confidential total supply.
    function confidentialTotalSupply() external view returns (euint64);

    /// @notice Returns the confidential balance of `account`.
    /// @param account Account address.
    /// @return The confidential balance.
    function confidentialBalanceOf(address account) external view returns (euint64);

    /// @notice Returns true if `spender` is authorized to move funds for `holder`.
    /// @param holder Token holder.
    /// @param spender Spender/operator.
    /// @return True if authorized.
    function isOperator(address holder, address spender) external view returns (bool);

    /// @notice Sets `operator` authorization until `until`.
    /// @param operator Operator address.
    /// @param until Expiration timestamp (exclusive).
    function setOperator(address operator, uint48 until) external;

    /// @notice Transfers an encrypted input amount to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount to `to` and calls `onERC7984Received` on `to` if it is a contract.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` to `to` and calls `onERC7984Received` on `to` if it is a contract.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred);
}

/// @title IERC7984Receiver
/// @author Zama
/// @notice Receiver interface for the transfer-and-call pattern.
interface IERC7984Receiver {
    /// @notice Called by an ERC7984 token after `confidentialTransferAndCall`.
    /// @dev Must return `IERC7984Receiver.onERC7984Received.selector` to accept.
    /// @param operator The caller of the token transfer.
    /// @param from Original token sender.
    /// @param encryptedAmount Encrypted amount transferred.
    /// @param data Opaque data forwarded from the token call.
    /// @return The function selector on success.
    function onERC7984Received(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (bytes4);
}

/// @title ERC7984
/// @author Zama
/// @notice Minimal ERC7984-style confidential fungible token.
/// @dev This is a learning-focused implementation (not a production-ready token).
abstract contract ERC7984 is IERC7984, ZamaEthereumConfig {
    mapping(address holder => euint64 balance) private _balances;
    mapping(address holder => mapping(address operator => uint48)) private _operators;
    euint64 private _totalSupply;

    string private _name;
    string private _symbol;

    error ERC7984InvalidReceiver(address receiver);
    error ERC7984InvalidSender(address sender);
    error ERC7984UnauthorizedSpender(address holder, address spender);
    error ERC7984UnauthorizedUseOfEncryptedAmount(euint64 amount, address user);
    error ERC7984ReceiverRejected(address receiver);

    /// @notice Creates a confidential token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    constructor(string memory name_, string memory symbol_) {
        _name = name_;
        _symbol = symbol_;
    }

    /// @notice Returns the token name.
    /// @return The token name.
    function name() external view returns (string memory) {
        return _name;
    }

    /// @notice Returns the token symbol.
    /// @return The token symbol.
    function symbol() external view returns (string memory) {
        return _symbol;
    }

    /// @notice Returns the token decimals.
    /// @return The token decimals.
    function decimals() external pure returns (uint8) {
        return 6;
    }

    /// @notice Returns the confidential total supply.
    /// @return The confidential total supply.
    function confidentialTotalSupply() external view returns (euint64) {
        return _totalSupply;
    }

    /// @notice Returns the confidential balance of `account`.
    /// @param account Account address.
    /// @return The confidential balance.
    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    /// @notice Returns true if `spender` is authorized to move funds for `holder`.
    /// @param holder Token holder.
    /// @param spender Spender/operator.
    /// @return True if authorized.
    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp < _operators[holder][spender];
    }

    /// @notice Sets `operator` authorization until `until` (exclusive).
    /// @param operator Operator address.
    /// @param until Expiration timestamp (exclusive).
    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    /// @notice Transfers an encrypted input amount to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred) {
        return _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /// @notice Transfers `amount` to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        return _transfer(msg.sender, to, amount);
    }

    /// @notice Transfers an encrypted input amount from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred) {
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        return _transfer(from, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        return _transfer(from, to, amount);
    }

    /// @notice Transfers an encrypted input amount to `to` and calls `onERC7984Received` on `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred) {
        transferred = _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
        _checkOnTransferReceived(msg.sender, msg.sender, to, transferred, data);
    }

    /// @notice Transfers `amount` to `to` and calls `onERC7984Received` on `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        transferred = _transfer(msg.sender, to, amount);
        _checkOnTransferReceived(msg.sender, msg.sender, to, transferred, data);
    }

    /// @notice Transfers an encrypted input amount from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        transferred = _transfer(from, to, FHE.fromExternal(encryptedAmount, inputProof));
        _checkOnTransferReceived(msg.sender, from, to, transferred, data);
    }

    /// @notice Transfers `amount` from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        transferred = _transfer(from, to, amount);
        _checkOnTransferReceived(msg.sender, from, to, transferred, data);
    }

    /// @notice Requests public disclosure of an encrypted amount (public decryption).
    /// @dev The caller must have FHE permission on `encryptedAmount`.
    /// @param encryptedAmount Ciphertext handle.
    function requestDiscloseEncryptedAmount(euint64 encryptedAmount) external {
        if (!FHE.isAllowed(encryptedAmount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(encryptedAmount, msg.sender);
        }

        FHE.makePubliclyDecryptable(encryptedAmount);
    }

    /// @notice Verifies a public decryption proof and emits the clear amount.
    /// @param encryptedAmount Ciphertext handle.
    /// @param abiEncodedCleartext ABI-encoded clear value (uint64).
    /// @param decryptionProof KMS proof.
    function discloseEncryptedAmount(
        euint64 encryptedAmount,
        bytes calldata abiEncodedCleartext,
        bytes calldata decryptionProof
    ) external {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(encryptedAmount);
        FHE.checkSignatures(handles, abiEncodedCleartext, decryptionProof);

        uint64 cleartextAmount = abi.decode(abiEncodedCleartext, (uint64));
        emit AmountDisclosed(encryptedAmount, cleartextAmount);
    }

    /// @notice Mints `amount` tokens to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually minted.
    function _mint(address to, euint64 amount) internal returns (euint64 transferred) {
        if (to == address(0)) revert ERC7984InvalidReceiver(address(0));
        return _update(address(0), to, amount);
    }

    /// @notice Burns `amount` tokens from `from`.
    /// @param from Holder.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually burned.
    function _burn(address from, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0)) revert ERC7984InvalidSender(address(0));
        return _update(from, address(0), amount);
    }

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0)) revert ERC7984InvalidSender(address(0));
        if (to == address(0)) revert ERC7984InvalidReceiver(address(0));
        return _update(from, to, amount);
    }

    /// @notice If `to` is a contract, calls `onERC7984Received`.
    /// @param operator Caller of the transfer.
    /// @param from Token sender.
    /// @param to Token recipient.
    /// @param encryptedAmount Encrypted amount transferred.
    /// @param data Opaque calldata forwarded to the recipient.
    function _checkOnTransferReceived(
        address operator,
        address from,
        address to,
        euint64 encryptedAmount,
        bytes calldata data
    ) internal {
        if (to.code.length == 0) return;

        try IERC7984Receiver(to).onERC7984Received(operator, from, encryptedAmount, data) returns (bytes4 retval) {
            if (retval != IERC7984Receiver.onERC7984Received.selector) {
                revert ERC7984ReceiverRejected(to);
            }
        } catch {
            revert ERC7984ReceiverRejected(to);
        }
    }

    /// @notice Updates balances and total supply for mint/burn/transfer.
    /// @param from Sender (zero for mint).
    /// @param to Recipient (zero for burn).
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount effectively moved.
    function _update(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        // Mint
        if (from == address(0)) {
            euint64 newSupply = FHE.add(_totalSupply, amount);
            FHE.allowThis(newSupply);
            _totalSupply = newSupply;

            euint64 newToBal = FHE.add(_balances[to], amount);
            FHE.allowThis(newToBal);
            FHE.allow(newToBal, to);
            _balances[to] = newToBal;

            transferred = amount;
            FHE.allowThis(transferred);
            FHE.allow(transferred, to);
            emit ConfidentialTransfer(address(0), to, transferred);
            return transferred;
        }

        // Burn / Transfer
        euint64 fromBal = _balances[from];
        ebool ok = FHE.le(amount, fromBal);

        euint64 newFromBal = FHE.select(ok, FHE.sub(fromBal, amount), fromBal);
        FHE.allowThis(newFromBal);
        FHE.allow(newFromBal, from);
        _balances[from] = newFromBal;

        transferred = FHE.select(ok, amount, FHE.asEuint64(0));

        if (to == address(0)) {
            euint64 newSupply2 = FHE.sub(_totalSupply, transferred);
            FHE.allowThis(newSupply2);
            _totalSupply = newSupply2;
        } else {
            euint64 newToBal2 = FHE.add(_balances[to], transferred);
            FHE.allowThis(newToBal2);
            FHE.allow(newToBal2, to);
            _balances[to] = newToBal2;
        }

        FHE.allowThis(transferred);
        FHE.allow(transferred, from);
        if (to != address(0)) FHE.allow(transferred, to);

        emit ConfidentialTransfer(from, to, transferred);
    }
}

```

{% endtab %}

{% tab title="ExampleERC7984Token.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, externalEuint64, euint64} from "@fhevm/solidity/lib/FHE.sol";

import {ERC7984} from "./ERC7984.sol";

/// @custom:chapter confidential-vesting
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo confidential-vesting
/// @custom:order 45
/// @title ExampleERC7984Token
/// @author Zama
/// @notice Mintable ERC7984-style token for testing/demo purposes.
contract ExampleERC7984Token is ERC7984 {
    error NotOwner();
    address private _owner;

    /// @notice Creates a mintable ERC7984 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    constructor(string memory name_, string memory symbol_) ERC7984(name_, symbol_) {
        _owner = msg.sender;
    }

    /// @notice Returns the token owner.
    /// @return The owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Mints confidential tokens to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted amount.
    /// @param inputProof Proof for the encrypted input.
    /// @return mintedAmount Encrypted amount actually minted.
    function mint(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 mintedAmount) {
        if (msg.sender != _owner) revert NotOwner();
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        return _mint(to, amount);
    }
}

```

{% endtab %}

{% tab title="ConfidentialVesting.ts" %}

```typescript
/**
 * @title Confidential Vesting Wallet
 * @chapter confidential-vesting
 * @category ERC7984 (Confidential Tokens)
 * @repo confidential-vesting
 * @order 45
 * @description Linear vesting where allocations and released amounts remain encrypted.
 *
 * @doc Key Idea
 * You can compute vesting math on ciphertexts with clear constants, then only reveal what the beneficiary is allowed to decrypt.
 */
import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import {
  ConfidentialVestingWallet,
  ConfidentialVestingWallet__factory,
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
} from "../types";

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN")) as ExampleERC7984Token;
  const tokenAddr = await token.getAddress();

  const now = await time.latest();
  const nowBn = typeof now === "bigint" ? now : BigInt(now);
  const start = nowBn + 1n;
  const duration = 100n;

  const vestingFactory = (await ethers.getContractFactory(
    "ConfidentialVestingWallet",
  )) as ConfidentialVestingWallet__factory;
  const vesting = (await vestingFactory
    .connect(deployer)
    .deploy(tokenAddr, alice.address, start, duration)) as ConfidentialVestingWallet;
  const vestingAddr = await vesting.getAddress();

  return { signers: { deployer, alice, bob }, token, tokenAddr, vesting, vestingAddr, start, duration };
}

describe("Confidential Vesting Wallet", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should release tokens linearly over time (at half duration)", async function () {
    const { signers, token, tokenAddr, vesting, vestingAddr, start, duration } = await deployFixture();

    // Fund vesting wallet with 100 tokens
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (await token.connect(signers.deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    // Initialize allocation = 100
    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await vesting.connect(signers.deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)
    ).wait();

    // Move to half duration
    await time.increaseTo(start + duration / 2n);

    // Release
    const tx = await vesting.connect(signers.bob).release();
    const receipt = await tx.wait();
    const block = await ethers.provider.getBlock(receipt!.blockNumber);
    const ts = BigInt(block!.timestamp);

    // Check Alice's balance
    const encBal = await token.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);

    // Calculate expected: (100 * elapsed) / duration
    const elapsed = ts > start ? ts - start : 0n;
    const expected = elapsed >= duration ? 100n : (100n * elapsed) / duration;
    expect(clearBal).to.eq(Number(expected));
  });

  it("should release all tokens after full duration", async function () {
    const { signers, token, tokenAddr, vesting, vestingAddr, start, duration } = await deployFixture();

    // Fund and initialize
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (await token.connect(signers.deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await vesting.connect(signers.deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)
    ).wait();

    // Move past end of vesting
    await time.increaseTo(start + duration + 10n);

    // Release
    await (await vesting.connect(signers.bob).release()).wait();

    // Check Alice's balance - should be 100 (fully vested)
    const encBal = await token.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.eq(100);
  });

  it("should release nothing before start time", async function () {
    const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

    const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
    const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN")) as ExampleERC7984Token;
    const tokenAddr = await token.getAddress();

    // Set start time far in the future (1 hour from now)
    const now = await time.latest();
    const nowBn = typeof now === "bigint" ? now : BigInt(now);
    const futureStart = nowBn + 3600n; // 1 hour in the future
    const duration = 100n;

    const vestingFactory = (await ethers.getContractFactory(
      "ConfidentialVestingWallet",
    )) as ConfidentialVestingWallet__factory;
    const vesting = (await vestingFactory
      .connect(deployer)
      .deploy(tokenAddr, alice.address, futureStart, duration)) as ConfidentialVestingWallet;
    const vestingAddr = await vesting.getAddress();

    // Fund and initialize
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, deployer.address).add64(100).encrypt();
    await (await token.connect(deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, deployer.address).add64(100).encrypt();
    await (await vesting.connect(deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)).wait();

    // Release before start time
    await (await vesting.connect(bob).release()).wait();

    // Check Alice's balance - should be 0
    const encBal = await token.confidentialBalanceOf(alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, alice);
    expect(clearBal).to.eq(0);
  });

  it("should handle multiple releases", async function () {
    const { signers, token, tokenAddr, vesting, vestingAddr, start, duration } = await deployFixture();

    // Fund and initialize
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (await token.connect(signers.deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await vesting.connect(signers.deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)
    ).wait();

    // First release at 25%
    await time.increaseTo(start + duration / 4n);
    await (await vesting.connect(signers.bob).release()).wait();

    let encBal = await token.confidentialBalanceOf(signers.alice.address);
    let clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.be.gte(20); // ~25 tokens

    // Second release at 75%
    await time.increaseTo(start + (duration * 3n) / 4n);
    await (await vesting.connect(signers.bob).release()).wait();

    encBal = await token.confidentialBalanceOf(signers.alice.address);
    clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.be.gte(70); // ~75 tokens

    // Final release at 100%+
    await time.increaseTo(start + duration + 10n);
    await (await vesting.connect(signers.bob).release()).wait();

    encBal = await token.confidentialBalanceOf(signers.alice.address);
    clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.eq(100);
  });

  it("should reject initializeAllocation from non-owner", async function () {
    const { signers, vesting, vestingAddr } = await deployFixture();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.alice.address).add64(100).encrypt();

    await expect(
      vesting.connect(signers.alice).initializeAllocation(allocInput.handles[0], allocInput.inputProof),
    ).to.be.revertedWithCustomError(vesting, "NotOwner");
  });
});

```

{% endtab %}

{% endtabs %}

</details>
