# Production Blog Application - Architecture & Implementation Plan

> **Goal**: Build a production-ready blogging platform (Medium/Dev.to style)  
> **Scale Target**: 1M Monthly Active Users, 100k Daily Reads  
> **Release Timeline**: 12 weeks (3 months)

---

## Executive Summary

This document outlines the complete architecture and implementation plan for a production-grade blog application with the following key characteristics:

- **API-First Design**: Supports web and future mobile apps
- **SEO-Optimized**: Server-side rendering for public pages
- **Scalable**: Designed for read-heavy workloads (100:1 read-to-write ratio)
- **Secure**: Industry-standard authentication and content protection

---

## 1. High-Level System Architecture

### 1.1 Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        Web["Web Browser"]
        Mobile["Mobile App (Future)"]
    end

    subgraph Edge["Edge Layer"]
        CDN["CDN (CloudFront/Vercel)"]
        WAF["Web Application Firewall"]
    end

    subgraph App["Application Layer"]
        NextJS["Next.js Frontend (SSR/SSG)"]
        API["API Server (Node.js)"]
    end

    subgraph Data["Data Layer"]
        PG[("PostgreSQL")]
        Redis[("Redis Cache")]
    end

    subgraph Storage["Storage Layer"]
        S3["Object Storage (S3)"]
    end

    subgraph Workers["Background Jobs"]
        Queue["Message Queue"]
        Jobs["Worker Processes"]
    end

    Web --> CDN
    Mobile --> CDN
    CDN --> WAF --> NextJS
    NextJS --> API
    API --> PG
    API --> Redis
    API --> S3
    API --> Queue
    Queue --> Jobs
    Jobs --> PG
```

### 1.2 Technology Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Frontend** | Next.js 14+ (App Router) | SSR/SSG for SEO, React ecosystem |
| **Backend** | Node.js + Express/Fastify | TypeScript, fast development |
| **Database** | PostgreSQL | Robust, JSON support, full-text search |
| **Cache** | Redis | Session, hot data, rate limiting |
| **Storage** | S3-compatible | Cost-effective media storage |
| **CDN** | CloudFront/Vercel Edge | Global performance |
| **Queue** | BullMQ/SQS | Background job processing |

### 1.3 Request Flow

#### Read Flow (Public Blog Post)
```
User → CDN (cache check) → Next.js SSR → API → Redis cache → PostgreSQL
                                          ↓
                            Response cached at each layer
