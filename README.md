# NURA NINI BOT 🌸

A starter WhatsApp bot with a private web dashboard, QR/pairing connection options, and basic commands.

## Important safety notes
- Use this only with a WhatsApp account you own or are authorized to manage.
- Do not share your pairing code, QR code, `auth_info_baileys` folder, `.env` file, or admin password.
- Never upload `.env` or `auth_info_baileys` to GitHub. They are ignored by `.gitignore`.
- Keep the dashboard private. Do not publish it without adding HTTPS, secure hosting, and stronger access controls.
- WhatsApp may restrict automated or unofficial clients. Use responsibly and follow its terms.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Set a strong private `ADMIN_PASSWORD` and `SESSION_SECRET`.
4. Run `npm install`
5. Run `npm start`
6. Open `http://localhost:3000`

Log in with your `ADMIN_PASSWORD`. Choose QR or enter your own phone number in international format for a pairing code.

## Commands
- `.menu`
- `.ping`
- `.owner`

Private mode restricts commands to `OWNER_NUMBER` when it is configured. If no owner number is configured, private mode ignores all commands. Set `OWNER_NUMBER` to your own number before using commands.

## Hosting
This app needs a Node.js host that supports persistent storage for `auth_info_baileys`. A static host such as Netlify cannot run this backend. Configure the environment variables on the host and ensure persistent disk storage is enabled before connecting WhatsApp.
