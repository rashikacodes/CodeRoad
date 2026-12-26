function solve(input) {
  const tokens = input.trim().split(/\s+/).map(Number);
  const n = tokens[0];
  const target = tokens[1];
  const nums = tokens.slice(2, 2 + n);

  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
      const a = seen.get(need);
      const b = i;
      return a < b ? `${a} ${b}` : `${b} ${a}`;
    }
    seen.set(nums[i], i);
  }
  throw new Error("No solution found for input: " + input);
}

if (require.main === module) {
  const fs = require("fs");
  const input = fs.readFileSync(0, "utf8");
  process.stdout.write(solve(input));
}

module.exports = { solve };