```

#### Write Flow (Publish Post)
```
User → WAF → API → Auth Check → PostgreSQL → Invalidate Cache → Queue Index Job
```

---

## 2. Frontend Architecture

### 2.1 Application Structure

```
/src
├── app/                          # Next.js App Router
│   ├── (public)/                 # Public routes (SEO)
│   │   ├── page.tsx              # Home/Feed
│   │   ├── blog/[slug]/          # Post view (SSG + ISR)
│   │   ├── @[username]/          # Author profile
│   │   ├── tags/[tag]/           # Posts by tag
│   │   └── search/               # Search results
│   ├── (auth)/                   # Authentication
│   │   ├── login/
│   │   ├── register/
│   │   └── forgot-password/
│   ├── (dashboard)/              # Protected (CSR)
│   │   ├── write/                # Post editor
│   │   ├── drafts/               # User drafts
│   │   ├── posts/                # Manage posts
│   │   └── settings/             # Account settings
│   └── api/                      # BFF API routes
├── components/
│   ├── ui/                       # Design system
│   ├── editor/                   # Rich text editor
│   ├── posts/                    # Post components
│   └── layout/                   # Layout components
├── lib/
│   ├── api/                      # API client
│   ├── auth/                     # Auth utilities
│   └── utils/                    # Helpers
└── styles/                       # Global CSS
```

### 2.2 Rendering Strategy

| Route | Strategy | Rationale |
|-------|----------|-----------|
| Home Feed | SSR | Fresh content, personalization |
| Blog Post | **SSG + ISR (60s)** | SEO critical, high-traffic |
| Author Profile | SSR | Dynamic content |
| Search Results | SSR | Query-dependent |
| Dashboard/Editor | CSR | Protected, interactive |

### 2.3 State Management

| Concern | Solution |
|---------|----------|
| Server State | **TanStack Query** (caching, refetch) |
| Client State | **Zustand** (lightweight) |
| Form State | **React Hook Form** + Zod |
| URL State | Next.js searchParams |

### 2.4 Rich Text Editor

**Recommendation: TipTap (ProseMirror-based)**

**Required Features:**
- Headings (H1-H4)
- Bold, italic, underline, strikethrough
- Code blocks with syntax highlighting
- Image embedding with upload
- Links with preview
- Blockquotes
- Ordered/unordered lists
- Markdown shortcuts

**Content Storage:** JSON format (flexible, easy to render)

### 2.5 Performance Optimizations

| Optimization | Implementation |
|--------------|----------------|
| Image Optimization | `next/image` with blur placeholders |
| Code Splitting | Dynamic imports for editor |
| Prefetching | Link prefetch for navigation |
| Bundle Size | Tree shaking, compression |

**Core Web Vitals Targets:**
- LCP < 2.0s
- FID < 100ms  
- CLS < 0.1

---

## 3. Backend Architecture

### 3.1 API Design

**Approach: REST API with OpenAPI specification**

**Rationale:**
- Simpler than GraphQL for small teams
- Better caching at edge/proxy level
- Easy mobile SDK generation
- Clear versioning (`/api/v1/`)

### 3.2 API Endpoints

```
/api/v1
├── /auth
│   ├── POST /register           # Create account
│   ├── POST /login              # Authenticate
│   ├── POST /logout             # End session
│   ├── POST /refresh            # Refresh token
│   └── POST /forgot-password    # Password reset
├── /users
│   ├── GET /:username           # Public profile
│   ├── GET /me                  # Current user
│   ├── PATCH /me                # Update profile
│   └── GET /:username/posts     # Author's posts
├── /posts
│   ├── GET /                    # Feed (paginated)
│   ├── GET /:slug               # Single post
│   ├── POST /                   # Create post
│   ├── PATCH /:id               # Update post
│   ├── DELETE /:id              # Delete post
│   ├── POST /:id/publish        # Publish draft
│   └── POST /:id/unpublish      # Revert to draft
├── /likes
│   ├── POST /posts/:id          # Like post
│   └── DELETE /posts/:id        # Unlike post
├── /comments
│   ├── GET /posts/:id           # Get comments
│   ├── POST /posts/:id          # Add comment
│   ├── PATCH /:id               # Edit comment
│   └── DELETE /:id              # Delete comment
├── /tags
│   ├── GET /                    # List tags
│   └── GET /:tag/posts          # Posts by tag
└── /search
    └── GET /?q=&tag=            # Search posts
```

### 3.3 Authentication & Authorization

**Authentication Flow:**
```
1. User logs in with email/password
2. Server validates credentials, returns:
   - Access Token (JWT, 15min expiry)
   - Refresh Token (HTTP-only cookie, 7 days)
3. Client uses access token for API calls
4. Refresh token rotated on each use
5. Logout invalidates all tokens
```

**Authorization Roles:**

| Role | Capabilities |
|------|--------------|
| **Guest** | Read public posts, search |
| **User** | Create/edit own posts, like, comment |
| **Admin** | Moderate content, manage users |

### 3.4 Post Status Management

```mermaid
stateDiagram-v2
    [*] --> Draft: Create
    Draft --> Draft: Auto-save
    Draft --> Published: Publish
    Published --> Draft: Unpublish
    Published --> Published: Edit
    Draft --> [*]: Delete
    Published --> [*]: Delete
```

**Database Fields:**
- `status`: ENUM ('draft', 'published', 'archived')
- `published_at`: Timestamp (set on first publish)
- `updated_at`: Auto-updated on edits

### 3.5 Like System

**Simple Like Implementation (V1):**

```sql
-- Likes table
CREATE TABLE post_likes (
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, post_id)
);

-- Denormalized count on posts
ALTER TABLE posts ADD COLUMN like_count INTEGER DEFAULT 0;
```

**Update Strategy:**
- Trigger-based count update
- Redis buffer for viral posts (write every 30s)

### 3.6 Search Strategy

**Phase 1 (MVP):** PostgreSQL Full-Text Search

```sql
-- Add search vector
ALTER TABLE posts ADD COLUMN search_vector tsvector;

-- GIN index for fast search
CREATE INDEX idx_posts_search ON posts USING GIN(search_vector);

-- Auto-update trigger
CREATE OR REPLACE FUNCTION update_search_vector() 
RETURNS TRIGGER AS $$
BEGIN
    NEW.search_vector := 
        setweight(to_tsvector('english', COALESCE(NEW.title, '')), 'A') ||
        setweight(to_tsvector('english', COALESCE(NEW.excerpt, '')), 'B');
    RETURN NEW;
