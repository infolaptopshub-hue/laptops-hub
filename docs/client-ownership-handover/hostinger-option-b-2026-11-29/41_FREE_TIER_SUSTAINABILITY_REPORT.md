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
| Data size | ~4 MB | 500 MB | <1% |
| Products | 235 rows | — | — |
| Product media refs | 964 rows | — | — |
| Orders | 2 rows | — | — |
| Audit logs | 74 rows | — | — |

**Measurement method:** JSON export of all 38 tables totaled 1.2 MB; PostgreSQL overhead factor of 2-3× applied.

**Headroom:** ~496 MB available for growth.

**Growth rate:** Negligible. Orders and audit logs are the primary growth drivers; at current activity levels, decades of headroom exist.

---

## 2. Storage Usage

| Metric | Measured Value | Free Limit | Usage |
|--------|----------------|------------|-------|
| Total storage | ~107 MB | 1 GB | ~11% |
| Product folders | 711 | — | — |
| Average per product | ~150 KB | — | — |

**Measurement method:** Sampled 20 product folders, extrapolated to 711 total folders.

**Headroom:** ~893 MB available.

**Capacity:** Approximately 5,900 additional products at current average size.

---

## 3. Bandwidth Usage

| Metric | Value | Free Limit | Notes |
|--------|-------|------------|-------|
| Storage egress | Unknown | 2 GB/month | Requires Supabase dashboard |
| Daily backup egress | ~1 MB/day | — | Database reads only |
| Monthly backup total | ~30 MB | — | Does not count against Storage egress |

**Client verification required:** Log into Supabase dashboard → Project Settings → Usage to view actual bandwidth consumption.

**Optimization in place:**
- Pre-built WebP derivatives (w480, w960, w1440) reduce bandwidth ~50%
- Responsive `srcset` serves appropriate sizes per device
- No paid Supabase image transforms used

---

## 4. Backup Resource Consumption

### Daily Backup Transfer

| Metric | Value |
|--------|-------|
| Database fetch | ~1 MB per backup |
| Encryption overhead | Negligible |
| Monthly total | ~30 MB |

### Hostinger Disk Usage

| Metric | Value |
|--------|-------|
| Current backups | 2 files |
| Maximum retention | 28 files (14 daily + 8 weekly + 6 monthly) |
| Maximum disk usage | ~5.5 MB |

### Key Confirmations

| Question | Answer |
|----------|--------|
| Are media files downloaded daily? | **NO** — only database metadata |
| Do backups create Supabase copies? | **NO** — stored on Hostinger only |
| Can backup files accumulate indefinitely? | **NO** — auto-pruned by retention policy |
| Is the media mirror accumulating? | **NO** — static one-time migration |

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

| Resource | Current | Limit | Available | Critical Threshold |
|----------|---------|-------|-----------|-------------------|
| Database | ~4 MB | 500 MB | 496 MB | 350 MB (70%) |
| Storage | ~107 MB | 1 GB | 893 MB | 800 MB (80%) |
| Bandwidth | Unknown | 2 GB/mo | Unknown | 1.5 GB/mo |

---

## 7. Monitoring Recommendations

### Monthly Dashboard Check

1. Log into Supabase dashboard
2. Navigate to Project Settings → Usage
3. Review:
   - Database size
   - Storage size
   - Bandwidth consumed

### Warning Thresholds

| Resource | Warning Level | Action |
|----------|---------------|--------|
| Database | 350 MB | Review audit log retention |
| Storage | 800 MB | Compress images or archive old products |
| Bandwidth | 1.5 GB/month | Enable additional caching or CDN |

### Immediate Attention Required

| Resource | Critical Level | Action |
|----------|----------------|--------|
| Database | 450 MB | Contact developer for optimization |
| Storage | 950 MB | Stop adding products until resolved |
| Bandwidth | 1.8 GB/month | Implement CDN or upgrade |

---

## 8. Upgrade Decision Criteria

Upgrade to Supabase Pro ($25/month) **only if**:

1. **Bandwidth consistently exceeds 2 GB/month** — indicates significant traffic
2. **Storage exceeds 800 MB** — catalog has grown substantially
3. **Database exceeds 400 MB** — unlikely without thousands of orders
4. **Business requires** point-in-time recovery or read replicas
5. **Auth users exceed Free limits** — currently minimal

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
- Increase WebP compression quality
- Remove duplicate/unused images

### Database Reduction
- Archive old audit logs
- Prune notification history
- Compress JSON fields

---

## 10. Provider Limitations (Disclaimers)

**Supabase Free tier is subject to:**
- Provider policy changes
- Inactivity pauses (prevented by keepalive cron)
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
| Actual bandwidth usage | Supabase Dashboard → Usage | Verify egress against 2 GB limit |
| Hostinger disk usage | hPanel → Disk Usage | Verify account-wide allocation |
| Hostinger CPU/RAM | hPanel → Resource Usage | Confirm within plan limits |

---

## Conclusion

Laptops HUB is **sustainably architected** for Free-tier operation:

- Database usage: **<1%** of limit
- Storage usage: **~11%** of limit  
- Bandwidth: **Requires dashboard verification**
- Automation: **Fully independent** of developer/Vercel
- Backup costs: **Zero** (runs on existing Hostinger)

**No action required. Continue monitoring monthly.**

---

*Assessment completed: 2026-12-05*  
*Next recommended review: 2027-01-05 or upon significant catalog expansion*
