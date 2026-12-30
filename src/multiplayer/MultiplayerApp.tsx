import { BuildingPicture, CataloguePossession, VehiclePicture } from "../art/CatalogueArtwork";
import { TownDiscovery, type DiscoveryEntry } from "./TownDiscovery";
import { FishExchange } from "./FishExchange";
import { Government, publicProjectEffect } from "./Government";
import { CareerBoard, type CareerBrief, type CareerPortfolio } from "./CareerBoard";
import { BusinessMark, businessPath, CommercialPulse, commerceMoney, OrderReadiness, ReportBusiness, useCommerce, useWorkshopClock, WorkshopPlanner, workshopTrade, type BusinessDesk } from "./Commerce";
import { Artwork } from "../art/Artwork";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Anvil,
  ArrowRight,
  Banknote,
  BookOpen,
  Bike,
  BusFront,
  BriefcaseBusiness,
  Building2,
  CarFront,
  ChevronRight,
  CircleUserRound,
  Clock3,
  CalendarDays,
  Factory,
  Fish,
  Flag,
  Gem,
  House,
  Landmark,
  LayoutDashboard,
  LogOut,
  Map,
  MapPin,
  Menu,
  MessageCircle,
  Newspaper,
  Package,
  Pickaxe,
  RefreshCcw,
  ScrollText,
  ShieldCheck,
  ShoppingBasket,
  ShoppingBag,
  Ship,
  Sprout,
  Store,
  Trees,
  Vote,
  WalletCards,
  Wheat,
  X,
} from "lucide-react";
import { multiplayerFixture, requireSupabase, xAuthEnabled, xAuthRedirect, xProvider } from "./supabase";
import { AsterTimes, citizenPath, NationalRankings, PublicProfileSettings } from "./SocietyDiscovery";
import { FishingCupPanel } from "./FishingCompetition";
import { CitizenAvatar, avatarOptions } from "../CitizenAvatar";
import { PaySlip, Workplace, type WorkReceipt } from "../Workplace";
import { professions, type Profession } from "../domain/work";
import { FishingGame, FishingJournal, FishingLocationSelector, type FishingState } from "../Fishing";
import type { CharacterPreferences, PreviewAspiration, PreviewAvatar } from "../domain/preview";
import { centsToSC, scToCents } from "../domain/money";
import { footprints, roomTier } from "../domain/homeLayout";
import { ambitionProgress, type AmbitionDestination } from "../domain/ambitions";
import { RoomEditor, RoomView, staticRoomPlacements, type RoomInventoryItem } from "../home/RoomEditor";
import { FurnitureArtwork } from "../home/HomeArt";
import type {
  Business,
  InventoryItem,
  PersonalContext,
  LifeState,
  OwnedPossession,
  RoomState,
  PlayerState,
  PoliticalParty,
  PublicCitizen,
  PublicLifeProfile,
  PublicVehicleProfile,
  PublicStatement,
  SocietyState,
  VehicleState,
  WealthState,
  WorldBusiness,
  GeographyState,
  LogisticsState,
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
  | "activities"
  | "fishing"
  | "life"
  | "account";
type ContextSection = "home" | "character" | "garage" | "properties" | "collections" | "furnishings" | "decorate" | "fish-inventory" | "fish-market" | "fishing-journal" | "goals" | "citizens" | "friends" | "community" | "discussions" | "rankings" | "explore" | "opportunities" | "travel" | "trade" | "exchange" | "events" | "government" | "work" | "hobbies" | "fishing" | "business";
type Navigate = (page: Page, section?: ContextSection, target?: string) => void;
const currentTarget = () => window.location.hash.replace(/^#\/?/, "").split("/")[2] ?? "";
const ambitionRoutes: Record<AmbitionDestination, readonly [Page, ContextSection?]> = {
  furnishings: ["life", "furnishings"], decorate: ["life", "decorate"], properties: ["life", "properties"],
  employment: ["employment"], businesses: ["businesses"], travel: ["world", "travel"], fishing: ["fishing"],
  friends: ["society", "citizens"], people: ["society", "citizens"], collections: ["life", "collections"],
  recognition: ["society", "rankings"],
};
function openDiscovery(entry: DiscoveryEntry, navigate: Navigate) {
  switch (entry.kind) {
    case "enterprise": return navigate("businesses", undefined, "enterprise-" + entry.id);
    case "shop": return navigate("life", "furnishings", "shop-" + entry.id);
    case "work": return navigate("employment", undefined, "work-" + entry.id);
    case "home": return navigate("society", "citizens", "home-" + entry.citizen_id);
    case "collection": return navigate("society", "citizens", "citizen-" + entry.citizen_id);
    case "event": return navigate("world", "events", "event-" + entry.id);
    case "transport": return navigate("world", "trade", "transport-" + entry.id);
  }
}
const parseMultiplayerRoute = (): { page: Page; section?: ContextSection } => {
  const [area, section] = window.location.hash.replace(/^#\/?/, "").split("/") as [string, ContextSection | undefined];
  if (area === "life") return { page: "life", section: section ?? "home" };
  if (area === "people") return { page: "society", section: section ?? "citizens" };
  if (area === "town") return { page: section === "government" ? "government" : section === "exchange" ? "marketplace" : "world", section: section ?? "explore" };
  if (area === "activities") {
    if (section === "work") return { page: "employment", section };
    if (section === "fishing") return { page: "fishing", section };
    if (section === "business") return { page: "businesses", section };
    return { page: "activities", section: section ?? "hobbies" };
  }
  if (area === "account") return { page: "account" };
  if ((!area || area.startsWith("error=")) && new URLSearchParams(window.location.search).get("x") === "link") return { page: "account" };
  return { page: "overview" };
};

function xCallbackFailed() {
  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  return query.has("x") && (query.has("error") || query.has("error_code") || fragment.has("error") || fragment.has("error_code"));
}
const pathFor = (page: Page, section?: ContextSection) => {
  if (page === "life") return `#/life/${section ?? "home"}`;
  if (page === "society") return `#/people/${section ?? "citizens"}`;
  if (page === "world" || page === "marketplace" || page === "government" || page === "news") return `#/town/${section ?? (page === "marketplace" ? "exchange" : page === "government" ? "government" : "explore")}`;
  if (page === "employment") return "#/activities/work";
  if (page === "fishing") return "#/activities/fishing";
  if (page === "businesses") return "#/activities/business";
  if (page === "activities") return `#/activities/${section ?? "hobbies"}`;
  if (page === "account") return "#/account";
  return "#/home";
};
const navItems: Array<{ page: Page; label: string; icon: typeof Map }> = [
  { page: "overview", label: "Home", icon: LayoutDashboard },
  { page: "world", label: "Town", icon: Map },
  { page: "activities", label: "Activities", icon: BriefcaseBusiness },
  { page: "society", label: "People", icon: CircleUserRound },
  { page: "life", label: "My Life", icon: House },
];
const townSections: Array<{ id: ContextSection; text: string }> = [
  { id: "explore", text: "Explore" }, { id: "opportunities", text: "Local Opportunities" }, { id: "travel", text: "Travel" },
  { id: "trade", text: "Trade" }, { id: "exchange", text: "Resource exchange" }, { id: "fish-market", text: "Fish listings" }, { id: "events", text: "Events & Projects" },
  { id: "government", text: "Government" },
];
const money = commerceMoney;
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
  fibre: Sprout,
} as const;
const aspirationOptions: Array<{ id: PreviewAspiration; title: string; detail: string }> = [
  { id: "home", title: "Create a home", detail: "Make a personal place and improve it over time." },
  { id: "business", title: "Build an enterprise", detail: "Grow from ordinary work into an independent venture." },
  { id: "explore", title: "See Aster", detail: "Travel through every region and discover local life." },
  { id: "friends", title: "Find community", detail: "Build friendships and become part of local stories." },
  { id: "collect", title: "Curate a collection", detail: "Find meaningful objects and share a personal showcase." },
  { id: "influence", title: "Shape the nation", detail: "Earn trust and take part in public life." },
];
const defaultAvatar: PreviewAvatar = { skin: "warm", hair: "waves", hairColour: "umber", facial: "soft", outfit: "teal", background: "sun", accessory: "none" };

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
  detail?: string;
  aside?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      {aside}
    </header>
  );
}

function ContextNav({ label, items, active, navigate }: { label: string; items: Array<{ id: ContextSection; text: string }>; active: ContextSection; navigate: (section: ContextSection) => void }) {
  const selected = items.some(({ id }) => id === active) ? active : items[0]?.id;
  return <nav aria-label={label} className="context-nav">
    <select aria-label={label} className="context-nav-select" value={selected} onChange={(event) => navigate(event.target.value as ContextSection)}>
      {items.map((item) => <option key={item.id} value={item.id}>{item.text}</option>)}
    </select>
    {items.map((item) => <button key={item.id} className={selected === item.id ? "active" : ""} aria-current={selected === item.id ? "page" : undefined} onClick={() => navigate(item.id)}>{item.text}</button>)}
  </nav>;
}

