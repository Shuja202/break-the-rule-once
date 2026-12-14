# Break the rule once

The Parents for STEM group has one rule: only educational posts. This page is the one exception.
Parents buy Shuja a coffee (Rs 300, 700 or 1,500), and he wishes them or their child a happy birthday in the group on the day.

- `index.html`: the public page with the order form
- `admin/`: the login and order list (only you can see orders)
- `assets/config.js`: prices, payment details and Supabase keys, all in one place
- `supabase/schema.sql`: the database table, a private bucket for screenshots, and the security rules

No build step: it's plain HTML, CSS and JavaScript, so GitHub Pages can serve it as is.

## Setup (about 15 minutes)

### 1. Supabase

1. Create a free project at supabase.com.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, change `you@example.com` at the bottom to the email you'll log in with, and run it.
   Don't commit your real email back into the file.
3. Go to **Authentication > Users > Add user**, and create a user with that same email and a strong password.
4. Go to **Authentication > Sign In / Providers** and turn off **Allow new users to sign up**. Then nobody else can create an account.
   (Even if someone did, they still couldn't see orders, because only emails in the `admins` table can.)
5. Go to **Project Settings > API** and copy the **Project URL** and the **anon public** key.

### 2. Config

In `assets/config.js`:

- paste the Project URL and anon key
- fill in your EasyPaisa and JazzCash account titles and numbers
- change prices or tier names if you like (if you change a tier `id`, change it in `schema.sql` too)

Replace `assets/qr-easypaisa.svg` and `assets/qr-jazzcash.svg` with your real QR codes.
If yours are PNGs, name them `qr-easypaisa.png` and `qr-jazzcash.png` and update the two `qr:` paths in `config.js`.

### 3. GitHub Pages

```bash
cd break-the-rule-once
gh repo create break-the-rule-once --public --source=. --push
```

Then on GitHub, go to **Settings > Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, and save.
The site will be at `https://YOUR-USERNAME.github.io/break-the-rule-once/` and the admin at `.../admin/`.

(GitHub Pages needs a public repo on a free account. Nothing secret is in the repo: the anon key is designed to be public, and the database rules keep orders private.)

## Using the admin page

- **To check**: new orders. Open the screenshot, compare it with your EasyPaisa or JazzCash history, then press **Mark as paid** or **Reject**.
- **To announce**: paid orders, sorted by the next birthday. **Copy birthday wish** gives you a draft to paste into the group, then press **Mark as announced**.
- Each order has the payer's WhatsApp number as a link, in case you need to ask something.

## What's protected

- Visitors can only add an order. They can't read anyone's order, number or screenshot.
- Screenshots go into a private bucket (5 MB max, images only), and you see them through links that expire after an hour.
- Only logged-in emails listed in the `admins` table can read or update orders.
- Everything visitors type is escaped before it's shown on the admin page.
