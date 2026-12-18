import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Anvil,
  Banknote,
  BriefcaseBusiness,
  Building2,
  ChevronRight,
  CircleUserRound,
  Clock3,
  Factory,
  Flag,
  Gavel,
  Gem,
  Landmark,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  MessageCircle,
  Newspaper,
  Package,
  Pickaxe,
  RefreshCcw,
  ScrollText,
  ShieldCheck,
  ShoppingBasket,
  Sprout,
  Store,
  Trees,
  Vote,
  WalletCards,
  Wheat,
  X,
} from "lucide-react";
import { requireSupabase } from "./supabase";
import type {
  Business,
  Candidate,
  InventoryItem,
  MarketOrder,
  PersonalContext,
  PlayerState,
  PoliticalParty,
  Proposal,
  PublicCitizen,
  PublicStatement,
  SocietyState,
  WorldBusiness,
  WorldState,
} from "./types";

type Page =
  | "overview"
  | "society"
  | "world"
  | "employment"
  | "businesses"
  | "marketplace"
  | "government"
  | "news"
  | "account";
const navItems: Array<{ page: Page; label: string; icon: typeof Map }> = [
  { page: "overview", label: "Home", icon: LayoutDashboard },
  { page: "world", label: "World", icon: Map },
  { page: "society", label: "Society", icon: CircleUserRound },
  { page: "employment", label: "Work", icon: BriefcaseBusiness },
  { page: "businesses", label: "Enterprises", icon: Building2 },
  { page: "marketplace", label: "Market", icon: Store },
  { page: "government", label: "Politics", icon: Landmark },
  { page: "news", label: "Stories", icon: Newspaper },
];
const money = (cents: number) =>
  `${(cents / 100).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SC`;
const dateTime = (value: string | null) =>
  value
    ? `${new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(value))} UTC`
    : "Not yet";
const titleCase = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const resourceIcon = {
  food: Wheat,
  wood: Trees,
  stone: Gem,
  iron: Anvil,
} as const;

function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`panel ${className}`}>{children}</section>;
}
function Header({
  eyebrow,
  title,
  detail,
  aside,
}: {
  eyebrow: string;
  title: string;
  detail: string;
  aside?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{detail}</p>
      </div>
      {aside}
    </header>
  );
}

export function MultiplayerApp({ onOpenDemo }: { onOpenDemo: () => void }) {
  const client = requireSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [world, setWorld] = useState<WorldState | null>(null);
  const [society, setSociety] = useState<SocietyState | null>(null);
  const [personalContext, setPersonalContext] =
    useState<PersonalContext | null>(null);
  const [activitySince] = useState(
    () =>
      window.localStorage.getItem("sovereign:last-seen") ??
      new Date(Date.now() - 7 * 86_400_000).toISOString(),
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState<Page>("overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [notice, setNotice] = useState<{
    message: string;
    error: boolean;
  } | null>(null);

  const refresh = useCallback(async () => {
    if (!session) {
      setPlayer(null);
      setWorld(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const [
      { data: playerData, error: playerError },
      { data: worldData, error: worldError },
      { data: societyData, error: societyError },
      { data: contextData, error: contextError },
    ] = await Promise.all([
      client.rpc("get_player_state"),
      client.rpc("get_world_state"),
      client.rpc("get_society_state"),
      client.rpc("get_personal_context", { p_since: activitySince }),
    ]);
    if (playerError) {
      setNotice({ message: playerError.message, error: true });
      setLoading(false);
      return;
    }
    const nextPlayer = playerData as PlayerState | null;
    setPlayer(nextPlayer);
    if (nextPlayer && !worldError) setWorld(worldData as WorldState);
    if (nextPlayer && worldError)
      setNotice({ message: worldError.message, error: true });
    if (nextPlayer && !societyError) setSociety(societyData as SocietyState);
    if (nextPlayer && societyError)
      setNotice({ message: societyError.message, error: true });
    if (nextPlayer && !contextError) {
      setPersonalContext(contextData as PersonalContext);
      window.localStorage.setItem(
        "sovereign:last-seen",
        new Date().toISOString(),
      );
    }
    if (nextPlayer && contextError)
      setNotice({ message: contextError.message, error: true });
    setLoading(false);
  }, [activitySince, client, session]);

  useEffect(() => {
    void client.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setPlayer(null);
      setWorld(null);
      setSociety(null);
      setPersonalContext(null);
    });
    return () => data.subscription.unsubscribe();
  }, [client]);
  useEffect(() => {
    if (authReady) void refresh();
  }, [authReady, refresh]);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(id);
  }, [notice]);

  const action = async (
    name: string,
    args: Record<string, unknown>,
    success: string,
  ) => {
    setBusy(true);
    const { error } = await client.rpc(name, args);
    if (error) setNotice({ message: error.message, error: true });
    else {
      setNotice({ message: success, error: false });
      await refresh();
    }
    setBusy(false);
    return !error;
  };
  const actionKey = () => crypto.randomUUID();

  if (!authReady || (loading && session && !player)) return <LoadingScreen />;
  if (!session) return <AuthScreen onOpenDemo={onOpenDemo} />;
  if (!player)
    return (
      <OnboardingScreen
        email={session.user.email ?? ""}
        busy={busy}
        onSubmit={(username) =>
          action(
            "onboard_citizen",
            { p_username: username, p_idempotency_key: actionKey() },
            "Your citizenship has been ratified.",
          )
        }
        onLogout={() => client.auth.signOut()}
      />
    );
  if (!world)
    return <LoadingScreen message="Opening the shared national record…" />;

  const initials = player.citizen.username.slice(0, 2).toUpperCase();
  const renderPage = () => {
    const shared = {
      player,
      world,
      society,
      personalContext,
      busy,
      action,
      actionKey,
    };
    switch (page) {
      case "overview":
        return <Overview {...shared} navigate={setPage} refresh={refresh} />;
      case "society":
        return society ? (
          <Society
            player={player}
            world={world}
            society={society}
            personalContext={personalContext}
            busy={busy}
            action={action}
            actionKey={actionKey}
          />
        ) : (
          <LoadingScreen message="Opening the citizen directory…" />
        );
      case "marketplace":
        return <Marketplace {...shared} />;
      case "businesses":
        return <Businesses {...shared} />;
      case "employment":
        return <Employment {...shared} />;
      case "government":
        return <Government {...shared} />;
      case "world":
        return <World {...shared} />;
      case "news":
        return <News world={world} />;
      case "account":
        return (
          <Account
            player={player}
            email={session.user.email ?? ""}
            onLogout={() => client.auth.signOut()}
          />
        );
    }
  };

  return (
    <div className="game-shell multiplayer-shell">
      <header className="topbar">
        <div className="brand-mark">
          <div className="crest">
            <Landmark size={18} />
          </div>
          <div>
            <strong>SOVEREIGN</strong>
            <span>PERSISTENT SOCIETY</span>
          </div>
        </div>
        <div className="world-status">
          <i className="status-pulse" />
          <strong>LIVE MULTIPLAYER</strong>
          <i className="top-separator" />
          {player.world.name}
          <span className="top-clock">
            {dateTime(player.world.simulation_time)}
          </span>
        </div>
        <div className="top-actions">
          <button
            className="mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMobileNav(true)}
          >
            <Menu />
          </button>
          <div className="treasury-chip">
            <WalletCards size={17} />
            <span>Citizen balance</span>
            <strong>{money(player.account.balance_cents)}</strong>
          </div>
          <button
            className="avatar"
            aria-label="Open account"
            onClick={() => setPage("account")}
          >
            {initials}
          </button>
        </div>
      </header>
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <button
          className="close-mobile"
          aria-label="Close navigation"
          onClick={() => setMobileNav(false)}
        >
          <X />
        </button>
        <div className="nation-block">
          <div className="flag">
            <span />
            <span />
            <span />
          </div>
          <div>
            <small>FOUNDING NATION</small>
            <strong>{player.nation.name}</strong>
            <span>
              {world.citizen_count} human citizen
              {world.citizen_count === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <nav>
          <span className="nav-label">NATIONAL SYSTEMS</span>
          {navItems.map((item) => (
            <button
              key={item.page}
              className={page === item.page ? "active" : ""}
              onClick={() => {
                setPage(item.page);
                setMobileNav(false);
              }}
            >
              <item.icon size={16} />
              {item.label}
            </button>
          ))}
        </nav>
        <button
          className="citizen-card"
          onClick={() => {
            setPage("account");
            setMobileNav(false);
          }}
        >
          <span className="avatar small">{initials}</span>
          <span>
            <strong>{player.citizen.username}</strong>
            <span>{player.citizen.title}</span>
          </span>
          <ChevronRight size={15} />
        </button>
        <div className="live-badge">
          <ShieldCheck size={14} />
          <div>
            <strong>SERVER AUTHORITATIVE</strong>
            <span>Supabase · shared world</span>
          </div>
        </div>
        <button className="demo-link" onClick={onOpenDemo}>
          Open isolated local demo
        </button>
      </aside>
      <main className="content">{renderPage()}</main>
      {notice && (
        <div
          role="status"
          className={`toast ${notice.error ? "toast-error" : ""}`}
        >
          {notice.message}
        </div>
      )}
    </div>
  );
}

