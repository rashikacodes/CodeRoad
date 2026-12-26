function solve(input) {
  const tokens = input.trim().split(/\s+/).map(Number);
  const n = tokens[0];
  const nums = tokens.slice(1, 1 + n);

  let best = nums[0];
  let curr = nums[0];
  for (let i = 1; i < nums.length; i++) {
    curr = Math.max(nums[i], curr + nums[i]);
    best = Math.max(best, curr);
  }
  return String(best);
}

if (require.main === module) {
  const fs = require("fs");
  const input = fs.readFileSync(0, "utf8");
  process.stdout.write(solve(input));
}

module.exports = { solve };
