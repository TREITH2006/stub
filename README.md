# Stub

Your cinema tickets as collectible cards. Runs on your own computer and costs nothing.

## Start it

1. Install Node.js 20 or newer from nodejs.org.
2. Open a terminal in this folder and run `npm install` (first time only).
3. Run `npm start`, then open http://localhost:4173 in Chrome.

Create your account on the first page. It starts empty; every login has its own tickets.

## Add tickets

- **Photo:** take a picture or choose one. With a Sarvam key the photo is read by Sarvam AI. Without one it is read on your computer.
- **Email:** connect once with your email and a Google app password (myaccount.google.com/apppasswords, needs 2-Step Verification). If you stay connected, the app password is saved encrypted and Stub looks for new bookings when you open it. Stub opens the mailbox read-only and looks only at cinema booking senders. An app password can open the whole mailbox, so keep this computer private, and cancel the password in your Google account if you stop using Stub.
- **Paste or type:** paste the booking SMS, or fill in the form.

## What needs a key

Two extras are optional. A Sarvam AI key (dashboard.sarvam.ai) after `SARVAM_API_KEY=` turns on the smart greeting, film picks, ticket reading and Ask Stub. Sarvam charges credit per use; `AI_DAILY` (800 if empty) caps calls a day. In Sarvam's settings, set the data policy to no retention, because it keeps data until you do. Second, a free TMDB key adds real film posters. Copy `.env.example` to `.env`, paste the key after `TMDB_KEY=`, and restart. TMDB is free for non-commercial use only and asks to be credited, so a paid product needs an agreement with them. `npm run check` tells you what is working.

## Where things are

- `data/` holds accounts, tickets, ticket photos and the key that locks mailbox passwords. It is created on first start. Back this folder up; never share it.
- `public/` is the website. `hall.js` is the 3D cinema, `app.js` the pages, `style.css` the look, `parse.js` the ticket reader, `films.js` and `oscars.js` the film data, `cards/` the film pictures, `stills/` the big-screen pictures, `film/` the moving film.
- `server.mjs` is the server, `store.mjs` where things are kept, `auth.mjs` the logins, `mail.mjs` the email import, `movies.mjs` the film and actor details.

## Put it online

The same code runs online when `DATABASE_URL` points to a Postgres database. Then everyone makes an account and sees only their own tickets and photos.

- Build command `npm ci --omit=dev`, start command `npm start`, health check `/healthz`.
- `DATABASE_URL`: the Postgres address. Keep it secret.
- `SARVAM_API_KEY`: the AI key. `MAIL_KEY`: any long random text; it locks saved mailbox passwords. Without it, a mailbox can be read once but not stay connected. Keep both secret.
- `MAX_USERS` (optional, 100 if empty): sign-ups stop at this number.

Still to do before a public launch: password reset by email, Sign in with Google for mail import (Google reviews that), a privacy policy, database backups, and TMDB's agreement if you use their posters.

## Credits

Film, cast and Oscar data: Wikidata (CC0). Actor introductions: Wikipedia (CC BY-SA). Ticket reading: Tesseract.js. 3D: three.js. Screen film: cut from "JAPAN Milk Way 4K" by S3 Channel, CC BY 3.0 (Wikimedia Commons), trimmed and toned. Fonts: Hanken Grotesk, Marcellus, League Gothic, Cormorant, Bodoni Moda (Open Font License). `public/vendor/worker.min.js` has one small fix so the bundled language file loads.
