# Data Flow

Use this reference when implementing or reviewing a feature end to end.

Ported from the team boilerplate and adapted to Next.js App Router. All data comes from `apps/api` (NestJS) through `ApiService`; the web app never talks to a database or to the VietMap search and route APIs. Client-side reads use a feature hook (Pattern A); Server Components may call the same service class directly when the data is needed for the first render or for SEO/OG tags.

## Patterns In Use

### Pattern A: Feature custom hook

Use this as the default pattern for read data that belongs to a page or feature.

Generic shape:

```txt
app/<route>/_components/<FeatureList>.tsx
  -> app/<route>/_hooks/use<Feature>List.ts
      -> shared/services/<feature>.service.ts
          -> core/services/api.service.ts
  -> container renders loading/error/content states
  -> container passes data to feature/shared components
```

The example below comes from the boilerplate (`articles`); this project's features follow the same shape.

```tsx
// app/articles/_components/ArticleList.tsx ('use client')
const ArticleList = () => {
  const { posts, isLoading, error } = useArticleList();

  if (isLoading) return <Spinner />;
  if (error) return <Alert variant="destructive">{t('loadError')}</Alert>;

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {posts?.posts.map((post) => (
        <ArticleCard key={post.id} post={post} />
      ))}
    </ul>
  );
};
```

Use this pattern when:

- a route needs read data
- the screen owns loading/error/empty states
- the data may later need refresh, search, filtering, pagination, or other UI-driven behavior
- you want to keep data loading independent from Next.js routing APIs

### Pattern B: Direct service call in the container

Used by form submits and one-off actions such as login. The container owns the event handler, local loading state, success behavior, and error display.

```tsx
const auth = new AuthService();
const [isLoading, setIsLoading] = useState(false);

const onLogin = useCallback(async (data) => {
  setIsLoading(true);
  try {
    const res = await auth.signIn<User>(data);
    setUserSession(res);
    auth.setToken(res.accessToken);
    router.push('/');
  } finally {
    setIsLoading(false);
  }
}, [auth, setUserSession, router]);
```

Use this pattern for form submits and actions whose loading, validation, success, and redirect behavior is specific to one screen.

## Service Classes

Domain services in `shared/services/` and infrastructure services in `core/services/` are classes.

```ts
// shared/services/article.service.ts
import { ApiService } from '@core/services/api.service';
import { ENDPOINT } from '@config/endpoint';
import { Post, PostRaw, Posts, PostsRaw } from '../models/article';

export class ArticleService {
  api = new ApiService();

  // ---------------------------------------------------------------------------
  // PART 1 - HTTP CALLS
  //
  // - Call API and receive raw responses
  // - Map raw responses to domain types
  // - Keep HTTP details private to the service
  // - Do not contain business logic
  // ---------------------------------------------------------------------------

  private toPost(raw: PostRaw): Post {
    return {
      id: raw.id,
      title: raw.title,
      body: raw.body,
      reactions: {
        likes: raw.reactions?.likes ?? 0,
        dislikes: raw.reactions?.dislikes ?? 0,
      },
      views: raw.views ?? 0,
    };
  }

  private toPosts(raw: PostsRaw): Posts {
    return {
      posts: raw.posts?.map((post) => this.toPost(post)) ?? [],
    };
  }

  private async fetchArticleList(): Promise<PostsRaw> {
    return this.api.get<PostsRaw>([ENDPOINT.article.articleList]);
  }

  // ---------------------------------------------------------------------------
  // PART 2 - BUSINESS LOGIC
  //
  // - Display-level rules only (filter, sort, format for this screen)
  // - Domain rules (route order, check-in radius, trending score) live in
  //   packages/core and are enforced by apps/api, never re-implemented here
  // - Do not import React or call APIs
  // ---------------------------------------------------------------------------

  isReadablePost(post: Post): boolean {
    return Boolean(post.id && post.title.trim() && post.body.trim());
  }

  // ---------------------------------------------------------------------------
  // PART 3 - USE CASES
  //
  // - Orchestrate HTTP calls and business logic into a user-facing flow
  // - Public methods are called by hooks or containers
  // ---------------------------------------------------------------------------

  async getArticleList(): Promise<Posts> {
    const response = await this.fetchArticleList();
    const posts = this.toPosts(response);

    return {
      posts: posts.posts.filter((post) => this.isReadablePost(post)),
    };
  }
}
```

A service:

- holds an `ApiService` instance or delegates to one
- exposes public async methods per operation
- is callable from a hook or a container action
- keeps HTTP details and raw-to-domain response shaping out of containers/components
- keeps display-level rules in pure methods that do not call APIs or import React; domain rules stay in `packages/core` + `apps/api`
- keeps public use cases as orchestration methods called by hooks or containers
- does not import React or router APIs

If a feature has no real business rule yet, keep the business section minimal. Do not invent product rules just to fill the section.

## Feature Checklist

When adding a feature, identify:

1. Route entry `app/<route>/page.tsx` (Server Component, default export).
2. Client containers in `app/<route>/_components/` (`'use client'` only where state, effects or browser APIs are needed).
3. Feature hook in `app/<route>/_hooks/` for read data, loading, error, refresh, search, or pagination.
4. Service class in `shared/services/<feature>.service.ts` for API calls and response shaping; endpoint in `config/endpoint.ts`.
5. Request/response types from `@travel/shared` (Zod); web-only view models in `shared/models/`.
6. Presentation components in `app/<route>/_components/` if feature-local, or `shared/components/` if reusable.
7. Text in `messages/<locale>/<namespace>.json` for every locale; UI built from `shared/components/ui` + Tailwind tokens.
