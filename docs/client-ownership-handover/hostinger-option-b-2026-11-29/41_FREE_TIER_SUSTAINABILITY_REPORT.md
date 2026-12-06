# 41 — Free-Tier Sustainability Report

**Project:** Laptops HUB  
**Assessment Date:** 2026-12-05, measured values added 2026-12-06  
**Purpose:** Confirm sustainable operation on existing Hostinger hosting and Supabase Free plan

---

## Executive Summary

Laptops HUB is **well within Free-tier limits** on the measured values below. This is a snapshot, not a forecast: future headroom depends on actual growth and on provider terms, which can change.

### Measured 2026-12-06 (dashboards read by the developer session, read-only)

| Provider | Metric | Used | Allowance |
|----------|--------|------|-----------|
| Supabase (org Laptops Hub-Works, Free, cycle 29 Nov – 29 Dec 2026) | Uncached egress | 0.074 GB | 5 GB (1%) |
| | Cached egress | 0.085 GB | 5 GB (2%) |
| | Database (dashboard) | 0.037 GB | 0.5 GB (7%) |
| | Database (`pg_database_size`) | 22,050,483 bytes | |
| | Storage (all buckets, by SQL) | 133,792,859 bytes, 2,845 objects | 1 GB (~13%) |
| Hostinger (account-wide, 5 sites) | Disk | 0.74 GB | 50 GB (1%) |
| | Inodes | 29,874 | 600,000 (5%) |
| | CPU, 7-day avg / peak | 10% / 33% | 100% |
| | Memory, 7-day avg / peak | 147 MB / 368 MB | 3,072 MB |
| | Processes, 7-day peak | 44 | 120 |
| | Backup folder `lh-backups` | 128 MB | |

The organization joined on 2026-12-05, so the egress figures cover part of a cycle; recheck near cycle end.
The dashboard Storage figure is a billing average; use the SQL figure for capacity.

**No upgrade is required or recommended at this time.**

---

## 1. Database Usage

| Metric | Measured Value | Free Limit | Usage |
|--------|----------------|------------|-------|
| Database size | **21 MB** | 500 MB | **4.2%** |
| Products | 235 rows | — | — |
| Product media refs | 964 rows | — | — |
| Orders | 2 rows | — | — |
| Audit logs | 74 rows | — | — |

**Measurement method:** `SELECT pg_database_size(current_database())` via Supabase CLI returned 22,042,291 bytes (21 MB).

**Largest tables:**
- `product_media`: 568 KB
- `products`: 328 KB
- `auth.users`: 256 KB
- `product_variants`: 160 KB

**Headroom:** ~479 MB available for growth.

**Growth rate:** Small so far. Orders and audit logs are the main growth drivers. No forecast is made; watch the monthly figures.

---

## 2. Storage Usage

| Metric | Measured Value | Free Limit | Usage |
|--------|----------------|------------|-------|
| Total storage | **127.6 MiB** | 1 GB | **~12.5%** |
| Total objects | 2,845 | — | — |
| Product folders | 711 | — | — |

**Measurement method:** Complete production Storage inventory (2,845 objects, 133,792,859 bytes).

**Contents:**
- Original images (~85 MiB)
- WebP derivatives (w480, w960, w1440)
- Favicon and other assets

**Headroom:** ~872 MB available.

**Capacity (illustration only, not a product limit):** the complete inventory is ~0.569 MB per product (133.79 MB / 235 products, including all derivatives and unused files). At that ratio 1,000 products would be ~569 MB, 1,500 ~854 MB and 1,750 ~996 MB. The real figure depends on how many images each product has, shared images and deleted files that remain in storage.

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

**Measured 2026-12-06 in hPanel:** see the table in the Executive Summary (disk 0.74/50 GB, 7-day CPU peak 33%, RAM peak 368 MB of 3 GB).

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
| Database | 22.05 MB (SQL), 0.037 GB (dashboard) | 500 MB | ~463 MB by dashboard | 7% (dashboard) |
| Storage | 133.79 MB | 1 GB | ~866 MB | ~13% |
| Uncached egress | 0.074 GB so far this cycle (backups ~31 MB/mo of it) | 5 GB/mo | ~4.9 GB left this cycle | 1% |
| Cached egress | 0.085 GB so far this cycle | 5 GB/mo (separate) | ~4.9 GB left this cycle | 2% |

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
- Inactivity pauses (the keepalive cron creates real, monitored activity that lowers this risk; it cannot rule out pauses or outages under provider rules)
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

- Database usage: **4.2%** of 500 MB limit (21 MB actual)
- Storage usage: **~12.5%** of 1 GB limit (128 MB actual)
- Backup egress: **~0.6%** of 5 GB uncached limit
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
