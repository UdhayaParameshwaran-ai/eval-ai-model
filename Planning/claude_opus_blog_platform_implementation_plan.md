# Production Blog Platform - Architecture & Planning Document

## Executive Summary

This document outlines the architecture and planning for a production-ready blogging platform targeting 1 million monthly active users with 100k daily reads. The design prioritizes:
- **Managed services** to reduce operational overhead for a small team
- **API-first architecture** for future mobile app support
- **SEO-optimized** frontend for public discoverability
- **Cost-effective scalability** within budget constraints

### Key Assumptions
- Cloud provider: AWS (can adapt to GCP/Azure)
- Primary traffic is read-heavy (100:1 read-to-write ratio)
- Average post size: ~10KB text + 2-3 images (~500KB total)
- Team operates in similar timezone (simplified on-call)

---

## 1. High-Level System Architecture

### 1.1 Architecture Overview

```mermaid
graph TB
    subgraph "Client Layer"
        WEB[Web Browser]
        MOBILE[Future Mobile App]
    end
    
    subgraph "Edge Layer"
        CDN[CloudFront CDN]
        WAF[AWS WAF]
    end
    
    subgraph "Application Layer"
        LB[Application Load Balancer]
        NEXT[Next.js App Server]
        API[API Server - Node.js]
    end
    
    subgraph "Data Layer"
        PG[(PostgreSQL RDS)]
        REDIS[(ElastiCache Redis)]
        ES[(OpenSearch)]
    end
    
    subgraph "Storage Layer"
        S3[S3 - Media Storage]
    end
    
    subgraph "Background Services"
        QUEUE[SQS Queue]
        LAMBDA[Lambda Workers]
    end
    
    WEB --> CDN
    MOBILE --> CDN
    CDN --> WAF
    WAF --> LB
    LB --> NEXT
    LB --> API
    NEXT --> API
    API --> PG
    API --> REDIS
    API --> ES
    API --> S3
    API --> QUEUE
    QUEUE --> LAMBDA
    LAMBDA --> PG
    LAMBDA --> ES
```

### 1.2 Major Components

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Frontend** | Next.js 14+ (App Router) | SSR/SSG for SEO, React UI |
| **Backend API** | Node.js + Express/Fastify | REST API, business logic |
| **Primary Database** | PostgreSQL (RDS) | User data, posts, relationships |
| **Cache** | Redis (ElastiCache) | Session, hot data, rate limiting |
| **Search** | OpenSearch (Managed) | Full-text search |
| **Media Storage** | S3 + CloudFront | Images, media files |
| **Queue** | SQS | Async processing |
| **Background Jobs** | Lambda | Image processing, indexing |

### 1.3 Request Flow

#### Read Flow (Public Blog Page)
```
1. User → CloudFront (CDN cache check)
2. CDN Miss → WAF → ALB → Next.js
3. Next.js SSR → Internal API call
4. API → Redis cache check
5. Cache Miss → PostgreSQL
6. Response → Cache → CDN → User
```

#### Write Flow (Create Post)
```
1. User → WAF → ALB → API Server
2. API → Auth middleware (JWT validation)
3. API → PostgreSQL (save post)
4. API → SQS (queue search indexing)
5. Lambda → OpenSearch (async index)
6. Response → User
```

---

## 2. Frontend Architecture

### 2.1 Application Structure

```
/src
├── app/                      # Next.js App Router
│   ├── (public)/            # Public routes (SSR/SSG)
│   │   ├── page.tsx         # Home feed
│   │   ├── blog/[slug]/     # Individual post (SSG + ISR)
│   │   ├── @[username]/     # User profile
│   │   └── search/          # Search results
│   ├── (auth)/              # Auth routes
│   │   ├── login/
│   │   ├── register/
│   │   └── forgot-password/
│   ├── (dashboard)/         # Protected routes (CSR)
│   │   ├── editor/          # Post editor
│   │   ├── drafts/          # User drafts
│   │   └── settings/        # User settings
│   └── api/                 # API routes (BFF pattern)
├── components/
│   ├── ui/                  # Design system components
│   ├── editor/              # Rich text editor components
│   └── features/            # Feature-specific components
├── lib/
│   ├── api/                 # API client
│   ├── hooks/               # Custom hooks
│   └── utils/               # Utilities
└── styles/                  # Global styles
```

