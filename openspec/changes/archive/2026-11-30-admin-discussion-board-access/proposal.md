## Why

Administrators currently have an endpoint for listing every discussion board, but the discussion dashboard loads only boards the current user created or joined. As a result, staff cannot reliably find and participate in every board or use the existing board management controls across the full directory.

## What Changes

- Make the discussion board directory show every board to global staff, while regular users continue to see only boards they can access.
- Give global staff the same board-level participation and management capabilities as the creator, including opening boards, posting, and managing board settings, members, and content.
- Preserve board membership and creator attribution when staff act on boards they did not create; staff actions must not silently change the board creator.

## Capabilities

### New Capabilities
- `discussion-boards`: Defines board visibility, participation, and management permissions for members, creators, board admins, and global staff.

### Modified Capabilities

## Impact

- Frontend discussion board directory, board forum, and management controls.
- Discussion board and post authorization in the backend API.
- Default discussion-board listing and board-management APIs; no new external service dependency is expected.
