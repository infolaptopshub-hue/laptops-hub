# 15 — Client / merchant acceptance on Hostinger

**Status: NOT STARTED.** It runs only after the production cut-over (doc 13).

The owner's walkthrough and first order are the same as on Vercel. Only the host changes.

| Step | Guide | On Hostinger, also check |
|---|---|---|
| 14-step walkthrough | doc 36 | each admin save works (proves the production marker, doc 05 §2); the image upload in **Admin → Media** works |
| Notifications "Send test" | doc 37 §A | arrives at the staff mailbox from Hostinger (doc 09 #5) |
| Backup | **Settings → Backups → Create backup** | it downloads (a long request: must finish within 120 s) |
| First genuine COD order | doc 37 (supervised) | staff alert within 30 min even if the immediate attempt failed (doc 09 #6) |
| CRM still fine | open `app.laptopshub.pk` and do one normal CRM task | no slowdown (doc 19 rule) |
| easequran.org still fine | open it | no slowdown |

**Owner sign-off:** "Hostinger production accepted on ____ (walkthrough + order LH-____)". Until then, the Vercel
project stays ready for rollback (doc 14).
