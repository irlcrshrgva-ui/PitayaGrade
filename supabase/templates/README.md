# PitayaGrade email setup

Use the [project SMTP settings](https://supabase.com/dashboard/project/eoyavrafpumtefbzcnlm/auth/smtp) to enter the verified sender name, address and SMTP connection details. Keep credentials in the dashboard. Check provider cost and quotas before enabling delivery.

In [URL configuration](https://supabase.com/dashboard/project/eoyavrafpumtefbzcnlm/auth/url-configuration) allow the exact URL https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/site/cloud.html and use that URL as the default destination for the mobile signup flow if appropriate.

Open [Auth email templates](https://supabase.com/dashboard/project/eoyavrafpumtefbzcnlm/auth/templates). Save the previous templates before making changes. Copy the HTML source from each matching file and preserve the Supabase confirmation URL variable.

| Template | HTML | Subject |
|---|---|---|
| Confirm signup | [confirmation.html](confirmation.html) | Confirm your PitayaGrade account |
| Invite user | [invite.html](invite.html) | Join PitayaGrade |
| Reset password | [recovery.html](recovery.html) | Reset your PitayaGrade password |

Use separate disposable recipients for public signup and administrator invitation. Capture the branded message with private details covered. Open each action on the intended domain, complete setup, sign in and check the audit event. Verify an old link cannot be reused. Do not give the evaluator your personal account.

The files here are source templates. Publishing the website does not install the templates into Supabase Auth.
