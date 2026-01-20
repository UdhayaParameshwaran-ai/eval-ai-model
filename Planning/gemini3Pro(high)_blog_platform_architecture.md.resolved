# Production Blog Platform - Architecture Plan

> **Project Target**: Medium/Dev.to clone  
> **Target Release**: 3 months  
> **Scale**: 1M MAU, 100k daily reads (Read-Heavy 90/10)

---

## Assumptions

- **Read vs Write Ratio**: Highly read-heavy (estimated 100:1). Caching is critical.
- **Content**: Public pages must be crawled by search engines (Server-Side Rendering required).
- **Team**: Clear separation of concerns (Frontend vs Backend engineers) suggests decoupled architecture or strict monorepo boundaries.
- **Budget**: Managed services preferred but cost-conscious (e.g., AWS vs specialized SaaS where possible).

---

## 1. High-Level System Architecture

### Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Client Layer"]
        Reader["Reader (Web/Mobile)"]
        Writer["Writer (Web)"]
    end

    subgraph CDN["Edge / CDN"]
        Cloudfront["CloudFront / Cloudflare"]
        EdgeCache["Edge Caching Rules"]
    end

    subgraph FE["Frontend Layout"]
        Next["Next.js Application (SSR/ISR)"]
    end

    subgraph LB["Load Balancer"]
        ALB["Application Load Balancer"]
    end

    subgraph API["Backend Services"]
        APIGW["API Service (Node.js/NestJS)"]
    end

    subgraph Data["Data & Storage"]
        Redis["Redis (Cache/Session)"]
        DB[(PostgreSQL - Primary)]
        DB_Read[(PostgreSQL - Read Replica)]
        S3["AWS S3 (Images/Media)"]
    end

    Reader --> Cloudfront --> Next
    Writer --> Cloudfront --> Next
    Next -- "API Calls" --> ALB --> APIGW
    APIGW --> Redis
    APIGW --> DB
    APIGW --> S3
    APIGW --> DB_Read
