// SPDX-License-Identifier: GPL-3.0-only
pragma solidity 0.8.20;

/// @notice Nile-only mock USDT (6 decimals). Mint restricted to the deployer test wallet.
contract MockUSDT {
    string public constant name = "Mock USDT Nile";
    string public constant symbol = "mUSDT";
    uint8 public constant decimals = 6;
    address public immutable minter;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    error OnlyMinter();
    constructor() { minter = msg.sender; }
    function mint(address to, uint256 amount) external { if (msg.sender != minter) revert OnlyMinter(); totalSupply += amount; balanceOf[to] += amount; emit Transfer(address(0), to, amount); }
    function approve(address s, uint256 v) external returns (bool) { allowance[msg.sender][s] = v; emit Approval(msg.sender, s, v); return true; }
    function transfer(address to, uint256 v) external returns (bool) { require(balanceOf[msg.sender] >= v, "insufficient"); balanceOf[msg.sender] -= v; balanceOf[to] += v; emit Transfer(msg.sender, to, v); return true; }
    function transferFrom(address f, address t, uint256 v) external returns (bool) { uint256 a = allowance[f][msg.sender]; require(a >= v, "allowance"); if (a != type(uint256).max) allowance[f][msg.sender] = a - v; require(balanceOf[f] >= v, "insufficient"); balanceOf[f] -= v; balanceOf[t] += v; emit Transfer(f, t, v); return true; }
}
