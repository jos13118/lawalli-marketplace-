-- ===========================================================================
-- LAWALLI GAMING ACCOUNT SALES — 0004_settings_seed.sql
-- Platform configuration: commission, currencies, payment providers, locale.
-- Everything here is editable by the administrator from the dashboard.
-- ===========================================================================

insert into settings (key, value) values

-- Platform commission (10% default, e.g. $100 sale -> $10 platform / $90 seller)
('commission_rate', '10'),

-- Minimum withdrawal amount in USD
('min_withdrawal_usd', '5'),

-- Payout hold: earnings move from pending -> available on delivery completion.
-- (0 = immediate release on completion; admin can raise this for extra safety)
('payout_hold_days', '0'),

('platform', '{
  "name": "LAWALLI GAMING ACCOUNT SALES",
  "tagline": "BUY • SELL • TRADE • WORLDWIDE.",
  "country": "SL",
  "support_email": "lawallimichael@gmail.com",
  "support_phone": "+232 79878610",
  "whatsapp": "+232 79878610"
}'),

-- Display currencies. `rate` = how many units equal 1 USD (administrator editable).
('currencies', '[
  {"code":"USD","name":"US Dollar","symbol":"$","rate":1,"decimals":2,"countries":["US","SL","NG","GH","KE","UG","TZ","ZM","RW","CI","SN","BW","MW","GM","LR","UG"]},
  {"code":"GBP","name":"British Pound","symbol":"£","rate":0.79,"decimals":2,"countries":["GB","IE"]},
  {"code":"EUR","name":"Euro","symbol":"€","rate":0.92,"decimals":2,"countries":["FR","DE","ES","IT","NL","PT","BE","AT","IE","FI","GR"]},
  {"code":"NGN","name":"Nigerian Naira","symbol":"₦","rate":1610,"decimals":0,"countries":["NG"]},
  {"code":"GHS","name":"Ghanaian Cedi","symbol":"GH₵","rate":15.6,"decimals":2,"countries":["GH"]},
  {"code":"SLE","name":"Sierra Leonean Leone","symbol":"Le","rate":22.7,"decimals":2,"countries":["SL"]},
  {"code":"KES","name":"Kenyan Shilling","symbol":"KSh","rate":129,"decimals":0,"countries":["KE"]},
  {"code":"ZAR","name":"South African Rand","symbol":"R","rate":18.4,"decimals":2,"countries":["ZA"]},
  {"code":"XOF","name":"West African CFA Franc","symbol":"CFA","rate":606,"decimals":0,"countries":["CI","SN","ML","BF","BJ","TG","NE","GW"]},
  {"code":"GMD","name":"Gambian Dalasi","symbol":"D","rate":70,"decimals":2,"countries":["GM"]},
  {"code":"CAD","name":"Canadian Dollar","symbol":"CA$","rate":1.36,"decimals":2,"countries":["CA"]},
  {"code":"INR","name":"Indian Rupee","symbol":"₹","rate":84,"decimals":2,"countries":["IN"]},
  {"code":"AED","name":"UAE Dirham","symbol":"AED","rate":3.67,"decimals":2,"countries":["AE"]}
]'),

-- Languages offered on the platform
('locales', '[
  {"code":"en","name":"English","flag":"🇬🇧"},
  {"code":"fr","name":"Français","flag":"🇫🇷"},
  {"code":"pt","name":"Português","flag":"🇵🇹"}
]'),

