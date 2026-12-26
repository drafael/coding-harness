# When the user may already be exposed

Ask what they actually did, which device and account were involved, and whether remote access is still active. Do not ask them to reopen the project to check. If work accounts or a managed device are involved, involve the security team immediately and follow its incident procedure.

| Last action | First advice |
| --- | --- |
| Received a link | Do not visit it. Confirm the assignment through a known company channel, not a contact supplied in the message. |
| Downloaded or cloned only | Leave the material closed. Avoid previews and automated imports. Ask about checkout helpers, prompts and actions already taken. Download alone does not establish compromise. |
| Opened a workspace, page or extension | Ask whether trust prompts, downloads, automatic tasks, extensions, agent tools or account consent were involved. Do not assume every open ran code. |
| Shared a screen, granted control or ran a command | End the session and stop inputting secrets. If compromise is credible, isolate the device from networks when appropriate. Coordinate with incident responders before changing or powering down managed equipment. |
| Entered credentials or approved account access | From a separate trusted device, use a known official address to secure the affected accounts. Revoke sessions, grants and exposed keys; a password change alone may not invalidate them. |

## Priorities after credible exposure

1. Stop using the affected machine for email, source control, payments and secrets. Use a known clean communication channel. If the user disclosed financial information, contact the institution through its official channel.
2. Preserve the timeline, original invitation, claimed publisher, prompts, actions and affected accounts for the responder. Do not collect sensitive logs in chat, wipe files or run unsolicited cleanup utilities.
3. With the account owners, prioritize identity provider, email, password manager, Git hosting, SSH, package registries, CI and cloud access according to what was reachable. Review recent account activity and changes to releases, tokens and recovery settings. Coordinate service credential rotation to avoid outages.
4. Ask a qualified responder about containment, forensics and recovery before trusting the device again. Deleting an app, removing a skill, a clean scan or resetting one password does not demonstrate recovery.

Offer instructions, not unilateral changes to networking, permissions, accounts or files. Distinguish actions the user confirms from actions merely advised.
