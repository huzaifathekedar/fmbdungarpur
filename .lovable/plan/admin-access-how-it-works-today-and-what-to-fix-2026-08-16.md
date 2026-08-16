# Admin access: how it works today, and what to fix

## Current state (verified)

Committee (admin) access is granted only at registration time: if the mobile number entered during first-time registration is in a hardcoded allow-list (`9999900000`), that account gets the `admin` role. Everyone else becomes `member`.

Right now the database has 13 families and **zero admin accounts** — nobody can open the committee dashboard yet.

## How you can log in as admin today

Go to the sign-in page, choose first-time registration, and register with:
- Mobile number: 9999900000
- Any name, any unused thali number (e.g. 900)
- A 4-digit PIN of your choice

That account is created with the admin role and lands on the committee dashboard. Afterwards you log in with thali number 900 + your PIN.

## Proposed improvement

The hardcoded-mobile rule is fragile: a real committee member who already registered can never be promoted, and the magic number is easy to lose.

1. Grant admin to a chosen existing family directly (one-time), so a real committee account gets access without re-registering.
2. Add a "Committee access" control in the admin dashboard family table: promote/demote any family to admin, alongside the existing Reset PIN and Enable/Disable actions.
3. Keep the bootstrap allow-list only as a fallback for the very first admin.

## Technical notes

- Roles live in `user_roles` (`app_role` enum), read via the `has_role` security-definer function; RLS is unchanged.
- Promotion/demotion runs in a new admin server function that verifies the caller is an admin before writing to `user_roles`.
