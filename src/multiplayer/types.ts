export interface Account {
  id: number;
  account_type: string;
  balance_cents: number;
}
export interface InventoryItem {
  resource_id: number;
  code: string;
  name: string;
  quantity: number;
  reserved_quantity: number;
}
export interface Citizen {
  id: number;
  username: string;
  title: string;
  district: string;
  wellbeing: number;
  reputation: number;
  nation_id: number;
  created_at: string;
}
export interface Business {
  id: number;
  name: string;
  business_type: string;
  status: string;
  job_slots: number;
  wage_cents: number;
  last_produced_at: string | null;
  plot_id: number | null;
  account: Account;
  inventory: InventoryItem[];
}
export interface Employment {
  id: number;
  business_id: number;
  business_name: string;
  business_type: string;
  occupation: string;
  wage_cents: number;
  experience_points: number;
  career_level: number;
  started_at: string;
}
export interface LedgerEntry {
  id: number;
  amount_cents: number;
  balance_after_cents: number;
  created_at: string;
  transaction_type: string;
  description: string;
}
export interface PlayerOrder {
  id: number;
  resource_id: number;
  remaining_quantity: number;
  initial_quantity: number;
  unit_price_cents: number;
  status: string;
  seller_business_id: number | null;
  created_at: string;
}
export interface PlayerState {
  citizen: Citizen;
  account: Account;
  inventory: InventoryItem[];
  employment: Employment | null;
  businesses: Business[];
  ledger: LedgerEntry[];
  orders: PlayerOrder[];
  government: {
    president_citizen_id: number | null;
    market_tax_bps: number;
    income_tax_bps: number;
    corporate_tax_bps: number;
  };
  world: { id: number; name: string; simulation_time: string; seed: string };
  nation: {
    id: number;
    name: string;
    currency_code: string;
    charter_status: string;
  };
}
export interface Resource {
  id: number;
  code: string;
  name: string;
  description: string;
}
export interface Plot {
  id: number;
  plot_key: string;
  name: string;
  terrain: string;
  resource_id: number | null;
  yield_index: number;
  price_cents: number;
  owner_citizen_id: number | null;
  public_trust: boolean;
}
export interface WorldBusiness {
  id: number;
  name: string;
  business_type: string;
  owner_citizen_id: number | null;
  owner_username: string | null;
  is_system_operated: boolean;
  job_slots: number;
  wage_cents: number;
  status: string;
  employee_count: number;
}
export interface MarketOrder {
  id: number;
  resource_id: number;
  resource_code: string;
  resource_name: string;
  seller_citizen_id: number | null;
  seller_business_id: number | null;
  seller_name: string;
  system_operated: boolean;
  remaining_quantity: number;
  unit_price_cents: number;
  created_at: string;
}
export interface Trade {
  id: number;
  resource_id: number;
  resource_code: string;
  quantity: number;
  unit_price_cents: number;
  gross_cents: number;
  tax_cents: number;
  subsidy_cents?: number;
  created_at: string;
}
export interface Candidate {
  id: number;
  citizen_id: number;
  username: string;
  party_name: string;
  statement: string;
  votes: number;
}
export interface Election {
  id: number;
  title: string;
  status: string;
  starts_at: string;
  ends_at: string;
  winner_candidate_id: number | null;
  has_voted: boolean;
  candidates: Candidate[];
}
export interface Proposal {
  id: number;
  proposer_citizen_id: number;
  proposer_username: string;
  title: string;
  summary: string;
  policy_type: string;
  proposed_value: number;
  status: string;
  opens_at: string;
  closes_at: string;
  has_voted: boolean;
  yes_votes: number;
  no_votes: number;
}
export interface WorldEvent {
  id: number;
  event_type: string;
  category: string;
  headline: string;
  body: string;
  created_at: string;
}
export interface SimulationTick {
  id: number;
  tick_type: string;
  scheduled_for: string;
  status: string;
  processed_count: number;
  completed_at: string | null;
}
export interface WorldState {
  citizen_count: number;
  resources: Resource[];
  plots: Plot[];
  businesses: WorldBusiness[];
  market_orders: MarketOrder[];
  recent_trades: Trade[];
  government: {
    president_citizen_id: number | null;
    president_username: string | null;
    income_tax_bps: number;
    corporate_tax_bps: number;
    market_tax_bps: number;
    presidential_term_days: number;
    president_term_ends_at: string | null;
    treasury_balance_cents: number;
  };
  election: Election | null;
  proposals: Proposal[];
  events: WorldEvent[];
  ticks: SimulationTick[];
}
export interface RegionResource {
  code: string;
  name: string;
  availability: "abundant" | "local" | "imported";
  note: string;
}
export interface Region {
  id: number;
  code: string;
  name: string;
  identity: string;
  description: string;
  visual_style: "capital" | "agricultural" | "forest" | "industrial" | "coastal";
  map_x: number;
  map_y: number;
  landmark: string;
  specialisations: string[];
  public_services: string[];
  resources: RegionResource[];
  business_count: number;
  job_count: number;
  property_count: number;
  market_count: number;
}
export interface RegionConnection {
  id: number;
  origin_region_id: number;
  destination_region_id: number;
  route_name: string;
  distance_km: number;
  public_minutes: number;
  vehicle_minutes: number;
  cycle_minutes: number;
  public_cost_cents: number;
  vehicle_cost_cents: number;
  methods: string[];
  improvement_level: number;
}
export interface GeographyState {
  location: { current_region_id: number; residence_region_id: number };
  active_journey: null | {
    id: number;
    origin_region_id: number;
    destination_region_id: number;
    method: string;
    cost_cents: number;
    departed_at: string;
    arrives_at: string;
  };
  regions: Region[];
  connections: RegionConnection[];
  businesses: Array<{ id: number; name: string; business_type: string; region_id: number; wage_cents: number; vacancies: number }>;
  properties: Array<{ id: number; name: string; region_id: number; price_cents: number; prestige: number; visual_style: string }>;
  market_orders: Array<{ id: number; region_id: number; resource_name: string; remaining_quantity: number; unit_price_cents: number }>;
  logistics_inventories: Array<{ id: number; label: string; region_id: number; resource_id: number; resource_name: string; quantity: number; reserved_quantity: number }>;
  journey_history: Array<{ id: number; origin_region_id: number; destination_region_id: number; method: string; cost_cents: number; departed_at: string; arrived_at: string | null }>;
  shipments: Array<{ id: number; origin_region_id: number; destination_region_id: number; resource_name: string; quantity: number; method: string; delivery_cost_cents: number; status: string; created_at: string; arrives_at: string; delivered_at: string | null }>;
  events: Array<{ id: number; region_id: number; organiser_citizen_id: number; organiser_name: string; event_type: string; title: string; description: string; starts_at: string; ends_at: string; status: string; attendance_count: number; attending: boolean }>;
  projects: Array<{ id: number; region_id: number; name: string; description: string; project_type: string; target_cents: number; citizen_funding_cents: number; government_funding_cents: number; status: string; completed_at: string | null; appropriation_pending?: boolean }>;
}
export interface LogisticsState {
  capital_contributions_enabled?: boolean;
  catalog: Array<{ id: number; code: string; name: string; description: string; capacity_units: number; purchase_price_cents: number; operating_cost_cents: number; duration_reduction_minutes: number; visual_style: string }>;
  services: Array<{ id: number; business_id: number; business_name: string; region_id: number; base_price_cents: number; per_km_cents: number; per_unit_cents: number; max_capacity: number }>;
  owned_businesses: Array<{ id: number; name: string; region_id: number; account_balance_cents: number; service: null | { id: number; base_price_cents: number; per_km_cents: number; per_unit_cents: number; advertised: boolean }; vehicles: Array<{ id: number; name: string; capacity_units: number; operating_cost_cents: number; is_active: boolean }> }>;
  contracts: Array<{ id: number; requester_citizen_id: number; logistics_business_id: number; provider_name: string; resource_name: string; origin_region_id: number; destination_region_id: number; quantity: number; cargo_capacity: number; delivery_price_cents: number; operating_cost_cents: number; status: string; requested_at: string; expires_at: string; arrives_at: string | null; delivered_at: string | null }>;
}
export interface PublicAchievement {
  title: string;
  description: string;
  awarded_at: string;
}
export interface PublicCitizen {
  id: number;
  username: string;
  title: string;
  district: string;
  biography: string | null;
  created_at: string;
  business: { id: number; name: string } | null;
  party: { id: number; name: string; colour: string } | null;
  occupation: { business_name: string; title: string } | null;
  achievements: PublicAchievement[];
}
export interface PoliticalParty {
  id: number;
  name: string;
  slug: string;
  description: string;
  manifesto: string;
  colour: string;
  founder_citizen_id: number;
  founder_username: string;
  created_at: string;
  member_count: number;
  is_member: boolean;
  can_manage: boolean;
  endorsed_candidate_id: number | null;
  endorsed_candidate_username: string | null;
}
export interface PublicComment {
  id: number;
  author_citizen_id: number;
  author_username: string;
  body: string;
  created_at: string;
}
export interface PublicStatement {
  id: number;
  author_citizen_id: number;
  author_username: string;
  party_id: number | null;
  party_name: string | null;
  party_colour: string | null;
  proposal_id: number | null;
  statement_type: string;
  body: string;
  created_at: string;
  support_count: number;
  oppose_count: number;
  my_reaction: "support" | "oppose" | null;
  comments: PublicComment[];
}
export interface SocietyState {
  citizens: PublicCitizen[];
  parties: PoliticalParty[];
  statements: PublicStatement[];
  my_party_id: number | null;
}
export interface ActivityItem {
  id: string;
  event_type: string;
  headline: string;
  body: string;
  created_at: string;
  target: string;
  priority: number;
}
export interface PartyMember {
  citizen_id: number;
  username: string;
  role: "founder" | "officer" | "member";
  joined_at: string;
}
export interface GovernmentPrograms {
  welfare_payment_cents: number;
  welfare_eligibility_wellbeing: number;
  welfare_effective_at: string | null;
  welfare_eligible: boolean;
  welfare_claimed_today: boolean;
  food_subsidy_bps: number;
  food_subsidy_effective_at: string | null;
  food_subsidy_daily_unit_limit: number;
  food_subsidy_max_unit_price_cents: number;
  food_subsidized_units_today: number;
}
export interface PersonalContext {
  since: string;
  items: ActivityItem[];
  blocked_citizen_ids: number[];
  managed_party: { id: number; name: string; members: PartyMember[] } | null;
  programs: GovernmentPrograms;
}
export interface LifeProfile {
  display_name: string;
  biography: string;
  avatar_style: "sunrise" | "forest" | "ocean" | "orchid" | "ember" | "midnight";
  skin_tone: "light" | "warm" | "deep" | "dark";
  hairstyle: "crop" | "waves" | "coils" | "bob";
  hair_colour: "umber" | "black" | "copper" | "silver";
  facial_appearance: "soft" | "bright" | "freckled" | "serene";
  outfit: "teal" | "gold" | "red" | "blue";
  accessory: "none" | "glasses" | "scarf";
  background: "sun" | "sky" | "leaf" | "lilac";
  aspiration: "home" | "business" | "explore" | "friends" | "collect" | "influence";
  show_possessions_publicly: boolean;
  home_access: "public" | "friends" | "private";
  onboarding_dismissed: boolean;
  reputation: number;
}
export interface HomeCatalogItem {
  id: number;
  code: string;
  name: string;
  description: string;
  location: string;
  tier: number;
  price_cents: number;
  prestige: number;
  visual_style: "apartment" | "cottage" | "family" | "villa" | "mansion";
  allowed_slots: string[];
  founding_supply?: number | null;
  remaining_supply?: number | null;
}
export interface OwnedHome extends Omit<HomeCatalogItem, "id" | "price_cents"> {
  id: number;
  home_catalog_id: number;
  is_primary: boolean;
  acquired_at: string;
}
export interface PossessionCatalogItem {
  id: number;
  code: string;
  name: string;
  description: string;
  category: "furniture" | "decoration" | "clothing" | "accessory" | "collectible" | "watch" | "jewellery" | "artwork" | "antique" | "memorabilia";
  slot_type: string | null;
  price_cents: number;
  prestige: number;
  visual_style: string;
  collection_code?: string | null;
  edition_size?: number | null;
  remaining_quantity?: number | null;
}
export interface OwnedPossession extends PossessionCatalogItem {
  possession_catalog_id: number;
  acquired_at: string;
  furnished: boolean;
  transfer_locked: boolean;
}
export interface HomeFurnishing {
  home_id: number;
  slot_type: string;
  possession_id: number;
  name: string;
  visual_style: string;
}
export interface RoomState {
  home_id: number;
  name: string;
  location: string;
  tier: number;
  revision: number | null;
  style_id: import("../domain/homeLayout").RoomStyleId;
  placements: Array<import("../domain/homeLayout").FurniturePlacement & { name: string; locked: boolean }>;
}
export interface LifeGoal {
  code: string;
  title: string;
  detail: string;
  target: string;
  complete: boolean;
}
export interface ConsumerRecipe {
  id: number;
  code: string;
  business_type: string;
  product_id: number;
  product_name: string;
  product_description: string;
  visual_style: string;
  output_quantity: number;
  duration_minutes: number;
  operating_cost_cents: number;
  inputs: Array<{ resource_id: number; code: string; name: string; quantity: number }>;
}
export interface ShopListing {
  id: number;
  business_id: number;
  business_name: string;
  owner_citizen_id: number | null;
  owner_username: string | null;
  system_operated: boolean;
  product_id: number;
  product_name: string;
  description: string;
  category: PossessionCatalogItem["category"];
  slot_type: string | null;
  visual_style: string;
  remaining_quantity: number;
  unit_price_cents: number;
  created_at: string;
}
export interface BusinessProduct {
  business_id: number;
  product_id: number;
  product_name: string;
  visual_style: string;
  quantity: number;
  reserved_quantity: number;
  listings: Array<{ id: number; remaining_quantity: number; unit_price_cents: number; status: string }>;
}
export interface ResaleListing {
  id: number;
  possession_id: number;
  seller_citizen_id: number;
  seller_username: string;
  product_id: number;
  product_name: string;
  description: string;
  category: PossessionCatalogItem["category"];
  slot_type: string | null;
  visual_style: string;
  price_cents: number;
  created_at: string;
}
export interface PossessionGift {
  id: number;
  possession_id: number;
  sender_citizen_id: number;
  sender_username: string;
  recipient_citizen_id: number;
  recipient_username: string;
  product_name: string;
  visual_style: string;
  message: string;
  status: string;
  created_at: string;
}
export interface CitizenFriend {
  citizen_id: number;
  username: string;
  display_name: string;
  avatar_style: LifeProfile["avatar_style"];
  home_access: LifeProfile["home_access"];
  friends_since: string;
}
export interface FriendRequest {
  id: number;
  sender_citizen_id: number;
  sender_username: string;
  recipient_citizen_id: number;
  recipient_username: string;
  status: string;
  created_at: string;
}
export interface PurchaseHistoryItem {
  kind: "shop" | "resale";
  id: number;
  product_name: string;
  counterparty: string;
  gross_cents: number;
  tax_cents: number;
  created_at: string;
}
export interface LifeState {
  profile: LifeProfile;
  home_catalog: HomeCatalogItem[];
  homes: OwnedHome[];
  shop: PossessionCatalogItem[];
  possessions: OwnedPossession[];
  furnishings: HomeFurnishing[];
  room_layout?: RoomState | null;
  consumer_recipes: ConsumerRecipe[];
  shop_listings: ShopListing[];
  business_products: BusinessProduct[];
  resale_market: ResaleListing[];
  gifts: PossessionGift[];
  friends: CitizenFriend[];
  friend_requests: FriendRequest[];
  purchase_history: PurchaseHistoryItem[];
  goals: LifeGoal[];
}
export interface PropertyListing {
  id: number;
  home_id: number;
  seller_citizen_id: number;
  seller_name: string;
  asking_price_cents: number;
  created_at: string;
  name: string;
  description: string;
  location: string;
  prestige: number;
  visual_style: HomeCatalogItem["visual_style"];
  allowed_slots: string[];
}
export interface RentalListing {
  id: number;
  home_id: number;
  landlord_citizen_id: number;
  landlord_name: string;
  weekly_rent_cents: number;
  created_at: string;
  name: string;
  description: string;
  location: string;
  prestige: number;
  visual_style: HomeCatalogItem["visual_style"];
  allowed_slots: string[];
}
export interface RentalAgreement extends Omit<RentalListing, "id" | "landlord_name" | "description" | "created_at"> {
  id: number;
  landlord_name: string;
  tenant_citizen_id: number;
  tenant_name: string;
  status: "active" | "delinquent" | "ended";
  is_primary: boolean;
  started_at: string;
  next_due_at: string;
  missed_attempts: number;
  ended_at: string | null;
  end_reason: string | null;
}
export interface WealthState {
  system_properties: Array<HomeCatalogItem & { founding_supply: number; remaining_supply: number }>;
  property_listings: PropertyListing[];
  property_history: Array<{ id: number; home_id: number; name: string; sale_type: "system" | "resale"; gross_cents: number; tax_cents: number; created_at: string; purchased: boolean; counterparty: string }>;
  rental_listings: RentalListing[];
  rental_agreements: RentalAgreement[];
  rental_payments: Array<{ id: number; agreement_id: number; due_at: string; amount_cents: number; status: "paid" | "missed"; created_at: string }>;
  rental_furnishings: HomeFurnishing[];
  showcases: Array<{ possession_id: number; position: number }>;
  businesses: Array<{ id: number; brand_id: number | null; brand_name: string | null; brand_colour: string | null; description: string; emblem: string; specialisation: string | null; production_level: number; retail_level: number; staffing_level: number; establishment_count: number }>;
  collections: Array<{ collection_code: string; owned_count: number; item_count: number; item_names: string[] }>;
}
export interface PublicLifeProfile {
  citizen_id: number;
  display_name: string;
  avatar_style: LifeProfile["avatar_style"];
  skin_tone: LifeProfile["skin_tone"];
  hairstyle: LifeProfile["hairstyle"];
  hair_colour: LifeProfile["hair_colour"];
  facial_appearance: LifeProfile["facial_appearance"];
  outfit: LifeProfile["outfit"];
  accessory: LifeProfile["accessory"];
  background: LifeProfile["background"];
  aspiration: LifeProfile["aspiration"];
  home_access: LifeProfile["home_access"];
  can_visit: boolean;
  primary_home: {
    id: number;
    name: string;
    location: string;
    visual_style: HomeCatalogItem["visual_style"];
    prestige: number;
    allowed_slots: string[];
  } | null;
  furnishings: Array<{ slot_type: string; name: string; visual_style: string }> | null;
  room_layout?: RoomState | null;
  possessions: Array<{
    name: string;
    category: PossessionCatalogItem["category"];
    visual_style: string;
    prestige: number;
  }> | null;
  collection_is_public: boolean;
}

