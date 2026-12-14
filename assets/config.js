// Everything you are likely to change lives in this file.
// The anon key is meant to be public: the database rules in supabase/schema.sql
// only let visitors add an order, never read one.
window.APP_CONFIG = {
  supabaseUrl: "https://udbvbmpttvbardfddzwi.supabase.co",
  supabaseAnonKey: "sb_publishable_mq7JZrhVaZupRgxehkGEbA_bXQKUI1g",
  screenshotBucket: "payment-screenshots",

  groupName: "Parents for STEM",
  ownerName: "Shuja",

  // Prices are in rupees. The id must match the list in supabase/schema.sql.
  // `asks` lists the extra questions the form shows for that coffee.
  tiers: [
    {
      id: "chai",
      name: "Chai",
      price: 300,
      gets: "A birthday wish in the group, on the day.",
      asks: [],
    },
    {
      id: "latte",
      name: "Latte",
      price: 700,
      gets: "The wish, plus one honest compliment.",
      asks: ["compliment"],
    },
    {
      id: "behind_the_scenes",
      name: "Behind the scenes",
      price: 1500,
      gets: "The wish, a compliment, and what they quietly do for everyone.",
      asks: ["compliment", "quiet_help"],
    },
  ],

  // Where the money goes. The page draws a Raast QR from the IBAN with the exact
  // amount already filled in (using sendkardo-qr), so people can pay from
  // EasyPaisa, JazzCash, NayaPay or any bank app.
  // With one account there is no picker. Add a second entry to let people choose
  // (and add its key to the payment_method list in supabase/schema.sql).
  // `qr` (optional) is a fixed image shown if the QR can't be drawn; `logo` (optional) shows on the picker.
  accountTitle: "Shujaul Hassan",
  payment: {
    nayapay: {
      label: "NayaPay",
      iban: "PK28NAYA1234503093215804",
      accountNumber: "0309 3215804",
      qr: "",
      logo: "",
    },
  },

  maxScreenshotMB: 5,
};