END $$ LANGUAGE plpgsql;
```

**Phase 2:** Migrate to ElasticSearch/Meilisearch when needed

---

## 4. Database Design

### 4.1 Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ POSTS : writes
    USERS ||--o{ POST_LIKES : gives
    USERS ||--o{ COMMENTS : writes
    POSTS ||--o{ POST_LIKES : receives
    POSTS ||--o{ COMMENTS : has
    POSTS }o--o{ TAGS : tagged_with
    USERS ||--o{ FOLLOWS : follower
    USERS ||--o{ FOLLOWS : following

    USERS {
        uuid id PK
        string email UK
        string username UK
        string password_hash
        string display_name
        text bio
        string avatar_url
        enum role "user, admin"
        boolean email_verified
        timestamp created_at
        timestamp updated_at
    }

    POSTS {
        uuid id PK
        uuid author_id FK
        string slug UK
        string title
        text excerpt
        jsonb content
        text content_text
        string cover_image_url
        enum status "draft, published, archived"
        integer like_count
        integer comment_count
        integer read_count
        tsvector search_vector
        timestamp published_at
        timestamp created_at
        timestamp updated_at
    }

    TAGS {
        uuid id PK
        string name UK
        string slug UK
        integer post_count
    }

    POST_TAGS {
        uuid post_id FK
        uuid tag_id FK
    }

    POST_LIKES {
        uuid user_id FK
        uuid post_id FK
        timestamp created_at
    }

    COMMENTS {
        uuid id PK
        uuid post_id FK
        uuid author_id FK
        uuid parent_id FK "nullable, for replies"
        text content
        timestamp created_at
        timestamp updated_at
    }

    FOLLOWS {
        uuid follower_id FK
        uuid following_id FK
        timestamp created_at
    }
```

### 4.2 Indexing Strategy

```sql
-- Users
CREATE UNIQUE INDEX idx_users_email ON users(email);
CREATE UNIQUE INDEX idx_users_username ON users(username);

-- Posts
CREATE UNIQUE INDEX idx_posts_slug ON posts(slug);
CREATE INDEX idx_posts_author ON posts(author_id);
CREATE INDEX idx_posts_status ON posts(status);
CREATE INDEX idx_posts_published ON posts(published_at DESC) 
    WHERE status = 'published';
CREATE INDEX idx_posts_feed ON posts(status, published_at DESC);
CREATE INDEX idx_posts_search ON posts USING GIN(search_vector);

-- Comments
CREATE INDEX idx_comments_post ON comments(post_id);
CREATE INDEX idx_comments_parent ON comments(parent_id);

-- Likes
CREATE INDEX idx_likes_post ON post_likes(post_id);

-- Tags
CREATE INDEX idx_post_tags_tag ON post_tags(tag_id);
```

### 4.3 Data Consistency

| Operation | Consistency | Rationale |
|-----------|-------------|-----------|
| User registration | Strong | Account creation critical |
| Post creation | Strong | Author sees immediately |
| Like counts | Eventual | Slight delay acceptable |
| Search index | Eventual | Few seconds delay OK |
| Read counts | Eventual | Analytics, not critical |

---

## 5. Media & Content Handling

### 5.1 Image Upload Flow

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant Storage as S3/Storage
    participant CDN

    Client->>API: Request presigned URL
    API->>API: Validate auth & file type
    API->>Storage: Generate presigned URL
    Storage-->>API: Signed URL + key
    API-->>Client: Upload URL + image ID
    Client->>Storage: Direct upload (PUT)
    Storage-->>Client: Upload complete
    Client->>CDN: Request image
    CDN->>Storage: Fetch if not cached
    Storage-->>CDN: Image
    CDN-->>Client: Optimized image
```

### 5.2 Storage Structure

```
/uploads
├── avatars/
│   └── {user_id}/
│       └── avatar.webp
├── posts/
│   └── {user_id}/
│       └── {year}/
│           └── {month}/
│               └── {uuid}.webp
└── covers/
    └── {post_id}.webp
