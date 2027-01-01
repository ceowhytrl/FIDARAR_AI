import { Link } from "wouter";
import { Card } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Terms of Service for FIDARAR AI by WHYTRL.
 * Deliberately plain and honest: no invented prices, guarantees or support promises.
 * Paid plans, when available, are described on the payment page with prices from the server.
 */
export function TermsPage() {
  const { t } = useLanguage();

  const sections: { title: string; body: string }[] = [
    {
      title: t("1. The service", "১. সেবা সম্পর্কে"),
      body: t(
        "FIDARAR AI is an AI chat application provided by WHYTRL. By creating an account or using the service, you agree to these terms. If you do not agree, please do not use the service.",
        "FIDARAR AI হলো WHYTRL-এর একটি AI চ্যাট অ্যাপ্লিকেশন। অ্যাকাউন্ট তৈরি করলে বা সেবাটি ব্যবহার করলে আপনি এই শর্তাবলিতে সম্মত হচ্ছেন। সম্মত না হলে অনুগ্রহ করে সেবাটি ব্যবহার করবেন না।"
      ),
    },
    {
      title: t("2. Your account", "২. আপনার অ্যাকাউন্ট"),
      body: t(
        "You are responsible for keeping your password safe and for activity under your account. Give accurate information when you sign up, and tell us through the app if you believe your account has been used without your permission.",
        "আপনার পাসওয়ার্ড নিরাপদ রাখা এবং আপনার অ্যাকাউন্টের অধীনে হওয়া কাজের দায়িত্ব আপনার। সাইন আপের সময় সঠিক তথ্য দিন, এবং অনুমতি ছাড়া কেউ আপনার অ্যাকাউন্ট ব্যবহার করেছে মনে হলে অ্যাপের মাধ্যমে জানান।"
      ),
    },
    {
      title: t("3. Acceptable use", "৩. গ্রহণযোগ্য ব্যবহার"),
      body: t(
        "Do not use FIDARAR AI to break the law, harm others, spread spam or malware, or try to access other people's accounts or data. Do not attempt to overload, reverse-engineer in order to bypass limits, or misuse the service in ways that degrade it for others.",
        "আইন ভাঙতে, অন্যের ক্ষতি করতে, স্প্যাম বা ক্ষতিকর সফটওয়্যার ছড়াতে, অথবা অন্যের অ্যাকাউন্ট বা তথ্যে ঢুকতে FIDARAR AI ব্যবহার করবেন না। সীমা এড়াতে বা অন্যের ব্যবহারে বাধা দিতে সেবাটির অপব্যবহার করবেন না।"
      ),
    },
    {
      title: t("4. AI responses", "৪. AI-এর উত্তর"),
      body: t(
        "AI responses can be wrong, incomplete or out of date. They are not professional advice (for example medical, legal or financial advice). Please check important information from reliable sources before acting on it.",
        "AI-এর উত্তর ভুল, অসম্পূর্ণ বা পুরোনো হতে পারে। এগুলো পেশাদার পরামর্শ নয় (যেমন চিকিৎসা, আইনি বা আর্থিক পরামর্শ)। গুরুত্বপূর্ণ তথ্যের ভিত্তিতে সিদ্ধান্ত নেওয়ার আগে নির্ভরযোগ্য উৎস থেকে যাচাই করে নিন।"
      ),
    },
    {
      title: t("5. Your content", "৫. আপনার কনটেন্ট"),
      body: t(
        "Content you submit remains yours. You give WHYTRL permission to store and process it only as needed to run the service for you, such as saving your conversations so you can see them again.",
        "আপনার দেওয়া কনটেন্ট আপনারই থাকে। সেবাটি চালাতে যতটুকু দরকার — যেমন আপনার কথোপকথন সংরক্ষণ করা যাতে পরে আবার দেখতে পারেন — শুধু সেই কাজের জন্য WHYTRL-কে তা সংরক্ষণ ও প্রক্রিয়া করার অনুমতি দিচ্ছেন।"
      ),
    },
    {
      title: t("6. Paid plans and payments", "৬. পেইড প্ল্যান ও পেমেন্ট"),
      body: t(
        "Some features may be offered under paid plans. If a plan is available, its price and features are shown on the payment page before you pay; prices shown anywhere else are not binding. Payments are handled by third-party payment providers, and their terms also apply. If payments are not yet enabled, the payment page will say so.",
        "কিছু সুবিধা পেইড প্ল্যানের আওতায় দেওয়া হতে পারে। কোনো প্ল্যান চালু থাকলে পেমেন্ট করার আগে পেমেন্ট পেজে তার দাম ও সুবিধা দেখানো হবে; অন্য কোথাও দেখানো দাম বাধ্যতামূলক নয়। পেমেন্ট তৃতীয় পক্ষের পেমেন্ট সেবাদাতারা পরিচালনা করে এবং তাদের শর্তও প্রযোজ্য। পেমেন্ট এখনো চালু না হলে পেমেন্ট পেজে তা জানানো হবে।"
      ),
    },
    {
      title: t("7. Availability and changes", "৭. সেবার প্রাপ্যতা ও পরিবর্তন"),
      body: t(
        "FIDARAR AI is under active development. Features may change, be limited, or be unavailable at times, including for maintenance. We may update these terms; continued use after an update means you accept the updated terms.",
        "FIDARAR AI এখনো সক্রিয়ভাবে তৈরি হচ্ছে। সুবিধা বদলাতে পারে, সীমিত থাকতে পারে, বা মাঝে মাঝে — রক্ষণাবেক্ষণসহ বিভিন্ন কারণে — পাওয়া নাও যেতে পারে। আমরা এই শর্তাবলি হালনাগাদ করতে পারি; হালনাগাদের পর ব্যবহার চালিয়ে গেলে তা মেনে নেওয়া হয়েছে বলে ধরা হবে।"
      ),
    },
    {
      title: t("8. Ending use", "৮. ব্যবহার বন্ধ করা"),
      body: t(
        "You may stop using the service at any time. We may suspend or close accounts that break these terms or misuse the service.",
        "আপনি যেকোনো সময় সেবাটি ব্যবহার বন্ধ করতে পারেন। এই শর্ত ভাঙলে বা সেবার অপব্যবহার করলে আমরা অ্যাকাউন্ট স্থগিত বা বন্ধ করতে পারি।"
      ),
    },
    {
      title: t("9. Liability", "৯. দায়বদ্ধতা"),
      body: t(
        "The service is provided as-is, without guarantees that it will always be available or error-free. To the extent allowed by law, WHYTRL is not liable for losses arising from use of, or inability to use, the service or from reliance on AI responses.",
        "সেবাটি যেমন আছে তেমনভাবেই দেওয়া হচ্ছে; সবসময় পাওয়া যাবে বা ভুলমুক্ত থাকবে এমন নিশ্চয়তা দেওয়া হচ্ছে না। আইন যতটুকু অনুমতি দেয়, সেবা ব্যবহার বা ব্যবহার করতে না পারা থেকে, অথবা AI-এর উত্তরের ওপর নির্ভর করা থেকে হওয়া ক্ষতির জন্য WHYTRL দায়ী থাকবে না।"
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
          <h1 className="text-3xl font-bold text-white mb-2">{t("Terms of Service", "সেবার শর্তাবলি")}</h1>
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
            <Link href="/privacy" className="text-purple-400 hover:text-purple-300">
              {t("Privacy Policy", "গোপনীয়তা নীতি")}
            </Link>
            .
          </p>
        </Card>
      </div>
    </div>
  );
}

export default TermsPage;