type PageProps = {
  player: PlayerState;
  world: WorldState;
  society?: SocietyState | null;
  personalContext?: PersonalContext | null;
  busy: boolean;
  action: (
    name: string,
    args: Record<string, unknown>,
    success: string,
  ) => Promise<boolean>;
  actionKey: () => string;
};

function LoadingScreen({
  message = "Contacting the founding nation…",
}: {
  message?: string;
}) {
  return (
    <main className="connection-gate">
      <div className="loading-seal">
        <RefreshCcw className="spin" />
        <strong>{message}</strong>
        <span>Authoritative records remain on the server.</span>
      </div>
    </main>
  );
}

function AuthScreen({ onOpenDemo }: { onOpenDemo: () => void }) {
  const client = requireSupabase();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));
    const password = String(data.get("password"));
    const result = register
      ? await client.auth.signUp({ email, password })
      : await client.auth.signInWithPassword({ email, password });
    if (result.error) setMessage({ text: result.error.message, error: true });
    else if (register && !result.data.session)
      setMessage({
        text: "Registration accepted. Check your email to confirm this account, then return to sign in.",
        error: false,
      });
    setBusy(false);
  };
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <div className="brand-mark auth-brand">
          <div className="crest">
            <Landmark size={18} />
          </div>
          <div>
            <strong>SOVEREIGN</strong>
            <span>PERSISTENT SOCIETY</span>
          </div>
        </div>
        <div>
          <p className="eyebrow">A SHARED, LIVING NATION</p>
          <h1>Build wealth. Employ citizens. Shape the republic.</h1>
          <p>
            Every Crown, resource, business, ballot, and law belongs to the same
            persistent world. Your actions meet real players through a
            server-authoritative economy.
          </p>
          <ol>
            <li>
              <strong>Claim citizenship</strong>
              <span>
                Choose a unique public identity and receive a one-time founding
                grant.
              </span>
            </li>
            <li>
              <strong>Enter the economy</strong>
              <span>Work, produce, trade, and establish an enterprise.</span>
            </li>
            <li>
              <strong>Share power</strong>
              <span>
                Campaign, vote, and govern within constitutional limits.
              </span>
            </li>
          </ol>
        </div>
        <small>
          All multiplayer activity is real player or explicitly labelled system
          activity.
        </small>
      </section>
      <section className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit}>
          <p className="eyebrow">
            {register ? "NEW CITIZEN ACCOUNT" : "RETURNING CITIZEN"}
          </p>
          <h2>
            {register ? "Request citizenship" : "Enter the national record"}
          </h2>
          <p>
            {register
              ? "Create a secure account. Your public citizen identity comes next."
              : "Resume your persistent citizen, assets, and obligations."}
          </p>
          <label>
            Email address
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              minLength={8}
              required
            />
          </label>
          {message && (
            <div className={`form-message ${message.error ? "error" : ""}`}>
              {message.text}
            </div>
          )}
          <button className="button button-gold" disabled={busy}>
            {busy
              ? "Consulting the record…"
              : register
                ? "Create account"
                : "Sign in"}
          </button>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setRegister(!register);
              setMessage(null);
            }}
          >
            {register
              ? "Already registered? Sign in"
              : "Need an account? Register"}
          </button>
          <div className="auth-divider">
            <span>DEVELOPMENT</span>
          </div>
          <button
            type="button"
            className="button button-ghost"
            onClick={onOpenDemo}
          >
            Open isolated local demo
          </button>
        </form>
      </section>
    </main>
  );
}

function OnboardingScreen({
  email,
  busy,
  onSubmit,
  onLogout,
}: {
  email: string;
  busy: boolean;
  onSubmit: (username: string) => Promise<boolean>;
  onLogout: () => void;
}) {
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("username"));
    await onSubmit(value);
  };
  return (
    <main className="connection-gate onboarding">
      <form className="gate-card" onSubmit={submit}>
        <div className="crest">
          <ScrollText size={18} />
        </div>
        <p className="eyebrow">FOUNDING REGISTER</p>
        <h1>Name your citizen.</h1>
        <p>
          This unique name is public on orders, businesses, campaigns, and
          national events. The founding grant is issued exactly once to your
          authenticated account.
        </p>
        <label>
          Citizen name
          <input
            name="username"
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9_]+"
            placeholder="e.g. Ada_Stone"
            required
            autoFocus
          />
        </label>
        <div className="grant-summary">
          <span>FOUNDING GRANT</span>
          <strong>15,000.00 SC</strong>
          <small>
            Plus starter food, wood, stone, and iron from the founding reserve.
          </small>
        </div>
        <button className="button button-gold" disabled={busy}>
          {busy ? "Ratifying…" : "Ratify citizenship"}
        </button>
        <button type="button" className="text-link" onClick={onLogout}>
          Sign out {email}
        </button>
      </form>
    </main>
  );
}

