## 1. Staff Board Discovery

- [x] 1.1 Load the all-boards directory for global staff and the member-scoped directory for other users; verify staff see boards they did not create or join and regular users remain scoped.
- [x] 1.2 Ensure staff can open board details and the creator management interface from any directory result; verify the selected board and its creator attribution remain correct.

## 2. Consistent Staff Authorization

- [x] 2.1 Align backend board read, post, and comment authorization for Administrator and Partner_Staff without requiring board membership; verify both roles can participate and non-members without staff privileges are denied.
- [x] 2.2 Align backend board management and moderation authorization for both global staff roles across board details, members, board administrators, tags, posts, and comments; verify management actions do not change creator attribution or implicitly create membership.
- [x] 2.3 Align forum controls with backend permissions for global staff; verify staff can see and use the same participation and management controls on boards they do not own.

## 3. Verification

- [x] 3.1 Add or update frontend and backend coverage for staff directory scope, non-member staff participation and management, role consistency, and denied non-staff access; verify the relevant project test suites pass.