### 2.2 Rendering Strategy (SEO-Focused)

| Route Type | Strategy | Rationale |
|------------|----------|-----------|
| Home Feed | SSR | Fresh content, personalization potential |
| Blog Post | SSG + ISR (60s) | SEO critical, high read volume |
| User Profile | SSR | Dynamic, moderately accessed |
| Search Results | SSR | Dynamic, needs fresh data |
| Dashboard/Editor | CSR | Auth-protected, interactive |

### 2.3 State Management

**Decision: React Query (TanStack Query) + Zustand**

| Concern | Solution |
|---------|----------|
| Server state | React Query with caching |
| Client state | Zustand (lightweight) |
| Form state | React Hook Form |
| URL state | Next.js searchParams |

**Rationale**: Avoids Redux complexity; React Query handles 90% of state needs with built-in caching, refetching, and optimistic updates.

### 2.4 Rich Text Editor

**Decision: TipTap (ProseMirror-based)**

**Features Required:**
- Headings (H1-H3)
- Bold, italic, underline, strikethrough
- Code blocks with syntax highlighting
- Image embedding (inline upload)
- Links with preview
- Blockquotes
- Lists (ordered/unordered)

**Trade-offs:**
| Option | Pros | Cons |
|--------|------|------|
| TipTap | Extensible, modern, TypeScript | Learning curve |
| Slate | Flexible framework | More custom work needed |
| Quill | Simple, battle-tested | Less extensible |

**Decision**: TipTap for extensibility and TypeScript support.

### 2.5 Performance Optimizations

1. **Image Optimization**: Next.js Image component with blur placeholders
2. **Code Splitting**: Dynamic imports for editor, heavy components
3. **Prefetching**: Link prefetch for navigation
4. **Bundle Analysis**: Regular bundle size audits
5. **Core Web Vitals Targets**:
   - LCP < 2.0s
   - FID < 100ms
   - CLS < 0.1

---

## 3. Backend Architecture

### 3.1 API Design

**Decision: REST API with OpenAPI Specification**

**Rationale**: 
- Simpler than GraphQL for small team
- Better tooling for mobile app generation
- Easier caching strategy
- GraphQL can be added later if needed

### 3.2 API Structure

```
/api/v1
├── /auth
│   ├── POST /register
│   ├── POST /login
│   ├── POST /logout
│   ├── POST /refresh
│   └── POST /forgot-password
├── /users
│   ├── GET /:username         # Public profile
│   ├── GET /me                # Current user
│   ├── PATCH /me              # Update profile
│   └── GET /:username/posts   # User's posts
├── /posts
│   ├── GET /                  # Feed (paginated)
│   ├── GET /:slug             # Single post
│   ├── POST /                 # Create post
│   ├── PATCH /:id             # Update post
│   ├── DELETE /:id            # Delete post
│   ├── POST /:id/publish      # Publish draft
│   └── POST /:id/unpublish    # Revert to draft
├── /likes
│   ├── POST /posts/:id        # Like post
│   └── DELETE /posts/:id      # Unlike post
├── /tags
│   ├── GET /                  # List all tags
│   └── GET /:tag/posts        # Posts by tag
└── /search
    └── GET /?q=&tag=          # Search posts
```

### 3.3 Authentication & Authorization

**Authentication Strategy:**
```
┌─────────────────────────────────────────────────┐
│                Authentication Flow               │
├─────────────────────────────────────────────────┤
│  1. User logs in with email/password            │
│  2. Server validates, returns:                   │
│     - Access Token (JWT, 15min expiry)          │
│     - Refresh Token (secure cookie, 7d expiry)  │
│  3. Client stores access token in memory        │
│  4. Refresh token rotated on each use           │
│  5. Logout invalidates refresh token            │
└─────────────────────────────────────────────────┘
```

**Authorization Model:**

| Role | Capabilities |
|------|--------------|
| Guest | Read public posts, search |
| User | Create/edit own posts, like, profile |
| Admin | Moderate content, manage users |

**Implementation:**
- Middleware-based authorization
- Resource ownership checks per endpoint
- JWT contains: `{ userId, role, exp }`

### 3.4 Drafts vs Published Posts

**State Machine:**

