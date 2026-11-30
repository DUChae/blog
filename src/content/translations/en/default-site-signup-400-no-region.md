---
title: "Signup returned 400 only on the main site: it wasn't blocked, members just had no region to belong to"
description: "Signup on the main (default) site always failed with 400 because of an intentional guard. Removing the guard would have stored members with no region, which weakens unique constraints and blocks orders. This post covers storing main-site members under the existing default region instead, and what I couldn't verify."
translatedFrom: 2026-11-27T16:27:55.980Z
---

# Signup returned 400 only on the main site: it wasn't blocked, members just had no region to belong to

The notice "signup is only available on regional sites" kept showing up on the main site. I thought deleting one guard line would be the end of it, but as soon as I deleted it, a bigger question followed.

> Problem: Clicking signup on the main (default) site always returned 400.
> Fix: I removed the guard and changed main-site members to be stored as belonging to the default region, not as members with no region.
> Result: jest, tsc, and eslint passed, and in production I confirmed that the responses changed for logging in with a nonexistent account (401) and for invalid signup input (400). I didn't verify that signup carries through to login and placing an order.

## Why signup returned 400

The browser console had only one line: `POST /api/auth/register 400 (Bad Request)`. That alone didn't reveal the cause, so I checked the message on the signup screen. The screen was showing the `message` from the server as is.

Searching the repository for that message pointed to one place in the backend, `register()`. It's code that throws 400 when converting the tenant to a region id comes back empty.

```ts
// Simplified code
const tenantRegionId = await this.resolveTenantRegionId(tenant);
if (!tenantRegionId) {
  throw new BadRequestException('해당 지역 사이트에서만 회원가입이 가능합니다.');
}
```

It wasn't a bug; it was an intentional guard. Using `git log -S` to find the commit that introduced the message, it turned out to be the commit that first built signup. The rule had been there from the start.

On the main site, `resolveTenantRegionId` always returns `null`. So the guard made signup on the main site always fail.

## Removing only the guard stores members without a region

The shortest fix is to delete the guard. Members then get stored with `regionId` as `NULL`. Reading the login code, a regular member passes when both the member's `regionId` and the tenant are `null`, so login looked like it would work too.

The problem was duplicate checking. The members table has composite unique constraints on `(login_id, region_id)` and `(email, region_id)`. Postgres doesn't treat `NULL` values as equal to each other, so for members without a region, the constraint doesn't stop the same login ID from going in twice. Only the app's duplicate check remains, and if two signups happen at the same time, the database can't stop them.

So at first I added two partial unique indexes that apply only when `region_id IS NULL`. Before deploying, I checked read-only in the production database that no `NULL`-region members had overlapping login IDs or emails, and there were none. Then I deployed the guard removal and the indexes together.

## The region for members already existed

After the deploy, I confirmed that a member row signed up from the main site had appeared in the production database. Signup worked, but I reconsidered whether this was the right shape. Querying the production database, a region row with `code = 'default'` already existed. The cart code was also interpreting the main site as that row.

The order code stood out even more. When creating an order, it uses the member's `regionId` as the order's region, and if there's no value, it rejects with "Order region could not be determined." Judging by the code path alone, members without a region could sign up and log in but couldn't place orders. I didn't actually try placing an order to confirm it.

| Option | Upside | Downside |
| --- | --- | --- |
| Store without a region and guard with partial unique indexes | Barely touches the login path | Orders may be blocked. It also adds an exception to the per-region isolation principle |
| Store as belonging to the default region | The existing unique constraints keep working, and orders get a region too | Touches signup, login, reset, and token verification |

I went with the second. The region row already existed, and being able to use the existing constraints as they are weighed heavily.

## Only regular members resolve to the default region

The one place I changed is `resolveTenantRegionId`. It takes the account type and resolves the main site to the default region row only for regular members.

```diff
-  async resolveTenantRegionId(tenant: string): Promise<string | null> {
+  async resolveTenantRegionId(
+    tenant: string,
+    accountType: AccountType = 'MANAGER',
+  ): Promise<string | null> {
     const code = tenant?.trim().toLowerCase() || 'default';
-    if (code === 'default' || code === 'main') return null;
+    if (code === 'default' || code === 'main') {
+      if (accountType !== 'USER') return null;
+      const defaultRegion = await this.prisma.region.findFirst({
+        where: { code: 'default', deletedAt: null },
+        select: { id: true },
+      });
+      return defaultRegion?.id ?? null;
+    }
```

Managers and super admins need to log in on the main site without a region, so they still get `null`. The six places that used this function (signup, login, password reset request and confirmation, token verification, refresh) now pass the account type. Every caller already knew the account type, so each call site change was a single argument.

The partial unique indexes I added the day before were no longer needed, so I removed them with a new migration. Instead of editing a migration file already applied in production, I created a separate migration that drops them.

I also moved one piece of production data. Members signed up without a region split into two groups: the test member I had just created, and two old rows. One of the two old rows belonged to a manager responsible for a specific region, so I decided not to move it to the default region and left it alone. Only the test member was moved to the default region.

## Results and what I couldn't verify

The backend's `tsc`, `eslint`, and full `jest` suite passed. There are two new tests. They check that signup on the main site is stored with the default region id, and that managers have an empty region on the main site.

After the production deploy, I confirmed that logging in with a nonexistent account returns 401 and signing up with a password under 8 characters returns an input validation 400. The old region restriction message no longer appeared.

There are things I couldn't verify. I didn't personally go through a new member signing up, logging in, staying logged in after a refresh, and placing an order, because it would create members in the production database. That path is the core of this change, so it's the biggest gap.

There are limits too. Every time a regular member accesses the main site, there's one extra region lookup. That includes token verification, so it may be a high-traffic path, and I didn't measure it. Also, if the default region row doesn't exist, it falls back to `null` as before, so members without a region could quietly be created again. Production has the row right now, but the code doesn't prevent that case.

---

*This post was originally published on Velog on 2026-11-23. Original (Korean): [대표 사이트에서만 회원가입이 400이었어요, 막힌 게 아니라 회원이 갈 지역이 없었어요](https://velog.io/@du-log/default-site-signup-400-no-region)*
