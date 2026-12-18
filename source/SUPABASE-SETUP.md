# Turning on accounts (Supabase)

1. Create a free project at supabase.com.
2. **SQL Editor**: paste `supabase-setup.sql` and run it.
3. **Authentication > URL Configuration**: set Site URL to `https://daipanl.github.io/opening-trainer/` and add the same address under Redirect URLs.
4. **Authentication > Sign In / Providers > Email**: keep "Confirm email" on. Set the minimum password length to 8 or more.
5. **Google sign-in**: in Google Cloud Console, create an OAuth client ID (Web application). Use `https://daipanl.github.io` as an authorized JavaScript origin, and the callback URL that Supabase shows on its Google provider page as the redirect URI. Paste the client ID and secret into Supabase > Authentication > Sign In / Providers > Google, then turn it on.
6. **Project Settings > API Keys**: copy the Project URL and the publishable (anon) key into `config.js` at the root of this repository.

Two-step verification (authenticator apps) is on by default in Supabase. Each person turns it on for their own account from the app's Account page.

Supabase's built-in email sender only sends a few emails an hour. That's fine for a handful of people. For more, add your own SMTP provider under Authentication > Emails.