```

### Request Flow: View Blog Post (Read)
1.  **User** requests `blog.com/user/post-slug`.
2.  **CDN** checks for cached HTML. If hit, return immediately (< 50ms).
3.  **Next.js (ISR)**: If missing/stale, Next.js regenerates the page.
    - Fetches content from **Read Replica** DB or **Redis**.
    - Renders HTML with meta tags (SEO).
4.  **CDN** caches the new HTML.

### Request Flow: Publish Post (Write)
1.  **Writer** submits content (JSON/Markdown).
2.  **API** validates input, sanitizes HTML/Markdown.
3.  **API** saves to **Primary DB**.
4.  **API** invalidates related **Redis** keys and triggers **On-Demand Revalidation** for Next.js paths.
5.  Images uploaded to **S3** via presigned URLs directly from client to reduce server load.

---

## 2. Frontend Architecture

### Core Tech: Key Decisions
- **Framework**: **Next.js (React)**. Essential for SEO (SSR) and Performance (ISR - Incremental Static Regeneration).
- **Structure**:
    ```
    apps/web/
    ├── app/               # App Router
    │   ├── [username]/
    │   │   └── [slug]/    # Public Post View (ISR)
    │   ├── editor/        # Private Editor (CSR)
    │   └── dashboard/     # User Dashboard (CSR)
    ├── components/        # Design System
    │   ├── rich-text/     # Tiptap/ProseMirror wrappers
    │   └── ui/            # Radix UI + Tailwind
    └── lib/               # API clients, utils
    ```

### Rich Text Handling
- **Editor**: **Tiptap** (Headless wrapper around ProseMirror). Flexible, stores output as JSON.
- **Rendering**: Render JSON to React components. **Sanitization** performed on both Client (immediate preview) and Server (security).
- **Images**: Drag-and-drop triggers async upload to S3; editor receives URL to embed.

### Optimization Strategy
- **ISR (Incremental Static Regeneration)**: Cache public post pages for 1-5 minutes at the edge.
- **Image Optimization**: `next/image` for automatic WebP conversion and sizing.
- **Bundle Splitting**: Dynamic imports for heavy editor components (`Editor` only loads on `/write`).

---

## 3. Backend Architecture

### Core Tech
- **Framework**: **Node.js (NestJS or Fastify)**. Strongly typed (TypeScript), effectively modular for the "Backend Engineer".
- **API Style**: **REST**. specific enough for V1, easier caching than GraphQL at edge.

### Draft vs Published
- **Single Table Inheritance** or **State Column**:
    - `posts` table has `status` enum: `DRAFT`, `PUBLISHED`, `ARCHIVED`.
    - `published_at` timestamp.
    - **Drafts**: Only visible to owner (auth check).
    - **Published**: Visible to public key (if not deleted/banned).

### Likes / Claps
- **High Volume Write Handling**:
    - **Direct DB Write**: Risky for 100k reads/viral posts.
    - **Buffered Write**: 
        1. Write to **Redis** (HyperLogLog or Counter) immediately.
        2. Worker job flushes counts to SQL DB every 30s-1m.
        3. Read API merges DB count + Redis buffer for total.

### Search Strategy
- **V1 (MVP)**: **PostgreSQL Full Text Search (`tsvector`)**. Capable enough for title/tag search under 1M rows.
- **V2**: ElasticSearch/Algolia when searching body content becomes slow.

---

## 4. Database & Data Modeling

### Key Entities (PostgreSQL)

```mermaid
erDiagram
    USERS ||--o{ POSTS : writes
    USERS ||--o{ LIKES : gives
    POSTS ||--o{ LIKES : receives
    POSTS }|--|{ TAGS : has
    
    USERS {
        uuid id PK
        string email UK
        string username UK
        string password_hash
        jsonb profile_data
    }

    POSTS {
        uuid id PK
        uuid author_id FK
        string title
        string slug UK_per_user
        jsonb content_json
        enum status "DRAFT, PUBLISHED"
        int view_count
        int like_count
        tsvector search_vector
        timestamp published_at
        timestamp updated_at
    }

    LIKES {
        uuid user_id PK
        uuid post_id PK
        timestamp created_at
    }
```

### Indexing for Reads
- `posts(username, slug)`: Critical for post lookup.
- `posts(published_at DESC) WHERE status='PUBLISHED'`: Feed generation.
- `posts(search_vector)`: GIN index for search.
- `likes(user_id, post_id)`: Prevent double likes.

### Versioning
- Use a separate `post_versions` table storing JSON snapshots on every "Publish" action. Allows "Revert to History" feature deferred to Phase 2.

---

## 5. Media & Content Handling

### Image Flow
1. **Client** requests signed URL from API: `POST /api/upload/sign`.
2. **API** verifies auth & constraints (size < 5MB, type: image), returns S3 Presigned URL.
3. **Client** `PUT` file directly to S3.
4. **S3** Event triggers Lambda (optional) to generate thumbnails.
5. **CDN** (CloudFront) serves images from S3 bucket.

### Security
- **Malware Scanning**: Async implementation via S3 triggers (defer for MVP validity check only).
- **Public Access**: S3 Bucket is private. CloudFront Origin Access Identity (OAI) allows only CDN to read.

---

## 6. Scalability & Performance Planning

### Read-Heavy Optimization (The 1M MAU key)
1. **Edge Caching**: 90% of traffic should hit CDN (public posts).
2. **Database Read Replicas**: Separate Read/Write connections. Feed queries go to Replicas.
3. **Pagination**: Cursor-based pagination (e.g., `WHERE published_at < last_seen_date`) instead of Offset (slow on large datasets).

### Handling Spikes (viral content)
- **Circuit Breakers**: Retries with backoff.
- **Static Failover**: If DB dies, CDN continues serving stale content (Stale-While-Revalidate).

---

## 7. DevOps & Deployment

### CI/CD (GitHub Actions)
- **Frontend**: Build \> Test \> Deploy to Vercel/AWS Amplify.
- **Backend**: Docker Build \> Push ECR \> Deploy to ECS Fargate.

### Environments
- **Dev**: Automatic on PR (Preview URLs).
- **Staging**: Exact replica of Prod with anonymized data.
- **Prod**: Blue/Green deployment to ensure zero downtime.

### Monitoring
- **Performance**: Vercel Analytics (Core Web Vitals) + New Relic/Datadog (Backend).
- **Logs**: CloudWatch (Backend), Sentry (Frontend Errors).

---

## 8. Security & Compliance

### User Data
- **Passwords**: Argon2 hashing.
- **Sessions**: HTTPOnly Secure Cookies with JWT (short lived) + Refresh Token (long lived).

### Content Security
- **XSS Prevention**: 
    - React escapes by default.
    - Sanitize HTML in rich text renderer (using `dompurify` on server).
- **CSRF**: SameSite cookie policies + CSRF tokens for mutations.

### Abuse
- **Rate Limiting**: Redis-based sliding window limiter.
    - Anon: 100 req/hour.
    - Auth: 1000 req/hour.
- **Captcha**: Invisible hCaptcha on Registration/Login.

---

## 9. Phased Execution Plan (3 Months)

### Phase 1: MVP Core (Weeks 1-6)
- **Goal**: Walking Skeleton + Writing.
- **Week 1-2**: Scaffold Repo, Auth Flow (Register/Login), DB Schema.
- **Week 3-4**: Editor Component, Post Creation (Draft/Publish), Image Upload.
- **Week 5-6**: Public Post View (Next.js SSR), Basic Deployment Pipeline.

### Phase 2: Engagement & Scale (Weeks 7-10)
- **Goal**: Social features & performance.
- **Week 7-8**: Likes, Comments (simple nesting), Feed Generation (Latest/Trending).
- **Week 9**: Caching strategy implementation (Redis + CDN tuning), Search (PG FTS).
- **Week 10**: Load Testing (k6) to simulate 10k concurrent users.

### Phase 3: Polish & Launch (Weeks 11-12)
- **Goal**: Stability & UX.
- **Week 11**: SEO Optimization (Sitemap, Metadata, Schema.org), Mobile Responsiveness Audit.
- **Week 12**: Security Audit, Bug Bash, Soft Launch to Beta users.

### Risks
1.  **SEO Failure**: If separate FE/BE causes rendering lag. **Mitigation**: Next.js SSR is strict requirement.
2.  **Viral Load**: DB connections saturated. **Mitigation**: Aggressive partial caching and connection pooling (PgBouncer).