```

### 5.3 Image Optimization

| Variant | Size | Use Case |
|---------|------|----------|
| thumbnail | 150×150 | Cards, lists |
| small | 400px width | Mobile view |
| medium | 800px width | Desktop content |
| large | 1200px width | Full-width display |

**Format:** WebP (fallback to JPEG for old browsers)

### 5.4 Security

- **Presigned URLs:** 5-minute expiry
- **File Validation:** Magic bytes check (not just extension)
- **Size Limits:** 5MB per image
- **Type Whitelist:** jpg, png, gif, webp only
- **Private Bucket:** CDN-only access (OAC/OAI)

---

## 6. Scalability & Performance

### 6.1 Caching Strategy

```
┌─────────────────────────────────────────────────────────┐
│                   Caching Layers                         │
├─────────────────────────────────────────────────────────┤
│  Layer 1: CDN/Edge                                       │
│  ├─ Static assets: 1 year (versioned)                   │
│  ├─ Published posts: 60s ISR                            │
│  └─ API responses: Vary by auth header                  │
├─────────────────────────────────────────────────────────┤
│  Layer 2: Application Cache (Redis)                      │
│  ├─ User sessions: 7 days                               │
│  ├─ Post content: 5 minutes                             │
│  ├─ User profiles: 5 minutes                            │
│  ├─ Tag lists: 1 hour                                   │
│  └─ Feed data: 1 minute                                 │
├─────────────────────────────────────────────────────────┤
│  Layer 3: Database                                       │
│  ├─ Connection pooling (PgBouncer)                      │
│  └─ Read replicas (Phase 2)                             │
└─────────────────────────────────────────────────────────┘
```

### 6.2 Rate Limiting

| Endpoint Type | Authenticated | Anonymous |
|---------------|---------------|-----------|
| Read (GET) | 100/min | 30/min |
| Write (POST/PATCH) | 30/min | N/A |
| Search | 20/min | 10/min |
| Upload | 10/min | N/A |

### 6.3 Pagination

**Cursor-based pagination** for feeds:

```typescript
// Request
GET /api/v1/posts?cursor=eyJ0cyI6IjIwMjQtMDEtMDEifQ&limit=20

// Response
{
  "data": [...posts],
  "pagination": {
    "next_cursor": "eyJ0cyI6IjIwMjQtMDEtMTUifQ",
    "has_more": true
  }
}
```

**Rationale:** Consistent with concurrent writes, no offset performance issues

---

## 7. DevOps & Deployment

### 7.1 CI/CD Pipeline

```mermaid
flowchart LR
    subgraph Dev["Development"]
        CODE[Code Push] --> PR[Pull Request]
        PR --> LINT[Lint + Type Check]
        LINT --> TEST[Unit Tests]
        TEST --> BUILD[Build]
    end

    subgraph Staging["Staging"]
        BUILD --> DEPLOY_STG[Deploy Staging]
        DEPLOY_STG --> E2E[E2E Tests]
        E2E --> REVIEW{Code Review}
    end

    subgraph Prod["Production"]
        REVIEW -->|Approved| DEPLOY_PROD[Deploy Prod]
        DEPLOY_PROD --> SMOKE[Smoke Tests]
        SMOKE --> MONITOR[Monitor]
    end
```

### 7.2 Environments

| Environment | Purpose | Database |
|-------------|---------|----------|
| **Local** | Development | Docker Compose |
| **Preview** | PR testing | Ephemeral |
| **Staging** | Integration | Prod mirror (anonymized) |
| **Production** | Live users | Full setup |

### 7.3 Monitoring & Observability

| Concern | Tool | Purpose |
|---------|------|---------|
| APM | Sentry | Error tracking |
| Metrics | Prometheus/CloudWatch | System metrics |
| Logging | Structured JSON | Centralized logs |
| Uptime | Checkly/Uptime Robot | Availability |
| Analytics | Vercel Analytics | Core Web Vitals |

### 7.4 Deployment Strategy

- **Blue-Green Deployment** for zero-downtime
- **Database Migrations:** Versioned, backward-compatible
- **Rollback:** Automatic on health check failure

---

## 8. Security & Compliance

### 8.1 Authentication Security

| Measure | Implementation |
|---------|----------------|
| Password Hashing | bcrypt (cost 12) or Argon2 |
| Brute Force Protection | 5 attempts/15min lockout |
| Session Security | HTTP-only, Secure, SameSite cookies |
| Token Rotation | Refresh token rotated on use |
| Email Verification | Required before publishing |

### 8.2 Content Security

```
Content-Security-Policy:
  default-src 'self';
  img-src 'self' https://cdn.yourblog.com;
  script-src 'self';
  style-src 'self' 'unsafe-inline';
  frame-ancestors 'none';
