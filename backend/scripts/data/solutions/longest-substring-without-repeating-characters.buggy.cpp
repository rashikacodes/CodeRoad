#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // BUG: counts distinct letters in the whole string (a subsequence idea, not a substring)
    string s; cin >> s; set<char> d(s.begin(), s.end());
    cout << d.size() << "\n";
    return 0;
}
