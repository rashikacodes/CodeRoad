// Should fail hidden tag: negatives (ignores negative numbers)
#include <iostream>
#include <vector>
#include <unordered_set>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> nums(n);
    for (int i = 0; i < n; i++) cin >> nums[i];

    unordered_set<long long> seen;
    for (long long x : nums) {
        if (x < 0) continue;
        if (seen.count(x)) {
            cout << "true\n";
            return 0;
        }
        seen.insert(x);
    }
    cout << "false\n";
    return 0;
}