```

### 8.3 Abuse Prevention

| Threat | Mitigation |
|--------|------------|
| Spam | Rate limiting, email verification |
| XSS | Content sanitization (DOMPurify) |
| SQL Injection | Parameterized queries (ORM) |
| CSRF | SameSite cookies + CSRF tokens |
| Clickjacking | X-Frame-Options: DENY |
| Bot Abuse | CAPTCHA on registration |

### 8.4 Privacy Considerations

> [!IMPORTANT]
> **GDPR/Privacy Requirements:**
> - Cookie consent banner
> - Data export functionality
> - Account deletion (right to be forgotten)
> - Privacy policy & terms of service

---

## 9. Phased Execution Plan

### Phase 1: MVP Core (Weeks 1-6)

**Goal:** Basic blogging functionality live

| Week | Focus | Deliverables |
|------|-------|--------------|
| 1-2 | **Foundation** | Project setup, CI/CD, auth, DB schema |
| 3-4 | **Core Features** | Post CRUD, editor, image upload |
| 5 | **Public Pages** | SSR post view, profile, tags |
| 6 | **Polish** | Likes, basic search, responsive design |

**MVP Features:**
- [ ] User registration & login
- [ ] Create/edit/publish posts
- [ ] Rich text editor (TipTap)
- [ ] Public post pages (SEO optimized)
- [ ] Tags & categories
- [ ] Like system
- [ ] PostgreSQL search
- [ ] Image upload

---

### Phase 2: Hardening & Scale (Weeks 7-10)

**Goal:** Production-ready stability

| Week | Focus | Deliverables |
|------|-------|--------------|
| 7 | **Caching** | Redis implementation, CDN tuning |
| 8 | **Monitoring** | Full observability, alerting |
| 9 | **Security** | Audit fixes, rate limiting |
| 10 | **Testing** | Load testing, disaster recovery |

**Phase 2 Features:**
- [ ] Comment system
- [ ] Follow system
- [ ] Email notifications
- [ ] Advanced search
- [ ] Read replicas (if needed)

---

### Phase 3: Growth Features (Weeks 11-12)

**Goal:** User engagement & growth

- [ ] Reading lists / bookmarks
- [ ] Post series / collections
- [ ] Author analytics dashboard
- [ ] Social sharing
- [ ] Newsletter integration
- [ ] Mobile app API readiness

---

## 10. Risk Mitigation

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Scope creep | High | High | Strict MVP, defer to Phase 2+ |
| Technical debt | Medium | Medium | Code reviews, refactor sprints |
| Security breach | Low | Critical | Security-first, regular audits |
| Scaling issues | Low | High | Load testing, horizontal scaling |
| SEO problems | Medium | High | SSR mandatory, validate early |

---

## Verification Plan

Since this is an architecture/planning document, verification will occur during implementation:

### During Development
1. **Automated Tests:**
   - Unit tests for business logic
   - Integration tests for API endpoints
   - E2E tests for critical flows (Playwright)

2. **Manual Testing:**
   - Cross-browser testing
   - Mobile responsiveness
   - Accessibility audit

3. **Performance Testing:**
   - Lighthouse scores
   - Load testing (k6) before launch
   - Core Web Vitals monitoring

### Post-Launch
- Monitor error rates (< 0.1%)
- Track page load times (< 2s)
- Uptime monitoring (99.9% target)

---

## Cost Estimation (Monthly)

| Service | MVP Cost | Scaled Cost | Notes |
|---------|----------|-------------|-------|
| Database | $30/mo | $100/mo | Managed PostgreSQL |
| Redis | $15/mo | $50/mo | Managed Redis |
| Compute | $50/mo | $200/mo | API + Next.js |
| Storage | $10/mo | $50/mo | S3 + CDN |
| Monitoring | $0 | $50/mo | Free tiers initially |
| **Total** | **~$105/mo** | **~$450/mo** | |

---

## Proposed Changes Summary

### New Files to Create

| Component | Files |
|-----------|-------|
| **Project Setup** | `package.json`, `tsconfig.json`, `docker-compose.yml` |
| **Database** | Schema migrations, seed files |
| **Frontend** | Next.js app structure, components, styles |
| **Backend** | API routes, middleware, services |
| **Infrastructure** | Docker configs, CI/CD workflows |

### Technology Choices Pending User Input

1. **Hosting Platform:** Vercel vs AWS vs Railway?
2. **Database Provider:** Supabase vs Neon vs AWS RDS?
3. **Styling:** Tailwind CSS vs Vanilla CSS vs CSS Modules?
4. **ORM:** Drizzle vs Prisma?

---

## Next Steps

1. Review and approve this architecture plan
2. Decide on pending technology choices
3. Begin Phase 1 implementation
