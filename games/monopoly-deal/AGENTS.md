## No pull request creation

- Never create or open a pull request for repository work. A push request authorizes validated work to be pushed directly to `main`; it does not authorize creating a pull request. Keep existing tests, security checks, Code Quality, and branch protections. If direct pushing is blocked, report the blocker without opening a pull request or bypassing protections. Existing pull requests may be inspected or resolved only within the user's authorized task.

## README content and editing authorization

- Never create, modify, rewrite, reformat, rename, or remove README files unless the user explicitly requests that README change for the current work. Requests for features, fixes, documentation, release notes, builds, version changes, commits, or pushes do not by themselves authorize README edits.
- Program README files must contain only the program description. Keep setup instructions, development details, usage guides, changelogs, release notes, badges, and other content in their appropriate separate files. This content standard does not authorize cleaning up an existing README without an explicit request.
- Preserve the existing description and any unrelated user work when an authorized README edit is narrower than a full rewrite. Do not automatically update a README as part of another workflow.

## Release-note accuracy and consolidation

- Review the actual source and release history since the preceding released version before describing a feature as new. A feature already present in an earlier release must be described as improved or fixed, with the specific completed behavior, rather than added again.
- Describe each feature's net completed behavior for the pending release. Combine its initial implementation and refinements made before that release into one coherent entry or a small set of distinct outcomes. Do not narrate an added-then-fixed development sequence as separate release accomplishments.
- Include only implemented and verified changes. Keep unresolved findings and planned work out of completed release notes; maintain them in the appropriate issue or Help content instead.
- Reconcile current in-program notes, changelogs, and matching GitHub release notes against the same completed change set. Preserve distinct changes and historical release content, versions, and dates. Remove duplicate current entries only after verifying that the preceding release already included the claimed behavior.
- Apply each destination's existing presentation rules: meaningful alphabetical categories and bullets in the program, and a single alphabetical bullet list on GitHub. Preparing accurate notes does not authorize a version change, build, push, or release publication.

## Monitor only on request

Only monitor jobs, downloads, installs, devices, or other ongoing work when the user explicitly asks for monitoring or asks you to wait for a specific outcome. This applies to every task, workspace, and tool. A request to start background work authorizes starting it and confirming that it started. Leave periodic checks, status updates, and monitoring schedules for an explicit request. For a one-time status question, check once and report the result. Background work can continue independently.

## Font sizes

- Always specify font sizes in points (`pt`) in user interfaces, stylesheets, templates, documents, generated assets, and documentation. Convert point values only at the boundary of an API that requires a different unit.

## Push and release-note scope

- When the user asks to push, default to all pending work in each repository covered by the request. Include all local commits awaiting push, staged and unstaged changes, and untracked project files that belong in Git. Review the full set, commit as needed, and verify the remote branch after pushing. For a suite-wide or organization-wide push, inspect every repository in that scope. Honor any narrower scope the user specifies.
- Push when the user explicitly requests it or when an existing project-specific workflow provides standing authorization. A push request authorizes that operation. Keep existing build, version, and release publication rules in effect.
- When the user asks to update release notes, default to every completed user-facing change for the current or requested release. Review work since the preceding release across all affected components, including earlier changes already committed or pushed and completed changes still pending locally. Preserve existing entries and reconcile the changelog, in-app notes, and any matching existing draft prerelease where applicable. Honor any narrower scope the user specifies.

## Build requests and installer delivery

- Established destination search roots, relative to the user’s Dropbox folder, include `MCR Development/main-primary development/program development/PROGRAMS DEVELOPED/<suite>/<program>/`, `Chris Muha/MCR UTILITIES/<suite>/<program>/`, and `Chris Muha/2. DELETE WHEN DONE/flash drive updates/app updates/<suite>/<program>/`. Discover and verify actual suite/program folder names and any additional existing destinations instead of assuming capitalization or creating a new structure. Apply the flash-drive opt-in rule before delivery there.
- Flash-drive updates are opt-in per project: update that location only when the project already has installers there. If no installers for that project are present, do not create its flash-drive folder or add installers unless the user explicitly asks. An empty project folder does not authorize adding installers. Existing projects follow the direct-in-folder latest-DMG-and-EXE standard; preserve the explicit-authorization requirement for removing older files.
- Do not run test, trial, or verification builds routinely. Build only when the user requests a build or when a build is genuinely necessary to implement or diagnose the requested work. Prefer focused non-build checks when they are sufficient; do not run extra builds after a valid requested build succeeds.
- A requested installer build includes delivery to the user's existing distribution locations. Before building, search the user's established Dropbox project archives, utilities folders, flash-drive updates folders, and any other previously used destinations for that program. Verify unexpected empty searches with a second search; do not invent replacement locations or leave the only deliverable in the repository build folder.
- Record the discovered destinations for the current task and copy the completed installers to every applicable existing location after a successful build. Use the latest explicitly authorized version; never increment the version merely to build it. If a fresh matching build already exists, verify and reuse it rather than rebuilding unnecessarily.
- Desktop delivery requires one universal macOS DMG for Intel and Apple silicon and one Windows EXE installer containing both x64 and ARM64 builds. Distribute only the finished installers, and verify version, architecture coverage, and matching source/destination hashes.
- In project archives and utilities folders, place installers directly under `versions/pre-releases/v<version>/` for prereleases or `versions/releases/v<version>/` for stable releases, following existing version folder names. Do not add dated build subfolders.
- In flash-drive updates, place the latest DMG and EXE directly in the existing program folder without version subfolders. Replacing an older version or removing installers still requires explicit user authorization; when authorized, verify both new installers before removing only the specifically superseded files. Preserve historical builds in other locations.
- Building or distributing installers does not authorize a Git push, GitHub release publication, or a version change. Keep a prepared GitHub release unpublished unless publication is explicitly requested.

