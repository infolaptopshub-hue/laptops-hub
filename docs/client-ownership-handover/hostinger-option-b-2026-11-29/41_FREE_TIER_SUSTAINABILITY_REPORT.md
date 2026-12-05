# 41 — Free-Tier Sustainability Report

**Project:** Laptops HUB  
**Assessment Date:** 2026-12-05  
**Purpose:** Confirm sustainable operation on existing Hostinger hosting and Supabase Free plan

---

## Executive Summary

Laptops HUB is **well within Free-tier limits** and can operate sustainably without paid Supabase upgrades for the foreseeable future. Current resource usage is minimal, and the architecture was designed specifically to avoid paid dependencies.

**No upgrade is required or recommended at this time.**

---

## 1. Database Usage

| Metric | Measured Value | Free Limit | Usage |
|--------|----------------|------------|-------|
| Database size | **22.04 MB** (~21.02 MiB) | 500 MB | **~4.41%** (decimal) |
| Products | 235 rows | — | — |
| Product media refs | 964 rows | — | — |
| Orders | 2 rows | — | — |
| Audit logs | 74 rows | — | — |

**Measurement method:** `SELECT pg_database_size(current_database())` via Supabase CLI returned 22,042,291 bytes (22.042 MB decimal / ~21.02 MiB).

**Largest tables:**
- `product_media`: 568 KB
- `products`: 328 KB
- `auth.users`: 256 KB
- `product_variants`: 160 KB

**Headroom:** ~477.96 MB decimal available before the 500 MB project limit.

**Growth rate:** Current growth from orders and audit logs is small at observed activity; multi-year forecasts are not guaranteed and depend on future order volume, content, and traffic.

---

## 2. Storage Usage

| Metric | Measured Value | Free Limit | Usage |
|--------|----------------|------------|-------|
| Total storage | **133.79 MB** (~127.6 MiB) | 1 GB | **~13.38%** (decimal) |
| Total objects | 2,845 | — | — |
| Content-hash folders | 711 | — | — |

**Measurement method:** Complete production Storage inventory (2,845 objects, 133,792,859 bytes).

**Contents:**
- Original images (~85 MiB)
- WebP derivatives (w480, w960, w1440)
- Favicon and other assets

**Headroom:** ~866.21 MB decimal available before 1 GB (1,000 MB decimal), subject to verification of any other buckets or org-wide totals in the Supabase dashboard.

**Illustrative catalog scaling (not a hard limit):** At the observed complete inventory across 235 products (~0.569 MB/product decimal average across originals, derivatives, and existing assets), illustrative totals would be roughly ~569 MB at 1,000 products, ~854 MB at 1,500 products, and ~996 MB at 1,750 products. Actual consumption depends on photos per product, image deduplication, deleted historical objects, and non-product assets.

---

## 3. Bandwidth Usage

### Supabase Free Tier Egress Allowances

| Type | Monthly Allowance | Notes |
|------|-------------------|-------|
| Uncached egress | **5 GB** | API requests, database queries |
| Cached egress | **5 GB** | Storage CDN delivery |

