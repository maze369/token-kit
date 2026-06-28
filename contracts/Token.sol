// SPDX-License-Identifier: MIT
pragma solidity 0.8.22;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/// @title Token — a configurable ERC-20 you deploy from config.yaml.
/// @notice Everything below is set at deploy time from your config (no code edits):
///   - name / symbol / decimals
///   - initialSupply minted to the owner
///   - mintable: owner can mint more later (false = fixed supply forever)
///   - faucet: anyone can claim() a fixed amount per cooldown (0 = disabled)
///   - burn: any holder can always burn their own tokens
contract Token is ERC20, Ownable {
    uint8 private immutable _decimals;

    /// @notice If true, the owner can mint more via mint(). If false, supply is
    ///         fixed at deploy forever (mint() reverts) — credibly capped.
    bool public immutable mintable;

    /// @notice Public faucet. amount per claim (base units); 0 = faucet disabled.
    uint256 public immutable faucetAmount;
    uint256 public immutable faucetCooldown; // seconds between claims per address
    mapping(address => uint256) public lastClaim;

    event Minted(address indexed to, uint256 amount);
    event Faucet(address indexed claimer, uint256 amount);

    error NotMintable();
    error FaucetDisabled();
    error CooldownActive(uint256 retryAt);

    constructor(
        string memory name_,
        string memory symbol_,
        uint8 decimals_,
        uint256 initialSupply_,   // base units (10**decimals), minted to owner_
        bool mintable_,
        uint256 faucetAmount_,    // base units per claim; 0 = no faucet
        uint256 faucetCooldown_,  // seconds
        address owner_
    ) ERC20(name_, symbol_) Ownable(owner_) {
        _decimals = decimals_;
        mintable = mintable_;
        faucetAmount = faucetAmount_;
        faucetCooldown = faucetCooldown_;
        if (initialSupply_ > 0) _mint(owner_, initialSupply_);
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    /// @notice Owner mints more tokens. Reverts if the token was deployed non-mintable.
    function mint(address to, uint256 amount) external onlyOwner {
        if (!mintable) revert NotMintable();
        _mint(to, amount);
        emit Minted(to, amount);
    }

    /// @notice Anyone burns their own tokens.
    function burn(uint256 amount) external {
        _burn(msg.sender, amount);
    }

    /// @notice True if a public faucet is enabled.
    function faucetEnabled() external view returns (bool) {
        return faucetAmount > 0;
    }

    /// @notice Claim faucetAmount once per faucetCooldown. Reverts if disabled or on cooldown.
    function claim() external {
        if (faucetAmount == 0) revert FaucetDisabled();
        uint256 nextAt = lastClaim[msg.sender] + faucetCooldown;
        if (block.timestamp < nextAt) revert CooldownActive(nextAt);
        lastClaim[msg.sender] = block.timestamp;
        _mint(msg.sender, faucetAmount);
        emit Faucet(msg.sender, faucetAmount);
    }

    /// @notice Unix time the address may next claim (0 = never claimed / can claim now).
    function nextClaimAt(address user) external view returns (uint256) {
        uint256 last = lastClaim[user];
        return last == 0 ? 0 : last + faucetCooldown;
    }
}