export function MultiplayerApp({ onOpenDemo, initialAuthMode = "signin", previewPreferences }: { onOpenDemo: () => void; initialAuthMode?: "register" | "signin"; previewPreferences?: CharacterPreferences }) {
  const client = requireSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [world, setWorld] = useState<WorldState | null>(null);
  const [society, setSociety] = useState<SocietyState | null>(null);
  const [personalContext, setPersonalContext] =
    useState<PersonalContext | null>(null);
  const [lifeState, setLifeState] = useState<LifeState | null>(null);
  const [vehicleState, setVehicleState] = useState<VehicleState | null>(null);
  const [wealthState, setWealthState] = useState<WealthState | null>(null);
  const [geography, setGeography] = useState<GeographyState | null>(null);
  const [logistics, setLogistics] = useState<LogisticsState | null>(null);
  const [fishingState, setFishingState] = useState<FishingState | null>(null);
  const [serverClockOffset, setServerClockOffset] = useState(0);
  const [activitySince] = useState(
    () =>
      window.localStorage.getItem("sovereign:last-seen") ??
      new Date(Date.now() - 7 * 86_400_000).toISOString(),
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const initialRoute = useMemo(parseMultiplayerRoute, []);
  const [page, setPage] = useState<Page>(initialRoute.page);
  const [target, setTarget] = useState(currentTarget);
  const [section, setSection] = useState<ContextSection | undefined>(initialRoute.section);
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
      { data: lifeData, error: lifeError },
      { data: vehicleData, error: vehicleError },
      { data: wealthData, error: wealthError },
      { data: geographyData, error: geographyError },
      { data: logisticsData, error: logisticsError },
      { data: fishingData, error: fishingError },
      { data: serverTimeData },
    ] = await Promise.all([
      client.rpc("get_player_state"),
      client.rpc("get_world_state"),
      client.rpc("get_society_state"),
      client.rpc("get_personal_context", { p_since: activitySince }),
      client.rpc("get_life_state"),
      client.rpc("get_vehicle_state"),
      client.rpc("get_wealth_state"),
      client.rpc("get_geography_state"),
      client.rpc("get_logistics_state"),
      client.rpc("get_fishing_state"),
      client.rpc("get_server_time"),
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
    if (nextPlayer && !lifeError) setLifeState(lifeData as LifeState);
    if (nextPlayer && lifeError)
      setNotice({ message: lifeError.message, error: true });
    if (nextPlayer && !vehicleError) setVehicleState(vehicleData as VehicleState);
    if (nextPlayer && vehicleError)
      setNotice({ message: vehicleError.message, error: true });
    if (nextPlayer && !wealthError) setWealthState(wealthData as WealthState);
    if (nextPlayer && wealthError)
      setNotice({ message: wealthError.message, error: true });
    if (nextPlayer && !geographyError) setGeography(geographyData as GeographyState);
    if (nextPlayer && geographyError)
      setNotice({ message: geographyError.message, error: true });
    if (nextPlayer && !logisticsError) setLogistics(logisticsData as LogisticsState);
    if (nextPlayer && logisticsError)
      setNotice({ message: logisticsError.message, error: true });
    if (nextPlayer && !fishingError) setFishingState(fishingData as FishingState);
    if (nextPlayer && fishingError)
      setNotice({ message: fishingError.message, error: true });
    if (nextPlayer && serverTimeData) setServerClockOffset(new Date(serverTimeData as string).getTime() - Date.now());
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
      setLifeState(null);
      setVehicleState(null);
      setWealthState(null);
      setGeography(null);
      setLogistics(null);
      setFishingState(null);
    });
    return () => data.subscription.unsubscribe();
  }, [client]);
  useEffect(() => {
    if (authReady) void refresh();
  }, [authReady, refresh]);
  const activeCitizen = player?.citizen.id;
  useEffect(() => {
    if (!activeCitizen || page !== "world" || section !== "events") return;
    let current = true;
    void client.rpc("get_geography_state").then(({ data, error }) => {
      if (current && data && !error) setGeography(data as GeographyState);
    });
    return () => { current = false; };
  }, [activeCitizen, client, page, section, target]);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    const syncRoute = () => { const route = parseMultiplayerRoute(); setPage(route.page); setSection(route.section); setTarget(currentTarget()); };
    window.addEventListener("popstate", syncRoute);
    window.addEventListener("hashchange", syncRoute);
    return () => { window.removeEventListener("popstate", syncRoute); window.removeEventListener("hashchange", syncRoute); };
  }, []);

  useEffect(() => {
    if (!target || loading) return;
    const element = document.getElementById(target);
    if (element) { element.scrollIntoView({ block: "center" }); element.focus({ preventScroll: true }); }
  }, [page, section, target, loading]);

  const navigate: Navigate = (nextPage, nextSection, nextTarget) => {
    setTarget(nextTarget ?? "");
    setPage(nextPage === "world" && nextSection === "exchange" ? "marketplace"
      : nextPage === "activities" && nextSection === "work" ? "employment"
      : nextPage === "activities" && nextSection === "fishing" ? "fishing"
      : nextPage === "activities" && nextSection === "business" ? "businesses" : nextPage);
    setSection(nextSection);
    const path = pathFor(nextPage, nextSection) + (nextTarget ? "/" + nextTarget : "");
    if (window.location.hash !== path) window.history.pushState(null, "", path);
    window.scrollTo(0, 0);
  };

  const action = async (
    name: string,
    args: Record<string, unknown>,
    success: string,
    onSuccess?: (data: unknown) => void,
  ) => {
    setBusy(true);
    const { data, error } = await client.rpc(name, args);
    if (error) setNotice({ message: error.message, error: true });
    else {
      onSuccess?.(data);
      setNotice({ message: success, error: false });
      await refresh();
    }
    setBusy(false);
    return !error;
  };
  const actionKey = () => crypto.randomUUID();

  if (!authReady || (loading && session && !player)) return <LoadingScreen />;
  if (!session) return <AuthScreen onOpenDemo={onOpenDemo} initialMode={initialAuthMode} previewPreferences={previewPreferences} />;
  if (!player)
    return (
      <OnboardingScreen
        email={session.user.email ?? ""}
        busy={busy}
        previewPreferences={previewPreferences ?? session.user.user_metadata.sovereign_character as CharacterPreferences | undefined}
        onSubmit={(profile) =>
          action(
            "onboard_citizen_with_profile",
            {
              p_username: profile.username,
              p_display_name: profile.displayName,
              p_biography: profile.biography,
              p_skin_tone: profile.avatar.skin,
              p_hairstyle: profile.avatar.hair,
              p_hair_colour: profile.avatar.hairColour,
              p_facial_appearance: profile.avatar.facial,
              p_outfit: profile.avatar.outfit,
              p_accessory: profile.avatar.accessory,
              p_background: profile.avatar.background,
              p_aspiration: profile.aspiration,
              p_idempotency_key: actionKey(),
            },
            "Your character is ready. Welcome to Aster.",
          )
        }
        onLogout={() => client.auth.signOut()}
      />
    );
  if (!world)
    return <LoadingScreen message="Opening the shared national record…" />;

  const initials = player.citizen.username.slice(0, 2).toUpperCase();
  const navPage = page === "employment" || page === "businesses" || page === "fishing" ? "activities"
    : page === "government" || page === "marketplace" ? "world" : page;
  const renderPage = () => {
    const shared = {
      player,
      world,
      society,
      personalContext,
      lifeState,
      roomState: lifeState?.room_layout,
      vehicleState,
      wealthState,
      geography,
      logistics,
      fishingState,
      serverClockOffset,
      busy,
      action,
      actionKey,
    };
    switch (page) {
      case "overview":
        return <Overview {...shared} navigate={navigate} refresh={refresh} />;
      case "activities":
        return <Activities {...shared} section={section ?? "hobbies"} navigate={navigate} />;
      case "fishing":
        return fishingState && lifeState ? <FishingPage {...shared} fishingState={fishingState} lifeState={lifeState} navigate={navigate} /> : <LoadingScreen message="Following the river…" />;
      case "life":
        return lifeState && vehicleState && wealthState ? (
          <Life {...shared} lifeState={lifeState} vehicleState={vehicleState} wealthState={wealthState} fishingState={fishingState} section={section ?? "home"} navigate={navigate} />
        ) : (
          <LoadingScreen message="Opening your home…" />
        );
      case "society":
        return society ? (
          <Society
            player={player}
            world={world}
            society={society}
            personalContext={personalContext}
            lifeState={lifeState}
            busy={busy}
            action={action}
            actionKey={actionKey}
            section={section ?? "citizens"}
            navigate={navigate} target={target}
          />
        ) : (
          <LoadingScreen message="Opening the citizen directory…" />
        );
      case "marketplace":
        return <Marketplace key={target} {...shared} target={target} navigate={navigate} />;
      case "businesses":
        return <Businesses {...shared} />;
      case "employment":
        return <Employment {...shared} navigate={navigate} />;
      case "government":
        return <div className="page-stack">
          <ContextNav label="Town sections" active="government" navigate={(next) => navigate(next === "government" ? "government" : "world", next)} items={townSections} />
          <Government citizen={player.citizen.id} party={society?.parties.find((party) => party.id === society.my_party_id)?.name ?? null}
            canEndorseForParty={Boolean(society?.parties.some((party) => party.can_manage))} government={world.government}
            programs={personalContext?.programs} busy={busy} action={action} actionKey={actionKey} target={target} />
        </div>;
      case "world":
        return geography ? <World {...shared} geography={geography} logistics={logistics} section={section ?? "explore"} navigate={navigate} target={target} /> : <LoadingScreen message="Charting Aster's regionsâ€¦" />;
      case "news":
        return <News world={world} />;
      case "account":
        return (
          <Account
            player={player}
            email={session.user.email ?? ""}
            linkError={new URLSearchParams(window.location.search).get("x") === "link" && xCallbackFailed()}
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
            <span>A LIVING WORLD</span>
          </div>
        </div>
        <div className="world-status">
          <i className="status-pulse" />
          <strong>{multiplayerFixture ? "SIMULATED FIXTURE" : "LIVE MULTIPLAYER"}</strong>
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
            onClick={() => navigate("account")}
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
              className={navPage === item.page ? "active" : ""}
              aria-current={navPage === item.page ? "location" : undefined}
              onClick={() => {
                navigate(item.page);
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
            navigate("account");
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
            <strong>PERSISTENT SHARED WORLD</strong>
            <span>Supabase · shared world</span>
          </div>
        </div>
        <button className="demo-link" onClick={onOpenDemo}>
          Return to playable preview
        </button>
      </aside>
      {multiplayerFixture && <p className="fixture-banner">Isolated QA world. Citizens and activity are simulated.</p>}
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
  lifeState?: LifeState | null;
  roomState?: RoomState | null;
  vehicleState?: VehicleState | null;
  wealthState?: WealthState | null;
  geography?: GeographyState | null;
  logistics?: LogisticsState | null;
  fishingState?: FishingState | null;
  serverClockOffset?: number;
  busy: boolean;
  action: (
    name: string,
    args: Record<string, unknown>,
    success: string,
    onSuccess?: (data: unknown) => void,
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

function AuthScreen({ onOpenDemo, initialMode, previewPreferences }: { onOpenDemo: () => void; initialMode: "register" | "signin"; previewPreferences?: CharacterPreferences }) {
  const client = requireSupabase();
  const [register, setRegister] = useState(initialMode === "register");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(() => xCallbackFailed() ? { text: "X sign-in did not finish. Try again or sign in by email.", error: true } : null);
  const signInWithX = async () => {
    setBusy(true);
    setMessage(null);
    const { error } = await client.auth.signInWithOAuth({ provider: xProvider, options: { redirectTo: xAuthRedirect(false) } });
    if (error) {
      setMessage({ text: error.message, error: true });
      setBusy(false);
    }
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));
    const password = String(data.get("password"));
    const result = register
      ? await client.auth.signUp({ email, password, options: previewPreferences ? { data: { sovereign_character: { name: previewPreferences.name, biography: previewPreferences.biography, aspiration: previewPreferences.aspiration, avatar: previewPreferences.avatar } } } : undefined })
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
    <main className="auth-layout s1-auth">
      <section className="auth-story">
        <div className="brand-mark auth-brand">
          <div className="crest">
            <Landmark size={18} />
          </div>
          <div>
            <strong>SOVEREIGN</strong>
            <span>A LIVING WORLD</span>
          </div>
        </div>
        <div>
          <p className="eyebrow">YOUR LIFE IN A SHARED NATION</p>
          <h1>Become somebody in Aster.</h1>
          <p>
            Build a home, find your calling, make friends and become part of a
            nation shaped by real players.
          </p>
        </div>
        <small>
          {multiplayerFixture ? "Simulated QA environment" : "A persistent world shaped by real citizens."}
        </small>
      </section>
      <section className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit}>
          <p className="eyebrow">
            {register ? "NEW CITIZEN ACCOUNT" : "RETURNING CITIZEN"}
          </p>
          <h2>
            {register ? "Start a persistent life" : "Welcome back"}
          </h2>
          <p>
            {register
              ? "Create a secure account. Your citizen, starter home and first aspiration come next."
              : "Resume your citizen, home, relationships and ambitions."}
          </p>
          {xAuthEnabled && <div className="s1-x-signin">
            <button className="button button-ghost" type="button" disabled={busy} onClick={() => void signInWithX()}>Sign in with X</button>
            <p>Your X handle stays hidden until you choose to display it on your public citizen page.</p>
          </div>}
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
            <span>NOT READY YET?</span>
          </div>
          <button
            type="button"
            className="button button-ghost"
            onClick={onOpenDemo}
          >
            Return to the no-account preview
          </button>
        </form>
      </section>
    </main>
  );
}

function OnboardingScreen({
  email,
  busy,
  previewPreferences,
  onSubmit,
  onLogout,
}: {
  email: string;
  busy: boolean;
  previewPreferences?: CharacterPreferences;
  onSubmit: (profile: { username: string; displayName: string; biography: string; aspiration: PreviewAspiration; avatar: PreviewAvatar }) => Promise<boolean>;
  onLogout: () => void;
}) {
  const [avatar, setAvatar] = useState<PreviewAvatar>({ ...defaultAvatar, ...previewPreferences?.avatar });
  const [aspiration, setAspiration] = useState<PreviewAspiration>(previewPreferences?.aspiration ?? "home");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await onSubmit({
      username: String(data.get("username")),
      displayName: String(data.get("displayName")),
      biography: String(data.get("biography")),
      aspiration,
      avatar,
    });
  };
  return (
    <main className="connection-gate onboarding">
      <form className="gate-card" onSubmit={submit}>
        <div className="crest">
          <ScrollText size={18} />
        </div>
        <p className="eyebrow">CREATE YOUR CITIZEN</p>
        <h1>Make this life yours.</h1>
        <p>
          Your citizen name and earned recognition appear on a public page. You can manage recognition visibility and choose whether to show a linked X handle in Account.
        </p>
        <div className="onboarding-preview"><CitizenAvatar compact avatar={avatar} name={previewPreferences?.name || "Your citizen"} /><span><small>{previewPreferences?.name ? "From your local preview" : "Your persistent character"}</small><strong>{previewPreferences?.name || "Choose your look"}</strong><em>Appearance is cosmetic and never changes economic or political power.</em></span></div>
        <label>
          Character name
          <input
            name="username"
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9_]+"
            placeholder="e.g. Ada_Stone"
            defaultValue={previewPreferences?.name.replace(/[^A-Za-z0-9_]/g, "_").slice(0, 24)}
            required
            autoFocus
          />
        </label>
        <label>
          Display name
          <input name="displayName" minLength={3} maxLength={32} defaultValue={previewPreferences?.name.slice(0, 32)} required />
        </label>
        <label>
          Your story <span className="optional">optional</span>
          <textarea name="biography" maxLength={500} defaultValue={previewPreferences?.biography} />
        </label>
        <fieldset className="character-parts"><legend>Appearance</legend>{(Object.keys(avatarOptions) as Array<keyof PreviewAvatar>).map((key) => <div className="avatar-option-row" key={key}><span>{titleCase(key.replace(/([A-Z])/g, "_$1"))}</span><div>{avatarOptions[key].map((value) => <button type="button" key={value} className={avatar[key] === value ? "selected" : ""} aria-pressed={avatar[key] === value} onClick={() => setAvatar((current) => ({ ...current, [key]: value }))}>{titleCase(value)}</button>)}</div></div>)}</fieldset>
        <fieldset className="aspiration-picker"><legend>What draws you to Aster?</legend>{aspirationOptions.map((option) => <button type="button" key={option.id} className={aspiration === option.id ? "selected" : ""} aria-pressed={aspiration === option.id} onClick={() => setAspiration(option.id)}><strong>{option.title}</strong><span>{option.detail}</span></button>)}</fieldset>
        <div className="grant-summary">
          <span>STARTING MONEY</span>
          <strong>3,000.00 SC</strong>
          <small>
            Plus a permanent starter apartment and founding resources. This is
            transferred once from the finite founding reserve.
          </small>
        </div>
        <button className="button button-gold" disabled={busy}>
          {busy ? "Creating…" : "Create my character"}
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
  lifeState,
  roomState,
  navigate,
  refresh,
  busy,
  action,
  actionKey,
}: PageProps & {
  navigate: Navigate;
  refresh: () => Promise<void>;
}) {
  const latest = world.events[0];
  const primaryHome = lifeState?.homes.find((home) => home.is_primary);
  const nextGoal = lifeState?.goals.find((goal) => !goal.complete);
  const displayName = lifeState?.profile.display_name ?? player.citizen.username;
  const profile = lifeState?.profile;
  const avatar = profile ? { skin: profile.skin_tone, hair: profile.hairstyle, hairColour: profile.hair_colour,
    facial: profile.facial_appearance, outfit: profile.outfit, accessory: profile.accessory, background: profile.background } : defaultAvatar;
  const activityPage = (target: string): Page =>
    ["employment", "government", "marketplace", "businesses", "society", "news", "life"].includes(target)
      ? (target as Page)
      : "news";
  return (
    <div className="page-stack home-page">
      <section className="s1-home-identity">
        <CitizenAvatar compact name={displayName} avatar={avatar} />
        <div><p>{player.nation.name} · {multiplayerFixture ? "Simulated QA citizens" : `${world.citizen_count} citizens in the shared world`}</p>
          <h1>{displayName}</h1>
          <div className="s1-home-links"><a href={citizenPath(player.citizen.id)}>Public profile</a>
            <button className="text-link" type="button" onClick={() => navigate("employment")}>{player.employment ? "Work & career" : "Find work"}</button></div>
        </div>
      </section>
      <AsterTimes citizen={player.citizen.id} onRankings={() => navigate("society", "rankings")}
        onOpportunities={() => navigate("world", "opportunities")} onEvent={(id) => navigate("world", "events", "event-" + id)}
        onProject={(id) => navigate("world", "events", "project-" + id)} />
      {roomState && <section className="room-experience">
        <header className="home-room-heading"><div><h2>{roomState.name}</h2><p>{roomState.location}</p></div>
          <button className="button button-gold" onClick={() => navigate("life")}>Enter home</button></header>
        <RoomView title={roomState.name} tier={roomState.tier} style={roomState.style_id}
          placements={roomState.placements} inventory={roomItems(roomState)} />
      </section>}
      <section className="story-event">
        <div className="story-portrait">
          <House />
          <span>Your place in Aster</span>
        </div>
        <div className="story-body">
          <span className="story-kicker">MY NEXT STEP</span>
          <h2>{nextGoal?.title ?? "You are building a life of your own"}</h2>
          <p>{nextGoal?.detail ?? `${primaryHome?.name ?? "Your home"}, your work and your collection are all saved in this shared world.`}</p>
          <div>
            <button
              className="button button-gold"
              onClick={() => navigate((nextGoal?.target as Page) ?? "life")}
            >
              <ChevronRight size={18} /> Continue goal
            </button>
            <button
              className="button button-ghost"
              onClick={() => navigate("life")}
            >
              <House size={18} /> Open My Life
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
            onClick={() => navigate("employment")}
          >
            <span>
              <Pickaxe />
            </span>
            <strong>
              {player.employment ? "Visit your workplace" : "Get a job"}
            </strong>
            <small>
              {player.employment?.business_name ?? "See who is hiring"}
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
                ? "Run your business"
                : "Start a business"}
            </strong>
            <small>
              {player.businesses.length
                ? `${player.businesses.length} business${player.businesses.length === 1 ? "" : "es"}`
                : "Build, hire and grow"}
            </small>
            <ChevronRight />
          </button>
          <button
            className="quest quest-market"
            onClick={() => navigate("life")}
          >
            <span>
              <ShoppingBasket />
            </span>
            <strong>Go shopping</strong>
            <small>Find furniture, keepsakes and essentials</small>
            <ChevronRight />
          </button>
          <button
            className="quest quest-politics"
            onClick={() => navigate("society")}
          >
            <span>
              <CircleUserRound />
            </span>
            <strong>Meet people</strong>
            <small>{world.citizen_count} {multiplayerFixture ? "simulated QA citizens" : "citizens share Aster"}</small>
            <ChevronRight />
          </button>
        </div>
      </section>
      <details className="deep-dive">
        <summary>
          Open My activity{" "}
          <span>Money, inventory and recent actions</span>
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

function Activities({
  player,
  world,
  section,
  navigate,
}: PageProps & { section: ContextSection; navigate: Navigate }) {
  const activities: Array<{
    page: Page;
    title: string;
    detail: string;
    action: string;
    icon: typeof Map;
  }> = [
    {
      page: "employment",
      title: "Jobs",
      detail: player.employment
        ? `You work at ${player.employment.business_name}.`
        : "Find a vacancy, earn your first wage and build a trade.",
      action: player.employment ? "Go to work" : "Get a job",
      icon: BriefcaseBusiness,
    },
    {
      page: "fishing",
      title: "Fishing",
      detail: "Read the water, discover regional species and build a permanent field journal.",
      action: "Fish or enter the Cup",
      icon: Fish,
    },
    {
      page: "businesses",
      title: "Businesses",
      detail: player.businesses.length
        ? `You run ${player.businesses.length} business${player.businesses.length === 1 ? "" : "es"}.`
        : "Save, claim a suitable plot and start producing.",
      action: player.businesses.length ? "Manage business" : "Start a business",
      icon: Building2,
    },
    {
      page: "marketplace",
      title: "Resource market",
      detail: `${world.market_orders.length} live order${world.market_orders.length === 1 ? "" : "s"} from players and the labelled founding reserve.`,
      action: "Trade resources",
      icon: Store,
    },
    {
      page: "government",
      title: "Town Hall",
      detail: "Elections and proposed laws are here when you want a civic path.",
      action: "Visit Town Hall",
      icon: Landmark,
    },
  ];
  return (
    <div className="page-stack activities-page">
      <Header
        eyebrow="Choose your day"
        title="Activities"
        detail="Earn money, build something, trade with other players or take part in town life."
      />
      <ContextNav label="Activity sections" active={section} navigate={(next) => navigate("activities", next)} items={[{ id: "work", text: "Work" }, { id: "hobbies", text: "Hobbies" }, { id: "fishing", text: "Fishing" }, { id: "business", text: "Business" }]} />
      <div className="activity-choice-grid">
        {activities.map(({ page, title, detail, action: actionLabel, icon: Icon }) => (
          <button key={page} className={`activity-choice activity-${page}`} onClick={() => navigate(page)}>
            <span><Icon /></span>
            <strong>{title}</strong>
            <small>{detail}</small>
            <b>{actionLabel} <ChevronRight size={15} /></b>
          </button>
        ))}
      </div>
    </div>
  );
}

function FishingPage({ player, lifeState, fishingState, geography, serverClockOffset, busy, action, actionKey, navigate }: PageProps & { lifeState: LifeState; fishingState: FishingState; navigate: Navigate }) {
  const avatar: PreviewAvatar = { skin: lifeState.profile.skin_tone, hair: lifeState.profile.hairstyle, hairColour: lifeState.profile.hair_colour, facial: lifeState.profile.facial_appearance, outfit: lifeState.profile.outfit, accessory: lifeState.profile.accessory, background: lifeState.profile.background };
  const messages: Record<string, string> = { begin_fishing: "Line cast.", hook_fish: "Fish hooked.", reel_fish: "The line responds.", settle_fishing: "Catch settled.", cancel_fishing: "Fishing session ended." };
  const [settled, setSettled] = useState<FishingState["settled_specimen"]>();
  const [cupSession, setCupSession] = useState<string | null>(null);
  const [cupRevision, setCupRevision] = useState(0);
  const fishingWater = useRef<HTMLDivElement>(null);
  const goToWater = () => {
    fishingWater.current?.focus({ preventScroll: true });
    fishingWater.current?.scrollIntoView({ block: "start" });
  };
  const joinCup = (id: string) => action("join_s3_competition", { p_id: id, p_idempotency_key: actionKey() },
    "Entered the Anglers’ Cup.", () => setCupRevision((current) => current + 1));
  const fishAction = (name: string, args: Record<string, unknown>) => action(name, { ...args, p_idempotency_key: actionKey() }, messages[name] ?? "Fishing updated.", (data) => {
    if (name === "settle_fishing") {
      setSettled((data as FishingState).settled_specimen);
      setCupSession(String(args.p_session_id));
    }
    if (name === "begin_fishing") {
      setSettled(undefined);
      setCupSession(null);
    }
    if (name === "begin_fishing" || name === "settle_fishing") setCupRevision((current) => current + 1);
  });
  return <div className="page-stack fishing-page"><Header eyebrow="Leisure and discovery" title="Go fishing" detail="Choose a place in the water, watch for a bite and learn how each fish moves." aside={<button className="button button-ghost" onClick={() => navigate("life", "fishing-journal")}><BookOpen size={16} /> Open journal</button>} />
    <FishingCupPanel busy={busy} join={joinCup} revision={cupRevision} session={cupSession} onFish={goToWater} clockOffset={serverClockOffset} />
    {fishingState.active_journey && <Panel><strong>You are currently travelling.</strong><p>Arrive in the region before starting a fishing session.</p></Panel>}
    <details className="fishing-destinations"><summary>Fishing locations</summary><FishingLocationSelector current={fishingState.current_region} persistent onSelect={(region) => { if (region !== fishingState.current_region) { const destination = geography?.regions.find(({ code }) => code === region); navigate("world", "travel", destination ? "region-" + destination.id : undefined); } }} /></details>
    <div ref={fishingWater} tabIndex={-1} className="fishing-water-target">
      <FishingGame avatar={avatar} name={lifeState.profile.display_name || player.citizen.username} state={fishingState} busy={busy} onAction={fishAction} />
    </div>
    {settled && <Panel><strong>{settled.kept ? "Fish kept" : "Fish released"} · {settled.length_mm / 10} cm · {settled.weight_g} g</strong>
      {(settled.length_record || settled.weight_record) && <p>New personal {settled.length_record && settled.weight_record ? "length and weight records" : settled.length_record ? "length record" : "weight record"}.</p>}</Panel>}
    <button className="button button-ghost" onClick={() => navigate("life", "fish-inventory")}>View retained fish</button>
  </div>;
}

function roomItems(room: RoomState): RoomInventoryItem[] {
  return room.placements.map((item) => ({
    instanceId: item.instanceId, name: item.name, visualStyle: item.assetId, locked: item.locked,
  }));
}

function LegacyVisit({ profile }: { profile: PublicLifeProfile }) {
  const inventory = (profile.furnishings ?? []).map((item, index) => ({
    instanceId: `legacy-${index}`, name: item.name, visualStyle: item.visual_style, slot: item.slot_type,
  }));
  return <RoomView title={profile.primary_home?.name ?? "Residence"} tier={roomTier(profile.primary_home?.visual_style ?? "")}
    style="sunlit" inventory={inventory} placements={staticRoomPlacements(inventory)} />;
}

function PersistentRoom({ room, possessions, action, actionKey, onSaved }: {
  room: RoomState; possessions: OwnedPossession[]; action: PageProps["action"];
  actionKey: PageProps["actionKey"]; onSaved?: (next: RoomState) => void;
}) {
  const [savedRoom, setSavedRoom] = useState<RoomState | null>(null);
  const current = savedRoom && savedRoom.home_id === room.home_id && (savedRoom.revision ?? -1) > (room.revision ?? -1) ? savedRoom : room;
  const fixed = roomItems(current).filter((item) => item.locked)
    .map((item) => ({ ...item, lockReason: "Landlord’s furnishing" }));
  const inventory = possessions.filter((item) => footprints[item.visual_style]).map((item) => ({
    instanceId: String(item.id),
    name: item.name,
    visualStyle: item.visual_style,
    locked: item.transfer_locked || (item.furnished && !current.placements.some(({ instanceId }) => instanceId === String(item.id))),
    lockReason: item.transfer_locked ? "Transfer pending" : "Placed in another home",
  }));
  return <RoomEditor key={current.home_id} title={current.name} subtitle={current.location} tier={current.tier}
    inventory={[...inventory, ...fixed]} initialPlacements={current.placements} initialStyle={current.style_id} revision={current.revision} initialOpen
    onSave={(placements, style, revision) => action("save_room_layout", {
      p_home_id: current.home_id,
      p_expected_revision: revision,
      p_style_id: style,
      p_placements: placements.filter((item) => !fixed.some(({ instanceId }) => instanceId === item.instanceId))
        .map(({ instanceId, x, y }) => ({ instanceId, x, y })),
      p_idempotency_key: actionKey(),
    }, "Your room layout has been saved.", (data) => {
      setSavedRoom(data as RoomState);
      onSaved?.(data as RoomState);
    })} />;
}

function Life({
  player,
  geography,
  lifeState,
  roomState: primaryRoom,
  vehicleState,
  wealthState,
  fishingState,
  busy,
  action,
  actionKey,
  section,
  navigate,
}: PageProps & { lifeState: LifeState; vehicleState: VehicleState; wealthState: WealthState; fishingState?: FishingState | null; section: ContextSection; navigate: Navigate }) {
  const [shopRegion, setShopRegion] = useState(0);
  const [displayName, setDisplayName] = useState(lifeState.profile.display_name);
  const [biography, setBiography] = useState(lifeState.profile.biography ?? "");
  const [avatar, setAvatar] = useState<PreviewAvatar>({
    skin: lifeState.profile.skin_tone,
    hair: lifeState.profile.hairstyle,
    hairColour: lifeState.profile.hair_colour,
    facial: lifeState.profile.facial_appearance,
    outfit: lifeState.profile.outfit,
    accessory: lifeState.profile.accessory,
    background: lifeState.profile.background,
  });
  const [aspiration, setAspiration] = useState<PreviewAspiration>(lifeState.profile.aspiration);
  const [showPossessions, setShowPossessions] = useState(
    lifeState.profile.show_possessions_publicly,
  );
  const [homeAccess, setHomeAccess] = useState(lifeState.profile.home_access);
  const [showVehicles, setShowVehicles] = useState(vehicleState.show_vehicles_publicly);
  const [alternateRoom, setAlternateRoom] = useState<RoomState | null>(null);
  const [roomAccessError, setRoomAccessError] = useState("");
  const roomState = alternateRoom ?? primaryRoom;
  const openPropertyRoom = async (id: number) => {
    setRoomAccessError("");
    const { data, error } = await requireSupabase().rpc("get_room_state", { p_home_id: id });
    if (data) {
      setAlternateRoom(data as RoomState);
      navigate("life", "decorate");
    } else {
      setRoomAccessError(error?.message ?? "This home is currently unavailable for decoration.");
    }
  };
  const primaryRental = wealthState.rental_agreements.find((agreement) => agreement.tenant_citizen_id === player.citizen.id && agreement.is_primary && agreement.status !== "ended");
  const ownedPrimary = lifeState.homes.find((home) => home.is_primary) ?? lifeState.homes[0];
  const primaryHome = primaryRental ? {
    id: primaryRental.home_id,
    name: primaryRental.name,
    location: primaryRental.location,
    prestige: primaryRental.prestige,
    visual_style: primaryRental.visual_style,
    allowed_slots: primaryRental.allowed_slots,
  } : ownedPrimary;
  const residenceFurnishings = primaryRental ? wealthState.rental_furnishings : lifeState.furnishings;
  const legacyRoomItems = residenceFurnishings.filter((piece) => piece.home_id === primaryHome?.id).map((piece) => ({
    instanceId: String(piece.possession_id), name: piece.name, visualStyle: piece.visual_style, slot: piece.slot_type,
  }));
  const ownedCatalogIds = new Set(
    lifeState.possessions.map((item) => item.possession_catalog_id),
  );
  const homeCatalogIds = new Set(lifeState.homes.map((home) => home.home_catalog_id));
  const ownedVehicleCatalogIds = new Set(vehicleState.vehicles.map((vehicle) => vehicle.vehicle_catalog_id));
  const ambition = ambitionProgress(aspiration, {
    hasJob: Boolean(player.employment),
    shifts: Math.floor((player.employment?.experience_points ?? 0) / 10),
    possessions: lifeState.possessions.length,
    placedItems: roomState?.placements.length ?? residenceFurnishings.length,
    regionsVisited: 1,
    fishDiscovered: fishingState?.collection.length ?? 0,
    friends: lifeState.friends.length,
    ownsUpgradedHome: lifeState.homes.some((home) => home.visual_style !== "apartment") || Boolean(primaryRental),
    ownsBusiness: wealthState.businesses.length > 0,
    completedCollections: wealthState.collections.filter((collection) => collection.owned_count >= collection.item_count).length,
    reputation: lifeState.profile.reputation,
  });
  const saveProfile = (dismissed = lifeState.profile.onboarding_dismissed) =>
    action(
      "update_character_profile",
      {
        p_display_name: displayName,
        p_biography: biography,
        p_skin_tone: avatar.skin,
        p_hairstyle: avatar.hair,
        p_hair_colour: avatar.hairColour,
        p_facial_appearance: avatar.facial,
        p_outfit: avatar.outfit,
        p_accessory: avatar.accessory,
        p_background: avatar.background,
        p_aspiration: aspiration,
        p_show_possessions_publicly: showPossessions,
        p_onboarding_dismissed: dismissed,
        p_idempotency_key: actionKey(),
      },
      dismissed ? "Your profile has been saved." : "Your look has been saved.",
    );
  return (
    <div className={`page-stack life-page life-view-${section}`}>
      {section === "home" && !lifeState.profile.onboarding_dismissed && (
        <section className="life-guide">
          <div>
            <span>YOUR FIRST DAY</span>
            <strong>You already have a place to live.</strong>
            <p>Earn or spend a little money, choose something for your room, then decide what kind of life you want to build.</p>
          </div>
          <button className="button button-ghost" onClick={() => void saveProfile(true)} disabled={busy}>Got it</button>
        </section>
      )}
      <Header
        eyebrow="Your character, home and progress"
        title="My Life"
        detail={section === "home" ? "Your home and belongings." : undefined}
        aside={<span className="life-reputation"><ShieldCheck size={15} /> {lifeState.profile.reputation} reputation</span>}
      />
      <ContextNav label="My Life sections" active={section} navigate={(next) => navigate("life", next)} items={[{ id: "home", text: "My Home" }, { id: "character", text: "Character & Style" }, { id: "garage", text: "Garage" }, { id: "properties", text: "Properties" }, { id: "furnishings", text: "Furnishings" }, { id: "collections", text: "Possessions" }, { id: "fish-inventory", text: "Retained fish" }, { id: "fishing-journal", text: "Fishing Journal" }, { id: "goals", text: "Goals" }]} />
      {section === "fish-inventory" && <FishExchange view="inventory" friends={lifeState.friends} balance={player.account.balance_cents} travelling={Boolean(fishingState?.active_journey)} busy={busy} action={action} actionKey={actionKey} navigateOther={() => navigate("world", "fish-market")} />}
      {roomAccessError && <p role="status">{roomAccessError}</p>}

      {fishingState && section === "fishing-journal" && <FishingJournal collection={fishingState.collection} showPublic={fishingState.show_collection_publicly} onTogglePublic={(visible) => void action("set_fishing_collection_visibility", { p_visible: visible, p_idempotency_key: actionKey() }, visible ? "Your fishing totals are now public." : "Your fishing journal is private.")} />}

      <section className="life-identity">
        <div className="life-character-preview"><CitizenAvatar avatar={avatar} name={displayName} /><span><small>CURRENT ASPIRATION</small><strong>{aspirationOptions.find((option) => option.id === aspiration)?.title}</strong></span></div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveProfile();
          }}
        >
          <label>Display name<input value={displayName} minLength={3} maxLength={32} onChange={(event) => setDisplayName(event.target.value)} /></label>
          <label>Your story<textarea value={biography} maxLength={500} placeholder="Tell other citizens what you care about…" onChange={(event) => setBiography(event.target.value)} /></label>
          <fieldset className="character-parts"><legend>Appearance</legend>{(Object.keys(avatarOptions) as Array<keyof PreviewAvatar>).map((key) => <div className="avatar-option-row" key={key}><span>{titleCase(key.replace(/([A-Z])/g, "_$1"))}</span><div>{avatarOptions[key].map((value) => <button type="button" key={value} className={avatar[key] === value ? "selected" : ""} aria-pressed={avatar[key] === value} onClick={() => setAvatar((current) => ({ ...current, [key]: value }))}>{titleCase(value)}</button>)}</div></div>)}</fieldset>
          <fieldset className="aspiration-picker"><legend>Your aspiration</legend>{aspirationOptions.map((option) => <button type="button" key={option.id} className={aspiration === option.id ? "selected" : ""} aria-pressed={aspiration === option.id} onClick={() => setAspiration(option.id)}><strong>{option.title}</strong><span>{option.detail}</span></button>)}</fieldset>
          <label className="check-row"><input type="checkbox" checked={showPossessions} onChange={(event) => setShowPossessions(event.target.checked)} /> Show my collection on my public profile</label>
          <label className="check-row"><input type="checkbox" checked={showVehicles} onChange={(event) => {
            const visible = event.target.checked;
            setShowVehicles(visible);
            void action("set_garage_visibility", { p_show_vehicles_publicly: visible, p_idempotency_key: actionKey() }, visible ? "Your garage is visible on your public profile." : "Your garage is now private.");
          }} /> Show my garage on my public profile</label>
          <label>Who may visit my home
            <select value={homeAccess} onChange={(event) => {
              const access = event.target.value as LifeState["profile"]["home_access"];
              setHomeAccess(access);
              void action("set_home_access", { p_home_access: access, p_idempotency_key: actionKey() }, "Your home visit privacy has been updated.");
            }}>
              <option value="public">Every citizen</option>
              <option value="friends">Friends only</option>
              <option value="private">Private</option>
            </select>
          </label>
          <button className="button button-gold" disabled={busy}>Save my profile</button>
        </form>
      </section>

      {primaryHome && (section === "home" || section === "decorate") && (
        <section className="my-room-section">
          {roomState && section === "decorate" ? <PersistentRoom room={roomState} possessions={lifeState.possessions} action={action} actionKey={actionKey}
              onSaved={alternateRoom ? setAlternateRoom : undefined} />
            : <><RoomView title={primaryHome.name} tier={roomState?.tier ?? roomTier(primaryHome.visual_style)} style={roomState?.style_id ?? "sunlit"}
                inventory={roomState ? roomItems(roomState) : legacyRoomItems} placements={roomState?.placements ?? staticRoomPlacements(legacyRoomItems)} />
              {!roomState && <p className="home-availability">Room editing becomes available when the shared world has the room-layout migration.</p>}</>}
          <div className="home-room-links">
            {alternateRoom && <button className="button button-ghost" onClick={() => setAlternateRoom(null)}>Back to my residence</button>}
            {roomState && <button className={"button " + (section === "decorate" ? "button-ghost" : "button-gold")} onClick={() => navigate("life", section === "decorate" ? "home" : "decorate")}>{section === "decorate" ? "Room preview" : "Decorate"}</button>}
            <button className="button button-ghost" onClick={() => navigate("life", "furnishings")}>Find furnishings</button>
          </div>
          {section === "decorate" && roomState && !lifeState.possessions.some((item) => footprints[item.visual_style]) && <div className="home-starters" aria-label="Starter furnishings">
            {lifeState.shop.filter((item) => ["window_plant", "patchwork_bed", "clay_vase"].includes(item.code)).map((item) =>
              <article key={item.id}>
                <div className="home-shop-art"><FurnitureArtwork assetId={item.visual_style} /></div>
                <h3>{item.name}</h3><p>{money(item.price_cents)} · system stock</p>
                <button className="button button-gold" disabled={busy || item.remaining_quantity === 0 || player.account.balance_cents < item.price_cents}
                  onClick={() => void action("purchase_possession", { p_possession_catalog_id: item.id, p_idempotency_key: actionKey() }, `${item.name} is ready to place.`)}>
                  {item.remaining_quantity === 0 ? "Sold out" : player.account.balance_cents < item.price_cents ? "Keep saving" : "Buy furnishing"}
                </button>
              </article>
            )}
          </div>}
        </section>
      )}

      <section className="life-section garage-section">
        <div className="section-title"><div><p>YOUR GARAGE</p><h2>{vehicleState.vehicles.length ? "Choose how you arrive" : "Room for a first set of wheels"}</h2></div><CarFront /></div>
        <p className="section-intro">Your active vehicle leads your public garage when sharing is enabled. Listed vehicles stay safely locked until sold or withdrawn.</p>
        <div className="vehicle-grid owned-vehicle-grid">
          {vehicleState.vehicles.map((vehicle) => {

            return <article key={vehicle.id} className={`vehicle-card vehicle-${vehicle.visual_style} ${vehicle.is_active ? "active" : ""}`}>
              <VehiclePicture visualId={vehicle.visual_style} category={vehicle.category} />
              <span>{titleCase(vehicle.category)} · {vehicle.prestige} prestige</span>
              <h3>{vehicle.name}</h3><p>{vehicle.description}</p>
              <small>{vehicle.is_active ? "Active vehicle" : vehicle.transfer_locked ? "Listed for resale" : `Acquired ${dateTime(vehicle.acquired_at)}`}</small>
              <button className="button button-ghost" disabled={busy || vehicle.is_active || vehicle.transfer_locked} onClick={() => void action("set_active_vehicle", { p_vehicle_id: vehicle.id, p_idempotency_key: actionKey() }, `${vehicle.name} is now your active vehicle.`)}>{vehicle.is_active ? "Currently active" : "Make active"}</button>
              <form onSubmit={(event) => {
                event.preventDefault();
                const price = scToCents(new FormData(event.currentTarget).get("price"));
                void action("list_vehicle_for_resale", { p_vehicle_id: vehicle.id, p_price_cents: price, p_idempotency_key: actionKey() }, `${vehicle.name} is listed for resale.`);
              }}>
                <label>Resale price (SC)<input name="price" type="number" min="100" max="1000000" step="0.01" defaultValue={centsToSC(vehicle.price_cents)} /></label>
                <button className="button button-ghost" disabled={busy || vehicle.transfer_locked}>List vehicle</button>
              </form>
            </article>;
          })}
          {!vehicleState.vehicles.length && <Empty text="Your starter accommodation is secure. A vehicle is an optional ambition, not a participation requirement." />}
        </div>
      </section>

      <section className="life-section dealership-section">
        <div className="section-title"><div><p>ASTER CIVIC MOTORS</p><h2>Founding vehicle editions</h2></div><span>Finite dealership stock</span></div>
        <p className="section-intro">Seven distinct models form a clear progression from everyday mobility to limited design pieces. Dealership payments move into public funds; sold-out editions remain available only if citizens resell them.</p>
        <div className="vehicle-grid">
          {vehicleState.catalog.map((vehicle) => {
            const owned = ownedVehicleCatalogIds.has(vehicle.id);
            const soldOut = vehicle.remaining_quantity < 1;

            return <article key={vehicle.id} className={`vehicle-card vehicle-${vehicle.visual_style}`}>
              <VehiclePicture visualId={vehicle.visual_style} category={vehicle.category} />
              <span>Tier {vehicle.tier} · {titleCase(vehicle.category)}</span>
              <h3>{vehicle.name}</h3><p>{vehicle.description}</p>
              <small>{vehicle.remaining_quantity} of {vehicle.edition_size} remain · {vehicle.prestige} prestige</small>
              <strong>{money(vehicle.price_cents)}</strong>
              <button className="button button-gold" disabled={busy || owned || soldOut || player.account.balance_cents < vehicle.price_cents} onClick={() => {
                if (window.confirm(`Purchase ${vehicle.name} for ${money(vehicle.price_cents)}?`)) void action("purchase_vehicle", { p_vehicle_catalog_id: vehicle.id, p_idempotency_key: actionKey() }, `${vehicle.name} is waiting in your garage.`);
              }}>{owned ? "In your garage" : soldOut ? "Edition sold out" : player.account.balance_cents < vehicle.price_cents ? "Keep saving" : "Purchase vehicle"}</button>
            </article>;
          })}
        </div>
      </section>

      <section className="life-section vehicle-resale-section">
        <div className="section-title"><div><p>VEHICLE EXCHANGE</p><h2>Citizen-owned vehicles</h2></div><RefreshCcw /></div>
        <p className="section-intro">Each listing is a real owned vehicle. Settlement transfers existing money to the seller and market tax to the treasury.</p>
        <div className="vehicle-grid">
          {vehicleState.resale_market.map((listing) => {
            const mine = listing.seller_citizen_id === player.citizen.id;
            const owned = ownedVehicleCatalogIds.has(listing.vehicle_catalog_id);

            return <article key={listing.id} className={`vehicle-card vehicle-${listing.visual_style}`}>
              <VehiclePicture visualId={listing.visual_style} category={listing.category} />
              <span>{titleCase(listing.category)} · sold by {listing.seller_username}</span>
              <h3>{listing.name}</h3><p>{listing.description}</p><strong>{money(listing.price_cents)}</strong>
              {mine ? <button className="button button-ghost" disabled={busy} onClick={() => void action("cancel_vehicle_resale_listing", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, `${listing.name} returned to your garage.`)}>Cancel listing</button>
                : <button className="button button-ghost" disabled={busy || owned || player.account.balance_cents < listing.price_cents} onClick={() => {
                  if (window.confirm(`Buy ${listing.name} from ${listing.seller_username} for ${money(listing.price_cents)}?`)) void action("buy_vehicle_resale_listing", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, `${listing.name} transferred to your garage.`);
                }}>{owned ? "Model already owned" : player.account.balance_cents < listing.price_cents ? "Not enough money" : "Buy vehicle"}</button>}
            </article>;
          })}
          {!vehicleState.resale_market.length && <Empty text="No citizens have listed a vehicle right now." />}
        </div>
      </section>

      {!!vehicleState.history.length && <section className="life-section vehicle-history">
        <div className="section-title"><div><p>VEHICLE HISTORY</p><h2>Your recent garage transactions</h2></div><ScrollText /></div>
        <div className="compact-list">{vehicleState.history.map((entry) => <div key={entry.id}><span><strong>{entry.name}</strong><small>{entry.purchased ? "Purchased from" : "Sold to"} {entry.counterparty} · {dateTime(entry.created_at)}</small></span><strong>{entry.purchased ? "−" : "+"}{money(entry.purchased ? entry.gross_cents : entry.gross_cents - entry.tax_cents)}</strong></div>)}</div>
      </section>}

      <section className="life-section property-portfolio">
        <div className="section-title"><div><p>YOUR PROPERTY</p><h2>Homes, investments and tenancies</h2></div><House /></div>
        <p className="section-intro">Your starter apartment is always yours to return to. A property must not be your primary home or occupied before you can sell it or advertise it for weekly rent.</p>
        <div className="home-catalog-grid">
          {lifeState.homes.map((home) => {
            const saleListing = wealthState.property_listings.find((listing) => listing.home_id === home.id);
            const rentalListing = wealthState.rental_listings.find((listing) => listing.home_id === home.id);
            const tenancy = wealthState.rental_agreements.find((agreement) => agreement.home_id === home.id && agreement.status !== "ended");
            const starter = home.code === "starter_apartment";
            return <article key={home.id} className={`home-card home-${home.visual_style}`}>
              <BuildingPicture visualId={home.visual_style} />
              <span>{home.is_primary ? "PRIMARY RESIDENCE" : tenancy ? `RENTED TO ${tenancy.tenant_name}` : saleListing ? "FOR SALE" : rentalListing ? "FOR RENT" : "OWNED"}</span>
              <h3>{home.name}</h3><p>{home.location} · acquired {dateTime(home.acquired_at)}</p>
              {primaryRoom && !saleListing && !rentalListing && !tenancy && <button className="button button-ghost" disabled={busy} onClick={() => void openPropertyRoom(home.id)}>Enter this home</button>}
              {!home.is_primary && !saleListing && !rentalListing && !tenancy && <button className="button button-gold" disabled={busy} onClick={() => void action("relocate_primary_residence", { p_home_id: home.id, p_idempotency_key: actionKey() }, `${home.name} is now your primary residence; your current location is unchanged.`)}>Make primary residence</button>}
              {!home.is_primary && !starter && !saleListing && !rentalListing && !tenancy && <div className="property-actions">
                <form onSubmit={(event) => { event.preventDefault(); const price = scToCents(new FormData(event.currentTarget).get("price")); void action("list_property_for_sale", { p_home_id: home.id, p_asking_price_cents: price, p_idempotency_key: actionKey() }, `${home.name} is listed for sale.`); }}>
                  <label>Asking price (SC)<input name="price" type="number" min="100" max="10000000" step="0.01" defaultValue="10000.00" required /></label><button className="button button-ghost" disabled={busy}>List for sale</button>
                </form>
                <form onSubmit={(event) => { event.preventDefault(); const rent = scToCents(new FormData(event.currentTarget).get("rent")); void action("list_property_for_rent", { p_home_id: home.id, p_weekly_rent_cents: rent, p_idempotency_key: actionKey() }, `${home.name} is available for weekly rent.`); }}>
                  <label>Weekly rent (SC)<input name="rent" type="number" min="1" max="100000" step="0.01" defaultValue="250.00" required /></label><button className="button button-ghost" disabled={busy}>Advertise rental</button>
                </form>
              </div>}
              {saleListing && <button className="button button-ghost" disabled={busy} onClick={() => void action("cancel_property_listing", { p_listing_id: saleListing.id, p_idempotency_key: actionKey() }, "Property sale listing cancelled.")}>Cancel sale listing</button>}
              {rentalListing && <button className="button button-ghost" disabled={busy} onClick={() => void action("cancel_rental_listing", { p_listing_id: rentalListing.id, p_idempotency_key: actionKey() }, "Rental advertisement cancelled.")}>Cancel rental listing</button>}
            </article>;
          })}
        </div>
      </section>

      <section className="life-section property-market">
        <div className="section-title"><div><p>CITIZEN PROPERTY EXCHANGE</p><h2>Homes offered by real owners</h2></div><Landmark /></div>
        <p className="section-intro">Each deed is unique. Settlement locks the listing, ownership and accounts together; market tax is recorded in the public ledger.</p>
        <div className="home-catalog-grid">
          {wealthState.property_listings.map((listing) => {
            const mine = listing.seller_citizen_id === player.citizen.id;
            return <article key={listing.id} className={`home-card home-${listing.visual_style}`}><BuildingPicture visualId={listing.visual_style} /><span>PLAYER LISTING · {listing.location}</span><h3>{listing.name}</h3><p>{listing.description}</p><small>Sold by {listing.seller_name}</small><strong>{money(listing.asking_price_cents)}</strong>{mine ? <button className="button button-ghost" disabled={busy} onClick={() => void action("cancel_property_listing", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, "Property sale listing cancelled.")}>Cancel listing</button> : <button className="button button-gold" disabled={busy || player.account.balance_cents < listing.asking_price_cents} onClick={() => { if (window.confirm(`Buy ${listing.name} from ${listing.seller_name} for ${money(listing.asking_price_cents)}?`)) void action("buy_property_listing", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, `${listing.name} deed transferred to you.`); }}>{player.account.balance_cents < listing.asking_price_cents ? "Keep saving" : "Buy property"}</button>}</article>;
          })}
          {!wealthState.property_listings.length && <Empty text="No citizen-owned property is for sale right now." />}
        </div>
      </section>

      <section className="life-section rental-market">
        <div className="section-title"><div><p>RENTAL MARKET</p><h2>A home without buying a deed</h2></div><Building2 /></div>
        <p className="section-intro">Rent is due every seven days in UTC. There is no deposit. A missed payment receives one 24-hour retry; a second failed attempt ends the agreement and your possessions return to your collection.</p>
        <div className="home-catalog-grid">
          {wealthState.rental_listings.map((listing) => {
            const mine = listing.landlord_citizen_id === player.citizen.id;
            return <article key={listing.id} className={`home-card home-${listing.visual_style}`}><BuildingPicture visualId={listing.visual_style} /><span>{listing.location} · {listing.prestige} prestige</span><h3>{listing.name}</h3><p>{listing.description}</p><small>Landlord: {listing.landlord_name}</small><strong>{money(listing.weekly_rent_cents)} / 7 days</strong>{mine ? <button className="button button-ghost" disabled={busy} onClick={() => void action("cancel_rental_listing", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, "Rental advertisement cancelled.")}>Cancel advertisement</button> : <button className="button button-gold" disabled={busy} onClick={() => { if (window.confirm(`Rent ${listing.name} for ${money(listing.weekly_rent_cents)} every seven days?`)) void action("rent_property", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, `${listing.name} is now your rented home.`); }}>Rent this home</button>}</article>;
          })}
          {!wealthState.rental_listings.length && <Empty text="No player-owned homes are available for rent right now." />}
        </div>
        <div className="compact-list rental-obligations">{wealthState.rental_agreements.filter((agreement) => agreement.status !== "ended").map((agreement) => {
          const tenant = agreement.tenant_citizen_id === player.citizen.id;
          return <div key={agreement.id}><span><strong>{agreement.name} · {agreement.status === "delinquent" ? "Payment retry due" : tenant ? "Your tenancy" : `Tenant: ${agreement.tenant_name}`}</strong><small>{money(agreement.weekly_rent_cents)} due {dateTime(agreement.next_due_at)} · {tenant ? `landlord ${agreement.landlord_name}` : "income depends on this real tenant paying"}</small></span><span className="button-stack">{tenant && primaryRoom && <button className="button button-ghost" disabled={busy} onClick={() => void openPropertyRoom(agreement.home_id)}>Enter rented home</button>}{tenant && <button className="button button-gold" disabled={busy || player.account.balance_cents < agreement.weekly_rent_cents} onClick={() => void action("pay_rent", { p_agreement_id: agreement.id, p_idempotency_key: actionKey() }, `Paid ${money(agreement.weekly_rent_cents)} rent to ${agreement.landlord_name}.`)}>{player.account.balance_cents < agreement.weekly_rent_cents ? "Not enough money" : "Pay upcoming rent"}</button>}{tenant && !agreement.is_primary && <button className="button button-ghost" disabled={busy} onClick={() => void action("relocate_primary_residence", { p_home_id: agreement.home_id, p_idempotency_key: actionKey() }, `${agreement.name} is now your primary residence; your current location is unchanged.`)}>Make primary</button>}<button className="button button-ghost" disabled={busy} onClick={() => void action("end_rental_agreement", { p_agreement_id: agreement.id, p_idempotency_key: actionKey() }, "Rental agreement ended; personal possessions remain yours.")}>End agreement</button></span></div>;
        })}</div>
      </section>

      <section className="life-section properties-catalog">
        <div className="section-title"><div><p>HOUSING</p><h2>Find your next home</h2></div><span>Government deed office</span></div>
        <p className="section-intro">Your starter apartment is free. Better homes are long-term goals paid from your money into government funds.</p>
        <div className="home-catalog-grid">
          {lifeState.home_catalog.map((home) => {
            const owned = homeCatalogIds.has(home.id);
            const ownedHome = lifeState.homes.find((entry) => entry.home_catalog_id === home.id);
            return (
              <article key={home.id} className={`home-card home-${home.visual_style}`}>
                <BuildingPicture visualId={home.visual_style} />
                <span>{home.location} · {home.prestige} prestige</span>
                <h3>{home.name}</h3><p>{home.description}</p>
                <strong>{home.price_cents ? money(home.price_cents) : "Included"}</strong>
                {home.price_cents > 0 && <small>{home.remaining_supply ?? 0} of {home.founding_supply ?? 0} system-owned deeds remain</small>}
                {owned ? (
                  <button className="button button-ghost" disabled={ownedHome?.is_primary || busy} onClick={() => ownedHome && void action("set_primary_home", { p_home_id: ownedHome.id, p_idempotency_key: actionKey() }, `${home.name} is now your main home.`)}>{ownedHome?.is_primary ? "Current home" : "Make this home"}</button>
                ) : (
                  <button className="button button-gold" disabled={busy || (home.remaining_supply ?? 0) < 1 || player.account.balance_cents < home.price_cents} onClick={() => {
                    if (window.confirm(`Buy ${home.name} for ${money(home.price_cents)}?`)) void action("purchase_home", { p_home_catalog_id: home.id, p_idempotency_key: actionKey() }, `${home.name} is yours.`);
                  }}>{(home.remaining_supply ?? 0) < 1 ? "System deeds sold out" : player.account.balance_cents < home.price_cents ? "Keep saving" : "Buy home"}</button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {section === "furnishings" && <section className="life-section player-shops">
        <div className="section-title"><div><p>PLAYER-OWNED SHOPS</p><h2>Made and sold in Aster</h2></div><Store /></div>
        <p className="section-intro">Buy real goods from local shops and collect them in the shop’s region.</p>
        {geography && <label className="commerce-region">Shop region <select value={shopRegion} onChange={(event) => setShopRegion(Number(event.target.value))}>
          <option value={0}>All regions</option>
          {geography.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
        </select></label>}
        <div className="possession-grid">
          {lifeState.shop_listings.filter((listing) => !shopRegion ||
            geography?.businesses.some((business) => business.id === listing.business_id && business.region_id === shopRegion)).map((listing) => {
            const owned = ownedCatalogIds.has(listing.product_id);
            const mine = listing.owner_citizen_id === player.citizen.id;
            const regionId = geography?.businesses.find((business) => business.id === listing.business_id)?.region_id;
            const region = geography?.regions.find((item) => item.id === regionId);
            const remote = !!region && region.id !== geography?.location.current_region_id;
            return <article key={listing.id} id={"shop-" + listing.id} tabIndex={-1} className={`possession-card item-${listing.visual_style}`}>
              {footprints[listing.visual_style] ? <div className="home-shop-art"><FurnitureArtwork assetId={listing.visual_style} /></div> : <CataloguePossession visualId={listing.visual_style} />}
              <span>{listing.system_operated ? "SYSTEM FALLBACK" : "PLAYER SHOP"} · {listing.remaining_quantity} left</span>
              <h3>{listing.product_name}</h3><p>{listing.description}</p>
              <small>{listing.system_operated ? listing.business_name : <a href={businessPath(listing.business_id)}>{listing.business_name}</a>}{region && ` · ${region.name}`}</small>
              <strong>{money(listing.unit_price_cents)}</strong>
              {mine ? <button className="button button-ghost" disabled={busy} onClick={() => void action("cancel_consumer_listing",
                { p_listing_id: listing.id, p_idempotency_key: actionKey() }, "Listing closed. Unsold stock is available again.")}>Close listing</button>
                : remote && !owned ? <a className="button button-ghost" href={`#/town/travel/region-${regionId}`}>Travel to collect</a>
                : <button className="button button-gold" disabled={owned || busy || player.account.balance_cents < listing.unit_price_cents}
                onClick={() => { if (window.confirm(`Buy ${listing.product_name} from ${listing.business_name} for ${money(listing.unit_price_cents)}?`)) void action("buy_consumer_product", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, `${listing.product_name} is now yours.`); }}>
                {owned ? "Owned" : player.account.balance_cents < listing.unit_price_cents ? "Not enough money" : "Buy from shop"}
              </button>}
            </article>;
          })}
          {!lifeState.shop_listings.some((listing) => !shopRegion ||
            geography?.businesses.some((business) => business.id === listing.business_id && business.region_id === shopRegion)) &&
              <Empty text="No shops have stock in this selection." />}
        </div>
      </section>}

      {section === "furnishings" && <section className="life-section resale-shop">
        <div className="section-title"><div><p>SECOND-HAND MARKET</p><h2>Give good things another home</h2></div><RefreshCcw /></div>
        <div className="possession-grid">
          {lifeState.resale_market.map((listing) => {
            const mine = listing.seller_citizen_id === player.citizen.id;
            const owned = ownedCatalogIds.has(listing.product_id);
            return <article key={listing.id} className={`possession-card item-${listing.visual_style}`}>
              {footprints[listing.visual_style] ? <div className="home-shop-art"><FurnitureArtwork assetId={listing.visual_style} /></div> : <CataloguePossession visualId={listing.visual_style} />}<span>SECOND-HAND · {listing.seller_username}</span>
              <h3>{listing.product_name}</h3><p>{listing.description}</p><strong>{money(listing.price_cents)}</strong>
              {mine ? <button className="button button-ghost" disabled={busy} onClick={() => void action("cancel_resale_listing", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, "Your item is back in your collection.")}>Cancel listing</button>
                : <button className="button button-ghost" disabled={owned || busy || player.account.balance_cents < listing.price_cents}
                    onClick={() => { if (window.confirm(`Buy second-hand ${listing.product_name} for ${money(listing.price_cents)}?`)) void action("buy_resale_listing", { p_listing_id: listing.id, p_idempotency_key: actionKey() }, `${listing.product_name} transferred to you.`); }}>
                    {owned ? "Owned" : "Buy second-hand"}</button>}
            </article>;
          })}
          {!lifeState.resale_market.length && <Empty text="No second-hand items are listed." />}
        </div>
      </section>}

      {section === "collections" && <section className="life-section collection-actions">
        <div className="section-title"><div><p>YOUR COLLECTION</p><h2>Resell or share what you own</h2></div><Package /></div>
        <p className="section-intro">Placed furniture must be removed from its room first. A pending listing or gift locks the item until it is resolved.</p>
        <div className="collection-manage-grid">
          {lifeState.possessions.map((item) => <details key={item.id} className={`collection-item item-${item.visual_style}`}>
            <summary><Package size={16} /><span><strong>{item.name}</strong><small>{item.furnished ? "In your home" : item.transfer_locked ? "Transfer pending" : "Available"}</small></span></summary>
            <form onSubmit={(event) => {
              event.preventDefault();
              const price = scToCents(new FormData(event.currentTarget).get("price"));
              void action("list_possession_for_resale", { p_possession_id: item.id, p_price_cents: price, p_idempotency_key: actionKey() }, `${item.name} is listed second-hand.`);
            }}>
              <label>Resale price (SC)<input name="price" type="number" min="1" step="0.01" defaultValue={centsToSC(Math.max(100, item.price_cents))} /></label>
              <button className="button button-ghost" disabled={busy || item.furnished || item.transfer_locked}>List for resale</button>
            </form>
            <form onSubmit={(event) => {
              event.preventDefault(); const data = new FormData(event.currentTarget);
              void action("offer_possession_gift", { p_possession_id: item.id, p_recipient_citizen_id: Number(data.get("recipient")), p_message: String(data.get("message")), p_idempotency_key: actionKey() }, `Gift offered to your friend.`);
            }}>
              <label>Gift to<select name="recipient" required><option value="">Choose a friend</option>{lifeState.friends.map((friend) => <option key={friend.citizen_id} value={friend.citizen_id}>{friend.display_name}</option>)}</select></label>
              <label>Message<input name="message" maxLength={160} placeholder="A short note" /></label>
              <button className="button button-ghost" disabled={busy || item.furnished || item.transfer_locked || !lifeState.friends.length}>Offer gift</button>
            </form>
            {wealthState.showcases.some((entry) => entry.possession_id === item.id) ? <button className="button button-ghost" disabled={busy} onClick={() => void action("set_possession_showcase", { p_possession_id: item.id, p_position: 1, p_show: false, p_idempotency_key: actionKey() }, `${item.name} removed from your public showcase.`)}>Remove from showcase</button> : <button className="button button-ghost" disabled={busy || wealthState.showcases.length >= 6} onClick={() => void action("set_possession_showcase", { p_possession_id: item.id, p_position: wealthState.showcases.length + 1, p_show: true, p_idempotency_key: actionKey() }, `${item.name} added to your public showcase.`)}>Show on profile</button>}
          </details>)}
        </div>
        <div className="compact-list collection-progress">{wealthState.collections.map((collection) => <div key={collection.collection_code}><span><strong>{titleCase(collection.collection_code)}</strong><small>{collection.item_names.join(" · ")}</small></span><strong>{collection.owned_count}/{collection.item_count}</strong></div>)}</div>
        <div className="gift-inbox">
          {lifeState.gifts.filter((gift) => gift.recipient_citizen_id === player.citizen.id && gift.status === "pending").map((gift) => <article key={gift.id}>
            <span><strong>{gift.sender_username} offered {gift.product_name}</strong><small>{gift.message || "No message included."}</small></span>
            <div><button className="button button-gold" disabled={busy} onClick={() => void action("respond_to_possession_gift", { p_gift_id: gift.id, p_accept: true, p_idempotency_key: actionKey() }, `${gift.product_name} added to your collection.`)}>Accept</button>
            <button className="button button-ghost" disabled={busy} onClick={() => void action("respond_to_possession_gift", { p_gift_id: gift.id, p_accept: false, p_idempotency_key: actionKey() }, "Gift declined.")}>Decline</button></div>
          </article>)}
        </div>
      </section>}

      {section === "furnishings" && <section className="life-section town-shop">
        <div className="section-title"><div><p>TOWN SHOP · SYSTEM PROVIDED</p><h2>Things for you and your home</h2></div><ShoppingBag /></div>
        <p className="section-intro">Only essentials not yet made by players remain here. Player-producible goods have moved into the shops above.</p>
        <div className="possession-grid">
          {lifeState.shop.map((item) => {
            const owned = ownedCatalogIds.has(item.id);
            return <article key={item.id} className={`possession-card item-${item.visual_style}`}>{footprints[item.visual_style] ? <div className="home-shop-art"><FurnitureArtwork assetId={item.visual_style} /></div> : <CataloguePossession visualId={item.visual_style} />}<span>{titleCase(item.category)}{item.slot_type ? ` · ${titleCase(item.slot_type)}` : ""}</span><h3>{item.name}</h3><p>{item.description}</p>{item.edition_size != null && <small>{item.collection_code ? "Limited edition" : "Finite system stock"} · {item.remaining_quantity} of {item.edition_size} remain</small>}<strong>{money(item.price_cents)}</strong><button className="button button-ghost" disabled={owned || busy || item.remaining_quantity === 0 || player.account.balance_cents < item.price_cents} onClick={() => { if (window.confirm(`Buy ${item.name} for ${money(item.price_cents)}?`)) void action("purchase_possession", { p_possession_catalog_id: item.id, p_idempotency_key: actionKey() }, `${item.name} added to your collection.`); }}>{owned ? "Owned" : item.remaining_quantity === 0 ? "Edition sold out" : player.account.balance_cents < item.price_cents ? "Not enough money" : "Buy item"}</button></article>;
          })}
        </div>
      </section>}

      {!!lifeState.purchase_history.length && <section className="life-section purchase-history">
        <div className="section-title"><div><p>PURCHASE HISTORY</p><h2>Your recent purchases</h2></div><ScrollText /></div>
        <div className="compact-list">{lifeState.purchase_history.map((entry) => <div key={`${entry.kind}-${entry.id}`}><span><strong>{entry.product_name}</strong><small>{titleCase(entry.kind)} · {entry.counterparty} · {dateTime(entry.created_at)}</small></span><strong>{money(entry.gross_cents)}</strong></div>)}</div>
      </section>}

      <section className="life-section goals-section">
        <div className="section-title"><div><p>PERSONAL AMBITION</p><h2>{ambition.title}</h2><span>{ambition.summary}</span></div><span>{ambition.milestones.filter((item) => item.complete).length}/{ambition.milestones.length} milestones</span></div>
        <div className="ambition-path">{ambition.milestones.map((item) => <button key={item.code} className={item.complete ? "complete" : ""} disabled={item.complete} onClick={() => navigate(...ambitionRoutes[item.target])}><i>{item.complete ? "✓" : "→"}</i><span><strong>{item.title}</strong><small>{item.detail}</small></span><ChevronRight /></button>)}</div>
        <p className="section-intro">Change ambition without penalty in Character &amp; Style. Milestones use authoritative ownership, work, friendship, fishing and business records; they grant no currency.</p>
        <div className="section-title"><div><p>NEARBY NEXT STEPS</p><h2>A small focus for now</h2></div></div>
      </section>
    </div>
  );
}

function Marketplace({ player, world, geography, personalContext, busy, action, actionKey, target, navigate }: PageProps & { target: string; navigate: Navigate }) {
  const [selectedId, setSelectedId] = useState(target.startsWith("order-") ? Number(target.slice(6)) : 0);
  const [regionId, setRegionId] = useState(0);
  const orderRegions = new globalThis.Map(geography?.market_orders.map((order) => [order.id, order.region_id] as const));
  const regions = new globalThis.Map(geography?.regions.map((region) => [region.id, region.name] as const));
  const orders = world.market_orders.filter((order) => !regionId || orderRegions.get(order.id) === regionId);
  const selected = orders.find((order) => order.id === selectedId) ?? orders[0];
  const selectedRegion = selected && orderRegions.get(selected.id);
  const remote = Boolean(selectedRegion && selectedRegion !== geography?.location.current_region_id);
  const mine = selected && (selected.seller_citizen_id === player.citizen.id ||
    player.businesses.some((business) => business.id === selected.seller_business_id));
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
        p_unit_price_cents: scToCents(data.get("price")),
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
    <div className="page-stack commerce-exchange">
      <header className="career-header">
        <h1>Marketplace</h1>
        <div className="market-balance"><span>AVAILABLE BALANCE</span><strong>{money(player.account.balance_cents)}</strong></div>
        <p>Buy timber, fibre and other inputs in the listing’s region.</p>
      </header>
      <ContextNav label="Town sections" active="exchange" navigate={(next) => navigate(next === "government" ? "government" : "world", next)} items={townSections} />
      <div className="market-layout">
        <Panel className="order-book">
          <div className="section-title">
            <div>
              <p>SELL ORDERS</p>
              <h2>National order book</h2>
            </div>
            <span className="trust-label">
              {orders.length} open
            </span>
          </div>
          {geography && <label className="commerce-region commerce-exchange-region">Region <select value={regionId} onChange={(event) => setRegionId(Number(event.target.value))}>
            <option value={0}>All regions</option>
            {geography.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
          </select></label>}
          <div className="order-list">
            {orders.map((order) => (
              <button
                key={order.id}
                id={`order-${order.id}`}
                className={selected?.id === order.id ? "selected" : ""}
                aria-pressed={selected?.id === order.id}
                onClick={() => setSelectedId(order.id)}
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
                    {[order.seller_name, regions.get(orderRegions.get(order.id) ?? 0)].filter(Boolean).join(" · ")}{" "}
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
              {remote && !mine ? <a className="button button-ghost" href={`#/town/travel/region-${selectedRegion}`}>Travel to collect</a>
                : <button className="button button-gold" disabled={busy || mine}>{mine ? "Your listing" : "Purchase from this order"}</button>}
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
            Unit price (SC)
            <input
              name="price"
              type="number"
              min="0.01"
              step="0.01"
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

function Businesses({ player, world, geography, lifeState, wealthState, busy, action, actionKey, serverClockOffset = 0 }: PageProps) {
  const { data: commerce, error } = useCommerce(player);
  const [directoryRegion, setDirectoryRegion] = useState(0);
  const regionIds = new globalThis.Map(geography?.businesses.map((business) => [business.id, business.region_id] as const));
  const regionNames = new globalThis.Map(geography?.regions.map((region) => [region.id, region.name] as const));
  const directory = world.businesses.filter((business) => !business.is_system_operated && business.status === "active" &&
    (!directoryRegion || regionIds.get(business.id) === directoryRegion));
  const register = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await action(
      "register_business",
      {
        p_name: String(data.get("name")),
        p_business_type: String(data.get("type")),
        p_plot_id: Number(data.get("plot")) || null,
        p_idempotency_key: actionKey(),
      },
      "Enterprise registered with an operating account and plot.",
    );
  };
  return (
    <div className="page-stack commerce-page">
      <header className="career-header">
        <h1>Businesses</h1>
        <a className="button button-ghost" href="#/life/furnishings">Browse shops</a>
      </header>
      {error && <p role="status">Crew orders and regional sales summaries are unavailable.</p>}
      {!!commerce?.demand.length && <CommercialPulse demand={commerce.demand} regions={geography?.regions ?? []} />}
      <details className="business-form commerce-registration" open={!player.businesses.length || undefined}>
        <summary>Start a business</summary>
        <form onSubmit={register}>
          <p>Register for {money(450_000)}, including {money(350_000)} to get your business running.</p>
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
              <option value="fibre_farm">Fibre farm</option>
              <option value="furniture_maker">Furniture workshop</option>
              <option value="clothier">Clothing studio</option>
              <option value="decorator">Home decoration studio</option>
              <option value="logistics">Logistics company</option>
            </select>
          </label>
          <label>
            Location
            <select name="plot">
              <option value="">First available plot</option>
              {commerce?.plots.map((plot) => <option key={plot.id} value={plot.id}>{plot.region} · {plot.name}</option>)}
            </select>
          </label>
          <button className="button button-gold" disabled={busy || player.account.balance_cents < 450_000}>
            {player.account.balance_cents < 450_000 ? "Keep saving" : "Register business"}
          </button>
        </form>
      </details>
      {!!player.businesses.length && <section className="commerce-operations" aria-label="Your businesses">
        <div className="section-title">
          <div>
            <h2>Your businesses</h2>
          </div>
        </div>
        <div className="owned-grid">
          {player.businesses.map((business) => (
              <BusinessCard
                key={business.id}
                business={business}
                desk={commerce?.owned.find((entry) => entry.id === business.id)}
                clockOffset={serverClockOffset}
                personalBalance={player.account.balance_cents}
                wealth={wealthState?.businesses.find((entry) => entry.id === business.id)}
                recipes={lifeState?.consumer_recipes.filter((recipe) => recipe.business_type === business.business_type) ?? []}
                products={lifeState?.business_products.filter((product) => product.business_id === business.id) ?? []}
                playerInventory={player.inventory}
                busy={busy}
                onPostBatch={(recipe, batches) => action("post_workshop_order",
                  { p_business_id: business.id, p_recipe_id: recipe, p_batches: batches, p_idempotency_key: actionKey() },
                  "Crew batch posted. Your employees can see it in Work.")}
                onCancelBatch={(id) => action("cancel_workshop_order", { p_order_id: id, p_idempotency_key: actionKey() }, "Crew batch cancelled.")}
                onFund={(amount) => action("capitalize_business",
                  { p_business_id: business.id, p_amount_cents: amount, p_idempotency_key: actionKey() },
                  "Moved your money into the business.")}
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
                onManufacture={(recipeId) => action(
                  "manufacture_consumer_product",
                  { p_business_id: business.id, p_recipe_id: recipeId, p_idempotency_key: actionKey() },
                  `${business.name} completed a consumer product run.`,
                )}
                onListProduct={(productId, quantity, price) => action(
                  "list_consumer_product",
                  { p_business_id: business.id, p_possession_catalog_id: productId, p_quantity: quantity, p_unit_price_cents: price, p_idempotency_key: actionKey() },
                  `${business.name} opened a shop listing.`,
                )}
                onDeposit={(resource, quantity) => action(
                  "transfer_resources_to_business",
                  { p_business_id: business.id, p_resource_code: resource, p_quantity: quantity, p_idempotency_key: actionKey() },
                  `${quantity} ${titleCase(resource)} moved into ${business.name}.`,
                )}
                onIdentity={(brand, description, emblem, colour, specialisation) => action(
                  "configure_business_identity",
                  { p_business_id: business.id, p_brand_name: brand, p_description: description, p_emblem: emblem, p_colour: colour, p_specialisation: specialisation, p_idempotency_key: actionKey() },
                  `${business.name} now carries the ${brand} identity.`,
                )}
                onExpand={(type) => action(
                  "expand_business",
                  { p_business_id: business.id, p_expansion_type: type, p_idempotency_key: actionKey() },
                  `${business.name} expanded its ${type} capability.`,
                )}
              />
          ))}
        </div>
      </section>}
      <Panel>
        <div className="section-title">
          <h2>Business directory</h2>
          {geography && <label className="commerce-region">Region <select value={directoryRegion} onChange={(event) => setDirectoryRegion(Number(event.target.value))}>
            <option value={0}>All regions</option>
            {geography.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
          </select></label>}
        </div>
        <div className="enterprise-grid">
          {directory.map((business) => (
            <article key={business.id} id={"enterprise-" + business.id} tabIndex={-1}>
              <BusinessMark industry={business.business_type} />
              <div>
                <h3><a href={businessPath(business.id)}>{business.name}</a></h3>
                <p>
                  {[titleCase(business.business_type), regionNames.get(regionIds.get(business.id) ?? 0)].filter(Boolean).join(" · ")}
                </p>
                {business.employee_count < business.job_slots && <a className="commerce-vacancy-link" href={`#/activities/work/work-${business.id}`}>
                  {business.job_slots - business.employee_count} open {(business.job_slots - business.employee_count) === 1 ? "job" : "jobs"}
                </a>}
              </div>
              {business.owner_citizen_id !== player.citizen.id && <ReportBusiness busy={busy} onReport={(reason) =>
                action("report_business", { p_business_id: business.id, p_reason: reason, p_idempotency_key: actionKey() }, "Business report sent for review.")} />}
            </article>
          ))}
          {!directory.length && <Empty text="No player businesses in this selection." />}
        </div>
      </Panel>
    </div>
  );
}

function BusinessCard({
  business,
  desk,
  clockOffset,
  personalBalance,
  wealth,
  recipes,
  products,
  playerInventory,
  busy,
  onPostBatch,
  onCancelBatch,
  onFund,
  onProduce,
  onList,
  onManufacture,
  onListProduct,
  onDeposit,
  onIdentity,
  onExpand,
}: {
  business: Business;
  desk?: BusinessDesk;
  clockOffset: number;
  personalBalance: number;
  wealth: WealthState["businesses"][number] | undefined;
  recipes: LifeState["consumer_recipes"];
  products: LifeState["business_products"];
  playerInventory: InventoryItem[];
  busy: boolean;
  onPostBatch: (recipe: number, batches: number) => Promise<boolean>;
  onCancelBatch: (id: number) => Promise<boolean>;
  onFund: (cents: number) => Promise<boolean>;
  onProduce: () => Promise<boolean>;
  onList: (
    resource: string,
    quantity: number,
    price: number,
  ) => Promise<boolean>;
  onManufacture: (recipeId: number) => Promise<boolean>;
  onListProduct: (productId: number, quantity: number, price: number) => Promise<boolean>;
  onDeposit: (resource: string, quantity: number) => Promise<boolean>;
  onIdentity: (brand: string, description: string, emblem: string, colour: string, specialisation: string) => Promise<boolean>;
  onExpand: (type: "production" | "retail" | "staffing") => Promise<boolean>;
}) {
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await onList(
      String(data.get("resource")),
      Number(data.get("quantity")),
      scToCents(data.get("price")) ?? 0,
    );
  };
  const available = business.inventory.filter((item) => item.quantity > 0);
  const trade = workshopTrade(business.business_type);
  return (
    <article className="owned-business">
      <header className="commerce-business-header">
        <BusinessMark industry={business.business_type} emblem={wealth?.brand_name ? wealth.emblem : null} colour={wealth?.brand_colour} />
        <div><h3>{business.name}</h3>
          <p>{[titleCase(business.business_type), desk?.region].filter(Boolean).join(" · ")}</p></div>
        <a className="button button-ghost" href={businessPath(business.id)}>Public profile</a>
      </header>
      <dl>
        <div>
          <dt>Operating cash</dt>
          <dd>{money(business.account.balance_cents)}</dd>
        </div>
        <div>
          <dt>Advertised shift wage</dt>
          <dd>{money(business.wage_cents)}</dd>
        </div>
        <div>
          <dt>Staff</dt>
          <dd>{desk ? `${desk.employee_count} of ${business.job_slots} hired` : "—"}</dd>
        </div>
      </dl>
      {desk && <details className="commerce-finance">
        <summary>Cash and payroll</summary>
        <p>{money(desk.one_shift_payroll_cents)} if every current employee works one shift.</p>
        {desk.one_shift_payroll_cents > business.account.balance_cents && <p role="status">Operating cash falls short of one shift per employee.</p>}
        <dl>
          <div><dt>Shop &amp; exchange receipts (30 days)</dt><dd>{money(desk.sales_cents)}</dd></div>
          <div><dt>Cash spent (30 days)</dt><dd>{money(desk.expenses_cents)}</dd></div>
          <div><dt>Spent on wages (30 days)</dt><dd>{money(desk.payroll_cents)}</dd></div>
        </dl>
        <form onSubmit={(event) => {
          event.preventDefault();
          const amount = scToCents(new FormData(event.currentTarget).get("capital"));
          if (amount) void onFund(amount);
        }}>
          <label>From your wallet (SC)<input name="capital" type="number" min="1" max={Math.min(personalBalance, 100_000_000) / 100} step="0.01" required /></label>
          <button className="button button-ghost" disabled={busy || personalBalance < 100}>Add operating cash</button>
        </form>
      </details>}
      {desk && trade && <WorkshopPlanner desk={desk} trade={trade} recipes={recipes} clockOffset={clockOffset} busy={busy}
        onPost={onPostBatch} onCancel={onCancelBatch} />}
      <details className="business-expansion">
        <summary>Brand and expansion</summary>
        <form className="mini-listing" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void onIdentity(String(data.get("brand")), String(data.get("description")), String(data.get("emblem")), String(data.get("colour")), String(data.get("specialisation"))); }}>
          <strong>Shared business identity</strong>
          <input name="brand" minLength={3} maxLength={60} defaultValue={wealth?.brand_name ?? business.name} aria-label="Brand name" required />
          <textarea name="description" maxLength={240} defaultValue={wealth?.description ?? ""} aria-label="Business description" placeholder="What makes this establishment distinctive?" />
          <div><select name="emblem" defaultValue={wealth?.emblem ?? "wheat"} aria-label="Business emblem"><option value="wheat">Wheat</option><option value="oak">Oak</option><option value="hammer">Hammer</option><option value="loom">Loom</option><option value="sun">Sun</option><option value="river">River</option></select><input name="colour" type="color" defaultValue={wealth?.brand_colour ?? "#2f7668"} aria-label="Brand colour" /></div>
          <input name="specialisation" maxLength={60} defaultValue={wealth?.specialisation ?? ""} aria-label="Business specialisation" placeholder="Optional specialisation" />
          <button className="button button-ghost" disabled={busy}>Save identity</button>
        </form>
        <div className="expansion-options">
          {(["production", "retail", "staffing"] as const).map((type) => {
            const level = type === "production" ? wealth?.production_level ?? 0 : type === "retail" ? wealth?.retail_level ?? 0 : wealth?.staffing_level ?? 0;
            const base = type === "production" ? 250000 : type === "retail" ? 180000 : 140000;
            return <button key={type} className="button button-ghost" disabled={busy || level >= 3} onClick={() => void onExpand(type)}><span>{titleCase(type)} · level {level}/3</span><small>{level >= 3 ? "Fully expanded" : `${money(base * (level + 1))} from operating cash · ${type === "staffing" ? "adds one employee position" : type === "retail" ? "adds shop listing capacity" : "adds production capacity"}`}</small></button>;
          })}
        </div>
      </details>
      <form className="mini-listing" onSubmit={(event) => {
        event.preventDefault(); const data = new FormData(event.currentTarget);
        void onDeposit(String(data.get("resource")), Number(data.get("quantity")));
      }}>
        <strong>Move your resources into this business <a className="commerce-vacancy-link" href="#/town/exchange">Find inputs</a></strong>
        <select name="resource" required>{playerInventory.filter((item) => item.quantity - item.reserved_quantity > 0).map((item) => <option key={item.code} value={item.code}>{item.name} · {item.quantity - item.reserved_quantity} available</option>)}</select>
        <input aria-label="Resource deposit quantity" name="quantity" type="number" min="1" defaultValue="1" required />
        <button className="button button-ghost" disabled={busy || !playerInventory.some((item) => item.quantity - item.reserved_quantity > 0)}>Move resources</button>
      </form>
      {recipes.length ? <div className="consumer-recipes">
        <strong>Manufacturing recipes</strong>
        {recipes.map((recipe) => <article key={recipe.id}>
          <span><b>{recipe.product_name}</b><small>{recipe.inputs.map((input) => `${input.quantity} ${input.name}`).join(" + ")} → {recipe.output_quantity} · {recipe.duration_minutes} min · {money(recipe.operating_cost_cents)}</small></span>
          <button className="button button-gold" disabled={busy} onClick={() => void onManufacture(recipe.id)}>Make product</button>
        </article>)}
      </div> : <button
          className="button button-gold"
          disabled={busy}
          onClick={() => void onProduce()}
        >
          <Pickaxe size={14} /> Produce now
        </button>}
      {!recipes.length && <form className="mini-listing" onSubmit={submit}>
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
            aria-label="Business unit price SC"
            name="price"
            type="number"
            min="0.01"
            step="0.01"
            defaultValue="2.00"
            required
          />
        </div>
        <button
          className="button button-ghost"
          disabled={busy || available.length === 0}
        >
          List stock
        </button>
      </form>}
      {!!products.length && <form className="mini-listing product-listing" onSubmit={(event) => {
        event.preventDefault(); const data = new FormData(event.currentTarget);
        void onListProduct(Number(data.get("product")), Number(data.get("quantity")), scToCents(data.get("price")) ?? 0);
      }}>
        <strong>Open a shop listing</strong>
        <select name="product" required>{products.filter((product) => product.quantity - product.reserved_quantity > 0).map((product) => <option key={product.product_id} value={product.product_id}>{product.product_name} · {product.quantity - product.reserved_quantity} available</option>)}</select>
        <div><input aria-label="Product listing quantity" name="quantity" type="number" min="1" defaultValue="1" required />
        <input aria-label="Product unit price SC" name="price" type="number" min="1" step="0.01" defaultValue="250.00" required /></div>
        <button className="button button-ghost" disabled={busy || !products.some((product) => product.quantity - product.reserved_quantity > 0)}>List in shop</button>
      </form>}
    </article>
  );
}

type WorkplaceState = {
  professions: Profession[];
  paid: boolean;
  shifts_today: number;
  shifts_this_week: number;
  daily_limit: number;
  weekly_limit: number;
  pay_slip: WorkReceipt | null;
  skills: Partial<Record<Profession, { craft: number; pace: number }>>;
  career?: CareerPortfolio;
  assignment: { id: string; profession: Profession; brief?: CareerBrief["id"] | null; advanced: boolean; expires_at: string; receipt: WorkReceipt | null } | null;
};

function Employment({ player, world, lifeState, geography, busy, action, actionKey, navigate, serverClockOffset = 0 }: PageProps & { navigate: (page: Page) => void }) {
  const client = requireSupabase();
  const [workplace, setWorkplace] = useState<WorkplaceState | null>(null);
  const [receipt, setReceipt] = useState<WorkReceipt | null>(null);
  const [dismissedAssignment, setDismissedAssignment] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const assignmentPanel = useRef<HTMLDivElement>(null);
  const focusAssignment = useRef(false);
  const employment = player.employment;
  const trade = employment ? workshopTrade(employment.business_type) : null;
  const commerce = useCommerce(player, Boolean(trade));
  const workshop = commerce.data?.employment;
  const order = workshop?.order;
  const now = useWorkshopClock(serverClockOffset, order?.ready_at);
  const [crewReceipt, setCrewReceipt] = useState<{ product_name: string; quantity_produced: number } | null>(null);
  const profile = lifeState?.profile;
  const avatar = profile?.skin_tone ? {
    skin: profile.skin_tone, hair: profile.hairstyle, hairColour: profile.hair_colour,
    facial: profile.facial_appearance, outfit: profile.outfit, accessory: profile.accessory, background: profile.background,
  } : defaultAvatar;
  useEffect(() => {
    let active = true;
    void client.rpc("get_workplace").then(({ data, error }) => {
      if (!active) return;
      setWorkplace(data as WorkplaceState | null);
      setLoadError(Boolean(error));
    });
    return () => { active = false; };
  }, [client, employment]);
  const assignment = workplace?.assignment?.id === dismissedAssignment ? null : workplace?.assignment;
  const standardReceipt = closing ? receipt : !assignment ? workplace?.pay_slip : null;
  const assignmentBrief = assignment?.brief
    ? workplace?.career?.[assignment.profession].briefs.find(({ id }) => id === assignment.brief)
    : undefined;
  useEffect(() => {
    if (!assignment || !focusAssignment.current) return;
    focusAssignment.current = false;
    assignmentPanel.current?.focus();
  }, [assignment]);
  useEffect(() => {
    if (!assignment || assignment.receipt) return;
    const timer = window.setTimeout(() => setWorkplace((current) =>
      current?.assignment?.id === assignment.id ? { ...current, assignment: null } : current
    ), Math.max(0, Date.parse(assignment.expires_at) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [assignment]);
  const jobs = world.businesses.filter(
    (business) =>
      business.status === "active" &&
      business.owner_citizen_id !== player.citizen.id &&
      business.employee_count < business.job_slots,
  );
  const startAssignment = (profession: Profession, brief?: CareerBrief) => {
    if (assignment?.profession === profession && (assignment.brief ?? null) === (brief?.id ?? null) && !assignment.receipt) {
      assignmentPanel.current?.focus();
      return;
    }
    void action(brief ? "begin_career_assignment" : "begin_work_assignment", {
      p_profession: profession, ...(brief && { p_brief: brief.id }), p_idempotency_key: actionKey(),
    }, "Assignment ready.", (data) => {
      focusAssignment.current = true;
      setWorkplace(data as WorkplaceState);
      setClosing(false);
    });
  };
  const careerBoard = workplace?.career && <CareerBoard career={workplace.career}
    available={workplace.professions} active={assignment?.receipt ? null : assignment ?? null}
    canStart={Boolean(employment && !workplace.paid && !receipt)} busy={busy} onStart={startAssignment} />;
  const acceptPay = (next: WorkReceipt) => {
    setReceipt(next);
    setClosing(true);
    setWorkplace((current) => current ? { ...current,
      shifts_today: next.shifts_today ?? current.shifts_today,
      shifts_this_week: next.shifts_this_week ?? current.shifts_this_week,
      paid: (next.shifts_today ?? 0) >= current.daily_limit || (next.shifts_this_week ?? 0) >= current.weekly_limit,
    } : current);
  };
  return (
    <div className="page-stack career-page">
      <header className="career-header">
        <h1>Work</h1>
        <button className="button button-ghost" type="button" onClick={() => navigate("activities")}>All activities</button>
        <p>{employment ? "Get paid for a shift or work towards a trade credential." : "Find an employer, earn your first wage and try a trade."}</p>
      </header>
      {player.employment ? (
        <Panel className="current-job">
          <div className="job-emblem">
            <BriefcaseBusiness />
          </div>
          <div>
            <span className="eyebrow">ACTIVE CONTRACT</span>
            <h2>{player.employment.occupation}</h2>
            <p>{world.businesses.find(({ id }) => id === player.employment?.business_id)?.is_system_operated ? player.employment.business_name
              : <a href={businessPath(player.employment.business_id)}>{player.employment.business_name}</a>} · Contract level {player.employment.career_level}</p>
          </div>
          <div className="job-pay">
            <span>GROSS SHIFT WAGE</span>
            <strong>{money(player.employment.wage_cents)}</strong>
            <small>Employer funded · {(world.government.income_tax_bps / 100).toFixed(2)}% income tax</small>
          </div>
          <div className="button-stack">
            <button
              className="button button-gold"
              disabled={busy || workplace?.paid || Boolean(receipt)}
              onClick={() =>
                void action(
                  "work_shift",
                  { p_idempotency_key: actionKey() },
                  "Shift completed. Net wages and tax were settled.",
                  (data) => { setCrewReceipt(null); acceptPay(data as WorkReceipt); },
                )
              }
            >
              <Clock3 size={14} /> {workplace?.paid ? "Allowance complete" : receipt ? "Shift paid" : "Standard shift"}
            </button>
            <button
              className="button button-ghost"
              disabled={busy}
              onClick={() =>
                void action(
                  "resign_job",
                  { p_idempotency_key: actionKey() },
                  "Employment contract ended.",
                  () => { setWorkplace(null); setReceipt(null); setClosing(false); },
                )
              }
            >
              Resign
            </button>
          </div>
        </Panel>
      ) : null}
      {employment && trade && <section className="commerce-workshop commerce-worker" aria-label="Production work">
        <header><Anvil size={20} aria-hidden="true" /><h2>Production work</h2>
          <button className="button button-ghost" disabled={busy} onClick={commerce.reload}>Check for batches</button>
        </header>
        {workshop && order ? <div className="commerce-order">
          <div><strong>Make {order.units} × {order.product_name}</strong>
            <OrderReadiness order={order} now={now} />
            <small>{order.requires_credential && !workshop.qualified ? `Requires ${trade}.` : "Uses one paid shift. Finished goods go into your employer’s shop stock."}</small>
          </div>
          <button className="button button-gold" disabled={busy || !workplace || workplace.paid || Boolean(receipt) ||
            !order.cash_ready || !order.inputs_ready || Boolean(order.ready_at && Date.parse(order.ready_at) > now) ||
            (order.requires_credential && !workshop.qualified)}
            onClick={() => void action("complete_workshop_order", { p_order_id: order.id, p_idempotency_key: actionKey() }, "Batch made and wage paid.", (data) => {
              const result = data as { pay: WorkReceipt; product_name: string; quantity_produced: number };
              setCrewReceipt(result);
              acceptPay(result.pay);
            })}>Complete paid batch</button>
        </div> : <p role="status">{commerce.error ? "Production work is unavailable."
          : commerce.data ? "Your employer has no open production batch." : "Checking for production batches…"}</p>}
      </section>}
      {employment && loadError && <p role="status">Interactive assignments are unavailable on this server. Standard shifts are open.</p>}
      {employment && standardReceipt && <Panel className="commerce-payslip">
        {crewReceipt && <p className="commerce-receipt"><strong>Batch complete</strong> · {crewReceipt.quantity_produced} × {crewReceipt.product_name} added to shop stock.</p>}
        <PaySlip receipt={standardReceipt} />
        {!workplace?.paid && receipt && <button className="button button-ghost" onClick={() => { setReceipt(null); setCrewReceipt(null); setClosing(false); }}>Plan another paid shift</button>}
      </Panel>}
      {employment && assignment && !closing && (!workplace?.paid || assignment.receipt || receipt) && <div ref={assignmentPanel} tabIndex={-1} aria-label="Current assignment"><Workplace
        key={assignment.id} profession={assignment.profession} advanced={assignment.advanced} avatar={avatar}
        name={profile?.display_name ?? player.citizen.username} busy={busy}
        brief={assignmentBrief}
        receipt={receipt ?? assignment.receipt}
        submit={(plan) => void action("finish_work_assignment", {
          p_assignment_id: assignment.id, p_plan: plan, p_idempotency_key: actionKey(),
        }, "Assignment settled.", (data) => {
          const next = data as WorkReceipt;
          setReceipt(next);
          setWorkplace((current) => current ? { ...current,
            shifts_today: next.shifts_today ?? current.shifts_today,
            shifts_this_week: next.shifts_this_week ?? current.shifts_this_week,
            paid: (next.shifts_today ?? 0) >= current.daily_limit || (next.shifts_this_week ?? 0) >= current.weekly_limit,
          } : current);
        })}
      /></div>}
      {employment && assignment && receipt && !closing && !workplace?.paid && <button className="button button-ghost" onClick={() => {
        setReceipt(null);
        setDismissedAssignment(assignment.id);
      }}>Choose another assignment</button>}
      {employment && careerBoard}
      {employment && workplace && <section className="career-shift-options" aria-label="Paid shifts">
        {!workplace.paid && !receipt && workplace.professions.length > 0 && <div className="workplace-launch">
          {workplace.professions.map((profession) => <button type="button" className="button button-ghost" key={profession} disabled={busy}
            onClick={() => startAssignment(profession)}>Practise at the {professions[profession].name.toLowerCase()}</button>)}
        </div>}
        <small>{workplace.shifts_today}/{workplace.daily_limit} paid today · {workplace.shifts_this_week}/{workplace.weekly_limit} this UTC week</small>
      </section>}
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
            <span>Work</span>
            <span>Vacancies</span>
            <span>Wage</span>
            <span />
          </div>
          {jobs.map((business) => (
            <JobRow
              key={business.id}
              business={business}
              region={geography?.regions.find((region) => region.id === geography.businesses.find(({ id }) => id === business.id)?.region_id)?.name}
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
      {!employment && careerBoard}
    </div>
  );
}
function JobRow({
  business,
  region,
  employed,
  busy,
  onTake,
}: {
  business: WorldBusiness;
  region?: string;
  employed: boolean;
  busy: boolean;
  onTake: () => Promise<boolean>;
}) {
  const trade = workshopTrade(business.business_type);
  return (
    <div className="job-row" id={"work-" + business.id} tabIndex={-1}>
      <span className="company-cell">
        <BusinessMark industry={business.business_type} />
        <span>
          <strong>{business.is_system_operated ? business.name : <a href={businessPath(business.id)}>{business.name}</a>}</strong>
          <small>{[titleCase(business.business_type), region].filter(Boolean).join(" · ")}</small>
        </span>
      </span>
      <span className="job-owner">
        {business.is_system_operated ? "System employer"
          : business.owner_citizen_id && business.owner_username
            ? <a href={citizenPath(business.owner_citizen_id)}>{business.owner_username}</a>
            : "Player-owned"}
        {trade && <small>Paid production batches</small>}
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
  lifeState,
  busy,
  action,
  actionKey,
  section,
  navigate,
  target,
}: PageProps & { society: SocietyState; section: ContextSection; navigate: Navigate; target: string }) {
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
  const targetCitizen = society.citizens.find(({ id }) => target === "citizen-" + id || target === "home-" + id);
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
    <div className={`page-stack society-page society-view-${section}`}>
      <Header
        eyebrow="THE PEOPLE OF ASTER"
        title="People of Aster"
        detail={multiplayerFixture ? "Explore the directory in this simulated QA world." : "Meet citizens, see what they have accomplished and find a community."}
        aside={
          <div className="header-stat">
            <span>ACTIVE CITIZENS</span>
            <strong>{society.citizens.length}</strong>
            <small>{multiplayerFixture ? "simulated QA identities" : "player identities"}</small>
          </div>
        }
      />
      <ContextNav label="People sections" active={section} navigate={(next) => navigate("society", next)} items={[{ id: "citizens", text: "Citizens" }, { id: "rankings", text: "Rankings" }, { id: "friends", text: "Friends" }, { id: "community", text: "Community" }, { id: "discussions", text: "Discussions" }]} />
      {section === "rankings" && <NationalRankings />}
      {section === "citizens" && <TownDiscovery busy={busy} open={(entry) => { setSelectedCitizen(null); openDiscovery(entry, navigate); }} />}
      <div className="society-grid">
        <Panel className="citizen-directory">
          <div className="section-title">
            <div>
              <p>PEOPLE</p>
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
            selectedCitizen ?? targetCitizen ??
            society.citizens.find(
              (citizen) => citizen.id === player.citizen.id,
            ) ??
            society.citizens[0]
          }
          openHome={Boolean(targetCitizen && !selectedCitizen && target.startsWith("home-"))}
          ownId={player.citizen.id}
          blockedIds={personalContext?.blocked_citizen_ids ?? []}
          busy={busy}
          action={action}
          actionKey={actionKey}
          friends={lifeState?.friends ?? []}
          requests={lifeState?.friend_requests ?? []}
        />
      </div>
      <Panel className="friends-panel">
        <div className="section-title"><div><p>FRIENDSHIPS</p><h2>Your people</h2></div><span>{lifeState?.friends.length ?? 0} friends</span></div>
        <div className="friend-grid">
          {lifeState?.friends.map((friend) => <article key={friend.citizen_id}><span className={`avatar small avatar-${friend.avatar_style}`}>{friend.username.slice(0, 2).toUpperCase()}</span><span><strong>{friend.display_name}</strong><small>Friends since {dateTime(friend.friends_since)}</small></span></article>)}
          {!lifeState?.friends.length && <Empty text="Friendships begin with a request to another real citizen." />}
        </div>
        <div className="friend-requests">
          {lifeState?.friend_requests.filter((request) => request.recipient_citizen_id === player.citizen.id).map((request) => <article key={request.id}><span><strong>{request.sender_username}</strong><small>Would like to be friends</small></span><div>
            <button className="button button-gold" disabled={busy} onClick={() => void action("respond_to_friend_request", { p_request_id: request.id, p_accept: true, p_idempotency_key: actionKey() }, `You and ${request.sender_username} are now friends.`)}>Accept</button>
            <button className="button button-ghost" disabled={busy} onClick={() => void action("respond_to_friend_request", { p_request_id: request.id, p_accept: false, p_idempotency_key: actionKey() }, "Friend request declined.")}>Decline</button>
          </div></article>)}
        </div>
      </Panel>
      <Panel className="community-panel">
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
              <div key={statement.id} id={"statement-" + statement.id} tabIndex={-1}>
              <StatementCard
                statement={statement}
                ownId={player.citizen.id}
                busy={busy}
                action={action}
                actionKey={actionKey}
              />
              </div>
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
  openHome,
  ownId,
  blockedIds,
  busy,
  action,
  actionKey,
  friends,
  requests,
}: {
  citizen: PublicCitizen | undefined;
  openHome: boolean;
  ownId: number;
  blockedIds: number[];
  busy: boolean;
  action: PageProps["action"];
  actionKey: () => string;
  friends: LifeState["friends"];
  requests: LifeState["friend_requests"];
}) {
  const client = requireSupabase();
  const [lifeProfile, setLifeProfile] = useState<PublicLifeProfile | null>(null);
  const [vehicleProfile, setVehicleProfile] = useState<PublicVehicleProfile | null>(null);
  useEffect(() => {
    setLifeProfile(null);
    setVehicleProfile(null);
    if (!citizen) return;
    let active = true;
    void Promise.all([
      client.rpc("get_public_life_profile", { p_citizen_id: citizen.id }),
      client.rpc("get_public_vehicle_profile", { p_citizen_id: citizen.id }),
    ]).then(([lifeResult, vehicleResult]) => {
        if (active && !lifeResult.error) setLifeProfile(lifeResult.data as PublicLifeProfile);
        if (active && !vehicleResult.error) setVehicleProfile(vehicleResult.data as PublicVehicleProfile);
      });
    return () => {
      active = false;
    };
  }, [citizen, client]);
  useEffect(() => {
    if (openHome && lifeProfile?.can_visit && lifeProfile.citizen_id === citizen?.id) {
      const home = document.getElementById("home-" + citizen?.id);
      home?.scrollIntoView({ block: "center" });
      home?.focus({ preventScroll: true });
    }
  }, [openHome, lifeProfile, citizen]);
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
  const friendship = friends.find((friend) => friend.citizen_id === citizen.id);
  const pendingRequest = requests.find((request) => request.sender_citizen_id === citizen.id || request.recipient_citizen_id === citizen.id);
  const accomplishments = Array.from(
    citizen.achievements.reduce((unique, achievement) => {
      const current = unique.get(achievement.title);
      unique.set(achievement.title, current ? { ...current, count: current.count + 1 } : { ...achievement, count: 1 });
      return unique;
    }, new globalThis.Map<string, PublicCitizen["achievements"][number] & { count: number }>()),
  ).map(([, achievement]) => achievement);
  return (
    <Panel className="public-profile">
      <div className="profile-banner" id={"citizen-" + citizen.id} tabIndex={-1}>
        {lifeProfile ? <CitizenAvatar compact name={lifeProfile.display_name} avatar={{ skin: lifeProfile.skin_tone, hair: lifeProfile.hairstyle, hairColour: lifeProfile.hair_colour, facial: lifeProfile.facial_appearance, outfit: lifeProfile.outfit, accessory: lifeProfile.accessory, background: lifeProfile.background }} /> : <span className="avatar identity-avatar">{citizen.username.slice(0, 2).toUpperCase()}</span>}
        <div>
          <span className="eyebrow">CITIZEN #{citizen.id}</span>
          <h2>{lifeProfile?.display_name ?? citizen.username}</h2>
          <p>
            {citizen.title} · {citizen.district}
          </p>
          {!blocked && <a className="text-link" href={citizenPath(citizen.id)}>Open shareable profile <ArrowRight size={14} /></a>}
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
      {citizen.id !== ownId && <div className="profile-social-actions">
        {friendship ? <button className="button button-ghost" disabled={busy} onClick={() => void action("remove_friend", { p_citizen_id: citizen.id, p_idempotency_key: actionKey() }, `${citizen.username} was removed from your friends.`)}>Remove friend</button>
          : <button className="button button-gold" disabled={busy || blocked || Boolean(pendingRequest)} onClick={() => void action("send_friend_request", { p_recipient_citizen_id: citizen.id, p_idempotency_key: actionKey() }, `Friend request sent to ${citizen.username}.`)}>{pendingRequest ? "Request pending" : "Add friend"}</button>}
      </div>}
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
          <dt>Business</dt>
          <dd>{citizen.business?.name ?? "None registered"}</dd>
        </div>
        <div>
          <dt>Affiliation</dt>
          <dd>{citizen.party?.name ?? "Independent"}</dd>
        </div>
        <div>
          <dt>Aspiration</dt>
          <dd>{lifeProfile ? aspirationOptions.find((option) => option.id === lifeProfile.aspiration)?.title : "Choosing a direction"}</dd>
        </div>
        <div>
          <dt>Player since</dt>
          <dd>{dateTime(citizen.created_at)}</dd>
        </div>
        <div>
          <dt>Home</dt>
          <dd>
            {lifeProfile?.primary_home
              ? `${lifeProfile.primary_home.name} · ${lifeProfile.primary_home.location}`
              : "Starter accommodation"}
          </dd>
        </div>
      </dl>
      {lifeProfile && (
        <div className="public-collection">
          <strong>Collection</strong>
          {lifeProfile.collection_is_public ? (
            lifeProfile.possessions?.length ? (
              <div>
                {lifeProfile.possessions.slice(0, 6).map((item) => (
                  <span key={item.name} className={`item-${item.visual_style}`}>
                    <Package size={15} /> {item.name}
                  </span>
                ))}
              </div>
            ) : (
              <small>No personal items collected yet.</small>
            )
          ) : (
            <small>This player keeps their collection private.</small>
          )}
        </div>
      )}
      {vehicleProfile && (
        <div className="public-garage">
          <strong>Garage</strong>
          {vehicleProfile.collection_is_public || citizen.id === ownId ? (
            vehicleProfile.vehicles?.length ? (
              <div>
                {vehicleProfile.vehicles.slice(0, 7).map((vehicle) => (
                  <span key={vehicle.name} className={`vehicle-${vehicle.visual_style} ${vehicle.is_active ? "active" : ""}`}>
                    {vehicle.category === "bicycle" || vehicle.category === "scooter" ? <Bike size={15} /> : <CarFront size={15} />}
                    {vehicle.name}{vehicle.is_active ? " · active" : ""}
                  </span>
                ))}
              </div>
            ) : <small>No vehicles collected yet.</small>
          ) : <small>This player keeps their garage private.</small>}
        </div>
      )}
      {lifeProfile?.can_visit && lifeProfile.primary_home && <div className="visited-home" id={"home-" + citizen.id} tabIndex={-1}>
        <strong>{lifeProfile.display_name}’s {lifeProfile.primary_home.name}</strong>
        {lifeProfile.room_layout ? <RoomView title={lifeProfile.room_layout.name} tier={lifeProfile.room_layout.tier}
          style={lifeProfile.room_layout.style_id} placements={lifeProfile.room_layout.placements} inventory={roomItems(lifeProfile.room_layout)} />
          : <LegacyVisit profile={lifeProfile} />}
      </div>}
      {lifeProfile && !lifeProfile.can_visit && citizen.id !== ownId && <small className="privacy-note">This home is open to {lifeProfile.home_access === "friends" ? "friends only" : "nobody right now"}.</small>}
      <div className="achievements">
        <strong>Accomplishments</strong>
        {accomplishments.map((achievement) => (
          <span key={achievement.title}>
            <ShieldCheck size={15} />
            <span>
              <b>{achievement.title}{achievement.count > 1 ? ` · ${achievement.count} moments` : ""}</b>
              <small>{achievement.description}{achievement.count > 1 ? " Repeat history is preserved without duplicating the badge." : ""}</small>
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

function World({ player, busy, action, actionKey, lifeState, geography, vehicleState, logistics, serverClockOffset = 0, section, navigate, target }: PageProps & { geography: GeographyState; logistics?: LogisticsState | null; section: ContextSection; navigate: Navigate; target: string }) {
  const current = geography.regions.find((region) => region.id === geography.location.current_region_id) ?? geography.regions[0];
  const residence = geography.regions.find((region) => region.id === geography.location.residence_region_id);
  const [selectedId, setSelectedId] = useState(current?.id ?? 0);
  const [clock, setClock] = useState(() => Date.now() + serverClockOffset);
  const [sourceInventoryId, setSourceInventoryId] = useState(geography.logistics_inventories[0]?.id ?? 0);
  useEffect(() => {
    setClock(Date.now() + serverClockOffset);
    const timer = window.setInterval(() => setClock(Date.now() + serverClockOffset), 1000);
    return () => window.clearInterval(timer);
  }, [serverClockOffset]);
  const eventRegion = geography.events.find((event) => target === "event-" + event.id)?.region_id
    ?? geography.projects.find((project) => target === "project-" + project.id)?.region_id;
  const region = geography.regions.find((item) => item.id === (eventRegion ?? (target.startsWith("region-") ? Number(target.slice(7)) : selectedId))) ?? current;
  const regionName = (id: number) => geography.regions.find((item) => item.id === id)?.name ?? "Unknown region";
  const connection = current && region ? geography.connections.find((item) =>
    (item.origin_region_id === current.id && item.destination_region_id === region.id) ||
    (item.destination_region_id === current.id && item.origin_region_id === region.id)) : undefined;
  const availableInventories = geography.logistics_inventories.filter((item) => item.quantity > 0);
  const sourceInventory = availableInventories.find((item) => item.id === sourceInventoryId) ?? availableInventories[0];
  const destinations = sourceInventory ? geography.logistics_inventories.filter((item) =>
    item.id !== sourceInventory.id && item.resource_id === sourceInventory.resource_id && item.region_id !== sourceInventory.region_id &&
    geography.connections.some((route) =>
      (route.origin_region_id === sourceInventory.region_id && route.destination_region_id === item.region_id) ||
      (route.destination_region_id === sourceInventory.region_id && route.origin_region_id === item.region_id))) : [];
  const hasBicycle = vehicleState?.vehicles.some((vehicle) => vehicle.is_active && vehicle.category === "bicycle");
  const activeMotorVehicle = vehicleState?.vehicles.find((vehicle) => vehicle.is_active && vehicle.category !== "bicycle");
  const journeySeconds = geography.active_journey ? Math.max(0, Math.ceil((new Date(geography.active_journey.arrives_at).getTime() - clock) / 1000)) : 0;
  const localBusinesses = geography.businesses.filter((item) => item.region_id === region?.id);
  const localProperties = geography.properties.filter((item) => item.region_id === region?.id);
  const localOrders = geography.market_orders.filter((item) => item.region_id === region?.id);
  const localEvents = geography.events.filter((item) => item.region_id === region?.id);
  const localProjects = geography.projects.filter((item) => item.region_id === region?.id);
  return (
    <div className={`page-stack world-page world-view-${section}`}>
      <Header
        eyebrow="One nation, five distinct regions"
        title="The living world of Aster"
        detail={`You are in ${current?.name ?? "Aster"}. Your primary home is in ${residence?.name ?? "the capital"}. Visit without giving up your residence.`}
        aside={
          <div className="seed-chip">
            <span>CURRENT LOCATION</span>
            <strong>{current?.name}</strong>
          </div>
        }
      />
      <ContextNav label="Town sections" active={section} navigate={(next) => navigate(next === "government" ? "government" : "world", next)} items={townSections} />
      {geography.active_journey && <Panel className="journey-banner">
        <div className="journey-vehicle"><BusFront /><i /></div>
        <div><span className="eyebrow">JOURNEY IN PROGRESS</span><h2>{regionName(geography.active_journey.origin_region_id)} → {regionName(geography.active_journey.destination_region_id)}</h2><p>{titleCase(geography.active_journey.method)} · {journeySeconds ? `${Math.floor(journeySeconds / 60)}:${String(journeySeconds % 60).padStart(2, "0")} remaining` : "Ready to arrive"}</p></div>
        <button className="button button-gold" disabled={busy || journeySeconds > 0} onClick={() => void action("finish_travel", { p_idempotency_key: actionKey() }, `Arrived in ${regionName(geography.active_journey!.destination_region_id)}.`)}>{journeySeconds > 0 ? "Travelling" : "Arrive"}</button>
      </Panel>}
      {section === "explore" && <TownDiscovery busy={busy} open={(entry) => openDiscovery(entry, navigate)} />}
      {section === "fish-market" && <FishExchange view="market" friends={lifeState?.friends ?? []} balance={player.account.balance_cents} travelling={Boolean(geography.active_journey)} busy={busy} action={action} actionKey={actionKey} navigateOther={() => navigate("life", "fish-inventory")} />}
      <div className="living-world-layout" hidden={section !== "explore" && section !== "opportunities" && section !== "travel"}>
        <Panel className="illustrated-region-map">
          <Artwork id="regions/regional_map" className="scene-image" fallback={<div className="map-sky"><i /><i /><i /></div>} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Map of Aster's five connected regions">
            <path className="map-river" d="M8 82 C28 70 33 47 52 48 C70 48 70 78 96 88" />
            {geography.connections.map((route) => {
              const from = geography.regions.find((item) => item.id === route.origin_region_id);
              const to = geography.regions.find((item) => item.id === route.destination_region_id);
              return from && to ? <line key={route.id} x1={from.map_x} y1={from.map_y} x2={to.map_x} y2={to.map_y} className={route.improvement_level ? "improved" : ""} /> : null;
            })}
          </svg>
          {geography.regions.map((item) => (
            <button
              key={item.id}
              className={`region-pin region-${item.visual_style} ${region?.id === item.id ? "selected" : ""} ${item.id === current?.id ? "current" : ""}`}
              style={{ "--map-x": `${item.map_x}%`, "--map-y": `${item.map_y}%` } as CSSProperties}
              onClick={() => { setSelectedId(item.id); if (eventRegion || target.startsWith("region-")) navigate("world", section); }}
            >
              {item.visual_style === "agricultural" ? <Wheat /> : item.visual_style === "forest" ? <Trees /> : item.visual_style === "industrial" ? <Factory /> : item.visual_style === "coastal" ? <Ship /> : <Landmark />}
              <span>{item.name}</span>{item.id === current?.id && <small>YOU ARE HERE</small>}
            </button>
          ))}
          <div className="map-legend"><span><i className="you" /> Your location</span><span><i className="route" /> Travel connection</span></div>
        </Panel>
        {region && <Panel className={`region-detail region-detail-${region.visual_style}`}>
          <div className="region-landmark"><Artwork id={"regions/" + region.code} className="scene-image" fallback={<><i /><b /></>} /><span>{region.landmark}</span></div>
          <div className="region-copy"><span className="eyebrow">{region.identity}</span><h2>{region.name}</h2><p>{region.description}</p>
            <div className="region-tags">{region.specialisations.map((item) => <span key={item}>{item}</span>)}</div>
            <dl className="opportunity-counts"><div><dt>Open jobs</dt><dd>{region.job_count}</dd></div><div><dt>Businesses</dt><dd>{region.business_count}</dd></div><div><dt>Homes</dt><dd>{region.property_count}</dd></div><div><dt>Market lots</dt><dd>{region.market_count}</dd></div></dl>
            {region.id === current?.id ? <div className="location-stamp"><MapPin /> You are here now</div> : connection ? <div className="travel-choices">
              <span className="eyebrow">TRAVEL VIA {connection.route_name} · {connection.distance_km} KM</span>
              <button disabled={busy || !!geography.active_journey || player.account.balance_cents < Math.max(200, connection.public_cost_cents - connection.improvement_level * 100)} onClick={() => void action("begin_travel", { p_destination_region_id: region.id, p_method: "public_coach", p_idempotency_key: actionKey() }, `Coach departed for ${region.name}.`)}><BusFront /><span><strong>Public coach</strong><small>{Math.max(2, connection.public_minutes - connection.improvement_level)} min · {money(Math.max(200, connection.public_cost_cents - connection.improvement_level * 100))}</small></span></button>
              <button disabled={busy || !hasBicycle || !!geography.active_journey} onClick={() => void action("begin_travel", { p_destination_region_id: region.id, p_method: "bicycle", p_idempotency_key: actionKey() }, `Cycling to ${region.name}.`)}><Bike /><span><strong>Active bicycle</strong><small>{hasBicycle ? `${connection.cycle_minutes} min · free` : "Select a bicycle in My Life"}</small></span></button>
              <button disabled={busy || !activeMotorVehicle || !!geography.active_journey} onClick={() => void action("begin_travel", { p_destination_region_id: region.id, p_method: "personal_vehicle", p_idempotency_key: actionKey() }, `Driving to ${region.name}.`)}><CarFront /><span><strong>{activeMotorVehicle?.name ?? "Personal vehicle"}</strong><small>{activeMotorVehicle ? `${connection.vehicle_minutes} min · ${money(connection.vehicle_cost_cents)}` : "Select an eligible vehicle in My Life"}</small></span></button>
            </div>
            : <small>Reach this region through a connected neighbour.</small>}
          </div>
        </Panel>}
      </div>
      {region && (section === "explore" || section === "opportunities") && <div className="regional-discovery">
        <Panel><div className="section-heading"><div><span className="eyebrow">WORK & TRADE</span><h2>Opportunities in {region.name}</h2></div><BriefcaseBusiness /></div>
          <div className="regional-columns"><div><h3>Businesses and jobs</h3>{localBusinesses.length ? localBusinesses.slice(0, 5).map((business) => <article key={business.id}><span><strong>{business.name}</strong><small>{titleCase(business.business_type)} · {business.vacancies} vacancies</small></span><b>{money(business.wage_cents)}</b></article>) : <Empty text="No local establishments are hiring yet." />}</div>
          <div><h3>Regional market</h3>{localOrders.length ? localOrders.slice(0, 5).map((order) => <article key={order.id}><span><strong><a href={`#/town/exchange/order-${order.id}`}>{order.resource_name}</a></strong><small>{order.remaining_quantity} units available</small></span><b>{money(order.unit_price_cents)}</b></article>) : <Empty text="No listings in this region yet." />}</div>
          <div><h3>Homes</h3>{localProperties.map((home) => <article key={home.id}><span><strong>{home.name}</strong><small>{home.prestige} prestige · {titleCase(home.visual_style)}</small></span><b>{home.price_cents ? money(home.price_cents) : "Starter"}</b></article>)}</div></div>
        </Panel>
        <Panel><div className="section-heading"><div><span className="eyebrow">LOCAL CHARACTER</span><h2>Resources and public life</h2></div><Sprout /></div>
          <div className="resource-ribbons">{region.resources.map((resource) => <article key={resource.code} className={`availability-${resource.availability}`}><strong>{resource.name}</strong><span>{resource.availability}</span><p>{resource.note}</p></article>)}</div>
          <h3>Public services</h3><div className="region-tags">{region.public_services.map((service) => <span key={service}>{service}</span>)}</div>
        </Panel>
      </div>}
      {section === "trade" && <div className="world-systems-grid">
        <Panel className="logistics-board"><div className="section-heading"><div><span className="eyebrow">REGIONAL LOGISTICS</span><h2>Move your goods</h2><p>Stock leaves saleable inventory while it is in transit.</p></div><Package /></div>
          <form className="world-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void action("create_shipment", { p_source_inventory_id: Number(data.get("source")), p_destination_inventory_id: Number(data.get("destination")), p_quantity: Number(data.get("quantity")), p_method: String(data.get("method")), p_idempotency_key: actionKey() }, "Shipment is in transit."); }}>
            <label>From<select name="source" value={sourceInventory?.id ?? ""} onChange={(event) => setSourceInventoryId(Number(event.target.value))}>{availableInventories.map((item) => <option key={item.id} value={item.id}>{item.label} · {regionName(item.region_id)} · {item.resource_name} ({item.quantity})</option>)}</select></label>
            <label>To<select name="destination" required disabled={!destinations.length}>{!destinations.length && <option value="">No connected inventory</option>}{destinations.map((item) => <option key={item.id} value={item.id}>{item.label} · {regionName(item.region_id)}</option>)}</select></label>
            <label>Units<input name="quantity" type="number" min="1" max={sourceInventory?.quantity ?? 1} defaultValue="1" required /></label>
            <label>Transport<select name="method"><option value="system_freight">System freight · up to 500</option><option value="personal_vehicle" disabled={!activeMotorVehicle}>Active vehicle · category capacity</option></select></label>
            <button className="button button-gold" disabled={busy || !destinations.length}>Create shipment</button>
          </form>
          {!!geography.shipments.length && <div className="shipment-timeline">{geography.shipments.slice(0, 6).map((shipment) => <article key={shipment.id}><i className={shipment.status} /><span><strong>{shipment.quantity} {shipment.resource_name}</strong><small>{regionName(shipment.origin_region_id)} → {regionName(shipment.destination_region_id)} · {titleCase(shipment.status)}</small></span><b>{money(shipment.delivery_cost_cents)}</b></article>)}</div>}
          {geography.shipments.some((shipment) => shipment.status === "in_transit" && new Date(shipment.arrives_at).getTime() <= clock) && <button className="button button-ghost" disabled={busy} onClick={() => void action("finish_shipments", { p_idempotency_key: actionKey() }, "Due shipments delivered.")}>Process due deliveries</button>}
        </Panel>
        {logistics && <Panel className="logistics-market"><div className="section-heading"><div><span className="eyebrow">PLAYER CARRIERS</span><h2>Delivery contracts</h2><p>Goods and payment are reserved until a real carrier completes delivery.</p></div><Ship /></div>
          {logistics.services.length ? <form className="world-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void action("request_delivery_contract", { p_service_id: Number(data.get("service")), p_source_inventory_id: Number(data.get("source")), p_destination_inventory_id: Number(data.get("destination")), p_quantity: Number(data.get("quantity")), p_idempotency_key: actionKey() }, "Delivery request funded in escrow."); }}>
            <label>Carrier<select key={target} id={target.startsWith("transport-") ? target : undefined} name="service" defaultValue={target.startsWith("transport-") ? target.slice(10) : undefined}>{logistics.services.map((service) => <option key={service.id} value={service.id}>{service.business_name} · up to {service.max_capacity} units</option>)}</select></label>
            <label>From<select name="source" value={sourceInventory?.id ?? ""} onChange={(event) => setSourceInventoryId(Number(event.target.value))}>{availableInventories.map((item) => <option key={item.id} value={item.id}>{item.label} · {regionName(item.region_id)} · {item.resource_name}</option>)}</select></label>
            <label>To<select name="destination" required disabled={!destinations.length}>{!destinations.length && <option value="">No connected inventory</option>}{destinations.map((item) => <option key={item.id} value={item.id}>{item.label} · {regionName(item.region_id)}</option>)}</select></label>
            <label>Units<input name="quantity" type="number" min="1" max={sourceInventory?.quantity ?? 1} defaultValue="1" required /></label>
            <button className="button button-gold" disabled={busy || !destinations.length}>Request player delivery</button>
          </form> : <Empty text="No player logistics company is advertising a suitable service. System freight remains available." />}
          {logistics.owned_businesses.map((business) => <article className="carrier-card" key={business.id}><div><span className="eyebrow">YOUR LOGISTICS COMPANY</span><h3>{business.name}</h3><p>{business.vehicles.length ? `${business.vehicles.length} commercial vehicle${business.vehicles.length === 1 ? "" : "s"}` : "No commercial vehicle yet"} · {money(business.account_balance_cents)} operating cash</p></div>
            {logistics.capital_contributions_enabled && <form className="world-form" onSubmit={(event) => {
              event.preventDefault();
              const amount = scToCents(new FormData(event.currentTarget).get("capital"));
              void action("capitalize_business", { p_business_id: business.id, p_amount_cents: amount, p_idempotency_key: actionKey() }, "Owner capital contributed to the business.");
            }}><label>Capital contribution (SC)<input name="capital" type="number" min="1" max={player.account.balance_cents / 100} step="0.01" required /></label><button className="button button-ghost" disabled={busy || player.account.balance_cents < 100}>Fund business</button></form>}
            {!business.vehicles.length && <div className="commercial-catalog">{logistics.catalog.map((vehicle) => <button key={vehicle.id} className="button button-ghost" disabled={busy || business.account_balance_cents < vehicle.purchase_price_cents} onClick={() => void action("purchase_commercial_vehicle", { p_business_id: business.id, p_catalog_id: vehicle.id, p_idempotency_key: actionKey() }, `${vehicle.name} added to ${business.name}.`)}><strong>{vehicle.name}</strong><small>{vehicle.capacity_units} units · {money(vehicle.purchase_price_cents)}</small></button>)}</div>}
            {!!business.vehicles.length && <form className="world-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void action("configure_logistics_service", { p_business_id: business.id, p_base_price_cents: scToCents(data.get("base")), p_per_km_cents: scToCents(data.get("km")), p_per_unit_cents: scToCents(data.get("unit")), p_advertised: true, p_idempotency_key: actionKey() }, "Carrier prices published."); }}><label>Base price (SC)<input name="base" type="number" min="1" step="0.01" defaultValue={centsToSC(business.service?.base_price_cents ?? 3000)} /></label><label>Per km (SC)<input name="km" type="number" min="0" step="0.01" defaultValue={centsToSC(business.service?.per_km_cents ?? 100)} /></label><label>Per unit (SC)<input name="unit" type="number" min="0" step="0.01" defaultValue={centsToSC(business.service?.per_unit_cents ?? 40)} /></label><button className="button button-ghost" disabled={busy}>Advertise service</button></form>}
          </article>)}
          {!!logistics.contracts.length && <div className="shipment-timeline">{logistics.contracts.map((contract) => { const provider = logistics.owned_businesses.some((business) => business.id === contract.logistics_business_id); const requester = contract.requester_citizen_id === player.citizen.id; const due = !!contract.arrives_at && new Date(contract.arrives_at).getTime() <= clock; return <article key={contract.id}><i className={contract.status} /><span><strong>{contract.quantity} {contract.resource_name} · {contract.provider_name}</strong><small>{regionName(contract.origin_region_id)} → {regionName(contract.destination_region_id)} · {titleCase(contract.status)} · capacity {contract.cargo_capacity}</small></span><b>{money(contract.delivery_price_cents)}</b>{provider && contract.status === "requested" && <button className="button button-ghost" disabled={busy} onClick={() => void action("accept_delivery_contract", { p_contract_id: contract.id, p_idempotency_key: actionKey() }, "Delivery accepted and in transit.")}>Accept</button>}{requester && contract.status === "requested" && <button className="button button-ghost" disabled={busy} onClick={() => void action("cancel_delivery_contract", { p_contract_id: contract.id, p_idempotency_key: actionKey() }, "Delivery request cancelled and escrow refunded.")}>Cancel</button>}{due && contract.status === "in_transit" && <button className="button button-gold" disabled={busy} onClick={() => void action("complete_delivery_contract", { p_contract_id: contract.id, p_idempotency_key: actionKey() }, "Delivery completed and escrow settled.")}>Complete</button>}</article>; })}</div>}
        </Panel>}
      </div>}
      {section === "events" && <><Panel className="community-board"><div className="section-heading"><div><span className="eyebrow">COMMUNITY NOTICEBOARD</span><h2>{region?.name} events</h2><p>Attendance comes only from real citizens.</p></div><CalendarDays /></div>
          <label className="event-region">Region <select aria-label="Event region" value={region?.id ?? ""} onChange={(event) => { setSelectedId(Number(event.target.value)); if (eventRegion) navigate("world", "events"); }}>
            {geography.regions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          {localEvents.length ? <div className="event-posters">{localEvents.map((event) => <article key={event.id} id={"event-" + event.id} tabIndex={-1}><span>{titleCase(event.event_type)}</span><h3>{event.title}</h3><p>{event.description}</p><small>{dateTime(event.starts_at)} · {event.attendance_count} attending</small>{!event.attending && <button className="button button-ghost" disabled={busy || current?.id !== event.region_id} onClick={() => void action("attend_community_event", { p_event_id: event.id, p_idempotency_key: actionKey() }, `You are attending ${event.title}.`)}>{current?.id === event.region_id ? "Attend" : "Travel here to attend"}</button>}</article>)}</div> : <Empty text="No citizen-organised events are scheduled here." />}
          <details className="event-creator"><summary>Host a local event</summary><form className="world-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void action("create_community_event", { p_region_id: region?.id, p_event_type: String(data.get("type")), p_title: String(data.get("title")), p_description: String(data.get("description")), p_starts_at: new Date(String(data.get("starts"))).toISOString(), p_ends_at: new Date(String(data.get("ends"))).toISOString(), p_idempotency_key: actionKey() }, "Your event is on the regional noticeboard."); }}><label>Event type<select name="type"><option value="local_market">Local market</option><option value="art_exhibition">Art exhibition</option><option value="vehicle_showcase">Vehicle showcase</option><option value="home_exhibition">Home exhibition</option><option value="business_fair">Business fair</option><option value="community_festival">Community festival</option></select></label><label>Title<input name="title" minLength={4} maxLength={80} required /></label><label>Poster text<textarea name="description" minLength={12} maxLength={400} required /></label><label>Starts (your local time)<input name="starts" type="datetime-local" required /></label><label>Ends<input name="ends" type="datetime-local" required /></label><button className="button button-gold" disabled={busy}>Publish event</button></form></details>
        </Panel>
      <Panel className="projects-strip"><div className="section-heading"><div><span className="eyebrow">VISIBLE PUBLIC WORKS</span><h2>Projects in {region?.name}</h2><p>Voluntary contributions and authorised treasury spending are both conserved in the ledger.</p></div><Landmark /></div>
        <div className="project-cards">{localProjects.map((project) => {
          const funded = project.citizen_funding_cents + project.government_funding_cents;
          const percent = Math.round(funded / project.target_cents * 100);
          return <article key={project.id} id={"project-" + project.id} tabIndex={-1} className={project.status === "complete" ? "complete" : ""}>
            <span>{titleCase(project.project_type)}</span><h3>{project.name}</h3><p>{project.description}</p>
            <div className="project-progress"><i style={{ width: percent + "%" }} /></div>
            <small>{money(funded)} of {money(project.target_cents)} · {percent}%</small>
            {project.status === "funding" && (project.appropriation_pending
              ? <a className="text-link" href="#/town/government">Funding is on the national ballot</a>
              : <form onSubmit={(event) => {
                event.preventDefault();
                const amount = scToCents(new FormData(event.currentTarget).get("amount"));
                void action("contribute_to_project", { p_project_id: project.id, p_amount_cents: amount, p_idempotency_key: actionKey() }, "Voluntary contribution recorded.");
              }}>
                <input name="amount" aria-label={"Amount for " + project.name + " in SC"} type="number" min={1} max={10000} step="0.01" placeholder="Amount in SC" required />
                <button className="button button-ghost" disabled={busy}>Contribute</button>
              </form>)}
            {project.status === "complete" && <><strong>Open to the community</strong><small>{publicProjectEffect(project.project_type)}</small></>}
          </article>;
        })}</div>
      </Panel></>}
      {section === "travel" && !!geography.journey_history.length && <Panel><div className="section-heading"><div><span className="eyebrow">PRIVATE TRAVEL RECORD</span><h2>Your recent journeys</h2></div><MapPin /></div><div className="compact-list">{geography.journey_history.map((journey) => <div key={journey.id}><span><strong>{regionName(journey.origin_region_id)} → {regionName(journey.destination_region_id)}</strong><small>{titleCase(journey.method)} · {dateTime(journey.departed_at)}</small></span><b>{money(journey.cost_cents)}</b></div>)}</div></Panel>}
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
  linkError,
  onLogout,
}: {
  player: PlayerState;
  email: string;
  linkError: boolean;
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
      {linkError && <p role="alert">X account linking did not finish. If the X account is already linked to another citizen, sign in to that citizen.</p>}
      <PublicProfileSettings citizen={player.citizen.id} />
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
