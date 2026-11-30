# RoleKit Form Assistant

Private Chrome extension for filling clearly labelled, empty application fields from verified RoleKit CV facts.

## Install

1. On the computer that will use Chrome, keep the SSH tunnel to the VPS open:

   ```bash
   ssh -N -L 3117:127.0.0.1:3117 your-ssh-alias
   ```

2. Open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**.
3. Select this `browser-extension` folder.
4. In RoleKit, open **Conexión y privacidad**, generate a one-time code, then paste it into the extension popup. The code expires after five minutes.

The manifest includes a public key so this unpacked extension keeps a stable origin. Its extension ID is `jkligpajclplcelnofpdlehjakpcjjno`, which RoleKit allowlists for the pairing and read-only facts API.

## Use

1. Open the employer's form and click the RoleKit toolbar button.
2. Choose the saved application and click **Rellenar datos conocidos**.
3. Review every field, attach the downloaded PDF yourself, complete unanswered questions, and submit the application yourself.

The extension reads the active page only after you click its fill button. It fills only empty, visible text inputs and textareas with clear labels. It does not overwrite existing values, select dropdowns, touch hidden fields or CAPTCHA, upload files, click submit, or send form contents back to RoleKit. Ambiguous and personal/legal questions stay blank.

The token is stored in `chrome.storage.local`. Use **Desconectar** to remove it from this browser, or revoke the extension from RoleKit settings to invalidate it on the server.

The extension uses only Chrome's `activeTab`, `scripting`, and `storage` permissions. Its host permissions are limited to RoleKit on loopback ports 3000 and 3117; job-site access comes from the active-tab grant after the user opens the popup.
