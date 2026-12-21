CREATE TABLE IF NOT EXISTS plus_reminders (
 profile uuid REFERENCES page_profiles(id) ON DELETE CASCADE,
 network text NOT NULL CHECK(network IN ('mainnet-beta','devnet')),
 enabled boolean NOT NULL DEFAULT true,
 PRIMARY KEY(profile,network)
);
