## Context

See proposal.md for motivation and specs/discussion-boards/spec.md for the behavior contract. The backend already exposes an admin all-boards endpoint and grants global staff several board management permissions. The discussion directory currently calls the member-scoped listing endpoint, while board posting and moderation checks are not consistently aligned across the two global staff roles used by the application. The current creator and member records provide the attribution and access model that must remain intact.

## Goals / Non-Goals

**Goals:**
- Reuse the existing directory and board experiences for global staff.
- Apply the same global staff definition consistently across board discovery, reading, posting, and management authorization.
- Keep board creator attribution and existing membership unchanged when staff use management powers.

**Non-Goals:**
- Changing which roles qualify as global staff or changing the application role model.
- Automatically enrolling staff in boards or transferring board ownership.
- Adding new board features unrelated to staff access.

## Decisions

- Use the default board directory endpoint for every user. The backend scopes its results from the authenticated user's role: global staff receive every board, while other users receive only boards they created or joined. This keeps role-based visibility behind one route and avoids exposing a full directory to regular users.
- Treat Administrator and Partner_Staff as global staff consistently, matching the all-boards API and frontend staff checks. Centralize or align authorization checks rather than relying on UI visibility alone; every protected operation must be enforced by the backend.
- Keep board creator and membership data as separate concepts from global staff authorization. Staff can invoke creator-equivalent controls without being added as members or replacing the creator. This preserves existing attribution and avoids side effects in board membership lists.
- Reuse the existing board forum and management UI for staff. Add no separate staff-only board workflow; the same capabilities should be available when staff open any board.

## Risks / Trade-offs

- [A frontend-only directory fix could leave staff unable to post or manage content through the API] → Align and verify backend authorization for every capability in the requirement, including both global staff roles.
- [Using global staff privileges without membership may make staff actions less visible in member lists] → Preserve the acting user's identity on posts and comments and leave existing creator and membership attribution unchanged.

## Migration Plan

No data migration is required. Deploy the authorization and directory changes together. Roll back the application release if staff access causes unintended exposure or management behavior; no persisted ownership or membership changes need reversal.