function Overview({
  player,
  world,
  personalContext,
  navigate,
  refresh,
  busy,
  action,
  actionKey,
}: PageProps & {
  navigate: (page: Page) => void;
  refresh: () => Promise<void>;
}) {
  const food = player.inventory.find((item) => item.code === "food");
  const wood = player.inventory.find((item) => item.code === "wood");
  const latest = world.events[0];
  const activityPage = (target: string): Page =>
    ["employment", "government", "marketplace", "businesses", "society", "news"].includes(target)
      ? (target as Page)
      : "news";
  return (
    <div className="page-stack home-page">
      <section className="home-hero">
        <div className="home-copy">
          <span className="story-kicker">{player.citizen.title}</span>
          <h1>
            Welcome home,
            <br />
            <em className={player.citizen.username.length > 14 ? "long-name" : undefined}>
              {player.citizen.username}.
            </em>
          </h1>
          <p>Citizen of {player.nation.name}</p>
        </div>
        <div
          className="aster-scene"
          role="img"
          aria-label="Illustrated view of the capital of Aster"
        >
          <div className="sun" />
          <div className="hill hill-back" />
          <div className="hill hill-front" />
          <div className="civic-building">
            <i />
            <span />
            <b />
          </div>
          <div className="house house-one" />
          <div className="house house-two" />
          <div className="house house-three" />
          <div className="river" />
        </div>
        <div className="season-stamp">
          <span>{player.world.name}</span>
          <small>Live shared world</small>
        </div>
        <div className="resource-ribbon">
          <button onClick={() => navigate("account")}>
            <WalletCards />
            <strong>{money(player.account.balance_cents)}</strong>
            <span>Your purse</span>
          </button>
          <button onClick={() => navigate("marketplace")}>
            <Wheat />
            <strong>{food?.quantity ?? 0}</strong>
            <span>Food</span>
          </button>
          <button onClick={() => navigate("marketplace")}>
            <Trees />
            <strong>{wood?.quantity ?? 0}</strong>
            <span>Timber</span>
          </button>
          <button onClick={() => navigate("account")}>
            <ShieldCheck />
            <strong>{player.citizen.reputation}</strong>
            <span>Standing</span>
          </button>
        </div>
      </section>
      <section className="story-event">
        <div className="story-portrait">
          <Landmark />
          <span>The people's assembly</span>
        </div>
        <div className="story-body">
          <span className="story-kicker">
            {latest?.category ?? "National life"}
          </span>
          <h2>
            {latest?.headline ?? "The founding nation awaits its first chapter"}
          </h2>
          <p>
            {latest?.body ??
              "Meet your neighbours, enter the economy, and help decide what Aster becomes."}
          </p>
          <div>
            <button
              className="button button-gold"
              onClick={() => navigate("government")}
            >
              <Vote size={18} /> Join the debate
            </button>
            <button
              className="button button-ghost"
              onClick={() => navigate("news")}
            >
              <ScrollText size={18} /> Read the story
            </button>
          </div>
        </div>
      </section>
      {personalContext && personalContext.items.length > 0 && (
        <section className="away-summary">
          <div className="playful-title">
            <span>While you were away</span>
            <small>Consequential activity since {dateTime(personalContext.since)}</small>
          </div>
          <div className="activity-strip">
            {personalContext.items.slice(0, 6).map((item) => (
              <button key={item.id} onClick={() => navigate(activityPage(item.target))}>
                <span className={`activity-mark priority-${item.priority}`} />
                <span>
                  <strong>{item.headline}</strong>
                  <small>{item.body}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="daily-actions">
        <div className="playful-title">
          <span>What will you do today?</span>
          <small>Your choices meet real players in this shared nation.</small>
        </div>
        <div className="quest-grid">
          <button
            className="quest quest-work"
            disabled={busy}
            onClick={() =>
              player.employment
                ? void action(
                    "work_shift",
                    { p_idempotency_key: actionKey() },
                    "Shift completed. Net wages and tax were settled.",
                  )
                : navigate("employment")
            }
          >
            <span>
              <Pickaxe />
            </span>
            <strong>
              {player.employment ? "Work your shift" : "Find a livelihood"}
            </strong>
            <small>
              {player.employment?.business_name ?? "Genuine vacancies await"}
            </small>
            <ChevronRight />
          </button>
          <button
            className="quest quest-business"
            onClick={() => navigate("businesses")}
          >
            <span>
              <Store />
            </span>
            <strong>
              {player.businesses.length
                ? "Run your enterprise"
                : "Start a business"}
            </strong>
            <small>
              {player.businesses.length
                ? `${player.businesses.length} enterprise${player.businesses.length === 1 ? "" : "s"}`
                : "Build, hire and grow"}
            </small>
            <ChevronRight />
          </button>
          <button
            className="quest quest-market"
            onClick={() => navigate("marketplace")}
          >
            <span>
              <ShoppingBasket />
            </span>
            <strong>Visit the market</strong>
            <small>
              {world.market_orders.length} live order
              {world.market_orders.length === 1 ? "" : "s"}
            </small>
            <ChevronRight />
          </button>
          <button
            className="quest quest-politics"
            onClick={() => navigate("government")}
          >
            <span>
              <Landmark />
            </span>
            <strong>Shape the republic</strong>
            <small>
              {world.election
                ? `${world.election.candidates.length} candidates`
                : "Review national policy"}
            </small>
            <ChevronRight />
          </button>
        </div>
      </section>
      <details className="deep-dive">
        <summary>
          Open your detailed record{" "}
          <span>Ledger, inventory and server activity</span>
        </summary>
        <div className="overview-grid">
          <Panel>
            <div className="section-title">
              <div>
                <p>YOUR RECENT STORY</p>
                <h2>Currency movements</h2>
              </div>
              <span className="trust-label">
                <ShieldCheck size={13} /> Server balanced
              </span>
            </div>
            <Ledger player={player} />
          </Panel>
          <Panel className="news-panel">
            <div className="section-title">
              <div>
                <p>PUBLIC RECORD</p>
                <h2>Latest events</h2>
              </div>
              <button className="text-link" onClick={() => navigate("news")}>
                All stories
              </button>
            </div>
            {latest ? (
              <article className="headline-feature">
                <span>{latest.category}</span>
                <h3>{latest.headline}</h3>
                <p>{latest.body}</p>
                <small>{dateTime(latest.created_at)}</small>
              </article>
            ) : (
              <Empty text="The public record is quiet." />
            )}
          </Panel>
          <button
            className="button button-ghost"
            onClick={() => void refresh()}
          >
            <RefreshCcw size={14} /> Refresh server record
          </button>
        </div>
      </details>
    </div>
  );
}

function MultiplayerLegacyOverview({
  player,
  world,
  navigate,
  refresh,
}: PageProps & {
  navigate: (page: Page) => void;
  refresh: () => Promise<void>;
}) {
  const food = player.inventory.find((item) => item.code === "food");
  return (
    <div className="page-stack">
      <Header
        eyebrow="NATIONAL OVERVIEW"
        title={`Welcome, ${player.citizen.username}.`}
        detail="This is the live record of your place in Aster's shared economy."
        aside={
          <button
            className="button button-ghost"
            onClick={() => void refresh()}
          >
            <RefreshCcw size={14} /> Refresh record
          </button>
        }
      />
      <div className="metrics-grid">
        <Metric
          icon={WalletCards}
          label="Citizen balance"
          value={money(player.account.balance_cents)}
          detail="Server-held account"
        />
        <Metric
          icon={Package}
          label="Food reserves"
          value={`${food?.quantity ?? 0} units`}
          detail={`${food?.reserved_quantity ?? 0} reserved`}
        />
        <Metric
          icon={BriefcaseBusiness}
          label="Employment"
          value={player.employment?.business_name ?? "Unemployed"}
          detail={
            player.employment
              ? `${money(player.employment.wage_cents)} per shift`
              : "Vacancies are available"
          }
        />
        <Metric
          icon={Building2}
          label="Enterprises"
          value={String(player.businesses.length)}
          detail={`${player.orders.filter((order) => order.status === "open").length} open orders`}
        />
      </div>
      <div className="overview-grid">
        <Panel>
          <div className="section-title">
            <div>
              <p>NEXT MOVES</p>
              <h2>Meaningful actions</h2>
            </div>
          </div>
          <div className="action-list">
            <ActionRow
              icon={ShoppingBasket}
              title="Trade real goods"
              detail={`${world.market_orders.length} open orders from players and the founding reserve`}
              onClick={() => navigate("marketplace")}
            />
            <ActionRow
              icon={Factory}
              title="Establish an enterprise"
              detail="Secure a plot, production account, and public ownership record"
              onClick={() => navigate("businesses")}
            />
            <ActionRow
              icon={Vote}
              title="Participate in government"
              detail={
                world.election
                  ? `${world.election.candidates.length} candidates in the current election`
                  : "Review policies and constitutional authority"
              }
              onClick={() => navigate("government")}
            />
          </div>
        </Panel>
        <Panel className="news-panel">
          <div className="section-title">
            <div>
              <p>PUBLIC RECORD</p>
              <h2>Latest national event</h2>
            </div>
            <button className="text-link" onClick={() => navigate("news")}>
              All news
            </button>
          </div>
          {world.events[0] ? (
            <article className="headline-feature">
              <span>{world.events[0].category}</span>
              <h3>{world.events[0].headline}</h3>
              <p>{world.events[0].body}</p>
              <small>{dateTime(world.events[0].created_at)}</small>
            </article>
          ) : (
            <Empty text="The public record is quiet." />
          )}
        </Panel>
      </div>
      <Panel>
        <div className="section-title">
          <div>
            <p>ACCOUNT LEDGER</p>
            <h2>Recent currency movements</h2>
          </div>
          <span className="trust-label">
            <ShieldCheck size={13} /> Balanced server ledger
          </span>
        </div>
        <Ledger player={player} />
      </Panel>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Map;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <Panel className="metric">
      <div className="metric-icon">
        <Icon />
      </div>
      <div className="metric-body">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </Panel>
  );
}
function ActionRow({
  icon: Icon,
  title,
  detail,
  onClick,
}: {
  icon: typeof Map;
  title: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button className="action-row" onClick={onClick}>
      <span>
        <Icon />
      </span>
      <div>
        <strong>{title}</strong>
        <p>{detail}</p>
      </div>
      <ChevronRight size={16} />
    </button>
  );
}
function Empty({ text }: { text: string }) {
  return <div className="empty-state">{text}</div>;
}

function Marketplace({ player, world, personalContext, busy, action, actionKey }: PageProps) {
  const [selected, setSelected] = useState<MarketOrder | null>(
    world.market_orders[0] ?? null,
  );
  const buy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const quantity = Number(new FormData(event.currentTarget).get("quantity"));
    await action(
      "buy_market_order",
      {
        p_order_id: selected.id,
        p_quantity: quantity,
        p_idempotency_key: actionKey(),
      },
      `Purchased ${quantity} ${selected.resource_name}.`,
    );
  };
  const list = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await action(
      "place_sell_order",
      {
        p_resource_code: String(data.get("resource")),
        p_quantity: Number(data.get("quantity")),
        p_unit_price_cents: Number(data.get("price")),
        p_business_id: null,
        p_idempotency_key: actionKey(),
      },
      "Your goods are now reserved on the national order book.",
    );
  };
  const inventoryAvailable = (code: string) =>
    player.inventory.find((entry) => entry.code === code)?.quantity ?? 0;
  const foodSubsidy = personalContext?.programs;
  return (
    <div className="page-stack">
      <Header
        eyebrow="NATIONAL EXCHANGE"
        title="Marketplace"
        detail="Orders contain real reserved inventory. Settlement, tax, and ownership transfer occur in one database transaction."
        aside={
          <div className="market-balance">
            <span>AVAILABLE BALANCE</span>
            <strong>{money(player.account.balance_cents)}</strong>
          </div>
        }
      />
      <div className="market-layout">
        <Panel className="order-book">
          <div className="section-title">
            <div>
              <p>SELL ORDERS</p>
              <h2>National order book</h2>
            </div>
            <span className="trust-label">
              {world.market_orders.length} open
            </span>
          </div>
          <div className="order-list">
            {world.market_orders.map((order) => (
              <button
                key={order.id}
                className={selected?.id === order.id ? "selected" : ""}
                onClick={() => setSelected(order)}
              >
                <span
                  className={`commodity-icon commodity-${order.resource_code}`}
                >
                  {resourceIcon[
                    order.resource_code as keyof typeof resourceIcon
                  ] ? (
                    (() => {
                      const Icon =
                        resourceIcon[
                          order.resource_code as keyof typeof resourceIcon
                        ];
                      return <Icon size={18} />;
                    })()
                  ) : (
                    <Package size={18} />
                  )}
                </span>
                <span>
                  <strong>{order.resource_name}</strong>
                  <small>
                    {order.seller_name}{" "}
                    {order.system_operated && <em>SYSTEM RESERVE</em>}
                  </small>
                </span>
                <span>
                  <strong>{money(order.unit_price_cents)}</strong>
                  <small>{order.remaining_quantity} available</small>
                </span>
              </button>
            ))}
          </div>
        </Panel>
        <Panel className="trade-ticket">
          <div className="section-title">
            <div>
              <p>IMMEDIATE SETTLEMENT</p>
              <h2>Purchase order</h2>
            </div>
          </div>
          {selected ? (
            <form onSubmit={buy}>
              <div className="ticket-quote">
                <span>{selected.resource_name}</span>
                <strong>{money(selected.unit_price_cents)}</strong>
                <small>per whole unit · seller: {selected.seller_name}</small>
              </div>
              <label>
                Quantity
                <input
                  name="quantity"
                  type="number"
                  min="1"
                  max={selected.remaining_quantity}
                  defaultValue="1"
                  required
                />
              </label>
              <div className="tax-note">
                Market tax: {(world.government.market_tax_bps / 100).toFixed(2)}
                %.
                {selected.resource_code === "food" && foodSubsidy?.food_subsidy_effective_at && foodSubsidy.food_subsidy_bps > 0
                  ? ` Treasury subsidy: ${(foodSubsidy.food_subsidy_bps / 100).toFixed(2)}% on eligible units (${foodSubsidy.food_subsidized_units_today}/${foodSubsidy.food_subsidy_daily_unit_limit} used today). Your final debit is calculated by the server.`
                  : " Included in the listed gross price; transferred to the treasury."}
              </div>
              <button className="button button-gold" disabled={busy}>
                Purchase from this order
              </button>
            </form>
          ) : (
            <Empty text="No sell orders are open." />
          )}
        </Panel>
      </div>
      <Panel className="listing-panel">
        <div className="section-title">
          <div>
            <p>YOUR INVENTORY</p>
            <h2>List citizen-owned goods</h2>
          </div>
        </div>
        <form className="inline-form" onSubmit={list}>
          <label>
            Resource
            <select name="resource" required>
              {player.inventory.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name} · {inventoryAvailable(item.code)} available
                </option>
              ))}
            </select>
          </label>
          <label>
            Quantity
            <input
              name="quantity"
              type="number"
              min="1"
              defaultValue="1"
              required
            />
          </label>
          <label>
            Unit price (cents)
            <input
              name="price"
              type="number"
              min="1"
              defaultValue="200"
              required
            />
          </label>
          <button className="button button-gold" disabled={busy}>
            List goods
          </button>
        </form>
      </Panel>
      <Panel>
        <div className="section-title">
          <div>
            <p>YOUR ORDERS</p>
            <h2>Listings and reservation state</h2>
          </div>
        </div>
        <div className="compact-list">
          {player.orders.length ? (
            player.orders.map((order) => (
              <div key={order.id}>
                <span>
                  <strong>Order #{order.id}</strong>
                  <small>
                    {order.remaining_quantity} remaining ·{" "}
                    {money(order.unit_price_cents)} each ·{" "}
                    {titleCase(order.status)}
                  </small>
                </span>
                {order.status === "open" && (
                  <button
                    className="button button-ghost"
                    disabled={busy}
                    onClick={() =>
                      void action(
                        "cancel_market_order",
                        {
                          p_order_id: order.id,
                          p_idempotency_key: actionKey(),
                        },
                        "Order cancelled and unsold goods released.",
                      )
                    }
                  >
                    Cancel
                  </button>
                )}
              </div>
            ))
          ) : (
            <Empty text="You have not placed any orders." />
          )}
        </div>
      </Panel>
      <Panel>
        <div className="section-title">
          <div>
            <p>SETTLED TRADES</p>
            <h2>Recent public price history</h2>
          </div>
        </div>
        <div className="ledger-list">
          {world.recent_trades.length ? (
            world.recent_trades.map((trade) => (
              <div key={trade.id}>
                <span>
                  <strong>
                    {trade.quantity} {trade.resource_code}
                  </strong>
                  <small>{dateTime(trade.created_at)}</small>
                </span>
                <span>
                  <strong>{money(trade.gross_cents)}</strong>
                  <small>{money(trade.tax_cents)} tax{trade.subsidy_cents ? ` · ${money(trade.subsidy_cents)} treasury subsidy` : ""}</small>
                </span>
              </div>
            ))
          ) : (
            <Empty text="No player trade has settled yet." />
          )}
        </div>
      </Panel>
    </div>
  );
}

