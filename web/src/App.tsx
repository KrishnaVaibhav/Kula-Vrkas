import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom'
import './App.css'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { invokeFunction } from './lib/edgeFunctions'
import { supabase } from './lib/supabaseClient'
import { deriveRelationKeyMap } from './lib/derivedRelations'
import { formatDate, getInitials, getRelationOffset, normalizeBirthDate } from './lib/workspaceUtils'

type CanvasNode = {
  id: string
  name: string
  relationKey: string
  relatedToId?: string
  dob?: string
  avatar?: string
  x: number
  y: number
}

type RelationOption = {
  key: string
  label: string
}

type RelationScheme = {
  id: string
  name: string
  locale: string
}

type RelationshipTerm = {
  type_key: string
  label: string
  short_label: string | null
}

type TreeRecord = {
  id: string
  name: string
  scheme_id: string | null
}

type PersonRecord = {
  id: string
  display_name: string
  birth_date: string | null
  avatar_url: string | null
  metadata: Record<string, unknown> | null
}

type RelationshipRecord = {
  person_id: string
  related_person_id: string
  type_key: string
}

type HistorySnapshot = {
  nodes: CanvasNode[]
  spouseRelations: RelationshipRecord[]
  rootId: string | null
  selectedId: string | null
}

type AuthMode = 'none' | 'login' | 'signup' | 'reset'
type LayoutMode = 'family' | 'free'

const canonicalRelationOptions: RelationOption[] = [
  { key: 'parent', label: 'Parent' },
  { key: 'child', label: 'Child' },
  { key: 'spouse', label: 'Spouse' },
]

const relationLabelByKey: Record<string, string> = {
  parent: 'Parent',
  child: 'Child',
  spouse: 'Spouse',
  sibling: 'Sibling',
  grandparent: 'Grandparent',
  grandchild: 'Grandchild',
  ancestor: 'Ancestor',
  descendant: 'Descendant',
  cousin: 'Cousin',
  aunt_uncle: 'Aunt/Uncle',
  niece_nephew: 'Niece/Nephew',
  in_law: 'In-law',
  step_parent: 'Step parent',
  step_child: 'Step child',
  half_sibling: 'Half sibling',
  adoptive_parent: 'Adoptive parent',
  adoptive_child: 'Adoptive child',
  relative: 'Relative',
  root: 'Root',
}

const viewModes = [
  'Descendants fan',
  'Ancestors',
  'Classic tree',
  'Relationship graph',
  'Timeline lifeline',
  'Map and places',
]

const featureCards = [
  {
    icon: 'collab',
    title: 'Build together',
    body: 'Invite relatives after verifying relationships; co-edit with presence, change history, and per-branch permissions.',
  },
  {
    icon: 'chat',
    title: 'Conversations in context',
    body: 'Threaded comments and chat anchored to people, events, and map pins so decisions stay with the story.',
  },
  {
    icon: 'globe',
    title: 'Localized relations',
    body: 'Display relationship labels in each collaborator language while keeping a canonical backend model.',
  },
  {
    icon: 'media',
    title: 'Media-rich stories',
    body: 'Attach photos, audio, and documents to people and events; auto-generate storyboards for timelines.',
  },
]

const interactionPills = [
  'Drag-and-drop branches',
  'Saved views',
  'What-if links',
  'Offline-ready',
  'GEDCOM import and export checks',
]

const featureIcons: Record<string, ReactNode> = {
  collab: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 11c1.9 0 3.5-1.6 3.5-3.5S17.9 4 16 4s-3.5 1.6-3.5 3.5S14.1 11 16 11z" />
      <path d="M8 11c1.9 0 3.5-1.6 3.5-3.5S9.9 4 8 4 4.5 5.6 4.5 7.5 6.1 11 8 11z" />
      <path d="M4 20c0-2.5 3-4.5 6-4.5" />
      <path d="M20 20c0-2.5-3-4.5-6-4.5" />
    </svg>
  ),
  chat: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 14a3 3 0 0 1-3 3H8l-4 3V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3z" />
      <path d="M8 9h8" />
      <path d="M8 12h5" />
    </svg>
  ),
  globe: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3c2.5 2.6 2.5 15.4 0 18" />
      <path d="M12 3c-2.5 2.6-2.5 15.4 0 18" />
    </svg>
  ),
  media: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 15l3-3 4 4 3-3 3 3" />
      <circle cx="9" cy="9" r="1.5" />
    </svg>
  ),
}

const demoNodes: CanvasNode[] = [
  { id: 'demo-1', name: 'You', relationKey: 'root', x: 240, y: 200, dob: 'Jan 4, 1990' },
  { id: 'demo-2', name: 'Parent A', relationKey: 'parent', relatedToId: 'demo-1', x: 120, y: 80, dob: 'Mar 12, 1965' },
  { id: 'demo-3', name: 'Parent B', relationKey: 'parent', relatedToId: 'demo-1', x: 360, y: 80, dob: 'Jun 2, 1966' },
  { id: 'demo-4', name: 'Sibling', relationKey: 'sibling', relatedToId: 'demo-1', x: 120, y: 320, dob: 'Feb 20, 1993' },
  { id: 'demo-5', name: 'Partner', relationKey: 'spouse', relatedToId: 'demo-1', x: 360, y: 240, dob: 'Aug 18, 1991' },
]

const defaultRelationKey =
  canonicalRelationOptions.find((option) => option.key === 'child')?.key ??
  canonicalRelationOptions[0]?.key ??
  'parent'

const zoomLimits = { min: 0.4, max: 2.5 }
const nodeCardSize = { width: 180, height: 84 }
const coupleGap = 24
const gridSize = 20
const minimapSize = { width: 220, height: 160, padding: 10 }

const childRelationKeys = new Set(['child'])
const parentRelationKeys = new Set(['parent'])
const directChildRelationKeys = new Set(['child'])
const directParentRelationKeys = new Set(['parent'])

function LandingTopbar({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">
          <img src="/logo.png" alt="Kula-Vrkas logo" />
        </div>
        <div>
          <div className="brand-name">Kula-Vrkas</div>
          <div className="brand-tag">Family trees, alive and connected</div>
        </div>
      </div>
      <div className="actions">
        <Link className="btn ghost" to="/workspace">
          View demo
        </Link>
        <button className="btn outline" type="button" onClick={onLogin}>
          Log in
        </button>
        <button className="btn primary" type="button" onClick={onSignup}>
          Create account
        </button>
      </div>
    </header>
  )
}

function WorkspaceTopbar() {
  const { user, signOut } = useAuth()
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">
          <img src="/logo.png" alt="Kula-Vrkas logo" />
        </div>
        <div>
          <div className="brand-name">Kula-Vrkas</div>
          <div className="brand-tag">Workspace</div>
        </div>
      </div>
      <div className="actions">
        {user ? (
          <>
            <span className="pill">{user.email}</span>
            <button className="btn outline" onClick={() => signOut()}>
              Sign out
            </button>
          </>
        ) : (
          <span className="pill">Guest mode</span>
        )}
      </div>
    </header>
  )
}

