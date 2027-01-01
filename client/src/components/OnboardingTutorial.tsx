import { useState, useEffect } from "react";
import { X, ChevronRight, ChevronLeft, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

interface TutorialStep {
  id: string;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  tipsEn?: string[];
  tipsBn?: string[];
}

/**
 * Short, honest first-run tour of FIDARAR AI by WHYTRL.
 * Only describes things that actually exist in the app:
 * email sign-up, chat, profile settings and the payment page.
 * No invented prices, support channels or sign-in providers.
 */
const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "welcome",
    titleEn: "Welcome to FIDARAR AI",
    titleBn: "FIDARAR AI-তে স্বাগতম",
    descriptionEn: "FIDARAR AI is an AI chat app by WHYTRL. This short tour shows the basics; you can close it at any time.",
    descriptionBn: "FIDARAR AI হলো WHYTRL-এর AI চ্যাট অ্যাপ। এই ছোট ট্যুরে মূল বিষয়গুলো দেখানো হচ্ছে; যেকোনো সময় বন্ধ করতে পারেন।",
  },
  {
    id: "account",
    titleEn: "Your account",
    titleBn: "আপনার অ্যাকাউন্ট",
    descriptionEn: "Create an account with your name, email and a password of at least 8 characters, then sign in with the same email and password.",
    descriptionBn: "নাম, ইমেইল এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিয়ে অ্যাকাউন্ট তৈরি করুন, তারপর একই ইমেইল ও পাসওয়ার্ড দিয়ে সাইন ইন করুন।",
    tipsEn: ["Use a strong password you do not use elsewhere", "Never share your password or one-time codes"],
    tipsBn: ["অন্য কোথাও ব্যবহার করেন না এমন শক্তিশালী পাসওয়ার্ড দিন", "পাসওয়ার্ড বা একবার ব্যবহারের কোড কারো সঙ্গে ভাগ করবেন না"],
  },
  {
    id: "chat",
    titleEn: "Chat with FIDARAR AI",
    titleBn: "FIDARAR AI-এর সঙ্গে চ্যাট",
    descriptionEn: "Start a new chat from the dashboard and type your question. You can choose an assistant style, and your conversations are saved to your account.",
    descriptionBn: "ড্যাশবোর্ড থেকে নতুন চ্যাট শুরু করে প্রশ্ন লিখুন। সহকারীর ধরন বেছে নিতে পারবেন, আর কথোপকথন আপনার অ্যাকাউন্টে সংরক্ষণ থাকবে।",
    tipsEn: ["AI answers can be wrong — check important facts", "If demo mode is shown, the AI is not connected yet"],
    tipsBn: ["AI-এর উত্তর ভুল হতে পারে — গুরুত্বপূর্ণ তথ্য যাচাই করুন", "ডেমো মোড দেখালে বুঝবেন AI এখনো যুক্ত হয়নি"],
  },
  {
    id: "profile",
    titleEn: "Profile and security",
    titleBn: "প্রোফাইল ও নিরাপত্তা",
    descriptionEn: "In account settings you can update your name and bio, change your password, and set up two-factor authentication.",
    descriptionBn: "অ্যাকাউন্ট সেটিংসে নাম ও পরিচিতি বদলাতে, পাসওয়ার্ড পরিবর্তন করতে এবং দুই ধাপের যাচাইকরণ চালু করতে পারবেন।",
  },
  {
    id: "plans",
    titleEn: "Plans and payment",
    titleBn: "প্ল্যান ও পেমেন্ট",
    descriptionEn: "If paid plans are available, they and their prices are shown on the payment page. If payments are not enabled yet, that page will say so.",
    descriptionBn: "পেইড প্ল্যান চালু থাকলে সেগুলো ও সেগুলোর দাম পেমেন্ট পেজে দেখানো হবে। পেমেন্ট এখনো চালু না হলে সেই পেজে তা জানানো হবে।",
  },
  {
    id: "done",
    titleEn: "You are ready",
    titleBn: "আপনি প্রস্তুত",
    descriptionEn: "That is the basics of FIDARAR AI. Start your first chat whenever you are ready.",
    descriptionBn: "এই হলো FIDARAR AI-এর মূল বিষয়। প্রস্তুত হলেই প্রথম চ্যাট শুরু করুন।",
  },
];

export default function OnboardingTutorial() {
  const { t } = useLanguage();
  const [currentStep, setCurrentStep] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("hasSeenTutorial")) setIsOpen(true);
  }, []);

  const close = () => {
    setIsOpen(false);
    localStorage.setItem("hasSeenTutorial", "true");
  };

  if (!isOpen) return null;

  const step = TUTORIAL_STEPS[currentStep];
  const tips = t("en", "bn") === "bn" ? step.tipsBn : step.tipsEn;
  const progress = ((currentStep + 1) / TUTORIAL_STEPS.length) * 100;
  const isLast = currentStep === TUTORIAL_STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="relative bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl shadow-2xl max-w-md w-full border border-slate-700">
        <button
          onClick={close}
          className="absolute top-4 right-4 p-2 hover:bg-slate-700 rounded-lg transition-colors"
          aria-label={t("Close tutorial", "টিউটোরিয়াল বন্ধ করুন")}
        >
          <X className="w-5 h-5 text-slate-400" />
        </button>
        <div className="h-1 bg-slate-700 rounded-t-2xl overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="p-6">
          <h2 className="text-2xl font-bold text-white mb-3">{t(step.titleEn, step.titleBn)}</h2>
          <p className="text-slate-300 mb-6 leading-relaxed">{t(step.descriptionEn, step.descriptionBn)}</p>
          {tips && tips.length > 0 && (
            <div className="bg-slate-800/50 rounded-lg p-4 mb-6 border border-slate-700">
              <p className="text-sm font-semibold text-purple-400 mb-3">{t("Tips", "পরামর্শ")}</p>
              <ul className="space-y-2">
                {tips.map((tip) => (
                  <li key={tip} className="text-sm text-slate-300 flex items-start">
                    <span className="mr-2">•</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="text-sm text-slate-400 mb-6">
            {t(`Step ${currentStep + 1} of ${TUTORIAL_STEPS.length}`, `ধাপ ${currentStep + 1} / ${TUTORIAL_STEPS.length}`)}
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setCurrentStep((s) => Math.max(0, s - 1))}
              disabled={currentStep === 0}
              className="flex-1"
            >
              <ChevronLeft className="w-4 h-4 mr-2" />
              {t("Back", "আগে")}
            </Button>
            {isLast ? (
              <Button onClick={close} className="flex-1 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600">
                <Check className="w-4 h-4 mr-2" />
                {t("Finish", "শেষ করুন")}
              </Button>
            ) : (
              <Button
                onClick={() => setCurrentStep((s) => Math.min(TUTORIAL_STEPS.length - 1, s + 1))}
                className="flex-1 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600"
              >
                {t("Next", "পরবর্তী")}
                <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            )}
          </div>
          <button onClick={close} className="w-full mt-3 text-sm text-slate-400 hover:text-slate-300 transition-colors">
            {t("Skip this tutorial", "এই টিউটোরিয়াল বাদ দিন")}
          </button>
        </div>
      </div>
    </div>
  );
}