**Source:** [Supabase Pricing](https://supabase.com/pricing) and [Egress Documentation](https://supabase.com/docs/guides/platform/manage-your-usage/egress)

**Note:** Egress quotas apply at the organization level.

### Measured Backup Egress

| Metric | Value | % of Uncached Allowance |
|--------|-------|-------------------------|
| Database backup fetch | ~1,028 KB/day | — |
| Monthly backup total | ~31 MB | **~0.6%** |

### Media Backup Egress (Optional)

When `?media=1` is passed to the backup endpoint:

| Activity | Bandwidth |
|----------|-----------|
| Storage metadata listing | Small (~KB per 1000 objects) |
| New/modified file download | Varies (only changed files) |
| Unchanged files | **Skipped** (checked by size + mtime) |

**Client verification required:** Log into Supabase dashboard → Organization / Project Settings → Usage to view actual monthly cached and uncached bandwidth consumption. (Supabase Management API v1 confirmed `plan: free` with only 1 project in org `srhmkxfycqghnheoormp` and exposed `80,910` total API requests via `usage.api-requests-count`, but does not expose byte-level cached/uncached egress totals.)

---

## 4. Backup Resource Consumption

### Daily Database Backup

| Metric | Value |
|--------|-------|
| Database fetch | ~1 MB per backup |
| Encryption overhead | Negligible |
| Monthly egress | ~31 MB (~0.6% of 5 GB uncached) |

### Database Archive Retention

| Policy | Count |
|--------|-------|
| Daily | 14 files |
| Weekly (Sundays) | 8 files |
| Monthly (1st) | 6 files |
| **Maximum** | **28 files** |

### Hostinger Disk Usage

| Component | Measured/Estimated |
|-----------|-------------------|
| Database archives | ~5.6 MB max (28 × 200 KB) |
| Media mirror | ~134 MB (complete copy) |
| **Total backup storage** | **~140 MB** |

**Note:** Actual Hostinger account disk, inode, CPU and RAM utilization requires hPanel dashboard access.

### Media Mirror Behavior

The media mirror (`/home/u272872974/lh-backups/media/`) is incremental:

| Behavior | Implementation |
|----------|----------------|
| Lists Storage metadata | Consumes small bandwidth |
| Skips unchanged files | Checks size + modification time |
| Downloads new/modified | Only when different from local |

**Historical media accumulation:** The media mirror retains all files. Historical images referenced by older database recovery points are preserved. Files are not automatically deleted when products are removed. Over time, this may accumulate beyond active catalog needs.

**No automatic media garbage collection exists.** Do not delete historical media without authorization—older recovery points may reference them.

---

## 5. Automation Independence

All essential operations run on **Hostinger alone**:

| Operation | Host | Schedule | Developer Required |
|-----------|------|----------|-------------------|
| Supabase keepalive | Hostinger cron | Every 30 min | NO |
| Notification processing | Hostinger cron | Every 10 min | NO |
| Daily backup | Hostinger cron | 21:40 UTC | NO |

**GitHub Actions provide supplementary redundancy but are not required for core operation.**

**Vercel is NOT required** — the production site runs entirely on Hostinger.

---

## 6. Current Headroom Summary

| Resource | Current | Limit | Available | Usage |
|----------|---------|-------|-----------|-------|
| Database | 22.04 MB (~21.02 MiB) | 500 MB | ~477.96 MB | ~4.41% |
| Storage | 133.79 MB (~127.6 MiB) | 1 GB | ~866.21 MB | ~13.38% (verify org total) |
| Uncached egress | Unknown total (~31 MB/mo backup only) | 5 GB/mo (org-wide) | Unknown (verify in dashboard) | <1% backup only; total unverified |
| Cached egress | Unknown | 5 GB/mo (org-wide) | Unknown (verify in dashboard) | Verify in dashboard |

---

## 7. Monitoring Recommendations

### Monthly Dashboard Check

1. Log into Supabase dashboard
2. Navigate to Project Settings → Usage
3. Review:
   - Database size
   - Storage size
   - Uncached egress consumed
   - Cached egress consumed

### Warning Thresholds (Recommended)

| Resource | Warning Level | Action |
|----------|---------------|--------|
| Database | 350 MB (70%) | Review audit log retention |
| Storage | 700 MB (70%) | Review image optimization |
| Uncached egress | 3.5 GB/mo (70%) | Review API call patterns |
| Cached egress | 3.5 GB/mo (70%) | Consider additional CDN |

### Critical Thresholds (Recommended)

| Resource | Critical Level | Action |
|----------|----------------|--------|
| Database | 425 MB (85%) | Contact developer for optimization |
| Storage | 850 MB (85%) | Pause new product uploads |
| Uncached egress | 4.25 GB/mo (85%) | Reduce backup frequency or optimize |
| Cached egress | 4.25 GB/mo (85%) | Implement CDN or upgrade |

---

## 8. Upgrade Decision Criteria

Upgrade to Supabase Pro ($25/month) **only if**:

1. **Cached egress consistently exceeds 5 GB/month** — indicates significant visitor traffic
2. **Uncached egress consistently exceeds 5 GB/month** — indicates heavy API usage
3. **Storage exceeds 850 MB** — catalog has grown substantially
4. **Database exceeds 425 MB** — unlikely without thousands of orders
5. **Business requires** point-in-time recovery or read replicas

**Current assessment: NO upgrade triggers exist.**

---

## 9. Future Optimization Options

If limits approach, these options are available **without upgrading**:

### Bandwidth Reduction
- Enable Cloudflare CDN in front of Supabase Storage
- Increase browser cache headers
- Implement lazy loading for below-fold images

### Storage Reduction
- Archive discontinued product images
- Increase WebP compression
- Remove duplicate/unused images (with authorization)

### Database Reduction
- Archive old audit logs
- Prune notification history
- Compress JSON fields

---

## 10. Provider Limitations (Disclaimers)

**Supabase Free tier is subject to:**
- Provider policy changes
- Inactivity pauses (risk reduced by monitored keepalive cron; not guaranteed against provider rules or outages)
- Rate limits during traffic spikes
- No guaranteed SLA

**Hostinger hosting is subject to:**
- Renewal pricing changes
- Resource fair-use policies
- Support response times

**This report does not guarantee:**
- Unlimited traffic capacity
- Permanent Free-tier availability
- Protection against provider-level changes

---

## 11. Required Client Verification

| Item | Location | Purpose |
|------|----------|---------|
| Actual cached egress | Supabase Dashboard → Usage | Verify against 5 GB limit |
| Actual uncached egress | Supabase Dashboard → Usage | Verify against 5 GB limit |
| Hostinger disk usage | hPanel → Disk Usage | Verify account-wide allocation |
| Hostinger CPU/RAM | hPanel → Resource Usage | Confirm within plan limits |
| Hostinger inode count | hPanel → Resource Usage | Verify file count limits |

---

## Conclusion

Laptops HUB is **sustainably architected** for Free-tier operation:

- Database usage: **~4.41%** of 500 MB limit (22.04 MB decimal / ~21.02 MiB actual)
- Storage usage: **~13.38%** of 1 GB limit (133.79 MB decimal / ~127.6 MiB actual)
- Backup egress: **~0.6%** of 5 GB uncached limit (backup contribution only; total uncached egress requires dashboard verification)
- Cached egress: **Requires dashboard verification**
- Automation: **Fully independent** of developer/Vercel
- Backup costs: **Zero** (runs on existing Hostinger)

The existing architecture is suitable for continued Free-tier operation at the currently observed scale, subject to actual resource usage, provider policies, and future business growth.

**No immediate upgrade required. Continue monitoring monthly.**

---

*Assessment completed: 2026-12-05*  
*Database size measured via: `pg_database_size(current_database())`*  
*Storage size from: Complete production inventory (2,845 objects)*  
*Next recommended review: 2027-01-05 or upon significant catalog expansion*
