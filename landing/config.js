const nooklyConfig = {
  supabaseUrl: "https://hsvkqzpkmxntfejzoyka.supabase.co",
  supabasePublishableKey: "sb_publishable_4liEaERL9K1gq4jXS-yqBg_eKMLQGtH",
  appStoreUrl: 'https://apps.apple.com/app/apple-store/id6810810549?pt=128672223&ct=site&mt=8',
  androidBetaGroupUrl: 'https://chat.whatsapp.com/F5FCx3KpMsgAytPHeTQreZ?s=cl&p=i&iam=2',
};

if (typeof window !== 'undefined') window.NOOKLY_CONFIG = nooklyConfig;
else module.exports = nooklyConfig;