-- Payment providers + country/currency eligibility.
-- `enabled` is the administrator master switch; the platform additionally
-- refuses to show a provider whose country/currency is not supported.
('payment_providers', '[
  {
    "id":"paystack","name":"Paystack","kind":"gateway","enabled":true,"test_mode":true,
    "countries":["NG","GH","ZA","KE","CI","UG","ZM","RW","SN","TZ"],
    "currencies":["NGN","GHS","ZAR","KES","XOF","USD"],
    "methods":["card","mobile_money","bank_transfer","ussd"],
    "note":"Popular across Africa. Mobile money + cards + bank transfer."
  },
  {
    "id":"flutterwave","name":"Flutterwave","kind":"gateway","enabled":true,"test_mode":true,
    "countries":["NG","GH","KE","UG","TZ","ZM","RW","CI","SN","SL","GM","LR","MW","BW"],
    "currencies":["NGN","GHS","KES","UGX","TZS","ZMW","RWF","XOF","USD","SLE"],
    "methods":["card","mobile_money","bank_transfer","ussd"],
    "note":"Broad African coverage including Sierra Leone."
  },
  {
    "id":"stripe","name":"Stripe","kind":"gateway","enabled":true,"test_mode":true,
    "countries":["US","GB","CA","AU","IE","FR","DE","ES","IT","NL","SE","PL","DK","FI","NO","CH","BE","AT","PT","SG","JP","HK","NZ","MX","BR"],
    "currencies":["USD","GBP","EUR","CAD","AUD","CHF","SEK","DKK","NOK","PLN","SGD","JPY","NZD","BRL"],
    "methods":["card"],
    "note":"International bank cards worldwide."
  },
  {
    "id":"paypal","name":"PayPal","kind":"gateway","enabled":true,"test_mode":true,
    "countries":["US","GB","CA","AU","FR","DE","ES","IT","NL","SE","BE","AT","PT","IE","DK","FI","NO","CH","PL","SG","MX","BR","GH","KE","NG","ZA"],
    "currencies":["USD","GBP","EUR","CAD","AUD","CHF","SEK","PLN","BRL","MXN"],
    "methods":["wallet","card"],
    "note":"Global wallet payments."
  }
]'),

-- Homepage merchandising copy (editable by admin)
('home_content', '{
  "hero_title": "The world marketplace for gaming accounts",
  "hero_subtitle": "Buy, sell and trade verified gaming accounts, coins and items — secured escrow, worldwide payments, thousands of vetted sellers.",
  "hero_cta_buy": "Browse accounts",
  "hero_cta_sell": "Start selling",
  "stats": [
    {"label":"Countries served","value":"190+"},
    {"label":"Gaming categories","value":"8"},
    {"label":"Platform commission","value":"10%"},
    {"label":"Escrow protection","value":"100%"}
  ]
}');

-- ---------------------------------------------------------------------------
-- Categories — the Lawalli catalogue
-- ---------------------------------------------------------------------------
insert into categories (slug, name, name_fr, name_pt, description, icon, sort_order) values
  ('efootball',      'eFootball Accounts',      'Comptes eFootball',      'Contas eFootball',      'Ranked, legend and starter eFootball accounts.',            'Gamepad2',    1),
  ('ea-sports-fc',   'EA SPORTS FC Accounts',   'Comptes EA SPORTS FC',   'Contas EA SPORTS FC',   'FC Ultimate Team squads, coins and player accounts.',       'Trophy',      2),
  ('pubg-mobile',    'PUBG Mobile Accounts',    'Comptes PUBG Mobile',    'Contas PUBG Mobile',    'Conqueror and high-rank PUBG Mobile accounts.',             'Crosshair',   3),
  ('free-fire',      'Free Fire Accounts',      'Comptes Free Fire',      'Contas Free Fire',      'Grandmaster Free Fire accounts with rare skins.',           'Flame',       4),
  ('mobile-legends', 'Mobile Legends Accounts', 'Comptes Mobile Legends', 'Contas Mobile Legends', 'Mythic and legend Mobile Legends: Bang Bang accounts.',     'Swords',      5),
  ('roblox',         'Roblox Accounts',         'Comptes Roblox',         'Contas Roblox',         'Robux, limited items and aged Roblox accounts.',            'Blocks',      6),
  ('other-accounts', 'Other Gaming Accounts',   'Autres comptes de jeu',  'Outras contas de jogo', 'Valorant, Genshin, Call of Duty, Clash of Clans and more.', 'Joystick',    7),
  ('coins-items',    'Gaming Coins & Items',    'Pièces et objets',       'Moedas e itens',        'Coins, gems, skins and in-game items for every game.',      'Coins',       8);

-- ---------------------------------------------------------------------------
-- Default admin note: create the owner account with the FIRST registration
-- on a fresh platform using role=admin in the signup metadata, or promote an
-- existing account from SQL:
--   update profiles set role = 'admin', seller_status = 'approved'
--   where username = 'your_username';
-- (The bootstrap rule only allows an admin signup while the platform is empty.)
-- ---------------------------------------------------------------------------
