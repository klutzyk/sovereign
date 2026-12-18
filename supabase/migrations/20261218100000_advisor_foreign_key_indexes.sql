-- Cover remaining foreign keys reported by the post-Milestone 4.1 advisor.
create index elections_winner_candidate_id_idx
  on public.elections(winner_candidate_id)
  where winner_candidate_id is not null;

create index market_orders_resource_id_idx
  on public.market_orders(resource_id);

create index market_trades_seller_citizen_id_idx
  on public.market_trades(seller_citizen_id)
  where seller_citizen_id is not null;

create index market_trades_seller_business_id_idx
  on public.market_trades(seller_business_id)
  where seller_business_id is not null;
