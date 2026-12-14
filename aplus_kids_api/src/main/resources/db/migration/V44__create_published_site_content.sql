create table published_site_content (
  content_key varchar(120) primary key,
  payload text not null,
  updated_at timestamptz not null default now(),
  version bigint not null default 0
);