function Businesses({ player, world, busy, action, actionKey }: PageProps) {
  const register = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await action(
      "register_business",
      {
        p_name: String(data.get("name")),
        p_business_type: String(data.get("type")),
        p_plot_id: null,
        p_idempotency_key: actionKey(),
      },
      "Enterprise registered with an operating account and plot.",
    );
  };
  return (
    <div className="page-stack">
      <Header
        eyebrow="ENTERPRISE REGISTRY"
        title="Businesses"
        detail="Player-owned production is funded from business accounts and settled by authoritative recipes."
        aside={
          <div className="header-stat">
            <span>REGISTRATION COST</span>
            <strong>{money(1_200_000)}</strong>
            <small>Includes {money(350_000)} operating cash</small>
          </div>
        }
      />
      <Panel className="business-form">
        <form onSubmit={register}>
          <div>
            <span className="eyebrow">FOUND AN ENTERPRISE</span>
            <h2>Create a public company</h2>
            <p>
              The registry assigns the least expensive available plot. All fees
              flow to the treasury; opening cash is explicitly transferred to
              the business account.
            </p>
          </div>
          <label>
            Business name
            <input name="name" minLength={3} maxLength={80} required />
          </label>
          <label>
            Industry
            <select name="type">
              <option value="farm">Farm</option>
              <option value="timber">Timber company</option>
              <option value="quarry">Quarry</option>
              <option value="ironworks">Ironworks</option>
            </select>
          </label>
          <button className="button button-gold" disabled={busy}>
            Register enterprise
          </button>
        </form>
      </Panel>
      <Panel>
        <div className="section-title">
          <div>
            <p>YOUR HOLDINGS</p>
            <h2>Controlled enterprises</h2>
          </div>
        </div>
        <div className="owned-grid">
          {player.businesses.length ? (
            player.businesses.map((business) => (
              <BusinessCard
                key={business.id}
                business={business}
                busy={busy}
                onProduce={() =>
                  action(
                    "produce_business",
                    {
                      p_business_id: business.id,
                      p_idempotency_key: actionKey(),
                    },
                    `${business.name} completed a production cycle.`,
                  )
                }
                onList={(resource, quantity, price) =>
                  action(
                    "place_sell_order",
                    {
                      p_resource_code: resource,
                      p_quantity: quantity,
                      p_unit_price_cents: price,
                      p_business_id: business.id,
                      p_idempotency_key: actionKey(),
                    },
                    `${business.name} listed stock on the exchange.`,
                  )
                }
              />
            ))
          ) : (
            <Empty text="You do not control a registered enterprise yet." />
          )}
        </div>
      </Panel>
      <Panel>
        <div className="section-title">
          <div>
            <p>NATIONAL REGISTRY</p>
            <h2>Operating enterprises</h2>
          </div>
        </div>
        <div className="enterprise-grid">
          {world.businesses.map((business) => (
            <article key={business.id}>
              <span className="industry-icon">
                <Factory />
              </span>
              <div>
                <span>
                  {business.is_system_operated
                    ? "SYSTEM OPERATED"
                    : "PLAYER OWNED"}
                </span>
                <h3>{business.name}</h3>
                <p>
                  {business.owner_username ?? "Founding charter"} ·{" "}
                  {titleCase(business.business_type)}
                </p>
              </div>
              <dl>
                <div>
                  <dt>Workers</dt>
                  <dd>
                    {business.employee_count}/{business.job_slots}
                  </dd>
                </div>
                <div>
                  <dt>Wage</dt>
                  <dd>{money(business.wage_cents)}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function BusinessCard({
  business,
  busy,
  onProduce,
  onList,
}: {
  business: Business;
  busy: boolean;
  onProduce: () => Promise<boolean>;
  onList: (
    resource: string,
    quantity: number,
    price: number,
  ) => Promise<boolean>;
}) {
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await onList(
      String(data.get("resource")),
      Number(data.get("quantity")),
      Number(data.get("price")),
    );
  };
  const available = business.inventory.filter((item) => item.quantity > 0);
  return (
    <article className="owned-business">
      <div className="business-banner">
        <Factory />
        <span>{titleCase(business.status)}</span>
      </div>
      <h3>{business.name}</h3>
      <p>
        {titleCase(business.business_type)} · Plot {business.plot_id}
      </p>
      <dl>
        <div>
          <dt>Operating cash</dt>
          <dd>{money(business.account.balance_cents)}</dd>
        </div>
        <div>
          <dt>Wage</dt>
          <dd>{money(business.wage_cents)}</dd>
        </div>
        <div>
          <dt>Last production</dt>
          <dd>{dateTime(business.last_produced_at)}</dd>
        </div>
      </dl>
      <button
        className="button button-gold"
        disabled={busy}
        onClick={() => void onProduce()}
      >
        <Pickaxe size={14} /> Produce now
      </button>
      <form className="mini-listing" onSubmit={submit}>
        <strong>List business stock</strong>
        <select name="resource" required>
          {available.map((item) => (
            <option key={item.code} value={item.code}>
              {item.name} · {item.quantity}
            </option>
          ))}
        </select>
        <div>
          <input
            aria-label="Business listing quantity"
            name="quantity"
            type="number"
            min="1"
            defaultValue="1"
            required
          />
          <input
            aria-label="Business unit price cents"
            name="price"
            type="number"
            min="1"
            defaultValue="200"
            required
          />
        </div>
        <button
          className="button button-ghost"
          disabled={busy || available.length === 0}
        >
          List stock
        </button>
      </form>
    </article>
  );
}

function Employment({ player, world, busy, action, actionKey }: PageProps) {
  const jobs = world.businesses.filter(
    (business) =>
      business.status === "active" &&
      business.employee_count < business.job_slots,
  );
  return (
    <div className="page-stack">
      <Header
        eyebrow="LABOUR EXCHANGE"
        title="Employment"
        detail="One active contract per citizen. Wages are debited from the employer and tax is transferred to the treasury."
        aside={
          <div className="header-stat">
            <span>INCOME TAX</span>
            <strong>
              {(world.government.income_tax_bps / 100).toFixed(2)}%
            </strong>
            <small>Set by enacted policy</small>
          </div>
        }
      />
      {player.employment ? (
        <Panel className="current-job">
          <div className="job-emblem">
            <BriefcaseBusiness />
          </div>
          <div>
            <span className="eyebrow">ACTIVE CONTRACT</span>
            <h2>{player.employment.business_name}</h2>
            <p>Employed since {dateTime(player.employment.started_at)}</p>
          </div>
          <div className="job-pay">
            <span>GROSS SHIFT WAGE</span>
            <strong>{money(player.employment.wage_cents)}</strong>
            <small>employer funded</small>
          </div>
          <div className="button-stack">
            <button
              className="button button-gold"
              disabled={busy}
              onClick={() =>
                void action(
                  "work_shift",
                  { p_idempotency_key: actionKey() },
                  "Shift completed. Net wages and tax were settled.",
                )
              }
            >
              <Clock3 size={14} /> Work shift
            </button>
            <button
              className="button button-ghost"
              disabled={busy}
              onClick={() =>
                void action(
                  "resign_job",
                  { p_idempotency_key: actionKey() },
                  "Employment contract ended.",
                )
              }
            >
              Resign
            </button>
          </div>
        </Panel>
      ) : (
        <Panel className="no-job">
          <BriefcaseBusiness />
          <div>
            <strong>Available for employment</strong>
            <span>
              Accept a genuine vacancy below to participate without owning a
              business.
            </span>
          </div>
        </Panel>
      )}
      <Panel>
        <div className="section-title">
          <div>
            <p>OPEN CONTRACTS</p>
            <h2>Current vacancies</h2>
          </div>
        </div>
        <div className="jobs-table">
          <div className="table-head">
            <span>Enterprise</span>
            <span>Ownership</span>
            <span>Vacancies</span>
            <span>Wage</span>
            <span />
          </div>
          {jobs.map((business) => (
            <JobRow
              key={business.id}
              business={business}
              employed={Boolean(player.employment)}
              busy={busy}
              onTake={() =>
                action(
                  "take_job",
                  {
                    p_business_id: business.id,
                    p_idempotency_key: actionKey(),
                  },
                  `Employment accepted at ${business.name}.`,
                )
              }
            />
          ))}
          {!jobs.length && <Empty text="No vacancies are open right now." />}
        </div>
      </Panel>
    </div>
  );
}
function JobRow({
  business,
  employed,
  busy,
  onTake,
}: {
  business: WorldBusiness;
  employed: boolean;
  busy: boolean;
  onTake: () => Promise<boolean>;
}) {
  return (
    <div className="job-row">
      <span className="company-cell">
        <div>
          <Factory />
        </div>
        <span>
          <strong>{business.name}</strong>
          <small>{titleCase(business.business_type)}</small>
        </span>
      </span>
      <span>
        {business.is_system_operated
          ? "Founding reserve"
          : business.owner_username}
      </span>
      <span>{business.job_slots - business.employee_count}</span>
      <span>{money(business.wage_cents)}</span>
      <button
        className="button button-ghost"
        disabled={busy || employed}
        onClick={() => void onTake()}
      >
        {employed ? "Employed" : "Accept"}
      </button>
    </div>
  );
}

function Society({
  player,
  society,
  personalContext,
  busy,
  action,
  actionKey,
}: PageProps & { society: SocietyState }) {
  const [query, setQuery] = useState("");
  const [selectedCitizen, setSelectedCitizen] = useState<PublicCitizen | null>(
    null,
  );
  const citizens = useMemo(
    () =>
      society.citizens.filter((citizen) =>
        `${citizen.username} ${citizen.title} ${citizen.business?.name ?? ""} ${citizen.party?.name ?? ""}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [query, society.citizens],
  );
  const currentParty = society.parties.find(
    (party) => party.id === society.my_party_id,
  );
  const createParty = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await action(
      "create_party",
      {
        p_name: String(data.get("name")),
        p_description: String(data.get("description")),
        p_manifesto: String(data.get("manifesto")),
        p_colour: String(data.get("colour")),
        p_idempotency_key: actionKey(),
      },
      "Your party and manifesto are now public.",
    );
  };
  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const ok = await action(
      "publish_statement",
      {
        p_type: String(data.get("type")),
        p_body: String(data.get("body")),
        p_proposal_id: null,
        p_idempotency_key: actionKey(),
      },
      "Statement published to the national conversation.",
    );
    if (ok) form.reset();
  };
  return (
    <div className="page-stack society-page">
      <Header
        eyebrow="THE PEOPLE OF ASTER"
        title="A living society"
        detail="Discover citizens, organise political parties, and take part in the public national conversation."
        aside={
          <div className="header-stat">
            <span>ACTIVE CITIZENS</span>
            <strong>{society.citizens.length}</strong>
            <small>real player identities</small>
          </div>
        }
      />
      <div className="society-grid">
        <Panel className="citizen-directory">
          <div className="section-title">
            <div>
              <p>PUBLIC DIRECTORY</p>
              <h2>Find a citizen</h2>
            </div>
          </div>
          <label className="search-field">
            <span>Search citizens, work or parties</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search Aster…"
            />
          </label>
          <div className="citizen-list">
            {citizens.map((citizen) => (
              <button
                key={citizen.id}
                onClick={() => setSelectedCitizen(citizen)}
              >
                <span className="avatar small">
                  {citizen.username.slice(0, 2).toUpperCase()}
                </span>
                <span>
                  <strong>{citizen.username}</strong>
                  <small>
                    {citizen.occupation?.title ?? citizen.title}
                    {citizen.party ? ` · ${citizen.party.name}` : ""}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </Panel>
        <CitizenProfile
          citizen={
            selectedCitizen ??
            society.citizens.find(
              (citizen) => citizen.id === player.citizen.id,
            ) ??
            society.citizens[0]
          }
          ownId={player.citizen.id}
          blockedIds={personalContext?.blocked_citizen_ids ?? []}
          busy={busy}
          action={action}
          actionKey={actionKey}
        />
      </div>
      <Panel>
        <div className="section-title">
          <div>
            <p>PLAYER-CREATED POLITICS</p>
            <h2>Political parties</h2>
          </div>
          {currentParty && (
            <button
              className="button button-ghost"
              disabled={busy}
              onClick={() =>
                void action(
                  "leave_party",
                  { p_idempotency_key: actionKey() },
                  `You left ${currentParty.name}.`,
                )
              }
            >
              Leave {currentParty.name}
            </button>
          )}
        </div>
        <div className="party-grid">
          {society.parties.map((party) => (
            <PartyCard
              key={party.id}
              party={party}
              hasParty={Boolean(society.my_party_id)}
              busy={busy}
              onJoin={() =>
                action(
                  "join_party",
                  { p_party_id: party.id, p_idempotency_key: actionKey() },
                  `You joined ${party.name}.`,
                )
              }
            />
          ))}
        </div>
        {personalContext?.managed_party && (
          <div className="party-roster">
            <div>
              <span className="eyebrow">FOUNDER CONTROLS</span>
              <h3>{personalContext.managed_party.name} roster</h3>
            </div>
            {personalContext.managed_party.members.map((member) => (
              <div key={member.citizen_id}>
                <span>
                  <strong>{member.username}</strong>
                  <small>
                    {titleCase(member.role)} · joined{" "}
                    {dateTime(member.joined_at)}
                  </small>
                </span>
                {member.citizen_id !== player.citizen.id && (
                  <span>
                    <button
                      className="text-link"
                      disabled={busy}
                      onClick={() =>
                        void action(
                          "manage_party_member",
                          {
                            p_citizen_id: member.citizen_id,
                            p_action:
                              member.role === "officer" ? "demote" : "promote",
                            p_idempotency_key: actionKey(),
                          },
                          `${member.username}'s party role was updated.`,
                        )
                      }
                    >
                      {member.role === "officer" ? "Demote" : "Make officer"}
                    </button>
                    <button
                      className="text-link danger-link"
                      disabled={busy}
                      onClick={() =>
                        void action(
                          "manage_party_member",
                          {
                            p_citizen_id: member.citizen_id,
                            p_action: "remove",
                            p_idempotency_key: actionKey(),
                          },
                          `${member.username} was removed from the party.`,
                        )
                      }
                    >
                      Remove
                    </button>
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
        {!society.my_party_id && (
          <form className="party-form" onSubmit={createParty}>
            <div>
              <span className="eyebrow">FOUND A MOVEMENT</span>
              <h3>Write the next political identity</h3>
              <p>
                No ideology is predefined. Your name, colour and manifesto tell
                citizens what you stand for.
              </p>
            </div>
            <label>
              Name
              <input name="name" minLength={3} maxLength={60} required />
            </label>
            <label>
              Colour
              <input
                name="colour"
                type="color"
                defaultValue="#B84B3E"
                required
              />
            </label>
            <label>
              Description
              <input
                name="description"
                minLength={12}
                maxLength={280}
                required
              />
            </label>
            <label className="wide">
              Manifesto
              <textarea
                name="manifesto"
                minLength={20}
                maxLength={2000}
                required
              />
            </label>
            <button className="button button-gold" disabled={busy}>
              <Flag size={14} /> Establish party
            </button>
          </form>
        )}
      </Panel>
      <section className="conversation-layout">
        <form className="statement-composer panel" onSubmit={publish}>
          <span className="eyebrow">PUBLIC ROSTRUM</span>
          <h2>Address the nation</h2>
          <p>
            Statements are public, rate-limited and attributable to your
            citizen.
          </p>
          <label>
            Context
            <select name="type">
              <option value="national">National conversation</option>
              <option value="campaign">Election campaign</option>
              {society.my_party_id && (
                <option value="party">Party statement</option>
              )}
            </select>
          </label>
          <label>
            Statement
            <textarea name="body" minLength={3} maxLength={600} required />
          </label>
          <button className="button button-gold" disabled={busy}>
            <MessageCircle size={14} /> Publish statement
          </button>
        </form>
        <div className="statement-feed">
          {society.statements.length ? (
            society.statements.map((statement) => (
              <StatementCard
                key={statement.id}
                statement={statement}
                ownId={player.citizen.id}
                busy={busy}
                action={action}
                actionKey={actionKey}
              />
            ))
          ) : (
            <Panel>
              <Empty text="No citizen has addressed the nation yet." />
            </Panel>
          )}
        </div>
      </section>
    </div>
  );
}

function CitizenProfile({
  citizen,
  ownId,
  blockedIds,
  busy,
  action,
  actionKey,
}: {
  citizen: PublicCitizen | undefined;
  ownId: number;
  blockedIds: number[];
  busy: boolean;
  action: PageProps["action"];
  actionKey: () => string;
}) {
  if (!citizen)
    return (
      <Panel>
        <Empty text="No public citizen record is available." />
      </Panel>
    );
  const update = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await action(
      "update_public_profile",
      {
        p_biography: String(data.get("biography")),
        p_idempotency_key: actionKey(),
      },
      "Your public biography was updated.",
    );
  };
  const blocked = blockedIds.includes(citizen.id);
  return (
    <Panel className="public-profile">
      <div className="profile-banner">
        <span className="avatar identity-avatar">
          {citizen.username.slice(0, 2).toUpperCase()}
        </span>
        <div>
          <span className="eyebrow">CITIZEN #{citizen.id}</span>
          <h2>{citizen.username}</h2>
          <p>
            {citizen.title} · {citizen.district}
          </p>
        </div>
        {citizen.id !== ownId && (
          <button
            className="button button-ghost profile-block"
            disabled={busy}
            onClick={() =>
              void action(
                "set_citizen_block",
                {
                  p_citizen_id: citizen.id,
                  p_blocked: !blocked,
                  p_idempotency_key: actionKey(),
                },
                blocked
                  ? `${citizen.username} is visible again.`
                  : `${citizen.username} is hidden from your discussion feed.`,
              )
            }
          >
            {blocked ? "Unblock" : "Block"}
          </button>
        )}
      </div>
      <p className="profile-bio">
        {citizen.biography || "This citizen has not written a biography yet."}
      </p>
      <dl>
        <div>
          <dt>Occupation</dt>
          <dd>
            {citizen.occupation
              ? `${citizen.occupation.title} at ${citizen.occupation.business_name}`
              : "Seeking opportunity"}
          </dd>
        </div>
        <div>
          <dt>Enterprise</dt>
          <dd>{citizen.business?.name ?? "None registered"}</dd>
        </div>
        <div>
          <dt>Affiliation</dt>
          <dd>{citizen.party?.name ?? "Independent"}</dd>
        </div>
        <div>
          <dt>Citizen since</dt>
          <dd>{dateTime(citizen.created_at)}</dd>
        </div>
      </dl>
      <div className="achievements">
        <strong>Accomplishments</strong>
        {citizen.achievements.map((achievement) => (
          <span key={`${achievement.title}-${achievement.awarded_at}`}>
            <ShieldCheck size={15} />
            <span>
              <b>{achievement.title}</b>
              <small>{achievement.description}</small>
            </span>
          </span>
        ))}
      </div>
      {citizen.id === ownId && (
        <form className="bio-form" onSubmit={update}>
          <label>
            Optional public biography
            <textarea
              name="biography"
              maxLength={500}
              defaultValue={citizen.biography ?? ""}
            />
          </label>
          <button className="button button-ghost" disabled={busy}>
            Update profile
          </button>
        </form>
      )}
    </Panel>
  );
}

function PartyCard({
  party,
  hasParty,
  busy,
  onJoin,
}: {
  party: PoliticalParty;
  hasParty: boolean;
  busy: boolean;
  onJoin: () => Promise<boolean>;
}) {
  return (
    <article
      className="party-card"
      style={{ "--party-colour": party.colour } as CSSProperties}
    >
      <span className="party-swatch" />
      <div>
        <span className="eyebrow">
          {party.member_count} MEMBER{party.member_count === 1 ? "" : "S"}
        </span>
        <h3>{party.name}</h3>
        <p>{party.description}</p>
        <details>
          <summary>Read manifesto</summary>
          <p>{party.manifesto}</p>
        </details>
        <small>
          Founded by {party.founder_username}
          {party.endorsed_candidate_username
            ? ` · endorses ${party.endorsed_candidate_username}`
            : ""}
        </small>
      </div>
      <button
        className="button button-ghost"
        disabled={busy || hasParty}
        onClick={() => void onJoin()}
      >
        {party.is_member
          ? "Your party"
          : hasParty
            ? "Leave current party first"
            : "Join party"}
      </button>
    </article>
  );
}

function StatementCard({
  statement,
  ownId,
  busy,
  action,
  actionKey,
}: {
  statement: PublicStatement;
  ownId: number;
  busy: boolean;
  action: PageProps["action"];
  actionKey: () => string;
}) {
  const [reportReason, setReportReason] = useState("spam");
  const comment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = String(new FormData(form).get("body"));
    const ok = await action(
      "comment_on_statement",
      {
        p_statement_id: statement.id,
        p_body: body,
        p_idempotency_key: actionKey(),
      },
      "Comment published.",
    );
    if (ok) form.reset();
  };
  return (
    <Panel className="statement-card">
      <header>
        <span className="avatar small">
          {statement.author_username.slice(0, 2).toUpperCase()}
        </span>
        <span>
          <strong>{statement.author_username}</strong>
          <small>
            {statement.party_name ?? "Independent"} ·{" "}
            {titleCase(statement.statement_type)} ·{" "}
            {dateTime(statement.created_at)}
          </small>
        </span>
      </header>
      <p>{statement.body}</p>
      <div className="reaction-row">
        <button
          className={statement.my_reaction === "support" ? "active" : ""}
          disabled={busy}
          onClick={() =>
            void action(
              "react_to_statement",
              {
                p_statement_id: statement.id,
                p_reaction: "support",
                p_idempotency_key: actionKey(),
              },
              "Support recorded.",
            )
          }
        >
          <span>▲</span> Support {statement.support_count}
        </button>
        <button
          className={statement.my_reaction === "oppose" ? "active" : ""}
          disabled={busy}
          onClick={() =>
            void action(
              "react_to_statement",
              {
                p_statement_id: statement.id,
                p_reaction: "oppose",
                p_idempotency_key: actionKey(),
              },
              "Opposition recorded.",
            )
          }
        >
          <span>▼</span> Oppose {statement.oppose_count}
        </button>
        {statement.author_citizen_id === ownId ? (
          <button
            disabled={busy}
            onClick={() =>
              void action(
                "hide_own_content",
                {
                  p_statement_id: statement.id,
                  p_comment_id: null,
                  p_idempotency_key: actionKey(),
                },
                "Statement removed from public view.",
              )
            }
          >
            Remove
          </button>
        ) : (
          <span className="report-control">
            <select
              aria-label="Report reason"
              value={reportReason}
              onChange={(event) => setReportReason(event.target.value)}
            >
              <option value="spam">Spam</option>
              <option value="harassment">Harassment</option>
              <option value="hate">Hate</option>
              <option value="unsafe">Unsafe</option>
              <option value="other">Other</option>
            </select>
            <button
              disabled={busy}
              onClick={() =>
                void action(
                  "report_content",
                  {
                    p_statement_id: statement.id,
                    p_comment_id: null,
                    p_reason: reportReason,
                    p_detail: "Reported from the public feed",
                    p_idempotency_key: actionKey(),
                  },
                  "Report submitted for review.",
                )
              }
            >
              Report
            </button>
          </span>
        )}
      </div>
      {statement.comments.length > 0 && (
        <div className="comment-list">
          {statement.comments.map((item) => (
            <div key={item.id}>
              <strong>{item.author_username}</strong>
              <p>{item.body}</p>
              <small>{dateTime(item.created_at)}</small>
              {item.author_citizen_id === ownId && (
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() =>
                    void action(
                      "hide_own_content",
                      {
                        p_statement_id: null,
                        p_comment_id: item.id,
                        p_idempotency_key: actionKey(),
                      },
                      "Comment removed from public view.",
                    )
                  }
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <form className="comment-form" onSubmit={comment}>
        <input
          name="body"
          minLength={2}
          maxLength={400}
          aria-label={`Comment on ${statement.author_username}'s statement`}
          placeholder="Add to the discussion…"
          required
        />
        <button className="button button-ghost" disabled={busy}>
          Comment
        </button>
      </form>
    </Panel>
  );
}

function Government({
  player,
  world,
  society,
  personalContext,
  busy,
  action,
  actionKey,
}: PageProps) {
  const election = world.election;
  const [policyType, setPolicyType] = useState("market_tax");
  const candidate = election?.candidates.find(
    (item) => item.citizen_id === player.citizen.id,
  );
  const candidacy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!election) return;
    const data = new FormData(event.currentTarget);
    await action(
      "declare_candidacy",
      {
        p_election_id: election.id,
        p_party_name: String(data.get("party")),
        p_statement: String(data.get("statement")),
        p_idempotency_key: actionKey(),
      },
      "Your candidacy is now part of the public record.",
    );
  };
  const proposal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await action(
      "propose_policy",
      {
        p_title: String(data.get("title")),
        p_summary: String(data.get("summary")),
        p_policy_type: String(data.get("type")),
        p_proposed_value: Number(data.get("value")),
        p_idempotency_key: actionKey(),
      },
      "Policy opened for a 24-hour national vote.",
    );
  };
  const isPresident =
    world.government.president_citizen_id === player.citizen.id;
  const programs = personalContext?.programs;
  const managedParty = society?.parties.find((party) => party.can_manage);
  const valueLabel = policyType === "welfare_payment" ? "Daily payment (cents)" : "Basis points";
  const valueMax = policyType === "welfare_payment" ? 100000 : policyType === "market_tax" ? 1000 : 5000;
  return (
    <div className="page-stack">
      <Header
        eyebrow="CIVIC INSTITUTIONS"
        title="Government"
        detail={
          world.government.president_username
            ? `${world.government.president_username} serves under a limited constitutional term.`
            : "The temporary founding charter governs until citizens elect the first president."
        }
        aside={
          <div className="header-stat">
            <span>NATIONAL TREASURY</span>
            <strong>{money(world.government.treasury_balance_cents)}</strong>
            <small>public balance</small>
          </div>
        }
      />
      <div className="policy-stats">
        <Panel>
          <span>MARKET TAX</span>
          <strong>{(world.government.market_tax_bps / 100).toFixed(2)}%</strong>
        </Panel>
        <Panel>
          <span>INCOME TAX</span>
          <strong>{(world.government.income_tax_bps / 100).toFixed(2)}%</strong>
        </Panel>
        <Panel>
          <span>CORPORATE TAX</span>
          <strong>
            {(world.government.corporate_tax_bps / 100).toFixed(2)}%
          </strong>
        </Panel>
        <Panel>
          <span>PRESIDENTIAL TERM</span>
          <strong>{world.government.presidential_term_days} days</strong>
        </Panel>
      </div>
      {programs && (
        <div className="program-grid">
          <Panel className="programme-card">
            <span className="eyebrow">CITIZEN WELFARE</span>
            <h2>{programs.welfare_payment_cents ? money(programs.welfare_payment_cents) : "Not funded"}</h2>
            <p>Once per UTC day when wellbeing is {programs.welfare_eligibility_wellbeing} or lower. Every payment comes from the national treasury.</p>
            <small>{programs.welfare_effective_at ? `Effective ${dateTime(programs.welfare_effective_at)}` : "Requires an enacted policy"}</small>
            <button className="button button-gold" disabled={busy || !programs.welfare_eligible || programs.welfare_claimed_today || !programs.welfare_effective_at || programs.welfare_payment_cents === 0} onClick={() => void action("claim_welfare", { p_idempotency_key: actionKey() }, "Welfare payment transferred from the national treasury.")}>{programs.welfare_claimed_today ? "Paid today" : programs.welfare_eligible ? "Claim today's payment" : "Not currently eligible"}</button>
          </Panel>
          <Panel className="programme-card">
            <span className="eyebrow">ESSENTIAL FOOD SUBSIDY</span>
            <h2>{(programs.food_subsidy_bps / 100).toFixed(2)}%</h2>
            <p>Automatic on up to {programs.food_subsidy_daily_unit_limit} food units per citizen each UTC day, capped at {money(programs.food_subsidy_max_unit_price_cents)} per unit.</p>
            <small>{programs.food_subsidy_effective_at ? `${programs.food_subsidized_units_today}/${programs.food_subsidy_daily_unit_limit} units used today · effective ${dateTime(programs.food_subsidy_effective_at)}` : "Requires an enacted policy"}</small>
          </Panel>
        </div>
      )}
      {election ? (
        <Panel>
          <div className="section-title">
            <div>
              <p>{titleCase(election.status)} ELECTION</p>
              <h2>{election.title}</h2>
            </div>
            <span className="trust-label">
              Closes {dateTime(election.ends_at)}
            </span>
          </div>
          <div className="election-grid">
            <div className="candidate-list">
              {election.candidates.length ? (
                election.candidates.map((item) => (
                  <CandidateCard
                    key={item.id}
                    candidate={item}
                    busy={busy}
                    voted={election.has_voted}
                    onVote={() =>
                      action(
                        "cast_ballot",
                        {
                          p_election_id: election.id,
                          p_candidate_id: item.id,
                          p_idempotency_key: actionKey(),
                        },
                        `Ballot cast for ${item.username}.`,
                      )
                    }
                    endorsedBy={society?.parties.find((party) => party.endorsed_candidate_id === item.id)?.name}
                    onEndorse={managedParty ? () => action("endorse_candidate", { p_candidate_id: item.id, p_idempotency_key: actionKey() }, `${managedParty.name} endorsed ${item.username}.`) : undefined}
                  />
                ))
              ) : (
                <Empty text="No human citizen has declared candidacy yet." />
              )}
            </div>
            {!candidate && (
              <form className="civic-form" onSubmit={candidacy}>
                <p className="eyebrow">DECLARE CANDIDACY</p>
                <h3>Stand for the presidency</h3>
                <label>
                  Party or affiliation
                  <input name="party" minLength={2} maxLength={60} defaultValue={society?.parties.find((party) => party.is_member)?.name ?? "Independent"} required />
                </label>
                <label>
                  Campaign statement
                  <textarea
                    name="statement"
                    minLength={20}
                    maxLength={800}
                    required
                  />
                </label>
                <button className="button button-gold" disabled={busy}>
                  Enter election
                </button>
              </form>
            )}
          </div>
        </Panel>
      ) : (
        <Panel>
          <Empty text="No election window is currently open." />
        </Panel>
      )}
      {isPresident && (
        <Panel className="president-panel">
          <div className="section-title">
            <div>
              <p>PRESIDENTIAL AUTHORITY</p>
              <h2>Introduce a bounded national policy</h2>
            </div>
          </div>
          <form className="inline-form policy-form" onSubmit={proposal}>
            <label>
              Title
              <input name="title" minLength={5} maxLength={100} required />
            </label>
            <label>
              Summary
              <input name="summary" minLength={20} maxLength={1000} required />
            </label>
            <label>
              Policy
              <select
                name="type"
                value={policyType}
                onChange={(event) => setPolicyType(event.target.value)}
              >
                <option value="market_tax">Market tax</option>
                <option value="income_tax">Income tax</option>
                <option value="corporate_tax">Corporate tax</option>
                <option value="welfare_payment">Daily welfare payment</option>
                <option value="food_subsidy">Essential food subsidy</option>
              </select>
            </label>
            <label>
              {valueLabel}
              <input
                name="value"
                type="number"
                min="0"
                max={valueMax}
                required
              />
            </label>
            <button className="button button-gold" disabled={busy}>
              Open 24-hour vote
            </button>
          </form>
        </Panel>
      )}
      <Panel>
        <div className="section-title">
          <div>
            <p>LEGISLATIVE DOCKET</p>
            <h2>Policy proposals</h2>
          </div>
        </div>
        <div className="proposal-list">
          {world.proposals.length ? (
            world.proposals.map((item) => (
              <ProposalCard
                key={item.id}
                proposal={item}
                busy={busy}
                onVote={(support) =>
                  action(
                    "vote_policy",
                    {
                      p_proposal_id: item.id,
                      p_support: support,
                      p_idempotency_key: actionKey(),
                    },
                    `Policy vote recorded: ${support ? "support" : "oppose"}.`,
                  )
                }
              />
            ))
          ) : (
            <Empty text="No policy proposals have been introduced." />
          )}
        </div>
      </Panel>
    </div>
  );
}
function CandidateCard({
  candidate,
  busy,
  voted,
  onVote,
  onEndorse,
  endorsedBy,
}: {
  candidate: Candidate;
  busy: boolean;
  voted: boolean;
  onVote: () => Promise<boolean>;
  onEndorse?: () => Promise<boolean>;
  endorsedBy?: string;
}) {
  return (
    <article className="candidate-card">
      <span className="avatar small">
        {candidate.username.slice(0, 2).toUpperCase()}
      </span>
      <div>
        <span className="eyebrow">{candidate.party_name}</span>
        <h3>{candidate.username}</h3>
        <p>{candidate.statement}</p>
        <small>
          {candidate.votes} public ballot{candidate.votes === 1 ? "" : "s"}
          {endorsedBy ? ` · Endorsed by ${endorsedBy}` : ""}
        </small>
      </div>
      <span className="button-stack">
        <button
          className="button button-ghost"
          disabled={busy || voted}
          onClick={() => void onVote()}
        >
          <Vote size={14} /> {voted ? "Ballot cast" : "Vote"}
        </button>
        {onEndorse && (
          <button
            className="button button-ghost"
            disabled={busy}
            onClick={() => void onEndorse()}
          >
            <Flag size={14} /> Endorse
          </button>
        )}
      </span>
    </article>
  );
}
function ProposalCard({
  proposal,
  busy,
  onVote,
}: {
  proposal: Proposal;
  busy: boolean;
  onVote: (support: boolean) => Promise<boolean>;
}) {
  return (
    <article>
      <div>
        <span className="eyebrow">
          {titleCase(proposal.policy_type)} · {titleCase(proposal.status)}
        </span>
        <h3>{proposal.title}</h3>
        <p>{proposal.summary}</p>
        <small>
          Proposed by {proposal.proposer_username} · closes{" "}
          {dateTime(proposal.closes_at)}
        </small>
      </div>
      <div className="vote-tally">
        <strong>
          {proposal.yes_votes} / {proposal.no_votes}
        </strong>
        <small>support / oppose</small>
        {proposal.status === "voting" && (
          <span>
            <button
              className="button button-gold"
              disabled={busy || proposal.has_voted}
              onClick={() => void onVote(true)}
            >
              {proposal.has_voted ? "Vote recorded" : "Support"}
            </button>
            <button
              className="button button-ghost"
              disabled={busy || proposal.has_voted}
              onClick={() => void onVote(false)}
            >
              Oppose
            </button>
          </span>
        )}
      </div>
    </article>
  );
}

function World({ player, world, busy, action, actionKey }: PageProps) {
  const [selectedId, setSelectedId] = useState(world.plots[0]?.id ?? 0);
  const plot = world.plots.find((item) => item.id === selectedId);
  return (
    <div className="page-stack">
      <Header
        eyebrow="LAND REGISTRY"
        title="The world of Aster"
        detail="Twenty persistent plots form the initial nation. Ownership is unique and transferred transactionally."
        aside={
          <div className="seed-chip">
            <span>WORLD SEED</span>
            <strong>{player.world.seed}</strong>
          </div>
        }
      />
      <div className="world-browser">
        <Panel className="plot-grid">
          {world.plots.map((item) => (
            <button
              key={item.id}
              className={`${selectedId === item.id ? "selected" : ""} ${item.owner_citizen_id ? "owned" : ""} terrain-${item.terrain}`}
              onClick={() => setSelectedId(item.id)}
            >
              <Map size={16} />
              <strong>{item.plot_key}</strong>
              <span>{item.name}</span>
              <small>
                {item.public_trust
                  ? "Public trust"
                  : item.owner_citizen_id
                    ? "Owned"
                    : money(item.price_cents)}
              </small>
            </button>
          ))}
        </Panel>
        {plot && (
          <Panel className="plot-detail multiplayer-plot">
            <div className={`plot-hero plot-${plot.terrain}`}>
              <Map size={34} />
              <span>{titleCase(plot.terrain)}</span>
            </div>
            <div className="plot-content">
              <span className="eyebrow">{plot.plot_key}</span>
              <h2>{plot.name}</h2>
              <p>
                Yield index {plot.yield_index}. Ownership and use are recorded
                in the shared national registry.
              </p>
              <dl>
                <div>
                  <dt>Price</dt>
                  <dd>{money(plot.price_cents)}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>
                    {plot.public_trust
                      ? "Public trust"
                      : plot.owner_citizen_id === player.citizen.id
                        ? "Owned by you"
                        : plot.owner_citizen_id
                          ? "Privately owned"
                          : "Available"}
                  </dd>
                </div>
              </dl>
              {!plot.public_trust && !plot.owner_citizen_id && (
                <button
                  className="button button-gold"
                  disabled={busy}
                  onClick={() =>
                    void action(
                      "purchase_land",
                      { p_plot_id: plot.id, p_idempotency_key: actionKey() },
                      `${plot.name} is now recorded in your name.`,
                    )
                  }
                >
                  Purchase plot
                </button>
              )}
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

function News({ world }: { world: WorldState }) {
  const copyEvent = async (id: number) =>
    navigator.clipboard.writeText(
      `${window.location.origin}${window.location.pathname}#event-${id}`,
    );
  return (
    <div className="page-stack">
      <Header
        eyebrow="PUBLIC ARCHIVE"
        title="National News"
        detail="Official reports generated from authoritative player actions, government events, and scheduled outcomes—not fabricated activity."
      />
      <div className="news-feed">
        {world.events.map((event) => (
          <Panel key={event.id} className="news-entry">
            <span
              className={`news-mark tone-${event.category === "government" ? "gold" : event.category === "economy" ? "green" : "blue"}`}
            />
            <div id={`event-${event.id}`}>
              <span className="eyebrow">
                OFFICIAL REPORT · {event.category} ·{" "}
                {titleCase(event.event_type)}
              </span>
              <h2>{event.headline}</h2>
              <p>{event.body}</p>
              <small>{dateTime(event.created_at)}</small>
              <button
                className="text-link"
                onClick={() => void copyEvent(event.id)}
              >
                Copy event link
              </button>
            </div>
          </Panel>
        ))}
      </div>
      <Panel>
        <div className="section-title">
          <div>
            <p>SIMULATION RECORD</p>
            <h2>Recent server ticks</h2>
          </div>
        </div>
        <div className="compact-list">
          {world.ticks.map((tick) => (
            <div key={tick.id}>
              <span>
                <strong>{titleCase(tick.tick_type)} settlement</strong>
                <small>Scheduled {dateTime(tick.scheduled_for)}</small>
              </span>
              <span className="tick-status">
                {titleCase(tick.status)} · {tick.processed_count} records
              </span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function Account({
  player,
  email,
  onLogout,
}: {
  player: PlayerState;
  email: string;
  onLogout: () => void;
}) {
  return (
    <div className="page-stack">
      <Header
        eyebrow="CITIZEN RECORD"
        title={player.citizen.username}
        detail="Private account detail is visible only to this authenticated citizen."
        aside={
          <button className="button button-danger" onClick={onLogout}>
            <LogOut size={14} /> Sign out
          </button>
        }
      />
      <div className="account-grid">
        <Panel className="identity-card">
          <span className="avatar identity-avatar">
            {player.citizen.username.slice(0, 2).toUpperCase()}
          </span>
          <h2>{player.citizen.username}</h2>
          <p>
            {player.citizen.title} · {player.citizen.district}
          </p>
          <dl>
            <div>
              <dt>Email</dt>
              <dd>{email}</dd>
            </div>
            <div>
              <dt>Citizen number</dt>
              <dd>#{player.citizen.id}</dd>
            </div>
            <div>
              <dt>Joined</dt>
              <dd>{dateTime(player.citizen.created_at)}</dd>
            </div>
            <div>
              <dt>Wellbeing</dt>
              <dd>{player.citizen.wellbeing}/100</dd>
            </div>
            <div>
              <dt>Reputation</dt>
              <dd>{player.citizen.reputation}</dd>
            </div>
          </dl>
        </Panel>
        <Panel>
          <div className="section-title">
            <div>
              <p>ASSETS</p>
              <h2>Citizen inventory</h2>
            </div>
          </div>
          <div className="inventory-grid">
            {player.inventory.map((item) => (
              <Inventory key={item.code} item={item} />
            ))}
          </div>
        </Panel>
      </div>
      <Panel>
        <div className="section-title">
          <div>
            <p>PRIVATE LEDGER</p>
            <h2>Transaction history</h2>
          </div>
        </div>
        <Ledger player={player} />
      </Panel>
    </div>
  );
}
function Inventory({ item }: { item: InventoryItem }) {
  const Icon = resourceIcon[item.code as keyof typeof resourceIcon] ?? Package;
  return (
    <div>
      <Icon />
      <span>
        <strong>{item.quantity}</strong>
        <small>{item.name}</small>
      </span>
      <em>{item.reserved_quantity} reserved</em>
    </div>
  );
}
function Ledger({ player }: { player: PlayerState }) {
  return (
    <div className="ledger-list">
      {player.ledger.length ? (
        player.ledger.map((entry) => (
          <div key={entry.id}>
            <span>
              <strong>{entry.description}</strong>
              <small>
                {titleCase(entry.transaction_type)} ·{" "}
                {dateTime(entry.created_at)}
              </small>
            </span>
            <span className={entry.amount_cents >= 0 ? "up" : "down"}>
              <strong>
                {entry.amount_cents >= 0 ? "+" : ""}
                {money(entry.amount_cents)}
              </strong>
              <small>Balance {money(entry.balance_after_cents)}</small>
            </span>
          </div>
        ))
      ) : (
        <Empty text="No currency movements have been recorded." />
      )}
    </div>
  );
}
