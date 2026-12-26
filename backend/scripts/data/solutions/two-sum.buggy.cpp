// Should fail hidden tag: negatives (skips negative numbers)
#include <iostream>
#include <vector>
#include <unordered_map>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    long long target;
    if (!(cin >> n >> target)) return 0;

    vector<long long> nums(n);
    for (int i = 0; i < n; i++) cin >> nums[i];

    unordered_map<long long, int> seen;
    for (int i = 0; i < n; i++) {
        if (nums[i] < 0) continue;
        long long need = target - nums[i];
        auto it = seen.find(need);
        if (it != seen.end()) {
            cout << it->second << " " << i << "\n";
            return 0;
        }
        seen[nums[i]] = i;
    }

    return 0;
}
