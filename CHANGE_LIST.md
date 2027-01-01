# Change List

## Muha Bingo v1.2.2 — TBD

### Accessibility

- Standardized keyboard focus with a white inset indicator, dark contrast backing, visible custom-control frames, and operating-system high-contrast colors.

## Sorry! v1.1.1 — TBD

### Accessibility

- Standardized keyboard focus with a white inset indicator, dark contrast backing, visible custom-control frames, and operating-system high-contrast colors.

## Yahtzee v1.1.1 — TBD

### Accessibility

- Standardized keyboard focus with a white inset indicator, dark contrast backing, visible custom-control frames, and operating-system high-contrast colors.

## Muha Casino Home v1.1.0 — TBD

### Accessibility

- Standardized keyboard focus with a white inset indicator, dark contrast backing, visible custom-control frames, and operating-system high-contrast colors.


### Artwork and layout

- Redesigned the game-library and category cards for Big Money Deluxe, Mine Vault, Muha Bingo, Neon Slots, Pretty Penny, Sorry!, Treasure Pots, and Yahtzee with artwork representing each game.
- Removed Mine Vault’s New label and diagonal background lines from its library and category cards.

### Development

- Fixed development port conflicts by reserving port 5207 consistently across launch commands, local URLs, fallback startup, and strict preview configuration where supported.

### Development previews

- Added an Open in Electron preview action that carries the active website, device size, rotation, and cutout into the desktop simulator.
- Kept external pages in responsive preview tabs, preserved typed addresses during page loads, and matched Open in Browser and Electron actions to the toolbar with one brief external-link requirement.

### Release history

- Assigned home-screen changes to the independent Home v1.1.0 release while keeping individual game versions in Game version history.
- Kept Home v1.0.0 available under Version History and preserved the original mixed update records in a separate archive.

## Muha Casino Home v1.0.0 — TBD

### Artwork and layout

- Aligned the Big Money Deluxe cabinet and payout board with the other featured slot artwork.
- Enlarged the penny and pot of gold artwork in the library and category cards.
- Enlarged the reel symbols on featured slot slides.
- Featured game cards fill the screen, with artwork, titles, subtitles, and play controls drawn from the library cards.
- Matched the Big Money Deluxe featured artwork to its five-by-five cash payout board and reduced the corner coin.
- Matched the five-by-five reel layout of all four slots in the featured slider.
- Matched the size of all four featured slot corner symbols to Muha Bingo’s B12 ball.
- Moved the Treasure Pots pot to the lower right on featured, library, and category cards.
- Standardized title and subtitle sizes across game cards in the library and category lists.
- Straightened the game artwork on featured, library, and category cards.

### Game selection

- Added Sorry! and Yahtzee to the featured slider so all nine games appear there.
- Alphabetized game choices in the library, category lists, preview menu, guides, release history, and featured slider. The slider starts with Big Money Deluxe, Mine Vault, and Monopoly Deal.
- Featured slider buttons show game names, and mouse dragging in the slider and game library stops when the button is released.
- Muha Bingo uses its full game name in the slider, library, preview, and guide navigation.

### Help and navigation

- Added a compact Bug Report button with a bug icon inside Help that opens the issue-report instructions and email template.
- Added a Fixed section in Help Known issues with How we fixed it explanations and user-facing notes for completed fixes.
- Centered game titles and version labels in the casino header and moved Help below the title on narrower screens.
- Linked the home version in the library footer to the home release notes.

## Current game versions — TBD

### Accessibility

- Standardized keyboard focus with a white inset indicator, dark contrast backing, visible custom-control frames, and operating-system high-contrast colors.

### Gameplay

