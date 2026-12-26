// Should fail hidden tag: negatives (initializes best sum to 0 instead of nums[0])
#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> nums(n);
    for (int i = 0; i < n; i++) cin >> nums[i];

    long long curr = 0;
    long long best = 0;
    for (int i = 0; i < n; i++) {
        curr = max(nums[i], curr + nums[i]);
        best = max(best, curr);
    }
    cout << best << "\n";
    return 0;
}
