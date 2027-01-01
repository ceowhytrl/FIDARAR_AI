import { Link } from "wouter";
import { Card } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Privacy Policy for FIDARAR AI by WHYTRL.
 * Plain and honest: describes what the app actually stores, with no invented
 * certifications, guarantees or contact details.
 */
export function PrivacyPage() {
  const { t } = useLanguage();

  const sections: { title: string; body: string }[] = [
    {
      title: t("1. What we collect", "১. আমরা যা সংগ্রহ করি"),
      body: t(
        "When you create an account, we store the name and email address you provide and a protected form of your password. When you use FIDARAR AI, we store your conversations and messages so the app can show them back to you, along with basic account and usage records needed to run the service (for example sign-in times and, if payments are enabled, transaction records).",
        "অ্যাকাউন্ট তৈরি করলে আমরা আপনার দেওয়া নাম ও ইমেইল ঠিকানা এবং পাসওয়ার্ডের সুরক্ষিত রূপ সংরক্ষণ করি। FIDARAR AI ব্যবহার করলে আপনার কথোপকথন ও বার্তা সংরক্ষণ করা হয় যাতে অ্যাপ সেগুলো আপনাকে আবার দেখাতে পারে। এছাড়া সেবা চালাতে দরকারি মৌলিক অ্যাকাউন্ট ও ব্যবহারের রেকর্ড থাকে (যেমন সাইন ইন-এর সময় এবং পেমেন্ট চালু থাকলে লেনদেনের রেকর্ড)।"
      ),
    },
    {
      title: t("2. How we use it", "২. কীভাবে ব্যবহার করি"),
      body: t(
        "We use this information to operate the service: signing you in, saving and displaying your chats, keeping accounts secure, and understanding overall usage so we can fix problems and improve FIDARAR AI. We do not sell your personal information.",
        "এই তথ্য সেবা চালাতে ব্যবহার করা হয়: সাইন ইন করানো, আপনার চ্যাট সংরক্ষণ ও দেখানো, অ্যাকাউন্ট নিরাপদ রাখা, এবং সামগ্রিক ব্যবহার বুঝে সমস্যা ঠিক করা ও FIDARAR AI উন্নত করা। আমরা আপনার ব্যক্তিগত তথ্য বিক্রি করি না।"
      ),
    },
    {
      title: t("3. AI providers", "৩. AI সেবাদাতা"),
      body: t(
        "To generate responses, your messages may be sent to third-party AI model providers configured for the service. Those providers process the messages to produce a reply under their own terms and privacy policies. Please avoid sharing highly sensitive information (such as passwords, one-time codes or financial credentials) in chats.",
        "উত্তর তৈরি করতে আপনার বার্তা সেবার জন্য নির্ধারিত তৃতীয় পক্ষের AI মডেল সেবাদাতাদের কাছে পাঠানো হতে পারে। তারা নিজেদের শর্ত ও গোপনীয়তা নীতি অনুযায়ী উত্তর তৈরির জন্য বার্তা প্রক্রিয়া করে। অনুগ্রহ করে চ্যাটে খুব সংবেদনশীল তথ্য (যেমন পাসওয়ার্ড, একবার ব্যবহারের কোড বা আর্থিক তথ্য) দেবেন না।"
      ),
    },
    {
      title: t("4. Cookies and local storage", "৪. কুকি ও লোকাল স্টোরেজ"),
      body: t(
        "The app uses a sign-in cookie to keep you logged in and may store small preferences (such as language or theme) in your browser. These are used to make the app work, not to track you across other websites.",
        "আপনাকে সাইন ইন রাখতে অ্যাপ একটি কুকি ব্যবহার করে এবং ভাষা বা থিমের মতো ছোট পছন্দ আপনার ব্রাউজারে সংরক্ষণ করতে পারে। এগুলো অ্যাপ চালানোর জন্য, অন্য ওয়েবসাইটে আপনাকে অনুসরণ করার জন্য নয়।"
      ),
    },
    {
      title: t("5. Payments", "৫. পেমেন্ট"),
      body: t(
        "If paid plans are enabled, payments are processed by third-party payment providers. Card or mobile-banking credentials are entered with those providers, not stored by FIDARAR AI. We keep transaction records (such as amount, plan and status) needed for your payment history.",
        "পেইড প্ল্যান চালু থাকলে পেমেন্ট তৃতীয় পক্ষের পেমেন্ট সেবাদাতারা পরিচালনা করে। কার্ড বা মোবাইল ব্যাংকিংয়ের তথ্য তাদের কাছেই দেওয়া হয়, FIDARAR AI তা সংরক্ষণ করে না। আপনার পেমেন্ট ইতিহাসের জন্য দরকারি লেনদেনের রেকর্ড (যেমন পরিমাণ, প্ল্যান ও অবস্থা) আমরা রাখি।"
      ),
    },
    {
      title: t("6. Security", "৬. নিরাপত্তা"),
      body: t(
        "We take reasonable steps to protect account information, such as storing passwords in protected form and limiting access to account data. No online service can guarantee complete security, so please use a strong, unique password.",
        "অ্যাকাউন্টের তথ্য রক্ষায় আমরা যুক্তিসংগত পদক্ষেপ নিই, যেমন পাসওয়ার্ড সুরক্ষিত রূপে রাখা এবং অ্যাকাউন্টের তথ্যে প্রবেশ সীমিত রাখা। কোনো অনলাইন সেবাই সম্পূর্ণ নিরাপত্তার নিশ্চয়তা দিতে পারে না, তাই শক্তিশালী ও আলাদা পাসওয়ার্ড ব্যবহার করুন।"
      ),
    },
    {
      title: t("7. Your choices", "৭. আপনার পছন্দ"),
      body: t(
        "You can view and update your profile information in account settings, delete conversations from within the app where that option is available, and stop using the service at any time. Some records may be kept where needed for security, payment history or legal reasons.",
        "অ্যাকাউন্ট সেটিংসে আপনি প্রোফাইলের তথ্য দেখতে ও বদলাতে পারেন, অ্যাপে অপশন থাকলে কথোপকথন মুছতে পারেন, এবং যেকোনো সময় সেবা ব্যবহার বন্ধ করতে পারেন। নিরাপত্তা, পেমেন্ট ইতিহাস বা আইনি কারণে কিছু রেকর্ড রাখা হতে পারে।"
      ),
    },
    {
      title: t("8. Children", "৮. শিশুদের ক্ষেত্রে"),
      body: t(
        "FIDARAR AI is not directed at children. If you believe a child has created an account without appropriate permission, please let us know through the app so we can review it.",
        "FIDARAR AI শিশুদের জন্য তৈরি নয়। যথাযথ অনুমতি ছাড়া কোনো শিশু অ্যাকাউন্ট খুলেছে মনে হলে অ্যাপের মাধ্যমে জানান, আমরা বিষয়টি দেখব।"
      ),
    },
    {
      title: t("9. Changes to this policy", "৯. নীতির পরিবর্তন"),
      body: t(
        "FIDARAR AI is under active development, so this policy may be updated as features change. The version shown on this page is the current one.",
        "FIDARAR AI এখনো সক্রিয়ভাবে তৈরি হচ্ছে, তাই সুবিধা বদলালে এই নীতিও হালনাগাদ হতে পারে। এই পেজে দেখানো সংস্করণটিই বর্তমান।"
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-6">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-br from-purple-500 to-blue-500 rounded-lg mb-4">
            <span className="text-white font-bold text-xl">F</span>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">{t("Privacy Policy", "গোপনীয়তা নীতি")}</h1>
          <p className="text-gray-400">FIDARAR AI — {t("by WHYTRL", "WHYTRL-এর তৈরি")}</p>
        </div>
        <Card className="p-8 bg-slate-800/50 border-slate-700 space-y-6">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-lg font-semibold text-white mb-2">{section.title}</h2>
              <p className="text-gray-300 leading-relaxed">{section.body}</p>
            </section>
          ))}
          <p className="text-sm text-gray-400 pt-2 border-t border-slate-700">
            {t("See also our", "আরও দেখুন আমাদের")}{" "}
            <Link href="/terms" className="text-purple-400 hover:text-purple-300">
              {t("Terms of Service", "সেবার শর্তাবলি")}
            </Link>
            .
          </p>
        </Card>
      </div>
    </div>
  );
}

export default PrivacyPage;
