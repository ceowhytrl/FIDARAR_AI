import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Mail, Lock, User, Loader2, Eye, EyeOff, ArrowRight, AlertCircle } from "lucide-react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

export function SignupPage() {
  const { t } = useLanguage();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [error, setError] = useState("");
  const [passwordStrength, setPasswordStrength] = useState(0);

  const calculatePasswordStrength = (password: string) => {
    let strength = 0;
    if (password.length >= 8) strength++;
    if (password.length >= 12) strength++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^a-zA-Z0-9]/.test(password)) strength++;
    return strength;
  };

  const signupMutation = trpc.auth.signup.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      setLocation("/dashboard");
    },
    onError: (err) => {
      if (err.message.includes("not configured")) {
        setError(
          t(
            "Accounts are not set up yet. You can still chat with live AI on the home page without an account.",
            "অ্যাকাউন্ট এখনো চালু হয়নি। অ্যাকাউন্ট ছাড়াই হোম পেজে লাইভ AI চ্যাট ব্যবহার করতে পারো।"
          )
        );
      } else if (err.data?.code === "CONFLICT") {
        setError(
          t(
            "This email is already registered. Please sign in instead.",
            "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে। অনুগ্রহ করে সাইন ইন করুন।"
          )
        );
      } else {
        setError(
          t(
            "Sign-up failed. Please check your details and try again.",
            "সাইন আপ করা যায়নি। তথ্য ঠিক আছে কি না দেখে আবার চেষ্টা করুন।"
          )
        );
      }
    },
  });
  const isLoading = signupMutation.isPending;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === "password") setPasswordStrength(calculatePasswordStrength(value));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!formData.firstName || !formData.lastName || !formData.email || !formData.password) {
      setError(t("Please fill in all fields.", "সব ঘর পূরণ করুন।"));
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError(t("Passwords do not match.", "পাসওয়ার্ড দুটি মিলছে না।"));
      return;
    }
    if (formData.password.length < 8) {
      setError(t("Password must be at least 8 characters.", "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।"));
      return;
    }
    if (!agreeTerms) {
      setError(t("Please agree to the terms and conditions.", "শর্তাবলিতে সম্মতি দিন।"));
      return;
    }
    signupMutation.mutate({
      firstName: formData.firstName,
      lastName: formData.lastName,
      email: formData.email,
      password: formData.password,
      confirmPassword: formData.confirmPassword,
    });
  };

  const getPasswordStrengthColor = () => {
    if (passwordStrength <= 1) return "bg-red-500";
    if (passwordStrength <= 2) return "bg-orange-500";
    if (passwordStrength <= 3) return "bg-yellow-500";
    if (passwordStrength <= 4) return "bg-lime-500";
    return "bg-green-500";
  };

  const getPasswordStrengthText = () => {
    if (passwordStrength <= 1) return t("Weak", "দুর্বল");
    if (passwordStrength <= 2) return t("Fair", "মোটামুটি");
    if (passwordStrength <= 3) return t("Good", "ভালো");
    if (passwordStrength <= 4) return t("Strong", "শক্তিশালী");
    return t("Very strong", "খুব শক্তিশালী");
  };

  const inputClass = "bg-slate-700/50 border-slate-600 text-white placeholder:text-gray-500";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
      </div>
      <div className="relative w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-br from-purple-500 to-blue-500 rounded-lg mb-4">
            <span className="text-white font-bold text-xl">F</span>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">{t("Join FIDARAR AI", "FIDARAR AI-তে যোগ দিন")}</h1>
          <p className="text-gray-400">
            {t("Create your account to start using FIDARAR AI by WHYTRL", "WHYTRL-এর FIDARAR AI ব্যবহার শুরু করতে অ্যাকাউন্ট তৈরি করুন")}
          </p>
        </div>

        <Card className="p-8 bg-slate-800/50 border-slate-700 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-200">{t("First name", "নামের প্রথম অংশ")}</label>
                <div className="relative">
                  <User className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                  <Input type="text" name="firstName" value={formData.firstName} onChange={handleInputChange} className={`pl-10 ${inputClass}`} disabled={isLoading} autoComplete="given-name" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-200">{t("Last name", "নামের শেষ অংশ")}</label>
                <Input type="text" name="lastName" value={formData.lastName} onChange={handleInputChange} className={inputClass} disabled={isLoading} autoComplete="family-name" />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-200">{t("Email address", "ইমেইল ঠিকানা")}</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <Input type="email" name="email" placeholder="you@example.com" value={formData.email} onChange={handleInputChange} className={`pl-10 ${inputClass}`} disabled={isLoading} autoComplete="email" />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-200">{t("Password", "পাসওয়ার্ড")}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <Input type={showPassword ? "text" : "password"} name="password" placeholder="••••••••" value={formData.password} onChange={handleInputChange} className={`pl-10 pr-10 ${inputClass}`} disabled={isLoading} autoComplete="new-password" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 text-gray-400 hover:text-gray-300" disabled={isLoading} aria-label={showPassword ? t("Hide password", "পাসওয়ার্ড লুকান") : t("Show password", "পাসওয়ার্ড দেখান")}>
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {formData.password && (
                <div className="space-y-2">
                  <div className="flex gap-1">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div key={i} className={`h-1 flex-1 rounded-full ${i < passwordStrength ? getPasswordStrengthColor() : "bg-slate-600"}`} />
                    ))}
                  </div>
                  <p className="text-xs text-gray-400">
                    {t("Password strength:", "পাসওয়ার্ডের শক্তি:")} <span className="text-gray-300 font-medium">{getPasswordStrengthText()}</span>
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-200">{t("Confirm password", "পাসওয়ার্ড আবার লিখুন")}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <Input type={showConfirmPassword ? "text" : "password"} name="confirmPassword" placeholder="••••••••" value={formData.confirmPassword} onChange={handleInputChange} className={`pl-10 pr-10 ${inputClass}`} disabled={isLoading} autoComplete="new-password" />
                <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-3 text-gray-400 hover:text-gray-300" disabled={isLoading} aria-label={showConfirmPassword ? t("Hide password", "পাসওয়ার্ড লুকান") : t("Show password", "পাসওয়ার্ড দেখান")}>
                  {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <Checkbox checked={agreeTerms} onCheckedChange={(checked) => setAgreeTerms(checked === true)} disabled={isLoading} className="mt-1" />
              <span className="text-sm text-gray-300">
                {t("I agree to the", "আমি সম্মত আছি")}{" "}
                <Link href="/terms" className="text-purple-400 hover:text-purple-300">{t("Terms of Service", "সেবার শর্তাবলি")}</Link>{" "}
                {t("and", "ও")}{" "}
                <Link href="/privacy" className="text-purple-400 hover:text-purple-300">{t("Privacy Policy", "গোপনীয়তা নীতি")}</Link>
                {t("", "-তে")}
              </span>
            </label>

            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/50 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-400">{error}</p>
              </div>
            )}

            <Button type="submit" disabled={isLoading || !agreeTerms} className="w-full bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 text-white font-semibold py-2 rounded-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50">
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t("Creating account...", "অ্যাকাউন্ট তৈরি হচ্ছে...")}
                </>
              ) : (
                <>
                  {t("Create account", "অ্যাকাউন্ট তৈরি করুন")}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </form>
        </Card>

        <p className="text-center text-gray-400 mt-6">
          {t("Already have an account?", "আগেই অ্যাকাউন্ট আছে?")}{" "}
          <Link href="/login" className="text-purple-400 hover:text-purple-300 font-semibold transition-colors">
            {t("Sign in", "সাইন ইন করুন")}
          </Link>
        </p>
      </div>
    </div>
  );
}

export default SignupPage;
