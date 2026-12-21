# Supabase Auth Leaked-Password Protection

Status: owner-approved (A11); configuration action remains outstanding.
Project: `dddrsrplpvkncndpvxsn`.
Last reviewed: 21 December 2026.

## Required setting

Enable Supabase Auth leaked/compromised-password protection so newly created or changed passwords that appear in the known compromised-password corpus are rejected.

This is a Supabase Auth project configuration setting, not a PostgreSQL migration. A database migration cannot safely enable it.

## Safe configuration procedure

1. Open the Supabase Dashboard for the Reevizit Auth project.
2. Open **Authentication → Settings** (the current dashboard may expose it under Auth password security).
3. Enable **Leaked password protection**.
4. Save the setting.
5. Capture the project name/reference, setting state and timestamp in the security operations record. Do not include secrets or user passwords.
6. Test using a known compromised test password in an isolated test account. Confirm the password is rejected during signup and password change/reset. Use a deliberately unique, strong test password for successful control cases.
7. Confirm existing accounts are not automatically locked out or forced to reset merely because the setting is enabled. Existing users should be subject to the new rule when they create or change passwords, consistent with Supabase Auth behaviour.
8. Record the dashboard evidence and test result.

## Plan dependency

Supabase documentation states that leaked-password protection is available on the Pro Plan and above. Confirm the project's current plan before scheduling the change; do not upgrade or incur cost without owner approval.

## Current evidence

The connected Supabase organization was checked on 21 December 2026 and is on the **Free** plan. Supabase documents leaked-password protection as available on Pro Plan and above. Therefore A11 cannot currently be enabled on this project without a paid-plan change. No upgrade or billing action has been taken.

The previous Reevizit security audit found this control disabled. The available Supabase database tools do not expose the Auth password-security setting, and no dashboard configuration change has been made in this task. Therefore A11 remains **not enabled / not verified** until the project is on an eligible plan and the steps above are completed.
