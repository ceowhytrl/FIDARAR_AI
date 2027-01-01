import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { User, Lock, Shield, LogOut, Save, X, Edit2, Loader2, CreditCard, History } from "lucide-react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Account settings backed by real data:
 * - trpc.auth.me for the account (name/email/role)
 * - trpc.profile.getProfile / updateProfile for bio/status/avatar
 * - trpc.auth.updateProfile for the display name
 * - trpc.auth.changePassword, trpc.auth.logout
 * No hardcoded person, plan, card or verification claims.
 */
export function ProfilePage() {
  const { t } = useLanguage();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [status, setStatus] = useState("");
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const meQuery = trpc.auth.me.useQuery(undefined, { retry: false });
  const profileQuery = trpc.profile.getProfile.useQuery(undefined, {
    retry: false,
    enabled: !!meQuery.data,
  });
  const subscriptionQuery = trpc.sslcommerzPayment.getSubscription.useQuery(undefined, {
    retry: false,
    enabled: !!meQuery.data,
  });

  useEffect(() => {
    if (meQuery.data) setName(meQuery.data.name ?? "");
  }, [meQuery.data]);

  useEffect(() => {
    if (profileQuery.data) {
      setBio(profileQuery.data.bio ?? "");
      setStatus(profileQuery.data.status ?? "");
    }
  }, [profileQuery.data]);

  const updateNameMutation = trpc.auth.updateProfile.useMutation();
  const updateProfileMutation = trpc.profile.updateProfile.useMutation();
  const isSaving = updateNameMutation.isPending || updateProfileMutation.isPending;

  const handleSaveProfile = async () => {
    try {
      await updateNameMutation.mutateAsync({ name: name.trim() || undefined });
      await updateProfileMutation.mutateAsync({ bio, status });
      await Promise.all([utils.auth.me.invalidate(), utils.profile.getProfile.invalidate()]);
      setIsEditing(false);
      toast.success(t("Profile saved.", "প্রোফাইল সংরক্ষণ করা হয়েছে।"));
    } catch {
      toast.error(t("Could not save your profile. Please try again.", "প্রোফাইল সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"));
    }
  };

  const handleCancelEdit = () => {
    setName(meQuery.data?.name ?? "");
    setBio(profileQuery.data?.bio ?? "");
    setStatus(profileQuery.data?.status ?? "");
    setIsEditing(false);
  };

  const changePasswordMutation = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      setPasswordData({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast.success(t("Password updated.", "পাসওয়ার্ড বদলানো হয়েছে।"));
    },
    onError: () => {
      toast.error(
        t(
          "Could not change your password. Check your current password and try again.",
          "পাসওয়ার্ড বদলানো যায়নি। বর্তমান পাসওয়ার্ড ঠিক আছে কি না দেখে আবার চেষ্টা করুন।"
        )
      );
    },
  });

  const handleChangePassword = () => {
    if (passwordData.newPassword.length < 8) {
      toast.error(t("New password must be at least 8 characters.", "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।"));
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error(t("New passwords do not match.", "নতুন পাসওয়ার্ড দুটি মিলছে না।"));
      return;
    }
    changePasswordMutation.mutate(passwordData);
  };

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: async () => {
      utils.auth.me.setData(undefined, null);
      await utils.auth.me.invalidate();
      setLocation("/login");
    },
    onError: () => {
      toast.error(t("Sign-out failed. Please try again.", "সাইন আউট করা যায়নি। আবার চেষ্টা করুন।"));
    },
  });

  if (meQuery.isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  if (!meQuery.data) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-6 flex items-center justify-center">
        <Card className="p-8 bg-slate-800/50 border-slate-700 max-w-md w-full text-center space-y-4">
          <h1 className="text-2xl font-bold text-white">{t("Please sign in", "অনুগ্রহ করে সাইন ইন করুন")}</h1>
          <p className="text-gray-400">
            {t("You need to sign in to view your account settings.", "অ্যাকাউন্ট সেটিংস দেখতে সাইন ইন করতে হবে।")}
          </p>
          <Button asChild className="bg-purple-500 hover:bg-purple-600 text-white w-full">
            <Link href="/login">{t("Sign in", "সাইন ইন করুন")}</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const user = meQuery.data;
  const initial = (user.name?.trim()?.charAt(0) || user.email?.charAt(0) || "F").toUpperCase();
  const subscription = subscriptionQuery.data?.subscription;
  const subscriptionPlan =
    subscription && "plan" in subscription ? String(subscription.plan) : null;

  const inputClass = "bg-slate-700/50 border-slate-600 text-white disabled:opacity-50";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-6">
      <div className="max-w-4xl mx-auto mb-8">
        <h1 className="text-4xl font-bold text-white mb-2">{t("Account settings", "অ্যাকাউন্ট সেটিংস")}</h1>
        <p className="text-gray-400">{t("Manage your FIDARAR AI profile and security", "আপনার FIDARAR AI প্রোফাইল ও নিরাপত্তা পরিচালনা করুন")}</p>
      </div>

      <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1">
          <Card className="p-6 bg-slate-800/50 border-slate-700 sticky top-6">
            <div className="space-y-4">
              {profileQuery.data?.avatar ? (
                <img src={profileQuery.data.avatar} alt={t("Profile picture", "প্রোফাইল ছবি")} className="w-24 h-24 rounded-lg mx-auto object-cover" />
              ) : (
                <div className="w-24 h-24 rounded-lg mx-auto bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center">
                  <span className="text-white font-bold text-4xl">{initial}</span>
                </div>
              )}
              <div className="text-center">
                <h2 className="text-xl font-bold text-white">{user.name || t("No name set", "নাম দেওয়া হয়নি")}</h2>
                <p className="text-sm text-gray-400 break-all">{user.email}</p>
                {status && <p className="text-sm text-gray-300 mt-1">{status}</p>}
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-3">
          <Tabs defaultValue="profile" className="space-y-6">
            <TabsList className="grid w-full grid-cols-3 bg-slate-800/50 border border-slate-700">
              <TabsTrigger value="profile" className="text-gray-300 data-[state=active]:text-white">
                <User className="w-4 h-4 mr-2" />
                {t("Profile", "প্রোফাইল")}
              </TabsTrigger>
              <TabsTrigger value="security" className="text-gray-300 data-[state=active]:text-white">
                <Lock className="w-4 h-4 mr-2" />
                {t("Security", "নিরাপত্তা")}
              </TabsTrigger>
              <TabsTrigger value="billing" className="text-gray-300 data-[state=active]:text-white">
                <CreditCard className="w-4 h-4 mr-2" />
                {t("Billing", "বিলিং")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="profile">
              <Card className="p-8 bg-slate-800/50 border-slate-700 space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-bold text-white">{t("Personal information", "ব্যক্তিগত তথ্য")}</h3>
                  {!isEditing ? (
                    <Button onClick={() => setIsEditing(true)} className="bg-purple-500 hover:bg-purple-600 text-white">
                      <Edit2 className="w-4 h-4 mr-2" />
                      {t("Edit", "সম্পাদনা")}
                    </Button>
                  ) : (
                    <div className="flex gap-2">
                      <Button onClick={handleCancelEdit} variant="outline" className="border-slate-600 text-gray-300 hover:bg-slate-700">
                        <X className="w-4 h-4 mr-2" />
                        {t("Cancel", "বাতিল")}
                      </Button>
                      <Button onClick={handleSaveProfile} disabled={isSaving} className="bg-green-500 hover:bg-green-600 text-white">
                        {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                        {isSaving ? t("Saving...", "সংরক্ষণ হচ্ছে...") : t("Save", "সংরক্ষণ")}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-200">{t("Name", "নাম")}</label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!isEditing} className={inputClass} />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-200">{t("Email address", "ইমেইল ঠিকানা")}</label>
                  <Input type="email" value={user.email ?? ""} disabled className={inputClass} />
                  <p className="text-xs text-gray-400">{t("Email cannot be changed here.", "এখান থেকে ইমেইল বদলানো যায় না।")}</p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-200">{t("Status", "স্ট্যাটাস")}</label>
                  <Input value={status} onChange={(e) => setStatus(e.target.value)} disabled={!isEditing} className={inputClass} placeholder={t("A short status line", "ছোট একটি স্ট্যাটাস লাইন")} />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-200">{t("Bio", "পরিচিতি")}</label>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    disabled={!isEditing}
                    rows={4}
                    className="w-full bg-slate-700/50 border border-slate-600 text-white rounded-lg p-3 disabled:opacity-50"
                    placeholder={t("Tell a little about yourself", "নিজের সম্পর্কে একটু লিখুন")}
                  />
                </div>
              </Card>
            </TabsContent>

            <TabsContent value="security">
              <Card className="p-8 bg-slate-800/50 border-slate-700 space-y-6">
                <h3 className="text-xl font-bold text-white">{t("Change password", "পাসওয়ার্ড বদলান")}</h3>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-200">{t("Current password", "বর্তমান পাসওয়ার্ড")}</label>
                    <Input
                      type="password"
                      value={passwordData.currentPassword}
                      onChange={(e) => setPasswordData((p) => ({ ...p, currentPassword: e.target.value }))}
                      className={inputClass}
                      autoComplete="current-password"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-200">{t("New password", "নতুন পাসওয়ার্ড")}</label>
                    <Input
                      type="password"
                      value={passwordData.newPassword}
                      onChange={(e) => setPasswordData((p) => ({ ...p, newPassword: e.target.value }))}
                      className={inputClass}
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-200">{t("Confirm new password", "নতুন পাসওয়ার্ড আবার লিখুন")}</label>
                    <Input
                      type="password"
                      value={passwordData.confirmPassword}
                      onChange={(e) => setPasswordData((p) => ({ ...p, confirmPassword: e.target.value }))}
                      className={inputClass}
                      autoComplete="new-password"
                    />
                  </div>
                  <Button onClick={handleChangePassword} disabled={changePasswordMutation.isPending} className="bg-purple-500 hover:bg-purple-600 text-white w-full">
                    {changePasswordMutation.isPending ? t("Updating...", "হালনাগাদ হচ্ছে...") : t("Update password", "পাসওয়ার্ড হালনাগাদ করুন")}
                  </Button>
                </div>

                <div className="border-t border-slate-600 pt-6">
                  <h4 className="text-lg font-semibold text-white mb-2 flex items-center gap-2">
                    <Shield className="w-5 h-5" />
                    {t("Two-factor authentication", "দুই ধাপের যাচাইকরণ")}
                  </h4>
                  <p className="text-sm text-gray-400 mb-4">
                    {t(
                      "Add an extra sign-in step with an authenticator app.",
                      "অথেন্টিকেটর অ্যাপ দিয়ে সাইন ইন-এ বাড়তি একটি ধাপ যোগ করুন।"
                    )}
                  </p>
                  <Button asChild variant="outline" className="border-slate-600 text-gray-200 hover:bg-slate-700">
                    <Link href="/2fa-setup">{t("Set up two-factor authentication", "দুই ধাপের যাচাইকরণ চালু করুন")}</Link>
                  </Button>
                </div>
              </Card>
            </TabsContent>

            <TabsContent value="billing">
              <Card className="p-8 bg-slate-800/50 border-slate-700 space-y-6">
                <h3 className="text-xl font-bold text-white">{t("Billing and subscription", "বিলিং ও সাবস্ক্রিপশন")}</h3>
                {subscriptionQuery.isLoading ? (
                  <Loader2 className="w-6 h-6 animate-spin text-white" />
                ) : subscriptionQuery.isError ? (
                  <p className="text-gray-300">
                    {t(
                      "Billing information is not available right now. Payments may not be enabled yet.",
                      "বিলিংয়ের তথ্য এখন পাওয়া যাচ্ছে না। পেমেন্ট এখনো চালু নাও হতে পারে।"
                    )}
                  </p>
                ) : (
                  <div className="space-y-4">
                    <p className="text-gray-300">
                      {t("Current plan:", "বর্তমান প্ল্যান:")}{" "}
                      <span className="text-white font-medium capitalize">{subscriptionPlan ?? t("Free", "ফ্রি")}</span>
                      {subscription?.status ? ` (${subscription.status})` : ""}
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <Button asChild className="bg-purple-500 hover:bg-purple-600 text-white">
                        <Link href="/payment">{t("View plans", "প্ল্যান দেখুন")}</Link>
                      </Button>
                      <Button asChild variant="outline" className="border-slate-600 text-gray-200 hover:bg-slate-700">
                        <Link href="/payment/history">
                          <History className="w-4 h-4 mr-2" />
                          {t("Payment history", "পেমেন্টের ইতিহাস")}
                        </Link>
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </TabsContent>
          </Tabs>

          <div className="mt-6">
            <Button
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              className="w-full bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/50"
            >
              <LogOut className="w-4 h-4 mr-2" />
              {logoutMutation.isPending ? t("Signing out...", "সাইন আউট হচ্ছে...") : t("Sign out", "সাইন আউট")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProfilePage;
