# Data retention (purge jobs)

Run by `JobsModule` (`RetentionService`) every 6 h, in batches of 500 rows (max 40 batches per table per run), idempotent and resumable.
Windows are environment settings; rows are removed only after the window.

| Table | Rows removed | Window (default) |
|---|---|---|
| `sessions` | expired (idle or absolute) or revoked | 7 days after (`RETENTION_EXPIRED_TOKENS_DAYS`) |
| `email_verification_tokens`, `password_reset_tokens` | expired or used | 7 days after (same setting) |
| `idempotency_keys` | all | 48 h after creation (`RETENTION_IDEMPOTENCY_HOURS`; keys replay for 24 h) |
| `carts` + `cart_items` | anonymous (guest) carts with no activity | 30 days (`RETENTION_GUEST_CARTS_DAYS`). A signed-in customer's cart is never purged |
| `email_outbox` | all | 30 days (`RETENTION_EMAIL_OUTBOX_DAYS`) |
| `email_outbox` token mails (`verify-email`, `password-reset`, `newsletter-confirm`) | body, html and link fields overwritten, row kept | 48 h (`RETENTION_TOKEN_MAIL_HOURS`) |

Not covered yet (audit M4): `payment_events`, `contact_submissions`, anonymising `orders.ip` / `user_agent`.
Manual run: `JobsService.runNow("retention")` (no HTTP endpoint on purpose).