```mermaid
stateDiagram-v2
    [*] --> Draft: Create
    Draft --> Draft: Edit
    Draft --> Published: Publish
    Published --> Draft: Unpublish
    Published --> Published: Edit (creates version)
    Draft --> [*]: Delete
    Published --> [*]: Delete
```

**Database Design:**
- Single `posts` table with `status` enum (`draft`, `published`)
- `published_at` timestamp set on first publish
- `updated_at` updates on every edit
- Optional: `versions` table for edit history (Phase 2)

### 3.5 Like/Clap Mechanism

**Design Choice: Simple Like (not claps)**

**Rationale**: Claps add complexity without proportional value for V1. Can migrate later.

**Implementation:**
```sql
-- Dedicated likes table for counting
CREATE TABLE post_likes (
    user_id UUID REFERENCES users(id),
    post_id UUID REFERENCES posts(id),
    created_at TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (user_id, post_id)
);

-- Denormalized count on posts table for read performance
ALTER TABLE posts ADD COLUMN like_count INTEGER DEFAULT 0;
```

**Update Strategy:**
- Increment/decrement `like_count` via trigger or application
- Eventual consistency acceptable (counter updates async)

### 3.6 Search Strategy

**Phase 1 (MVP):**
- PostgreSQL full-text search with `tsvector`
- Search by title and tags
- Adequate for 100k posts

**Phase 2 (Scale):**
- Migrate to OpenSearch
- Better relevance ranking
- Autocomplete support

**PostgreSQL Implementation:**
```sql
-- Add search vector column
ALTER TABLE posts ADD COLUMN search_vector tsvector;

-- Create GIN index
CREATE INDEX idx_posts_search ON posts USING GIN(search_vector);

-- Update trigger for vector
CREATE FUNCTION update_search_vector() RETURNS TRIGGER AS $$
BEGIN
  NEW.search_vector := 
    setweight(to_tsvector('english', COALESCE(NEW.title, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(NEW.content_text, '')), 'B');
  RETURN NEW;
END $$ LANGUAGE plpgsql;
```

---

## 4. Database & Data Modeling

