-- Keep catalogue copy portable across migration clients with different console encodings.
update public.vehicle_catalog
set description='A low, vivid sports coupe whose swept silhouette makes every arrival feel like an occasion.'
where code='kestrel_sprint';
