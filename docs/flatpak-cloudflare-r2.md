# Hosting a Multi-App Flatpak Repo on Cloudflare R2

One shared Cloudflare R2 bucket behind `flatpak.johnperry.uk` can serve **all** of your personal Flatpak apps (like a mini Flathub) with fast CDN downloads and no GitHub Pages timeouts.

## Size vs. Cloudflare R2 Free Tier

| Metric | Dropout Big Picture | R2 Free Tier (Monthly) | Share Used |
| --- | --- | --- | --- |
| Storage | **~131.7 MB** compressed Flatpak repo *(~274 MB unpacked Electron)* | **10 GB** (10,240 MB) | **~1.3%** |
| Egress / bandwidth | Unlimited | **$0 / unlimited** | **0%** |
| Class A ops (uploads) | ~300 per release | 1,000,000 | **<0.1%** |
| Class B ops (downloads) | ~300 per fresh install, much less per delta update | 10,000,000 | **<0.1%** |

> Even with several releases and multiple Electron apps in the same bucket, you stay comfortably under 10% of the free tier.

---

## One-Time Cloudflare Setup

1. **Create a Cloudflare account** (free) and add the `johnperry.uk` zone—or point only the `flatpak` subdomain via CNAME if keeping DNS elsewhere.
   - *Note:* Cloudflare R2 **custom domains** (`flatpak.johnperry.uk`) require the `johnperry.uk` DNS zone to be managed by Cloudflare. If you keep `johnperry.uk` DNS elsewhere, you can still use the free `pub-<id>.r2.dev` URL (or move DNS to Cloudflare with DNS-only orange cloud off for existing SRCF records).
2. **Create an R2 bucket:**
   - Dashboard → **R2 Object Storage → Create bucket**.
   - Name: `flatpak-repo` (location: **Automatic**).
3. **Attach the custom domain:**
   - Open the `flatpak-repo` bucket → **Settings → Public access → Custom Domains → Connect Domain**.
   - Enter `flatpak.johnperry.uk` and click **Continue → Connect Domain** (Cloudflare handles TLS automatically).
4. **Create a scoped API token:**
   - **R2 Object Storage → Manage R2 API Tokens → Create API token**.
   - Permissions: **Object Read & Write**.
   - Scope: **Apply to specific buckets only** → `flatpak-repo`.
   - Copy the **Access Key ID**, **Secret Access Key**, and your **Account ID** (from the R2 overview sidebar).

---

## GitHub Secrets (Per Repo or Org-Wide)

In **Repo (or Account) → Settings → Secrets and variables → Actions**, add:

| Secret | Value |
| --- | --- |
| `R2_ACCOUNT_ID` | Your Cloudflare Account ID |
| `R2_BUCKET` | `flatpak-repo` |
| `R2_ACCESS_KEY_ID` | R2 token Access Key ID |
| `R2_SECRET_ACCESS_KEY` | R2 token Secret Access Key |

---

## Multi-App CI Sync Pattern

Each app's release workflow pulls the existing OSTree repo metadata/objects from R2, adds its own built app (`flatpak-builder --repo=flatpak-repo`), regenerates static deltas + AppStream summary, and syncs back to R2 using `aws` (preinstalled on `ubuntu-latest`):

```yaml
- name: Pull existing OSTree repo from R2
  env:
    AWS_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
    AWS_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
    AWS_DEFAULT_REGION: auto
  run: |
    mkdir -p flatpak-repo
    aws s3 sync "s3://${{ secrets.R2_BUCKET }}/" flatpak-repo/ \
      --endpoint-url "https://${{ secrets.R2_ACCOUNT_ID }}.r2.cloudflarestorage.com"
    mkdir -p flatpak-repo/refs/remotes flatpak-repo/refs/mirrors

- name: Build & export app into shared repo
  run: |
    flatpak-builder --user --force-clean --disable-rofiles-fuse \
      --default-branch=stable \
      --repo=flatpak-repo flatpak-build \
      packaging/flatpak/<app-id>.yml
    flatpak build-update-repo --generate-static-deltas --prune --prune-depth=3 flatpak-repo
    cp packaging/flatpak/dropout-big-picture.flatpakrepo flatpak-repo/dropout-big-picture.flatpakrepo

- name: Upload OSTree repo to R2
  env:
    AWS_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
    AWS_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
    AWS_DEFAULT_REGION: auto
  run: |
    aws s3 sync flatpak-repo/ "s3://${{ secrets.R2_BUCKET }}/" \
      --endpoint-url "https://${{ secrets.R2_ACCOUNT_ID }}.r2.cloudflarestorage.com" \
      --delete
```

`--prune --prune-depth=3` keeps the last 3 versions per app in R2 (for fast delta updates) while preventing the bucket from growing forever.

---

## Steam Deck / Client Usage

Add the remote **once** to get every app hosted in the bucket:

```bash
flatpak remote-add --user --if-not-exists dropout-big-picture https://flatpak.johnperry.uk/dropout-big-picture.flatpakrepo
flatpak install --user dropout-big-picture uk.johnperry.dropout-big-picture
```

Update all apps together anytime:

```bash
flatpak update
```

## Notes for Future Apps (Reusable Skill)

- Keep **one** shared bucket (`flatpak-repo`) and **one** shared `.flatpakrepo` descriptor (e.g., `johnperry.flatpakrepo`).
- Give each app a unique reverse-DNS ID under `uk.johnperry.<app-name>`.
- If multiple repos ever release simultaneously, add a shared concurrency group or retry on `summary` upload to avoid overwriting each other's index.
