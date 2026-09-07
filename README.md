# FMB Daily Tracker

Build a polished, production-ready responsive web app for daily FMB (Faizul Mawaid il Burhaniyah) thali management for a Dawoodi Bohra community in Dungarpur, Rajasthan. The goal is to replace the current daily Google Form shown in the attached screenshots with ONE permanent website where registered families/users can return every day and simply mark whether today's thali is required, while the masjid committee gets a secure admin dashboard with the consolidated daily count and thali-wise list.

Important: Use the screenshots as visual/context reference for the existing Google Form, but create a much cleaner, premium, respectful community-oriented design—not a copy of Google Forms.

Core user experience:
- Mobile-first, extremely simple for elderly and non-technical users.
- Landing/login screen for registered users using mobile number + OTP authentication.
- First-time registration captures full name, mobile number, and thali number(s). Allow one family account to manage multiple thali numbers.
- Remember the logged-in user so daily visits don't require entering thali number again.
- Daily home screen prominently shows today's date, today's FMB menu/meal name, and each registered thali with a clear YES / NO choice for whether the thali is required today.
- Confirmation before saving and clear success state after submission.
- Users can change today's response until the committee's configured cutoff time.
- Automatically advance to a new day; users should never have to fill a new form.
- Show a simple status/history view for the user's recent days.

Admin/committee side:
- Secure admin login and dashboard.
- Dashboard cards: today's total registered thalis, required, not required, and no response.
- Thali-wise table with thali number, family/name, mobile, today's status, and last updated time.
- Search/filter by thali number, name, and status.
- Admin can configure today's meal/menu, date, cutoff time, and active/inactive status.
- Historical daily reports with date-wise totals.
- Export daily data to CSV/Excel-friendly format and print-friendly report.
- Admin can manage registered families and their thali numbers.
- Audit-friendly timestamps.

Design:
- Premium but calm Islamic/community aesthetic: deep green, warm ivory, subtle gold accents, elegant Arabic-inspired geometric details used sparingly. Do not use cliché mosque domes/moons/lanterns everywhere.
- Clear large typography, large touch targets, excellent contrast, mobile-first responsive layout.
- Header should say “Faizul Mawaid il Burhaniyah” and subtitle “Daily Thali Management”.
- Include Dungarpur context subtly.
- Add a polished dashboard and empty/loading/error states.

Technical expectations:
- Use the project's standard full-stack TypeScript stack.
- Use a real PostgreSQL/Supabase database for users, families, thalis, daily meal settings, daily responses, admins, and audit timestamps. Do not make this only a static mockup.
- Implement proper row-level/security considerations so ordinary users cannot access admin data.
- Use clean reusable components and validation.
- Seed the app with realistic demo data so the UI is immediately demonstrable, clearly labeled as demo data.
- Keep architecture ready for production OTP integration; if live SMS OTP credentials are unavailable, provide a safe demo OTP/dev mode rather than pretending real SMS is active.
- Make the first version fully functional with the main user and admin flows, not just a landing-page mockup.

Please start by building the complete first version and make it visually impressive and practical for actual committee use.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://fmbdungarpur.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/48dc7ccc-9f62-4a31-9f52-7bbb7ee523ea).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
