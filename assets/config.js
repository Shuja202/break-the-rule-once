// Everything you are likely to change lives in this file.
// The anon key is meant to be public: the database rules in supabase/schema.sql
// only let visitors add an order, never read one.
window.APP_CONFIG = {
  supabaseUrl: "https://YOUR-PROJECT-ID.supabase.co",
  supabaseAnonKey: "YOUR-ANON-PUBLIC-KEY",
  screenshotBucket: "payment-screenshots",

  groupName: "Parents for STEM",
  ownerName: "Shuja",

  // Prices are in rupees. The id must match the list in supabase/schema.sql.
  tiers: [
    {
      id: "chai",
      name: "Chai",
      price: 300,
      gets: "A birthday wish in the group, on the day.",
    },
    {
      id: "latte",
      name: "Latte",
      price: 700,
      gets: "The wish, plus one honest compliment about them.",
    },
    {
      id: "behind_the_scenes",
      name: "Behind the scenes",
      price: 1500,
      gets: "The wish, a compliment, and a few lines on what they quietly do for everyone.",
    },
  ],

  // Put your QR images in the assets folder and fill in the account details.
  payment: {
    easypaisa: {
      label: "EasyPaisa",
      qr: "assets/qr-easypaisa.svg",
      accountTitle: "Account title",
      accountNumber: "03XX XXXXXXX",
    },
    jazzcash: {
      label: "JazzCash",
      qr: "assets/qr-jazzcash.svg",
      accountTitle: "Account title",
      accountNumber: "03XX XXXXXXX",
    },
  },

  maxScreenshotMB: 5,
};