- Added Growing Penny Wild exclusively to Pretty Penny. On eligible paid and free reel spins, a natural Penny Wild can grow across all five cells of one random row for the current result. The saved trigger setting defaults to 3% and can be adjusted or disabled. Active paylines pay from the expanded grid; existing line awards never decrease, special-symbol rows and jackpot displays are protected, and growth increases effective returns beyond Regular Win Odds.
- Advanced all four slots to v1.5. Press Spin to start and Stop to reveal the current result early.
- Choose a wager and a mine count, then uncover gems and cash out in simulated credits.
- Low hands refill to at least five cards when drawing at the start of a turn or with Pass Go, drawing the usual two when that already reaches five. Empty hands draw five, and seven remains the end-of-turn limit. Automatic dealing adds the cards immediately; manual dealing requires one deck tap per owed card. This minimum-five refill is a house rule; standard rules draw two unless the hand is empty.
- Moved gem chances and payout previews into Settings, with saved mine counts and configurable payout rates that lock during a round.
- Multicolor Wilds now have a 15M cash value in new and saved deals. They can be banked for one play, used for payments, or played in any color, including completing a set together.
- Resume your saved round and balance after leaving the game.
- Reveal Winnings is available in every slot. It shows each result immediately and resolves bonuses automatically using existing odds and awards.

### Help and support

- Added a shared user-guide index for all eight casino games, with current-version labels, quick starts, detailed-rule directions, and release-history links. Help and the game-library footer link to the guides; Sorry! and Yahtzee also have direct guide and release-history links.
- Consolidated closely spaced game updates into release milestones across all eight game histories, retaining the original change notes and recorded milestone dates.
- Renumbered seven game histories into the 1.0 through 1.4 series. Patch numbers identify small updates, and minor numbers identify larger releases.
- Use all three version numbers in game labels, guides, and release histories, including a zero patch.

### Interface and accessibility