## Current version and release-note policy

This policy applies throughout this workspace and its child repositories. It supersedes conflicting older instructions below, including automatic version increments and historical instructions claiming precedence.

- Whenever release notes change, check GitHub for an existing draft prerelease matching the current version. If one exists, update that draft's release notes as part of the same task; no separate request is needed. Preserve existing entries and include only completed changes. Follow the current release standard: title `version <version>`, tag `v<version>`, and one list of bullets alphabetized by their text, with no categories, summaries, dates, headings, or build metadata. Verify the remote title, tag, bullet content/order, and that draft and prerelease flags remain enabled. This does not authorize creating a new release, changing versions, pushing commits, or publishing.
- Never change a program, package, release, or build version unless the user explicitly requests that version change for the current work. Fixes, features, packaging, release-note updates, and draft creation do not authorize a version bump. Keep working in the current version or existing draft; checking for a draft is not permission to increment a version. Do not run tools that automatically advance versions without that explicit request.
- Always update the current version's release notes when making user-facing changes. Record the actual completed behavior, preserve existing entries, and keep in-program notes, their source data, changelogs, and the matching existing GitHub draft prerelease consistent. Do not invent changes or push, publish, or change a version merely to update notes.
- Inside programs, organize each version's release notes into meaningful feature or change categories. Alphabetize category headings and alphabetize the change bullets by their text within each category. Use real bulleted lists rather than paragraphs or numbered changes. Keep version history newest first; do not alphabetize version numbers.
- Give in-program release notes a polished, theme-aware design: a clear What’s New header with the current version and a concise summary, a prominent Latest Version section, category icons with readable headings, well-spaced bullet lists, and expandable older versions under Version History. Preserve all historical content. Use the program's existing design tokens, strong contrast in light and dark themes, responsive spacing, a comfortably sized scrolling content area, and clear Close or Done controls with keyboard access. Avoid clipped text and tiny nested scrolling boxes.
- Keep GitHub release bodies as a single alphabetical bulleted list without categories, summaries, dates, or extra headings. Use title `version <version>` and tag `v<version>`. Keep releases unpublished as draft prereleases unless the user explicitly requests publication.
- Use `TBD` for an unpublished version's in-program release-note and changelog date. Preserve historical in-program dates. Do not put dates in GitHub release titles or bodies.
- Before completing release-note changes, verify category and bullet ordering in the source and in-program display. When updating an existing GitHub draft prerelease, also verify the remote bullets and confirm draft/prerelease status remains enabled.
- Write reusable suite guidance in generic terms. Describe the desired behavior and design directly; do not name another repository or program as the standard or reference to imitate.

## Release version numbering

- Use a separate release sequence for each versioned project. A new sequence starts at `1.0.0`. Use all three version numbers, including a zero patch, in public labels, documentation, metadata, and GitHub release titles and tags. Display labels and tags use the existing `v` prefix, such as `v1.0.0` and `v1.0.4`.
- Use patch increments `.1` through `.4` within a minor series for small user-facing fixes and refinements. Advance the minor number and reset the patch for a substantial feature or coherent set of larger user-facing improvements. Continue the same pattern through `v1.4.0`. An explicitly authorized major-series rollover starts at `v2.0.0`. At patch `.4`, use the next planned release or follow an explicitly requested maintenance version.
- Choose the increment from the completed user-facing changes going into the release, including work in the commits being prepared. Treat related commits as one release. Keep routine internal changes, documentation, tests, dependency maintenance, and packaging in the current or pending version. Review existing drafts and reuse a matching pending version when appropriate. Bump the version only when the user explicitly requests it for the current work.
- Keep public labels consistent across the app, guides, and release notes. Preserve historical version identifiers and dates. Apply project-specific version exceptions where they are explicitly documented.
- Monopoly Deal follows the separately documented version sequence below.

## Current cross-suite Git and GitHub release rules