export type VehicleCategory =
  | "bicycle"
  | "scooter"
  | "compact"
  | "family"
  | "premium"
  | "sports"
  | "luxury";
export interface VehicleCatalogItem {
  id: number;
  code: string;
  name: string;
  description: string;
  category: VehicleCategory;
  tier: number;
  price_cents: number;
  prestige: number;
  visual_style: string;
  edition_size: number;
  remaining_quantity: number;
}
export interface OwnedVehicle extends Omit<VehicleCatalogItem, "id" | "edition_size" | "remaining_quantity"> {
  id: number;
  vehicle_catalog_id: number;
  is_active: boolean;
  acquisition_type: "dealership" | "resale";
  acquired_at: string;
  transfer_locked: boolean;
}
export interface VehicleResaleListing {
  id: number;
  vehicle_id: number;
  seller_citizen_id: number;
  seller_username: string;
  vehicle_catalog_id: number;
  name: string;
  description: string;
  category: VehicleCategory;
  tier: number;
  prestige: number;
  visual_style: string;
  price_cents: number;
  created_at: string;
}
export interface VehicleHistoryItem {
  id: number;
  sale_type: "dealership" | "resale";
  name: string;
  gross_cents: number;
  tax_cents: number;
  created_at: string;
  counterparty: string;
  purchased: boolean;
}
export interface VehicleState {
  show_vehicles_publicly: boolean;
  catalog: VehicleCatalogItem[];
  vehicles: OwnedVehicle[];
  resale_market: VehicleResaleListing[];
  history: VehicleHistoryItem[];
}
export interface PublicVehicleProfile {
  citizen_id: number;
  collection_is_public: boolean;
  vehicles: Array<{
    name: string;
    category: VehicleCategory;
    prestige: number;
    visual_style: string;
    is_active: boolean;
  }> | null;
}
