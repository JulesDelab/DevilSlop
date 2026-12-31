# Devil Slop

A card game for two to five players with two betting rounds and a different ceiling each hand. It runs as a static site. Trystero uses public Nostr relays to find peers and WebRTC to connect them.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm test
npm run build
```

Open the site in at least two browser tabs or devices to play a hand. Create a room in one tab and join it from the others using the six-character code or the invite link. Keep the host tab open throughout the match.

Guests appear in the lobby as they connect. The host can remove guests from their lobby rows, including while a seat is loading.

## How a hand works

1. Start the match with 40 tokens each. Ante 1 token to play a hand. Roll an eight-sided die numbered 5 through 12 for the ceiling and deal three cards to each player.
2. Everyone reveals one of their cards. The first betting round starts after all active players have revealed. Players can check, bet, call, raise, or fold as allowed by the current bet. The minimum bet or raise is 1 token.
3. The remaining players take turns hitting or staying. Drawn cards are face-up for everyone. The two unshown starting cards stay private during play. You may keep hitting even after a bust. A −1 can bring you back under the ceiling. Staying locks your hand. Drawing ends when everyone stays or the deck runs out.
4. Bet again, then compare hands. The highest total at or below the ceiling wins. More cards break a tied total. Exact ties split the pot, with leftover tokens assigned starting to the dealer’s left.
5. The last player standing wins even with a bust. At showdown, any pot with no eligible non-busting hand is refunded to its contributors. Unmatched wagers are returned, and short all-in calls can create side pots.

The host can deal again as long as two connected players can ante. A player who disconnects during a hand folds, and only active hands are shown at showdown. The host runs the deck and rules and sends each player their own view. The room ends when the host leaves.

## Deploy to GitHub Pages

In the repository, select **Settings → Pages → Build and deployment → GitHub Actions**. The workflow runs the tests, builds the site, and deploys on pushes to `main`. The relative Vite base preserves invite links on project Pages URLs.
