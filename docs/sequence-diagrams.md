# Sequence Diagrams

Mermaid is used for sequence diagrams. If your renderer does not support Mermaid, treat these as text flows.

## Auth: Login

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web App
  participant S as Supabase Auth

  U->>W: Enter email + password
  W->>S: signInWithPassword(email, password)
  S-->>W: Session + user
  W-->>U: Redirect to /workspace
```

## Auth: Signup

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web App
  participant S as Supabase Auth

  U->>W: Enter email + password
  W->>S: signUp(email, password)
  S-->>W: User created (may require email confirmation)
  W-->>U: Show success notice
```

## Auth: Reset Password

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web App
  participant S as Supabase Auth

  U->>W: Request reset email
  W->>S: resetPasswordForEmail(email, redirectTo)
  S-->>U: Reset email link
  U->>W: Open /reset-password
  W->>S: updateUser({ password })
  S-->>W: Success
  W-->>U: Redirect to landing
```

## Workspace: Initial Load

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web App
  participant DB as Supabase Postgres

  U->>W: Open /workspace
  W->>DB: Select trees for user
  alt tree exists
    DB-->>W: tree
  else no tree
    W->>DB: Insert tree
    DB-->>W: tree
  end
  W->>DB: Select people + relationships for tree
  DB-->>W: people + relationships
  W-->>U: Render canvas
```

## Workspace: Create Person + Relationship

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web App
  participant DB as Supabase Postgres

  U->>W: Add person from panel
  W->>DB: Insert person
  DB-->>W: person
  W->>DB: Insert relationship (parent/child/spouse)
  DB-->>W: relationship
  W-->>U: Node appears on canvas
```

## Workspace: Link Existing Person

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web App
  participant DB as Supabase Postgres

  U->>W: Search existing person
  W-->>U: Show matches
  U->>W: Select match + relation
  W->>DB: Delete old relationship for person (parent/child)
  W->>DB: Insert new relationship (parent/child/spouse)
  DB-->>W: ok
  W-->>U: Canvas updates
```
