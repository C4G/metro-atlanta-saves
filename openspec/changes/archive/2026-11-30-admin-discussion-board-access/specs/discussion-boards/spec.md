## Purpose

Discussion boards provide spaces for program and cohort communities to share posts and comments. This capability defines how board members, creators, board administrators, and global staff discover, participate in, and manage boards.

## ADDED Requirements

### Requirement: Global staff can browse every discussion board
The system MUST show all discussion boards to global staff (users with the Administrator or Partner_Staff role), regardless of board membership or creator status. Other users MUST see only boards they created or belong to.
The system MUST apply this scope through the default discussion-board directory endpoint based on the authenticated user's role.

#### Scenario: Staff open the board directory
- **WHEN** a global staff user opens the discussion board directory
- **THEN** the directory includes every board in the system, including boards they did not create or join

#### Scenario: Regular user opens the board directory
- **WHEN** a non-staff user opens the discussion board directory
- **THEN** the directory includes only boards they created or joined

### Requirement: Global staff can participate in every board
The system MUST allow global staff to open and read every discussion board and create posts and comments on any board without joining it. Other users MUST be members or creators to access and participate in a board. Staff participation MUST preserve the actual author of each post and comment.

#### Scenario: Staff post to a board they have not joined
- **WHEN** global staff opens a board they are not a member of and submits a post or comment
- **THEN** the content is created on that board under the staff user's identity

#### Scenario: Non-member attempts to access a board
- **WHEN** a non-staff user who is neither a member nor the creator attempts to open or post to a board
- **THEN** the system denies the request

### Requirement: Global staff can manage every discussion board
The system MUST allow global staff to use the board creator's management capabilities on every board, including editing board details, managing members and board administrators, managing tags, and moderating board posts and comments. Staff management MUST NOT change the board's creator or implicitly add the acting staff user as a member.

#### Scenario: Staff manage a board they did not create
- **WHEN** global staff edits board details, membership, tags, or board content on a board they did not create
- **THEN** the requested management action succeeds and the board's creator remains unchanged

#### Scenario: Non-creator without board administrator privileges attempts management
- **WHEN** a board member without creator or board administrator privileges attempts a board management action
- **THEN** the system denies the action