function Landing() {
  const navigate = useNavigate()
  const { user, signIn, signUp, resetPassword } = useAuth()
  const [authMode, setAuthMode] = useState<AuthMode>('none')
  const [authError, setAuthError] = useState<string | null>(null)
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (user) navigate('/workspace')
  }, [navigate, user])

  useEffect(() => {
    if (authMode === 'none') {
      setEmail('')
      setPassword('')
      setConfirmPassword('')
      setAuthError(null)
      setAuthNotice(null)
    }
  }, [authMode])

  const showAuth = authMode !== 'none'
  const isSignup = authMode === 'signup'
  const isReset = authMode === 'reset'

  const authHeading = isSignup
    ? 'Create your account'
    : isReset
      ? 'Reset your password'
      : 'Welcome back'

  const authCopy = isSignup
    ? 'Start a new tree and invite verified relatives to collaborate.'
    : isReset
      ? 'We will email you a secure link to update your password.'
      : 'Sign in to keep your family tree synced across devices.'

  const submitLabel = isSignup ? 'Create account' : isReset ? 'Send reset link' : 'Log in'

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setAuthError(null)
    setAuthNotice(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setAuthError('Enter your email and password.')
      return
    }

    setSubmitting(true)
    const { error } = await signIn(trimmedEmail, password)
    if (error) {
      setAuthError(error)
    } else {
      navigate('/workspace')
    }
    setSubmitting(false)
  }

  const handleSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setAuthError(null)
    setAuthNotice(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setAuthError('Enter your email and password.')
      return
    }
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    const { error } = await signUp(trimmedEmail, password)
    if (error) {
      setAuthError(error)
    } else {
      setAuthNotice('Account created. Check your email if verification is required.')
    }
    setSubmitting(false)
  }

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setAuthError(null)
    setAuthNotice(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setAuthError('Enter your email to receive a reset link.')
      return
    }

    setSubmitting(true)
    const { error, message } = await resetPassword(trimmedEmail)
    if (error) {
      setAuthError(error)
    } else {
      setAuthNotice(message ?? 'Check your email for a reset link.')
    }
    setSubmitting(false)
  }

  const submitHandler = isSignup ? handleSignup : isReset ? handleReset : handleLogin

  return (
    <div className="page">
      <div className="bg-halo" />
      <LandingTopbar onLogin={() => setAuthMode('login')} onSignup={() => setAuthMode('signup')} />
      <main className="landing-content">
        <div className={`hero-stage ${showAuth ? 'auth-active' : ''}`}>
          <div className="hero-block">
            <section className="hero">
              <div className="hero-copy">
                <span className="eyebrow">Collaborative family canvas</span>
                <h1>Build a living family tree with maps, timelines, and local languages.</h1>
                <p className="lede">
                  Kula-Vrkas keeps every relationship unified in the backend while letting each
                  collaborator see names in their own language. Drag, comment, and co-edit in real
                  time as your story grows.
                </p>
                <div className="cta-row">
                  <button className="btn ghost" type="button" onClick={() => setAuthMode('login')}>
                    Log in
                  </button>
                  <button className="btn primary" type="button" onClick={() => setAuthMode('signup')}>
                    Create account
                  </button>
                  <Link className="btn outline" to="/workspace">
                    Explore demo
                  </Link>
                </div>
                <div className="pill-row">
                  {interactionPills.map((pill) => (
                    <span key={pill} className="pill solid">
                      {pill}
                    </span>
                  ))}
                </div>
              </div>
              <div className="hero-visual">
                <div className="orb" />
                <div className="logo-disc">
                  <img src="/logo.png" alt="Kula-Vrkas family tree emblem" />
                  <div className="ring" />
                  <div className="ring ring-two" />
                </div>
                <div className="floating-card">
                  <div className="floating-title">Live collaborators</div>
                  <div className="presence">
                    <span className="dot" />
                    4 editors online
                  </div>
                  <div className="mini-tree">
                    <span className="node root">You</span>
                    <span className="node">Parent</span>
                    <span className="node">Sibling</span>
                    <span className="node">Partner</span>
                  </div>
                </div>
              </div>
            </section>
          </div>
          <div className="auth-block">
            <div className="panel auth-panel" onPointerDown={(event) => event.stopPropagation()}>
              <span className="eyebrow">Secure access</span>
              <h2 className="auth-heading">{authHeading}</h2>
              <p className="auth-copy">{authCopy}</p>
              <form className="auth-form" onSubmit={submitHandler}>
                <label>
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </label>
                {!isReset && (
                  <label>
                    Password
                    <input
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                    />
                  </label>
                )}
                {isSignup && (
                  <label>
                    Confirm password
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Repeat your password"
                      required
                    />
                  </label>
                )}
                <button className="btn primary full" type="submit" disabled={submitting}>
                  {submitLabel}
                </button>
              </form>
              {authError && <div className="auth-message error">{authError}</div>}
              {authNotice && <div className="auth-message success">{authNotice}</div>}
              <div className="auth-switch">
                {!isReset && (
                  <button className="btn ghost" type="button" onClick={() => setAuthMode('reset')}>
                    Reset password
                  </button>
                )}
                {!isSignup && (
                  <button className="btn outline" type="button" onClick={() => setAuthMode('signup')}>
                    Create account
                  </button>
                )}
                {authMode !== 'login' && (
                  <button className="btn outline" type="button" onClick={() => setAuthMode('login')}>
                    Log in
                  </button>
                )}
                <button className="btn ghost" type="button" onClick={() => setAuthMode('none')}>
                  Back to overview
                </button>
              </div>
            </div>
          </div>
        </div>

        {!showAuth && (
          <>
            <section className="section">
              <div className="section-header">
                <span className="eyebrow">Core capabilities</span>
                <h2>Designed for every relationship and every view.</h2>
                <p className="lede">
                  Build rich profiles, link stories across generations, and keep every relationship
                  clear with culturally-aware labels.
                </p>
              </div>
              <div className="card-grid">
                {featureCards.map((card) => (
                  <div key={card.title} className="glass-card">
                    <div className="card-icon">{featureIcons[card.icon] ?? card.icon}</div>
                    <h3>{card.title}</h3>
                    <p>{card.body}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="section">
              <div className="section-header">
                <span className="eyebrow">Family views</span>
                <h2>Explore your lineage from every angle.</h2>
                <p className="lede">
                  Switch between layouts instantly and save views for reunions, research, and
                  storytelling.
                </p>
                <div className="pill-row">
                  {viewModes.map((mode) => (
                    <span key={mode} className="pill">
                      {mode}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            <section className="section">
              <div className="duo">
                <div className="panel">
                  <span className="eyebrow">Collaboration</span>
                  <h3>Shared tree rooms with trusted access.</h3>
                  <p>
                    Invite verified relatives, assign roles, and keep every edit auditable. Threaded
                    comments and chat keep discussions anchored to people, events, and places.
                  </p>
                  <div className="mini-stats">
                    <div>
                      <div className="stat-number">24</div>
                      <div className="stat-label">Active collaborators</div>
                    </div>
                    <div>
                      <div className="stat-number">3x</div>
                      <div className="stat-label">Faster research cycles</div>
                    </div>
                  </div>
                </div>
                <div className="panel">
                  <span className="eyebrow">Data integrity</span>
                  <h3>Canonical relationships with local naming.</h3>
                  <p>
                    Store one standardized relationship model while letting each user see labels in
                    Telugu, Hindi, Chinese, or Western terms.
                  </p>
                  <ul className="list">
                    <li>Per-user label overrides without breaking shared data.</li>
                    <li>Localized titles for mother, father, cousin, and more.</li>
                    <li>Export-ready canonical relationships for GEDCOM.</li>
                  </ul>
                </div>
              </div>
            </section>

            <section className="section cta">
              <div className="cta-inner">
                <div>
                  <span className="eyebrow">Ready to start?</span>
                  <h3>Bring your family story to life.</h3>
                </div>
                <div className="cta-actions">
                  <button className="btn outline" type="button" onClick={() => setAuthMode('login')}>
                    Log in
                  </button>
                  <button className="btn primary" type="button" onClick={() => setAuthMode('signup')}>
                    Create account
                  </button>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

function ResetPassword() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setMessage(null)

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) {
      setError(updateError.message)
    } else {
      setMessage('Password updated. Redirecting to sign in.')
      setTimeout(() => navigate('/'), 1400)
    }
    setSubmitting(false)
  }

  return (
    <div className="page reset-page">
      <div className="bg-halo" />
      <div className="panel reset-card">
        <span className="eyebrow">Password reset</span>
        <h2 className="auth-heading">Set a new password</h2>
        <p className="auth-copy">Update your password to regain access to your family tree.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            New password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimum 6 characters"
              required
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repeat your password"
              required
            />
          </label>
          <button className="btn primary full" type="submit" disabled={submitting}>
            Update password
          </button>
        </form>
        {error && <div className="auth-message error">{error}</div>}
        {message && <div className="auth-message success">{message}</div>}
        <div className="auth-switch">
          <Link className="btn ghost" to="/">
            Back to landing
          </Link>
        </div>
      </div>
    </div>
  )
}

function Workspace() {
  const { user } = useAuth()
  const [nodes, setNodes] = useState<CanvasNode[]>(demoNodes)
  const [spouseRelations, setSpouseRelations] = useState<RelationshipRecord[]>([])
  const [rootId, setRootId] = useState<string | null>('demo-1')
  const [selectedId, setSelectedId] = useState<string | null>('demo-1')
  const [treeId, setTreeId] = useState<string | null>(null)
  const [schemes, setSchemes] = useState<RelationScheme[]>([])
  const [schemeId, setSchemeId] = useState<string | null>(null)
  const [relationLabels, setRelationLabels] = useState<Record<string, string>>({})
  const [syncError, setSyncError] = useState<string | null>(null)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [scale, setScale] = useState(1)
  const [isPanning, setIsPanning] = useState(false)
  const [newName, setNewName] = useState('')
  const [newRelationKey, setNewRelationKey] = useState(defaultRelationKey)
  const [newRelatedToId, setNewRelatedToId] = useState<string | null>(null)
  const [newDob, setNewDob] = useState('')
  const [newAvatar, setNewAvatar] = useState('')
  const [editName, setEditName] = useState('')
  const [editRelationKey, setEditRelationKey] = useState(defaultRelationKey)
  const [editRelatedToId, setEditRelatedToId] = useState<string | null>(null)
  const [editDob, setEditDob] = useState('')
  const [editAvatar, setEditAvatar] = useState('')
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('family')
  const [snapToGrid, setSnapToGrid] = useState(false)
  const [showMinimap, setShowMinimap] = useState(true)
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 })
  const [historyPast, setHistoryPast] = useState<HistorySnapshot[]>([])
  const [historyFuture, setHistoryFuture] = useState<HistorySnapshot[]>([])
  const [linkQuery, setLinkQuery] = useState('')
  const [linkRelationKey, setLinkRelationKey] = useState(defaultRelationKey)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null)
  const dragStartSnapshotRef = useRef<HistorySnapshot | null>(null)
  const dragMovedRef = useRef(false)
  const minimapDragRef = useRef(false)
  const panStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null)
  const panRef = useRef(pan)
  const scaleRef = useRef(scale)
  const nodesRef = useRef(nodes)
  const spouseRelationsRef = useRef(spouseRelations)
  const displayNodesRef = useRef(nodes)
  const rootIdRef = useRef(rootId)
  const selectedIdRef = useRef(selectedId)
  const schemeIdRef = useRef(schemeId)
  const didCenterRef = useRef(false)

  useEffect(() => {
    panRef.current = pan
  }, [pan])

  useEffect(() => {
    scaleRef.current = scale
  }, [scale])

  useEffect(() => {
    nodesRef.current = nodes
  }, [nodes])

  useEffect(() => {
    spouseRelationsRef.current = spouseRelations
  }, [spouseRelations])

  useEffect(() => {
    rootIdRef.current = rootId
  }, [rootId])

  useEffect(() => {
    selectedIdRef.current = selectedId
  }, [selectedId])

  useEffect(() => {
    schemeIdRef.current = schemeId
  }, [schemeId])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const updateSize = () => {
      setViewportSize({ width: viewport.clientWidth, height: viewport.clientHeight })
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setHistoryPast([])
    setHistoryFuture([])
  }, [treeId, user?.id])

  useEffect(() => {
    let active = true

    const loadSchemes = async () => {
      const { data, error } = await invokeFunction<RelationScheme[]>('lookups', {
        method: 'GET',
        params: { type: 'schemes' },
      })
      if (!active) return
      if (error) {
        setSyncError(error)
        return
      }
      const nextSchemes = data ?? []
      setSchemes(nextSchemes)
      if (!schemeIdRef.current && nextSchemes.length) {
        const defaultScheme =
          nextSchemes.find((scheme) => scheme.name === 'western') ?? nextSchemes[0]
        setSchemeId(defaultScheme.id)
      }
    }

    loadSchemes()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true

    const loadTerms = async () => {
      if (!schemeId) {
        setRelationLabels({})
        return
      }
      const { data, error } = await invokeFunction<RelationshipTerm[]>('lookups', {
        method: 'GET',
        params: { type: 'terms', scheme_id: schemeId },
      })
      if (!active) return
      if (error) {
        setRelationLabels({})
        return
      }
      const labels: Record<string, string> = {}
      ;(data as RelationshipTerm[] | null)?.forEach((term) => {
        labels[term.type_key] = term.short_label ?? term.label
      })
      setRelationLabels(labels)
    }

    loadTerms()

    return () => {
      active = false
    }
  }, [schemeId])

  useEffect(() => {
    let active = true

    const ensureDefaultScheme = async () => {
      if (schemeIdRef.current) return schemeIdRef.current
      const { data } = await invokeFunction<RelationScheme[]>('lookups', {
        method: 'GET',
        params: { type: 'schemes' },
      })
      const defaultScheme = data?.find((scheme) => scheme.name === 'western') ?? data?.[0]
      return defaultScheme?.id ?? null
    }

    const loadWorkspace = async () => {
      if (!user) {
        setNodes(demoNodes)
        setSpouseRelations(
          demoNodes
            .filter((node) => node.relationKey === 'spouse' && node.relatedToId)
            .map((node) => ({
              person_id: node.id,
              related_person_id: node.relatedToId as string,
              type_key: 'spouse',
            })),
        )
        setRootId('demo-1')
        setSelectedId('demo-1')
        setTreeId(null)
        return
      }

      setSyncError(null)
      const { data: trees, error: treeError } = await invokeFunction<TreeRecord[]>('trees', {
        method: 'GET',
      })
      if (!active) return
      if (treeError) {
        setSyncError(treeError)
        return
      }

      let tree = trees?.[0]
      if (!tree) {
        const defaultSchemeId = await ensureDefaultScheme()
        const { data: created, error: createError } = await invokeFunction<TreeRecord>('trees', {
          method: 'POST',
          body: {
            name: 'My Family Tree',
            scheme_id: defaultSchemeId,
          },
        })
        if (!active) return
        if (createError || !created) {
          setSyncError(createError ?? 'Unable to create a tree.')
          return
        }
        tree = created
      }

      setTreeId(tree.id)
      if (tree.scheme_id) setSchemeId(tree.scheme_id)

      const { data: people, error: peopleError } = await invokeFunction<PersonRecord[]>('people', {
        method: 'GET',
        params: { tree_id: tree.id },
      })
      if (!active) return
      if (peopleError) {
        setSyncError(peopleError)
        return
      }

      if (!people || people.length === 0) {
        const displayName = user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? 'You'
        const { data: rootPerson, error: rootError } = await invokeFunction<PersonRecord>('people', {
          method: 'POST',
          body: {
            tree_id: tree.id,
            display_name: displayName,
            metadata: { x: 220, y: 180, root: true },
          },
        })
        if (!active) return
        if (rootError || !rootPerson) {
          setSyncError(rootError ?? 'Unable to create a root person.')
          return
        }
        const rootMeta = (rootPerson.metadata ?? {}) as { x?: number; y?: number }
        const rootNode: CanvasNode = {
          id: rootPerson.id,
          name: rootPerson.display_name,
          relationKey: 'root',
          x: rootMeta.x ?? 220,
          y: rootMeta.y ?? 180,
          dob: rootPerson.birth_date ?? undefined,
          avatar: rootPerson.avatar_url ?? undefined,
        }
        setNodes([rootNode])
        setRootId(rootNode.id)
        setSelectedId(rootNode.id)
        return
      }

      const { data: relationships, error: relationError } = await invokeFunction<
        RelationshipRecord[]
      >('relationships', {
        method: 'GET',
        params: { tree_id: tree.id },
      })
      if (!active) return
      if (relationError) {
        setSyncError(relationError)
        return
      }

      const spouseLinks = (relationships ?? []).filter((rel) => rel.type_key === 'spouse')
      const primaryRelations = (relationships ?? []).filter((rel) => rel.type_key !== 'spouse')
      setSpouseRelations(spouseLinks)

      const relationMap = new Map<string, { related_person_id: string; type_key: string }>()
      primaryRelations.forEach((rel) => {
        relationMap.set(rel.person_id, rel)
      })

      const rootCandidate =
        people.find((person) => person.metadata?.root) ??
        people.find((person) => !relationMap.has(person.id)) ??
        people[0]

      const mappedNodes = people.map((person, index) => {
        const meta = (person.metadata ?? {}) as { x?: number; y?: number }
        const relation = relationMap.get(person.id)
        const isRoot = rootCandidate && person.id === rootCandidate.id
        return {
          id: person.id,
          name: person.display_name,
          relationKey: isRoot ? 'root' : relation?.type_key ?? defaultRelationKey,
          relatedToId: isRoot ? undefined : relation?.related_person_id ?? undefined,
          dob: person.birth_date ?? undefined,
          avatar: person.avatar_url ?? undefined,
          x: typeof meta.x === 'number' ? meta.x : 200 + index * 40,
          y: typeof meta.y === 'number' ? meta.y : 160 + index * 40,
        }
      })

      const nextRootId = rootCandidate?.id ?? mappedNodes[0]?.id ?? null
      setNodes(mappedNodes)
      setRootId(nextRootId)
      setSelectedId(nextRootId)
      setSyncError(null)
    }

    loadWorkspace()

    return () => {
      active = false
    }
  }, [user])

  const clamp = useCallback((value: number, min: number, max: number) => {
    return Math.min(max, Math.max(min, value))
  }, [])

  const buildSnapshot = useCallback((): HistorySnapshot => {
    return {
      nodes: nodesRef.current.map((node) => ({ ...node })),
      spouseRelations: spouseRelationsRef.current.map((relation) => ({ ...relation })),
      rootId: rootIdRef.current,
      selectedId: selectedIdRef.current,
    }
  }, [])

  const applySnapshot = useCallback((snapshot: HistorySnapshot) => {
    setNodes(snapshot.nodes.map((node) => ({ ...node })))
    setSpouseRelations(snapshot.spouseRelations.map((relation) => ({ ...relation })))
    setRootId(snapshot.rootId)
    setSelectedId(snapshot.selectedId)
  }, [])

  const markHistory = useCallback(() => {
    const snapshot = buildSnapshot()
    setHistoryPast((prev) => [...prev, snapshot])
    setHistoryFuture([])
  }, [buildSnapshot])

  const pushHistory = useCallback((snapshot: HistorySnapshot | null) => {
    if (!snapshot) return
    setHistoryPast((prev) => [...prev, snapshot])
    setHistoryFuture([])
  }, [])

  const undo = useCallback(() => {
    setHistoryPast((prev) => {
      if (prev.length === 0) return prev
      const previous = prev[prev.length - 1]
      const remaining = prev.slice(0, -1)
      const currentSnapshot = buildSnapshot()
      setHistoryFuture((future) => [currentSnapshot, ...future])
      applySnapshot(previous)
      return remaining
    })
  }, [applySnapshot, buildSnapshot])

  const redo = useCallback(() => {
    setHistoryFuture((prev) => {
      if (prev.length === 0) return prev
      const next = prev[0]
      const remaining = prev.slice(1)
      const currentSnapshot = buildSnapshot()
      setHistoryPast((past) => [...past, currentSnapshot])
      applySnapshot(next)
      return remaining
    })
  }, [applySnapshot, buildSnapshot])

  const zoomAt = useCallback(
    (delta: number, pivot?: { x: number; y: number }) => {
      const viewport = viewportRef.current
      if (!viewport) return
      const rect = viewport.getBoundingClientRect()
      const centerX = pivot?.x ?? rect.width / 2
      const centerY = pivot?.y ?? rect.height / 2
      const currentScale = scaleRef.current
      const nextScale = clamp(currentScale * (1 + delta), zoomLimits.min, zoomLimits.max)
      if (nextScale === currentScale) return
      const worldX = (centerX - panRef.current.x) / currentScale
      const worldY = (centerY - panRef.current.y) / currentScale
      const nextPanX = centerX - worldX * nextScale
      const nextPanY = centerY - worldY * nextScale
      setScale(nextScale)
      setPan({ x: nextPanX, y: nextPanY })
    },
    [clamp],
  )

  const centerOnNode = useCallback((nodeId?: string) => {
    const viewport = viewportRef.current
    if (!viewport) return
    const nodesList = displayNodesRef.current
    const targetId = nodeId ?? rootIdRef.current ?? nodesList[0]?.id
    const target = nodesList.find((node) => node.id === targetId)
    if (!target) return
    const rect = viewport.getBoundingClientRect()
    const scaleValue = scaleRef.current
    const offsetX = nodeCardSize.width / 2
    const offsetY = nodeCardSize.height / 2
    const nextPanX = rect.width / 2 - (target.x + offsetX) * scaleValue
    const nextPanY = rect.height / 2 - (target.y + offsetY) * scaleValue
    setPan({ x: nextPanX, y: nextPanY })
  }, [])

  useEffect(() => {
    didCenterRef.current = false
  }, [user?.id, treeId])

  useEffect(() => {
    if (!nodes.length || didCenterRef.current) return
    centerOnNode()
    didCenterRef.current = true
  }, [centerOnNode, nodes])

  useEffect(() => {
    if (!newRelatedToId && rootId) {
      setNewRelatedToId(rootId)
    }
  }, [newRelatedToId, rootId])

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedId) ?? null,
    [nodes, selectedId],
  )

  useEffect(() => {
    if (!selectedNode) return
    setEditName(selectedNode.name)
    setEditRelationKey(selectedNode.relationKey === 'root' ? defaultRelationKey : selectedNode.relationKey)
    setEditRelatedToId(selectedNode.relatedToId ?? rootId ?? null)
    setEditDob(selectedNode.dob ?? '')
    setEditAvatar(selectedNode.avatar ?? '')
    setLinkQuery('')
    setLinkRelationKey(defaultRelationKey)
  }, [rootId, selectedNode])

  const relationOptionsForSelect = useMemo(
    () =>
      canonicalRelationOptions.map((option) => ({
        ...option,
        label: relationLabels[option.key] ?? option.label,
      })),
    [relationLabels],
  )

  const relatedOptions = useMemo(
    () => nodes.filter((node) => node.id !== selectedId),
    [nodes, selectedId],
  )

  const linkResults = useMemo(() => {
    const query = linkQuery.trim().toLowerCase()
    if (!query) return []
    return nodes
      .filter(
        (node) =>
          node.id !== selectedId &&
          node.id !== rootId &&
          node.name.toLowerCase().includes(query),
      )
      .slice(0, 6)
  }, [linkQuery, nodes, rootId, selectedId])

  const displayNodes = useMemo(() => {
    if (layoutMode === 'free') return nodes
    if (nodes.length === 0) return nodes

    const rootNode = nodes.find((node) => node.id === rootId) ?? nodes[0]
    const nodeIndex = new Map(nodes.map((node) => [node.id, node]))
    type UnitKind = 'couple' | 'single' | 'leaf'
    type Unit = {
      id: string
      kind: UnitKind
      members: string[]
      children: string[]
    }
    type LayoutNode = {
      unitId: string
      children: LayoutNode[]
      width: number
      x: number
      depth: number
    }

    const nodeOrder = new Map(nodes.map((node, index) => [node.id, index]))
    const parentIdsByChild = new Map<string, Set<string>>()
    const childrenByParent = new Map<string, Set<string>>()
    const addParent = (childId: string, parentId: string) => {
      if (!parentIdsByChild.has(childId)) parentIdsByChild.set(childId, new Set())
      parentIdsByChild.get(childId)?.add(parentId)
      if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, new Set())
      childrenByParent.get(parentId)?.add(childId)
    }

    const primaryParentByChild = new Map<string, string>()
    nodes.forEach((node) => {
      if (!node.relatedToId) return
      if (directChildRelationKeys.has(node.relationKey)) {
        addParent(node.id, node.relatedToId)
        if (!primaryParentByChild.has(node.id)) primaryParentByChild.set(node.id, node.relatedToId)
      } else if (directParentRelationKeys.has(node.relationKey)) {
        addParent(node.relatedToId, node.id)
        if (!primaryParentByChild.has(node.relatedToId)) {
          primaryParentByChild.set(node.relatedToId, node.id)
        }
      }
    })

    nodes.forEach((node) => {
      if (!node.relatedToId) return
      if (node.relationKey !== 'sibling' && node.relationKey !== 'half_sibling') return
      const inferredParent = primaryParentByChild.get(node.relatedToId)
      if (!inferredParent) return
      addParent(node.id, inferredParent)
    })

    type PairStat = { leftId: string; rightId: string; childCount: number; key: string }
    const pairStats = new Map<string, PairStat>()
    const ensurePair = (firstId: string, secondId: string) => {
      if (firstId === secondId) return null
      if (!nodeIndex.has(firstId) || !nodeIndex.has(secondId)) return null
      const [leftId, rightId] = [firstId, secondId].sort()
      const key = `${leftId}-${rightId}`
      const existing = pairStats.get(key)
      if (existing) return existing
      const entry = { leftId, rightId, childCount: 0, key }
      pairStats.set(key, entry)
      return entry
    }
    const bumpPair = (firstId: string, secondId: string) => {
      const entry = ensurePair(firstId, secondId)
      if (entry) entry.childCount += 1
    }

    parentIdsByChild.forEach((parents) => {
      const list = Array.from(parents)
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          bumpPair(list[i], list[j])
        }
      }
    })

    spouseRelations.forEach((relation) => {
      ensurePair(relation.person_id, relation.related_person_id)
    })

    const pairList = Array.from(pairStats.values()).sort((a, b) => {
      if (b.childCount !== a.childCount) return b.childCount - a.childCount
      const aOrder = Math.min(nodeOrder.get(a.leftId) ?? 0, nodeOrder.get(a.rightId) ?? 0)
      const bOrder = Math.min(nodeOrder.get(b.leftId) ?? 0, nodeOrder.get(b.rightId) ?? 0)
      if (aOrder !== bOrder) return aOrder - bOrder
      return a.key.localeCompare(b.key)
    })

    const units = new Map<string, Unit>()
    const unitByPerson = new Map<string, string>()
    const pairUnitByKey = new Map<string, string>()

    pairList.forEach((pair) => {
      if (unitByPerson.has(pair.leftId) || unitByPerson.has(pair.rightId)) return
      const orderLeft = nodeOrder.get(pair.leftId) ?? 0
      const orderRight = nodeOrder.get(pair.rightId) ?? 0
      const members =
        orderLeft <= orderRight ? [pair.leftId, pair.rightId] : [pair.rightId, pair.leftId]
      const unitId = `couple-${pair.key}`
      units.set(unitId, {
        id: unitId,
        kind: 'couple',
        members,
        children: [],
      })
      unitByPerson.set(pair.leftId, unitId)
      unitByPerson.set(pair.rightId, unitId)
      pairUnitByKey.set(pair.key, unitId)
    })

    nodes.forEach((node) => {
      if (unitByPerson.has(node.id)) return
      const hasChildren = childrenByParent.has(node.id)
      const unitId = `${hasChildren ? 'single' : 'leaf'}-${node.id}`
      units.set(unitId, {
        id: unitId,
        kind: hasChildren ? 'single' : 'leaf',
        members: [node.id],
        children: [],
      })
      unitByPerson.set(node.id, unitId)
    })

    const parentUnitByChild = new Map<string, string>()
    parentIdsByChild.forEach((parents, childId) => {
      const list = Array.from(parents).filter((parentId) => unitByPerson.has(parentId))
      if (list.length === 0) return
      list.sort((a, b) => {
        const orderDiff = (nodeOrder.get(a) ?? 0) - (nodeOrder.get(b) ?? 0)
        return orderDiff !== 0 ? orderDiff : a.localeCompare(b)
      })

      let selectedUnitId: string | null = null
      if (list.length >= 2) {
        let bestScore = -1
        list.forEach((firstId, i) => {
          for (let j = i + 1; j < list.length; j += 1) {
            const secondId = list[j]
            const pairKey = [firstId, secondId].sort().join('-')
            const unitId = pairUnitByKey.get(pairKey)
            if (!unitId) continue
            const score = pairStats.get(pairKey)?.childCount ?? 0
            if (score > bestScore) {
              bestScore = score
              selectedUnitId = unitId
            }
          }
        })
      }
      if (!selectedUnitId) {
        selectedUnitId = unitByPerson.get(list[0]) ?? null
      }
      if (!selectedUnitId) return
      parentUnitByChild.set(childId, selectedUnitId)
      units.get(selectedUnitId)?.children.push(childId)
    })

    const unitChildrenMap = new Map<string, Set<string>>()
    units.forEach((unit) => {
      unitChildrenMap.set(unit.id, new Set())
    })

    units.forEach((unit) => {
      unit.children.forEach((childId) => {
        const childUnitId = unitByPerson.get(childId)
        if (!childUnitId || childUnitId === unit.id) return
        unitChildrenMap.get(unit.id)?.add(childUnitId)
      })
    })

    const unitParentMap = new Map<string, Set<string>>()
    units.forEach((unit) => {
      const parents = new Set<string>()
      unit.members.forEach((memberId) => {
        const parentUnitId = parentUnitByChild.get(memberId)
        if (parentUnitId && parentUnitId !== unit.id) {
          parents.add(parentUnitId)
        }
      })
      unitParentMap.set(unit.id, parents)
    })

    const rootUnitId = unitByPerson.get(rootNode.id)
    if (!rootUnitId) return nodes

    const siblingGap = 72
    const generationGap = 200

    const getUnitWidth = (unitId: string) => {
      const unit = units.get(unitId)
      if (!unit) return nodeCardSize.width
      return unit.kind === 'couple'
        ? nodeCardSize.width * 2 + coupleGap
        : nodeCardSize.width
    }

    const getUnitOrder = (unitId: string) => {
      const unit = units.get(unitId)
      if (!unit) return 0
      return Math.min(...unit.members.map((memberId) => nodeOrder.get(memberId) ?? 0))
    }

    const buildTree = (unitId: string, childrenMap: Map<string, Set<string>>): LayoutNode => {
      const visited = new Set<string>()
      const build = (currentId: string): LayoutNode => {
        if (visited.has(currentId)) {
          return { unitId: currentId, children: [], width: 0, x: 0, depth: 0 }
        }
        visited.add(currentId)
        const childUnits = Array.from(childrenMap.get(currentId) ?? []).sort((a, b) => {
          const orderDiff = getUnitOrder(a) - getUnitOrder(b)
          return orderDiff !== 0 ? orderDiff : a.localeCompare(b)
        })
        const children = childUnits.map((childId) => build(childId))
        return { unitId: currentId, children, width: 0, x: 0, depth: 0 }
      }
      return build(unitId)
    }

    const measureWidths = (node: LayoutNode) => {
      const unitWidth = getUnitWidth(node.unitId)
      if (!node.children.length) {
        node.width = unitWidth
        return node.width
      }
      const childrenWidth =
        node.children.reduce((sum, child) => sum + measureWidths(child), 0) +
        siblingGap * (node.children.length - 1)
      node.width = Math.max(unitWidth, childrenWidth)
      return node.width
    }

    const assignPositions = (
      node: LayoutNode,
      leftX: number,
      depth: number,
      depthStep: number,
    ) => {
      node.depth = depth
      const unitWidth = getUnitWidth(node.unitId)
      if (!node.children.length) {
        node.x = leftX + unitWidth / 2
        return
      }
      const childrenWidth =
        node.children.reduce((sum, child) => sum + child.width, 0) +
        siblingGap * (node.children.length - 1)
      let childLeft = leftX + Math.max(0, (node.width - childrenWidth) / 2)
      node.children.forEach((child) => {
        assignPositions(child, childLeft, depth + depthStep, depthStep)
        childLeft += child.width + siblingGap
      })
      const first = node.children[0]
      const last = node.children[node.children.length - 1]
      const childrenCenter = (first.x + last.x) / 2
      node.x = childrenWidth >= unitWidth ? childrenCenter : leftX + node.width / 2
    }

    const layoutTree = (
      unitId: string,
      childrenMap: Map<string, Set<string>>,
      depthStep: number,
    ) => {
      const root = buildTree(unitId, childrenMap)
      measureWidths(root)
      assignPositions(root, 0, 0, depthStep)
      const layout = new Map<string, { x: number; depth: number }>()
      const collect = (node: LayoutNode) => {
        layout.set(node.unitId, { x: node.x, depth: node.depth })
        node.children.forEach((child) => collect(child))
      }
      collect(root)
      return layout
    }

    const descendantLayout = layoutTree(rootUnitId, unitChildrenMap, 1)
    const ancestorLayout = layoutTree(rootUnitId, unitParentMap, -1)
    const unitLayout = new Map(descendantLayout)

    const descendantRoot = descendantLayout.get(rootUnitId)
    const ancestorRoot = ancestorLayout.get(rootUnitId)
    const ancestorOffsetX =
      descendantRoot && ancestorRoot ? descendantRoot.x - ancestorRoot.x : 0

    ancestorLayout.forEach((layout, unitId) => {
      if (unitLayout.has(unitId)) return
      unitLayout.set(unitId, { x: layout.x + ancestorOffsetX, depth: layout.depth })
    })

    const rootLayout = unitLayout.get(rootUnitId)
    const rootCenter = rootNode.x + nodeCardSize.width / 2
    const alignOffsetX = rootLayout ? rootCenter - rootLayout.x : 0

    const positions = new Map<string, { x: number; y: number }>()
    const rowIntervals = new Map<number, Array<{ left: number; right: number }>>()

    const addInterval = (depth: number, left: number, right: number) => {
      const row = rowIntervals.get(depth) ?? []
      row.push({ left, right })
      rowIntervals.set(depth, row)
    }

    const placeUnit = (unit: Unit, centerX: number, depth: number) => {
      const y = rootNode.y + depth * generationGap
      const unitWidth = getUnitWidth(unit.id)
      const leftEdge = centerX - unitWidth / 2
      const rightEdge = centerX + unitWidth / 2
      addInterval(depth, leftEdge, rightEdge)
      if (unit.kind === 'couple') {
        const [leftId, rightId] = unit.members
        positions.set(leftId, { x: centerX - (nodeCardSize.width + coupleGap / 2), y })
        positions.set(rightId, { x: centerX + coupleGap / 2, y })
        return
      }
      const memberId = unit.members[0]
      positions.set(memberId, { x: centerX - nodeCardSize.width / 2, y })
    }

    const findNonOverlappingCenter = (depth: number, desiredCenter: number, unitWidth: number) => {
      let center = desiredCenter
      const intervals = rowIntervals.get(depth) ?? []
      let guard = 0
      while (guard < 200) {
        const left = center - unitWidth / 2
        const right = center + unitWidth / 2
        const collision = intervals.find(
          (interval) => !(right <= interval.left || left >= interval.right),
        )
        if (!collision) return center
        center = collision.right + siblingGap + unitWidth / 2
        guard += 1
      }
      return center
    }

    unitLayout.forEach((layout, unitId) => {
      const unit = units.get(unitId)
      if (!unit) return
      const centerX = layout.x + alignOffsetX
      placeUnit(unit, centerX, layout.depth)
    })

    const unplacedUnits = Array.from(units.values()).filter(
      (unit) => !unitLayout.has(unit.id),
    )
    const siblingPlacements: Array<{
      unit: Unit
      anchorUnitId: string
      anchorCenter: number
      anchorWidth: number
      depth: number
      order: number
    }> = []

    unplacedUnits.forEach((unit) => {
      for (const memberId of unit.members) {
        const member = nodeIndex.get(memberId)
        if (!member || !member.relatedToId) continue
        if (member.relationKey !== 'sibling' && member.relationKey !== 'half_sibling') continue
        const anchorUnitId = unitByPerson.get(member.relatedToId)
        if (!anchorUnitId) continue
        const anchorLayout = unitLayout.get(anchorUnitId)
        if (!anchorLayout) continue
        siblingPlacements.push({
          unit,
          anchorUnitId,
          anchorCenter: anchorLayout.x + alignOffsetX,
          anchorWidth: getUnitWidth(anchorUnitId),
          depth: anchorLayout.depth,
          order: getUnitOrder(unit.id),
        })
        break
      }
    })

    siblingPlacements.sort((a, b) => {
      if (a.anchorUnitId !== b.anchorUnitId) {
        const anchorOrderA = getUnitOrder(a.anchorUnitId)
        const anchorOrderB = getUnitOrder(b.anchorUnitId)
        if (anchorOrderA !== anchorOrderB) return anchorOrderA - anchorOrderB
        return a.anchorUnitId.localeCompare(b.anchorUnitId)
      }
      return a.order - b.order
    })

    const placedSiblingUnits = new Set<string>()
    const anchorNextLeft = new Map<string, number>()

    siblingPlacements.forEach((placement) => {
      const unitWidth = getUnitWidth(placement.unit.id)
      const initialLeft =
        anchorNextLeft.get(placement.anchorUnitId) ??
        placement.anchorCenter + placement.anchorWidth / 2 + siblingGap
      const center = findNonOverlappingCenter(
        placement.depth,
        initialLeft + unitWidth / 2,
        unitWidth,
      )
      placeUnit(placement.unit, center, placement.depth)
      placedSiblingUnits.add(placement.unit.id)
      anchorNextLeft.set(placement.anchorUnitId, center + unitWidth / 2 + siblingGap)
    })

    const remainingUnits = unplacedUnits.filter((unit) => !placedSiblingUnits.has(unit.id))
    if (remainingUnits.length) {
      let maxX = rootCenter
      let minY = rootNode.y
      positions.forEach((position) => {
        maxX = Math.max(maxX, position.x + nodeCardSize.width)
        minY = Math.min(minY, position.y)
      })
      const startX = maxX + nodeCardSize.width + siblingGap
      const startY = minY
      const columns = Math.max(1, Math.ceil(Math.sqrt(remainingUnits.length)))
      const columnGap = nodeCardSize.width + siblingGap
      const rowGap = nodeCardSize.height + generationGap * 0.6
      remainingUnits.forEach((unit, index) => {
        const col = index % columns
        const row = Math.floor(index / columns)
        const centerX = startX + col * columnGap + nodeCardSize.width / 2
        const y = startY + row * rowGap
        if (unit.kind === 'couple') {
          const [leftId, rightId] = unit.members
          positions.set(leftId, { x: centerX - (nodeCardSize.width + coupleGap / 2), y })
          positions.set(rightId, { x: centerX + coupleGap / 2, y })
        } else {
          const memberId = unit.members[0]
          positions.set(memberId, { x: centerX - nodeCardSize.width / 2, y })
        }
      })
    }

    return nodes.map((node) => {
      const position = positions.get(node.id)
      if (!position) return node
      return { ...node, x: position.x, y: position.y }
    })
  }, [layoutMode, nodes, rootId, spouseRelations])

  const derivedRelationKeys = useMemo(
    () => deriveRelationKeyMap(nodes, spouseRelations, rootId),
    [nodes, rootId, spouseRelations],
  )

  useEffect(() => {
    displayNodesRef.current = displayNodes
  }, [displayNodes])

  const addSpouseRelation = useCallback((personId: string, relatedId: string) => {
    const pairKey = [personId, relatedId].sort().join('-')
    setSpouseRelations((prev) => {
      const exists = prev.some(
        (relation) =>
          [relation.person_id, relation.related_person_id].sort().join('-') === pairKey,
      )
      if (exists) return prev
      return [
        ...prev,
        {
          person_id: personId,
          related_person_id: relatedId,
          type_key: 'spouse',
        },
      ]
    })
  }, [])

  const removeSpouseRelations = useCallback((personId: string) => {
    setSpouseRelations((prev) =>
      prev.filter(
        (relation) => relation.person_id !== personId && relation.related_person_id !== personId,
      ),
    )
  }, [])

  const connections = useMemo(() => {
    const index = new Map(displayNodes.map((node) => [node.id, node]))
    const coupleMap = new Map<string, Set<string>>()
    const segments: Array<{
      id: string
      relationKey: string
      from: { x: number; y: number }
      to: { x: number; y: number }
    }> = []
    const coupleHubs = new Map<string, { x: number; y: number }>()
    const parentMap = new Map<string, string>()
    const childParents = new Map<string, Set<string>>()
    const couplePairs = new Map<string, { leftId: string; rightId: string }>()
    type NodeBox = {
      left: number
      top: number
      right: number
      bottom: number
      cx: number
      cy: number
    }

    const childGroups = new Map<
      string,
      {
        hub: { x: number; y: number }
        trunkKey: string
        children: Map<string, { box: NodeBox; relationKey: string }>
        parentBox?: NodeBox
      }
    >()

    const getBox = (node: CanvasNode) => {
      const left = node.x
      const top = node.y
      const right = node.x + nodeCardSize.width
      const bottom = node.y + nodeCardSize.height
      const cx = node.x + nodeCardSize.width / 2
      const cy = node.y + nodeCardSize.height / 2
      return { left, top, right, bottom, cx, cy }
    }

    displayNodes.forEach((node) => {
      if (!node.relatedToId) return
      if (directChildRelationKeys.has(node.relationKey)) {
        parentMap.set(node.id, node.relatedToId)
        if (!childParents.has(node.id)) childParents.set(node.id, new Set())
        childParents.get(node.id)?.add(node.relatedToId)
      } else if (directParentRelationKeys.has(node.relationKey)) {
        parentMap.set(node.relatedToId, node.id)
        if (!childParents.has(node.relatedToId)) childParents.set(node.relatedToId, new Set())
        childParents.get(node.relatedToId)?.add(node.id)
      }
    })

    const resolveRelation = (node: CanvasNode) => {
      if (!node.relatedToId) return { relatedToId: null, relationKey: node.relationKey }
      if (node.relationKey === 'sibling' || node.relationKey === 'half_sibling') {
        const parentId = parentMap.get(node.relatedToId)
        if (parentId) {
          return { relatedToId: parentId, relationKey: 'child' }
        }
      }
      return { relatedToId: node.relatedToId, relationKey: node.relationKey }
    }

    const addCouplePair = (firstId: string, secondId: string) => {
      if (firstId === secondId) return
      const [leftId, rightId] = [firstId, secondId].sort()
      const pairKey = `${leftId}-${rightId}`
      if (couplePairs.has(pairKey)) return
      couplePairs.set(pairKey, { leftId, rightId })
    }

    spouseRelations.forEach((relation) => {
      const source = index.get(relation.person_id)
      const target = index.get(relation.related_person_id)
      if (!source || !target) return
      addCouplePair(source.id, target.id)
    })

    childParents.forEach((parents) => {
      const list = Array.from(parents)
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          addCouplePair(list[i], list[j])
        }
      }
    })

    couplePairs.forEach(({ leftId, rightId }) => {
      if (!coupleMap.has(leftId)) coupleMap.set(leftId, new Set())
      if (!coupleMap.has(rightId)) coupleMap.set(rightId, new Set())
      coupleMap.get(leftId)?.add(rightId)
      coupleMap.get(rightId)?.add(leftId)
    })

    couplePairs.forEach(({ leftId, rightId }) => {
      const node = index.get(leftId)
      const target = index.get(rightId)
      if (!node || !target) return
      const pairKey = `${leftId}-${rightId}`
      const nodeBox = getBox(node)
      const targetBox = getBox(target)
      const nodeIsLeft = nodeBox.cx < targetBox.cx
      const from = {
        x: nodeIsLeft ? nodeBox.right : nodeBox.left,
        y: nodeBox.bottom,
      }
      const to = {
        x: nodeIsLeft ? targetBox.left : targetBox.right,
        y: targetBox.bottom,
      }
      segments.push({
        id: `spouse-${pairKey}`,
        relationKey: 'spouse',
        from,
        to,
      })
      coupleHubs.set(pairKey, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 })
    })

    displayNodes.forEach((node) => {
      const resolved = resolveRelation(node)
      if (!resolved.relatedToId || resolved.relationKey === 'spouse') return
      if (
        !parentRelationKeys.has(resolved.relationKey) &&
        !childRelationKeys.has(resolved.relationKey)
      ) {
        return
      }
      const target = index.get(resolved.relatedToId)
      if (!target) return

      const isParent = parentRelationKeys.has(resolved.relationKey)
      const isChild = childRelationKeys.has(resolved.relationKey)
      const parentNode = isParent ? node : isChild ? target : null
      const childNode = isParent ? target : isChild ? node : null

      if (!parentNode || !childNode) return

      const parentBox = getBox(parentNode)
      const childBox = getBox(childNode)
      const coParents = childParents.get(childNode.id)
      let hub = { x: parentBox.cx, y: parentBox.bottom }
      let groupKey = `parent-${parentNode.id}`

      if (coParents && coParents.size > 1) {
        for (const otherParentId of coParents.values()) {
          if (otherParentId === parentNode.id) continue
          const pairKey = [parentNode.id, otherParentId].sort().join('-')
          const coupleHub = coupleHubs.get(pairKey)
          if (!coupleHub) continue
          hub = coupleHub
          groupKey = `couple-${pairKey}`
          break
        }
      }

      if (groupKey.startsWith('parent-')) {
        const partners = coupleMap.get(parentNode.id)
        if (partners) {
          let bestHub: { x: number; y: number } | null = null
          let bestKey: string | null = null
          let bestDistance = Number.POSITIVE_INFINITY
          for (const partnerId of partners.values()) {
            const partner = index.get(partnerId)
            if (!partner) continue
            const coupleKey = [parentNode.id, partner.id].sort().join('-')
            const coupleHub = coupleHubs.get(coupleKey)
            if (!coupleHub) continue
            const distance = Math.abs(coupleHub.x - childBox.cx)
            if (distance < bestDistance) {
              bestDistance = distance
              bestHub = coupleHub
              bestKey = coupleKey
            }
          }
          if (bestHub && bestKey) {
            hub = bestHub
            groupKey = `couple-${bestKey}`
          }
        }
      }

      const relationKey = resolved.relationKey
      const group = childGroups.get(groupKey) ?? {
        hub,
        trunkKey: relationKey,
        children: new Map(),
        parentBox: groupKey.startsWith('couple-') ? undefined : parentBox,
      }
      group.hub = hub
      if (!group.trunkKey) group.trunkKey = relationKey
      if (!group.parentBox && !groupKey.startsWith('couple-')) {
        group.parentBox = parentBox
      }
      group.children.set(childNode.id, { box: childBox, relationKey })
      childGroups.set(groupKey, group)
    })

    childGroups.forEach((group, groupKey) => {
      const children = Array.from(group.children.entries())
      if (children.length === 0) return
      const averageChildX =
        children.reduce((sum, [, child]) => sum + child.box.cx, 0) / children.length
      const averageChildY =
        children.reduce((sum, [, child]) => sum + child.box.cy, 0) / children.length
      let hub = group.hub
      if (group.parentBox) {
        const leftDistance = Math.abs(averageChildX - group.parentBox.left)
        const rightDistance = Math.abs(averageChildX - group.parentBox.right)
        hub = {
          x: leftDistance <= rightDistance ? group.parentBox.left : group.parentBox.right,
          y: group.parentBox.bottom,
        }
      }

      const childrenBelow = hub.y <= averageChildY
      const anchorYs = children.map(([, child]) =>
        childrenBelow ? child.box.top : child.box.bottom,
      )
      const branchOffset = 16
      const branchY = childrenBelow
        ? Math.min(...anchorYs) - branchOffset
        : Math.max(...anchorYs) + branchOffset

      const childAnchors = children.map(([childId, child]) => {
        const anchorY = childrenBelow ? child.box.top : child.box.bottom
        const anchorX = hub.x <= child.box.cx ? child.box.left : child.box.right
        return { childId, anchorX, anchorY, relationKey: child.relationKey }
      })

      const anchorXs = childAnchors.map((anchor) => anchor.anchorX)
      const lineStart = Math.min(...anchorXs)
      const lineEnd = Math.max(...anchorXs)
      const lineCenter = (lineStart + lineEnd) / 2
      const trunkX = lineCenter

      if (Math.abs(trunkX - hub.x) > 0.5) {
        segments.push({
          id: `bridge-${groupKey}`,
          relationKey: group.trunkKey,
          from: { x: hub.x, y: hub.y },
          to: { x: trunkX, y: hub.y },
        })
      }

      segments.push({
        id: `trunk-${groupKey}`,
        relationKey: group.trunkKey,
        from: { x: trunkX, y: hub.y },
        to: { x: trunkX, y: branchY },
      })

      segments.push({
        id: `children-line-${groupKey}`,
        relationKey: group.trunkKey,
        from: { x: lineStart, y: branchY },
        to: { x: lineEnd, y: branchY },
      })

      childAnchors.forEach((anchor) => {
        segments.push({
          id: `drop-${groupKey}-${anchor.childId}`,
          relationKey: anchor.relationKey,
          from: { x: anchor.anchorX, y: branchY },
          to: { x: anchor.anchorX, y: anchor.anchorY },
        })
      })
    })

    return segments
  }, [displayNodes, layoutMode, spouseRelations])

  const minimapData = useMemo(() => {
    if (!showMinimap || displayNodes.length === 0) return null
    if (viewportSize.width === 0 || viewportSize.height === 0) return null
    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY

    displayNodes.forEach((node) => {
      minX = Math.min(minX, node.x)
      minY = Math.min(minY, node.y)
      maxX = Math.max(maxX, node.x + nodeCardSize.width)
      maxY = Math.max(maxY, node.y + nodeCardSize.height)
    })

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null
    const worldPadding = 120
    minX -= worldPadding
    minY -= worldPadding
    maxX += worldPadding
    maxY += worldPadding

    const worldWidth = Math.max(maxX - minX, nodeCardSize.width)
    const worldHeight = Math.max(maxY - minY, nodeCardSize.height)
    const innerWidth = minimapSize.width - minimapSize.padding * 2
    const innerHeight = minimapSize.height - minimapSize.padding * 2
    const miniScale = Math.min(innerWidth / worldWidth, innerHeight / worldHeight)
    const offsetX = minimapSize.padding + (innerWidth - worldWidth * miniScale) / 2
    const offsetY = minimapSize.padding + (innerHeight - worldHeight * miniScale) / 2

    const minimapNodes = displayNodes.map((node) => ({
      id: node.id,
      x: offsetX + (node.x - minX) * miniScale,
      y: offsetY + (node.y - minY) * miniScale,
      width: nodeCardSize.width * miniScale,
      height: nodeCardSize.height * miniScale,
      isRoot: node.id === rootId,
    }))

    const viewportWorldX = -pan.x / scale
    const viewportWorldY = -pan.y / scale
    const viewportWorldWidth = viewportSize.width / scale
    const viewportWorldHeight = viewportSize.height / scale

    const viewportX = offsetX + (viewportWorldX - minX) * miniScale
    const viewportY = offsetY + (viewportWorldY - minY) * miniScale
    const viewportWidth = viewportWorldWidth * miniScale
    const viewportHeight = viewportWorldHeight * miniScale

    return {
      nodes: minimapNodes,
      viewport: {
        x: viewportX,
        y: viewportY,
        width: viewportWidth,
        height: viewportHeight,
      },
      world: { minX, minY, maxX, maxY },
      scale: miniScale,
      offset: { x: offsetX, y: offsetY },
    }
  }, [displayNodes, pan.x, pan.y, rootId, scale, showMinimap, viewportSize.height, viewportSize.width])

  const getRelationLabel = useCallback(
    (key: string) => {
      if (key === 'root') return 'Root'
      return relationLabels[key] ?? relationLabelByKey[key] ?? 'Relation'
    },
    [relationLabels],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault()
        if (event.shiftKey) {
          redo()
        } else {
          undo()
        }
      }
      if (event.key === 'y' || event.key === 'Y') {
        event.preventDefault()
        redo()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [redo, undo])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return

    const onWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null
      const isUiTarget =
        target?.closest('.floating-panel') ||
        target?.closest('.canvas-toolbar') ||
        target?.closest('.minimap')
      if (isUiTarget && !(event.ctrlKey || event.metaKey)) {
        return
      }
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) {
        const rect = viewport.getBoundingClientRect()
        const pivot = {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        }
        zoomAt(-event.deltaY * 0.002, pivot)
        return
      }
      const current = panRef.current
      setPan({ x: current.x - event.deltaX, y: current.y - event.deltaY })
    }

    viewport.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      viewport.removeEventListener('wheel', onWheel as EventListener)
    }
  }, [zoomAt])

  const getCanvasPoint = useCallback((event: { clientX: number; clientY: number }) => {
    const viewport = viewportRef.current
    if (!viewport) return { x: 0, y: 0 }
    const rect = viewport.getBoundingClientRect()
    const x = (event.clientX - rect.left - panRef.current.x) / scaleRef.current
    const y = (event.clientY - rect.top - panRef.current.y) / scaleRef.current
    return { x, y }
  }, [])

  const snapValue = useCallback((value: number) => {
    return Math.round(value / gridSize) * gridSize
  }, [])

  const updateMinimapPan = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!minimapData) return
      const rect = event.currentTarget.getBoundingClientRect()
      const localX = event.clientX - rect.left
      const localY = event.clientY - rect.top
      const worldX =
        (localX - minimapData.offset.x) / minimapData.scale + minimapData.world.minX
      const worldY =
        (localY - minimapData.offset.y) / minimapData.scale + minimapData.world.minY
      const clampedX = clamp(worldX, minimapData.world.minX, minimapData.world.maxX)
      const clampedY = clamp(worldY, minimapData.world.minY, minimapData.world.maxY)
      const currentScale = scaleRef.current
      setPan({
        x: viewportSize.width / 2 - clampedX * currentScale,
        y: viewportSize.height / 2 - clampedY * currentScale,
      })
    },
    [clamp, minimapData, viewportSize.height, viewportSize.width],
  )

  const persistNodePosition = useCallback(
    async (nodeId: string) => {
      if (!user || !treeId) return
      const node = nodesRef.current.find((item) => item.id === nodeId)
      if (!node) return
      const { error } = await invokeFunction('people', {
        method: 'PATCH',
        body: {
          id: node.id,
          metadata: {
            x: node.x,
            y: node.y,
            root: node.id === rootIdRef.current,
          },
        },
      })
      if (error) {
        setSyncError(error)
      }
    },
    [treeId, user],
  )

  const handleMinimapPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.stopPropagation()
      if (!minimapData) return
      minimapDragRef.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
      updateMinimapPan(event)
    },
    [minimapData, updateMinimapPan],
  )

  const handleMinimapPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!minimapDragRef.current) return
      event.stopPropagation()
      updateMinimapPan(event)
    },
    [updateMinimapPan],
  )

  const handleMinimapPointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!minimapDragRef.current) return
    event.stopPropagation()
    minimapDragRef.current = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }, [])

  const handleCanvasPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    setSelectedId(null)
    setIsPanning(true)
    panStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      originX: panRef.current.x,
      originY: panRef.current.y,
    }
  }

  const handleCanvasPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      const { id, offsetX, offsetY } = dragRef.current
      const point = getCanvasPoint(event)
      let nextX = point.x - offsetX
      let nextY = point.y - offsetY
      if (layoutMode === 'free' && snapToGrid) {
        nextX = snapValue(nextX)
        nextY = snapValue(nextY)
      }
      dragMovedRef.current = true
      setNodes((prev) =>
        prev.map((node) =>
          node.id === id ? { ...node, x: nextX, y: nextY } : node,
        ),
      )
      return
    }

    if (panStartRef.current) {
      const dx = event.clientX - panStartRef.current.x
      const dy = event.clientY - panStartRef.current.y
      setPan({
        x: panStartRef.current.originX + dx,
        y: panStartRef.current.originY + dy,
      })
    }
  }

  const handleCanvasPointerUp = () => {
    if (dragRef.current) {
      const nodeId = dragRef.current.id
      dragRef.current = null
      if (dragMovedRef.current) {
        pushHistory(dragStartSnapshotRef.current)
      }
      dragStartSnapshotRef.current = null
      dragMovedRef.current = false
      persistNodePosition(nodeId)
    }
    if (panStartRef.current) {
      panStartRef.current = null
    }
    setIsPanning(false)
  }

  const handleNodePointerDown = (event: ReactPointerEvent<HTMLDivElement>, nodeId: string) => {
    event.stopPropagation()
    setSelectedId(nodeId)
    if (layoutMode === 'family' && nodeId !== rootIdRef.current) return
    const node = displayNodesRef.current.find((item) => item.id === nodeId)
    if (!node) return
    dragStartSnapshotRef.current = buildSnapshot()
    dragMovedRef.current = false
    const point = getCanvasPoint(event)
    dragRef.current = { id: nodeId, offsetX: point.x - node.x, offsetY: point.y - node.y }
  }

  const handleAddPerson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = newName.trim()
    if (!trimmedName) return

    const targetId = newRelatedToId ?? rootIdRef.current ?? nodesRef.current[0]?.id ?? null
    const anchorNodes = layoutMode === 'family' ? displayNodesRef.current : nodesRef.current
    const anchorNode = anchorNodes.find((node) => node.id === targetId)
    const siblingCount = nodesRef.current.filter(
      (node) => node.relatedToId === targetId && node.relationKey === newRelationKey,
    ).length
    const offset = getRelationOffset(newRelationKey, siblingCount, siblingCount + 1)
    const nextPosition = anchorNode
      ? { x: anchorNode.x + offset.x, y: anchorNode.y + offset.y }
      : { x: 200, y: 200 }

    if (!user || !treeId) {
      const localId = `local-${crypto.randomUUID()}`
      const node: CanvasNode = {
        id: localId,
        name: trimmedName,
        relationKey: newRelationKey,
        relatedToId: targetId ?? undefined,
        dob: newDob || undefined,
        avatar: newAvatar || undefined,
        x: nextPosition.x,
        y: nextPosition.y,
      }
      markHistory()
      setNodes((prev) => [...prev, node])
      if (newRelationKey === 'spouse' && targetId) {
        addSpouseRelation(localId, targetId)
      }
      setSelectedId(node.id)
      setNewName('')
      setNewDob('')
      setNewAvatar('')
      return
    }

    const birthDate = newDob ? normalizeBirthDate(newDob) : null
    const { data: person, error } = await invokeFunction<PersonRecord>('people', {
      method: 'POST',
      body: {
        tree_id: treeId,
        display_name: trimmedName,
        birth_date: birthDate,
        avatar_url: newAvatar || null,
        metadata: { x: nextPosition.x, y: nextPosition.y },
      },
    })
    if (error || !person) {
      setSyncError(error ?? 'Unable to add person.')
      return
    }

    let shouldAddSpouseRelation = false
    if (targetId && newRelationKey) {
      const { error: relationError } = await invokeFunction('relationships', {
        method: 'POST',
        body: {
          tree_id: treeId,
          person_id: person.id,
          related_person_id: targetId,
          type_key: newRelationKey,
        },
      })
      if (relationError) {
        setSyncError(relationError)
      } else if (newRelationKey === 'spouse') {
        shouldAddSpouseRelation = true
      }
    }

    const personMeta = (person.metadata ?? {}) as { x?: number; y?: number }
    const nextNode: CanvasNode = {
      id: person.id,
      name: person.display_name,
      relationKey: newRelationKey,
      relatedToId: targetId ?? undefined,
      dob: person.birth_date ?? undefined,
      avatar: person.avatar_url ?? undefined,
      x: personMeta.x ?? nextPosition.x,
      y: personMeta.y ?? nextPosition.y,
    }
    markHistory()
    setNodes((prev) => [...prev, nextNode])
    if (shouldAddSpouseRelation && targetId) {
      addSpouseRelation(person.id, targetId)
    }
    setSelectedId(nextNode.id)
    setNewName('')
    setNewDob('')
    setNewAvatar('')
    setSyncError(null)
  }

  const handleSaveSelected = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedNode) return
    const trimmedName = editName.trim()
    if (!trimmedName) return

    const isRoot = selectedNode.id === rootIdRef.current
    const updatedNode: CanvasNode = {
      ...selectedNode,
      name: trimmedName,
      dob: editDob || undefined,
      avatar: editAvatar || undefined,
      relationKey: isRoot ? 'root' : editRelationKey,
      relatedToId: isRoot ? undefined : editRelatedToId ?? undefined,
    }

    markHistory()
    setNodes((prev) => prev.map((node) => (node.id === updatedNode.id ? updatedNode : node)))

    if (!user || !treeId) return

    const birthDate = editDob ? normalizeBirthDate(editDob) : null
    const { error } = await invokeFunction('people', {
      method: 'PATCH',
      body: {
        id: updatedNode.id,
        display_name: trimmedName,
        birth_date: birthDate,
        avatar_url: editAvatar || null,
        metadata: {
          x: updatedNode.x,
          y: updatedNode.y,
          root: updatedNode.id === rootIdRef.current,
        },
      },
    })

    if (error) {
      setSyncError(error)
      return
    }

    if (!isRoot) {
      const { error: deleteError } = await invokeFunction('relationships', {
        method: 'DELETE',
        params: { tree_id: treeId, person_id: updatedNode.id, exclude_type_key: 'spouse' },
      })
      if (deleteError) {
        setSyncError(deleteError)
        return
      }
      if (updatedNode.relatedToId) {
        const isSpouseRelation = updatedNode.relationKey === 'spouse'
        const pairKey = [updatedNode.id, updatedNode.relatedToId].sort().join('-')
        const hasSpousePair =
          isSpouseRelation &&
          spouseRelationsRef.current.some(
            (relation) =>
              [relation.person_id, relation.related_person_id].sort().join('-') === pairKey,
          )

        if (!isSpouseRelation || !hasSpousePair) {
          const { error: relationError } = await invokeFunction('relationships', {
            method: 'POST',
            body: {
              tree_id: treeId,
              person_id: updatedNode.id,
              related_person_id: updatedNode.relatedToId,
              type_key: updatedNode.relationKey,
            },
          })
          if (relationError) {
            setSyncError(relationError)
            return
          }
          if (isSpouseRelation) {
            addSpouseRelation(updatedNode.id, updatedNode.relatedToId)
          }
        }
      }
    }

    setSyncError(null)
  }

  const handleLinkExisting = useCallback(
    async (targetId: string) => {
      const anchorId = selectedId
      if (!anchorId || targetId === anchorId || targetId === rootId) return

      setLinkQuery('')

      if (linkRelationKey === 'spouse') {
        if (!user || !treeId) {
          markHistory()
          addSpouseRelation(targetId, anchorId)
          return
        }
        const pairKey = [targetId, anchorId].sort().join('-')
        const hasSpousePair = spouseRelationsRef.current.some(
          (relation) =>
            [relation.person_id, relation.related_person_id].sort().join('-') === pairKey,
        )
        if (hasSpousePair) return
        const { error } = await invokeFunction('relationships', {
          method: 'POST',
          body: {
            tree_id: treeId,
            person_id: targetId,
            related_person_id: anchorId,
            type_key: 'spouse',
          },
        })
        if (error) {
          setSyncError(error)
          return
        }
        markHistory()
        addSpouseRelation(targetId, anchorId)
        setSyncError(null)
        return
      }

      markHistory()
      setNodes((prev) =>
        prev.map((node) =>
          node.id === targetId
            ? { ...node, relationKey: linkRelationKey, relatedToId: anchorId }
            : node,
        ),
      )

      if (!user || !treeId) return
      const { error: deleteError } = await invokeFunction('relationships', {
        method: 'DELETE',
        params: { tree_id: treeId, person_id: targetId, exclude_type_key: 'spouse' },
      })
      if (deleteError) {
        setSyncError(deleteError)
        return
      }
      const { error } = await invokeFunction('relationships', {
        method: 'POST',
        body: {
          tree_id: treeId,
          person_id: targetId,
          related_person_id: anchorId,
          type_key: linkRelationKey,
        },
      })
      if (error) {
        setSyncError(error)
        return
      }
      setSyncError(null)
    },
    [addSpouseRelation, linkRelationKey, markHistory, rootId, selectedId, treeId, user],
  )

  const handleLinkCreateNew = useCallback(async () => {
    const trimmedName = linkQuery.trim()
    if (!trimmedName || !selectedId) return

    const anchorId = selectedId
    const anchorNodes = layoutMode === 'family' ? displayNodesRef.current : nodesRef.current
    const anchorNode = anchorNodes.find((node) => node.id === anchorId)
    const siblingCount = nodesRef.current.filter(
      (node) => node.relatedToId === anchorId && node.relationKey === linkRelationKey,
    ).length
    const offset = getRelationOffset(linkRelationKey, siblingCount, siblingCount + 1)
    const nextPosition = anchorNode
      ? { x: anchorNode.x + offset.x, y: anchorNode.y + offset.y }
      : { x: 200, y: 200 }

    if (!user || !treeId) {
      const localId = `local-${crypto.randomUUID()}`
      const node: CanvasNode = {
        id: localId,
        name: trimmedName,
        relationKey: linkRelationKey,
        relatedToId: anchorId,
        x: nextPosition.x,
        y: nextPosition.y,
      }
      markHistory()
      setNodes((prev) => [...prev, node])
      if (linkRelationKey === 'spouse') {
        addSpouseRelation(localId, anchorId)
      }
      setLinkQuery('')
      return
    }

    const { data: person, error } = await invokeFunction<PersonRecord>('people', {
      method: 'POST',
      body: {
        tree_id: treeId,
        display_name: trimmedName,
        metadata: { x: nextPosition.x, y: nextPosition.y },
      },
    })

    if (error || !person) {
      setSyncError(error ?? 'Unable to add person.')
      return
    }

    const { error: relationError } = await invokeFunction('relationships', {
      method: 'POST',
      body: {
        tree_id: treeId,
        person_id: person.id,
        related_person_id: anchorId,
        type_key: linkRelationKey,
      },
    })
    const shouldAddSpouseRelation = !relationError && linkRelationKey === 'spouse'
    if (relationError) {
      setSyncError(relationError)
    }

    const personMeta = (person.metadata ?? {}) as { x?: number; y?: number }
    const nextNode: CanvasNode = {
      id: person.id,
      name: person.display_name,
      relationKey: linkRelationKey,
      relatedToId: anchorId,
      dob: person.birth_date ?? undefined,
      avatar: person.avatar_url ?? undefined,
      x: personMeta.x ?? nextPosition.x,
      y: personMeta.y ?? nextPosition.y,
    }
    markHistory()
    setNodes((prev) => [...prev, nextNode])
    if (shouldAddSpouseRelation) {
      addSpouseRelation(person.id, anchorId)
    }
    setLinkQuery('')
    setSyncError(null)
  }, [addSpouseRelation, linkQuery, linkRelationKey, layoutMode, markHistory, selectedId, treeId, user])

  const handleRemoveSelected = async () => {
    if (!selectedNode || selectedNode.id === rootIdRef.current) return
    const removedId = selectedNode.id
    markHistory()
    setNodes((prev) => prev.filter((node) => node.id !== removedId))
    removeSpouseRelations(removedId)
    setSelectedId(rootIdRef.current ?? null)

    if (!user || !treeId) return
    const { error } = await invokeFunction('people', {
      method: 'DELETE',
      params: { id: removedId },
    })
    if (error) {
      setSyncError(error)
    }
  }

  const handleSchemeChange = async (nextId: string) => {
    setSchemeId(nextId)
    if (!user || !treeId) return
    const { error } = await invokeFunction('trees', {
      method: 'PATCH',
      body: { id: treeId, scheme_id: nextId },
    })
    if (error) {
      setSyncError(error)
    }
  }

  const canSync = Boolean(user && treeId)

  return (
    <div className="page workspace-only">
      <WorkspaceTopbar />
      <div className="workspace-shell">
        <div
          ref={viewportRef}
          className={`canvas-viewport ${isPanning ? 'panning' : ''}`}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerUp}
        >
          <div className="canvas-toolbar" onPointerDown={(event) => event.stopPropagation()}>
            <button className="toolbar-btn square" type="button" onClick={() => zoomAt(-0.1)}>
              -
            </button>
            <span className="toolbar-label">{Math.round(scale * 100)}%</span>
            <button className="toolbar-btn square" type="button" onClick={() => zoomAt(0.1)}>
              +
            </button>
            <button className="toolbar-btn" type="button" onClick={() => centerOnNode()}>
              Center
            </button>
            <button
              className="toolbar-btn"
              type="button"
              onClick={() => {
                setScale(1)
                setPan({ x: 0, y: 0 })
              }}
            >
              Reset
            </button>
            <button
              className="toolbar-btn"
              type="button"
              onClick={undo}
              disabled={historyPast.length === 0}
            >
              Undo
            </button>
            <button
              className="toolbar-btn"
              type="button"
              onClick={redo}
              disabled={historyFuture.length === 0}
            >
              Redo
            </button>
            <button
              className={`toolbar-btn ${snapToGrid ? 'active' : ''}`}
              type="button"
              onClick={() => setSnapToGrid((prev) => !prev)}
            >
              Snap
            </button>
            <button
              className={`toolbar-btn ${showMinimap ? 'active' : ''}`}
              type="button"
              onClick={() => setShowMinimap((prev) => !prev)}
            >
              Minimap
            </button>
            <button
              className="toolbar-btn"
              type="button"
              onClick={() => setLayoutMode(layoutMode === 'family' ? 'free' : 'family')}
            >
              Layout: {layoutMode === 'family' ? 'Family' : 'Free'}
            </button>
          </div>

          <div className="floating-panel add-panel" onPointerDown={(event) => event.stopPropagation()}>
            <div className="panel-title">Add person</div>
            <div className="panel-subtitle">Drop new relatives and connect them to the tree.</div>
            <form className="auth-form compact" onSubmit={handleAddPerson}>
              <label>
                Relation labels
                <select
                  value={schemeId ?? ''}
                  onChange={(event) => handleSchemeChange(event.target.value)}
                >
                  {schemes.length === 0 && <option value="">Loading schemes...</option>}
                  {schemes.map((scheme) => (
                    <option key={scheme.id} value={scheme.id}>
                      {scheme.name} ({scheme.locale})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Full name
                <input
                  type="text"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Enter full name"
                />
              </label>
              <label>
                Relation type
                <select
                  value={newRelationKey}
                  onChange={(event) => setNewRelationKey(event.target.value)}
                >
                  {relationOptionsForSelect.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Related to
                <select
                  value={newRelatedToId ?? ''}
                  onChange={(event) => setNewRelatedToId(event.target.value || null)}
                >
                  <option value="">Not linked</option>
                  {nodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Date of birth
                <input
                  type="text"
                  value={newDob}
                  onChange={(event) => setNewDob(event.target.value)}
                  placeholder="YYYY-MM-DD"
                />
              </label>
              <label>
                Avatar URL
                <input
                  type="url"
                  value={newAvatar}
                  onChange={(event) => setNewAvatar(event.target.value)}
                  placeholder="https://..."
                />
              </label>
              <button className="btn primary full" type="submit">
                Add person
              </button>
            </form>
            <p className="panel-note">
              {canSync ? 'Saving changes to Supabase.' : 'Guest mode: sign in to sync your tree.'}
            </p>
          </div>

          {selectedNode && (
            <div className="floating-panel edit-panel" onPointerDown={(event) => event.stopPropagation()}>
              <div className="panel-title">Person details</div>
              <div className="panel-subtitle">Edit profile details and relationship labels.</div>
              <form className="auth-form compact" onSubmit={handleSaveSelected}>
                <label>
                  Full name
                  <input
                    type="text"
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                  />
                </label>
                {selectedNode.id !== rootId && (
                  <>
                    <label>
                      Relation type
                      <select
                        value={editRelationKey}
                        onChange={(event) => setEditRelationKey(event.target.value)}
                      >
                        {relationOptionsForSelect.map((option) => (
                          <option key={option.key} value={option.key}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Related to
                      <select
                        value={editRelatedToId ?? ''}
                        onChange={(event) => setEditRelatedToId(event.target.value || null)}
                      >
                        <option value="">Not linked</option>
                        {relatedOptions.map((node) => (
                          <option key={node.id} value={node.id}>
                            {node.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <label>
                  Date of birth
                  <input
                    type="text"
                    value={editDob}
                    onChange={(event) => setEditDob(event.target.value)}
                    placeholder="YYYY-MM-DD"
                  />
                </label>
                <label>
                  Avatar URL
                  <input
                    type="url"
                    value={editAvatar}
                    onChange={(event) => setEditAvatar(event.target.value)}
                    placeholder="https://..."
                  />
                </label>
                <div className="panel-actions">
                  <button className="btn primary" type="submit">
                    Save changes
                  </button>
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={handleRemoveSelected}
                    disabled={selectedNode.id === rootId}
                  >
                    Remove
                  </button>
                </div>
              </form>
              {selectedNode.id === rootId && (
                <p className="panel-note">The root person cannot be removed.</p>
              )}
              <div className="link-section">
                <div className="panel-title">Link another person</div>
                <div className="panel-subtitle">
                  Define the other person's relation to {selectedNode.name}.
                </div>
                <div className="auth-form compact">
                  <label>
                    Relation type
                    <select
                      value={linkRelationKey}
                      onChange={(event) => setLinkRelationKey(event.target.value)}
                    >
                      {relationOptionsForSelect.map((option) => (
                        <option key={option.key} value={option.key}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Search existing person
                    <input
                      type="text"
                      value={linkQuery}
                      onChange={(event) => setLinkQuery(event.target.value)}
                      placeholder="Type a name"
                    />
                  </label>
                </div>
                <div className="link-results">
                  {linkQuery.trim() ? (
                    linkResults.length ? (
                      linkResults.map((person) => (
                        <button
                          key={person.id}
                          className="link-result"
                          type="button"
                          onClick={() => handleLinkExisting(person.id)}
                        >
                          <span>{person.name}</span>
                          <span className="pill">Link</span>
                        </button>
                      ))
                    ) : (
                      <p className="panel-note">No matches found.</p>
                    )
                  ) : (
                    <p className="panel-note">Start typing to search existing people.</p>
                  )}
                </div>
                {linkQuery.trim() && linkResults.length === 0 && (
                  <button className="btn outline full" type="button" onClick={handleLinkCreateNew}>
                    Create "{linkQuery.trim()}" and link
                  </button>
                )}
              </div>
            </div>
          )}

          {syncError && <div className="sync-status">Cloud sync paused: {syncError}</div>}

          <div
            className="canvas-layer"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}
          >
            {layoutMode === 'free' && snapToGrid && (
              <div
                className="canvas-grid"
                style={{ backgroundSize: `${gridSize}px ${gridSize}px` }}
                aria-hidden="true"
              />
            )}
            <svg className="connection-layer" aria-hidden="true">
              {connections.map((edge) => (
                <line
                  key={edge.id}
                  className={`connection-line relation-${edge.relationKey}`}
                  x1={edge.from.x}
                  y1={edge.from.y}
                  x2={edge.to.x}
                  y2={edge.to.y}
                />
              ))}
            </svg>
            {displayNodes.map((node) => {
              const derivedKey = derivedRelationKeys.get(node.id) ?? node.relationKey
              const relationLabel = getRelationLabel(derivedKey)
              const relatedName = node.relatedToId
                ? displayNodes.find((item) => item.id === node.relatedToId)?.name
                : null
              const displayName = node.name || 'Unnamed'
              const isLocked = layoutMode === 'family' && node.id !== rootId
              return (
                <div
                  key={node.id}
                  className={`canvas-node ${selectedId === node.id ? 'active' : ''} ${isLocked ? 'locked' : ''}`}
                  style={{ left: node.x, top: node.y }}
                  onPointerDown={(event) => handleNodePointerDown(event, node.id)}
                >
                  <div className="node-header">
                    <div
                      className="node-avatar"
                      style={node.avatar ? { backgroundImage: `url(${node.avatar})` } : undefined}
                    >
                      {!node.avatar && getInitials(displayName)}
                    </div>
                    <div>
                      <div className="node-name">{displayName}</div>
                      <div className="node-relation">
                        {relationLabel}
                        {relatedName ? ` - ${relatedName}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="node-meta">
                    {node.dob && <span className="pill">{formatDate(node.dob)}</span>}
                    {derivedKey !== 'root' && (
                      <span className="pill solid">{relationLabel}</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {showMinimap && minimapData && (
            <div
              className="minimap"
              onPointerDown={handleMinimapPointerDown}
              onPointerMove={handleMinimapPointerMove}
              onPointerUp={handleMinimapPointerUp}
              onPointerLeave={handleMinimapPointerUp}
            >
              <div className="minimap-title">Overview</div>
              <svg
                className="minimap-canvas"
                width={minimapSize.width}
                height={minimapSize.height}
                aria-hidden="true"
              >
                {minimapData.nodes.map((node) => (
                  <rect
                    key={node.id}
                    className={`minimap-node ${node.isRoot ? 'root' : ''}`}
                    x={node.x}
                    y={node.y}
                    width={node.width}
                    height={node.height}
                    rx="2"
                  />
                ))}
                <rect
                  className="minimap-viewport"
                  x={minimapData.viewport.x}
                  y={minimapData.viewport.y}
                  width={minimapData.viewport.width}
                  height={minimapData.viewport.height}
                  rx="3"
                />
              </svg>
            </div>
          )}

          <div className="canvas-legend">
            {viewModes.map((mode) => (
              <span key={mode} className="pill">
                {mode}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/workspace" element={<Workspace />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}