- All card previews use the same artwork and proportions as the hand, including dotted rent rows and both halves of two-color wilds. This applies to enlarged hand cards, drawn cards, Bank, Properties, the discard pile, and the card catalog.
- Brighten the latest pick, dim earlier picks, and keep every unopened tile colored and blank.
- Consolidated Monopoly Deal's completed changes under v1.6.0, the next version after v1.5.0, while preserving older release history.
- Dark Blue is now the default table background. Choose the original, brighter Blue in the Settings controls.
- Discard stays hidden when no hand card is selected. Selecting cards restores Discard and its selected-card count.
- Elapsed game time keeps counting when focus moves into the casino game and resumes on touch or keyboard interaction. It pauses while the browser tab or window is inactive, resumes on return, and preserves paused time across reloads.
- Enlarged labels and controls in Hall settings, Dealer forms, and dauber options.
- Enlarged move buttons and card hints in Sorry! and the game controls and status text in Yahtzee.
- Enlarged the available credit, balance, and wager text in the play controls.
- Enlarged the labels and amounts for credits and session statistics in the Game controls panel.
- Feature Mine Vault on the home-page carousel with a tile-board preview and a play control.
- Game controls fill the phone game area, with a fixed Done button and a scrollable control list.
- Game guide uses compact navigation and one scrollable area for rules and release notes. A topic index links to rules, and display details and past releases can expand. Release categories use plain-text headings.
- Game Settings displays option names in title case, with short connecting words such as “and” kept lowercase.
- Game summary opens from the victory prompt, and its History button matches the text size of New game and Game Library.
- Kept reel symbols and two-line award labels inside their cells on short screens.
- Larger Game Settings text and taller controls make preferences and table colors easier to read.
- Larger Settings text and taller inputs make odds, options, and descriptions easier to read on phones and desktops.
- Neon Slots uses square-top reel tiles, award chips, and jackpot badges with small rounded bottom corners. Winning symbols have an inset outline.
- New game setup uses your selected table background color and keeps scrolling instructions clear of the panel edges.
- Phone Bank, Play, Flip, Discard, and Pass controls retain 48-pixel circles. Normal phone play uses compact labels in two columns at widths of at least 390 pixels; enlarged reading views keep larger labels. Browsing keeps all action slots in place with unavailable actions dimmed and explained, so card options do not shift the center preview or hand.
- Phone computer panels have a continuous white outline with bottom clearance. Played property previews are compact 28-pixel thumbnails in player and computer collections. Selected actions use two compact columns with 48-pixel circles and labels beside them, keeping the full hand visible without page scrolling in checked phone layouts. Deck is centered above its pile and keeps the same position when selecting or clearing cards. The center card is vertically centered with space above and below it. Rent counts use smooth numbered badges without stacked borders or underlines. Open the property viewer for larger cards. Very short phones and short landscape or desktop windows use compact property color/count summaries to keep the hand in view. Narrow tablets reserve usable center-preview width and keep navigation inside the viewport, and short desktop windows reserve space for fractional card sizes.
- Phone elapsed time sits between the player name and Tools, clear of deck counts and card previews. Normal play on phones at least 390 pixels wide uses two action columns with 48-pixel tap targets and compact labels, keeping the hand visible when selecting or clearing cards. Enlarged reading views retain scrolling.
- Phone opponent panels keep their full height above the play area. Pass uses a full action column when no card is selected, Deck stays centered above the pile, property thumbnails are larger, and selected center previews use more available width without adding page scrolling in checked phone layouts.
- Phone reel icons and award labels scale to the available cell width and height, keeping symbols and Sticky LINK values inside their frames when browser bars or the casino header reduce the play area. Award values retain a minimum 12-pixel font on narrow phones.
- Phone tables use compact populated property previews and opponent summaries. Windows up to 700 pixels tall place Bank beside Properties and cap the center preview, keeping full-sized hand cards visible. The recurring mobile scrolling report remains awaiting verification on the original device.
- Property rent rows use evenly spaced round dots with consistent proportions in thumbnails, hand cards, and center previews, matching the enlarged card artwork.
- Redesigned New game with aligned headers, consistent field sizes, a visible step indicator, and a fixed navigation row across Players, Names, and Review. Only the form content scrolls above the keyboard, without shrinking labels or hiding instructions. Switching opponent modes keeps Players in place and clears generated computer names from human seats.
- Redesigned the Comfortable table colors panel with a fully contained heading, a responsive swatch grid, and a clear selected-color indicator. Dialogs dim the selected background across the game canvas without adding a blue tint.
- Redesigned the Big Money Deluxe library and category cards with a gold-trimmed cabinet, diamond reels, and a coin.
- Redesigned the library card for Monopoly Deal with full-bleed cover art and a white title over a dark gradient.
- Redesigned the Mine Vault library and category cards with a full tile board, glowing gems, and a revealed mine.
- Redesigned the Muha Bingo library and category cards with a marked bingo card and two called balls.
- Redesigned the Neon Slots library and category cards with a glowing cabinet and a highlighted Hot Reels symbol.
- Redesigned the Pretty Penny library and category cards with a copper cabinet, coin art, and the game’s reel symbols.
- Redesigned the Sorry! library and category cards with an illustrated board, pawns, and a draw card.
- Redesigned the Treasure Pots library and category cards with a green-and-gold cabinet, jewel reels, and a pot of gold.
- Redesigned the Yahtzee library and category cards with five dice and a scorecard on red felt.
- Reduced the casino header arrows to compact artwork while preserving their existing navigation controls and touch targets.
- Removed Mine Vault’s New label and the diagonal background lines from its library and category cards.
- Removed the decorative ruled lines from the Pretty Penny and Treasure Pots cabinet backgrounds.
- Removed the grid outlines and striped reel background in Big Money Deluxe while keeping winning positions highlighted.
- Reveal Winnings keeps the result panel and text positions steady across losses, wins, and free-spin awards.
- Reworked Game Settings into a compact layout with the odds, payout preview, and Save Settings together.
- Settings descriptions are centered and padded, and multiline win messages scroll with the phone reel area.
- Settings page titles and option labels use consistent title case.
- Short desktop windows remove excess padding above the hand while preserving selected-card lift and focus clearance. Very short windows also tighten action spacing and use a compact elapsed-time badge. The 800 by 450 and 800 by 500 layouts fit without vertical page scrolling when selecting properties, actions, money, or wilds.
- Stacked the reels above the play controls across browser sizes. On shorter screens, open Controls for wager settings and session actions.
- Table tools has a centered heading below its Close button.
- Tools opens Manage, Wilds, Settings, Undo, Clear, and History in a separate dialog. Close or Escape returns to the table, and choosing a tool closes the dialog before continuing. Utility button rows no longer add height to the game.
- Updated Bingo settings labels to use title case across the Hall, Dealer Console, and dauber options.

### Reliability

- Confirmed Monopoly Deal mobile scrolling is fixed, with the completed layout corrections described in Help and the game guide.