These rules apply to this workspace and all child repositories. They supersede conflicting older instructions below about Git pushes or GitHub release creation, naming, formatting, and publication.

- When asked to create or prepare a GitHub release, leave it unpublished as a draft prerelease (`--draft --prerelease`). Do not publish it, remove draft status, or make it stable unless the user explicitly requests that action. Permission to push is not permission to publish a release.
- Use this release naming standard: release title `version <version>` and tag `v<version>` (for example, `version 1.3.3` and `v1.3.3`).
- Do not include dates in GitHub release titles or bodies: no date headings, dated summaries, or build-date footers. GitHub's automatic timestamps are outside this rule.
- GitHub release bodies contain only change bullets alphabetized by their text, with no extra headings, summaries, or build metadata. Preserve the content of each entry. Use the same format across all projects; only the version and change bullets vary.
- Use `TBD` for the app release-note and changelog date of an unpublished version. Preserve existing historical app/changelog dates; GitHub release titles and bodies remain date-free.
- Before bumping a version or creating a release, check GitHub for an existing project draft. Reuse the pending draft version when appropriate rather than creating duplicate releases or unnecessarily incrementing the version.
- After creating or editing a GitHub release, verify its title, body, alphabetized bullets, draft/prerelease flags, and uploaded assets. Drafts may remain without installers while being prepared; preserve existing installer asset rules.

# Monopoly Deal release version

The current Monopoly Deal version is **v1.6.0**, one increment from v1.5.0, following the user's correction on November 15, 2026.
This game-specific version is an exception to the suite's minor-number range. Do not infer extra releases from commits or development milestones.
Keep all completed current work in one v1.6.0 release entry. Preserve distinct change notes and the dated v1.5.0 and older history.
Do not advance the version unless the user explicitly requests a new version for the current work.
Keep the launcher, game UI, guide, About history, release-notes page, and version tests consistent.

## Content punctuation

Do not use em dashes or long runs of hyphens in Coming soon content or release notes. Use short sentences, commas, or colons.

## Mobile scrolling issue

Keep the Chrome mobile page-scrolling issue listed in Known issues until the user explicitly verifies that it is fixed. Automated checks alone do not authorize removing it.

The user has now confirmed that the reported Chrome mobile scrolling issue is fixed. Keep its Fixed status and completed layout explanation in the guide, Help, and release notes unless a new issue is reported.

## Release date

The unpublished v1.6.0 release uses **TBD** until the user provides a release date. Commit dates are not publication dates. Preserve the dated v1.5.0 history and add new changes to v1.6.0.

## Git commit messages

- Use this format for every Git commit you create in this workspace and its repositories. Write a short, specific subject in the imperative mood, followed by a blank line and a bulleted body. Keep any repository-required prefix or ticket ID in the subject.
- Start each body line with `- ` and describe one concrete change or outcome. Include enough detail to understand what changed and add relevant verification when it helps. Keep the bullets short enough to scan quickly.
- Follow the existing authorization rules for commits, pushes, history rewrites, and releases.

## Dropbox online-only cleanup

- Keep archived releases and installers online-only in Dropbox. When you make an archived installer or another Dropbox item available offline for a task, return it to online-only as soon as the task no longer needs the local copy. Do this after verifying that any new or changed files have finished syncing.
- Use Dropbox’s Make online-only action and verify that the items are no longer downloaded and remain visible in Dropbox. If a copy cannot be returned to online-only, report the affected item and the reason. Preserve offline availability for active working folders and app-update copies that are intentionally kept offline.

## Installer staging and macOS presentation

- Keep release archives, distribution and app-update folders clear of hidden staging directories. Use machine-local staging whenever possible. When an atomic copy needs a temporary sibling, remove the staging file or directory in a cleanup handler on success, failure, or interruption. Before completing delivery, verify no build-created staging items remain. Remove verified-empty installer staging folders, including old `.profit-pulse-install-*` folders. Inspect nonempty folders before removal and preserve any unverified files. Keep required DMG metadata inside the disk image.
- Use a continuous light-gray background across the Finder content area of macOS installers. Show the app, centered drag arrow, and Applications shortcut together at the default opening size without clipped labels or content scrolling. Give the background enough gray padding for resized windows without enlarging the opening window. Keep required layout metadata hidden and omit `.VolumeIcon.icns`. Use the standard mounted-drive icon. Center the app, drag arrow, and Applications shortcut as one group in the content area. Verify the opening window with Finder's hidden files visible, without changing Finder preferences.

## macOS DMG volume icons

- Always omit custom macOS DMG volume icons and `.VolumeIcon.icns` from installers. Disable the DMG volume-icon setting, use the standard mounted-drive icon, and preserve the application icon. Center the app, drag arrow, and Applications shortcut as one group horizontally and vertically in the opening window. Verify that only the app and Applications shortcut appear, even when Finder shows hidden files. Do not change Finder's hidden-file preference to conceal installer contents.