### 4.1 Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ POSTS : writes
    USERS ||--o{ POST_LIKES : gives
    POSTS ||--o{ POST_LIKES : receives
    POSTS ||--o{ POST_TAGS : has
    TAGS ||--o{ POST_TAGS : applied_to
    USERS ||--o{ FOLLOWS : follower
    USERS ||--o{ FOLLOWS : following
    
    USERS {
        uuid id PK
        string email UK
        string username UK
        string password_hash
        string display_name
        string bio
        string avatar_url
        enum role
        timestamp created_at
        timestamp updated_at
    }
    
    POSTS {
        uuid id PK
        uuid author_id FK
        string slug UK
        string title
        jsonb content
        string content_text
        enum status
        int like_count
        int read_count
        tsvector search_vector
        timestamp published_at
        timestamp created_at
        timestamp updated_at
    }
    
    TAGS {
        uuid id PK
        string name UK
        string slug UK
        int post_count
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
    
    FOLLOWS {
        uuid follower_id FK
        uuid following_id FK
        timestamp created_at
    }
```

### 4.2 Key Entities

| Entity | Primary Purpose | Key Indexes |
|--------|-----------------|-------------|
| `users` | User accounts | `email`, `username` |
| `posts` | Blog content | `slug`, `author_id`, `status`, `search_vector` |
| `tags` | Categorization | `slug` |
| `post_tags` | Many-to-many | Composite (`post_id`, `tag_id`) |
| `post_likes` | Like tracking | Composite (`user_id`, `post_id`) |
| `follows` | Social graph | `follower_id`, `following_id` |

### 4.3 Indexing Strategy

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
CREATE INDEX idx_posts_search ON posts USING GIN(search_vector);

-- Feed optimization (composite index)
CREATE INDEX idx_posts_feed ON posts(status, published_at DESC) 
  WHERE status = 'published';

-- Post likes (for counting & checking if liked)
CREATE INDEX idx_post_likes_post ON post_likes(post_id);

-- Tags
CREATE INDEX idx_post_tags_tag ON post_tags(tag_id);
```

### 4.4 Post Versions (Phase 2)

| Approach | Pros | Cons |
|----------|------|------|
| Versions table | Full history | Storage, complexity |
| Append-only log | Audit trail | Query complexity |
| Soft edits only | Simple | No true versioning |

**Decision**: Defer to Phase 2, implement simple soft edits for MVP.

### 4.5 Data Consistency Trade-offs

| Operation | Consistency | Rationale |
|-----------|-------------|-----------|
| User registration | Strong | Account creation critical |
| Post creation | Strong | Author sees immediately |
| Like counts | Eventual | Performance; slight delay acceptable |
| Search index | Eventual | Async indexing; few seconds delay OK |
| Read counts | Eventual | Analytics; precision not critical |

---

## 5. Media & Content Handling

### 5.1 Image Upload Flow

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant S3
    participant Lambda
    participant CDN
    
    Client->>API: Request upload URL
    API->>S3: Generate presigned URL
    S3-->>API: Presigned URL + key
    API-->>Client: Upload URL + image ID
    Client->>S3: Direct upload (PUT)
    S3->>Lambda: Trigger (ObjectCreated)
    Lambda->>Lambda: Resize, optimize
    Lambda->>S3: Save variants
    Client->>CDN: Request image
    CDN->>S3: Fetch (if not cached)
    S3-->>CDN: Image
    CDN-->>Client: Optimized image
```

### 5.2 Storage Structure

```
s3://blog-media-bucket/
├── uploads/           # Original uploads
│   └── {user_id}/
│       └── {year}/{month}/
│           └── {uuid}.{ext}
├── processed/         # Optimized versions
│   └── {uuid}/
│       ├── thumbnail.webp   (150x150)
│       ├── small.webp       (400px width)
│       ├── medium.webp      (800px width)
│       └── large.webp       (1200px width)
└── avatars/           # User avatars
    └── {user_id}.webp
```

### 5.3 CDN Configuration

| Setting | Value | Rationale |
|---------|-------|-----------|
| Cache TTL | 1 year | Immutable URLs (content-addressed) |
| Origin | S3 via OAC | Security, no public S3 access |
| Compression | Enabled | WebP already compressed |
| Price Class | 100 | North America + Europe (cost) |

### 5.4 Security Considerations

1. **Upload Validation**:
   - File type whitelist (jpg, png, gif, webp)
   - Max file size: 5MB
   - Magic byte validation (not just extension)
   
2. **Presigned URLs**:
   - 5-minute expiry
   - Single use via bucket policy
   - Content-type restriction

3. **Malware Scanning** (Phase 2):
   - Lambda-triggered scan
   - Quarantine bucket for flagged files

---

## 6. Scalability & Performance Planning

### 6.1 Read-Heavy Optimization

**Traffic Profile:**
- 100k daily reads → ~1.2 reads/sec average
- Peak: 10x average → ~12 reads/sec
- Write ratio: ~1% of reads

**Caching Layers:**

```
┌──────────────────────────────────────────────────────┐
│                    Cache Strategy                     │
├──────────────────────────────────────────────────────┤
│  Layer 1: CDN (CloudFront)                           │
│  - Static assets: 1 year                             │
│  - Published posts: 60 seconds (ISR)                 │
│  - API responses: Vary by auth                       │
├──────────────────────────────────────────────────────┤
│  Layer 2: Application Cache (Redis)                  │
│  - User sessions: 7 days                             │
│  - Post content: 5 minutes                           │
│  - User profiles: 5 minutes                          │
│  - Tag lists: 1 hour                                 │
│  - Feed (personalized): 1 minute                     │
├──────────────────────────────────────────────────────┤
│  Layer 3: Database Query Cache                       │
│  - PostgreSQL shared_buffers: 25% RAM               │
│  - Connection pooling via PgBouncer                 │
└──────────────────────────────────────────────────────┘
```

### 6.2 Handling Traffic Spikes

**Strategies:**
1. **Auto-scaling**: ECS Fargate with CPU-based scaling
2. **Queue overflow**: SQS with dead-letter queue
3. **Rate limiting**: Redis-based, per user + per IP
4. **Circuit breaker**: Fail fast on downstream issues

**Rate Limits:**

| Endpoint Type | Authenticated | Anonymous |
|---------------|---------------|-----------|
| Read (GET) | 100/min | 30/min |
| Write (POST) | 30/min | N/A |
| Search | 20/min | 10/min |
| Upload | 10/min | N/A |

### 6.3 Pagination Strategy

**Cursor-based pagination** for feeds:
```typescript
// Request
GET /api/v1/posts?cursor=eyJwdWJsaXNoZWRfYXQiOiIyMDI0LTAxLTAxIn0&limit=20

// Response
{
  "data": [...posts],
  "pagination": {
    "next_cursor": "eyJwdWJsaXNoZWRfYXQiOiIyMDI0LTAxLTE1In0",
    "has_more": true
  }
}
```

**Rationale**: Consistent results with concurrent writes, no offset performance issues.

---

## 7. DevOps & Deployment

### 7.1 CI/CD Pipeline

```mermaid
flowchart LR
    subgraph "Development"
        CODE[Code Push] --> PR[Pull Request]
        PR --> LINT[Lint + Format]
        LINT --> TEST[Unit Tests]
        TEST --> BUILD[Build]
    end
    
    subgraph "Staging"
        BUILD --> DEPLOY_STG[Deploy Staging]
        DEPLOY_STG --> E2E[E2E Tests]
        E2E --> APPROVAL{Manual Approval}
    end
    
    subgraph "Production"
        APPROVAL -->|Approved| DEPLOY_PROD[Deploy Prod]
        DEPLOY_PROD --> SMOKE[Smoke Tests]
        SMOKE --> MONITOR[Monitor 15min]
        MONITOR -->|Issues| ROLLBACK[Auto Rollback]
    end
```

### 7.2 Environment Setup

| Environment | Purpose | Infrastructure |
|-------------|---------|----------------|
| **Local** | Development | Docker Compose |
| **Staging** | Integration testing | Scaled-down prod mirror |
| **Production** | Live users | Full infrastructure |

### 7.3 Infrastructure as Code

**Tools:**
- Terraform for AWS infrastructure
- Docker for containerization
- ECS Fargate for orchestration

**Deployment Strategy:**
- Blue-green deployments via ECS
- Database migrations via versioned scripts
- Feature flags for gradual rollout

### 7.4 Monitoring & Logging

| Concern | Tool | Details |
|---------|------|---------|
| APM | AWS X-Ray | Request tracing |
| Metrics | CloudWatch | CPU, memory, custom |
| Logging | CloudWatch Logs | Centralized, structured JSON |
| Alerts | CloudWatch Alarms | PagerDuty integration |
| Errors | Sentry | Error tracking, grouping |
| Uptime | Synthetic checks | 1-minute intervals |

**Key Dashboards:**
1. **System Health**: CPU, memory, request rate, error rate
2. **Business Metrics**: Active users, posts created, likes
3. **Performance**: p50/p95/p99 latency, Core Web Vitals

### 7.5 Rollback Strategy

| Scenario | Strategy | RTO |
|----------|----------|-----|
| Bad deployment | ECS rollback to previous task | < 5 min |
| Database issue | Point-in-time RDS restore | < 30 min |
| Major outage | Multi-AZ failover | < 1 min |

---

## 8. Security & Compliance

### 8.1 User Account Protection

| Measure | Implementation |
|---------|----------------|
| Password hashing | bcrypt (cost 12) |
| Brute force protection | Redis-based rate limiting (5 attempts/15min) |
| Session security | HTTP-only, secure, SameSite cookies |
| Password requirements | Min 8 chars, complexity check |
| Email verification | Required before publishing |

### 8.2 Authorization Security

```typescript
// Middleware pattern for ownership checks
const requireOwnership = async (req, res, next) => {
  const post = await getPost(req.params.id);
  if (!post) return res.status(404).json({ error: 'Not found' });
  if (post.authorId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  req.post = post;
  next();
};
```

### 8.3 Abuse Prevention

| Threat | Mitigation |
|--------|------------|
| Spam posts | Rate limiting, email verification |
| XSS in content | Sanitize HTML (DOMPurify) |
| SQL injection | Parameterized queries (ORM) |
| CSRF | SameSite cookies, CSRF tokens |
| Clickjacking | X-Frame-Options: DENY |
| Bot abuse | reCAPTCHA on registration |

### 8.4 Content Security

```
Content-Security-Policy: 
  default-src 'self';
  img-src 'self' https://cdn.yourblog.com;
  script-src 'self' 'unsafe-inline' https://www.google.com/recaptcha/;
  style-src 'self' 'unsafe-inline';
  frame-ancestors 'none';
```

### 8.5 Privacy & Compliance

> [!IMPORTANT]
> **GDPR Considerations** (if targeting EU users):
> - Cookie consent banner
> - Data export functionality
> - Account deletion (right to be forgotten)
> - Privacy policy & terms of service

| Requirement | Implementation |
|-------------|----------------|
| Data encryption at rest | RDS encryption, S3 SSE |
| Data encryption in transit | TLS 1.3 everywhere |
| Access logging | CloudTrail enabled |
| PII handling | Minimal collection, encrypted storage |

---

## 9. Phased Execution Plan

### Phase 1: MVP (Weeks 1-6)

**Goal**: Core blogging functionality live

| Week | Focus | Deliverables |
|------|-------|--------------|
| 1-2 | Foundation | Project setup, CI/CD, database schema, auth |
| 3-4 | Core Features | Post CRUD, rich text editor, basic profile |
| 5 | Polish | Tags, likes, basic search, responsive design |
| 6 | Launch Prep | Staging testing, security audit, soft launch |

**MVP Feature Set:**
- [x] User registration & login
- [x] Create/edit/publish posts
- [x] Rich text editor (basic)
- [x] Public post pages (SEO)
- [x] Tags
- [x] Likes
- [x] PostgreSQL search
- [x] Image upload (basic)

### Phase 2: Hardening & Scale (Weeks 7-10)

**Goal**: Production-ready stability

| Week | Focus | Deliverables |
|------|-------|--------------|
| 7 | Performance | Redis caching, CDN optimization, load testing |
| 8 | Monitoring | Full observability setup, alerting |
| 9 | Security | Penetration testing fixes, rate limiting |
| 10 | Reliability | Disaster recovery testing, runbook creation |

**Phase 2 Features:**
- [ ] OpenSearch migration
- [ ] Advanced media processing
- [ ] Comment system
- [ ] Follow system
- [ ] Email notifications
- [ ] Post versioning

### Phase 3: Growth Features (Weeks 11-12)

**Goal**: User engagement features

- [ ] Reading lists / bookmarks
- [ ] Series / collections
- [ ] Author analytics dashboard
- [ ] Social sharing optimization
- [ ] Newsletter integration
- [ ] Mobile app API readiness

### Risk Mitigation

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Scope creep | High | High | Strict MVP definition, defer to Phase 2+ |
| Tech debt | Medium | Medium | Code reviews, refactoring sprints |
| Key person dependency | Medium | High | Documentation, pair programming |
| Security breach | Low | Critical | Security-first design, audits |
| Scaling issues | Low | High | Load testing, horizontal scaling ready |

---

## Technology Stack Summary

| Layer | Technology |
|-------|------------|
| **Frontend** | Next.js 14+, React 18, TipTap, React Query, Zustand |
| **Backend** | Node.js 20+, Express/Fastify, TypeScript |
| **Database** | PostgreSQL 15+ (RDS), Redis (ElastiCache) |
| **Search** | PostgreSQL FTS → OpenSearch |
| **Storage** | S3, CloudFront CDN |
| **Infra** | AWS, ECS Fargate, Terraform |
| **CI/CD** | GitHub Actions |
| **Monitoring** | CloudWatch, Sentry, X-Ray |

---

## Cost Estimation (Monthly)

| Service | Estimated Cost | Notes |
|---------|----------------|-------|
| RDS (db.t3.medium) | $60 | Multi-AZ in Phase 2 |
| ElastiCache (t3.micro) | $15 | Single node for MVP |
| ECS Fargate | $100 | 2 tasks, auto-scale |
| S3 + CloudFront | $30 | Depends on media volume |
| OpenSearch (Phase 2) | $80 | t3.small.search |
| Misc (Route53, etc.) | $15 | |
| **Total MVP** | **~$220/month** | |
| **Total Phase 2** | **~$350/month** | |

---

## Verification Plan

Since this is a planning document, verification will be done through:

### Review Process
1. User reviews this architecture document
2. Feedback incorporated before execution begins
3. Architecture decisions documented for future reference

### Validation During Execution
- Each phase will have its own testing requirements
- Automated tests for all API endpoints
- E2E browser tests for critical user flows
- Load testing before production launch
