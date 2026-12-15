<!-- Please complete the following sections as necessary. -->

## Description

<!-- Summary of the changes, related issue, relevant motivation, and context -->

### Ticket

<!-- Link to ticket in ADO. Append ticket_id to the URL for the board that owns it.
     Board routing is not a clean cutover; run `python3 scripts/fetch_ado_ticket.py <id>`
     or check scripts/ado-boards.json for the current cutover and exceptions list. -->

This pull request resolves [#0000](https://dev.azure.com/NJInnovation/BizX/_workitems/edit/0000).

### Approach

<!-- Any changed dependencies, e.g. requires an install/update/migration, etc. -->

### Steps to Test

<!-- If this work affects a user's experience, provide steps to test these changes in-app. -->

### Notes

<!-- Additional information, key learnings, and future development considerations. -->

## Code author checklist

- [ ] I have self-reviewed this PR and removed any code, content, or CMS config it makes unused
- [ ] I have added the `pr-show` or `pr-review` label on GitHub to show or request reviews

### Tick once done, or immediately if it doesn't apply

- [ ] **UI accessibility:** I completed the affected flows with a screen reader and checked them with [WAVE](https://wave.webaim.org/extension/), or there are no UI changes
- [ ] **`userData` shape (including optional fields):** I added a migration, or the shape is unchanged
- [ ] **Environment variables:** I updated `.env-template`, Bitwarden, and our workspaces, or none changed
- [ ] **Engineering docs:** I updated any affected pages on the documentation site, or none are affected
