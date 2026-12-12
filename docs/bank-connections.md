# Moni Money | Private bank connections

The bank-hub function authenticates each request through Supabase Auth. The existing personal ASB account stays bound to AKAHU_OWNER_ID. Other people can review an NZD CSV in memory or use their own Akahu consent once the full application is approved. Never collect personal API keys from other users.

## Full app activation

1. Complete Akahu application registration and accreditation for ongoing, read-only NZD account and transaction access. Request ACCOUNTS and TRANSACTIONS only. Register exactly https://jayjett.github.io/my-budget/bank-return.html and keep the callback on the same origin as the app.
2. Apply the bank links migration with Supabase Vault enabled and deploy bank-hub with verify_jwt enabled. In the test project set MONI_AKAHU_CLIENT_ID and MONI_AKAHU_CLIENT_SECRET in Edge Function secrets using the full sandbox application. Leave these absent in production until approval. Never replace the personal ASB secrets with these credentials.
3. Use two independent test logins. Check denial, cancelled consent, replayed state, successful return within 60 seconds, account selection, expired credentials, disconnection, and sign-out during a refresh. Verify each login sees only the accounts authorised for it. Complete the provider review before enabling production credentials.
4. Disconnect a connection before deleting a user. The disconnect endpoint revokes consent. A database cascade deletes the vault entry but cannot revoke upstream access by itself. Use My Akahu for the personal connection.
5. Check settings if the hosting origin changes. Use the same callback in the Edge Function and provider registration.

The browser holds one feed at a time and retains no bank rows across reloads. Choosing a CSV replaces the live view. Saved rules contain hashed match keys and category references. Comparisons prorate the current plan over the chosen rolling period. Transactions are settled only. Credits and transfers do not reduce spending. Never treat this as a bank balance.
