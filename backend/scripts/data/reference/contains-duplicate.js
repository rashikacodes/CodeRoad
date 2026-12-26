function solve(input) {
  const tokens = input.trim().split(/\s+/).map(Number);
  const n = tokens[0];
  const nums = tokens.slice(1, 1 + n);

  const seen = new Set();
  for (const x of nums) {
    if (seen.has(x)) return "true";
    seen.add(x);
  }
  return "false";
}

if (require.main === module) {
  const fs = require("fs");
  const input = fs.readFileSync(0, "utf8");
  process.stdout.write(solve(input));
}

module.exports = { solve };
